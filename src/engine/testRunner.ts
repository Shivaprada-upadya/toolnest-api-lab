import type { HttpResponse } from '../types/request';

export interface AssertionResult {
  line: number;
  assertion: string;
  passed: boolean;
  message: string;
}

type Operator = '==' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'exists';

interface ParsedAssertion {
  target: string;
  operator: Operator;
  expected?: unknown;
}

const ASSERTION_RE =
  /^(status|responseTime|contentType|header\.[^\s]+|body\.[A-Za-z_$][\w$.[\]]*)\s+(==|!=|>=|<=|>|<|contains|exists)(?:\s+(.*))?$/;
const FORBIDDEN_PATH_PARTS = new Set(['__proto__', 'prototype', 'constructor']);

function parseAssertion(line: string): ParsedAssertion {
  const match = ASSERTION_RE.exec(line);
  if (!match) {
    throw new Error(
      'Use: status == 200, responseTime < 1000, body.user.id == "value", body.id exists, header.content-type contains "json", or contentType contains "json".'
    );
  }

  const [, target, operatorText, expectedText] = match;
  const operator = operatorText as Operator;
  if (operator === 'exists') {
    if (expectedText !== undefined) throw new Error('The exists operator takes no value.');
    return { target: target!, operator };
  }
  if (expectedText === undefined) throw new Error('An expected value is required.');

  let expected: unknown;
  try {
    expected = JSON.parse(expectedText);
  } catch {
    throw new Error('Expected values must be valid JSON, such as 200, true, or "text".');
  }
  if (['>', '>=', '<', '<='].includes(operator) && typeof expected !== 'number') {
    throw new Error('Numeric comparisons require a numeric JSON value.');
  }
  return { target: target!, operator, expected };
}

function readBodyPath(body: unknown, path: string): unknown {
  const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.');
  let value = body;
  for (const part of parts) {
    if (!part || FORBIDDEN_PATH_PARTS.has(part)) return undefined;
    if (value === null || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value, part)) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

function valuesMatch(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (actual === null || expected === null || typeof actual !== 'object' || typeof expected !== 'object') {
    return false;
  }
  if (Array.isArray(actual) !== Array.isArray(expected)) return false;
  const actualKeys = Object.keys(actual);
  const expectedKeys = Object.keys(expected);
  return actualKeys.length === expectedKeys.length &&
    actualKeys.every((key) =>
      Object.prototype.hasOwnProperty.call(expected, key) &&
      valuesMatch(
        (actual as Record<string, unknown>)[key],
        (expected as Record<string, unknown>)[key]
      )
    );
}

function resolveTarget(
  target: string,
  response: HttpResponse,
  parsedBody: unknown,
  bodyIsValidJson: boolean
): unknown {
  if (target === 'status') return response.status;
  if (target === 'responseTime') return response.timing.durationMs;

  const getHeader = (name: string) =>
    Object.entries(response.headers).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
  if (target === 'contentType') return getHeader('content-type');
  if (target.startsWith('header.')) return getHeader(target.slice('header.'.length));
  if (target.startsWith('body.')) {
    if (!bodyIsValidJson) throw new Error('Response body is not valid JSON.');
    return readBodyPath(parsedBody, target.slice('body.'.length));
  }
  return undefined;
}

function evaluate(parsed: ParsedAssertion, actual: unknown): boolean {
  if (parsed.operator === 'exists') return actual !== undefined;
  if (parsed.operator === '==') return valuesMatch(actual, parsed.expected);
  if (parsed.operator === '!=') return !valuesMatch(actual, parsed.expected);
  if (parsed.operator === 'contains') {
    if (typeof actual === 'string' && typeof parsed.expected === 'string') {
      return actual.includes(parsed.expected);
    }
    if (Array.isArray(actual)) return actual.some((item) => valuesMatch(item, parsed.expected));
    return false;
  }
  if (typeof actual !== 'number' || typeof parsed.expected !== 'number') return false;
  switch (parsed.operator) {
    case '>': return actual > parsed.expected;
    case '>=': return actual >= parsed.expected;
    case '<': return actual < parsed.expected;
    case '<=': return actual <= parsed.expected;
  }
}

/**
 * Evaluate the intentionally limited assertion syntax without executing user code.
 */
export function runResponseAssertions(
  source: string,
  response: HttpResponse
): AssertionResult[] {
  let parsedBody: unknown;
  let bodyIsValidJson = false;
  try {
    parsedBody = JSON.parse(response.body);
    bodyIsValidJson = true;
  } catch {
    // Body assertions report a targeted failure while header/status tests remain usable.
  }

  return source.split(/\r?\n/).flatMap((rawLine, index) => {
    const assertion = rawLine.trim();
    if (!assertion || assertion.startsWith('#')) return [];

    try {
      const parsed = parseAssertion(assertion);
      const actual = resolveTarget(parsed.target, response, parsedBody, bodyIsValidJson);
      const passed = evaluate(parsed, actual);
      return [{
        line: index + 1,
        assertion,
        passed,
        message: passed ? 'Passed' : `Assertion failed (actual: ${formatActual(actual)}).`,
      }];
    } catch (error) {
      return [{
        line: index + 1,
        assertion,
        passed: false,
        message: error instanceof Error ? error.message : 'Invalid assertion.',
      }];
    }
  });
}

function formatActual(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return JSON.stringify(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

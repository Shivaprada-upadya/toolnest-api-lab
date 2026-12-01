import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/engine/testRunner.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { runResponseAssertions } = await import(
  `data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`
);

function makeResponse(body = '{"user":{"id":7,"name":"Asha"},"items":[{"name":"first"}]}') {
  return {
    status: 201,
    statusText: 'Created',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body,
    bodySize: Buffer.byteLength(body),
    timing: { startTime: 0, endTime: 20, durationMs: 20 },
    redirected: false,
    url: 'https://example.test',
  };
}

test('evaluates status, time, JSON paths, headers, and content type assertions', () => {
  const results = runResponseAssertions(
    [
      '# comments are ignored',
      'status == 201',
      'responseTime >= 20',
      'body.user.id == 7',
      'body.user.name == "Asha"',
      'body.items[0].name exists',
      'header.CONTENT-TYPE contains "application/json"',
      'contentType contains "json"',
      'body.user.id != 8',
    ].join('\n'),
    makeResponse()
  );

  assert.equal(results.length, 8);
  assert.ok(results.every((result) => result.passed), results.map((result) => result.message).join('\n'));
});

test('reports missing values, unsafe paths, and non-JSON bodies as failed assertions', () => {
  const results = runResponseAssertions(
    'body.missing exists\nbody.__proto__.polluted exists\nheader.toString exists\nbody.value == "x"',
    makeResponse('not JSON')
  );

  assert.equal(results.length, 4);
  assert.ok(results.every((result) => !result.passed));
  assert.match(results[3].message, /not valid JSON/);
});

test('rejects malformed assertions instead of executing JavaScript', () => {
  globalThis.__toolnestAssertionExecuted = false;
  const results = runResponseAssertions(
    'globalThis.__toolnestAssertionExecuted = true',
    makeResponse()
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].passed, false);
  assert.match(results[0].message, /Use:/);
  assert.equal(globalThis.__toolnestAssertionExecuted, false);
  delete globalThis.__toolnestAssertionExecuted;
});

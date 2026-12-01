import type {
  BodyType,
  Collection,
  HttpMethod,
  KeyValuePair,
  RequestAuth,
  RequestConfig,
} from '../types/request';
import {
  buildUrl,
  createDefaultAuth,
  createDefaultRequest,
  createKeyValuePair,
  generateId,
} from '../utils/helpers';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const MAX_IMPORT_SIZE = 10 * 1024 * 1024;
const SENSITIVE_KEY_RE = /authorization|auth|token|secret|password|api[-_]?key|credential|cookie/i;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function readJson(source: string): unknown {
  if (source.length > MAX_IMPORT_SIZE) {
    throw new Error('Import file is too large (maximum 10 MB).');
  }
  try {
    return JSON.parse(source) as unknown;
  } catch {
    throw new Error('Invalid JSON document.');
  }
}

function parseMethod(value: unknown): HttpMethod {
  const method = asString(value, 'GET').toUpperCase();
  if (!HTTP_METHODS.includes(method as HttpMethod)) {
    throw new Error(`Unsupported HTTP method: ${method}.`);
  }
  return method as HttpMethod;
}

function toPairs(value: unknown): KeyValuePair[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).flatMap((item) => {
    const key = asString(item.key);
    if (!key) return [];
    return [createKeyValuePair({
      key,
      value: asString(item.value),
      enabled: item.disabled !== true && item.enabled !== false,
      description: asString(item.description),
    })];
  });
}

function toPostmanAuth(value: unknown): RequestAuth {
  const auth = createDefaultAuth();
  if (!isRecord(value)) return auth;
  const type = asString(value.type).toLowerCase();
  const entries = Array.isArray(value[type]) ? value[type].filter(isRecord) : [];
  const field = (name: string) => asString(entries.find((entry) => entry.key === name)?.value);

  if (type === 'bearer') {
    auth.type = 'bearer';
    auth.bearer.token = field('token');
  } else if (type === 'basic') {
    auth.type = 'basic';
    auth.basic.username = field('username');
    auth.basic.password = field('password');
  } else if (type === 'apikey') {
    auth.type = 'api-key';
    auth.apiKey.key = field('key');
    auth.apiKey.value = field('value');
    auth.apiKey.addTo = field('in') === 'query' ? 'query' : 'header';
  }
  return auth;
}

function postmanBody(value: unknown): RequestConfig['body'] {
  const body: RequestConfig['body'] = {
    type: 'none',
    raw: '',
    formData: [createKeyValuePair()],
    urlEncoded: [createKeyValuePair()],
  };
  if (!isRecord(value)) return body;

  if (value.mode === 'raw') {
    body.raw = asString(value.raw);
    const options = isRecord(value.options) ? value.options : {};
    const raw = isRecord(options.raw) ? options.raw : {};
    body.type = raw.language === 'json' ? 'json' : 'raw';
  } else if (value.mode === 'urlencoded') {
    body.type = 'x-www-form-urlencoded';
    body.urlEncoded = toPairs(value.urlencoded);
  } else if (value.mode === 'formdata') {
    body.type = 'form-data';
    body.formData = toPairs(value.formdata);
  }
  return body;
}

function postmanRequest(value: unknown, fallbackName: string): RequestConfig {
  if (!isRecord(value)) throw new Error('A collection item contains an invalid request.');
  const method = parseMethod(value.method);
  const urlValue = value.url;
  const rawUrl = typeof urlValue === 'string'
    ? urlValue
    : isRecord(urlValue)
    ? asString(urlValue.raw)
    : '';
  if (!rawUrl.trim()) throw new Error('A collection request is missing its URL.');

  const urlObject = isRecord(urlValue) ? urlValue : {};
  const query = toPairs(urlObject.query);
  let url = rawUrl;
  if (query.length > 0) {
    const queryIndex = url.indexOf('?');
    if (queryIndex >= 0) {
      const fragmentIndex = url.indexOf('#', queryIndex);
      const fragment = fragmentIndex >= 0 ? url.slice(fragmentIndex) : '';
      url = `${url.slice(0, queryIndex)}${fragment}`;
    }
  }

  const headerPairs = toPairs(value.header);
  const request = createDefaultRequest({
    name: fallbackName || 'Imported Request',
    method,
    url,
    params: query,
    headers: headerPairs.length > 0 ? headerPairs : [createKeyValuePair()],
    body: postmanBody(value.body),
    auth: toPostmanAuth(value.auth),
  });
  return request;
}

function flattenPostmanItems(items: unknown[], target: RequestConfig[]): void {
  for (const rawItem of items) {
    if (!isRecord(rawItem)) continue;
    if (isRecord(rawItem.request)) {
      target.push(postmanRequest(rawItem.request, asString(rawItem.name, 'Imported Request')));
    } else if (Array.isArray(rawItem.item)) {
      flattenPostmanItems(rawItem.item, target);
    }
  }
}

export function parsePostmanCollection(source: string): Collection {
  const document = readJson(source);
  if (!isRecord(document) || !isRecord(document.info) || !Array.isArray(document.item)) {
    throw new Error('Not a valid Postman collection: expected info and item fields.');
  }
  const info = document.info;
  const schema = asString(info.schema);
  if (schema && !schema.includes('collection/v2')) {
    throw new Error('Unsupported Postman collection schema.');
  }
  const requests: RequestConfig[] = [];
  flattenPostmanItems(document.item, requests);
  return {
    id: generateId(),
    name: asString(info.name, 'Imported Postman Collection'),
    requests,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function normalizeNativeRequest(value: unknown): RequestConfig {
  if (!isRecord(value)) throw new Error('Native collection contains an invalid request.');
  const method = parseMethod(value.method);
  if (typeof value.url !== 'string') throw new Error('Native collection request URL must be a string.');
  if (!isRecord(value.body)) throw new Error('Native collection request body is invalid.');
  const defaults = createDefaultRequest({
    id: generateId(),
    name: asString(value.name, 'Imported Request'),
    method,
    url: value.url,
  });
  return {
    ...defaults,
    params: toPairs(value.params),
    headers: toPairs(value.headers),
    body: {
      ...defaults.body,
      type: (['none', 'json', 'form-data', 'x-www-form-urlencoded', 'raw', 'binary'].includes(
        asString(value.body.type)
      ) ? value.body.type : 'none') as BodyType,
      raw: asString(value.body.raw),
      formData: toPairs(value.body.formData),
      urlEncoded: toPairs(value.body.urlEncoded),
    },
    auth: normalizeNativeAuth(value.auth),
    tests: asString(value.tests),
    timeout: typeof value.timeout === 'number' && value.timeout >= 0 ? value.timeout : 30000,
    followRedirects: value.followRedirects !== false,
  };
}

function normalizeNativeAuth(value: unknown): RequestAuth {
  const auth = createDefaultAuth();
  if (!isRecord(value) || !['none', 'bearer', 'basic', 'api-key'].includes(asString(value.type))) {
    return auth;
  }
  auth.type = value.type as RequestAuth['type'];
  if (isRecord(value.bearer)) auth.bearer.token = asString(value.bearer.token);
  if (isRecord(value.basic)) {
    auth.basic.username = asString(value.basic.username);
    auth.basic.password = asString(value.basic.password);
  }
  if (isRecord(value.apiKey)) {
    auth.apiKey.key = asString(value.apiKey.key);
    auth.apiKey.value = asString(value.apiKey.value);
    auth.apiKey.addTo = value.apiKey.addTo === 'query' ? 'query' : 'header';
  }
  return auth;
}

export function parseNativeCollection(source: string): Collection {
  const document = readJson(source);
  if (
    !isRecord(document) ||
    document.format !== 'toolnest-api-lab/collection' ||
    document.version !== 1 ||
    !isRecord(document.collection)
  ) {
    throw new Error('Not a supported ToolNest collection export.');
  }
  const collection = document.collection;
  if (!Array.isArray(collection.requests)) {
    throw new Error('ToolNest collection export must contain a requests array.');
  }
  return {
    id: generateId(),
    name: asString(collection.name, 'Imported ToolNest Collection'),
    requests: collection.requests.map(normalizeNativeRequest),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function openApiExample(operation: JsonRecord): string {
  if (!isRecord(operation.requestBody) || !isRecord(operation.requestBody.content)) return '';
  const content = operation.requestBody.content;
  const mediaType = content['application/json'] ?? Object.values(content)[0];
  if (!isRecord(mediaType)) return '';
  const example = mediaType.example;
  if (example !== undefined) return JSON.stringify(example, null, 2);
  if (isRecord(mediaType.examples)) {
    const first = Object.values(mediaType.examples).find(isRecord);
    if (first && isRecord(first.value)) return JSON.stringify(first.value, null, 2);
  }
  if (isRecord(mediaType.schema) && mediaType.schema.example !== undefined) {
    return JSON.stringify(mediaType.schema.example, null, 2);
  }
  return '';
}

function openApiAuth(spec: JsonRecord, operation: JsonRecord): RequestAuth {
  const auth = createDefaultAuth();
  const components = isRecord(spec.components) ? spec.components : {};
  const schemes = isRecord(components.securitySchemes) ? components.securitySchemes : {};
  const requirements = Array.isArray(operation.security)
    ? operation.security
    : Array.isArray(spec.security)
    ? spec.security
    : [];
  for (const requirement of requirements) {
    if (!isRecord(requirement)) continue;
    const schemeName = Object.keys(requirement)[0];
    if (!schemeName || !isRecord(schemes[schemeName])) continue;
    const scheme = schemes[schemeName] as JsonRecord;
    if (scheme.type === 'http' && scheme.scheme === 'bearer') {
      auth.type = 'bearer';
      auth.bearer.token = '';
      return auth;
    }
    if (scheme.type === 'http' && scheme.scheme === 'basic') {
      auth.type = 'basic';
      return auth;
    }
    if (scheme.type === 'apiKey') {
      auth.type = 'api-key';
      auth.apiKey.key = asString(scheme.name);
      auth.apiKey.addTo = scheme.in === 'query' ? 'query' : 'header';
      return auth;
    }
  }
  return auth;
}

export function parseOpenApiSpec(source: string): Collection {
  const document = readJson(source);
  if (!isRecord(document) || !/^3\.[01]\./.test(asString(document.openapi))) {
    throw new Error('OpenAPI import currently supports JSON specifications using version 3.0 or 3.1.');
  }
  if (!isRecord(document.paths)) throw new Error('OpenAPI document must contain a paths object.');

  const servers = Array.isArray(document.servers) ? document.servers : [];
  const baseUrl = servers.length > 0 && isRecord(servers[0])
    ? asString(servers[0].url).replace(/\/+$/, '')
    : '';
  const requests: RequestConfig[] = [];
  for (const [path, pathItemValue] of Object.entries(document.paths)) {
    if (!isRecord(pathItemValue)) continue;
    const pathParameters = Array.isArray(pathItemValue.parameters) ? pathItemValue.parameters : [];
    for (const method of HTTP_METHODS) {
      const operation = pathItemValue[method.toLowerCase()];
      if (!isRecord(operation)) continue;
      const parameters = [
        ...pathParameters,
        ...(Array.isArray(operation.parameters) ? operation.parameters : []),
      ].filter(isRecord);
      const params = parameters.flatMap((parameter) => {
        const location = asString(parameter.in);
        if (location !== 'query') return [];
        const schema = isRecord(parameter.schema) ? parameter.schema : {};
        const example = parameter.example ?? schema.example ?? schema.default;
        return [createKeyValuePair({
          key: asString(parameter.name),
          value: asString(example),
          enabled: parameter.required === true || example !== undefined,
          description: asString(parameter.description),
        })];
      });
      const headers = parameters.flatMap((parameter) => {
        if (parameter.in !== 'header') return [];
        const schema = isRecord(parameter.schema) ? parameter.schema : {};
        return [createKeyValuePair({
          key: asString(parameter.name),
          value: asString(parameter.example ?? schema.example ?? schema.default),
          enabled: parameter.required !== false,
          description: asString(parameter.description),
        })];
      });
      const rawBody = openApiExample(operation);
      const request = createDefaultRequest({
        name: asString(operation.summary, asString(operation.operationId, `${method} ${path}`)),
        method,
        url: `${baseUrl}${path}`,
        params,
        headers: headers.length > 0 ? headers : [createKeyValuePair()],
        body: rawBody
          ? { ...createDefaultRequest().body, type: 'json', raw: rawBody }
          : createDefaultRequest().body,
        auth: openApiAuth(document, operation),
      });
      requests.push(request);
    }
  }

  return {
    id: generateId(),
    name: asString(isRecord(document.info) ? document.info.title : '', 'Imported OpenAPI'),
    requests,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function shellTokens(command: string): string[] {
  const normalized = command.replace(/\\\r?\n/g, ' ');
  const tokens: string[] = [];
  let token = '';
  let quote: "'" | '"' | null = null;
  let escaped = false;
  for (const char of normalized) {
    if (escaped) {
      token += char;
      escaped = false;
    } else if (char === '\\' && quote !== "'") {
      escaped = true;
    } else if (quote) {
      if (char === quote) quote = null;
      else token += char;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (/\s/.test(char)) {
      if (token) {
        tokens.push(token);
        token = '';
      }
    } else if (/[;&|<>`]/.test(char) || (char === '$' && normalized.includes('$('))) {
      throw new Error('Shell operators and command substitution are not supported in cURL imports.');
    } else {
      token += char;
    }
  }
  if (escaped || quote) throw new Error('Unclosed quote or escape in cURL command.');
  if (token) tokens.push(token);
  return tokens;
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_RE.test(key);
}

function redactUrl(url: string): string {
  return url.replace(/([?&])([^=&#]+)=([^&#]*)/g, (match, separator: string, key: string) => {
    let decodedKey = key;
    try {
      decodedKey = decodeURIComponent(key);
    } catch {
      // Keep malformed query keys unchanged unless their raw text is sensitive.
    }
    return isSensitiveKey(decodedKey) ? `${separator}${key}=REDACTED` : match;
  });
}

function exportRequest(request: RequestConfig, includeSecrets: boolean): RequestConfig {
  if (includeSecrets) return structuredClone(request);
  return {
    ...structuredClone(request),
    url: redactUrl(request.url),
    params: request.params.map((pair) =>
      isSensitiveKey(pair.key) ? { ...pair, value: '{{REDACTED}}' } : pair
    ),
    headers: request.headers.map((pair) =>
      isSensitiveKey(pair.key) ? { ...pair, value: '{{REDACTED}}' } : pair
    ),
    body: {
      ...request.body,
      type: 'none',
      raw: '',
      formData: [],
      urlEncoded: [],
    },
    auth: request.auth.type === 'bearer'
      ? { ...createDefaultAuth(), type: 'bearer', bearer: { token: '{{TOKEN}}' } }
      : request.auth.type === 'basic'
      ? { ...createDefaultAuth(), type: 'basic', basic: { username: '{{USERNAME}}', password: '{{PASSWORD}}' } }
      : request.auth.type === 'api-key'
      ? { ...createDefaultAuth(), type: 'api-key', apiKey: { ...request.auth.apiKey, value: '{{API_KEY}}' } }
      : createDefaultAuth(),
    tests: '',
  };
}

export function serializeNativeCollection(collection: Collection, includeSecrets = false): string {
  const safeCollection = {
    ...collection,
    requests: collection.requests.map((request) => exportRequest(request, includeSecrets)),
  };
  return JSON.stringify({
    format: 'toolnest-api-lab/collection',
    version: 1,
    collection: safeCollection,
  }, null, 2);
}

function postmanAuth(auth: RequestAuth): JsonRecord | undefined {
  if (auth.type === 'bearer') {
    return { type: 'bearer', bearer: [{ key: 'token', value: auth.bearer.token, type: 'string' }] };
  }
  if (auth.type === 'basic') {
    return {
      type: 'basic',
      basic: [
        { key: 'username', value: auth.basic.username, type: 'string' },
        { key: 'password', value: auth.basic.password, type: 'string' },
      ],
    };
  }
  if (auth.type === 'api-key') {
    return {
      type: 'apikey',
      apikey: [
        { key: 'key', value: auth.apiKey.key, type: 'string' },
        { key: 'value', value: auth.apiKey.value, type: 'string' },
        { key: 'in', value: auth.apiKey.addTo, type: 'string' },
      ],
    };
  }
  return undefined;
}

function postmanItem(request: RequestConfig, includeSecrets: boolean): JsonRecord {
  const safe = exportRequest(request, includeSecrets);
  const fragmentIndex = safe.url.indexOf('#');
  const queryIndex = safe.url.indexOf('?');
  const hasEmbeddedQuery = queryIndex >= 0 && (fragmentIndex < 0 || queryIndex < fragmentIndex);
  const urlWithoutQuery = hasEmbeddedQuery
    ? `${safe.url.slice(0, queryIndex)}${fragmentIndex >= 0 ? safe.url.slice(fragmentIndex) : ''}`
    : safe.url;
  const embeddedQuery = hasEmbeddedQuery
    ? new URLSearchParams(safe.url.slice(
        queryIndex + 1,
        fragmentIndex >= 0 ? fragmentIndex : undefined
      ))
    : new URLSearchParams();
  const queryPairs = [
    ...Array.from(embeddedQuery, ([key, value]) => createKeyValuePair({ key, value })),
    ...safe.params,
  ];
  const body: JsonRecord | undefined =
    safe.body.type === 'json' || safe.body.type === 'raw'
      ? {
          mode: 'raw',
          raw: safe.body.raw,
          options: { raw: { language: safe.body.type === 'json' ? 'json' : 'text' } },
        }
      : safe.body.type === 'x-www-form-urlencoded'
      ? { mode: 'urlencoded', urlencoded: safe.body.urlEncoded.map(postmanPair) }
      : safe.body.type === 'form-data'
      ? { mode: 'formdata', formdata: safe.body.formData.map(postmanPair) }
      : undefined;
  const requestObject: JsonRecord = {
    method: safe.method,
    header: safe.headers.filter((pair) => pair.key).map(postmanPair),
    url: {
      raw: urlWithoutQuery,
      query: queryPairs.filter((pair) => pair.key).map(postmanPair),
    },
  };
  if (body) requestObject.body = body;
  const auth = postmanAuth(safe.auth);
  if (auth) requestObject.auth = auth;
  return { name: safe.name, request: requestObject };
}

function postmanPair(pair: KeyValuePair): JsonRecord {
  return {
    key: pair.key,
    value: pair.value,
    disabled: !pair.enabled,
    ...(pair.description ? { description: pair.description } : {}),
  };
}

export function serializePostmanCollection(collection: Collection, includeSecrets = false): string {
  return JSON.stringify({
    info: {
      name: collection.name,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: collection.requests.map((request) => postmanItem(request, includeSecrets)),
  }, null, 2);
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function timeoutFromSeconds(value: string): number {
  const seconds = Number(value);
  const milliseconds = seconds * 1000;
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(milliseconds)) {
    throw new Error('cURL max-time must be a non-negative number within the supported range.');
  }
  return milliseconds;
}

export function serializeCurlCommand(request: RequestConfig, includeSecrets = false): string {
  const safe = exportRequest(request, includeSecrets);
  const params = [...safe.params];
  if (safe.auth.type === 'api-key' && safe.auth.apiKey.addTo === 'query') {
    params.push(createKeyValuePair({
      key: safe.auth.apiKey.key,
      value: safe.auth.apiKey.value,
    }));
  }
  const parts = ['curl'];
  if (safe.followRedirects) parts.push('--location');
  if (safe.timeout > 0) parts.push('--max-time', shellQuote(String(safe.timeout / 1000)));
  parts.push('--request', shellQuote(safe.method), shellQuote(buildUrl(safe.url, params)));
  safe.headers.filter((header) => header.enabled && header.key).forEach((header) => {
    const value = !includeSecrets && isSensitiveKey(header.key) ? '{{REDACTED}}' : header.value;
    parts.push('--header', shellQuote(`${header.key}: ${value}`));
  });

  const hasAuthHeader = safe.headers.some((header) =>
    header.enabled &&
    (safe.auth.type === 'api-key'
      ? header.key.toLowerCase() === safe.auth.apiKey.key.toLowerCase()
      : (safe.auth.type === 'bearer' || safe.auth.type === 'basic') &&
        header.key.toLowerCase() === 'authorization')
  );
  if (!hasAuthHeader) {
    if (safe.auth.type === 'bearer') {
      parts.push('--header', shellQuote(`Authorization: Bearer ${safe.auth.bearer.token}`));
    } else if (safe.auth.type === 'basic') {
      parts.push('--user', shellQuote(`${safe.auth.basic.username}:${safe.auth.basic.password}`));
    } else if (safe.auth.type === 'api-key' && safe.auth.apiKey.addTo === 'header') {
      parts.push('--header', shellQuote(`${safe.auth.apiKey.key}: ${safe.auth.apiKey.value}`));
    }
  }

  if (safe.body.type === 'x-www-form-urlencoded') {
    safe.body.urlEncoded
      .filter((pair) => pair.enabled && pair.key)
      .forEach((pair) => parts.push('--data-urlencode', shellQuote(`${pair.key}=${pair.value}`)));
  } else if (safe.body.type === 'form-data') {
    safe.body.formData
      .filter((pair) => pair.enabled && pair.key)
      .forEach((pair) => parts.push('--form', shellQuote(`${pair.key}=${pair.value}`)));
  } else if (safe.body.type !== 'none' && safe.body.raw) {
    parts.push('--data-raw', shellQuote(safe.body.raw));
  }
  return parts.join(' ');
}

export function parseCurlCommand(source: string): RequestConfig {
  if (source.length > MAX_IMPORT_SIZE) {
    throw new Error('cURL command is too large (maximum 10 MB).');
  }
  const tokens = shellTokens(source.trim());
  if (tokens[0]?.toLowerCase() !== 'curl') throw new Error('Command must start with curl.');

  let method: HttpMethod | undefined;
  let url = '';
  let user: string | undefined;
  let followRedirects = false;
  let timeout = 30000;
  const headers: KeyValuePair[] = [];
  const data: string[] = [];
  const urlEncoded: KeyValuePair[] = [];
  const formData: KeyValuePair[] = [];

  const readOptionValue = (index: number, option: string): [string, number] => {
    if (index + 1 >= tokens.length) throw new Error(`Missing value for ${option}.`);
    return [tokens[index + 1]!, index + 1];
  };
  for (let index = 1; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token === '-X' || token === '--request') {
      const [value, next] = readOptionValue(index, token);
      method = parseMethod(value);
      index = next;
    } else if (token.startsWith('--request=')) {
      method = parseMethod(token.slice('--request='.length));
    } else if (/^-X[A-Za-z]+$/.test(token)) {
      method = parseMethod(token.slice(2));
    } else if (token === '--url') {
      const [value, next] = readOptionValue(index, token);
      url = value;
      index = next;
    } else if (token.startsWith('--url=')) {
      url = token.slice('--url='.length);
    } else if (token === '-H' || token === '--header') {
      const [value, next] = readOptionValue(index, token);
      const separator = value.indexOf(':');
      if (separator <= 0) throw new Error('Each cURL header must use "Name: value" syntax.');
      headers.push(createKeyValuePair({ key: value.slice(0, separator).trim(), value: value.slice(separator + 1).trim() }));
      index = next;
    } else if (token.startsWith('--header=')) {
      const value = token.slice('--header='.length);
      const separator = value.indexOf(':');
      if (separator <= 0) throw new Error('Each cURL header must use "Name: value" syntax.');
      headers.push(createKeyValuePair({ key: value.slice(0, separator).trim(), value: value.slice(separator + 1).trim() }));
    } else if (['-d', '--data', '--data-raw', '--data-binary'].includes(token)) {
      const [value, next] = readOptionValue(index, token);
      if (token !== '--data-raw' && value.startsWith('@')) {
        throw new Error('cURL file references are not imported.');
      }
      data.push(value);
      index = next;
    } else if (token.startsWith('--data-raw=') || token.startsWith('--data=')) {
      const value = token.slice(token.indexOf('=') + 1);
      if (token.startsWith('--data=') && value.startsWith('@')) {
        throw new Error('cURL file references are not imported.');
      }
      data.push(value);
    } else if (token === '--data-urlencode') {
      const [value, next] = readOptionValue(index, token);
      const separator = value.indexOf('=');
      if (separator <= 0 || value.startsWith('@') || value.slice(separator + 1).startsWith('@')) {
        throw new Error('URL-encoded data must use "name=value" syntax; file references are not imported.');
      }
      urlEncoded.push(createKeyValuePair({ key: value.slice(0, separator), value: value.slice(separator + 1) }));
      index = next;
    } else if (token === '-F' || token === '--form') {
      const [value, next] = readOptionValue(index, token);
      const separator = value.indexOf('=');
      if (separator <= 0) throw new Error('Each cURL form field must use "name=value" syntax.');
      if (value.slice(separator + 1).startsWith('@')) {
        throw new Error('cURL file uploads are not imported.');
      }
      formData.push(createKeyValuePair({ key: value.slice(0, separator), value: value.slice(separator + 1) }));
      index = next;
    } else if (token === '-u' || token === '--user') {
      const [value, next] = readOptionValue(index, token);
      user = value;
      index = next;
    } else if (token === '-L' || token === '--location') {
      followRedirects = true;
    } else if (token === '-m' || token === '--max-time') {
      const [value, next] = readOptionValue(index, token);
      timeout = timeoutFromSeconds(value);
      index = next;
    } else if (token.startsWith('--max-time=')) {
      timeout = timeoutFromSeconds(token.slice('--max-time='.length));
    } else if (['-s', '-S', '-sS', '--silent', '--show-error', '--compressed', '-k', '--insecure', '-i', '--include', '-g', '--globoff'].includes(token)) {
      continue;
    } else if (token.startsWith('-')) {
      throw new Error(`Unsupported cURL option: ${token}.`);
    } else if (!url && /^https?:\/\//i.test(token)) {
      url = token;
    } else {
      throw new Error('Could not identify the cURL request URL.');
    }
  }
  if (!url) throw new Error('cURL command is missing a URL.');

  const headersContainJson = headers.some((header) =>
    header.key.toLowerCase() === 'content-type' && header.value.toLowerCase().includes('json')
  );
  const rawBody = data.join('&');
  let body: RequestConfig['body'] = createDefaultRequest().body;
  if (formData.length > 0 && (rawBody || urlEncoded.length > 0)) {
    throw new Error('Mixing multipart and regular cURL request bodies is not supported.');
  } else if (formData.length > 0) {
    body = { ...body, type: 'form-data', formData };
  } else if (urlEncoded.length > 0) {
    body = { ...body, type: 'x-www-form-urlencoded', urlEncoded };
  } else if (rawBody) {
    let isJson = headersContainJson;
    if (!isJson) {
      try {
        JSON.parse(rawBody);
        isJson = true;
      } catch {
        isJson = false;
      }
    }
    body = { ...body, type: isJson ? 'json' : 'raw', raw: rawBody };
  }

  const auth = createDefaultAuth();
  if (user !== undefined) {
    const separator = user.indexOf(':');
    auth.type = 'basic';
    auth.basic.username = separator < 0 ? user : user.slice(0, separator);
    auth.basic.password = separator < 0 ? '' : user.slice(separator + 1);
  }
  return createDefaultRequest({
    name: 'Imported cURL Request',
    method: method ?? (rawBody || formData.length > 0 || urlEncoded.length > 0 ? 'POST' : 'GET'),
    url,
    params: [],
    headers: headers.length > 0 ? headers : [createKeyValuePair()],
    body,
    auth,
    timeout,
    followRedirects,
  });
}

export function parseImport(source: string, format: string): Collection | RequestConfig {
  switch (format) {
    case 'postman': return parsePostmanCollection(source);
    case 'native': return parseNativeCollection(source);
    case 'openapi': return parseOpenApiSpec(source);
    case 'curl': return parseCurlCommand(source);
    default: throw new Error('Unsupported import format.');
  }
}

export function formatForExport(
  collection: Collection,
  request: RequestConfig,
  format: string,
  includeSecrets: boolean
): { filename: string; content: string; mimeType: string } {
  const exportName = format === 'curl' ? request.name : collection.name;
  const safeName = (exportName || 'toolnest-export')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'toolnest-export';
  switch (format) {
    case 'postman':
      return {
        filename: `${safeName}.postman_collection.json`,
        content: serializePostmanCollection(collection, includeSecrets),
        mimeType: 'application/json',
      };
    case 'native':
      return {
        filename: `${safeName}.toolnest.json`,
        content: serializeNativeCollection(collection, includeSecrets),
        mimeType: 'application/json',
      };
    case 'curl':
      return {
        filename: `${safeName}.curl.txt`,
        content: serializeCurlCommand(request, includeSecrets),
        mimeType: 'text/plain',
      };
    default:
      throw new Error('Unsupported export format.');
  }
}

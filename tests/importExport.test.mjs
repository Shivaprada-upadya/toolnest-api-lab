import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function transpile(source) {
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const helperSource = readFileSync(new URL('../src/utils/helpers.ts', import.meta.url), 'utf8');
const helperJavascript = transpile(helperSource);
const helperUrl = `data:text/javascript;base64,${Buffer.from(helperJavascript).toString('base64')}`;
const engineSource = readFileSync(new URL('../src/engine/importExport.ts', import.meta.url), 'utf8')
  .replace("from '../utils/helpers';", `from '${helperUrl}';`);
const engineJavascript = transpile(engineSource);
const engineUrl = `data:text/javascript;base64,${Buffer.from(engineJavascript).toString('base64')}`;
const engine = await import(engineUrl);
const helpers = await import(helperUrl);

test('imports nested Postman items and exports safe defaults and explicit full data', () => {
  const postman = {
    info: {
      name: 'Sample APIs',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: [{
      name: 'Users',
      item: [{
        name: 'Get user',
        request: {
          method: 'GET',
          header: [{ key: 'Accept', value: 'application/json' }],
          url: {
            raw: 'https://api.example.test/users?filter=active',
            query: [{ key: 'filter', value: 'active' }],
          },
          auth: { type: 'bearer', bearer: [{ key: 'token', value: 'sensitive-token' }] },
        },
      }],
    }],
  };
  const collection = engine.parsePostmanCollection(JSON.stringify(postman));
  assert.equal(collection.name, 'Sample APIs');
  assert.equal(collection.requests.length, 1);
  assert.equal(collection.requests[0].url, 'https://api.example.test/users');
  assert.equal(collection.requests[0].params[0].value, 'active');
  assert.equal(collection.requests[0].auth.bearer.token, 'sensitive-token');

  const request = {
    ...collection.requests[0],
    url: 'https://api.example.test/users?embedded=yes',
    params: [helpers.createKeyValuePair({ key: 'page', value: '2' })],
    body: { ...collection.requests[0].body, type: 'json', raw: '{"password":"private"}' },
  };
  const withBody = { ...collection, requests: [request] };
  const postmanRoundTrip = engine.parsePostmanCollection(
    engine.serializePostmanCollection(withBody, true)
  ).requests[0];
  assert.equal(postmanRoundTrip.url, 'https://api.example.test/users');
  assert.deepEqual(postmanRoundTrip.params.map((pair) => [pair.key, pair.value]), [
    ['embedded', 'yes'],
    ['page', '2'],
  ]);

  const redacted = engine.serializePostmanCollection(withBody);
  assert.equal(redacted.includes('sensitive-token'), false);
  assert.equal(redacted.includes('"password":"private"'), false);
  assert.equal(redacted.includes('{{TOKEN}}'), true);

  const complete = engine.serializePostmanCollection(withBody, true);
  assert.equal(complete.includes('sensitive-token'), true);
  assert.equal(complete.includes('private'), true);
});

test('round-trips native collections while masking secrets by default', () => {
  const request = helpers.createDefaultRequest({
    name: 'Create user',
    method: 'POST',
    url: 'https://api.example.test/users?access_token=url-secret',
    params: [helpers.createKeyValuePair({ key: 'api_key', value: 'query-secret' })],
    headers: [helpers.createKeyValuePair({ key: 'Authorization', value: 'Bearer header-secret' })],
    auth: {
      ...helpers.createDefaultAuth(),
      type: 'basic',
      basic: { username: 'operator', password: 'secret-value' },
    },
    body: { ...helpers.createDefaultRequest().body, type: 'json', raw: '{"name":"Ada"}' },
  });
  const collection = {
    id: 'id-1',
    name: 'Native test',
    requests: [request],
    createdAt: 1,
    updatedAt: 2,
  };
  const redacted = engine.serializeNativeCollection(collection);
  assert.equal(redacted.includes('secret-value'), false);
  assert.equal(redacted.includes('url-secret'), false);
  assert.equal(redacted.includes('query-secret'), false);
  assert.equal(redacted.includes('header-secret'), false);
  assert.equal(redacted.includes('Ada'), false);
  assert.match(redacted, /access_token=REDACTED/);
  assert.equal(engine.parseNativeCollection(redacted).requests[0].auth.basic.password, '{{PASSWORD}}');

  const complete = engine.serializeNativeCollection(collection, true);
  assert.equal(engine.parseNativeCollection(complete).requests[0].auth.basic.password, 'secret-value');
});

test('imports OpenAPI 3.1 paths, examples, parameters, and supported auth schemes', () => {
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Users API' },
    servers: [{ url: 'https://api.example.test/v1' }],
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    security: [{ bearerAuth: [] }],
    paths: {
      '/users': {
        get: {
          summary: 'List users',
          parameters: [
            { name: 'limit', in: 'query', schema: { default: 10 } },
            { name: 'X-Tenant', in: 'header', required: true, example: 'tenant-1' },
          ],
          responses: {},
        },
        post: {
          requestBody: {
            content: { 'application/json': { example: { name: 'Ada' } } },
          },
          responses: {},
        },
      },
    },
  };
  const collection = engine.parseOpenApiSpec(JSON.stringify(spec));
  assert.equal(collection.name, 'Users API');
  assert.equal(collection.requests.length, 2);
  assert.equal(collection.requests[0].url, 'https://api.example.test/v1/users');
  assert.equal(collection.requests[0].params[0].enabled, true);
  assert.equal(collection.requests[0].headers[0].key, 'X-Tenant');
  assert.equal(collection.requests[0].auth.type, 'bearer');
  assert.equal(collection.requests[1].body.raw, '{\n  "name": "Ada"\n}');

  assert.throws(() => engine.parseOpenApiSpec('openapi: 3.1.0'), /Invalid JSON/);
});

test('imports and exports cURL commands without running shell syntax', () => {
  const command = `curl --location --max-time 12 -X POST 'https://api.example.test/users?active=true' -H 'Content-Type: application/json' -u 'operator:secret-value' --data-raw '{"name":"Ada"}'`;
  const request = engine.parseCurlCommand(command);
  assert.equal(request.method, 'POST');
  assert.equal(request.url, 'https://api.example.test/users?active=true');
  assert.equal(request.body.type, 'json');
  assert.equal(request.auth.basic.password, 'secret-value');
  assert.equal(request.timeout, 12000);
  assert.equal(request.followRedirects, true);

  const completeCurl = engine.serializeCurlCommand(request, true);
  const roundTrip = engine.parseCurlCommand(completeCurl);
  assert.equal(roundTrip.method, 'POST');
  assert.equal(roundTrip.body.raw, '{"name":"Ada"}');
  assert.equal(roundTrip.auth.basic.password, 'secret-value');

  const safeCurl = engine.serializeCurlCommand(request);
  assert.equal(safeCurl.includes('secret-value'), false);
  assert.equal(safeCurl.includes('{"name":"Ada"}'), false);

  const formRequest = engine.parseCurlCommand(
    `curl 'https://api.example.test/search' --data-urlencode 'q=hello world'`
  );
  assert.equal(formRequest.body.type, 'x-www-form-urlencoded');
  assert.equal(formRequest.body.urlEncoded[0].value, 'hello world');
  assert.throws(
    () => engine.parseCurlCommand('curl https://api.example.test; whoami'),
    /Shell operators/
  );
  assert.throws(
    () => engine.parseCurlCommand('curl --unsupported https://api.example.test'),
    /Unsupported cURL option/
  );
  assert.throws(
    () => engine.parseCurlCommand('curl --data @request.json https://api.example.test'),
    /file references/
  );
  assert.throws(
    () => engine.parseCurlCommand(`curl -F 'file=@upload.bin' https://api.example.test`),
    /file uploads/
  );
});

test('rejects malformed or unsupported import documents with actionable errors', () => {
  assert.throws(() => engine.parsePostmanCollection('{}'), /Not a valid Postman collection/);
  assert.throws(() => engine.parseNativeCollection('{}'), /Not a supported ToolNest collection/);
  assert.throws(() => engine.parseCurlCommand('curl --request FOO https://api.example.test'), /Unsupported HTTP method/);
});

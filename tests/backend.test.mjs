import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { after, before, test } from 'node:test';
import { createApiServer } from '../server/server.mjs';

const queries = [];
const records = {
  collections: new Map([
    ['existing', { id: 'existing', name: 'Existing', requests: [], updatedAt: 0 }],
  ]),
  environments: new Map(),
};
let databaseUnavailable = false;
const pool = {
  async query(sql, values = []) {
    queries.push({ sql, values });
    if (sql === 'SELECT 1') {
      if (databaseUnavailable) throw new Error('database offline');
      return { rows: [{ '?column?': 1 }] };
    }
    const table = sql.match(/(?:FROM|INTO) (collections|environments)/)?.[1];
    if (table && sql.startsWith('SELECT data FROM') && sql.includes('ORDER BY')) {
      return {
        rows: [...records[table].values()]
          .sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))
          .map((data) => ({ data })),
      };
    }
    if (table && sql.startsWith('SELECT data FROM')) {
      const data = records[table].get(values[0]);
      return { rows: data ? [{ data }] : [] };
    }
    if (table && sql.startsWith('INSERT INTO')) {
      records[table].set(values[0], JSON.parse(values[1]));
      return { rowCount: 1 };
    }
    if (table && sql.startsWith('DELETE FROM')) {
      return { rowCount: Number(records[table].delete(values[0])) };
    }
    return { rows: [], rowCount: 1 };
  },
};

const server = createApiServer({ pool, allowedOrigins: ['http://localhost:4321'] });
let baseUrl;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
});

test('health endpoint confirms PostgreSQL connectivity', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' });

  databaseUnavailable = true;
  const unavailable = await fetch(`${baseUrl}/health`);
  databaseUnavailable = false;
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { status: 'error', database: 'unavailable' });
});

test('collection routes use parameterized writes and return saved data', async () => {
  const collection = {
    id: 'collection-1',
    name: 'Example',
    requests: [],
    createdAt: 1,
    updatedAt: 2,
  };
  const saved = await fetch(`${baseUrl}/api/collections/collection-1`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(collection),
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), collection);
  const write = queries.find(({ sql }) => sql.includes('INSERT INTO collections'));
  assert.ok(write);
  assert.deepEqual(write.values, ['collection-1', JSON.stringify(collection), 1, 2]);

  const list = await fetch(`${baseUrl}/api/collections`);
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [
    collection,
    { id: 'existing', name: 'Existing', requests: [], updatedAt: 0 },
  ]);
});

test('environment records support read, write, and delete operations', async () => {
  const environment = {
    id: 'environment-1',
    name: 'Local',
    variables: [],
    createdAt: 1,
    updatedAt: 2,
  };
  const saved = await fetch(`${baseUrl}/api/environments/environment-1`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(environment),
  });
  assert.equal(saved.status, 200);

  const fetched = await fetch(`${baseUrl}/api/environments/environment-1`);
  assert.equal(fetched.status, 200);
  assert.deepEqual(await fetched.json(), environment);

  const deleted = await fetch(`${baseUrl}/api/environments/environment-1`, {
    method: 'DELETE',
  });
  assert.equal(deleted.status, 204);
  const missing = await fetch(`${baseUrl}/api/environments/environment-1`);
  assert.equal(missing.status, 404);
});

test('rejects invalid resources and unapproved browser origins', async () => {
  const invalid = await fetch(`${baseUrl}/api/environments/env-1`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'env-1', name: 'Missing variables' }),
  });
  assert.equal(invalid.status, 400);

  const blocked = await fetch(`${baseUrl}/api/collections`, {
    headers: { Origin: 'https://untrusted.example' },
  });
  assert.equal(blocked.status, 403);
});

test('refuses non-loopback Host headers and invalid methods', async () => {
  const wrongHost = await new Promise((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path: '/health',
        headers: { Host: 'attacker.example' },
      },
      resolve
    );
    request.on('error', reject);
    request.end();
  });
  assert.equal(wrongHost.statusCode, 403);

  const wrongMethod = await fetch(`${baseUrl}/api/collections`, { method: 'POST' });
  assert.equal(wrongMethod.status, 405);

  const inheritedRoute = await fetch(`${baseUrl}/api/__proto__`);
  assert.equal(inheritedRoute.status, 404);
});

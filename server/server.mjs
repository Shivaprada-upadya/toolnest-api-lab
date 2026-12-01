import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';

const LOOPBACK_HOST = '127.0.0.1';
const DEFAULT_PORT = 3001;
const MAX_BODY_BYTES = 1024 * 1024;
const DEFAULT_ORIGINS = [
  'http://localhost:4321',
  'http://127.0.0.1:4321',
  'http://localhost:4322',
  'http://127.0.0.1:4322',
];
const RESOURCES = {
  collections: {
    table: 'collections',
    isValid: (value) =>
      isRecord(value) && typeof value.name === 'string' && Array.isArray(value.requests),
  },
  environments: {
    table: 'environments',
    isValid: (value) =>
      isRecord(value) && typeof value.name === 'string' && Array.isArray(value.variables),
  },
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function parseJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(new HttpError(413, 'Request body exceeds the 1 MiB limit.'));
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) return;
      if (size === 0) {
        reject(new HttpError(400, 'A JSON request body is required.'));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Request body must contain valid JSON.'));
      }
    });
    request.on('error', reject);
  });
}

function validId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

function validateEntity(value, id, resource) {
  if (
    !isRecord(value) ||
    !validId(id) ||
    value.id !== id ||
    !resource.isValid(value) ||
    value.name.trim().length === 0 ||
    value.name.length > 200 ||
    !Number.isFinite(value.createdAt) ||
    !Number.isFinite(value.updatedAt) ||
    value.createdAt < 0 ||
    value.updatedAt < 0
  ) {
    throw new HttpError(400, 'Resource data is invalid.');
  }
  return value;
}

function isAllowedHost(header, port) {
  if (typeof header !== 'string') return false;
  try {
    const parsed = new URL(`http://${header}`);
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      parsed.port === String(port) &&
      parsed.pathname === '/' &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function createApiServer({ pool, allowedOrigins = DEFAULT_ORIGINS }) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('A PostgreSQL-compatible pool is required.');
  }
  const originSet = new Set(allowedOrigins);

  const server = createServer(async (request, response) => {
    const port = server.address()?.port;
    if (!isAllowedHost(request.headers.host, port)) {
      sendJson(response, 403, { error: 'Requests must target the local backend host.' });
      return;
    }

    const origin = request.headers.origin;
    if (origin && !originSet.has(origin)) {
      sendJson(response, 403, { error: 'This browser origin is not allowed.' });
      return;
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }

    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.writeHead(204);
      response.end();
      return;
    }

    let url;
    try {
      url = new URL(request.url ?? '/', 'http://localhost');
    } catch {
      sendJson(response, 400, { error: 'Request URL is invalid.' });
      return;
    }

    try {
      if (url.pathname === '/health' && request.method === 'GET') {
        try {
          await pool.query('SELECT 1');
        } catch (error) {
          console.error('Backend database health check failed:', error);
          sendJson(response, 503, { status: 'error', database: 'unavailable' });
          return;
        }
        sendJson(response, 200, { status: 'ok', database: 'connected' });
        return;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      const resource =
        parts.length >= 2 && parts[0] === 'api' && Object.hasOwn(RESOURCES, parts[1])
          ? RESOURCES[parts[1]]
          : null;
      if (!resource || parts.length > 3) {
        sendJson(response, 404, { error: 'Route not found.' });
        return;
      }

      if (parts.length === 2 && request.method === 'GET') {
        const { rows } = await pool.query(
          `SELECT data FROM ${resource.table} ORDER BY updated_at DESC`
        );
        sendJson(response, 200, rows.map((row) => row.data));
        return;
      }

      let id = null;
      try {
        id = parts[2] ? decodeURIComponent(parts[2]) : null;
      } catch {
        throw new HttpError(400, 'Resource ID is invalid.');
      }
      if (parts.length === 3 && !validId(id)) {
        throw new HttpError(400, 'Resource ID is invalid.');
      }

      if (id && request.method === 'GET') {
        const { rows } = await pool.query(
          `SELECT data FROM ${resource.table} WHERE id = $1`,
          [id]
        );
        if (rows.length === 0) {
          sendJson(response, 404, { error: 'Resource not found.' });
          return;
        }
        sendJson(response, 200, rows[0].data);
        return;
      }

      if (id && request.method === 'PUT') {
        if (!String(request.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
          throw new HttpError(415, 'Content-Type must be application/json.');
        }
        const entity = validateEntity(await parseJsonBody(request), id, resource);
        await pool.query(
          `INSERT INTO ${resource.table} (id, data, created_at, updated_at)
           VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0), to_timestamp($4 / 1000.0))
           ON CONFLICT (id) DO UPDATE
           SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
          [id, JSON.stringify(entity), entity.createdAt, entity.updatedAt]
        );
        sendJson(response, 200, entity);
        return;
      }

      if (id && request.method === 'DELETE') {
        const result = await pool.query(
          `DELETE FROM ${resource.table} WHERE id = $1`,
          [id]
        );
        if (result.rowCount === 0) {
          sendJson(response, 404, { error: 'Resource not found.' });
          return;
        }
        response.writeHead(204);
        response.end();
        return;
      }

      response.setHeader('Allow', 'GET, PUT, DELETE, OPTIONS');
      sendJson(response, 405, { error: 'Method not allowed.' });
    } catch (error) {
      if (response.headersSent || response.destroyed) return;
      if (error instanceof HttpError) {
        sendJson(response, error.status, { error: error.message });
        return;
      }
      console.error('Backend request failed:', error);
      sendJson(response, 500, { error: 'Backend request failed.' });
    }
  });

  return server;
}

function readPort(value) {
  const port = Number(value ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function readAllowedOrigins(value) {
  if (!value) return DEFAULT_ORIGINS;
  const origins = value.split(',').map((item) => item.trim()).filter(Boolean);
  for (const origin of origins) {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || !['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`ALLOWED_ORIGINS contains an invalid origin: ${origin}`);
    }
  }
  return origins;
}

async function start() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required; the backend will not start without PostgreSQL.');
  }
  const port = readPort(process.env.PORT);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const server = createApiServer({
    pool,
    allowedOrigins: readAllowedOrigins(process.env.ALLOWED_ORIGINS),
  });

  server.listen(port, LOOPBACK_HOST, () => {
    console.log(`ToolNest local API listening on http://${LOOPBACK_HOST}:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

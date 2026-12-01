import type {
  HttpMethod,
  KeyValuePair,
  RequestConfig,
  RequestBody,
  RequestAuth,
  BodyType,
  Environment,
} from '../types/request';

// ============================================================
// Utility helpers
// ============================================================

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createKeyValuePair(partial?: Partial<KeyValuePair>): KeyValuePair {
  return {
    id: generateId(),
    key: '',
    value: '',
    enabled: true,
    description: '',
    ...partial,
  };
}

export function createDefaultBody(): RequestBody {
  return {
    type: 'none',
    raw: '',
    formData: [createKeyValuePair()],
    urlEncoded: [createKeyValuePair()],
  };
}

export function createDefaultAuth(): RequestAuth {
  return {
    type: 'none',
    bearer: { token: '' },
    basic: { username: '', password: '' },
    apiKey: { key: '', value: '', addTo: 'header' },
  };
}

export function createDefaultRequest(partial?: Partial<RequestConfig>): RequestConfig {
  const now = Date.now();
  return {
    id: generateId(),
    name: 'New Request',
    method: 'GET',
    url: '',
    params: [createKeyValuePair()],
    headers: [
      createKeyValuePair({ key: 'User-Agent', value: 'ToolNest-API-Lab/1.0' }),
      createKeyValuePair(),
    ],
    body: createDefaultBody(),
    auth: createDefaultAuth(),
    tests: '',
    timeout: 30000,
    followRedirects: true,
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

/** Encode username & password to Base64 safely with UTF-8 support */
export function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

/** Build a full URL with enabled query params appended */
export function buildUrl(baseUrl: string, params: KeyValuePair[]): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return '';

  const enabledParams = params.filter((p) => p.enabled && p.key.trim());
  if (enabledParams.length === 0) return trimmed;

  try {
    // Handle URLs that might not have a protocol
    const urlStr = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(urlStr);
    enabledParams.forEach((p) => {
      url.searchParams.append(p.key.trim(), p.value);
    });
    // If user typed without protocol, strip the auto-added https://
    return trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? url.toString()
      : url.toString().replace('https://', '');
  } catch {
    // Fallback: manual concatenation
    const separator = trimmed.includes('?') ? '&' : '?';
    const qs = enabledParams
      .map((p) => `${encodeURIComponent(p.key.trim())}=${encodeURIComponent(p.value)}`)
      .join('&');
    return `${trimmed}${separator}${qs}`;
  }
}

/** Convert enabled KeyValuePairs to a plain object */
export function kvPairsToRecord(pairs: KeyValuePair[]): Record<string, string> {
  return pairs
    .filter((p) => p.enabled && p.key.trim())
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.key.trim()] = p.value;
      return acc;
    }, {});
}

/** Convert enabled url-encoded pairs to a URLSearchParams string */
export function kvPairsToUrlEncoded(pairs: KeyValuePair[]): string {
  const params = new URLSearchParams();
  pairs.filter((p) => p.enabled && p.key.trim()).forEach((p) => {
    params.append(p.key.trim(), p.value);
  });
  return params.toString();
}

/** Determine Content-Type from body type */
export function getContentTypeForBody(bodyType: BodyType): string | null {
  switch (bodyType) {
    case 'json': return 'application/json';
    case 'x-www-form-urlencoded': return 'application/x-www-form-urlencoded';
    case 'raw': return 'text/plain';
    default: return null;
  }
}

/** Format bytes to human-readable string */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Format milliseconds to human-readable string */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/** Format timestamp to compact relative time */
export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

/** Get CSS variable name for HTTP method color */
export function getMethodColor(method: HttpMethod): string {
  const colors: Record<HttpMethod, string> = {
    GET: 'var(--method-get)',
    POST: 'var(--method-post)',
    PUT: 'var(--method-put)',
    PATCH: 'var(--method-patch)',
    DELETE: 'var(--method-delete)',
    HEAD: 'var(--method-head)',
    OPTIONS: 'var(--method-options)',
  };
  return colors[method] ?? 'var(--text-secondary)';
}

/** Get status code category color */
export function getStatusColor(status: number): string {
  if (status >= 200 && status < 300) return 'var(--accent-green)';
  if (status >= 300 && status < 400) return 'var(--accent-blue)';
  if (status >= 400 && status < 500) return 'var(--accent-orange)';
  if (status >= 500) return 'var(--accent-red)';
  return 'var(--text-secondary)';
}

/** Pretty-print JSON safely */
export function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/** Check if a string is valid JSON */
export function isJson(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

/** Detect content type from response headers */
export function detectContentType(headers: Record<string, string>): string {
  const ct = headers['content-type'] ?? headers['Content-Type'] ?? '';
  if (ct.includes('json')) return 'json';
  if (ct.includes('xml')) return 'xml';
  if (ct.includes('html')) return 'html';
  if (ct.includes('text')) return 'text';
  return 'text';
}

/** Build a lookup map of enabled environment variables */
export function buildVariableMap(env: Environment | null | undefined): Record<string, string> {
  if (!env) return {};
  return kvPairsToRecord(env.variables);
}

/** Interpolate {{variable}} placeholders using the provided variable map */
export function interpolateString(input: string, vars: Record<string, string>): string {
  if (!input || Object.keys(vars).length === 0) return input;
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(vars, key) ? (vars[key] ?? '') : match;
  });
}

function interpolatePairs(pairs: KeyValuePair[], vars: Record<string, string>): KeyValuePair[] {
  return pairs.map((p) => ({
    ...p,
    key: interpolateString(p.key, vars),
    value: interpolateString(p.value, vars),
  }));
}

/** Resolve all {{variable}} placeholders in a RequestConfig without mutating the original */
export function resolveRequestConfig(
  config: RequestConfig,
  vars: Record<string, string>
): RequestConfig {
  if (Object.keys(vars).length === 0) return config;

  return {
    ...config,
    url: interpolateString(config.url, vars),
    params: interpolatePairs(config.params, vars),
    headers: interpolatePairs(config.headers, vars),
    body: {
      ...config.body,
      raw: interpolateString(config.body.raw, vars),
      formData: interpolatePairs(config.body.formData, vars),
      urlEncoded: interpolatePairs(config.body.urlEncoded, vars),
    },
    auth: {
      ...config.auth,
      bearer: {
        token: interpolateString(config.auth.bearer.token, vars),
      },
      basic: {
        username: interpolateString(config.auth.basic.username, vars),
        password: interpolateString(config.auth.basic.password, vars),
      },
      apiKey: {
        ...config.auth.apiKey,
        key: interpolateString(config.auth.apiKey.key, vars),
        value: interpolateString(config.auth.apiKey.value, vars),
      },
    },
  };
}

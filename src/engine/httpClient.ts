import type {
  RequestConfig,
  HttpResponse,
  RequestError,
  ResponseTiming,
  KeyValuePair,
} from '../types/request';
import {
  buildUrl,
  kvPairsToRecord,
  kvPairsToUrlEncoded,
  encodeBasicAuth,
  createKeyValuePair,
  resolveRequestConfig,
} from '../utils/helpers';

// ============================================================
// HTTP Request Engine
// Core fetch-based engine — runs fully in the browser.
// No proxy needed for Phase 1 (CORS is handled by the target server).
// ============================================================

export interface SendRequestResult {
  response?: HttpResponse;
  error?: RequestError;
}

/**
 * Apply authentication headers if not explicitly overridden by user headers.
 */
function applyAuthHeaders(config: RequestConfig, headers: Record<string, string>): void {
  const hasHeader = (name: string) =>
    Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());

  const { auth } = config;
  if (!auth || auth.type === 'none') return;

  switch (auth.type) {
    case 'bearer': {
      const token = auth.bearer.token.trim();
      if (token && !hasHeader('authorization')) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      break;
    }
    case 'basic': {
      const { username, password } = auth.basic;
      if ((username || password) && !hasHeader('authorization')) {
        headers['Authorization'] = `Basic ${encodeBasicAuth(username, password)}`;
      }
      break;
    }
    case 'api-key': {
      const key = auth.apiKey.key.trim();
      if (key && auth.apiKey.addTo === 'header' && !hasHeader(key)) {
        headers[key] = auth.apiKey.value;
      }
      break;
    }
  }
}

/**
 * Combine user query params with API key query param if configured.
 */
function buildEffectiveParams(config: RequestConfig): KeyValuePair[] {
  const { auth } = config;
  if (
    auth?.type === 'api-key' &&
    auth.apiKey.addTo === 'query' &&
    auth.apiKey.key.trim()
  ) {
    return [
      ...config.params,
      createKeyValuePair({
        key: auth.apiKey.key.trim(),
        value: auth.apiKey.value,
        enabled: true,
      }),
    ];
  }
  return config.params;
}

/**
 * Build the fetch RequestInit from the RequestConfig.
 * Handles headers, auth, body serialization, and content-type injection.
 */
function buildFetchInit(config: RequestConfig): RequestInit {
  const headers = kvPairsToRecord(config.headers);
  applyAuthHeaders(config, headers);

  // Inject content-type if not already set by user
  const userHasContentType = Object.keys(headers)
    .some((k) => k.toLowerCase() === 'content-type');

  let body: BodyInit | undefined;

  if (config.method !== 'GET' && config.method !== 'HEAD') {
    switch (config.body.type) {
      case 'json':
        body = config.body.raw;
        if (!userHasContentType) {
          headers['Content-Type'] = 'application/json';
        }
        break;
      case 'raw':
        body = config.body.raw;
        if (!userHasContentType) {
          headers['Content-Type'] = 'text/plain';
        }
        break;
      case 'x-www-form-urlencoded':
        body = kvPairsToUrlEncoded(config.body.urlEncoded);
        if (!userHasContentType) {
          headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }
        break;
      case 'form-data': {
        const fd = new FormData();
        config.body.formData
          .filter((p) => p.enabled && p.key.trim())
          .forEach((p) => fd.append(p.key.trim(), p.value));
        body = fd;
        // Browser sets Content-Type with boundary automatically for FormData
        delete headers['Content-Type'];
        break;
      }
      case 'none':
      default:
        body = undefined;
        break;
    }
  }

  return {
    method: config.method,
    headers,
    body,
    redirect: config.followRedirects ? 'follow' : 'manual',
  };
}

/**
 * Normalize URL — ensure it has a protocol.
 */
function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('URL is empty');
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Read response headers into a plain object.
 */
function readHeaders(response: Response): Record<string, string> {
  const result: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

/**
 * Classify fetch errors into typed RequestError.
 */
function classifyError(error: unknown, url: string, wasCancelled: boolean): RequestError {
  if (error instanceof DOMException && error.name === 'AbortError') {
    if (wasCancelled) {
      return {
        type: 'aborted',
        message: 'Request cancelled',
        details: `The request to ${url} was cancelled by the user.`,
      };
    }
    return {
      type: 'timeout',
      message: 'Request timed out',
      details: `The request to ${url} did not complete within the allowed time.`,
    };
  }

  if (error instanceof TypeError) {
    const msg = error.message.toLowerCase();
    if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed')) {
      return {
        type: 'network',
        message: 'Network error — could not reach the server',
        details: `${error.message}\n\nPossible causes:\n• CORS policy blocked the request\n• The server is unreachable\n• Invalid URL`,
      };
    }
  }

  return {
    type: 'unknown',
    message: error instanceof Error ? error.message : String(error),
    details: 'An unexpected error occurred while sending the request.',
  };
}

/**
 * Main function: send an HTTP request and return the response.
 */
export async function sendRequest(
  rawConfig: RequestConfig,
  externalSignal?: AbortSignal,
  envVars: Record<string, string> = {}
): Promise<SendRequestResult> {
  const config = resolveRequestConfig(rawConfig, envVars);
  const startTime = performance.now();
  const abortController = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let wasCancelled = false;

  const onExternalAbort = () => {
    wasCancelled = true;
    abortController.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      return {
        error: {
          type: 'aborted',
          message: 'Request cancelled',
          details: `The request to ${config.url} was cancelled before sending.`,
        },
      };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const effectiveParams = buildEffectiveParams(config);
    const finalUrl = normalizeUrl(buildUrl(config.url, effectiveParams));
    const init = buildFetchInit(config);

    // Set up timeout abort
    if (config.timeout > 0) {
      timeoutId = setTimeout(() => abortController.abort(), config.timeout);
    }
    init.signal = abortController.signal;

    const fetchResponse = await fetch(finalUrl, init);

    const ttfbMs = performance.now() - startTime;

    // Read body as text
    const bodyText = await fetchResponse.text();
    const endTime = performance.now();

    if (timeoutId !== null) clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);

    const timing: ResponseTiming = {
      startTime,
      endTime,
      durationMs: endTime - startTime,
      ttfbMs,
    };

    const response: HttpResponse = {
      status: fetchResponse.status,
      statusText: fetchResponse.statusText || httpStatusText(fetchResponse.status),
      headers: readHeaders(fetchResponse),
      body: bodyText,
      bodySize: new TextEncoder().encode(bodyText).length,
      timing,
      redirected: fetchResponse.redirected,
      url: fetchResponse.url || finalUrl,
    };

    return { response };
  } catch (error) {
    if (timeoutId !== null) clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
    return { error: classifyError(error, config.url, wasCancelled) };
  }
}

/**
 * Fallback status text map for browsers that return empty statusText.
 */
function httpStatusText(status: number): string {
  const map: Record<number, string> = {
    100: 'Continue', 101: 'Switching Protocols',
    200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content',
    301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
    400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
    404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict',
    422: 'Unprocessable Entity', 429: 'Too Many Requests',
    500: 'Internal Server Error', 502: 'Bad Gateway',
    503: 'Service Unavailable', 504: 'Gateway Timeout',
  };
  return map[status] ?? 'Unknown';
}

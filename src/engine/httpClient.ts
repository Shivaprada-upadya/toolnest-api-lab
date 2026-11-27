import type {
  RequestConfig,
  HttpResponse,
  RequestError,
  ResponseTiming,
} from '../types/request';
import {
  buildUrl,
  kvPairsToRecord,
  kvPairsToUrlEncoded,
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
 * Build the fetch RequestInit from the RequestConfig.
 * Handles headers, body serialization, and content-type injection.
 */
function buildFetchInit(config: RequestConfig): RequestInit {
  const headers = kvPairsToRecord(config.headers);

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
function classifyError(error: unknown, url: string): RequestError {
  if (error instanceof DOMException && error.name === 'AbortError') {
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
export async function sendRequest(config: RequestConfig): Promise<SendRequestResult> {
  const startTime = performance.now();
  let abortController: AbortController | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    const finalUrl = normalizeUrl(buildUrl(config.url, config.params));
    const init = buildFetchInit(config);

    // Set up abort controller for timeout
    if (config.timeout > 0) {
      abortController = new AbortController();
      timeoutId = setTimeout(() => abortController?.abort(), config.timeout);
      init.signal = abortController.signal;
    }

    const fetchResponse = await fetch(finalUrl, init);

    const ttfbMs = performance.now() - startTime;

    // Read body as text
    const bodyText = await fetchResponse.text();
    const endTime = performance.now();

    if (timeoutId !== null) clearTimeout(timeoutId);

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
    return { error: classifyError(error, config.url) };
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

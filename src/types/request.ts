// ============================================================
// Core domain types for ToolNest API Lab
// ============================================================

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  description?: string;
}

export type BodyType = 'none' | 'json' | 'form-data' | 'x-www-form-urlencoded' | 'raw' | 'binary';

export type AuthType = 'none' | 'bearer' | 'basic' | 'api-key';
export type ApiKeyLocation = 'header' | 'query';

export interface RequestAuth {
  type: AuthType;
  bearer: {
    token: string;
  };
  basic: {
    username: string;
    password: string;
  };
  apiKey: {
    key: string;
    value: string;
    addTo: ApiKeyLocation;
  };
}

export interface RequestBody {
  type: BodyType;
  raw: string;
  formData: KeyValuePair[];
  urlEncoded: KeyValuePair[];
}

export interface RequestConfig {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  body: RequestBody;
  auth: RequestAuth;
  tests: string;
  timeout: number; // ms, 0 = no timeout
  followRedirects: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ResponseTiming {
  startTime: number;
  endTime: number;
  durationMs: number;
  ttfbMs?: number; // time to first byte
}

export type ResponseStatus = 'idle' | 'loading' | 'success' | 'error';

export interface HttpResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  bodySize: number; // bytes
  timing: ResponseTiming;
  redirected: boolean;
  url: string;
}

export interface RequestError {
  type: 'network' | 'timeout' | 'aborted' | 'cors' | 'parse' | 'unknown';
  message: string;
  details?: string;
}

export interface RequestState {
  status: ResponseStatus;
  response: HttpResponse | null;
  error: RequestError | null;
}

export type TabId = 'params' | 'headers' | 'body' | 'auth' | 'tests' | 'settings';
export type ResponseTabId = 'body' | 'headers' | 'timing' | 'cookies' | 'tests';
export type BodyViewMode = 'pretty' | 'raw' | 'preview';

export type SidebarSection = 'tabs' | 'collections' | 'history';

export interface Collection {
  id: string;
  name: string;
  requests: RequestConfig[];
  createdAt: number;
  updatedAt: number;
}

export interface HistoryEntry {
  id: string;
  request: RequestConfig;
  status?: number;
  statusText?: string;
  durationMs?: number;
  errorMessage?: string;
  timestamp: number;
}

export interface Environment {
  id: string;
  name: string;
  variables: KeyValuePair[];
  createdAt: number;
  updatedAt: number;
}

export interface AssertionResult {
  line: number;
  assertion: string;
  passed: boolean;
  message: string;
}

export interface CollectionRunRequestResult {
  requestId: string;
  requestName: string;
  status: 'passed' | 'failed' | 'skipped';
  assertions: AssertionResult[];
  error?: string;
}

export interface CollectionRunState {
  collectionName: string;
  status: 'running' | 'completed';
  results: CollectionRunRequestResult[];
}

import {
  AUTH_PATHS,
  CORRELATION_ID_HEADER,
  CSRF_HEADER,
  REQUEST_ID_HEADER,
  SAFE_METHODS
} from './constants';
import { networkError, parseErrorResponse, readIds } from './errors';
import { pageCorrelationId, uuidv7 } from './ids';
import type {
  ApiClient,
  ApiClientOptions,
  ApiResponse,
  Query,
  RequestIds,
  RequestOptions
} from './types';

export function buildUrl(baseUrl: string, path: string, query: Query = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const qs = search.toString();
  return `${baseUrl.replace(/\/+$/, '')}${path}${qs ? `?${qs}` : ''}`;
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  return text ? JSON.parse(text) : undefined;
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = options.baseUrl ?? '';
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const nextRequestId = options.requestId ?? (() => uuidv7());
  const defaultCorrelationId = options.correlationId ?? pageCorrelationId;
  let unauthorized = options.onUnauthorized ?? null;

  function headersFor(method: string, ids: RequestIds, hasBody: boolean): Headers {
    const headers = new Headers({
      Accept: 'application/json',
      [REQUEST_ID_HEADER]: ids.requestId,
      [CORRELATION_ID_HEADER]: ids.correlationId
    });
    if (hasBody) headers.set('Content-Type', 'application/json');
    if (!SAFE_METHODS.includes(method)) headers.set(CSRF_HEADER, '1');
    return headers;
  }

  async function send<T>(
    method: string,
    path: string,
    request: RequestOptions = {}
  ): Promise<ApiResponse<T>> {
    const sent: RequestIds = {
      requestId: nextRequestId(),
      correlationId: request.correlationId ?? defaultCorrelationId
    };

    let response: Response;
    try {
      response = await doFetch(buildUrl(baseUrl, path, request.query), {
        method,
        headers: headersFor(method, sent, request.body !== undefined),
        credentials: 'include',
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: request.signal
      });
    } catch (error) {
      if (isAbort(error)) throw error;
      throw networkError(sent, error);
    }

    const canRetry = request.retry !== false && !AUTH_PATHS.includes(path) && unauthorized;
    if (response.status === 401 && canRetry && (await unauthorized?.())) {
      return send<T>(method, path, { ...request, retry: false });
    }
    if (!response.ok) throw await parseErrorResponse(response, sent);
    const data = (await readBody(response)) as T;
    return { status: response.status, data, ...readIds(response, sent) };
  }

  return {
    baseUrl,
    send,
    get: (path, request) => send<never>('GET', path, request).then((r) => r.data),
    post: (path, body, request) =>
      send<never>('POST', path, { ...request, body }).then((r) => r.data),
    put: (path, body, request) =>
      send<never>('PUT', path, { ...request, body }).then((r) => r.data),
    patch: (path, body, request) =>
      send<never>('PATCH', path, { ...request, body }).then((r) => r.data),
    delete: (path, request) => send<never>('DELETE', path, request).then((r) => r.data),
    onUnauthorized: (handler) => {
      unauthorized = handler;
    }
  };
}

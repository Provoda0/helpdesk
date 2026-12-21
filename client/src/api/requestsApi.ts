import type { RequestInput, RequestItem } from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

export interface ApiValidationError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status?: number;
  readonly errors: ApiValidationError[];

  constructor(message: string, status?: number, errors: ApiValidationError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('Не удалось связаться с сервером. Проверьте, что API запущен на порту 4000.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const payload = data as { message?: string; errors?: ApiValidationError[] } | null;
    throw new ApiError(
      payload?.message ?? `Ошибка запроса (${response.status})`,
      response.status,
      payload?.errors ?? [],
    );
  }

  return data as T;
}

export const requestsApi = {
  getAll: () => request<RequestItem[]>('/requests'),

  create: (input: RequestInput) =>
    request<RequestItem>('/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  update: (id: string, input: Partial<RequestInput>) =>
    request<RequestItem>(`/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  remove: (id: string) =>
    request<void>(`/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

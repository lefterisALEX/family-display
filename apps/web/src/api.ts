import type {
  CalendarEvent,
  HaEntityConfig,
  HaEntityRef,
  HaState,
  HaTtsConfig,
  Source,
  Task,
  TodoistConfig,
  TodoistProject,
  WeatherConfig,
  WeatherResponse,
} from './types';

const BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const parsed = JSON.parse(text);
      message = parsed.message ?? parsed.error ?? text;
    } catch {
      // keep raw text
    }
    throw new Error(message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export const api = {
  getSources: () => fetch(`${BASE}/sources`).then((r) => json<Source[]>(r)),

  addSource: (body: { name: string; url: string; color?: string }) =>
    fetch(`${BASE}/sources`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<Source>(r)),

  updateSource: (
    id: string,
    body: Partial<{ name: string; url: string; color: string; enabled: boolean }>,
  ) =>
    fetch(`${BASE}/sources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<Source>(r)),

  deleteSource: (id: string) =>
    fetch(`${BASE}/sources/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      json<{ ok: boolean }>(r),
    ),

  getEvents: (start: string, end: string, sourceIds?: string[]) => {
    const params = new URLSearchParams({ start, end });
    if (sourceIds && sourceIds.length > 0) {
      params.set('sources', sourceIds.join(','));
    }
    return fetch(`${BASE}/events?${params.toString()}`).then((r) =>
      json<CalendarEvent[]>(r),
    );
  },

  sync: () =>
    fetch(`${BASE}/sync`, { method: 'POST' }).then((r) =>
      json<{ results: unknown[] }>(r),
    ),

  getSettings: () =>
    fetch(`${BASE}/settings`).then((r) =>
      json<{ timezone: string; weather: WeatherConfig }>(r),
    ),

  updateSettings: (body: { timezone?: string; weather?: Partial<WeatherConfig> }) =>
    fetch(`${BASE}/settings`, {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<{ timezone: string; weather: WeatherConfig }>(r)),

  getWeather: () =>
    fetch(`${BASE}/weather`).then((r) => json<WeatherResponse>(r)),

  getHaConfig: () =>
    fetch(`${BASE}/ha/config`).then((r) =>
      json<{ url: string; configured: boolean; hasToken: boolean; entities: HaEntityConfig; tts: HaTtsConfig }>(r),
    ),

  updateHaConfig: (body: {
    url?: string;
    token?: string;
    entities?: Partial<HaEntityConfig>;
    tts?: Partial<HaTtsConfig>;
  }) =>
    fetch(`${BASE}/ha/config`, {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) =>
      json<{ url: string; configured: boolean; hasToken: boolean; entities: HaEntityConfig; tts: HaTtsConfig }>(r),
    ),

  testHaTts: () =>
    fetch(`${BASE}/ha/tts/test`, { method: 'POST' }).then((r) => json<{ ok: boolean }>(r)),

  resetHaToken: () =>
    fetch(`${BASE}/ha/config/reset`, { method: 'POST' }).then((r) => json<{ ok: boolean }>(r)),

  listHaEntities: (type: string, search: string) => {
    const params = new URLSearchParams({ type, search });
    return fetch(`${BASE}/ha/entities?${params}`).then((r) => json<HaEntityRef[]>(r));
  },

  getHaStates: () =>
    fetch(`${BASE}/ha/states`).then((r) => json<Record<string, HaState>>(r)),

  callHaService: (domain: string, service: string, entityId: string) =>
    fetch(`${BASE}/ha/call`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ domain, service, entityId }),
    }).then((r) => json<unknown>(r)),

  getTasks: (includeCompleted = false) => {
    const params = new URLSearchParams({ includeCompleted: includeCompleted ? '1' : '0' });
    return fetch(`${BASE}/tasks?${params.toString()}`).then((r) => json<Task[]>(r));
  },

  createTask: (body: {
    title: string;
    notes?: string | null;
    dueDate?: string | null;
    remindAt?: string | null;
    externalRef?: string | null;
    priority?: number;
  }) =>
    fetch(`${BASE}/tasks`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<Task>(r)),

  updateTask: (
    id: string,
    body: Partial<{
      title: string;
      notes: string | null;
      dueDate: string | null;
      remindAt: string | null;
      externalRef: string | null;
      priority: number;
    }>,
  ) =>
    fetch(`${BASE}/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<Task>(r)),

  completeTask: (id: string, completed: boolean) =>
    fetch(`${BASE}/tasks/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ completed }),
    }).then((r) => json<Task>(r)),

  deleteTask: (id: string) =>
    fetch(`${BASE}/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      json<{ ok: boolean }>(r),
    ),

  importTask: (body: {
    externalRef: string;
    title?: string;
    notes?: string;
    dueDate?: string;
    remindAt?: string;
    completed?: boolean;
    priority?: number;
  }) =>
    fetch(`${BASE}/tasks/import`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<Task>(r)),

  getTodoistConfig: () =>
    fetch(`${BASE}/todoist/config`).then((r) => json<TodoistConfig>(r)),

  updateTodoistConfig: (body: {
    enabled?: boolean;
    token?: string;
    projectId?: string | null;
    projectName?: string | null;
  }) =>
    fetch(`${BASE}/todoist/config`, {
      method: 'PUT',
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    }).then((r) => json<TodoistConfig>(r)),

  getTodoistProjects: () =>
    fetch(`${BASE}/todoist/projects`).then((r) => json<TodoistProject[]>(r)),

  syncTodoist: () =>
    fetch(`${BASE}/todoist/sync`, { method: 'POST' }).then((r) =>
      json<{ ok: boolean; skipped: boolean; count: number; error?: string }>(r),
    ),
};

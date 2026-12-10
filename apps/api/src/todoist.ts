import { db, getSetting, setSetting } from './db.js';
import { getTimezone } from './timezone.js';

const API_BASE = 'https://api.todoist.com/api/v1';
const EXTERNAL_PREFIX = 'todoist:';
const PAGE_SIZE = 200;

export interface TodoistConfig {
  enabled: boolean;
  hasToken: boolean;
  projects: TodoistProject[];
  lastSyncedAt: string | null;
  lastError: string | null;
}

export type ProjectBadgeMode = 'icon' | 'text' | 'both';

export interface TodoistProject {
  id: string;
  name: string;
  label?: string | null;
  icon?: string | null;
  color?: string | null;
  mode?: ProjectBadgeMode | null;
}

export function normalizeBadgeMode(value: unknown): ProjectBadgeMode | null {
  return value === 'icon' || value === 'text' || value === 'both' ? value : null;
}

export function normalizeColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}

interface TodoistTask {
  id: string;
  content: string;
  description: string;
  priority: number;
  project_id: string;
  due: {
    date: string;
    timezone?: string | null;
  } | null;
}

interface TodoistSyncResult {
  ok: boolean;
  skipped: boolean;
  count: number;
  error?: string;
}

function readProjects(): TodoistProject[] {
  const raw = getSetting('todoist.projects');
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as TodoistProject[];
      if (Array.isArray(parsed)) {
        return parsed
          .filter((p) => p && typeof p.id === 'string' && p.id)
          .map((p) => ({
            id: p.id,
            name: p.name || p.id,
            label: p.label ?? null,
            icon: p.icon ?? null,
            color: normalizeColor(p.color),
            mode: normalizeBadgeMode(p.mode),
          }));
      }
    } catch {
      // ignore malformed JSON and fall through to legacy migration
    }
  }
  // Migrate the legacy single-project setting.
  const legacyId = getSetting('todoist.project_id');
  if (legacyId) {
    return [{ id: legacyId, name: getSetting('todoist.project_name') || legacyId }];
  }
  return [];
}

export function getTodoistConfig(): TodoistConfig {
  return {
    enabled: getSetting('todoist.enabled') === '1',
    hasToken: Boolean(getSetting('todoist.token')),
    projects: readProjects(),
    lastSyncedAt: getSetting('todoist.last_synced_at'),
    lastError: getSetting('todoist.last_error'),
  };
}

export function saveTodoistConfig(input: {
  enabled?: boolean;
  token?: string;
  projects?: TodoistProject[];
}): TodoistConfig {
  if (input.enabled !== undefined) {
    setSetting('todoist.enabled', input.enabled ? '1' : '0');
  }
  if (input.token !== undefined && input.token.trim() !== '') {
    setSetting('todoist.token', input.token.trim());
  }
  if (input.projects !== undefined) {
    const cleaned = input.projects
      .filter((p) => p && p.id)
      .map((p) => ({
        id: p.id,
        name: p.name || p.id,
        label: p.label?.trim() ? p.label.trim() : null,
        icon: p.icon?.trim() ? p.icon.trim() : null,
        color: normalizeColor(p.color),
        mode: normalizeBadgeMode(p.mode),
      }));
    setSetting('todoist.projects', JSON.stringify(cleaned));
    // Clear the legacy single-project settings once migrated.
    setSetting('todoist.project_id', '');
    setSetting('todoist.project_name', '');
  }
  return getTodoistConfig();
}

async function todoistFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = getSetting('todoist.token');
  if (!token) {
    throw new Error('Todoist is not configured');
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Todoist HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ''}`);
  }
  return res;
}

async function fetchAll<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 10; i++) {
    const qs = new URLSearchParams({ ...params, limit: String(PAGE_SIZE) });
    if (cursor) qs.set('cursor', cursor);
    const res = await todoistFetch(`${path}?${qs.toString()}`);
    const page = (await res.json()) as { results: T[]; next_cursor: string | null };
    out.push(...page.results);
    cursor = page.next_cursor;
    if (!cursor) break;
  }
  return out;
}

export async function listTodoistProjects(): Promise<TodoistProject[]> {
  const projects = await fetchAll<{ id: string; name: string }>('/projects', {});
  return projects.map((p) => ({ id: p.id, name: p.name }));
}

function tzOffsetMs(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ts));
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const asUTC = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour) % 24,
    Number(map.minute),
    Number(map.second),
  );
  return asUTC - ts;
}

// Converts a naive local wall-clock string (e.g. "2026-12-10T07:30:00.000000")
// plus its timezone to an absolute UTC ISO timestamp.
function naiveToUtcIso(naive: string, timezone: string | null | undefined): string {
  const d = new Date(naive);
  if (Number.isNaN(d.getTime())) return naive;
  const naiveAsUtc = d.getTime();
  const tz = timezone ?? getTimezone();
  let ts = naiveAsUtc;
  for (let i = 0; i < 2; i++) {
    ts = naiveAsUtc - tzOffsetMs(ts, tz);
  }
  return new Date(ts).toISOString();
}

function mapDue(due: TodoistTask['due']): { dueDate: string | null; remindAt: string | null } {
  if (!due) return { dueDate: null, remindAt: null };
  const hasTime = due.date.includes('T');
  if (!hasTime) return { dueDate: due.date, remindAt: null };
  if (due.date.endsWith('Z')) {
    return { dueDate: due.date.slice(0, 10), remindAt: new Date(due.date).toISOString() };
  }
  return { dueDate: due.date.slice(0, 10), remindAt: naiveToUtcIso(due.date, due.timezone) };
}

function todoistExternalRef(id: string): string {
  return `${EXTERNAL_PREFIX}${id}`;
}

// Todoist API priority: 1 = normal (default), 4 = urgent.
// We store the opposite, UI-style priority: 1 = highest, 4 = default.
function mapPriority(apiPriority: number): number {
  if (apiPriority >= 1 && apiPriority <= 4) return 5 - apiPriority;
  return 4;
}

export async function syncTodoist(): Promise<TodoistSyncResult> {
  const config = getTodoistConfig();
  if (!config.enabled || !config.hasToken) {
    return { ok: true, skipped: true, count: 0 };
  }

  try {
    // With no projects selected, sync everything; otherwise fetch each
    // selected project and merge (deduping tasks that appear in more than one).
    let tasks: TodoistTask[];
    if (config.projects.length === 0) {
      tasks = await fetchAll<TodoistTask>('/tasks', {});
    } else {
      const seen = new Set<string>();
      tasks = [];
      for (const project of config.projects) {
        const projectTasks = await fetchAll<TodoistTask>('/tasks', {
          project_id: project.id,
        });
        for (const task of projectTasks) {
          if (!seen.has(task.id)) {
            seen.add(task.id);
            tasks.push(task);
          }
        }
      }
    }

    const now = new Date().toISOString();
    const activeIds = new Set(tasks.map((t) => t.id));

    // Mark local tasks completed when their Todoist counterpart is no longer
    // active (completed or deleted on the Todoist side).
    const localTodoist = db
      .prepare(
        "SELECT id, external_ref, completed_at FROM tasks WHERE external_ref LIKE ?",
      )
      .all(`${EXTERNAL_PREFIX}%`) as {
      id: string;
      external_ref: string;
      completed_at: string | null;
    }[];
    const markDone = db.prepare('UPDATE tasks SET completed_at = ? WHERE id = ?');
    for (const row of localTodoist) {
      const todoistId = row.external_ref.slice(EXTERNAL_PREFIX.length);
      if (!activeIds.has(todoistId) && !row.completed_at) {
        markDone.run(now, row.id);
      }
    }

    // Upsert active Todoist tasks into the local task list.
    const upsert = db.prepare(`
      INSERT INTO tasks (id, title, notes, due_date, remind_at, external_ref, project_id, priority, completed_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      ON CONFLICT(external_ref) DO UPDATE SET
        title = excluded.title,
        notes = excluded.notes,
        due_date = excluded.due_date,
        remind_at = excluded.remind_at,
        project_id = excluded.project_id,
        priority = excluded.priority,
        completed_at = excluded.completed_at
    `);

    const tx = db.transaction((items: {
      title: string;
      notes: string | null;
      dueDate: string | null;
      remindAt: string | null;
      externalRef: string;
      projectId: string | null;
      priority: number;
      createdAt: string;
    }[]) => {
      for (const t of items) {
        upsert.run(
          crypto.randomUUID(),
          t.title,
          t.notes,
          t.dueDate,
          t.remindAt,
          t.externalRef,
          t.projectId,
          t.priority,
          t.createdAt,
        );
      }
    });

    tx(
      tasks.map((t) => {
        const { dueDate, remindAt } = mapDue(t.due);
        return {
          title: t.content,
          notes: t.description || null,
          dueDate,
          remindAt,
          externalRef: todoistExternalRef(t.id),
          projectId: t.project_id || null,
          priority: mapPriority(t.priority),
          createdAt: now,
        };
      }),
    );

    setSetting('todoist.last_synced_at', now);
    setSetting('todoist.last_error', '');
    return { ok: true, skipped: false, count: tasks.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    setSetting('todoist.last_error', message);
    return { ok: false, skipped: false, count: 0, error: message };
  }
}

export async function closeTodoistTask(id: string): Promise<void> {
  await todoistFetch(`/tasks/${id}/close`, { method: 'POST' });
}

export async function reopenTodoistTask(id: string): Promise<void> {
  await todoistFetch(`/tasks/${id}/reopen`, { method: 'POST' });
}

export function isTodoistTask(task: { externalRef: string | null }): string | null {
  if (!task.externalRef || !task.externalRef.startsWith(EXTERNAL_PREFIX)) return null;
  return task.externalRef.slice(EXTERNAL_PREFIX.length);
}

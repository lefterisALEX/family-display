import './tz.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { db, setSetting } from './db.js';
import { syncAll, syncSource } from './sync.js';
import { pickColor } from './colors.js';
import { toDateString } from './dates.js';
import { getTimezone, isValidTimezone } from './timezone.js';
import { fetchWeather, getWeatherConfig, invalidateWeatherCache } from './weather.js';
import {
  getHaConfig,
  saveHaConfig,
  clearHaToken,
  listHaEntities,
  getHaStates,
  callHaService,
  saveHaTtsConfig,
  speakTts,
} from './ha.js';
import { announceDueReminders } from './reminders.js';
import {
  getTodoistConfig,
  saveTodoistConfig,
  listTodoistProjects,
  syncTodoist,
  closeTodoistTask,
  reopenTodoistTask,
  isTodoistTask,
} from './todoist.js';
import type {
  CalendarEvent,
  EventRow,
  Source,
  SourceRow,
  Task,
  TaskRow,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = Fastify({ logger: true });

app.setErrorHandler((error, req, reply) => {
  const status =
    typeof (error as any)?.statusCode === 'number' && (error as any).statusCode < 500
      ? (error as any).statusCode
      : (error instanceof SyntaxError ? 400 : 400);
  return reply.code(status).send({ error: (error as Error).message ?? 'Internal server error' });
});

await app.register(cors, { origin: true });

const STATIC_DIR = process.env.STATIC_DIR ?? path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(STATIC_DIR)) {
  await app.register(fastifyStatic, { root: STATIC_DIR, prefix: '/' });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return (reply as any).sendFile('index.html');
  });
}

function mapSource(row: SourceRow): Source {
  return {
    id: row.id,
    name: row.name,
    type: row.type as Source['type'],
    url: row.url,
    color: row.color,
    enabled: row.enabled === 1,
    lastSyncedAt: row.last_synced_at,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

function mapEvent(row: EventRow): CalendarEvent {
  return {
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name,
    sourceColor: row.source_color,
    title: row.title,
    description: row.description,
    location: row.location,
    start: row.start_display,
    end: row.end_display,
    startTs: row.start_ts,
    endTs: row.end_ts,
    allDay: row.all_day === 1,
    timezone: row.timezone,
    status: row.status,
    organizer: row.organizer,
    recurrenceId: row.recurrence_id,
  };
}

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    dueDate: row.due_date,
    remindAt: row.remind_at,
    externalRef: row.external_ref,
    projectId: row.project_id,
    projectLabel: null,
    projectIcon: null,
    projectColor: null,
    projectMode: null,
    priority: row.priority,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

function assertHttpUrl(value: string): string {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https URLs are supported');
  }
  return value;
}

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

app.get('/api/health', async () => ({ ok: true, time: new Date().toISOString() }));

app.get('/api/settings', async () => ({
  timezone: getTimezone(),
  weather: getWeatherConfig(),
}));

const weatherUnitsSchema = z.enum(['c', 'f']);

app.put('/api/settings', async (req) => {
  const body = z.object({
    timezone: z.string().trim().min(1).max(100).optional(),
    weather: z.object({
      latitude: z.union([z.number(), z.string()]).optional(),
      longitude: z.union([z.number(), z.string()]).optional(),
      units: weatherUnitsSchema.optional(),
      location: z.string().trim().max(100).optional(),
    }).optional(),
  }).parse(req.body);

  if (body.timezone !== undefined) {
    if (!isValidTimezone(body.timezone)) {
      throw new Error(`Invalid timezone: ${body.timezone}`);
    }
    setSetting('timezone', body.timezone);
  }

  if (body.weather) {
    if (body.weather.latitude !== undefined) setSetting('weather.latitude', String(body.weather.latitude));
    if (body.weather.longitude !== undefined) setSetting('weather.longitude', String(body.weather.longitude));
    if (body.weather.units !== undefined) setSetting('weather.units', body.weather.units);
    if (body.weather.location !== undefined) setSetting('weather.location', body.weather.location);
    invalidateWeatherCache();
  }

  return {
    timezone: getTimezone(),
    weather: getWeatherConfig(),
  };
});

app.get('/api/weather', async () => fetchWeather());

const haEntityRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

app.get('/api/ha/config', async () => {
  const { url, configured, entities, tts } = getHaConfig();
  return { url, configured, entities, hasToken: configured, tts };
});

app.put('/api/ha/config', async (req) => {
  const body = z.object({
    url: z.string().trim().min(1).optional(),
    token: z.string().optional(),
    entities: z.object({
      temperatures: z.array(haEntityRefSchema).optional(),
      lights: z.array(haEntityRefSchema).optional(),
      scenes: z.array(haEntityRefSchema).optional(),
      mediaPlayers: z.array(haEntityRefSchema).optional(),
    }).optional(),
    tts: z.object({
      enabled: z.boolean().optional(),
      voice: z.string().trim().max(200).nullable().optional(),
    }).optional(),
  }).parse(req.body);

  const result = saveHaConfig({
    url: body.url,
    token: body.token,
    entities: body.entities
      ? {
          temperatures: body.entities.temperatures ?? [],
          lights: body.entities.lights ?? [],
          scenes: body.entities.scenes ?? [],
          mediaPlayers: body.entities.mediaPlayers ?? [],
        }
      : undefined,
  });

  if (body.tts) {
    saveHaTtsConfig(body.tts);
  }

  const { tts } = getHaConfig();

  return {
    url: result.url,
    configured: result.configured,
    entities: result.entities,
    hasToken: result.configured,
    tts,
  };
});

app.post('/api/ha/config/reset', async () => {
  clearHaToken();
  return { ok: true };
});

app.get('/api/ha/entities', async (req) => {
  const q = z.object({
    type: z.string().optional(),
    search: z.string().optional(),
  }).parse(req.query);
  return listHaEntities(q.type ?? '', q.search ?? '');
});

app.get('/api/ha/states', async () => getHaStates());

app.post('/api/ha/tts/test', async () => {
  const { entities } = getHaConfig();
  await speakTts('This is a test reminder from the family display.', entities.mediaPlayers.map((e) => e.id));
  return { ok: true };
});

app.post('/api/reminders/announce', async () => announceDueReminders());

app.post('/api/ha/call', async (req) => {
  const body = z.object({
    domain: z.string().min(1),
    service: z.string().min(1),
    entityId: z.string().min(1),
  }).parse(req.body);
  return callHaService(body.domain, body.service, body.entityId);
});

app.get('/api/sources', async () => {
  const rows = db.prepare('SELECT * FROM sources ORDER BY created_at ASC').all() as SourceRow[];
  return rows.map(mapSource);
});

app.post('/api/sources', async (req) => {
  const body = z.object({
    name: z.string().trim().min(1).max(100),
    url: z.string().url(),
    color: colorSchema.optional(),
  }).parse(req.body);

  assertHttpUrl(body.url);

  const existing = db.prepare('SELECT color FROM sources').all() as { color: string }[];
  const color = body.color ?? pickColor(existing.map((r) => r.color));
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO sources (id, name, type, url, color, enabled, created_at)
    VALUES (?, ?, 'ics', ?, ?, 1, ?)
  `).run(id, body.name, body.url, color, createdAt);

  await syncSource(id);

  const row = db.prepare('SELECT * FROM sources WHERE id = ?').get(id) as SourceRow;
  return mapSource(row);
});

app.patch('/api/sources/:id', async (req) => {
  const { id } = req.params as { id: string };
  const body = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    url: z.string().url().optional(),
    color: colorSchema.optional(),
    enabled: z.boolean().optional(),
  }).parse(req.body);

  const updates: string[] = [];
  const params: any[] = [];

  if (body.name !== undefined) {
    updates.push('name = ?');
    params.push(body.name);
  }
  if (body.url !== undefined) {
    assertHttpUrl(body.url);
    updates.push('url = ?');
    params.push(body.url);
  }
  if (body.color !== undefined) {
    updates.push('color = ?');
    params.push(body.color);
  }
  if (body.enabled !== undefined) {
    updates.push('enabled = ?');
    params.push(body.enabled ? 1 : 0);
  }

  const current = db.prepare('SELECT * FROM sources WHERE id = ?').get(id) as SourceRow | undefined;
  if (!current) {
    throw new Error('Source not found');
  }

  if (updates.length > 0) {
    params.push(id);
    db.prepare(`UPDATE sources SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }

  if (body.url !== undefined) {
    await syncSource(id);
  }

  const row = db.prepare('SELECT * FROM sources WHERE id = ?').get(id) as SourceRow;
  return mapSource(row);
});

app.delete('/api/sources/:id', async (req) => {
  const { id } = req.params as { id: string };
  db.prepare('DELETE FROM sources WHERE id = ?').run(id);
  return { ok: true };
});

app.post('/api/sync', async () => {
  const [icsResults, todoistResult] = await Promise.all([syncAll(), syncTodoist()]);
  const reminders = await announceDueReminders().catch(() => undefined);
  return { results: icsResults, todoist: todoistResult, reminders };
});

app.get('/api/todoist/config', async () => getTodoistConfig());

app.put('/api/todoist/config', async (req) => {
  const body = z.object({
    enabled: z.boolean().optional(),
    token: z.string().trim().max(200).optional(),
    projects: z
      .array(
        z.object({
          id: z.string().min(1).max(100),
          name: z.string().max(200).optional(),
          label: z.string().max(200).nullable().optional(),
          icon: z.string().max(16).nullable().optional(),
          color: z.string().max(16).nullable().optional(),
          mode: z.enum(['icon', 'text', 'both']).nullable().optional(),
        }),
      )
      .optional(),
  }).parse(req.body);
  return saveTodoistConfig({
    enabled: body.enabled,
    token: body.token,
    projects: body.projects?.map((p) => ({
      id: p.id,
      name: p.name ?? p.id,
      label: p.label ?? null,
      icon: p.icon ?? null,
      color: p.color ?? null,
      mode: p.mode ?? null,
    })),
  });
});

app.get('/api/todoist/projects', async () => listTodoistProjects());

app.post('/api/todoist/sync', async () => syncTodoist());

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoStringSchema = z.string().refine(
  (v) => !Number.isNaN(new Date(v).getTime()),
  { message: 'Invalid date' },
);

const prioritySchema = z.number().int().min(1).max(4);

const taskInputSchema = z.object({
  title: z.string().trim().min(1).max(500),
  notes: z.string().max(2000).nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  remindAt: isoStringSchema.nullable().optional(),
  externalRef: z.string().max(500).nullable().optional(),
  priority: prioritySchema.optional(),
});

app.get('/api/tasks', async (req) => {
  const q = z.object({
    includeCompleted: z.enum(['0', '1']).optional(),
  }).parse(req.query);

  const sql = q.includeCompleted === '1'
    ? 'SELECT * FROM tasks ORDER BY (due_date IS NULL), due_date ASC, created_at ASC'
    : 'SELECT * FROM tasks WHERE completed_at IS NULL ORDER BY (due_date IS NULL), due_date ASC, created_at ASC';

  const rows = db.prepare(sql).all() as TaskRow[];
  const projects = new Map(getTodoistConfig().projects.map((p) => [p.id, p]));
  return rows.map(mapTask).map((task) => {
    if (!task.projectId) return task;
    const project = projects.get(task.projectId);
    if (!project) return task;
    return {
      ...task,
      projectLabel: project.label?.trim() || project.name,
      projectIcon: project.icon?.trim() || null,
      projectColor: project.color ?? null,
      projectMode: project.mode ?? 'both',
    };
  });
});

app.post('/api/tasks', async (req) => {
  const body = taskInputSchema.parse(req.body);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO tasks (id, title, notes, due_date, remind_at, external_ref, priority, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    id,
    body.title,
    body.notes ?? null,
    body.dueDate ?? null,
    body.remindAt ?? null,
    body.externalRef ?? null,
    body.priority ?? 4,
    now,
  );

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow;
  return mapTask(row);
});

app.patch('/api/tasks/:id', async (req) => {
  const { id } = req.params as { id: string };
  const body = taskInputSchema.partial().parse(req.body);

  const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  if (!current) throw new Error('Task not found');

  const updates: string[] = [];
  const params: any[] = [];

  if (body.title !== undefined) {
    updates.push('title = ?');
    params.push(body.title);
  }
  if (body.notes !== undefined) {
    updates.push('notes = ?');
    params.push(body.notes ?? null);
  }
  if (body.dueDate !== undefined) {
    updates.push('due_date = ?');
    params.push(body.dueDate ?? null);
  }
  if (body.remindAt !== undefined) {
    updates.push('remind_at = ?');
    params.push(body.remindAt ?? null);
  }
  if (body.externalRef !== undefined) {
    updates.push('external_ref = ?');
    params.push(body.externalRef ?? null);
  }
  if (body.priority !== undefined) {
    updates.push('priority = ?');
    params.push(body.priority);
  }

  if (updates.length > 0) {
    params.push(id);
    db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow;
  return mapTask(row);
});

app.post('/api/tasks/:id/complete', async (req) => {
  const { id } = req.params as { id: string };
  const body = z.object({ completed: z.boolean() }).parse(req.body);
  const now = new Date().toISOString();

  const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  if (!current) throw new Error('Task not found');

  const res = db.prepare('UPDATE tasks SET completed_at = ? WHERE id = ?')
    .run(body.completed ? now : null, id);
  if (res.changes === 0) throw new Error('Task not found');

  const todoistId = isTodoistTask({ externalRef: current.external_ref });
  if (todoistId) {
    const push = body.completed ? closeTodoistTask(todoistId) : reopenTodoistTask(todoistId);
    push.catch((err) => app.log.error({ err }, 'todoist sync failed'));
  }

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow;
  return mapTask(row);
});

app.delete('/api/tasks/:id', async (req) => {
  const { id } = req.params as { id: string };
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return { ok: true };
});

app.post('/api/tasks/import', async (req) => {
  const body = z.object({
    externalRef: z.string().min(1).max(500),
    title: z.string().trim().min(1).max(500).optional(),
    notes: z.string().max(2000).optional(),
    dueDate: dateStringSchema.optional(),
    remindAt: isoStringSchema.optional(),
    completed: z.boolean().optional(),
    priority: prioritySchema.optional(),
  }).parse(req.body);

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM tasks WHERE external_ref = ?')
    .get(body.externalRef) as TaskRow | undefined;

  if (existing) {
    if (body.completed === true) {
      db.prepare('UPDATE tasks SET completed_at = ? WHERE id = ?').run(now, existing.id);
    } else {
      const updates: string[] = [];
      const params: any[] = [];
      if (body.title !== undefined) {
        updates.push('title = ?');
        params.push(body.title);
      }
      if (body.notes !== undefined) {
        updates.push('notes = ?');
        params.push(body.notes);
      }
      if (body.dueDate !== undefined) {
        updates.push('due_date = ?');
        params.push(body.dueDate);
      }
      if (body.remindAt !== undefined) {
        updates.push('remind_at = ?');
        params.push(body.remindAt);
      }
      if (body.priority !== undefined) {
        updates.push('priority = ?');
        params.push(body.priority);
      }
      if (body.completed === false) {
        updates.push('completed_at = NULL');
      }
      if (updates.length > 0) {
        params.push(existing.id);
        db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params);
      }
    }

    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(existing.id) as TaskRow;
    return mapTask(row);
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO tasks (id, title, notes, due_date, remind_at, external_ref, priority, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    body.title ?? '(Imported task)',
    body.notes ?? null,
    body.dueDate ?? null,
    body.remindAt ?? null,
    body.externalRef,
    body.priority ?? 4,
    body.completed ? now : null,
    now,
  );

  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow;
  return mapTask(row);
});

app.get('/api/events', async (req) => {
  const q = z.object({
    start: z.string().optional(),
    end: z.string().optional(),
    sources: z.string().optional(),
  }).parse(req.query);

  const startDate = q.start ? new Date(q.start) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const endDate = q.end ? new Date(q.end) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error('Invalid start or end date');
  }

  const startTs = startDate.getTime();
  const endTs = endDate.getTime();
  const startStr = toDateString(startDate);
  const endStr = toDateString(endDate);

  const sourceIds = q.sources ? q.sources.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const params: any[] = [endStr, startStr, endTs, startTs];

  let sql = `
    SELECT e.*, s.name AS source_name, s.color AS source_color
    FROM events e
    JOIN sources s ON s.id = e.source_id
    WHERE (
      (e.all_day = 1 AND e.start_display < ? AND e.end_display > ?)
      OR
      (e.all_day = 0 AND e.start_ts < ? AND e.end_ts > ?)
    )
  `;

  if (sourceIds.length > 0) {
    sql += ` AND e.source_id IN (${sourceIds.map(() => '?').join(',')})`;
    params.push(...sourceIds);
  }

  sql += ' ORDER BY e.all_day DESC, e.start_ts ASC';

  const rows = db.prepare(sql).all(...params) as EventRow[];
  return rows.map(mapEvent);
});

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

await app.listen({ port, host });

const syncInterval = Number(process.env.SYNC_INTERVAL_MS ?? 15 * 60 * 1000);
const backgroundSync = () => {
  syncAll().catch((err) => app.log.error({ err }, 'background sync failed'));
  syncTodoist().catch((err) => app.log.error({ err }, 'background todoist sync failed'));
  announceDueReminders().catch((err) => app.log.error({ err }, 'reminder announce failed'));
};
setInterval(backgroundSync, syncInterval).unref();

backgroundSync();

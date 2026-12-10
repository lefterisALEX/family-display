import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const dbPath = process.env.DATABASE_PATH ?? path.join(DATA_DIR, 'calendar.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'ics',
  url TEXT NOT NULL,
  color TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_synced_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  recurrence_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  location TEXT,
  start_display TEXT NOT NULL,
  end_display TEXT NOT NULL,
  start_ts INTEGER NOT NULL,
  end_ts INTEGER NOT NULL,
  all_day INTEGER NOT NULL DEFAULT 0,
  timezone TEXT,
  status TEXT,
  organizer TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_range ON events(start_ts, end_ts);
CREATE INDEX IF NOT EXISTS idx_events_source ON events(source_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_unique_single
  ON events(source_id, external_id) WHERE recurrence_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_unique_recurring
  ON events(source_id, external_id, recurrence_id) WHERE recurrence_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  due_date TEXT,
  remind_at TEXT,
  external_ref TEXT,
  project_id TEXT,
  priority INTEGER NOT NULL DEFAULT 4,
  completed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_external_ref ON tasks(external_ref);
`);

const taskColumns = db.prepare('PRAGMA table_info(tasks)').all() as { name: string }[];
if (!taskColumns.some((c) => c.name === 'priority')) {
  db.exec('ALTER TABLE tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 4');
}
if (!taskColumns.some((c) => c.name === 'project_id')) {
  db.exec('ALTER TABLE tasks ADD COLUMN project_id TEXT');
}

export function getSetting(key: string, fallback: string | null = null): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

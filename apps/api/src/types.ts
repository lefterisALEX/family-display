export type SourceType = 'ics';

export interface Source {
  id: string;
  name: string;
  type: SourceType;
  url: string;
  color: string;
  enabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceColor: string;
  title: string;
  description: string | null;
  location: string | null;
  start: string;
  end: string;
  startTs: number;
  endTs: number;
  allDay: boolean;
  timezone: string | null;
  status: string | null;
  organizer: string | null;
  recurrenceId: string | null;
}

export interface SourceRow {
  id: string;
  name: string;
  type: string;
  url: string;
  color: string;
  enabled: number;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface EventRow {
  id: string;
  source_id: string;
  external_id: string;
  recurrence_id: string | null;
  title: string;
  description: string | null;
  location: string | null;
  start_display: string;
  end_display: string;
  start_ts: number;
  end_ts: number;
  all_day: number;
  timezone: string | null;
  status: string | null;
  organizer: string | null;
  source_name: string;
  source_color: string;
}

export interface SyncResult {
  sourceId: string;
  sourceName: string;
  count: number;
  ok: boolean;
  error?: string;
  durationMs: number;
}

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  remindAt: string | null;
  externalRef: string | null;
  projectId: string | null;
  projectLabel: string | null;
  projectIcon: string | null;
  projectColor: string | null;
  projectMode: 'icon' | 'text' | 'both' | null;
  priority: number;
  completedAt: string | null;
  createdAt: string;
}

export interface TaskRow {
  id: string;
  title: string;
  notes: string | null;
  due_date: string | null;
  remind_at: string | null;
  external_ref: string | null;
  project_id: string | null;
  priority: number;
  completed_at: string | null;
  created_at: string;
}

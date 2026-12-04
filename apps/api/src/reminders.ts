import { db, getSetting, setSetting } from './db.js';
import { getHaConfig, getHaTtsConfig, speakTts } from './ha.js';

const LAST_ANNOUNCED_KEY = 'reminders.last_announced_at';

interface ReminderRow {
  id: string;
  title: string;
  notes: string | null;
  remind_at: string;
  priority: number;
}

function buildMessage(row: ReminderRow): string {
  const parts = [`Reminder: ${row.title}`];
  if (row.notes && row.notes.trim()) parts.push(row.notes.trim());
  return parts.join('. ');
}

// Priority (UI-style): 1 = highest, 4 = default.
// Announcements on speakers: P1 (popup + speaker) and P3 (speaker only).
function shouldAnnounce(priority: number): boolean {
  return priority === 1 || priority === 3;
}

export async function announceDueReminders(): Promise<{ announced: number; skipped: boolean }> {
  const tts = getHaTtsConfig();
  const { entities, configured } = getHaConfig();
  const targets = entities.mediaPlayers.map((e) => e.id);

  if (!tts.enabled || !configured || targets.length === 0) {
    return { announced: 0, skipped: true };
  }

  const nowIso = new Date().toISOString();
  const since = getSetting(LAST_ANNOUNCED_KEY) ??
    new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const rows = db
    .prepare(
      `SELECT id, title, notes, remind_at, priority FROM tasks
       WHERE completed_at IS NULL
         AND remind_at IS NOT NULL
         AND remind_at > ?
         AND remind_at <= ?
       ORDER BY remind_at ASC`,
    )
    .all(since, nowIso) as ReminderRow[];

  setSetting(LAST_ANNOUNCED_KEY, nowIso);

  let announced = 0;
  for (const row of rows) {
    if (!shouldAnnounce(row.priority)) continue;
    try {
      await speakTts(buildMessage(row), targets);
      announced++;
    } catch {
      // ignore individual failures; keep announcing the rest
    }
  }

  return { announced, skipped: false };
}

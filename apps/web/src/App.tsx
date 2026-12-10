import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import type { CalendarEvent, Source, Task, WeatherConfig } from './types';
import { addDays, startOfCurrentWeek } from './date';
import { priorityShowsPopup } from './priority';
import { Header } from './components/Header';
import { WeekView } from './components/WeekView';
import { AgendaView } from './components/AgendaView';
import { WeatherView } from './components/WeatherView';
import { HomeView } from './components/HomeView';
import { SettingsModal } from './components/SettingsModal';
import { TaskModal } from './components/TaskModal';
import { ReminderBanner } from './components/ReminderBanner';
import { useWakeLock, getWakeLockEnabled, setWakeLockEnabled as persistWakeLock } from './useWakeLock';
import { getClockFormat, setClockFormat as persistClockFormat } from './components/Clock';

const PAGE_DAYS = 14;
const PAGES_PAST = 2;
const PAGES_FUTURE = 6;

const AUTO_RETURN_MS = 5 * 60 * 1000;
const AUTO_RETURN_KEY = 'family-display:auto-return';
const AUTO_RETURN_TODAY_KEY = 'family-display:auto-return-today';
const FONT_SCALE_KEY = 'family-display:font-scale';
const REMINDER_DISMISS_KEY = 'family-display:reminder-dismissed';
const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

export type FontScale = '90' | '100' | '110' | '125' | '150';

function getDismissedReminders(): Set<string> {
  try {
    const raw = localStorage.getItem(REMINDER_DISMISS_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function getFontScale(): FontScale {
  try {
    const value = localStorage.getItem(FONT_SCALE_KEY) as FontScale | null;
    return value && ['90', '100', '110', '125', '150'].includes(value)
      ? value
      : '100';
  } catch {
    return '100';
  }
}

function getAutoReturn(): boolean {
  try {
    return localStorage.getItem(AUTO_RETURN_KEY) !== '0';
  } catch {
    return true;
  }
}

function getAutoReturnToday(): boolean {
  try {
    return localStorage.getItem(AUTO_RETURN_TODAY_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function App() {
  const [sources, setSources] = useState<Source[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [activeWeek, setActiveWeek] = useState(() => startOfCurrentWeek());
  const [scrollRequest, setScrollRequest] = useState<{ date: Date; nonce: number }>(
    () => ({ date: startOfCurrentWeek(), nonce: 0 }),
  );
  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<'week' | 'agenda'>('week');
  const [tab, setTab] = useState<'calendar' | 'weather' | 'home'>('calendar');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timeZone, setTimeZone] = useState<string | undefined>(undefined);
  const [weather, setWeather] = useState<WeatherConfig | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [wakeLockEnabled, setWakeLockEnabledState] = useState(getWakeLockEnabled);
  const wakeLockState = useWakeLock(wakeLockEnabled);
  const [clockFormat, setClockFormatState] = useState(getClockFormat);
  const [autoReturn, setAutoReturnState] = useState(getAutoReturn);
  const [autoReturnToday, setAutoReturnTodayState] = useState(getAutoReturnToday);
  const [fontScale, setFontScale] = useState(getFontScale);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskModal, setTaskModal] = useState<{
    mode: 'add' | 'edit';
    task?: Task;
    presetDate?: string;
  } | null>(null);
  const [dismissedReminders, setDismissedReminders] = useState(getDismissedReminders);

  useEffect(() => {
    try {
      localStorage.setItem(FONT_SCALE_KEY, fontScale);
      document.documentElement.style.fontSize = `${fontScale}%`;
    } catch {
      // ignore storage failures
    }
  }, [fontScale]);

  const toggleWakeLock = (value: boolean) => {
    persistWakeLock(value);
    setWakeLockEnabledState(value);
  };

  const toggleClockFormat = (value: '12' | '24') => {
    persistClockFormat(value);
    setClockFormatState(value);
  };

  const toggleAutoReturn = (value: boolean) => {
    try {
      localStorage.setItem(AUTO_RETURN_KEY, value ? '1' : '0');
    } catch {
      // ignore storage failures
    }
    setAutoReturnState(value);
  };

  const toggleAutoReturnToday = (value: boolean) => {
    try {
      localStorage.setItem(AUTO_RETURN_TODAY_KEY, value ? '1' : '0');
    } catch {
      // ignore storage failures
    }
    setAutoReturnTodayState(value);
  };

  useEffect(() => {
    if (!autoReturn || (tab !== 'weather' && tab !== 'home')) return;
    const id = window.setTimeout(() => setTab('calendar'), AUTO_RETURN_MS);
    return () => window.clearTimeout(id);
  }, [autoReturn, tab]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const currentWeekStartMs = useMemo(
    () => startOfCurrentWeek(timeZone).getTime(),
    [timeZone, now],
  );

  // Keep a stable identity while the week is unchanged so dependents
  // (loadEvents, paging) don't re-run on every `now` tick.
  const currentWeekStart = useMemo(
    () => new Date(currentWeekStartMs),
    [currentWeekStartMs],
  );

  const previousCurrentWeek = useRef(currentWeekStart.getTime());
  const activeWeekRef = useRef(activeWeek);
  activeWeekRef.current = activeWeek;

  useEffect(() => {
    if (currentWeekStart.getTime() === previousCurrentWeek.current) return;
    const wasOnCurrent =
      activeWeekRef.current.getTime() === previousCurrentWeek.current;
    previousCurrentWeek.current = currentWeekStart.getTime();
    if (wasOnCurrent) {
      setScrollRequest((r) => ({ date: currentWeekStart, nonce: r.nonce + 1 }));
    }
  }, [currentWeekStart]);

  useEffect(() => {
    if (!autoReturnToday || tab !== 'calendar') return;
    if (activeWeek.getTime() === currentWeekStart.getTime()) return;
    const id = window.setTimeout(
      () =>
        setScrollRequest((r) => ({ date: currentWeekStart, nonce: r.nonce + 1 })),
      AUTO_RETURN_MS,
    );
    return () => window.clearTimeout(id);
  }, [autoReturnToday, tab, activeWeek, currentWeekStart]);

  const weekOffsetLabel = useMemo(() => {
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    const weeks = Math.round(
      (activeWeek.getTime() - currentWeekStart.getTime()) / msPerWeek,
    );
    if (weeks === 0) return 'This week';
    if (weeks === 1) return '+1 week';
    if (weeks === -1) return '-1 week';
    return weeks > 0 ? `+${weeks} weeks` : `${weeks} weeks`;
  }, [activeWeek, currentWeekStart]);

  const loadSources = useCallback(async () => {
    const next = await api.getSources();
    setSources(next);
  }, []);

  const loadSettings = useCallback(async () => {
    const settings = await api.getSettings();
    setTimeZone(settings.timezone);
    setWeather(settings.weather);
  }, []);

  const rangeStart = useMemo(
    () => addDays(currentWeekStart, -PAGES_PAST * PAGE_DAYS),
    [currentWeekStart],
  );

  const loadEvents = useCallback(async () => {
    const start = rangeStart.toISOString();
    const end = addDays(
      rangeStart,
      (PAGES_PAST + PAGES_FUTURE + 1) * PAGE_DAYS,
    ).toISOString();
    const next = await api.getEvents(start, end);
    setEvents(next);
  }, [rangeStart]);

  const loadTasks = useCallback(async () => {
    const next = await api.getTasks();
    setTasks(next);
  }, []);

  useEffect(() => {
    loadSources().catch((err) => setError(String(err)));
    loadSettings().catch(() => {});
    loadTasks().catch(() => {});
  }, [loadSources, loadSettings, loadTasks]);

  useEffect(() => {
    setLoading(true);
    loadEvents()
      .catch((err) => setError(String(err)))
      .finally(() => setLoading(false));
  }, [loadEvents]);

  useEffect(() => {
    const id = window.setInterval(() => {
      loadEvents().catch(() => {});
      loadTasks().catch(() => {});
    }, 60_000);
    return () => window.clearInterval(id);
  }, [loadEvents, loadTasks]);

  useEffect(() => {
    api
      .sync()
      .then(() => loadEvents())
      .catch(() => {});
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await api.sync();
      await Promise.all([loadEvents(), loadSources(), loadTasks()]);
    } catch (err) {
      setError(String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateTask = async (input: {
    title: string;
    notes: string | null;
    dueDate: string | null;
    remindAt: string | null;
    priority: number;
  }) => {
    try {
      const task = await api.createTask(input);
      setTasks((prev) => [...prev, task]);
      setTaskModal(null);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleUpdateTask = async (input: {
    title: string;
    notes: string | null;
    dueDate: string | null;
    remindAt: string | null;
    priority: number;
  }) => {
    if (!taskModal?.task) return;
    try {
      const updated = await api.updateTask(taskModal.task.id, input);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTaskModal(null);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleToggleTask = async (task: Task) => {
    const completed = !task.completedAt;
    try {
      await api.completeTask(task.id, completed);
      setTasks((prev) => (completed
        ? prev.filter((t) => t.id !== task.id)
        : prev));
    } catch (err) {
      setError(String(err));
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await api.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      setTaskModal(null);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleDismissReminder = (task: Task) => {
    const key = `${task.id}:${task.remindAt}`;
    const next = new Set(dismissedReminders);
    next.add(key);
    setDismissedReminders(next);
    try {
      localStorage.setItem(REMINDER_DISMISS_KEY, JSON.stringify([...next]));
    } catch {
      // ignore storage failures
    }
  };

  const nextReminder = useMemo(() => {
    const nowMs = now.getTime();
    const due = tasks
      .filter((t) => {
        if (!t.remindAt || t.completedAt) return false;
        if (!priorityShowsPopup(t.priority)) return false;
        const rt = new Date(t.remindAt).getTime();
        if (Number.isNaN(rt)) return false;
        if (dismissedReminders.has(`${t.id}:${t.remindAt}`)) return false;
        return rt <= nowMs && nowMs < rt + REMINDER_WINDOW_MS;
      })
      .sort(
        (a, b) =>
          new Date(a.remindAt!).getTime() - new Date(b.remindAt!).getTime(),
      );
    return due[0];
  }, [tasks, dismissedReminders, now]);

  return (
    <div className="flex h-full flex-col">
      <Header
        tab={tab}
        onTabChange={setTab}
        view={view}
        onViewChange={(next) => {
          setView(next);
          if (next === 'week') {
            setScrollRequest((r) => ({ date: activeWeek, nonce: r.nonce + 1 }));
          }
        }}
        timeZone={timeZone}
        clockFormat={clockFormat}
        weekOffsetLabel={weekOffsetLabel}
        onToday={() =>
          setScrollRequest((r) => ({ date: currentWeekStart, nonce: r.nonce + 1 }))
        }
        onSync={handleSync}
        syncing={syncing}
        onSettings={() => setSettingsOpen(true)}
      />

      <main className="flex-1 overflow-hidden p-2 sm:p-3">
        {error && (
          <div className="mb-2 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">
            {error}
          </div>
        )}

        {tab === 'weather' ? (
          <WeatherView weather={weather} timeZone={timeZone} />
        ) : tab === 'home' ? (
          <HomeView />
        ) : loading ? (
          <div className="flex h-full items-center justify-center text-slate-500">
            Loading…
          </div>
        ) : view === 'week' ? (
          <WeekView
            currentWeekStart={currentWeekStart}
            pagesPast={PAGES_PAST}
            pagesFuture={PAGES_FUTURE}
            events={events}
            tasks={tasks}
            timeZone={timeZone}
            scrollRequest={scrollRequest}
            onToggleTask={handleToggleTask}
            onEditTask={(task) => setTaskModal({ mode: 'edit', task })}
            onAddTask={(date) => setTaskModal({ mode: 'add', presetDate: date })}
            onActiveWeekChange={setActiveWeek}
          />
        ) : (
          <AgendaView
            weekStart={activeWeek}
            events={events}
            tasks={tasks}
            timeZone={timeZone}
            onToggleTask={handleToggleTask}
            onEditTask={(task) => setTaskModal({ mode: 'edit', task })}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          sources={sources}
          timeZone={timeZone}
          weather={weather}
          wakeLockEnabled={wakeLockEnabled}
          wakeLockState={wakeLockState}
          onWakeLockChange={toggleWakeLock}
          clockFormat={clockFormat}
          onClockFormatChange={toggleClockFormat}
          autoReturn={autoReturn}
          onAutoReturnChange={toggleAutoReturn}
          autoReturnToday={autoReturnToday}
          onAutoReturnTodayChange={toggleAutoReturnToday}
          fontScale={fontScale}
          onFontScaleChange={setFontScale}
          onClose={() => setSettingsOpen(false)}
          onChanged={async () => {
            await Promise.all([loadSources(), loadSettings()]);
            await loadEvents();
            await loadTasks();
          }}
        />
      )}

      {taskModal && (
        <TaskModal
          mode={taskModal.mode}
          task={taskModal.task}
          presetDate={taskModal.presetDate}
          onSave={taskModal.mode === 'edit' ? handleUpdateTask : handleCreateTask}
          onDelete={taskModal.mode === 'edit' ? () => handleDeleteTask(taskModal.task!.id) : undefined}
          onClose={() => setTaskModal(null)}
        />
      )}

      {nextReminder && (
        <ReminderBanner
          task={nextReminder}
          onComplete={handleToggleTask}
          onDismiss={handleDismissReminder}
        />
      )}
    </div>
  );
}

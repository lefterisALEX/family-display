import { useEffect, useMemo, useRef } from 'react';
import type { CalendarEvent, Task } from '../types';
import { addDays, eventOverlapsDay, sameDay, sortEvents, toDateString } from '../date';
import { EventCard } from './EventCard';
import { TaskItem } from './TaskItem';
import { sortByPriority } from '../priority';

interface WeekViewProps {
  currentWeekStart: Date;
  pagesPast: number;
  pagesFuture: number;
  events: CalendarEvent[];
  tasks: Task[];
  timeZone?: string;
  scrollRequest: { date: Date; nonce: number };
  onToggleTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onAddTask: (date: string) => void;
  onActiveWeekChange: (date: Date) => void;
}

const DAYS = 14;

function WeekPage({
  pageStart,
  events,
  tasks,
  timeZone,
  onToggleTask,
  onEditTask,
  onAddTask,
}: {
  pageStart: Date;
  events: CalendarEvent[];
  tasks: Task[];
  timeZone?: string;
  onToggleTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onAddTask: (date: string) => void;
}) {
  const days = Array.from({ length: DAYS }, (_, i) => addDays(pageStart, i));
  const today = new Date();

  return (
    <div className="grid h-full grid-cols-7 grid-rows-2 gap-1.5 sm:gap-2">
      {days.map((day, index) => {
        const dayEvents = sortEvents(
          events.filter((e) => eventOverlapsDay(e, day, timeZone)),
        );
        const dayStr = toDateString(day, timeZone);
        const dayTasks = sortByPriority(tasks.filter((t) => t.dueDate === dayStr));
        const isToday = sameDay(day, today);
        const isNextWeek = index >= 7;

        return (
          <div
            key={day.toISOString()}
            className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-slate-900/60 ${
              isToday
                ? 'border-sky-500 ring-1 ring-sky-500'
                : isNextWeek
                  ? 'border-slate-800/60'
                  : 'border-slate-800'
            }`}
          >
            <div
              className={`relative px-2 py-1.5 text-center ${
                isToday ? 'bg-sky-500/10' : 'bg-slate-900/80'
              }`}
            >
              <div className="text-[10px] uppercase tracking-wide text-slate-400 sm:text-xs">
                {day.toLocaleDateString(undefined, {
                  weekday: 'short',
                  ...(timeZone ? { timeZone } : {}),
                })}
              </div>
              <div
                className={`text-base font-semibold sm:text-xl ${
                  isToday ? 'text-sky-400' : 'text-slate-100'
                }`}
              >
                {timeZone
                  ? Number(
                      new Intl.DateTimeFormat(undefined, {
                        timeZone,
                        day: 'numeric',
                      }).format(day),
                    )
                  : day.getDate()}
              </div>
              <button
                onClick={() => onAddTask(dayStr)}
                className="absolute right-1 top-1.5 rounded px-1 text-xs text-slate-500 opacity-50 transition-opacity hover:text-sky-400 hover:opacity-100 focus:opacity-100"
                aria-label={`Add task on ${dayStr}`}
              >
                +
              </button>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
              {dayEvents.map((event) => (
                <EventCard key={event.id} event={event} timeZone={timeZone} />
              ))}
              {dayTasks.length > 0 && (
                <div
                  className={`space-y-1 ${
                    dayEvents.length > 0 ? 'mt-1 border-t border-slate-700 pt-1.5' : ''
                  }`}
                >
                  {dayTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggle={onToggleTask}
                      onEdit={onEditTask}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WeekView({
  currentWeekStart,
  pagesPast,
  pagesFuture,
  events,
  tasks,
  timeZone,
  scrollRequest,
  onToggleTask,
  onEditTask,
  onAddTask,
  onActiveWeekChange,
}: WeekViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const pages = useMemo(() => {
    const count = pagesPast + pagesFuture + 1;
    return Array.from({ length: count }, (_, i) =>
      addDays(currentWeekStart, (i - pagesPast) * DAYS),
    );
  }, [currentWeekStart, pagesPast, pagesFuture]);

  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const activeRef = useRef<number | null>(null);
  const didMount = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const h = container.clientHeight || 1;
      const list = pagesRef.current;
      const idx = Math.max(
        0,
        Math.min(list.length - 1, Math.round(container.scrollTop / h)),
      );
      if (activeRef.current !== idx) {
        activeRef.current = idx;
        onActiveWeekChange(list[idx]);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [onActiveWeekChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const list = pagesRef.current;
    const h = container.clientHeight;
    let idx = list.findIndex(
      (p) => p.getTime() === scrollRequest.date.getTime(),
    );
    if (idx < 0) {
      let bestDiff = Infinity;
      list.forEach((p, i) => {
        const diff = Math.abs(p.getTime() - scrollRequest.date.getTime());
        if (diff < bestDiff) {
          bestDiff = diff;
          idx = i;
        }
      });
    }
    if (idx >= 0 && h > 0) {
      container.scrollTo({
        top: idx * h,
        behavior: didMount.current ? 'smooth' : 'auto',
      });
    }
    didMount.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollRequest.nonce, scrollRequest.date]);

  // Translate a wheel/trackpad gesture into a single-page flip. Without this,
  // mandatory snap can swallow small wheel deltas and nested day columns can
  // capture the gesture, so the pager only moved when the scrollbar was dragged.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let lockUntil = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      // Let an inner column scroll first while it still has room this direction.
      let el = e.target as HTMLElement | null;
      while (el && el !== container) {
        if (el.scrollHeight - el.clientHeight > 1) {
          const atTop = el.scrollTop <= 0;
          const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
          if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
          break;
        }
        el = el.parentElement;
      }
      e.preventDefault();
      const now = Date.now();
      if (now < lockUntil) return;
      const h = container.clientHeight || 1;
      const list = pagesRef.current;
      const current = Math.round(container.scrollTop / h);
      const dir = e.deltaY > 0 ? 1 : -1;
      const target = Math.max(0, Math.min(list.length - 1, current + dir));
      if (target === current) return;
      lockUntil = now + 450;
      container.scrollTo({ top: target * h, behavior: 'smooth' });
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain"
    >
      {pages.map((pageStart) => (
        <section
          key={pageStart.toISOString()}
          data-page-start={pageStart.toISOString()}
          className="h-full snap-start"
        >
          <WeekPage
            pageStart={pageStart}
            events={events}
            tasks={tasks}
            timeZone={timeZone}
            onToggleTask={onToggleTask}
            onEditTask={onEditTask}
            onAddTask={onAddTask}
          />
        </section>
      ))}
    </div>
  );
}

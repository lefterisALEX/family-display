import type { CalendarEvent, Task } from '../types';
import { addDays, eventOverlapsDay, formatDate, sortEvents, toDateString } from '../date';
import { EventCard } from './EventCard';
import { TaskItem } from './TaskItem';
import { sortByPriority } from '../priority';

interface AgendaViewProps {
  weekStart: Date;
  events: CalendarEvent[];
  tasks: Task[];
  timeZone?: string;
  onToggleTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
}

const DAYS = 14;

export function AgendaView({
  weekStart,
  events,
  tasks,
  timeZone,
  onToggleTask,
  onEditTask,
}: AgendaViewProps) {
  const days = Array.from({ length: DAYS }, (_, i) => addDays(weekStart, i));
  const backlog = sortByPriority(tasks.filter((t) => !t.dueDate));

  return (
    <div className="h-full space-y-4 overflow-y-auto">
      {days.map((day) => {
        const dayEvents = sortEvents(
          events.filter((e) => eventOverlapsDay(e, day, timeZone)),
        );
        const dayStr = toDateString(day, timeZone);
        const dayTasks = sortByPriority(tasks.filter((t) => t.dueDate === dayStr));
        if (dayEvents.length === 0 && dayTasks.length === 0) return null;

        return (
          <div key={day.toISOString()}>
            <div className="mb-2 flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-300">
                {formatDate(day, timeZone)}
              </h3>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            {dayTasks.length > 0 && (
              <div className="mb-2 space-y-1">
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

            {dayEvents.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {dayEvents.map((event) => (
                  <EventCard key={event.id} event={event} timeZone={timeZone} />
                ))}
              </div>
            )}
          </div>
        );
      })}

      {backlog.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-300">Someday</h3>
            <div className="h-px flex-1 bg-slate-800" />
          </div>
          <div className="space-y-1">
            {backlog.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onToggle={onToggleTask}
                onEdit={onEditTask}
              />
            ))}
          </div>
        </div>
      )}

      {events.length === 0 && tasks.length === 0 && (
        <div className="flex h-full items-center justify-center text-sm text-slate-500">
          No events or tasks in the next two weeks.
        </div>
      )}
    </div>
  );
}

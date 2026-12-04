import type { Task } from '../types';
import { priorityAnnounces, priorityStyle } from '../priority';

interface ReminderBannerProps {
  task: Task;
  onComplete: (task: Task) => void;
  onDismiss: (task: Task) => void;
}

export function ReminderBanner({ task, onComplete, onDismiss }: ReminderBannerProps) {
  const remindAt = task.remindAt ? new Date(task.remindAt) : null;
  const timeLabel = remindAt
    ? remindAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : '';
  const priority = priorityStyle(task.priority);
  const announces = priorityAnnounces(task.priority);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/60 bg-slate-900 p-6 text-center shadow-2xl">
        <div className="mb-2 text-4xl">⏰</div>
        <div className="flex items-center justify-center gap-2 text-[10px] uppercase tracking-[0.2em] text-amber-400">
          <span className={`h-2.5 w-2.5 rounded-full ${priority.accent}`} />
          {priority.label} Reminder{timeLabel ? ` · ${timeLabel}` : ''}
          {announces && <span className="text-slate-500">· 🔊 speakers</span>}
        </div>
        <div className="mt-2 text-2xl font-semibold text-slate-100">{task.title}</div>
        {task.notes && <div className="mt-1 text-sm text-slate-400">{task.notes}</div>}
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => onComplete(task)}
            className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
          >
            Done
          </button>
          <button
            onClick={() => onDismiss(task)}
            className="rounded-lg bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}

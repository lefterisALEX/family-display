import type { Task } from '../types';
import { priorityStyle } from '../priority';

interface TaskItemProps {
  task: Task;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  compact?: boolean;
}

export function TaskItem({ task, onToggle, onEdit, compact }: TaskItemProps) {
  const priority = priorityStyle(task.priority);
  return (
    <div
      className={`group flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors ${
        task.completedAt ? 'bg-slate-800/40' : priority.row
      }`}
    >
      <span
        className={`h-3.5 w-1 shrink-0 rounded-full ${priority.accent}`}
        aria-hidden="true"
      />
      <button
        onClick={() => onToggle(task)}
        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] leading-none transition-colors ${
          task.completedAt
            ? 'border-emerald-500 bg-emerald-500 text-slate-900'
            : 'border-slate-500 text-transparent hover:border-emerald-400'
        }`}
        aria-label={task.completedAt ? 'Mark incomplete' : 'Mark complete'}
      >
        ✓
      </button>
      <button
        onClick={() => onEdit(task)}
        className={`min-w-0 flex-1 truncate text-left text-xs ${
          task.completedAt ? 'text-slate-500 line-through' : 'text-slate-100'
        }`}
        title={task.title}
      >
        {task.title}
      </button>
    </div>
  );
}

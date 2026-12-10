import type { Task } from '../types';
import { priorityStyle } from '../priority';
import { hexWithAlpha } from '../projectColors';

interface TaskItemProps {
  task: Task;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  compact?: boolean;
}

export function TaskItem({ task, onToggle, onEdit, compact }: TaskItemProps) {
  const priority = priorityStyle(task.priority);
  const mode = task.projectMode ?? 'both';
  const hasIcon = Boolean(task.projectIcon);
  const showIcon = hasIcon && mode !== 'text';
  const showText = Boolean(task.projectLabel) && (mode !== 'icon' || !hasIcon);
  return (
    <div
      className={`group flex items-center gap-1.5 rounded-md border border-slate-700/60 px-2 py-1.5 transition-colors ${
        task.completedAt ? 'bg-slate-800/40' : priority.row
      }`}
    >
      <span
        className={`h-4 w-1.5 shrink-0 rounded-full ${priority.accent}`}
        aria-hidden="true"
      />
      <button
        onClick={() => onToggle(task)}
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] leading-none transition-colors ${
          task.completedAt
            ? 'border-emerald-500 bg-emerald-500 text-slate-900'
            : 'border-slate-400 text-transparent hover:border-emerald-400'
        }`}
        aria-label={task.completedAt ? 'Mark incomplete' : 'Mark complete'}
      >
        ✓
      </button>
      <button
        onClick={() => onEdit(task)}
        className={`min-w-0 flex-1 truncate text-left text-sm font-medium ${
          task.completedAt ? 'text-slate-500 line-through' : 'text-slate-100'
        }`}
        title={task.title}
      >
        {task.title}
      </button>
      {task.projectLabel && (showIcon || showText) && (
        <span
          className={`flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] ${
            task.projectColor
              ? ''
              : task.completedAt
                ? 'bg-slate-800/60 text-slate-500'
                : 'bg-slate-700/60 text-slate-300'
          } ${task.completedAt ? 'opacity-60' : ''}`}
          style={
            task.projectColor
              ? {
                  color: task.projectColor,
                  backgroundColor: hexWithAlpha(task.projectColor, 0.18),
                }
              : undefined
          }
          title={task.projectLabel}
        >
          {showIcon && <span aria-hidden="true">{task.projectIcon}</span>}
          {showText && (
            <span className="max-w-[6rem] truncate">{task.projectLabel}</span>
          )}
        </span>
      )}
    </div>
  );
}

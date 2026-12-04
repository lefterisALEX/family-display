import { useState } from 'react';
import type { Task } from '../types';
import { PRIORITY_OPTIONS, priorityStyle } from '../priority';

interface TaskModalProps {
  mode: 'add' | 'edit';
  task?: Task;
  presetDate?: string;
  onSave: (input: {
    title: string;
    notes: string | null;
    dueDate: string | null;
    remindAt: string | null;
    priority: number;
  }) => void;
  onDelete?: () => void;
  onClose: () => void;
}

function isoToLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function TaskModal({ mode, task, presetDate, onSave, onDelete, onClose }: TaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? presetDate ?? '');
  const [remindAt, setRemindAt] = useState(isoToLocalInput(task?.remindAt ?? null));
  const [priority, setPriority] = useState(task?.priority ?? 4);

  const save = () => {
    const t = title.trim();
    if (!t) return;
    const remind = remindAt ? new Date(remindAt).toISOString() : null;
    onSave({
      title: t,
      notes: notes.trim() || null,
      dueDate: dueDate || null,
      remindAt: remind,
      priority,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-sm font-semibold text-slate-100">
          {mode === 'add' ? 'New task' : 'Edit task'}
        </h2>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Title</label>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save();
              }}
              placeholder="Take plates & forks to school"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Due date <span className="text-slate-600">(leave empty for someday)</span>
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Reminder <span className="text-slate-600">(shows a pop-up on the display)</span>
            </label>
            <input
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Priority <span className="text-slate-600">(controls notifications)</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {PRIORITY_OPTIONS.map((option) => {
                const style = priorityStyle(option.value);
                const active = priority === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPriority(option.value)}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? 'border-sky-500 bg-slate-800 text-slate-100'
                        : 'border-slate-700 bg-slate-800/50 text-slate-400 hover:bg-slate-800'
                    }`}
                    title={option.description}
                  >
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.accent}`} />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {PRIORITY_OPTIONS.find((o) => o.value === priority)?.description}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <div>
            {mode === 'edit' && onDelete && (
              <button
                onClick={onDelete}
                className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
              >
                Delete
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              onClick={save}
              disabled={!title.trim()}
              className="rounded-lg bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-400 hover:bg-sky-500/20 disabled:opacity-50"
            >
              {mode === 'add' ? 'Add' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

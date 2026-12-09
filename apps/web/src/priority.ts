import type { Task } from './types';

export interface PriorityStyle {
  label: string;
  row: string;
  accent: string;
}

const PRIORITY_STYLES: Record<number, PriorityStyle> = {
  1: {
    label: 'P1',
    row: 'bg-red-500/20 hover:bg-red-500/30',
    accent: 'bg-red-500',
  },
  2: {
    label: 'P2',
    row: 'bg-amber-500/20 hover:bg-amber-500/30',
    accent: 'bg-amber-500',
  },
  3: {
    label: 'P3',
    row: 'bg-sky-500/15 hover:bg-sky-500/25',
    accent: 'bg-sky-500',
  },
  4: {
    label: 'P4',
    row: 'bg-slate-700/50 hover:bg-slate-700/70',
    accent: 'bg-slate-400',
  },
};

export function priorityStyle(priority: number): PriorityStyle {
  return PRIORITY_STYLES[priority] ?? PRIORITY_STYLES[4];
}

// Priority (UI-style): 1 = highest, 4 = default.
// Popup on the display: P1 (popup + speaker) and P2 (popup only).
export function priorityShowsPopup(priority: number): boolean {
  return priority === 1 || priority === 2;
}

// Speaker announcement (informational; the server acts on this too): P1 and P3.
export function priorityAnnounces(priority: number): boolean {
  return priority === 1 || priority === 3;
}

export const PRIORITY_OPTIONS: { value: number; label: string; description: string }[] = [
  { value: 1, label: 'P1 · Urgent', description: 'Popup + speaker announcement' },
  { value: 2, label: 'P2 · High', description: 'Popup on the display' },
  { value: 3, label: 'P3 · Medium', description: 'Speaker announcement only' },
  { value: 4, label: 'P4 · Default', description: 'Display only, no notification' },
];

export function sortByPriority(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => a.priority - b.priority);
}

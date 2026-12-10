// Badge colour choices for Todoist projects on the display. An empty hex means
// "use the default" (neutral slate) styling.
export interface ProjectColor {
  label: string;
  hex: string;
}

export const PROJECT_COLORS: ProjectColor[] = [
  { label: 'Default', hex: '' },
  { label: 'Red', hex: '#ef4444' },
  { label: 'Orange', hex: '#f97316' },
  { label: 'Yellow', hex: '#eab308' },
  { label: 'Green', hex: '#22c55e' },
  { label: 'Teal', hex: '#14b8a6' },
  { label: 'Sky', hex: '#0ea5e9' },
  { label: 'Violet', hex: '#8b5cf6' },
  { label: 'Pink', hex: '#ec4899' },
];

export function hexWithAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

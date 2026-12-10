import { Clock, type ClockFormat } from './Clock';
import { CurrentConditions } from './CurrentConditions';
import { CalendarTodayIcon, RefreshIcon, SettingsIcon } from './Icons';

interface HeaderProps {
  tab: 'calendar' | 'weather' | 'home';
  onTabChange: (tab: 'calendar' | 'weather' | 'home') => void;
  view: 'week' | 'agenda';
  onViewChange: (view: 'week' | 'agenda') => void;
  timeZone?: string;
  clockFormat: ClockFormat;
  weekOffsetLabel?: string;
  onToday: () => void;
  onSync: () => void;
  syncing: boolean;
  onSettings: () => void;
}

export function Header(props: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-900/80 px-3 py-2 backdrop-blur sm:px-4 sm:py-3">
      <div className="flex rounded-lg border border-slate-800 p-0.5">
        <button
          onClick={() => props.onTabChange('calendar')}
          className={`rounded-md px-3 py-1 text-xs ${
            props.tab === 'calendar'
              ? 'bg-slate-700 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Calendar
        </button>
        <button
          onClick={() => props.onTabChange('weather')}
          className={`rounded-md px-3 py-1 text-xs ${
            props.tab === 'weather'
              ? 'bg-slate-700 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Weather
        </button>
        <button
          onClick={() => props.onTabChange('home')}
          className={`rounded-md px-3 py-1 text-xs ${
            props.tab === 'home'
              ? 'bg-slate-700 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Home
        </button>
      </div>

      {props.tab === 'calendar' && (
        <>
          <button
            onClick={props.onToday}
            aria-label="Today"
            title="Today"
            className="flex items-center justify-center rounded-lg bg-slate-800 p-2 text-slate-200 hover:bg-slate-700"
          >
            <CalendarTodayIcon className="h-4 w-4" />
          </button>
          {props.weekOffsetLabel && (
            <span className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300">
              {props.weekOffsetLabel}
            </span>
          )}
        </>
      )}

      <div className="ml-auto flex items-center gap-2">
        {props.tab === 'calendar' && (
          <div className="flex rounded-lg border border-slate-800 p-0.5">
            <button
              onClick={() => props.onViewChange('week')}
              className={`rounded-md px-2 py-1 text-xs ${
                props.view === 'week'
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              2 Weeks
            </button>
            <button
              onClick={() => props.onViewChange('agenda')}
              className={`rounded-md px-2 py-1 text-xs ${
                props.view === 'agenda'
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Agenda
            </button>
          </div>
        )}

        <button
          onClick={props.onSync}
          disabled={props.syncing || props.tab === 'weather'}
          aria-label="Sync"
          title="Sync"
          className="flex items-center justify-center rounded-lg bg-sky-500/10 p-2 text-sky-400 hover:bg-sky-500/20 disabled:opacity-50"
        >
          <RefreshIcon className={`h-4 w-4 ${props.syncing ? 'animate-spin' : ''}`} />
        </button>

        <button
          onClick={props.onSettings}
          aria-label="Settings"
          title="Settings"
          className="flex items-center justify-center rounded-lg bg-slate-800 p-2 text-slate-200 hover:bg-slate-700"
        >
          <SettingsIcon className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <CurrentConditions />
          <Clock timeZone={props.timeZone} format={props.clockFormat} />
        </div>
      </div>
    </header>
  );
}

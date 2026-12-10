import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  Source,
  WeatherConfig,
  HaEntityConfig,
  HaEntityRef,
  HaTtsConfig,
  TodoistConfig,
  TodoistProject,
  ProjectBadgeMode,
} from '../types';
import type { ClockFormat } from './Clock';
import type { FontScale } from '../App';
import { api } from '../api';
import { DEFAULT_PROJECT_ICON, PROJECT_ICONS } from '../projectIcons';
import { PROJECT_COLORS } from '../projectColors';

interface SettingsModalProps {
  sources: Source[];
  timeZone?: string;
  weather?: WeatherConfig;
  wakeLockEnabled: boolean;
  wakeLockState: 'active' | 'released' | 'failed' | 'unsupported' | 'off';
  onWakeLockChange: (enabled: boolean) => void;
  clockFormat: ClockFormat;
  onClockFormatChange: (format: ClockFormat) => void;
  autoReturn: boolean;
  onAutoReturnChange: (enabled: boolean) => void;
  autoReturnToday: boolean;
  onAutoReturnTodayChange: (enabled: boolean) => void;
  fontScale: FontScale;
  onFontScaleChange: (scale: FontScale) => void;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

function SourceRow({
  source,
  onChanged,
}: {
  source: Source;
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState(source.name);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(source.name);
  }, [source.name]);

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === source.name) {
      setName(source.name);
      return;
    }
    setBusy(true);
    try {
      await api.updateSource(source.id, { name: trimmed });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function setColor(color: string) {
    setBusy(true);
    try {
      await api.updateSource(source.id, { color });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function toggleEnabled() {
    setBusy(true);
    try {
      await api.updateSource(source.id, { enabled: !source.enabled });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${source.name}"?`)) return;
    setBusy(true);
    try {
      await api.deleteSource(source.id);
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={source.color}
          onChange={(e) => setColor(e.target.value)}
          disabled={busy}
          className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
          aria-label={`Color for ${source.name}`}
        />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        />
        <button
          onClick={toggleEnabled}
          disabled={busy}
          className={`rounded-lg px-3 py-2 text-xs font-medium ${
            source.enabled
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-slate-800 text-slate-400'
          }`}
        >
          {source.enabled ? 'Enabled' : 'Disabled'}
        </button>
        <button
          onClick={remove}
          disabled={busy}
          className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
        >
          Delete
        </button>
      </div>

      <div className="mt-2 truncate font-mono text-[10px] text-slate-500">
        {source.url}
      </div>
      <div className="mt-1 text-[10px] text-slate-500">
        {source.lastSyncedAt
          ? `Last synced ${new Date(source.lastSyncedAt).toLocaleString()}`
          : 'Not synced yet'}
        {source.lastError && (
          <span className="ml-2 text-red-400">Error: {source.lastError}</span>
        )}
      </div>
    </div>
  );
}

function TimezonePicker({
  timeZone,
  onChanged,
}: {
  timeZone?: string;
  onChanged: () => Promise<void>;
}) {
  const zones = useMemo(() => {
    try {
      const supported = (Intl as any).supportedValuesOf?.('timeZone') as
        | string[]
        | undefined;
      if (supported && supported.length > 0) return supported;
    } catch {
      // fall through
    }
    const fallback = [
      'UTC',
      'Europe/Amsterdam',
      'Europe/Athens',
      'Europe/London',
      'Europe/Berlin',
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/Los_Angeles',
      'Asia/Tokyo',
      'Australia/Sydney',
    ];
    return fallback;
  }, []);

  const [value, setValue] = useState(timeZone ?? 'UTC');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (timeZone) setValue(timeZone);
  }, [timeZone]);

  async function save(next: string) {
    setBusy(true);
    setSaved(false);
    try {
      await api.updateSettings({ timezone: next });
      setSaved(true);
      await onChanged();
      window.setTimeout(() => setSaved(false), 2000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <h3 className="mb-2 text-sm font-semibold text-slate-200">Timezone</h3>
      <div className="flex items-center gap-2">
        <select
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            void save(e.target.value);
          }}
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
        {saved && <span className="text-xs text-emerald-400">Saved</span>}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Times are shown in this timezone. All-day events keep their calendar date.
      </p>
    </div>
  );
}

interface GeoResult {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
}

function searchCities(query: string): Promise<GeoResult[]> {
  const params = new URLSearchParams({
    name: query,
    count: '6',
    language: 'en',
    format: 'json',
  });
  return fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`)
    .then((r) => r.json())
    .then((data: { results?: GeoResult[] }) => data.results ?? []);
}

function WeatherSettings({
  weather,
  onChanged,
}: {
  weather?: WeatherConfig;
  onChanged: () => Promise<void>;
}) {
  const [latitude, setLatitude] = useState(weather?.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(weather?.longitude?.toString() ?? '');
  const [location, setLocation] = useState(weather?.location ?? '');
  const [units, setUnits] = useState<'c' | 'f'>(weather?.units ?? 'c');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    setLatitude(weather?.latitude?.toString() ?? '');
    setLongitude(weather?.longitude?.toString() ?? '');
    setLocation(weather?.location ?? '');
    setUnits(weather?.units ?? 'c');
  }, [weather]);

  async function doSearch() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearched(false);
    setResults([]);
    try {
      const found = await searchCities(q);
      setResults(found);
      setSearched(true);
    } catch {
      setResults([]);
      setSearched(true);
    } finally {
      setSearching(false);
    }
  }

  function pickCity(city: GeoResult) {
    setLatitude(city.latitude.toFixed(4));
    setLongitude(city.longitude.toFixed(4));
    setLocation(city.name);
    setQuery(city.name);
    setResults([]);
    setSearched(false);
  }

  async function save() {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      await api.updateSettings({
        weather: {
          latitude: latitude.trim() ? Number(latitude.trim()) : undefined,
          longitude: longitude.trim() ? Number(longitude.trim()) : undefined,
          location: location.trim() || undefined,
          units,
        },
      });
      setSaved(true);
      await onChanged();
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Weather</h3>
        {saved && <span className="text-xs text-emerald-400">Saved</span>}
      </div>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearched(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void doSearch();
            }
          }}
          placeholder="Search for a city…"
          className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        />
        <button
          onClick={doSearch}
          disabled={searching || !query.trim()}
          className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          {searching ? '…' : 'Search'}
        </button>
      </div>
      {results.length > 0 && (
        <ul className="mt-2 space-y-1">
          {results.map((city) => (
            <li key={`${city.name}-${city.latitude}-${city.longitude}`}>
              <button
                onClick={() => pickCity(city)}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
              >
                {city.name}
                {[city.admin1, city.country].filter(Boolean).length > 0 && (
                  <span className="ml-1 text-xs text-slate-500">
                    {[city.admin1, city.country].filter(Boolean).join(', ')}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {searched && results.length === 0 && (
        <div className="mt-2 text-xs text-slate-500">No cities found.</div>
      )}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          value={latitude}
          onChange={(e) => setLatitude(e.target.value)}
          placeholder="Latitude (e.g. 52.3676)"
          inputMode="decimal"
          className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        />
        <input
          value={longitude}
          onChange={(e) => setLongitude(e.target.value)}
          placeholder="Longitude (e.g. 4.9041)"
          inputMode="decimal"
          className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        />
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex rounded-lg border border-slate-800 p-0.5">
          <button
            onClick={() => setUnits('c')}
            className={`rounded-md px-2 py-1 text-xs ${
              units === 'c' ? 'bg-slate-700 text-slate-100' : 'text-slate-400'
            }`}
          >
            °C
          </button>
          <button
            onClick={() => setUnits('f')}
            className={`rounded-md px-2 py-1 text-xs ${
              units === 'f' ? 'bg-slate-700 text-slate-100' : 'text-slate-400'
            }`}
          >
            °F
          </button>
        </div>
        <button
          onClick={save}
          disabled={busy}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save weather'}
        </button>
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Search for a city to auto-fill the coordinates, or enter latitude and
        longitude manually. The location name is shown on the weather tab.
        Forecast updates every ~15 minutes via Open-Meteo (no API key needed).
      </p>
    </div>
  );
}

function WakeLockSettings({
  enabled,
  state,
  onChange,
}: {
  enabled: boolean;
  state: SettingsModalProps['wakeLockState'];
  onChange: (enabled: boolean) => void;
}) {
  const statusText: Record<SettingsModalProps['wakeLockState'], string> = {
    active: 'Screen is being kept awake',
    released: 'Not holding the screen',
    failed: 'Wake lock failed (browser refused)',
    unsupported: 'Wake lock not supported by this browser',
    off: 'Wake lock disabled',
  };

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Wake lock</h3>
        <button
          onClick={() => onChange(!enabled)}
          className={`relative h-6 w-12 shrink-0 rounded-full transition-colors ${
            enabled ? 'bg-sky-500' : 'bg-slate-700'
          }`}
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle wake lock"
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        {statusText[state]}. Keeps the screen on while this tab is open so the
        display never sleeps. The browser only allows this over HTTPS (or
        localhost) — your Tailscale URL is fine.
      </p>
    </div>
  );
}

function ToggleSwitch({
  enabled,
  onChange,
  disabled,
  label,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      disabled={disabled}
      className={`relative h-6 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
        enabled ? 'bg-sky-500' : 'bg-slate-700'
      }`}
      role="switch"
      aria-checked={enabled}
      aria-label={label}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          enabled ? 'translate-x-6' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function ToggleRow({
  title,
  description,
  enabled,
  onChange,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <div className="mt-6 border-t border-slate-800 pt-4 first:mt-0 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>
        </div>
        <ToggleSwitch
          enabled={enabled}
          onChange={onChange}
          label={`Toggle ${title}`}
        />
      </div>
    </div>
  );
}

function EntityPicker({
  label,
  type,
  entities,
  onChange,
}: {
  label: string;
  type: 'temperatures' | 'lights' | 'scenes' | 'mediaPlayers';
  entities: HaEntityRef[];
  onChange: (list: HaEntityRef[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState<HaEntityRef[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError(null);
    api
      .listHaEntities(type, '')
      .then((found) => {
        if (active) setAll(found);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [type]);

  function add(ref: HaEntityRef) {
    if (entities.some((e) => e.id === ref.id)) return;
    onChange([...entities, ref]);
  }

  function remove(id: string) {
    onChange(entities.filter((e) => e.id !== id));
  }

  const needle = query.trim().toLowerCase();
  const available = all
    .filter((r) => !entities.some((e) => e.id === r.id))
    .filter(
      (r) => !needle || `${r.name} ${r.id}`.toLowerCase().includes(needle),
    );

  return (
    <div className="mt-3">
      <div className="mb-1 text-xs font-medium text-slate-300">{label}</div>
      <div className="space-y-1">
        {entities.map((e) => (
          <div
            key={e.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5"
          >
            <div className="truncate">
              <span className="text-xs text-slate-200">{e.name}</span>
              <span className="ml-2 font-mono text-[10px] text-slate-500">{e.id}</span>
            </div>
            <button
              onClick={() => remove(e.id)}
              className="shrink-0 text-xs text-red-400 hover:text-red-300"
              aria-label={`Remove ${e.name}`}
            >
              ✕
            </button>
          </div>
        ))}
        {entities.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-800 px-3 py-2 text-[11px] text-slate-600">
            None added yet.
          </div>
        )}
      </div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Filter ${label.toLowerCase()}…`}
        className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
      />
      {error && <div className="mt-1 text-[11px] text-red-400">{error}</div>}
      {busy && !error && (
        <div className="mt-1 text-[11px] text-slate-500">Loading entities…</div>
      )}
      {!busy && !error && available.length > 0 && (
        <div className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
          {available.map((r) => (
            <button
              key={r.id}
              onClick={() => add(r)}
              className="flex w-full items-center justify-between gap-2 rounded border border-slate-800 px-3 py-1 text-left text-xs text-slate-400 hover:bg-slate-800"
            >
              <span className="truncate">{r.name}</span>
              <span className="ml-2 font-mono text-[10px] text-slate-500">{r.id}</span>
            </button>
          ))}
        </div>
      )}
      {!busy && !error && available.length === 0 && all.length > 0 && (
        <div className="mt-1 text-[11px] text-slate-600">All available entities already added.</div>
      )}
      {!busy && !error && all.length === 0 && (
        <div className="mt-1 text-[11px] text-slate-600">No {type} found in Home Assistant.</div>
      )}
    </div>
  );
}

function HaSettings() {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [config, setConfig] = useState<HaEntityConfig>({
    temperatures: [],
    lights: [],
    scenes: [],
    mediaPlayers: [],
  });
  const [tts, setTts] = useState<HaTtsConfig>({ enabled: false, voice: null });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getHaConfig()
      .then((c) => {
        setUrl(c.url);
        setHasToken(c.hasToken);
        setConfig(c.entities);
        setTts(c.tts);
      })
      .catch(() => {});
  }, []);

  const setList = (key: keyof HaEntityConfig) => (list: HaEntityRef[]) =>
    setConfig((prev) => ({ ...prev, [key]: list }));

  async function save() {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      await api.updateHaConfig({
        url,
        token: token || undefined,
        entities: config,
        tts,
      });
      setHasToken(true);
      setToken('');
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function testTts() {
    setTesting(true);
    setError(null);
    try {
      await api.updateHaConfig({ tts });
      await api.testHaTts();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Home Assistant</h3>
        {saved && <span className="text-xs text-emerald-400">Saved</span>}
      </div>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="http://homeassistant.local:8123"
        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
      />
      <input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder={hasToken ? 'Long-lived token (keep to leave unchanged)' : 'Long-lived access token'}
        type="password"
        className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
      />
      <button
        onClick={save}
        disabled={busy}
        className="mt-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50"
      >
        {busy ? 'Saving…' : 'Save Home Assistant'}
      </button>
      {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Create a long-lived access token in Home Assistant (Profile → Security →
        Long-lived access tokens). The token stays on the server.
      </p>

      <EntityPicker
        label="Temperatures"
        type="temperatures"
        entities={config.temperatures}
        onChange={setList('temperatures')}
      />
      <EntityPicker
        label="Lights"
        type="lights"
        entities={config.lights}
        onChange={setList('lights')}
      />
      <EntityPicker label="Scenes" type="scenes" entities={config.scenes} onChange={setList('scenes')} />

      <EntityPicker
        label="Sonos / speakers"
        type="mediaPlayers"
        entities={config.mediaPlayers}
        onChange={setList('mediaPlayers')}
      />

      <div className="mt-4 border-t border-slate-800 pt-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-semibold text-slate-200">
              Announce reminders on speakers
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Speak due task reminders over the selected speakers using Home
              Assistant text-to-speech.
            </p>
          </div>
          <ToggleSwitch
            enabled={tts.enabled}
            onChange={(enabled) => setTts((prev) => ({ ...prev, enabled }))}
            label="Toggle speaker reminders"
          />
        </div>

        <input
          value={tts.voice ?? ''}
          onChange={(e) => setTts((prev) => ({ ...prev, voice: e.target.value || null }))}
          placeholder="TTS voice entity (e.g. tts.google_en_com)"
          className="mt-3 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
        />

        <div className="mt-2 flex items-center gap-2">
          <button
            onClick={save}
            disabled={busy}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            onClick={testTts}
            disabled={testing || !tts.enabled || !tts.voice}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            {testing ? 'Testing…' : 'Test voice'}
          </button>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          Enter the TTS entity id from Home Assistant (e.g.
          <span className="font-mono"> tts.google_en_com</span> or
          <span className="font-mono"> tts.piper</span>). Reminders fire on the
          server at each sync (~every 15 minutes), so a reminder may be spoken up
          to 15 minutes after its scheduled time.
        </p>
      </div>
    </div>
  );
}

function TodoistSettings({ onChanged }: { onChanged: () => Promise<void> }) {
  const [enabled, setEnabled] = useState(false);
  const [token, setToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [projects, setProjects] = useState<TodoistProject[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [icons, setIcons] = useState<Record<string, string>>({});
  const [colors, setColors] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, ProjectBadgeMode>>({});
  const [iconPickerFor, setIconPickerFor] = useState<string | null>(null);
  const [config, setConfig] = useState<TodoistConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const c = await api.getTodoistConfig();
    setConfig(c);
    setEnabled(c.enabled);
    setHasToken(c.hasToken);
    setSelectedIds(c.projects.map((p) => p.id));
    setLabels(Object.fromEntries(c.projects.map((p) => [p.id, p.label ?? ''])));
    setIcons(Object.fromEntries(c.projects.map((p) => [p.id, p.icon ?? ''])));
    setColors(Object.fromEntries(c.projects.map((p) => [p.id, p.color ?? ''])));
    setModes(Object.fromEntries(c.projects.map((p) => [p.id, p.mode ?? 'both'])));
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (!hasToken) {
      setProjects([]);
      return;
    }
    api
      .getTodoistProjects()
      .then(setProjects)
      .catch(() => setProjects([]));
  }, [hasToken]);

  function toggleProject(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api.updateTodoistConfig({ enabled: next });
      setEnabled(next);
      await refresh();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const chosen = projects
        .filter((p) => selectedIds.includes(p.id))
        .map((p) => ({
          id: p.id,
          name: p.name,
          label: labels[p.id]?.trim() || null,
          icon: icons[p.id]?.trim() || DEFAULT_PROJECT_ICON,
          color: colors[p.id]?.trim() || null,
          mode: modes[p.id] ?? 'both',
        }));
      await api.updateTodoistConfig({
        token: token || undefined,
        projects: chosen,
      });
      setHasToken(true);
      setToken('');
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      await refresh();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function syncNow() {
    setSyncing(true);
    setError(null);
    try {
      const result = await api.syncTodoist();
      if (result.error) throw new Error(result.error);
      await refresh();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Todoist</h3>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {enabled ? 'Enabled' : 'Disabled'}
          </span>
          <ToggleSwitch
            enabled={enabled}
            onChange={toggle}
            disabled={busy}
            label="Toggle Todoist"
          />
        </div>
      </div>

      <input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder={hasToken ? 'API token (leave blank to keep current)' : 'Todoist API token'}
        type="password"
        className="mt-3 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
      />

      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-300">
            Projects to show
          </span>
          <button
            onClick={() => setSelectedIds([])}
            disabled={selectedIds.length === 0}
            className="text-[11px] text-sky-400 hover:text-sky-300 disabled:opacity-40"
          >
            All projects
          </button>
        </div>
        {!hasToken ? (
          <div className="rounded-lg border border-dashed border-slate-800 px-3 py-2 text-[11px] text-slate-600">
            Add an API token to load your projects.
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 px-3 py-2 text-[11px] text-slate-600">
            No projects found.
          </div>
        ) : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-lg border border-slate-800 p-2">
            {projects.map((p) => {
              const checked = selectedIds.includes(p.id);
              const icon = icons[p.id] || DEFAULT_PROJECT_ICON;
              const open = iconPickerFor === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border p-2 ${
                    checked ? 'border-slate-700 bg-slate-900/60' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProject(p.id)}
                        className="h-4 w-4 shrink-0 accent-sky-500"
                      />
                      <span className="truncate text-sm text-slate-200">{p.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIconPickerFor(open ? null : p.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-base hover:border-sky-500"
                      aria-label={`Choose icon for ${p.name}`}
                      title="Choose icon"
                    >
                      {icon}
                    </button>
                  </div>
                  {checked && (
                    <>
                      <input
                        value={labels[p.id] ?? ''}
                        onChange={(e) =>
                          setLabels((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder={`Display name (default: ${p.name})`}
                        className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                      />
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">Show:</span>
                        <div className="flex rounded-lg border border-slate-800 p-0.5">
                          {(['icon', 'text', 'both'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                setModes((prev) => ({ ...prev, [p.id]: m }))
                              }
                              className={`rounded-md px-2 py-1 text-[11px] ${
                                (modes[p.id] ?? 'both') === m
                                  ? 'bg-slate-700 text-slate-100'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {m === 'icon' ? 'Icon' : m === 'text' ? 'Text' : 'Both'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">Colour:</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {PROJECT_COLORS.map((c) => {
                            const active = (colors[p.id] ?? '') === c.hex;
                            return (
                              <button
                                key={c.label}
                                type="button"
                                onClick={() =>
                                  setColors((prev) => ({ ...prev, [p.id]: c.hex }))
                                }
                                title={c.label}
                                aria-label={c.label}
                                className={`h-5 w-5 rounded-full border ${
                                  active
                                    ? 'border-sky-400 ring-1 ring-sky-400'
                                    : 'border-slate-600'
                                } ${!c.hex ? 'bg-slate-700' : ''}`}
                                style={c.hex ? { backgroundColor: c.hex } : undefined}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                  {open && (
                    <div className="mt-1.5 grid grid-cols-8 gap-1">
                      {PROJECT_ICONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setIcons((prev) => ({ ...prev, [p.id]: emoji }));
                            setIconPickerFor(null);
                          }}
                          className={`flex h-8 items-center justify-center rounded-lg text-base hover:bg-slate-700 ${
                            icon === emoji ? 'bg-slate-700' : ''
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-1 text-[11px] text-slate-500">
          {selectedIds.length === 0
            ? 'All projects are synced to the display.'
            : `${selectedIds.length} project${
                selectedIds.length === 1 ? '' : 's'
              } synced to the display.`}
        </p>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={save}
          disabled={busy || (!hasToken && !token.trim())}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          onClick={syncNow}
          disabled={syncing || !enabled}
          className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          {syncing ? 'Syncing…' : 'Sync now'}
        </button>
        {saved && <span className="text-xs text-emerald-400">Saved</span>}
      </div>

      {error && <div className="mt-2 text-xs text-red-400">{error}</div>}

      {config && (
        <div className="mt-2 text-[11px] text-slate-500">
          {config.lastSyncedAt
            ? `Last synced ${new Date(config.lastSyncedAt).toLocaleString()}`
            : 'Not synced yet'}
          {config.lastError && (
            <span className="ml-2 text-red-400">Error: {config.lastError}</span>
          )}
        </div>
      )}

      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Each task shows its project name on the display. Give a project a
        friendly display name and an icon to change how it looks. Tasks from the
        selected projects appear with their due date; completing one here also
        completes it in Todoist, and vice-versa. Create a token at Todoist →
        Settings → Integrations → API token. The token stays on the server.
      </p>
    </div>
  );
}

function FontScaleSettings({
  scale,
  onChange,
}: {
  scale: FontScale;
  onChange: (scale: FontScale) => void;
}) {
  const options: { value: FontScale; label: string }[] = [
    { value: '90', label: 'Small' },
    { value: '100', label: 'Default' },
    { value: '110', label: 'Large' },
    { value: '125', label: 'XL' },
    { value: '150', label: 'XXL' },
  ];

  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <h3 className="mb-2 text-sm font-semibold text-slate-200">Font size</h3>
      <div className="flex w-fit rounded-lg border border-slate-800 p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            onClick={() => onChange(option.value)}
            className={`rounded-md px-2.5 py-1.5 text-xs ${
              scale === option.value
                ? 'bg-slate-700 text-slate-100'
                : 'text-slate-400'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ClockFormatSettings({
  format,
  onChange,
}: {
  format: ClockFormat;
  onChange: (format: ClockFormat) => void;
}) {
  return (
    <div className="mt-6 border-t border-slate-800 pt-4">
      <h3 className="mb-2 text-sm font-semibold text-slate-200">Clock format</h3>
      <div className="flex w-fit rounded-lg border border-slate-800 p-0.5">
        <button
          onClick={() => onChange('24')}
          className={`rounded-md px-3 py-1.5 text-xs ${
            format === '24' ? 'bg-slate-700 text-slate-100' : 'text-slate-400'
          }`}
        >
          24h
        </button>
        <button
          onClick={() => onChange('12')}
          className={`rounded-md px-3 py-1.5 text-xs ${
            format === '12' ? 'bg-slate-700 text-slate-100' : 'text-slate-400'
          }`}
        >
          12h
        </button>
      </div>
    </div>
  );
}

export function SettingsModal({
  sources,
  timeZone,
  weather,
  wakeLockEnabled,
  wakeLockState,
  onWakeLockChange,
  clockFormat,
  onClockFormatChange,
  autoReturn,
  onAutoReturnChange,
  autoReturnToday,
  onAutoReturnTodayChange,
  fontScale,
  onFontScaleChange,
  onClose,
  onChanged,
}: SettingsModalProps) {
  const [tab, setTab] = useState<
    'calendars' | 'homeAssistant' | 'todoist' | 'weather' | 'display'
  >('calendars');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories: {
    id: 'calendars' | 'homeAssistant' | 'todoist' | 'weather' | 'display';
    label: string;
  }[] = [
    { id: 'calendars', label: 'Calendars' },
    { id: 'homeAssistant', label: 'Home Assistant' },
    { id: 'todoist', label: 'Todoist' },
    { id: 'weather', label: 'Weather' },
    { id: 'display', label: 'Display' },
  ];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.addSource({ name: name.trim(), url: url.trim() });
      setName('');
      setUrl('');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <aside className="flex shrink-0 flex-row gap-1 border-b border-slate-800 p-3 sm:w-44 sm:flex-col sm:border-r sm:border-b-0 sm:p-4">
          <h2 className="hidden px-2 pb-2 text-lg font-semibold sm:block">
            Settings
          </h2>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setTab(c.id)}
              className={`rounded-lg px-3 py-1.5 text-left text-sm font-medium ${
                tab === c.id
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
            <h2 className="text-base font-semibold text-slate-200">
              {categories.find((c) => c.id === tab)?.label}
            </h2>
            <button
              onClick={onClose}
              className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              aria-label="Close settings"
            >
              ✕
            </button>
          </div>
          <div className="min-w-0 flex-1 overflow-y-auto p-5 sm:p-6">

          {tab === 'calendars' && (
            <div className="[&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
              <div className="space-y-2">
                {sources.map((source) => (
                  <SourceRow key={source.id} source={source} onChanged={onChanged} />
                ))}
                {sources.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-sm text-slate-500">
                    No calendars yet.
                  </div>
                )}
              </div>

              <div className="mt-6 border-t border-slate-800 pt-4">
                <h3 className="mb-2 text-sm font-semibold text-slate-200">Add calendar</h3>
                <form onSubmit={add} className="space-y-2">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Name (e.g. School)"
                    required
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
                  />
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                    required
                    type="url"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    {busy ? 'Adding & syncing…' : 'Add calendar'}
                  </button>
                  {error && <div className="text-xs text-red-400">{error}</div>}
                </form>

                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Use a secret iCal URL. Google Calendar: Settings → your calendar →
                  “Secret address in iCal format”. Outlook: Calendar settings → Shared
                  calendars → Publish → ICS. Apple: Share calendar → Public calendar.
                </p>
              </div>
            </div>
          )}

          {tab === 'homeAssistant' && (
            <div className="[&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
              <HaSettings />
            </div>
          )}

          {tab === 'todoist' && (
            <div className="[&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
              <TodoistSettings onChanged={onChanged} />
            </div>
          )}

          {tab === 'weather' && (
            <div className="[&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
              <WeatherSettings weather={weather} onChanged={onChanged} />
            </div>
          )}

          {tab === 'display' && (
            <div className="[&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
              <TimezonePicker timeZone={timeZone} onChanged={onChanged} />
              <ClockFormatSettings
                format={clockFormat}
                onChange={onClockFormatChange}
              />
              <FontScaleSettings scale={fontScale} onChange={onFontScaleChange} />
              <ToggleRow
                title="Auto-return to calendar"
                description="Switches back from the Weather tab to Calendar after 5 minutes."
                enabled={autoReturn}
                onChange={onAutoReturnChange}
              />
              <ToggleRow
                title="Auto-return to current week"
                description="Returns to this week after 5 minutes if you browsed other weeks."
                enabled={autoReturnToday}
                onChange={onAutoReturnTodayChange}
              />
              <WakeLockSettings
                enabled={wakeLockEnabled}
                state={wakeLockState}
                onChange={onWakeLockChange}
              />
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}

import {
  Alarm,
  AppPreferences,
  DEFAULT_ALARMS,
  DEFAULT_PREFERENCES,
  SnoozedAlarm,
} from '../types/alarm';

const ALARMS_KEY = 'nightbell.alarms.v1';
const SNOOZES_KEY = 'nightbell.snoozes.v1';
const PREFS_KEY = 'nightbell.prefs.v1';

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadAlarms(): Alarm[] {
  if (!canUseStorage()) return DEFAULT_ALARMS;
  try {
    const raw = window.localStorage.getItem(ALARMS_KEY);
    if (!raw) return DEFAULT_ALARMS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_ALARMS;
    return parsed as Alarm[];
  } catch {
    return DEFAULT_ALARMS;
  }
}

export function saveAlarms(alarms: Alarm[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(ALARMS_KEY, JSON.stringify(alarms));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSnoozes(): SnoozedAlarm[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(SNOOZES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return (parsed as SnoozedAlarm[]).filter((item) => item.targetTimestamp > now - 60000);
  } catch {
    return [];
  }
}

export function saveSnoozes(snoozes: SnoozedAlarm[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(SNOOZES_KEY, JSON.stringify(snoozes));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadPreferences(): AppPreferences {
  if (!canUseStorage()) return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<AppPreferences>) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

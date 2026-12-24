export type TimePeriod = 'AM' | 'PM';

export type SnoozeDuration = 5 | 10 | 15 | 20 | 30;

export type FadeInSeconds = 0 | 15 | 30;

export type ToneId =
  | 'dawn-chime'
  | 'soft-pulse'
  | 'warm-marimba'
  | 'classic-beep'
  | 'twin-bell'
  | 'radar-alarm';

export interface ToneOption {
  id: ToneId;
  name: string;
  category: 'gentle' | 'classic';
  description: string;
}

export interface Alarm {
  id: string;
  hour: number; // 1–12
  minute: number; // 0–59
  period: TimePeriod;
  enabled: boolean;
  label: string;
  repeatDays: number[]; // 0 = Sun ... 6 = Sat
  snoozeMinutes: SnoozeDuration;
  toneId: ToneId;
  fadeInSeconds: FadeInSeconds;
  lastTriggeredKey?: string; // e.g., "2026-12-23-07:00"
  createdAt: number;
}

export interface SnoozedAlarm {
  id: string;
  alarmId: string;
  targetTimestamp: number; // epoch ms
  label: string;
  snoozeMinutes: SnoozeDuration;
  toneId: ToneId;
  fadeInSeconds: FadeInSeconds;
}

export interface RingingState {
  alarmId: string;
  snoozeId?: string;
  hour: number;
  minute: number;
  period: TimePeriod;
  label: string;
  snoozeMinutes: SnoozeDuration;
  toneId: ToneId;
  fadeInSeconds: FadeInSeconds;
  isSnoozedRepeat: boolean;
}

export interface AppPreferences {
  keepScreenAwake: boolean;
  bedsideHintDismissed: boolean;
}

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'web';

export interface PlatformHealth {
  isNative: boolean;
  platform: 'ios' | 'android' | 'web';
  notifications: PermissionState;
  exactAlarm: 'granted' | 'denied' | 'not-applicable';
}

export const SNOOZE_OPTIONS: SnoozeDuration[] = [5, 10, 15, 20, 30];

export const FADE_IN_OPTIONS: { value: FadeInSeconds; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
];

export const DAY_LABELS = [
  { index: 0, short: 'S', name: 'Sun' },
  { index: 1, short: 'M', name: 'Mon' },
  { index: 2, short: 'T', name: 'Tue' },
  { index: 3, short: 'W', name: 'Wed' },
  { index: 4, short: 'T', name: 'Thu' },
  { index: 5, short: 'F', name: 'Fri' },
  { index: 6, short: 'S', name: 'Sat' },
];

export const TONE_CATALOG: ToneOption[] = [
  {
    id: 'dawn-chime',
    name: 'Dawn Chime',
    category: 'gentle',
    description: 'Warm rising harmonic bells',
  },
  {
    id: 'soft-pulse',
    name: 'Soft Pulse',
    category: 'gentle',
    description: 'Airy low-frequency bedside hum',
  },
  {
    id: 'warm-marimba',
    name: 'Warm Marimba',
    category: 'gentle',
    description: 'Calm wooden morning arpeggio',
  },
  {
    id: 'classic-beep',
    name: 'Classic Beep',
    category: 'classic',
    description: 'Crisp digital nightstand pulse',
  },
  {
    id: 'twin-bell',
    name: 'Twin Bell',
    category: 'classic',
    description: 'Bright metallic alarm ring',
  },
  {
    id: 'radar-alarm',
    name: 'Radar Alarm',
    category: 'classic',
    description: 'Sharp repeating wake-up signal',
  },
];

export const DEFAULT_ALARMS: Alarm[] = [
  {
    id: 'alarm-weekday-morning',
    hour: 7,
    minute: 0,
    period: 'AM',
    enabled: false,
    label: 'Morning alarm',
    repeatDays: [1, 2, 3, 4, 5],
    snoozeMinutes: 10,
    toneId: 'dawn-chime',
    fadeInSeconds: 15,
    createdAt: 1,
  },
  {
    id: 'alarm-weekend-slow',
    hour: 8,
    minute: 30,
    period: 'AM',
    enabled: false,
    label: 'Slow morning',
    repeatDays: [0, 6],
    snoozeMinutes: 15,
    toneId: 'warm-marimba',
    fadeInSeconds: 30,
    createdAt: 2,
  },
];

export const DEFAULT_PREFERENCES: AppPreferences = {
  keepScreenAwake: true,
  bedsideHintDismissed: false,
};

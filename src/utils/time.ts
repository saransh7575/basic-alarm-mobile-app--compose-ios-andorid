import { Alarm, SnoozedAlarm, TimePeriod, TONE_CATALOG, ToneId } from '../types/alarm';

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function to24Hour(hour: number, period: TimePeriod): number {
  const normalized = hour % 12;
  return period === 'PM' ? normalized + 12 : normalized;
}

export function fromDateTo12Hour(date: Date): {
  hour: number;
  minute: number;
  second: number;
  period: TimePeriod;
} {
  const rawHours = date.getHours();
  const period: TimePeriod = rawHours >= 12 ? 'PM' : 'AM';
  const hour = rawHours % 12 === 0 ? 12 : rawHours % 12;
  return {
    hour,
    minute: date.getMinutes(),
    second: date.getSeconds(),
    period,
  };
}

export function formatTime12(hour: number, minute: number): string {
  return `${hour}:${pad2(minute)}`;
}

export function formatTimeWithPeriod(hour: number, minute: number, period: TimePeriod): string {
  return `${hour}:${pad2(minute)} ${period}`;
}

export function formatCurrentDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function getToneName(toneId: ToneId): string {
  return TONE_CATALOG.find((t) => t.id === toneId)?.name ?? 'Dawn Chime';
}

export function getTriggerKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}-${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`;
}

export function formatRepeatDays(repeatDays: number[]): string {
  if (repeatDays.length === 0) return 'Once';
  const sorted = [...new Set(repeatDays)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (
    sorted.length === 5 &&
    sorted[0] === 1 &&
    sorted[1] === 2 &&
    sorted[2] === 3 &&
    sorted[3] === 4 &&
    sorted[4] === 5
  ) {
    return 'Weekdays';
  }
  if (sorted.length === 2 && sorted[0] === 0 && sorted[1] === 6) {
    return 'Weekends';
  }
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return sorted.map((d) => names[d]).join(', ');
}

export function getNextOccurrenceForAlarm(alarm: Alarm, fromDate: Date = new Date()): Date | null {
  if (!alarm.enabled) return null;

  const targetHour24 = to24Hour(alarm.hour, alarm.period);
  const candidate = new Date(fromDate);
  candidate.setSeconds(0, 0);
  candidate.setHours(targetHour24, alarm.minute, 0, 0);

  if (alarm.repeatDays.length === 0) {
    if (candidate.getTime() <= fromDate.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate;
  }

  for (let dayOffset = 0; dayOffset < 8; dayOffset += 1) {
    const check = new Date(fromDate);
    check.setSeconds(0, 0);
    check.setDate(check.getDate() + dayOffset);
    check.setHours(targetHour24, alarm.minute, 0, 0);
    if (
      alarm.repeatDays.includes(check.getDay()) &&
      check.getTime() > fromDate.getTime()
    ) {
      return check;
    }
  }

  return null;
}

export interface NextAlarmSummary {
  date: Date;
  label: string;
  isSnooze: boolean;
  alarmId: string;
}

export function getNextScheduledAlarm(
  alarms: Alarm[],
  snoozes: SnoozedAlarm[],
  now: Date
): NextAlarmSummary | null {
  let best: NextAlarmSummary | null = null;

  for (const snooze of snoozes) {
    if (snooze.targetTimestamp > now.getTime()) {
      const snoozeDate = new Date(snooze.targetTimestamp);
      if (!best || snoozeDate.getTime() < best.date.getTime()) {
        best = {
          date: snoozeDate,
          label: snooze.label || 'Alarm',
          isSnooze: true,
          alarmId: snooze.alarmId,
        };
      }
    }
  }

  for (const alarm of alarms) {
    const next = getNextOccurrenceForAlarm(alarm, now);
    if (next && (!best || next.getTime() < best.date.getTime())) {
      best = {
        date: next,
        label: alarm.label || 'Alarm',
        isSnooze: false,
        alarmId: alarm.id,
      };
    }
  }

  return best;
}

export function formatCountdown(target: Date, now: Date): string {
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes <= 0) return 'less than a minute';
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    if (hours === 0) return `${days}d`;
    return `${days}d ${hours}h`;
  }
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function sortAlarmsChronologically(alarms: Alarm[]): Alarm[] {
  return [...alarms].sort((a, b) => {
    const minsA = to24Hour(a.hour, a.period) * 60 + a.minute;
    const minsB = to24Hour(b.hour, b.period) * 60 + b.minute;
    if (minsA !== minsB) return minsA - minsB;
    return a.createdAt - b.createdAt;
  });
}

/**
 * Deterministic positive 32-bit integer hash for Capacitor LocalNotifications IDs.
 */
export function getNotificationId(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep within signed 31-bit integer range (1 .. 2,000,000,000)
  return (Math.abs(hash) % 1999999999) + 1;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `alarm-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

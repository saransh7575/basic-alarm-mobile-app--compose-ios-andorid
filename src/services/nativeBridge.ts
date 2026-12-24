import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications, ScheduleOptions } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Alarm, PermissionState, PlatformHealth, SnoozedAlarm } from '../types/alarm';
import { getNextOccurrenceForAlarm, getNotificationId, to24Hour } from '../utils/time';

const ANDROID_ALARM_CHANNEL_ID = 'nightbell-alarms';
const IOS_MAX_PENDING_NOTIFICATIONS = 60; // Safe buffer under Apple's 64-alert limit

function getPlatformName(): 'ios' | 'android' | 'web' {
  const platform = Capacitor.getPlatform();
  if (platform === 'ios' || platform === 'android') return platform;
  return 'web';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function initializeNativeShell(): Promise<void> {
  if (!isNativeApp()) return;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (getPlatformName() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#000000' });
    }
  } catch {
    // Non-fatal on simulators or unsupported versions
  }

  if (getPlatformName() === 'android') {
    try {
      await LocalNotifications.createChannel({
        id: ANDROID_ALARM_CHANNEL_ID,
        name: 'Alarms',
        description: 'Scheduled wake-up alarms and snoozed reminders',
        importance: 5, // High importance / heads-up alarm alert
        visibility: 1, // Public on lock screen
        vibration: true,
        sound: 'dawn_chime.wav',
      });
    } catch {
      // Safe fallback
    }
  }
}

export async function checkPlatformHealth(): Promise<PlatformHealth> {
  const platform = getPlatformName();
  if (!isNativeApp()) {
    return {
      isNative: false,
      platform: 'web',
      notifications: 'web',
      exactAlarm: 'not-applicable',
    };
  }

  let notifications: PermissionState = 'prompt';
  let exactAlarm: 'granted' | 'denied' | 'not-applicable' = 'not-applicable';

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') notifications = 'granted';
    else if (status.display === 'denied') notifications = 'denied';
    else notifications = 'prompt';
  } catch {
    notifications = 'prompt';
  }

  if (platform === 'android') {
    try {
      const exact = await LocalNotifications.checkExactNotificationSetting();
      exactAlarm = exact.exact_alarm === 'granted' ? 'granted' : 'denied';
    } catch {
      exactAlarm = 'granted';
    }
  }

  return {
    isNative: true,
    platform,
    notifications,
    exactAlarm,
  };
}

export async function requestAlarmPermissions(): Promise<PlatformHealth> {
  if (!isNativeApp()) {
    return checkPlatformHealth();
  }

  try {
    await LocalNotifications.requestPermissions();
  } catch {
    // Proceed to re-check status
  }

  return checkPlatformHealth();
}

export async function openExactAlarmSettings(): Promise<void> {
  if (getPlatformName() !== 'android') return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // Ignore on unsupported Android versions
  }
}

interface PendingEntry {
  id: number;
  title: string;
  body: string;
  at: Date;
  extra: Record<string, string | number | boolean>;
  sortTime: number;
}

/**
 * Synchronizes local alarms and snoozes with native iOS / Android LocalNotifications.
 * Automatically stays within Apple's 64 pending local notification limit by prioritizing
 * the soonest scheduled wake-ups.
 */
export async function syncNativeAlarms(alarms: Alarm[], snoozes: SnoozedAlarm[]): Promise<void> {
  if (!isNativeApp()) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    // Clear previously scheduled notifications cleanly before re-registering
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((item) => ({ id: item.id })),
      });
    }

    const now = new Date();
    const queue: PendingEntry[] = [];

    // 1. Snoozed alarms have highest priority
    for (const snooze of snoozes) {
      if (snooze.targetTimestamp > now.getTime()) {
        const at = new Date(snooze.targetTimestamp);
        queue.push({
          id: getNotificationId(`snooze-${snooze.id}`),
          title: snooze.label || 'Alarm',
          body: `Snoozed alarm (${snooze.snoozeMinutes}m)`,
          at,
          sortTime: at.getTime(),
          extra: {
            type: 'snooze',
            alarmId: snooze.alarmId,
            snoozeId: snooze.id,
            label: snooze.label,
            snoozeMinutes: snooze.snoozeMinutes,
            toneId: snooze.toneId,
            fadeInSeconds: snooze.fadeInSeconds,
          },
        });
      }
    }

    // 2. Enabled one-time and repeating alarms
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      const timeLabel = `${alarm.hour}:${String(alarm.minute).padStart(2, '0')} ${alarm.period}`;

      if (alarm.repeatDays.length === 0) {
        const nextDate = getNextOccurrenceForAlarm(alarm, now);
        if (nextDate) {
          queue.push({
            id: getNotificationId(`once-${alarm.id}`),
            title: alarm.label || 'Alarm',
            body: `${timeLabel} · Tap to snooze or dismiss`,
            at: nextDate,
            sortTime: nextDate.getTime(),
            extra: {
              type: 'alarm',
              alarmId: alarm.id,
              label: alarm.label,
              hour: alarm.hour,
              minute: alarm.minute,
              period: alarm.period,
              snoozeMinutes: alarm.snoozeMinutes,
              toneId: alarm.toneId,
              fadeInSeconds: alarm.fadeInSeconds,
            },
          });
        }
      } else {
        // Schedule next upcoming occurrence per selected weekday (rolling queue keeps iOS safe)
        const targetHour24 = to24Hour(alarm.hour, alarm.period);
        for (const weekday of alarm.repeatDays) {
          const candidate = new Date(now);
          candidate.setSeconds(0, 0);
          candidate.setHours(targetHour24, alarm.minute, 0, 0);

          let daysAhead = (weekday - candidate.getDay() + 7) % 7;
          if (daysAhead === 0 && candidate.getTime() <= now.getTime()) {
            daysAhead = 7;
          }
          candidate.setDate(candidate.getDate() + daysAhead);

          queue.push({
            id: getNotificationId(`rep-${alarm.id}-${weekday}`),
            title: alarm.label || 'Alarm',
            body: `${timeLabel} · Tap to snooze or dismiss`,
            at: candidate,
            sortTime: candidate.getTime(),
            extra: {
              type: 'alarm',
              alarmId: alarm.id,
              label: alarm.label,
              hour: alarm.hour,
              minute: alarm.minute,
              period: alarm.period,
              snoozeMinutes: alarm.snoozeMinutes,
              toneId: alarm.toneId,
              fadeInSeconds: alarm.fadeInSeconds,
            },
          });
        }
      }
    }

    queue.sort((a, b) => a.sortTime - b.sortTime);
    const limited = queue.slice(0, IOS_MAX_PENDING_NOTIFICATIONS);
    if (limited.length === 0) return;

    const options: ScheduleOptions = {
      notifications: limited.map((entry) => ({
        id: entry.id,
        title: entry.title,
        body: entry.body,
        channelId: getPlatformName() === 'android' ? ANDROID_ALARM_CHANNEL_ID : undefined,
        sound: getPlatformName() === 'android' ? 'dawn_chime.wav' : 'dawn_chime.caf',
        schedule: {
          at: entry.at,
          allowWhileIdle: true,
        },
        extra: entry.extra,
      })),
    };

    await LocalNotifications.schedule(options);
  } catch {
    // Non-fatal in web preview or when permissions are denied
  }
}

export async function subscribeToNotificationEvents(
  onTrigger: (extra: Record<string, unknown>) => void
): Promise<() => void> {
  if (!isNativeApp()) {
    return () => {};
  }

  const received = await LocalNotifications.addListener('localNotificationReceived', (notif) => {
    onTrigger((notif.extra as Record<string, unknown>) ?? {});
  });

  const action = await LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (event) => {
      onTrigger((event.notification.extra as Record<string, unknown>) ?? {});
    }
  );

  return () => {
    received.remove();
    action.remove();
  };
}

export async function triggerLightHaptic(): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(12);
    } catch {
      // Safe no-op
    }
  }
}

export async function triggerAlarmVibration(): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.notification({ type: NotificationType.Warning });
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([260, 140, 260]);
    } catch {
      // Safe no-op
    }
  }
}

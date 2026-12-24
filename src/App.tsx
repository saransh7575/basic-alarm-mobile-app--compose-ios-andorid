import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { AlertCircle, Moon, Plus, Smartphone } from 'lucide-react';
import {
  Alarm,
  AppPreferences,
  FadeInSeconds,
  PlatformHealth,
  RingingState,
  SnoozedAlarm,
  SnoozeDuration,
  TimePeriod,
  ToneId,
} from './types/alarm';
import {
  formatCountdown,
  formatCurrentDate,
  formatTime12,
  formatTimeWithPeriod,
  fromDateTo12Hour,
  generateId,
  getNextScheduledAlarm,
  getTriggerKey,
  pad2,
  sortAlarmsChronologically,
  to24Hour,
} from './utils/time';
import {
  loadAlarms,
  loadPreferences,
  loadSnoozes,
  saveAlarms,
  savePreferences,
  saveSnoozes,
} from './services/storage';
import { audioEngine } from './services/audioEngine';
import {
  checkPlatformHealth,
  initializeNativeShell,
  isNativeApp,
  openExactAlarmSettings,
  requestAlarmPermissions,
  subscribeToNotificationEvents,
  syncNativeAlarms,
  triggerAlarmVibration,
  triggerLightHaptic,
} from './services/nativeBridge';
import { AlarmRow } from './components/AlarmRow';
import { AlarmEditorModal } from './components/AlarmEditorModal';
import { RingingOverlay } from './components/RingingOverlay';
import { BedsideMode } from './components/BedsideMode';
import { StoreSetupModal } from './components/StoreSetupModal';

export default function App() {
  const [alarms, setAlarms] = useState<Alarm[]>(() => loadAlarms());
  const [snoozes, setSnoozes] = useState<SnoozedAlarm[]>(() => loadSnoozes());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [now, setNow] = useState<Date>(() => new Date());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<Alarm | null>(null);
  const [bedsideOpen, setBedsideOpen] = useState(false);
  const [storeGuideOpen, setStoreGuideOpen] = useState(false);
  const [ringing, setRinging] = useState<RingingState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [health, setHealth] = useState<PlatformHealth>({
    isNative: false,
    platform: 'web',
    notifications: 'web',
    exactAlarm: 'not-applicable',
  });

  const toastTimerRef = useRef<number | null>(null);
  const vibrateTimerRef = useRef<number | null>(null);
  const alarmsRef = useRef(alarms);
  const snoozesRef = useRef(snoozes);
  const ringingRef = useRef(ringing);

  alarmsRef.current = alarms;
  snoozesRef.current = snoozes;
  ringingRef.current = ringing;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Persist local state
  useEffect(() => {
    saveAlarms(alarms);
  }, [alarms]);

  useEffect(() => {
    saveSnoozes(snoozes);
  }, [snoozes]);

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  // Synchronize native iOS / Android LocalNotifications whenever alarms or snoozes change
  useEffect(() => {
    syncNativeAlarms(alarms, snoozes);
  }, [alarms, snoozes]);

  const startRinging = useCallback((state: RingingState) => {
    setRinging(state);
    audioEngine.start(state.toneId, state.fadeInSeconds, false);
    triggerAlarmVibration();

    if (vibrateTimerRef.current !== null) {
      window.clearInterval(vibrateTimerRef.current);
    }
    vibrateTimerRef.current = window.setInterval(() => {
      triggerAlarmVibration();
    }, 2400);
  }, []);

  const stopRingingSignals = useCallback(() => {
    audioEngine.stop();
    if (vibrateTimerRef.current !== null) {
      window.clearInterval(vibrateTimerRef.current);
      vibrateTimerRef.current = null;
    }
  }, []);

  // Initialize Capacitor native shell & listeners
  useEffect(() => {
    let cleanupNotifications: (() => void) | undefined;
    let cleanupAppState: (() => void) | undefined;

    (async () => {
      await initializeNativeShell();
      const currentHealth = await checkPlatformHealth();
      setHealth(currentHealth);

      cleanupNotifications = await subscribeToNotificationEvents((extra) => {
        if (ringingRef.current) return;
        const alarmId = typeof extra.alarmId === 'string' ? extra.alarmId : '';
        const matched = alarmsRef.current.find((a) => a.id === alarmId);
        const nowDate = fromDateTo12Hour(new Date());

        startRinging({
          alarmId: alarmId || generateId(),
          snoozeId: typeof extra.snoozeId === 'string' ? extra.snoozeId : undefined,
          hour: typeof extra.hour === 'number' ? extra.hour : matched?.hour ?? nowDate.hour,
          minute: typeof extra.minute === 'number' ? extra.minute : matched?.minute ?? nowDate.minute,
          period: (extra.period === 'AM' || extra.period === 'PM'
            ? extra.period
            : matched?.period ?? nowDate.period) as TimePeriod,
          label: typeof extra.label === 'string' ? extra.label : matched?.label ?? 'Alarm',
          snoozeMinutes: (typeof extra.snoozeMinutes === 'number'
            ? extra.snoozeMinutes
            : matched?.snoozeMinutes ?? 10) as SnoozeDuration,
          toneId: (typeof extra.toneId === 'string'
            ? extra.toneId
            : matched?.toneId ?? 'dawn-chime') as ToneId,
          fadeInSeconds: (typeof extra.fadeInSeconds === 'number'
            ? extra.fadeInSeconds
            : matched?.fadeInSeconds ?? 15) as FadeInSeconds,
          isSnoozedRepeat: extra.type === 'snooze',
        });
      });

      if (isNativeApp()) {
        const listener = await CapacitorApp.addListener('appStateChange', async ({ isActive }) => {
          if (isActive) {
            const refreshed = await checkPlatformHealth();
            setHealth(refreshed);
            setNow(new Date());
          }
        });
        cleanupAppState = () => listener.remove();
      }
    })();

    return () => {
      cleanupNotifications?.();
      cleanupAppState?.();
      stopRingingSignals();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [startRinging, stopRingingSignals]);

  // Live 1-second clock & foreground alarm trigger scheduler
  useEffect(() => {
    const tick = () => {
      const current = new Date();
      setNow(current);

      if (ringingRef.current) return;

      // Check due snoozed alarms first
      const dueSnooze = snoozesRef.current.find((s) => s.targetTimestamp <= current.getTime());
      if (dueSnooze) {
        const targetClock = fromDateTo12Hour(new Date(dueSnooze.targetTimestamp));
        setSnoozes((prev) => prev.filter((s) => s.id !== dueSnooze.id));
        startRinging({
          alarmId: dueSnooze.alarmId,
          snoozeId: dueSnooze.id,
          hour: targetClock.hour,
          minute: targetClock.minute,
          period: targetClock.period,
          label: dueSnooze.label,
          snoozeMinutes: dueSnooze.snoozeMinutes,
          toneId: dueSnooze.toneId,
          fadeInSeconds: dueSnooze.fadeInSeconds,
          isSnoozedRepeat: true,
        });
        return;
      }

      // Check regular enabled alarms
      const triggerKey = getTriggerKey(current);
      const currentWeekday = current.getDay();
      const currentHour24 = current.getHours();
      const currentMinute = current.getMinutes();

      const dueAlarm = alarmsRef.current.find((alarm) => {
        if (!alarm.enabled) return false;
        if (alarm.lastTriggeredKey === triggerKey) return false;
        if (to24Hour(alarm.hour, alarm.period) !== currentHour24) return false;
        if (alarm.minute !== currentMinute) return false;
        if (alarm.repeatDays.length > 0 && !alarm.repeatDays.includes(currentWeekday)) {
          return false;
        }
        return true;
      });

      if (dueAlarm) {
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === dueAlarm.id ? { ...a, lastTriggeredKey: triggerKey } : a
          )
        );
        startRinging({
          alarmId: dueAlarm.id,
          hour: dueAlarm.hour,
          minute: dueAlarm.minute,
          period: dueAlarm.period,
          label: dueAlarm.label,
          snoozeMinutes: dueAlarm.snoozeMinutes,
          toneId: dueAlarm.toneId,
          fadeInSeconds: dueAlarm.fadeInSeconds,
          isSnoozedRepeat: false,
        });
      }
    };

    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [startRinging]);

  const sortedAlarms = useMemo(() => sortAlarmsChronologically(alarms), [alarms]);
  const nextAlarm = useMemo(
    () => getNextScheduledAlarm(alarms, snoozes, now),
    [alarms, snoozes, now]
  );

  const currentClock = fromDateTo12Hour(now);
  const nextClock = nextAlarm ? fromDateTo12Hour(nextAlarm.date) : null;

  const ensurePermissionsWhenArming = useCallback(async () => {
    if (!health.isNative) return;
    if (health.notifications === 'prompt') {
      const updated = await requestAlarmPermissions();
      setHealth(updated);
    }
  }, [health.isNative, health.notifications]);

  const handleOpenNew = () => {
    audioEngine.unlock();
    triggerLightHaptic();
    setEditingAlarm(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (alarm: Alarm) => {
    audioEngine.unlock();
    triggerLightHaptic();
    setEditingAlarm(alarm);
    setEditorOpen(true);
  };

  const handleSaveAlarm = async (saved: Alarm) => {
    setAlarms((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      if (exists) {
        return prev.map((a) => (a.id === saved.id ? saved : a));
      }
      return [...prev, saved];
    });
    // Clear any stale snooze tied to the edited alarm
    setSnoozes((prev) => prev.filter((s) => s.alarmId !== saved.id));
    setEditorOpen(false);
    setEditingAlarm(null);

    await ensurePermissionsWhenArming();
    showToast(`Alarm set for ${formatTimeWithPeriod(saved.hour, saved.minute, saved.period)}`);
  };

  const handleDeleteAlarm = (id: string) => {
    setAlarms((prev) => prev.filter((a) => a.id !== id));
    setSnoozes((prev) => prev.filter((s) => s.alarmId !== id));
    setEditorOpen(false);
    setEditingAlarm(null);
    showToast('Alarm deleted');
  };

  const handleToggleAlarm = async (id: string) => {
    audioEngine.unlock();
    triggerLightHaptic();

    let toggledOn = false;
    setAlarms((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        toggledOn = !a.enabled;
        return {
          ...a,
          enabled: toggledOn,
          lastTriggeredKey: toggledOn ? undefined : a.lastTriggeredKey,
        };
      })
    );

    if (!toggledOn) {
      setSnoozes((prev) => prev.filter((s) => s.alarmId !== id));
    } else {
      await ensurePermissionsWhenArming();
    }
  };

  const handleSnoozeRinging = () => {
    if (!ringing) return;
    stopRingingSignals();
    triggerLightHaptic();

    const targetTimestamp = Date.now() + ringing.snoozeMinutes * 60 * 1000;
    const snoozeItem: SnoozedAlarm = {
      id: generateId(),
      alarmId: ringing.alarmId,
      targetTimestamp,
      label: ringing.label,
      snoozeMinutes: ringing.snoozeMinutes,
      toneId: ringing.toneId,
      fadeInSeconds: ringing.fadeInSeconds,
    };

    setSnoozes((prev) => [...prev.filter((s) => s.alarmId !== ringing.alarmId), snoozeItem]);
    setRinging(null);
    showToast(`Snoozed for ${ringing.snoozeMinutes} min`);
  };

  const handleDismissRinging = () => {
    if (!ringing) return;
    stopRingingSignals();
    triggerLightHaptic();

    const matched = alarmsRef.current.find((a) => a.id === ringing.alarmId);
    if (matched && matched.repeatDays.length === 0) {
      // Automatically turn off one-time alarms after dismissal
      setAlarms((prev) =>
        prev.map((a) => (a.id === matched.id ? { ...a, enabled: false } : a))
      );
    }
    setSnoozes((prev) => prev.filter((s) => s.alarmId !== ringing.alarmId));
    setRinging(null);
  };

  const showPermissionBanner =
    health.isNative && (health.notifications === 'denied' || health.exactAlarm === 'denied');

  return (
    <div className="min-h-[100dvh] bg-black text-[#F4F3EE]">
      {/* Compact Top App Bar (single row, <= 56px) */}
      <header className="sticky top-0 z-30 border-b border-[#141418] bg-black/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <span className="font-display text-lg font-medium tracking-tight text-[#F4F3EE] whitespace-nowrap shrink-0">
            Nightbell
          </span>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                triggerLightHaptic();
                setBedsideOpen(true);
              }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-[#9A9891] whitespace-nowrap shrink-0 transition-colors hover:bg-[#141418] hover:text-[#F4F3EE]"
            >
              <Moon className="h-4 w-4" />
              <span>Bedside</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                setStoreGuideOpen(true);
              }}
              aria-label="App Store and Google Play build guide"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#73716A] transition-colors hover:bg-[#141418] hover:text-[#F4F3EE]"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Content: Mobile single column, Desktop 2-column bedside studio */}
      <main className="mx-auto max-w-5xl px-5 pb-28 pt-8 sm:px-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-16 lg:pb-16 lg:pt-14">
        {/* Left Column: Live 12-Hour Clock & Next Alarm Summary */}
        <section className="pb-8 lg:sticky lg:top-28 lg:pb-0">
          <div className="flex flex-col items-start">
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display tabular-nums text-[clamp(3.75rem,14vw,5.75rem)] leading-[0.95] font-extralight tracking-tight text-[#F4F3EE]">
                {formatTime12(currentClock.hour, currentClock.minute)}
              </h1>
              <div className="flex flex-col items-start justify-end pb-1">
                <span className="font-display text-lg font-medium tracking-wide text-[#F59E0B] sm:text-xl">
                  {currentClock.period}
                </span>
                <span className="font-display tabular-nums text-sm text-[#5A5954]">
                  {pad2(currentClock.second)}
                </span>
              </div>
            </div>

            <p className="mt-3 text-[15px] text-[#9A9891]">{formatCurrentDate(now)}</p>

            {/* Next scheduled alarm readout (clean unboxed text) */}
            <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
              {nextAlarm && nextClock ? (
                <>
                  <span className="text-[#F59E0B] font-medium">
                    {nextAlarm.isSnooze ? 'Snoozed' : 'Next alarm'} in {formatCountdown(nextAlarm.date, now)}
                  </span>
                  <span aria-hidden="true" className="text-[#4B4A45]">
                    ·
                  </span>
                  <span className="tabular-nums text-[#F4F3EE]">
                    {formatTimeWithPeriod(nextClock.hour, nextClock.minute, nextClock.period)}
                  </span>
                  {nextAlarm.label && (
                    <>
                      <span aria-hidden="true" className="text-[#4B4A45]">
                        ·
                      </span>
                      <span className="text-[#9A9891]">{nextAlarm.label}</span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-[#73716A]">No alarms armed</span>
              )}
            </div>

            {/* Desktop primary CTA */}
            <div className="mt-8 hidden lg:flex lg:items-center lg:gap-4">
              <button
                type="button"
                onClick={handleOpenNew}
                className="flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-7 text-[15px] font-semibold text-black whitespace-nowrap transition-transform hover:brightness-105 active:scale-[0.98]"
              >
                <Plus className="h-5 w-5 stroke-[2.25]" />
                Add Alarm
              </button>
            </div>
          </div>

          {/* Native Permission Notice (only shown if revoked on iOS/Android) */}
          {showPermissionBanner && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#3A280A] bg-[#161005] p-4 text-[13px] leading-relaxed text-[#E5C68C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <div className="flex-1 space-y-2">
                <p>
                  {health.notifications === 'denied'
                    ? 'Notifications are off. Enable them in device settings so alarms can ring when the app is closed.'
                    : 'Exact alarm scheduling is disabled in Android settings. Enable it for on-time wake-ups.'}
                </p>
                <button
                  type="button"
                  onClick={
                    health.notifications === 'denied'
                      ? async () => setHealth(await requestAlarmPermissions())
                      : openExactAlarmSettings
                  }
                  className="font-medium text-[#F59E0B] underline underline-offset-4"
                >
                  {health.notifications === 'denied' ? 'Request permission' : 'Open alarm settings'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Ultra-Minimal Alarm List */}
        <section aria-label="Alarms">
          <div className="mb-2 flex items-baseline justify-between border-b border-[#1F1F24] pb-3">
            <h2 className="text-[14px] font-medium tracking-[0.01em] text-[#9A9891]">Alarms</h2>
            <span className="tabular-nums text-[13px] text-[#5A5954]">
              {alarms.filter((a) => a.enabled).length} active
              {alarms.length > 0 ? ` · ${alarms.length} total` : ''}
            </span>
          </div>

          {sortedAlarms.length === 0 ? (
            <div className="flex flex-col items-start py-14">
              <p className="font-display text-2xl font-light text-[#F4F3EE]">No alarms yet</p>
              <p className="mt-2 max-w-xs text-[14px] leading-relaxed text-[#73716A]">
                Add a calm wake-up schedule with repeating days, custom snooze length, and gentle fade-in sound.
              </p>
              <button
                type="button"
                onClick={handleOpenNew}
                className="mt-6 flex min-h-[48px] items-center gap-2 rounded-full bg-[#F59E0B] px-6 text-sm font-semibold text-black transition-transform active:scale-[0.98] lg:hidden"
              >
                <Plus className="h-4 w-4 stroke-[2.25]" />
                Add your first alarm
              </button>
            </div>
          ) : (
            <div>
              {sortedAlarms.map((alarm) => (
                <AlarmRow
                  key={alarm.id}
                  alarm={alarm}
                  activeSnooze={snoozes.find((s) => s.alarmId === alarm.id)}
                  onToggle={handleToggleAlarm}
                  onEdit={handleOpenEdit}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Mobile Sticky Bottom Thumb-Zone CTA (compact single button, <15% viewport height with header) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/95 to-transparent px-5 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-6 lg:hidden">
        <button
          type="button"
          onClick={handleOpenNew}
          className="pointer-events-auto mx-auto flex min-h-[52px] w-full max-w-md items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-6 text-[15px] font-semibold text-black shadow-lg shadow-black/60 transition-transform active:scale-[0.98]"
        >
          <Plus className="h-5 w-5 stroke-[2.25]" />
          Add Alarm
        </button>
      </div>

      {/* Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-16 z-[60] -translate-x-1/2 rounded-full border border-[#242429] bg-[#141417]/95 px-5 py-2.5 text-[13px] font-medium text-[#F4F3EE] shadow-xl backdrop-blur-md animate-toast-in whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Alarm Editor Bottom Sheet / Dialog */}
      {editorOpen && (
        <AlarmEditorModal
          alarm={editingAlarm}
          onSave={handleSaveAlarm}
          onDelete={handleDeleteAlarm}
          onClose={() => {
            setEditorOpen(false);
            setEditingAlarm(null);
          }}
        />
      )}

      {/* Full-Screen Bedside Nightstand Mode */}
      {bedsideOpen && (
        <BedsideMode
          now={now}
          nextAlarm={nextAlarm}
          keepScreenAwake={prefs.keepScreenAwake}
          onToggleKeepAwake={() =>
            setPrefs((prev) => ({ ...prev, keepScreenAwake: !prev.keepScreenAwake }))
          }
          onExit={() => setBedsideOpen(false)}
        />
      )}

      {/* Full-Screen Alarm Ringing Overlay */}
      {ringing && (
        <RingingOverlay
          ringing={ringing}
          onSnooze={handleSnoozeRinging}
          onDismiss={handleDismissRinging}
        />
      )}

      {/* App Store & Google Play Build Checklist Modal */}
      {storeGuideOpen && <StoreSetupModal onClose={() => setStoreGuideOpen(false)} />}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Bell, Sun, SunDim } from 'lucide-react';
import { formatCurrentDate, formatTime12, formatTimeWithPeriod, fromDateTo12Hour, NextAlarmSummary } from '../utils/time';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface BedsideModeProps {
  now: Date;
  nextAlarm: NextAlarmSummary | null;
  keepScreenAwake: boolean;
  onToggleKeepAwake: () => void;
  onExit: () => void;
}

export const BedsideMode: React.FC<BedsideModeProps> = ({
  now,
  nextAlarm,
  keepScreenAwake,
  onToggleKeepAwake,
  onExit,
}) => {
  const [dimmed, setDimmed] = useState(false);
  const [wakeSupported, setWakeSupported] = useState(false);

  const current = fromDateTo12Hour(now);
  const nextClock = nextAlarm ? fromDateTo12Hour(nextAlarm.date) : null;

  useEffect(() => {
    const supported =
      typeof navigator !== 'undefined' &&
      'wakeLock' in navigator &&
      typeof (navigator as unknown as { wakeLock?: { request: (type: string) => Promise<WakeLockSentinelLike> } }).wakeLock?.request === 'function';
    setWakeSupported(supported);

    if (!supported || !keepScreenAwake) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock: { request: (type: string) => Promise<WakeLockSentinelLike> };
        };
        const lock = await nav.wakeLock.request('screen');
        if (cancelled) {
          await lock.release();
        } else {
          sentinel = lock;
        }
      } catch {
        // Wake lock can fail if battery saver is active or tab is hidden
      }
    };

    acquire();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
    };
  }, [keepScreenAwake]);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-between bg-black px-6 py-10 pt-safe pb-safe animate-fade-in select-none"
      onClick={onExit}
      role="button"
      tabIndex={0}
      aria-label="Exit bedside mode"
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
          onExit();
        }
      }}
    >
      <div className="flex w-full max-w-md items-center justify-between">
        <p className="text-[13px] text-[#5A5954]">Tap anywhere to exit</p>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDimmed((d) => !d)}
            aria-label={dimmed ? 'Brighten clock' : 'Dim clock further'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#1A1A1E] bg-[#0B0B0D] text-[#9A9891] transition-colors hover:text-[#F4F3EE]"
          >
            {dimmed ? <Sun className="h-4 w-4" /> : <SunDim className="h-4 w-4" />}
          </button>

          {wakeSupported && (
            <button
              type="button"
              onClick={onToggleKeepAwake}
              aria-pressed={keepScreenAwake}
              className={`min-h-[44px] whitespace-nowrap rounded-full border px-3.5 text-[12px] font-medium transition-colors ${
                keepScreenAwake
                  ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
                  : 'border-[#1F1F24] bg-[#0B0B0D] text-[#9A9891]'
              }`}
            >
              {keepScreenAwake ? 'Awake On' : 'Awake Off'}
            </button>
          )}
        </div>
      </div>

      <div
        className={`flex flex-col items-center text-center transition-opacity duration-300 ${
          dimmed ? 'opacity-40' : 'opacity-90'
        }`}
      >
        <div className="flex items-baseline justify-center gap-3">
          <span className="font-display tabular-nums text-[clamp(5.2rem,24vw,11rem)] leading-none font-extralight tracking-tight text-[#F59E0B]">
            {formatTime12(current.hour, current.minute)}
          </span>
          <span className="font-display text-2xl font-normal tracking-wide text-[#B87708] sm:text-4xl">
            {current.period}
          </span>
        </div>

        <p className="mt-4 text-base text-[#73716A] sm:text-lg">{formatCurrentDate(now)}</p>

        {nextClock ? (
          <div className="mt-8 flex items-center gap-2 text-sm text-[#9A9891]">
            <Bell className="h-4 w-4 text-[#B87708]" />
            <span>
              {formatTimeWithPeriod(nextClock.hour, nextClock.minute, nextClock.period)}
            </span>
            {nextAlarm?.label && (
              <>
                <span aria-hidden="true" className="text-[#4B4A45]">
                  ·
                </span>
                <span>{nextAlarm.label}</span>
              </>
            )}
          </div>
        ) : (
          <p className="mt-8 text-sm text-[#4B4A45]">No alarms armed</p>
        )}
      </div>

      <div className="h-10" aria-hidden="true" />
    </div>
  );
};

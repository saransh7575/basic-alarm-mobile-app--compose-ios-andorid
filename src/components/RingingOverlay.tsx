import React from 'react';
import { BellOff, AlarmClock } from 'lucide-react';
import { RingingState } from '../types/alarm';
import { formatTime12, getToneName } from '../utils/time';

interface RingingOverlayProps {
  ringing: RingingState;
  onSnooze: () => void;
  onDismiss: () => void;
}

export const RingingOverlay: React.FC<RingingOverlayProps> = ({
  ringing,
  onSnooze,
  onDismiss,
}) => {
  const toneName = getToneName(ringing.toneId);

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between bg-black px-6 py-12 pt-safe pb-safe animate-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-label="Alarm ringing"
    >
      <div className="flex flex-col items-center pt-6 text-center">
        <p className="text-sm font-medium tracking-[0.02em] text-[#F59E0B]">
          {ringing.isSnoozedRepeat ? 'Snoozed alarm' : 'Alarm'}
        </p>
        <h2 className="mt-2 max-w-sm text-balance text-2xl font-medium text-[#F4F3EE]">
          {ringing.label || 'Time to wake up'}
        </h2>
      </div>

      <div className="flex flex-col items-center justify-center text-center">
        <div className="flex items-baseline justify-center gap-3 animate-breathe">
          <span className="font-display tabular-nums text-[clamp(4.75rem,22vw,8rem)] leading-none font-extralight tracking-tight text-[#F4F3EE]">
            {formatTime12(ringing.hour, ringing.minute)}
          </span>
          <span className="font-display text-2xl font-medium tracking-wide text-[#F59E0B] sm:text-3xl">
            {ringing.period}
          </span>
        </div>

        <p className="mt-5 text-sm text-[#9A9891]">
          {toneName}
          {ringing.fadeInSeconds > 0 ? ` · ${ringing.fadeInSeconds}s gentle fade-in` : ''}
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-sm flex-col gap-3 pb-4">
        <button
          type="button"
          onClick={onSnooze}
          className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#F59E0B] px-6 text-base font-semibold text-black transition-transform active:scale-[0.98]"
        >
          <AlarmClock className="h-5 w-5" />
          Snooze {ringing.snoozeMinutes} min
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#242429] bg-[#121215] px-6 text-base font-medium text-[#F4F3EE] transition-colors hover:bg-[#19191D] active:scale-[0.98]"
        >
          <BellOff className="h-5 w-5 text-[#9A9891]" />
          Dismiss
        </button>
      </div>
    </div>
  );
};

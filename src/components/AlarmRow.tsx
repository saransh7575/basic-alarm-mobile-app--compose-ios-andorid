import React from 'react';
import { Alarm, SnoozedAlarm } from '../types/alarm';
import { formatRepeatDays, formatTime12, formatTimeWithPeriod, fromDateTo12Hour } from '../utils/time';

interface AlarmRowProps {
  alarm: Alarm;
  activeSnooze?: SnoozedAlarm;
  onToggle: (id: string) => void;
  onEdit: (alarm: Alarm) => void;
}

export const AlarmRow: React.FC<AlarmRowProps> = ({
  alarm,
  activeSnooze,
  onToggle,
  onEdit,
}) => {
  const repeatSummary = formatRepeatDays(alarm.repeatDays);
  const metaParts: string[] = [repeatSummary];
  if (alarm.label.trim()) {
    metaParts.push(alarm.label.trim());
  }
  metaParts.push(`${alarm.snoozeMinutes}m snooze`);

  const snoozeClock = activeSnooze ? fromDateTo12Hour(new Date(activeSnooze.targetTimestamp)) : null;

  return (
    <div
      className="group flex items-center justify-between gap-4 border-b border-[#1F1F24] py-5 transition-colors last:border-b-0"
    >
      <button
        type="button"
        onClick={() => onEdit(alarm)}
        aria-label={`Edit alarm for ${formatTimeWithPeriod(alarm.hour, alarm.minute, alarm.period)}${alarm.label ? `, ${alarm.label}` : ''}`}
        className="flex min-h-[56px] min-w-0 flex-1 flex-col items-start justify-center rounded-xl py-1 text-left transition-opacity active:opacity-75"
      >
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-display tabular-nums text-[2.5rem] leading-none font-light tracking-tight transition-colors sm:text-[2.75rem] ${
              alarm.enabled ? 'text-[#F4F3EE]' : 'text-[#5A5954]'
            }`}
          >
            {formatTime12(alarm.hour, alarm.minute)}
          </span>
          <span
            className={`font-display text-base font-medium tracking-wide transition-colors ${
              alarm.enabled ? 'text-[#F59E0B]' : 'text-[#5A5954]'
            }`}
          >
            {alarm.period}
          </span>
        </div>

        <div
          className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug tracking-[0.01em] transition-colors ${
            alarm.enabled ? 'text-[#9A9891]' : 'text-[#5A5954]'
          }`}
        >
          {metaParts.map((part, idx) => (
            <React.Fragment key={`${alarm.id}-meta-${idx}`}>
              {idx > 0 && (
                <span aria-hidden="true" className="text-[#4B4A45]">
                  ·
                </span>
              )}
              <span className={idx === 1 && alarm.label.trim() ? 'truncate max-w-[200px]' : ''}>
                {part}
              </span>
            </React.Fragment>
          ))}
          {snoozeClock && (
            <>
              <span aria-hidden="true" className="text-[#4B4A45]">
                ·
              </span>
              <span className="font-medium text-[#F59E0B]">
                Snoozed until {formatTimeWithPeriod(snoozeClock.hour, snoozeClock.minute, snoozeClock.period)}
              </span>
            </>
          )}
        </div>
      </button>

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          role="switch"
          aria-checked={alarm.enabled}
          aria-label={`Toggle ${formatTimeWithPeriod(alarm.hour, alarm.minute, alarm.period)} alarm`}
          onClick={() => onToggle(alarm.id)}
          className="relative flex min-h-[48px] min-w-[60px] items-center justify-end rounded-full active:scale-[0.97] transition-transform"
        >
          <span
            className={`relative block h-8 w-[54px] rounded-full transition-colors duration-200 ${
              alarm.enabled ? 'bg-[#F59E0B]' : 'bg-[#1D1D22]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 block h-6 w-6 rounded-full shadow-sm transition-transform duration-200 ease-out ${
                alarm.enabled
                  ? 'translate-x-[22px] bg-black'
                  : 'translate-x-0 bg-[#9A9891]'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
};

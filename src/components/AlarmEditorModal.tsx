import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Play, Square, Trash2, X } from 'lucide-react';
import {
  Alarm,
  DAY_LABELS,
  FADE_IN_OPTIONS,
  FadeInSeconds,
  SNOOZE_OPTIONS,
  SnoozeDuration,
  TONE_CATALOG,
  TimePeriod,
  ToneId,
} from '../types/alarm';
import { audioEngine } from '../services/audioEngine';
import { triggerLightHaptic } from '../services/nativeBridge';
import { generateId, pad2 } from '../utils/time';

interface AlarmEditorModalProps {
  alarm: Alarm | null; // null = create new
  onSave: (alarm: Alarm) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const AlarmEditorModal: React.FC<AlarmEditorModalProps> = ({
  alarm,
  onSave,
  onDelete,
  onClose,
}) => {
  const isEditing = alarm !== null;

  const [hour, setHour] = useState<number>(() => alarm?.hour ?? 7);
  const [minute, setMinute] = useState<number>(() => alarm?.minute ?? 0);
  const [period, setPeriod] = useState<TimePeriod>(() => alarm?.period ?? 'AM');
  const [label, setLabel] = useState<string>(() => alarm?.label ?? '');
  const [repeatDays, setRepeatDays] = useState<number[]>(() => alarm?.repeatDays ?? []);
  const [snoozeMinutes, setSnoozeMinutes] = useState<SnoozeDuration>(
    () => alarm?.snoozeMinutes ?? 10
  );
  const [toneId, setToneId] = useState<ToneId>(() => alarm?.toneId ?? 'dawn-chime');
  const [fadeInSeconds, setFadeInSeconds] = useState<FadeInSeconds>(
    () => alarm?.fadeInSeconds ?? 15
  );
  const [previewingTone, setPreviewingTone] = useState<ToneId | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audioEngine.stop();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      audioEngine.stop();
    };
  }, [onClose]);

  const stepHour = (delta: number) => {
    triggerLightHaptic();
    setHour((prev) => {
      let next = prev + delta;
      if (next > 12) next = 1;
      if (next < 1) next = 12;
      return next;
    });
  };

  const stepMinute = (delta: number) => {
    triggerLightHaptic();
    setMinute((prev) => {
      let next = (prev + delta) % 60;
      if (next < 0) next += 60;
      return next;
    });
  };

  const toggleDay = (dayIndex: number) => {
    triggerLightHaptic();
    setRepeatDays((prev) =>
      prev.includes(dayIndex)
        ? prev.filter((d) => d !== dayIndex)
        : [...prev, dayIndex].sort((a, b) => a - b)
    );
  };

  const applyRepeatPreset = (days: number[]) => {
    triggerLightHaptic();
    setRepeatDays(days);
  };

  const handlePreviewToggle = (targetTone: ToneId) => {
    triggerLightHaptic();
    if (previewingTone === targetTone) {
      audioEngine.stop();
      setPreviewingTone(null);
      return;
    }
    audioEngine.unlock();
    setToneId(targetTone);
    audioEngine.start(targetTone, fadeInSeconds, true);
    setPreviewingTone(targetTone);
  };

  const handleSelectTone = (targetTone: ToneId) => {
    triggerLightHaptic();
    setToneId(targetTone);
    if (previewingTone && previewingTone !== targetTone) {
      audioEngine.start(targetTone, fadeInSeconds, true);
      setPreviewingTone(targetTone);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    audioEngine.stop();
    audioEngine.unlock();
    triggerLightHaptic();

    const safeHour = Math.min(12, Math.max(1, Math.round(hour)));
    const safeMinute = Math.min(59, Math.max(0, Math.round(minute)));

    const saved: Alarm = {
      id: alarm?.id ?? generateId(),
      hour: safeHour,
      minute: safeMinute,
      period,
      enabled: true,
      label: label.trim(),
      repeatDays,
      snoozeMinutes,
      toneId,
      fadeInSeconds,
      createdAt: alarm?.createdAt ?? Date.now(),
    };
    onSave(saved);
  };

  const handleDelete = () => {
    if (!alarm) return;
    if (!confirmingDelete) {
      triggerLightHaptic();
      setConfirmingDelete(true);
      return;
    }
    audioEngine.stop();
    triggerLightHaptic();
    onDelete(alarm.id);
  };

  const gentleTones = TONE_CATALOG.filter((t) => t.category === 'gentle');
  const classicTones = TONE_CATALOG.filter((t) => t.category === 'classic');

  const isWeekdays =
    repeatDays.length === 5 && [1, 2, 3, 4, 5].every((d) => repeatDays.includes(d));
  const isWeekends = repeatDays.length === 2 && [0, 6].every((d) => repeatDays.includes(d));
  const isEveryDay = repeatDays.length === 7;
  const isOnce = repeatDays.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm animate-fade-in sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alarm-editor-title"
      onClick={() => {
        audioEngine.stop();
        onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#1F1F24] bg-[#0D0D0F] text-[#F4F3EE] animate-sheet-up sm:max-w-lg sm:rounded-3xl"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-3 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[#2E2E35]" aria-hidden="true" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between border-b border-[#1F1F24] px-6 py-4">
          <button
            type="button"
            onClick={() => {
              audioEngine.stop();
              onClose();
            }}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE]"
            aria-label="Cancel"
          >
            <X className="h-5 w-5" />
          </button>

          <h2 id="alarm-editor-title" className="text-base font-medium tracking-[0.01em]">
            {isEditing ? 'Edit Alarm' : 'New Alarm'}
          </h2>

          <button
            type="submit"
            className="min-h-[44px] whitespace-nowrap rounded-full bg-[#F59E0B] px-5 text-sm font-semibold text-black transition-transform active:scale-[0.97]"
          >
            Save
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="no-scrollbar flex-1 space-y-7 overflow-y-auto px-6 py-6 pb-8">
          {/* 12-Hour AM/PM Time Picker */}
          <section aria-label="Alarm time">
            <div className="flex items-center justify-center gap-3 rounded-2xl bg-[#050506] px-4 py-5 border border-[#1F1F24]">
              {/* Hour stepper */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => stepHour(1)}
                  aria-label="Increase hour"
                  className="flex h-11 w-16 items-center justify-center rounded-xl text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE] active:scale-95"
                >
                  <ChevronUp className="h-6 w-6" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={12}
                  value={hour}
                  aria-label="Hour"
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      setHour(Math.min(12, Math.max(1, parsed)));
                    }
                  }}
                  className="w-20 bg-transparent text-center font-display tabular-nums text-[3.5rem] leading-none font-light text-[#F4F3EE] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => stepHour(-1)}
                  aria-label="Decrease hour"
                  className="flex h-11 w-16 items-center justify-center rounded-xl text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE] active:scale-95"
                >
                  <ChevronDown className="h-6 w-6" />
                </button>
              </div>

              <span className="font-display pb-1 text-[3rem] font-extralight text-[#5A5954]">:</span>

              {/* Minute stepper */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => stepMinute(1)}
                  aria-label="Increase minute"
                  className="flex h-11 w-16 items-center justify-center rounded-xl text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE] active:scale-95"
                >
                  <ChevronUp className="h-6 w-6" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={pad2(minute)}
                  aria-label="Minute"
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(-2);
                    const parsed = parseInt(digits || '0', 10);
                    setMinute(Math.min(59, Math.max(0, parsed)));
                  }}
                  className="w-20 bg-transparent text-center font-display tabular-nums text-[3.5rem] leading-none font-light text-[#F4F3EE] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepMinute(-1)}
                  aria-label="Decrease minute"
                  className="flex h-11 w-16 items-center justify-center rounded-xl text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE] active:scale-95"
                >
                  <ChevronDown className="h-6 w-6" />
                </button>
              </div>

              {/* AM / PM toggle */}
              <div className="ml-2 flex flex-col gap-2">
                {(['AM', 'PM'] as TimePeriod[]).map((p) => {
                  const active = period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        triggerLightHaptic();
                        setPeriod(p);
                      }}
                      className={`flex min-h-[48px] min-w-[60px] items-center justify-center rounded-xl font-display text-base font-medium tracking-wide transition-colors ${
                        active
                          ? 'bg-[#F59E0B] text-black'
                          : 'bg-[#17171A] text-[#9A9891] hover:text-[#F4F3EE]'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Label */}
          <section className="space-y-2.5">
            <label
              htmlFor="alarm-label-input"
              className="block text-[13px] font-medium text-[#9A9891]"
            >
              Label
            </label>
            <input
              id="alarm-label-input"
              type="text"
              maxLength={40}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Morning alarm"
              className="min-h-[48px] w-full rounded-xl border border-[#1F1F24] bg-[#17171A] px-4 text-[15px] text-[#F4F3EE] placeholder:text-[#5A5954] transition-colors focus:border-[#F59E0B]"
            />
          </section>

          {/* Repeat days */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#9A9891]">Repeat</span>
              <div className="flex items-center gap-3 text-[13px]">
                <button
                  type="button"
                  onClick={() => applyRepeatPreset([])}
                  className={`transition-colors ${
                    isOnce ? 'font-medium text-[#F59E0B]' : 'text-[#73716A] hover:text-[#F4F3EE]'
                  }`}
                >
                  Once
                </button>
                <button
                  type="button"
                  onClick={() => applyRepeatPreset([1, 2, 3, 4, 5])}
                  className={`transition-colors ${
                    isWeekdays ? 'font-medium text-[#F59E0B]' : 'text-[#73716A] hover:text-[#F4F3EE]'
                  }`}
                >
                  Weekdays
                </button>
                <button
                  type="button"
                  onClick={() => applyRepeatPreset([0, 6])}
                  className={`transition-colors ${
                    isWeekends ? 'font-medium text-[#F59E0B]' : 'text-[#73716A] hover:text-[#F4F3EE]'
                  }`}
                >
                  Weekends
                </button>
                <button
                  type="button"
                  onClick={() => applyRepeatPreset([0, 1, 2, 3, 4, 5, 6])}
                  className={`transition-colors ${
                    isEveryDay ? 'font-medium text-[#F59E0B]' : 'text-[#73716A] hover:text-[#F4F3EE]'
                  }`}
                >
                  Daily
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {DAY_LABELS.map((day) => {
                const selected = repeatDays.includes(day.index);
                return (
                  <button
                    key={day.index}
                    type="button"
                    aria-pressed={selected}
                    aria-label={day.name}
                    onClick={() => toggleDay(day.index)}
                    className={`flex min-h-[46px] items-center justify-center rounded-xl text-sm font-medium transition-colors active:scale-95 ${
                      selected
                        ? 'bg-[#F59E0B] text-black'
                        : 'bg-[#17171A] text-[#9A9891] hover:text-[#F4F3EE]'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Snooze Duration */}
          <section className="space-y-3">
            <span className="block text-[13px] font-medium text-[#9A9891]">Snooze duration</span>
            <div className="grid grid-cols-5 gap-1.5 rounded-xl bg-[#17171A] p-1">
              {SNOOZE_OPTIONS.map((minutes) => {
                const active = snoozeMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      setSnoozeMinutes(minutes);
                    }}
                    className={`min-h-[44px] rounded-lg text-[13px] font-medium tabular-nums whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#F59E0B] text-black'
                        : 'text-[#9A9891] hover:text-[#F4F3EE]'
                    }`}
                  >
                    {minutes}m
                  </button>
                );
              })}
            </div>
          </section>

          {/* Gentle Fade-In */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-[#9A9891]">Gentle fade-in</span>
              <span className="text-[12px] text-[#73716A]">Gradually raises volume</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#17171A] p-1">
              {FADE_IN_OPTIONS.map((opt) => {
                const active = fadeInSeconds === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      setFadeInSeconds(opt.value);
                    }}
                    className={`min-h-[44px] rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#F59E0B] text-black'
                        : 'text-[#9A9891] hover:text-[#F4F3EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Sound Selection */}
          <section className="space-y-4">
            <span className="block text-[13px] font-medium text-[#9A9891]">Sound</span>

            {[
              { title: 'Gentle', tones: gentleTones },
              { title: 'Classic', tones: classicTones },
            ].map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="text-[12px] font-medium text-[#73716A]">{group.title}</p>
                <div className="divide-y divide-[#1F1F24] rounded-2xl border border-[#1F1F24] bg-[#09090B]">
                  {group.tones.map((tone) => {
                    const selected = toneId === tone.id;
                    const playing = previewingTone === tone.id;
                    return (
                      <div
                        key={tone.id}
                        className="flex items-center justify-between gap-3 px-4 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectTone(tone.id)}
                          className="flex min-h-[52px] flex-1 flex-col items-start justify-center text-left"
                        >
                          <span
                            className={`text-[15px] font-medium transition-colors ${
                              selected ? 'text-[#F59E0B]' : 'text-[#F4F3EE]'
                            }`}
                          >
                            {tone.name}
                          </span>
                          <span className="text-[12px] text-[#73716A]">{tone.description}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePreviewToggle(tone.id)}
                          aria-label={playing ? `Stop ${tone.name}` : `Preview ${tone.name}`}
                          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors ${
                            playing
                              ? 'bg-[#F59E0B] text-black'
                              : 'bg-[#17171A] text-[#9A9891] hover:text-[#F4F3EE]'
                          }`}
                        >
                          {playing ? (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-4 w-4 fill-current pl-0.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>

          {/* Delete action (only when editing) */}
          {isEditing && (
            <div className="pt-2">
              <button
                type="button"
                onClick={handleDelete}
                className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors ${
                  confirmingDelete
                    ? 'border-[#EF4444] bg-[#EF4444] text-white'
                    : 'border-[#2A1718] bg-[#160B0C] text-[#EF4444] hover:border-[#EF4444]/60'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                {confirmingDelete ? 'Tap again to delete alarm' : 'Delete Alarm'}
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};

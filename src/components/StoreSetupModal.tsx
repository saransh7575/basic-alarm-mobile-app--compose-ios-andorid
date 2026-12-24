import React, { useState } from 'react';
import { Check, Copy, Smartphone, X } from 'lucide-react';

interface StoreSetupModalProps {
  onClose: () => void;
}

const SETUP_COMMANDS = `npm run build
npx cap add ios
npx cap add android
npx cap sync`;

export const StoreSetupModal: React.FC<StoreSetupModalProps> = ({ onClose }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SETUP_COMMANDS);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Safe fallback
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm animate-fade-in sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-guide-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#1F1F24] bg-[#0D0D0F] text-[#F4F3EE] animate-sheet-up sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[#1F1F24] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-[#F59E0B]" />
            <h2 id="store-guide-title" className="text-base font-medium">
              App Store & Google Play Build
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#9A9891] transition-colors hover:bg-[#17171A] hover:text-[#F4F3EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-6 py-6 text-sm leading-relaxed text-[#9A9891]">
          <p>
            Nightbell is pre-configured with <span className="text-[#F4F3EE]">Capacitor</span>{' '}
            (<span className="font-mono text-[13px] text-[#F4F3EE]">com.nightbell.alarm</span>) so
            you can export this project, generate native iOS and Android projects, and submit to
            both stores.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#F4F3EE]">1. Generate native apps</span>
              <button
                type="button"
                onClick={handleCopy}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#F59E0B] transition-colors hover:bg-[#17171A]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#1F1F24] bg-black px-4 py-3 font-mono text-[13px] leading-6 text-[#F4F3EE]">
              {SETUP_COMMANDS}
            </pre>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-medium text-[#F4F3EE]">2. Google Play (Android)</p>
            <p>
              Open with <span className="font-mono text-[13px] text-[#F4F3EE]">npx cap open android</span>.
              Add <span className="font-mono text-[12px] text-[#F4F3EE]">SCHEDULE_EXACT_ALARM</span>{' '}
              and <span className="font-mono text-[12px] text-[#F4F3EE]">USE_EXACT_ALARM</span> to
              the manifest, add your alarm sound file to{' '}
              <span className="font-mono text-[12px] text-[#F4F3EE]">res/raw/dawn_chime.wav</span>,
              and declare Alarm Clock usage in the Play Console.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-medium text-[#F4F3EE]">3. Apple App Store (iOS)</p>
            <p>
              Open with <span className="font-mono text-[13px] text-[#F4F3EE]">npx cap open ios</span>{' '}
              in Xcode on macOS. Add <span className="font-mono text-[12px] text-[#F4F3EE]">dawn_chime.caf</span>{' '}
              to the app bundle, configure your signing team, and upload an archive to App Store
              Connect. Pending alerts are automatically capped under Apple’s 64-notification limit.
            </p>
          </div>

          <p className="border-t border-[#1F1F24] pt-4 text-xs text-[#73716A]">
            Full checklist saved in <span className="font-mono text-[#9A9891]">STORE_RELEASE.md</span>.
          </p>
        </div>
      </div>
    </div>
  );
};

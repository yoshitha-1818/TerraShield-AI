import React, { useRef } from 'react';
import { cn } from '../../lib/utils';

export interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
  length?: number;
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
  describedBy,
  length = 6,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(idx, length - 1));
    const el = inputRefs.current[clamped];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const commitDigits = (nextDigits: string[]) => {
    onChange(nextDigits.join('').slice(0, length));
  };

  const applyPastedText = (startIdx: number, rawText: string) => {
    const clean = rawText.replace(/\D/g, '');
    if (!clean) return;

    const next = [...digits];
    if (clean.length >= length) {
      for (let i = 0; i < length; i += 1) {
        next[i] = clean[i] ?? '';
      }
      commitDigits(next);
      focusIndex(length - 1);
      return;
    }

    let cursor = startIdx;
    for (const ch of clean) {
      if (cursor >= length) break;
      next[cursor] = ch;
      cursor += 1;
    }
    commitDigits(next);
    focusIndex(Math.min(cursor, length - 1));
  };

  const handleChange = (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const onlyDigits = raw.replace(/\D/g, '');

    if (!onlyDigits) {
      const next = [...digits];
      next[idx] = '';
      commitDigits(next);
      return;
    }

    if (onlyDigits.length > 1) {
      applyPastedText(idx, onlyDigits);
      return;
    }

    const next = [...digits];
    next[idx] = onlyDigits;
    commitDigits(next);
    if (idx < length - 1) {
      focusIndex(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = '';
        commitDigits(next);
      } else if (idx > 0) {
        e.preventDefault();
        const next = [...digits];
        next[idx - 1] = '';
        commitDigits(next);
        focusIndex(idx - 1);
      }
    } else if (e.key === 'Delete') {
      const next = [...digits];
      next[idx] = '';
      commitDigits(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusIndex(idx - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusIndex(idx + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusIndex(length - 1);
    }
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    e.preventDefault();
    applyPastedText(idx, pasted);
  };

  return (
    <fieldset className="border-0 p-0 m-0">
      <legend className="sr-only">Six-digit email verification code</legend>
      <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            name={`otp_digit_${idx + 1}`}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={length}
            value={digit}
            disabled={disabled}
            autoFocus={idx === 0}
            aria-label={`Verification code digit ${idx + 1} of ${length}`}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => handleChange(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={(e) => handlePaste(idx, e)}
            className={cn(
              'h-12 w-full rounded-xl border bg-[#FFFFFF] text-center font-mono text-xl font-extrabold text-[#174A73] shadow-2xs transition-all focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-[#F6F8F7] disabled:opacity-60 sm:h-14 sm:text-2xl',
              hasError
                ? 'border-[#D9534F] text-[#9E2A27] focus:border-[#D9534F] focus:ring-[#FCECEC]'
                : digit
                  ? 'border-[#35A879] bg-[#F2F8F3]/60 text-[#174A73] focus:border-[#2563A6] focus:ring-[#EAF4FC]'
                  : 'border-[#DFE7E3] focus:border-[#2563A6] focus:ring-[#EAF4FC]'
            )}
          />
        ))}
      </div>
    </fieldset>
  );
}

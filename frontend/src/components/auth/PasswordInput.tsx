import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
}

export function PasswordInput({
  className,
  hasError = false,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Lock
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#718078]"
      />
      <input
        type={visible ? 'text' : 'password'}
        className={cn(
          'h-11 w-full rounded-xl border bg-[#FFFFFF] pr-11 pl-10 text-sm text-[#263A36] placeholder:text-[#AEB8B5] transition-colors focus:outline-none focus:ring-2',
          hasError
            ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#FCECEC]'
            : 'border-[#DFE7E3] focus:border-[#2563A6] focus:ring-[#EAF4FC]',
          className
        )}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#718078] transition-colors hover:bg-[#EAF4FC] hover:text-[#174A73] focus-visible:outline-2 focus-visible:outline-[#2563A6]"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

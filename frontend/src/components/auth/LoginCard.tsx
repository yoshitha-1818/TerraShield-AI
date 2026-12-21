import React, { useId, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { TerraShieldLogo } from '../brand/TerraShieldLogo';
import { Badge, Button, Card } from '../ui/primitives';
import { cn } from '../../lib/utils';
import type { LoginCredentials, OtpChallengeResponse, RegisterCredentials } from '../../types/auth';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginCardProps {
  sessionNotice?: string | null;
  onClearNotice?: () => void;
  onLogin: (credentials: LoginCredentials) => Promise<OtpChallengeResponse | void>;
  onRegister: (credentials: RegisterCredentials) => Promise<OtpChallengeResponse | void>;
}

export function LoginCard({
  sessionNotice,
  onClearNotice,
  onLogin,
  onRegister,
}: LoginCardProps) {
  const nameId = useId();
  const emailId = useId();
  const nameErrId = useId();
  const emailErrId = useId();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setNameError(null);
    setEmailError(null);
    setSubmitError(null);
    onClearNotice?.();
  };

  const validateFields = () => {
    let valid = true;

    if (mode === 'register') {
      const cleanedName = fullName.trim().replace(/\s+/g, ' ');
      if (cleanedName.length < 2) {
        setNameError('Full name must be at least 2 characters.');
        valid = false;
      } else {
        setNameError(null);
      }
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError('Email address is required.');
      valid = false;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Enter a valid email address.');
      valid = false;
    } else {
      setEmailError(null);
    }

    return valid;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    onClearNotice?.();

    if (!validateFields()) return;

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await onRegister({
          full_name: fullName.trim().replace(/\s+/g, ' '),
          email: email.trim(),
        });
      } else {
        await onLogin({
          email: email.trim(),
        });
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to send verification code. Check your SMTP configuration and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      accent={mode === 'login' ? 'blue' : 'green'}
      className="w-full max-w-[440px] border-[#DFE7E3] bg-[#FFFFFF] p-6 shadow-[0_18px_50px_rgba(23,74,115,0.10)] sm:p-8"
    >
      {/* Top TerraShield AI Identity */}
      <div className="flex flex-col items-center text-center">
        <TerraShieldLogo variant="full" />
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-[#174A73]">
          {mode === 'login' ? 'Welcome Back' : 'Create Account'}
        </h1>
        <p className="mt-1 text-sm text-[#718078]">
          {mode === 'login'
            ? 'Enter your registered email to receive a 6-digit OTP'
            : 'Register with your full name and email to verify via OTP'}
        </p>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mt-5 grid grid-cols-2 rounded-xl border border-[#DFE7E3] bg-[#F3F8FD] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => switchMode('login')}
          className={cn(
            'cursor-pointer rounded-lg py-2 text-xs font-bold transition-all',
            mode === 'login'
              ? 'bg-[#FFFFFF] text-[#174A73] shadow-xs'
              : 'text-[#718078] hover:text-[#174A73]'
          )}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => switchMode('register')}
          className={cn(
            'cursor-pointer rounded-lg py-2 text-xs font-bold transition-all',
            mode === 'register'
              ? 'bg-[#FFFFFF] text-[#276749] shadow-xs'
              : 'text-[#718078] hover:text-[#276749]'
          )}
        >
          Register
        </button>
      </div>

      {sessionNotice && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-xl border border-[#E8B84B]/50 bg-[#FDF6E2] p-3 text-xs text-[#8B6510]"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>{sessionNotice}</span>
        </div>
      )}

      <form className="mt-5 space-y-4" onSubmit={(e) => void handleSubmit(e)} noValidate>
        {mode === 'register' && (
          <div>
            <label
              htmlFor={nameId}
              className="mb-1.5 block text-xs font-semibold text-[#263A36]"
            >
              Full name
            </label>
            <div className="relative">
              <User
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#718078]"
              />
              <input
                id={nameId}
                type="text"
                name="full_name"
                autoComplete="name"
                placeholder="Dr. A. Rivera"
                value={fullName}
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? nameErrId : undefined}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                className={cn(
                  'h-11 w-full rounded-xl border bg-[#FFFFFF] pr-3 pl-10 text-sm text-[#263A36] placeholder:text-[#AEB8B5] transition-colors focus:outline-none focus:ring-2',
                  nameError
                    ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#FCECEC]'
                    : 'border-[#DFE7E3] focus:border-[#2563A6] focus:ring-[#EAF4FC]'
                )}
              />
            </div>
            {nameError && (
              <p id={nameErrId} className="mt-1 text-xs font-medium text-[#D9534F]">
                {nameError}
              </p>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor={emailId}
            className="mb-1.5 block text-xs font-semibold text-[#263A36]"
          >
            Email address
          </label>
          <div className="relative">
            <Mail
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#718078]"
            />
            <input
              id={emailId}
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="analyst@gmail.com"
              value={email}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? emailErrId : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              className={cn(
                'h-11 w-full rounded-xl border bg-[#FFFFFF] pr-3 pl-10 text-sm text-[#263A36] placeholder:text-[#AEB8B5] transition-colors focus:outline-none focus:ring-2',
                emailError
                  ? 'border-[#D9534F] focus:border-[#D9534F] focus:ring-[#FCECEC]'
                  : 'border-[#DFE7E3] focus:border-[#2563A6] focus:ring-[#EAF4FC]'
              )}
            />
          </div>
          {emailError ? (
            <p id={emailErrId} className="mt-1 text-xs font-medium text-[#D9534F]">
              {emailError}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-[#718078]">
              {mode === 'login'
                ? 'We will email a 6-digit one-time code to verify your sign-in.'
                : 'Your account activates after you verify the 6-digit code sent to your email.'}
            </p>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#D9534F]" />
            <span>{submitError}</span>
          </div>
        )}

        <Button
          type="submit"
          variant={mode === 'login' ? 'primary' : 'secondary'}
          size="lg"
          disabled={submitting}
          className="w-full rounded-xl"
        >
          {submitting ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Sending OTP…
            </>
          ) : mode === 'login' ? (
            'Send OTP'
          ) : (
            'Send Verification OTP'
          )}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-[#E9EEEC] pt-4 text-[11px] text-[#718078]">
        <span className="inline-flex items-center gap-1.5 text-[#276749]">
          <ShieldCheck size={13} className="text-[#35A879]" />
          Email OTP + HttpOnly JWT Session
        </span>
        <Badge variant="ocean">Analyst Access</Badge>
      </div>
    </Card>
  );
}

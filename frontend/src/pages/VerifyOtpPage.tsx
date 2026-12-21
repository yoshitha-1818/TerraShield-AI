import React, { useEffect, useId, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Loader2,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { OtpInput } from '../components/auth/OtpInput';
import { TerraShieldLogo } from '../components/brand/TerraShieldLogo';
import { Badge, Button, Card } from '../components/ui/primitives';
import { useAuth } from '../contexts/AuthContext';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VerifyOtpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const errorId = useId();
  const helperId = useId();

  const {
    isAuthenticated,
    isInitializing,
    pendingOtp,
    verifyOtp,
    resendOtp,
    cancelOtpChallenge,
  } = useAuth();

  const fromPath = (location.state as { from?: string } | null)?.from;
  const returnTo = fromPath && fromPath !== '/login' && fromPath !== '/verify-otp' ? fromPath : '/';

  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExpiredError, setIsExpiredError] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [resendSeconds, setResendSeconds] = useState<number>(pendingOtp?.resend_cooldown ?? 60);
  const [expirySeconds, setExpirySeconds] = useState<number>(pendingOtp?.expires_in ?? 300);

  useEffect(() => {
    document.title = 'Verify Your Email | TerraShield AI';
  }, []);

  useEffect(() => {
    if (!pendingOtp) return;

    const nowMs = Date.now();
    const initialResend = Math.max(0, Math.round(pendingOtp.resend_cooldown));
    const initialExpiry = Math.max(0, Math.round(pendingOtp.expires_in));
    const resendAtMs = nowMs + initialResend * 1000;
    const expiresAtMs = nowMs + initialExpiry * 1000;

    setResendSeconds(initialResend);
    setExpirySeconds(initialExpiry);

    const timer = window.setInterval(() => {
      const currentMs = Date.now();
      setResendSeconds(Math.max(0, Math.ceil((resendAtMs - currentMs) / 1000)));
      setExpirySeconds(Math.max(0, Math.ceil((expiresAtMs - currentMs) / 1000)));
    }, 500);
    return () => window.clearInterval(timer);
  }, [pendingOtp]);

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  if (!pendingOtp) {
    return <Navigate to="/login" replace state={{ from: returnTo }} />;
  }

  const codeExpired = expirySeconds <= 0;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setIsExpiredError(false);

    const cleaned = otp.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setErrorMsg('Enter all 6 digits from your verification email.');
      return;
    }

    if (codeExpired) {
      setIsExpiredError(true);
      setErrorMsg('Your verification code has expired. Request a new code below.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyOtp(cleaned);
      navigate(returnTo, { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to verify code. Check your network connection and try again.';
      const lower = msg.toLowerCase();
      setIsExpiredError(lower.includes('expired'));
      setErrorMsg(msg);
      if (lower.includes('invalid') || lower.includes('expired')) {
        setOtp('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendSeconds > 0 || resending || submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setIsExpiredError(false);
    setResending(true);

    try {
      const updated = await resendOtp();
      setOtp('');
      setResendSeconds(updated.resend_cooldown);
      setExpirySeconds(updated.expires_in);
      setStatusMsg('A new 6-digit verification code has been sent to your email.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to resend verification code. Please try again.';
      setErrorMsg(msg);
    } finally {
      setResending(false);
    }
  };

  const handleBackToLogin = () => {
    cancelOtpChallenge();
    navigate('/login', { replace: true, state: { from: returnTo } });
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#FFFFFF] px-4 py-8 text-[#263A36] sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#EAF4FC] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-28 h-80 w-80 rounded-full bg-[#E8F4EC] blur-3xl"
      />

      <div aria-hidden="true" />

      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative z-10 mx-auto flex w-full max-w-[460px] items-center justify-center"
      >
        <Card
          accent="blue"
          className="w-full border-[#DFE7E3] bg-[#FFFFFF] p-6 shadow-[0_18px_50px_rgba(23,74,115,0.10)] sm:p-8"
        >
          <div className="flex flex-col items-center text-center">
            <TerraShieldLogo variant="full" />

            <div className="mt-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8BBFA5] bg-gradient-to-br from-[#EAF4FC] to-[#E8F4EC] text-[#2563A6]">
              <MailCheck size={22} />
            </div>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#174A73]">
              Verify Your Email
            </h1>
            <p className="mt-1.5 text-sm text-[#718078]">
              Enter the 6-digit verification code sent to
            </p>
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#69AEE8]/50 bg-[#F3F8FD] px-3.5 py-1 text-xs font-bold text-[#174A73]">
              <span>{pendingOtp.masked_email}</span>
            </div>
          </div>

          <form className="mt-6 space-y-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span id={helperId} className="font-semibold text-[#263A36]">
                  6-Digit Verification Code
                </span>
                <span
                  className={
                    codeExpired
                      ? 'inline-flex items-center gap-1 font-semibold text-[#D9534F]'
                      : 'inline-flex items-center gap-1 font-medium text-[#276749]'
                  }
                >
                  <Clock size={12} />
                  {codeExpired ? 'Code expired' : `Expires in ${formatCountdown(expirySeconds)}`}
                </span>
              </div>

              <OtpInput
                value={otp}
                onChange={(next) => {
                  setOtp(next);
                  if (errorMsg) setErrorMsg(null);
                  if (isExpiredError) setIsExpiredError(false);
                }}
                disabled={submitting || resending}
                hasError={Boolean(errorMsg)}
                describedBy={errorMsg ? `${helperId} ${errorId}` : helperId}
              />

              <p className="mt-2 text-[11px] text-[#718078]">
                Supports keyboard entry and pasting a 6-digit code directly.
              </p>
            </div>

            {statusMsg && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-[#8BBFA5] bg-[#E8F4EC] p-3 text-xs text-[#276749]"
              >
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#35A879]" />
                <span>{statusMsg}</span>
              </div>
            )}

            {codeExpired && !errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#E8B84B]/60 bg-[#FDF6E2] p-3 text-xs text-[#8B6510]"
              >
                <Clock size={15} className="mt-0.5 shrink-0" />
                <span>
                  Your verification code has expired after 5 minutes. Click Resend OTP to receive a new code.
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                id={errorId}
                role="alert"
                aria-live="assertive"
                className={
                  isExpiredError
                    ? 'flex items-start gap-2.5 rounded-xl border border-[#E8B84B]/60 bg-[#FDF6E2] p-3 text-xs text-[#8B6510]'
                    : 'flex items-start gap-2.5 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]'
                }
              >
                <AlertCircle
                  size={15}
                  className={
                    isExpiredError
                      ? 'mt-0.5 shrink-0 text-[#8B6510]'
                      : 'mt-0.5 shrink-0 text-[#D9534F]'
                  }
                />
                <span>{errorMsg}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={submitting || resending}
              className="w-full rounded-xl"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Verifying Code…
                </>
              ) : (
                'Verify OTP'
              )}
            </Button>
          </form>

          <div className="mt-5 flex flex-col gap-3 border-t border-[#E9EEEC] pt-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#718078]">Didn&apos;t receive the email?</span>
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={resendSeconds > 0 || resending || submitting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2563A6] transition-colors hover:bg-[#EAF4FC] disabled:cursor-not-allowed disabled:text-[#718078] disabled:hover:bg-transparent"
              >
                {resending ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Sending…
                  </>
                ) : resendSeconds > 0 ? (
                  <>
                    <RefreshCw size={13} />
                    Resend OTP in {resendSeconds}s
                  </>
                ) : (
                  <>
                    <RefreshCw size={13} />
                    Resend OTP
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleBackToLogin}
              disabled={submitting || resending}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DFE7E3] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#174A73] transition-colors hover:border-[#69AEE8] hover:bg-[#F3F8FD] disabled:opacity-50"
            >
              <ArrowLeft size={14} />
              Change email / Back to Login
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between text-[11px] text-[#718078]">
            <span className="inline-flex items-center gap-1.5 text-[#276749]">
              <ShieldCheck size={13} className="text-[#35A879]" />
              Python Email OTP Verification
            </span>
            <Badge variant="emerald">5-Min Expiry</Badge>
          </div>
        </Card>
      </motion.main>

      <footer className="relative z-10 pt-6 text-center text-xs text-[#718078]">
        TerraShield AI · Satellite-Based Disaster Impact Assessment System
      </footer>
    </div>
  );
}

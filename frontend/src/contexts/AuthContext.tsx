import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { registerUnauthorizedHandler, setOtpSessionToken, setSessionAccessToken } from '../services/api';
import {
  fetchCurrentUser,
  logoutUser,
  registerUser,
  resendOtpCode,
  sendLoginOtp,
  verifyOtpCode,
} from '../services/auth';
import type {
  AuthUser,
  LoginCredentials,
  OtpChallengeResponse,
  RegisterCredentials,
} from '../types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  pendingOtp: OtpChallengeResponse | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (credentials: LoginCredentials) => Promise<OtpChallengeResponse>;
  register: (credentials: RegisterCredentials) => Promise<OtpChallengeResponse>;
  verifyOtp: (otp: string) => Promise<AuthUser>;
  resendOtp: () => Promise<OtpChallengeResponse>;
  cancelOtpChallenge: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [pendingOtp, setPendingOtp] = useState<OtpChallengeResponse | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const expiryTimerRef = useRef<number | null>(null);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current !== null) {
      window.clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const scheduleTokenExpiryNotice = useCallback(
    (expiresInSeconds: number) => {
      clearExpiryTimer();
      const timeoutMs = Math.max(1000, expiresInSeconds * 1000);
      expiryTimerRef.current = window.setTimeout(() => {
        setSessionAccessToken(null);
        setUser(null);
        setSessionNotice('Your session has expired. Please sign in again.');
      }, timeoutMs);
    },
    [clearExpiryTimer]
  );

  // Restore active HttpOnly cookie session on initial page load / refresh
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const me = await fetchCurrentUser();
        if (active) {
          setUser(me);
        }
      } catch {
        if (active) {
          setSessionAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    };
    void restoreSession();
    return () => {
      active = false;
      clearExpiryTimer();
    };
  }, [clearExpiryTimer]);

  // Handle mid-session 401 token expiry or server revocation cleanly
  useEffect(() => {
    return registerUnauthorizedHandler(() => {
      clearExpiryTimer();
      setOtpSessionToken(null);
      setSessionAccessToken(null);
      setPendingOtp(null);
      setUser((prev) => {
        if (prev !== null) {
          setSessionNotice('Your authentication session expired or was revoked. Please sign in again.');
        }
        return null;
      });
    });
  }, [clearExpiryTimer]);

  const login = useCallback(async (credentials: LoginCredentials) => {
    setSessionNotice(null);
    const challenge = await sendLoginOtp(credentials);
    setPendingOtp(challenge);
    return challenge;
  }, []);

  const register = useCallback(async (credentials: RegisterCredentials) => {
    setSessionNotice(null);
    const challenge = await registerUser(credentials);
    setPendingOtp(challenge);
    return challenge;
  }, []);

  const verifyOtp = useCallback(
    async (otp: string) => {
      if (!pendingOtp) {
        throw new Error('No active verification challenge. Please sign in again.');
      }
      setSessionNotice(null);
      const res = await verifyOtpCode({
        challenge_id: pendingOtp.challenge_id,
        otp,
      });
      setPendingOtp(null);
      setUser(res.user);
      scheduleTokenExpiryNotice(res.expires_in);
      return res.user;
    },
    [pendingOtp, scheduleTokenExpiryNotice]
  );

  const resendOtp = useCallback(async () => {
    if (!pendingOtp) {
      throw new Error('No active verification challenge. Please sign in again.');
    }
    const updated = await resendOtpCode({
      challenge_id: pendingOtp.challenge_id,
    });
    setPendingOtp(updated);
    return updated;
  }, [pendingOtp]);

  const cancelOtpChallenge = useCallback(() => {
    setOtpSessionToken(null);
    setPendingOtp(null);
  }, []);

  const logout = useCallback(async () => {
    clearExpiryTimer();
    setOtpSessionToken(null);
    setPendingOtp(null);
    try {
      await logoutUser();
    } catch {
      setSessionAccessToken(null);
    } finally {
      setUser(null);
      setSessionNotice(null);
      queryClient.removeQueries({ queryKey: ['assessments'] });
    }
  }, [clearExpiryTimer, queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        pendingOtp,
        isAuthenticated: Boolean(user),
        isInitializing,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        login,
        register,
        verifyOtp,
        resendOtp,
        cancelOtpChallenge,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}

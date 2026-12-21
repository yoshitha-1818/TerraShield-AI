import { requestWithProxyFallback, setOtpSessionToken, setSessionAccessToken } from './api';
import type {
  AuthTokenResponse,
  AuthUser,
  LoginCredentials,
  LogoutResponse,
  OtpChallengeResponse,
  RegisterCredentials,
  ResendOtpPayload,
  VerifyOtpPayload,
} from '../types/auth';

function assertOtpChallengeResponse(data: OtpChallengeResponse): OtpChallengeResponse {
  if (
    !data ||
    data.otp_required !== true ||
    typeof data.challenge_id !== 'string' ||
    !data.challenge_id ||
    typeof data.expires_in !== 'number'
  ) {
    throw new Error('Backend did not return a valid OTP verification challenge.');
  }
  return data;
}

export async function registerUser(
  payload: RegisterCredentials
): Promise<OtpChallengeResponse> {
  setSessionAccessToken(null);
  setOtpSessionToken(null);
  const data = await requestWithProxyFallback<OtpChallengeResponse>('/api/auth/register', {
    method: 'POST',
    data: {
      full_name: payload.full_name.trim(),
      email: payload.email.trim(),
    },
    timeout: 25000,
  });
  const validated = assertOtpChallengeResponse(data);
  setOtpSessionToken(validated.otp_session_token ?? null);
  return validated;
}

export async function sendLoginOtp(
  payload: LoginCredentials
): Promise<OtpChallengeResponse> {
  setSessionAccessToken(null);
  setOtpSessionToken(null);
  const data = await requestWithProxyFallback<OtpChallengeResponse>('/api/auth/send-otp', {
    method: 'POST',
    data: {
      email: payload.email.trim(),
    },
    timeout: 25000,
  });
  const validated = assertOtpChallengeResponse(data);
  setOtpSessionToken(validated.otp_session_token ?? null);
  return validated;
}

export async function verifyOtpCode(payload: VerifyOtpPayload): Promise<AuthTokenResponse> {
  const data = await requestWithProxyFallback<AuthTokenResponse>('/api/auth/verify-otp', {
    method: 'POST',
    data: {
      challenge_id: payload.challenge_id,
      otp: payload.otp.trim(),
    },
    timeout: 15000,
  });
  setOtpSessionToken(null);
  setSessionAccessToken(data.access_token);
  return data;
}

export async function resendOtpCode(
  payload: ResendOtpPayload
): Promise<OtpChallengeResponse> {
  const data = await requestWithProxyFallback<OtpChallengeResponse>('/api/auth/resend-otp', {
    method: 'POST',
    data: {
      challenge_id: payload.challenge_id,
    },
    timeout: 25000,
  });
  const validated = assertOtpChallengeResponse(data);
  setOtpSessionToken(validated.otp_session_token ?? null);
  return validated;
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  return requestWithProxyFallback<AuthUser>('/api/auth/me', {
    method: 'GET',
    timeout: 8000,
  });
}

export async function logoutUser(): Promise<LogoutResponse> {
  try {
    return await requestWithProxyFallback<LogoutResponse>('/api/auth/logout', {
      method: 'POST',
      timeout: 8000,
    });
  } finally {
    setOtpSessionToken(null);
    setSessionAccessToken(null);
  }
}

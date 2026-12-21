export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  email: string;
}

export interface RegisterCredentials {
  full_name: string;
  email: string;
}

export interface OtpChallengeResponse {
  otp_required: true;
  challenge_id: string;
  masked_email: string;
  expires_in: number;
  resend_cooldown: number;
  message: string;
  otp_session_token?: string | null;
}

export interface VerifyOtpPayload {
  challenge_id: string;
  otp: string;
}

export interface ResendOtpPayload {
  challenge_id: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: AuthUser;
}

export interface LogoutResponse {
  logged_out: boolean;
  message: string;
}

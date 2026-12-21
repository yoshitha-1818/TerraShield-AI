import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { LoginCard } from '../components/auth/LoginCard';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isAuthenticated,
    isInitializing,
    sessionNotice,
    clearSessionNotice,
    login,
    register,
  } = useAuth();

  useEffect(() => {
    document.title = 'Sign In | TerraShield AI';
  }, []);

  const fromPath = (location.state as { from?: string } | null)?.from;
  const returnTo = fromPath && fromPath !== '/login' && fromPath !== '/verify-otp' ? fromPath : '/';

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={returnTo} replace />;
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#F6F8F7] px-4 py-8 text-[#263A36] sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#69AEE8]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-28 h-80 w-80 rounded-full bg-[#35A879]/15 blur-3xl"
      />

      <div aria-hidden="true" />

      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative z-10 mx-auto flex w-full max-w-[440px] items-center justify-center"
      >
        <LoginCard
          sessionNotice={sessionNotice}
          onClearNotice={clearSessionNotice}
          onLogin={async (creds) => {
            await login(creds);
            navigate('/verify-otp', { replace: true, state: { from: returnTo } });
          }}
          onRegister={async (creds) => {
            await register(creds);
            navigate('/verify-otp', { replace: true, state: { from: returnTo } });
          }}
        />
      </motion.main>

      <footer className="relative z-10 pt-6 text-center text-xs text-[#718078]">
        TerraShield AI · Satellite-Based Disaster Impact Assessment System
      </footer>
    </div>
  );
}

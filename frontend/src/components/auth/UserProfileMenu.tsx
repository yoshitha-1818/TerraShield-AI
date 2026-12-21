import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Badge } from '../ui/primitives';
import { cn } from '../../lib/utils';

export function UserProfileMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!user) return null;

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setOpen(false);
      navigate('/login', { replace: true });
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFE7E3] bg-[#FFFFFF] px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[#69AEE8] hover:bg-[#F3F8FD] focus-visible:outline-2 focus-visible:outline-[#2563A6]"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#8BBFA5] bg-[#E8F4EC] text-[#276749]">
          <ShieldCheck size={15} />
        </div>
        <div className="hidden text-left sm:block">
          <div className="max-w-[140px] truncate text-xs font-bold text-[#174A73]">
            {user.full_name}
          </div>
          <div className="max-w-[140px] truncate text-[10px] capitalize text-[#276749]">
            {user.role}
          </div>
        </div>
        <ChevronDown
          size={14}
          className={cn('text-[#718078] transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-[#DFE7E3] bg-[#FFFFFF] p-2 shadow-[0_14px_38px_rgba(23,74,115,0.12)]"
        >
          <div className="border-b border-[#E9EEEC] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-bold text-[#174A73]">{user.full_name}</span>
              <Badge variant="emerald" className="capitalize">
                {user.role}
              </Badge>
            </div>
            <div className="mt-1 truncate text-[11px] text-[#718078]">{user.email}</div>
          </div>

          <div className="mt-1.5">
            <button
              type="button"
              role="menuitem"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#9E2A27] hover:bg-[#FCECEC] disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <LogOut size={14} />
              )}
              {loggingOut ? 'Signing Out…' : 'Logout'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Cpu,
  FileBarChart2,
  FolderClock,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  PlusCircle,
  RefreshCw,
  SatelliteDish,
  Settings,
  X,
} from 'lucide-react';
import { TerraShieldLogo } from '../brand/TerraShieldLogo';
import { UserProfileMenu } from '../auth/UserProfileMenu';
import { Badge, Button } from '../ui/primitives';
import { cn } from '../../lib/utils';
import { useHealthQuery, useModelsStatusQuery } from '../../hooks/useTerraShieldQueries';

interface NavSection {
  group: string;
  items: Array<{
    to: string;
    label: string;
    tone: 'blue' | 'green';
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }>;
}

const NAV_SECTIONS: NavSection[] = [
  {
    group: 'Operations',
    items: [
      { to: '/', label: 'Overview', tone: 'blue', icon: LayoutDashboard },
      { to: '/assessments/new', label: 'New Assessment', tone: 'green', icon: PlusCircle },
      { to: '/results', label: 'Assessment Results', tone: 'blue', icon: SatelliteDish },
      { to: '/map', label: 'Interactive Map', tone: 'green', icon: MapIcon },
    ],
  },
  {
    group: 'Intelligence',
    items: [
      { to: '/analytics', label: 'Analytics', tone: 'blue', icon: BarChart3 },
      { to: '/history', label: 'Assessment History', tone: 'green', icon: FolderClock },
      { to: '/reports', label: 'Reports', tone: 'blue', icon: FileBarChart2 },
    ],
  },
  {
    group: 'Platform',
    items: [
      { to: '/models', label: 'Model Information', tone: 'green', icon: Cpu },
      { to: '/settings', label: 'Settings', tone: 'blue', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Overview Dashboard',
  '/assessments/new': 'New Disaster Assessment',
  '/results': 'Assessment Results',
  '/map': 'Interactive Geospatial Map',
  '/analytics': 'Impact & Benchmark Analytics',
  '/history': 'Assessment History',
  '/reports': 'Disaster Impact Reports',
  '/models': 'Model Architecture & Benchmarks',
  '/settings': 'System Settings & Diagnostics',
};

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const healthQuery = useHealthQuery();
  const modelsQuery = useModelsStatusQuery();

  const health = healthQuery.data;
  const models = modelsQuery.data;
  const isOnline = Boolean(health?.inference_ready);
  const isError = healthQuery.isError;

  const basePath = location.pathname.startsWith('/results/')
    ? '/results'
    : location.pathname;
  const currentTitle = ROUTE_TITLES[basePath] ?? 'TerraShield Workspace';

  const handleRefreshAll = () => {
    void healthQuery.refetch();
    void modelsQuery.refetch();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-4 flex items-center justify-between border-b border-[#DFE7E3] pb-4">
          <TerraShieldLogo variant="full" />
          <button
            type="button"
            className="rounded-lg p-1.5 text-[#718078] hover:bg-[#EAF4FC] hover:text-[#174A73] lg:hidden"
            aria-label="Close navigation drawer"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="space-y-5" aria-label="Primary Navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.group}>
              <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#718078]">
                {section.group}
              </div>
              <div className="space-y-1">
                {section.items.map(({ to, label, tone, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-all',
                        isActive
                          ? tone === 'blue'
                            ? 'border-l-[3px] border-[#2563A6] bg-[#EAF4FC] font-bold text-[#174A73] shadow-xs'
                            : 'border-l-[3px] border-[#276749] bg-[#E8F4EC] font-bold text-[#276749] shadow-xs'
                          : 'text-[#263A36]/85 hover:bg-[#F3F8FD] hover:text-[#174A73]'
                      )
                    }
                  >
                    <Icon
                      size={16}
                      className={cn(
                        'shrink-0',
                        tone === 'blue' ? 'text-[#2563A6]' : 'text-[#276749]'
                      )}
                    />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-6 rounded-xl border border-[#DFE7E3] bg-gradient-to-br from-[#F3F8FD] to-[#F2F8F3] p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#718078]">
            Inference Engine
          </span>
          <span
            className={cn(
              'h-2.5 w-2.5 rounded-full',
              isOnline
                ? 'bg-[#35A879] shadow-[0_0_0_4px_rgba(53,168,121,0.18)]'
                : 'bg-[#E8B84B] shadow-[0_0_0_4px_rgba(232,184,75,0.2)]'
            )}
          />
        </div>
        <div className="mt-2 text-xs font-bold text-[#174A73]">
          {healthQuery.isLoading
            ? 'Checking FastAPI...'
            : isOnline
              ? 'Ensemble Ready'
              : isError
                ? 'Backend Offline'
                : 'Checkpoints Missing'}
        </div>
        <div className="mt-1 text-[11px] text-[#718078]">
          {isOnline
            ? `ResNet-34 + EffNet-B2 · ${(models?.device ?? health?.device ?? 'cpu').toUpperCase()}`
            : healthQuery.error instanceof Error
              ? healthQuery.error.message
              : 'Verify FastAPI on 127.0.0.1:8000'}
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DFE7E3]">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              isOnline ? 'w-full bg-gradient-to-r from-[#2563A6] to-[#35A879]' : 'w-1/4 bg-[#E8B84B]'
            )}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#263A36]">
      {/* Pure White Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-[#DFE7E3] bg-[#FFFFFF] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#174A73]/25 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-[#DFE7E3] bg-[#FFFFFF] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#DFE7E3] bg-[#FFFFFF]/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-[#DFE7E3] bg-[#F3F8FD] p-2 text-[#2563A6] hover:bg-[#EAF4FC] lg:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#718078]">
                TerraShield Workspace
              </div>
              <div className="text-sm font-bold text-[#174A73]">{currentTitle}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Badge variant={isOnline ? 'emerald' : 'warning'} className="hidden sm:inline-flex">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isOnline ? 'bg-[#35A879]' : 'bg-[#E8B84B]'
                )}
              />
              {isOnline ? 'API Connected' : 'API Disconnected'}
            </Badge>
            <Button
              variant="softBlue"
              size="sm"
              onClick={handleRefreshAll}
              disabled={healthQuery.isFetching}
              aria-label="Refresh backend connection"
            >
              <RefreshCw size={13} className={healthQuery.isFetching ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Sync</span>
            </Button>
            <UserProfileMenu />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>

        <footer className="border-t border-[#DFE7E3] bg-[#FFFFFF]/80 px-6 py-4 text-xs text-[#718078]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>TerraShield AI · Satellite Disaster &amp; Environmental Intelligence</span>
            <span className="font-mono text-[11px] font-medium text-[#2563A6]">
              Dual-Head Siamese U-Net · ResNet-34 (45%) + EfficientNet-B2 (55%)
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

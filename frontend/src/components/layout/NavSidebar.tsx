import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAnalysisStore, useAuthStore } from '@/store/analysisStore';
import { apiGetMyRole } from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';

// Preload page chunks on hover so they're ready when clicked
const PAGE_PRELOADS: Record<string, () => Promise<unknown>> = {
  '/dashboard': () => import('@/pages/DashboardPage'),
  '/planning': () => import('@/pages/PlanningPage'),
  '/requests': () => import('@/pages/RequestsPage'),
  '/dataroom': () => import('@/pages/DataRoomPage'),
  '/finance': () => import('@/pages/FinancePage'),
  '/audit': () => import('@/pages/AuditPage'),
  '/upload': () => import('@/pages/UploadPage2'),
  '/activity': () => import('@/pages/AuditTrailPage'),
  '/team': () => import('@/pages/TeamPage'),
};
const preloaded = new Set<string>();

interface Props {
  mobileOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Q&A', feature: 'dashboard',
    icon: 'M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z' },
  { path: '/planning', label: 'Planning', feature: 'analysis',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
  { path: '/requests', label: 'Requests', feature: 'requests',
    icon: 'M4 7h16M4 12h16M4 17h10' },
  { path: '/dataroom', label: 'Data Room', feature: 'dataroom',
    icon: 'M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z' },
  { path: '/finance', label: 'Finance', feature: 'analysis',
    icon: 'M18 20V10M12 20V4M6 20v-6' },
  { path: '/audit', label: 'Audit', feature: 'audit',
    icon: 'M22 11.08V12a10 10 0 11-5.93-9.14' },
  { path: '/upload', label: 'Upload', feature: 'upload',
    icon: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12' },
  { path: '/activity', label: 'Activity', feature: 'audit',
    icon: 'M12 8v4l3 3M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { path: '/team', label: 'Team', feature: 'team',
    icon: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100-8 4 4 0 000 8M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
];

const PERSPECTIVE_LABELS: Record<string, string> = {
  vc_analyst: 'VC Analyst',
  forensic_accountant: 'Forensic Accountant',
  investment_banker: 'Investment Banker',
  tech_lead: 'Tech Lead',
  corp_lawyer: 'Corporate Lawyer',
  ops_expert: 'Ops Expert',
  strategy_consultant: 'Strategy Consultant',
  tax_strategist: 'Tax Strategist',
};

function NavIcon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={d}/>
    </svg>
  );
}

export default function NavSidebar({ mobileOpen, onClose }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const project = useAnalysisStore(s => s.currentProject);
  const { user, updatePerspective } = useAuthStore();
  const [features, setFeatures] = useState<string[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [showPerspectiveMenu, setShowPerspectiveMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (project) {
      apiGetMyRole(project.id)
        .then(r => { setRole(r.role); setFeatures(r.features || []); })
        .catch(() => setFeatures(['dashboard', 'requests', 'dataroom', 'upload', 'audit', 'team']));
    }
  }, [project?.id]);

  // Close perspective menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowPerspectiveMenu(false);
      }
    };
    if (showPerspectiveMenu) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showPerspectiveMenu]);

  const visibleItems = NAV_ITEMS.filter(item => features.length === 0 || features.includes(item.feature));
  const perspectiveLabel = user?.perspective ? PERSPECTIVE_LABELS[user.perspective] || user.perspective : 'Set perspective';

  const handleNav = (path: string) => {
    navigate(path);
    onClose();
  };

  const preloadPage = useCallback((path: string) => {
    if (preloaded.has(path)) return;
    const loader = PAGE_PRELOADS[path];
    if (loader) {
      preloaded.add(path);
      loader();
    }
  }, []);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 pt-5 pb-2 flex items-center justify-between">
        <div className="cursor-pointer" onClick={() => handleNav('/projects')}>
          <AbyssLogo size="sm" />
        </div>
        {/* Close button — mobile only */}
        <button onClick={onClose} className="lg:hidden p-1 rounded-lg hover:bg-[rgba(0,180,216,0.10)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-mid)" strokeWidth="2" strokeLinecap="round">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>

      {/* Project info */}
      {project && (
        <div className="px-5 pb-3">
          <p className="text-[12px] font-medium truncate" style={{ color: 'var(--text-bright)' }}>{project.name}</p>
          <p className="text-[10px] truncate" style={{ color: 'var(--text-abyss)' }}>
            {project.company_name || ''}{role ? ` · ${role.replace(/_/g, ' ')}` : ''}
          </p>
        </div>
      )}

      {/* Divider */}
      <div className="mx-4 mb-2" style={{ height: 1, background: 'var(--glass-border)' }} />

      {/* Nav items */}
      <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
        {visibleItems.map(item => {
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => handleNav(item.path)}
              onMouseEnter={() => preloadPage(item.path)}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all active:scale-[0.98]"
              style={{
                background: isActive ? 'rgba(0,180,216,0.10)' : 'transparent',
                border: isActive ? '1px solid rgba(0,180,216,0.20)' : '1px solid transparent',
                color: isActive ? 'var(--glow)' : 'var(--text-mid)',
              }}
            >
              <span style={{ opacity: isActive ? 1 : 0.6 }}><NavIcon d={item.icon} /></span>
              <span className="text-[13px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 pb-2 relative" ref={menuRef}>
        {/* Perspective selector */}
        <button
          onClick={() => setShowPerspectiveMenu(!showPerspectiveMenu)}
          className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-[11px] transition-colors hover:bg-[rgba(0,180,216,0.06)] active:scale-[0.98]"
          style={{ color: 'var(--glow)', border: '1px solid var(--glass-border)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
          <span className="flex-1 text-left truncate">{perspectiveLabel}</span>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: showPerspectiveMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </button>

        {showPerspectiveMenu && (
          <div
            className="absolute bottom-full left-3 right-3 mb-1 rounded-xl overflow-hidden"
            style={{
              background: 'var(--glass-deep)',
              border: '1px solid var(--glass-border)',
              boxShadow: '0 -8px 32px rgba(0,0,0,0.4)',
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {Object.entries(PERSPECTIVE_LABELS).map(([value, label]) => {
              const isActive = user?.perspective === value;
              return (
                <button
                  key={value}
                  onClick={async () => {
                    await updatePerspective(value);
                    setShowPerspectiveMenu(false);
                  }}
                  className="w-full text-left px-3 py-2.5 text-[12px] transition-colors hover:bg-[rgba(0,180,216,0.08)] flex items-center gap-2 active:bg-[rgba(0,180,216,0.12)]"
                  style={{ color: isActive ? 'var(--glow)' : 'var(--text-mid)' }}
                >
                  {isActive ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  ) : (
                    <span style={{ width: 12 }} />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-3 pb-5">
        <button
          onClick={() => handleNav('/projects')}
          className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] transition-colors active:scale-[0.98]"
          style={{ color: 'var(--text-abyss)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
          All Projects
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className="fixed left-0 top-0 h-full z-20 hidden lg:flex flex-col glass"
        style={{ width: 220, borderRight: '1px solid var(--glass-border)', borderRadius: 0 }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={onClose}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className="fixed left-0 top-0 h-full z-50 lg:hidden flex flex-col transition-transform duration-300 ease-out"
        style={{
          width: 280,
          background: 'var(--glass-deep)',
          borderRight: '1px solid var(--glass-border)',
          boxShadow: mobileOpen ? '4px 0 32px rgba(0,0,0,0.5)' : 'none',
          transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
        }}
      >
        {sidebarContent}
      </aside>
    </>
  );
}

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/analysisStore';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

const ICON = (d: string) => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={d}/>
  </svg>
);

const PERSPECTIVES = [
  {
    value: 'vc_analyst',
    label: 'VC Analyst',
    desc: 'AI focuses on valuation, market size, unit economics, and cap table risks',
    icon: ICON('M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5'),
  },
  {
    value: 'forensic_accountant',
    label: 'Forensic Accountant',
    desc: 'AI highlights financial irregularities, fraud indicators, and earnings manipulation',
    icon: ICON('M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9v4M12 17h.01'),
  },
  {
    value: 'investment_banker',
    label: 'Investment Banker',
    desc: 'AI analyzes deal structure, comparable transactions, synergies, and deal risks',
    icon: ICON('M18 20V10M12 20V4M6 20v-6'),
  },
  {
    value: 'tech_lead',
    label: 'Tech Lead',
    desc: 'AI reviews architecture, security posture, tech debt, and IP risks',
    icon: ICON('M16 18l6-6-6-6M8 6l-6 6 6 6'),
  },
  {
    value: 'corp_lawyer',
    label: 'Corporate Lawyer',
    desc: 'AI flags contract risks, litigation exposure, compliance gaps, and CoC clauses',
    icon: ICON('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'),
  },
  {
    value: 'ops_expert',
    label: 'Ops Expert',
    desc: 'AI examines supply chain, process efficiency, scalability, and key person risk',
    icon: ICON('M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z'),
  },
  {
    value: 'strategy_consultant',
    label: 'Strategy Consultant',
    desc: 'AI evaluates market positioning, competitive dynamics, and growth viability',
    icon: ICON('M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z'),
  },
  {
    value: 'tax_strategist',
    label: 'Tax Strategist',
    desc: 'AI checks tax structure, transfer pricing, cross-border risks, and R&D credits',
    icon: ICON('M4 7h16M4 12h16M4 17h10'),
  },
];

export default function RoleSelectPage() {
  const navigate = useNavigate();
  const { user, updatePerspective } = useAuthStore();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState('');

  const handleSelect = async (perspective: string) => {
    setLoading(perspective);
    try {
      await updatePerspective(perspective);
      navigate('/projects');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set perspective');
    } finally {
      setLoading('');
    }
  };

  const isActive = (val: string) => user?.perspective === val;

  return (
    <div className="min-h-screen flex flex-col relative">
      <header className="relative z-10 flex items-center justify-between px-8 h-14">
        <AbyssLogo size="sm" />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <span className="text-sm" style={{ color: 'var(--text-mid)' }}>{user?.name}</span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center px-4 pt-8 pb-12">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-display font-semibold text-[24px] md:text-[30px] text-center"
          style={{ color: 'var(--text-bright)', letterSpacing: '-0.02em' }}
        >
          Choose your perspective
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="mt-2 text-[13px] text-center max-w-lg"
          style={{ color: 'var(--text-abyss)' }}
        >
          This shapes how AI analyses documents for you. You can change it anytime from the sidebar.
        </motion.p>

        {error && (
          <div className="mt-4 rounded-xl px-4 py-2.5 text-[13px] font-medium"
            style={{ background: 'rgba(255,80,80,0.10)', color: '#ff6b6b', border: '1px solid rgba(255,80,80,0.20)' }}>
            {error}
          </div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full max-w-[900px]"
        >
          {PERSPECTIVES.map((p, i) => {
            const active = isActive(p.value);
            const isLoading = loading === p.value;
            return (
              <motion.button
                key={p.value}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => handleSelect(p.value)}
                disabled={!!loading}
                className="glass rounded-2xl text-center cursor-pointer flex flex-col items-center transition-all hover:scale-[1.02]"
                style={{
                  padding: '28px 16px 24px', minHeight: 200,
                  border: active ? '1.5px solid var(--glow)' : '1px solid var(--glass-border)',
                  boxShadow: active ? '0 0 24px rgba(0,180,216,0.18)' : 'none',
                  opacity: loading && !isLoading ? 0.5 : 1,
                }}
              >
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                  style={{
                    background: active ? 'rgba(0,180,216,0.15)' : 'rgba(0,180,216,0.06)',
                    border: `1px solid ${active ? 'rgba(0,180,216,0.35)' : 'rgba(0,180,216,0.12)'}`,
                    color: active ? 'var(--ray)' : 'var(--glow)',
                  }}>
                  {p.icon}
                </div>
                <span className="font-display font-semibold text-[14px]" style={{ color: 'var(--text-bright)' }}>
                  {p.label}
                </span>
                {active && (
                  <span className="mt-2 text-[8px] font-bold uppercase tracking-wider rounded-full px-2.5 py-[2px]"
                    style={{ background: 'rgba(0,180,216,0.12)', color: 'var(--glow)', border: '1px solid rgba(0,180,216,0.25)' }}>
                    Active
                  </span>
                )}
                {isLoading && <span className="mt-2 text-[10px]" style={{ color: 'var(--text-abyss)' }}>Setting...</span>}
                <p className="text-[11px] mt-3 leading-relaxed" style={{ color: 'var(--text-abyss)' }}>{p.desc}</p>
              </motion.button>
            );
          })}
        </motion.div>
      </main>
    </div>
  );
}

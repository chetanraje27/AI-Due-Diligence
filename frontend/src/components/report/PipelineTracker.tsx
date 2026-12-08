import { motion } from 'framer-motion';
import type { PipelineStep, QueryResult } from '@/api/client';

/* SVG icons matching ocean/teal theme */
const icons = {
  rewrite: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>
  ),
  search: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
    </svg>
  ),
  check: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  ),
  alert: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  ),
  brain: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2a4 4 0 014 4c0 1.1-.9 2-2 2h-4a2 2 0 01-2-2 4 4 0 014-4z"/><path d="M8 8v2a4 4 0 004 4 4 4 0 004-4V8"/><path d="M6 14a6 6 0 006 6 6 6 0 006-6"/>
    </svg>
  ),
  shield: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
    </svg>
  ),
  layout: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>
    </svg>
  ),
  classify: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
    </svg>
  ),
};

const STEP_META: Record<string, { icon: JSX.Element; label: string }> = {
  rewrite_query: { icon: icons.rewrite, label: 'Query Rewrite' },
  classify_complexity: { icon: icons.classify, label: 'Classify' },
  retrieve: { icon: icons.search, label: 'Retrieval' },
  check_completeness: { icon: icons.check, label: 'Completeness' },
  needs_more_data: { icon: icons.alert, label: 'Needs Data' },
  think: { icon: icons.brain, label: 'AI Thinking' },
  audit: { icon: icons.shield, label: 'Audit' },
  structure_output: { icon: icons.layout, label: 'Structure' },
};

const STATUS_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  completed: { bg: 'rgba(0,180,216,0.10)', border: 'rgba(0,180,216,0.18)', text: 'var(--glow)' },
  failed: { bg: 'rgba(0,78,106,0.20)', border: 'rgba(0,180,216,0.15)', text: 'var(--particle)' },
  running: { bg: 'rgba(0,212,255,0.10)', border: 'rgba(0,212,255,0.22)', text: 'var(--ray)' },
  pending: { bg: 'rgba(0,78,106,0.16)', border: 'rgba(0,180,216,0.12)', text: 'var(--text-abyss)' },
  skipped: { bg: 'rgba(0,0,0,0.18)', border: 'rgba(0,180,216,0.10)', text: 'var(--text-abyss)' },
};

interface Props {
  steps: PipelineStep[];
  query: QueryResult | null;
}

export default function PipelineTracker({ steps, query }: Props) {
  if (!steps || steps.length === 0) return null;

  const totalMs = steps.reduce((a, s) => a + (s.duration_ms ?? 0), 0);
  const auditPassed = query?.audit?.passed;

  return (
    <div className="mt-8 mb-4">
      <div className="flex items-center gap-[14px] mb-5">
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
        <span
          className="whitespace-nowrap"
          style={{
            fontFamily: 'DM Sans',
            fontWeight: 300,
            fontSize: 10,
            letterSpacing: '0.12em',
            color: 'var(--text-abyss)',
            textTransform: 'uppercase',
          }}
        >
          Pipeline Steps · <span className="metric">{totalMs}</span>ms
        </span>
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
      </div>

      {/* Progress bar */}
      <div className="flex gap-[3px] mb-5 max-w-[700px] mx-auto">
        {steps.map((s, i) => {
          const sc = STATUS_COLORS[s.status] || STATUS_COLORS.pending;
          return (
            <motion.div
              key={i}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: i * 0.1, duration: 0.3 }}
              className="flex-1 h-[5px] rounded-full origin-left"
              style={{ background: sc.text }}
            />
          );
        })}
      </div>

      {/* Step cards — single row, scroll on overflow */}
      <div className="flex gap-2 mx-auto overflow-x-auto pb-2 justify-center" style={{ scrollbarWidth: 'thin' }}>
        {steps.map((s, i) => {
          const meta = STEP_META[s.name] || { icon: icons.layout, label: s.name?.replace(/_/g, ' ') };
          const sc = STATUS_COLORS[s.status] || STATUS_COLORS.pending;
          const summary = s.output?.summary || s.output_summary || '';

          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="rounded-[14px] p-3 text-center"
              style={{ background: sc.bg, border: `1px solid ${sc.border}`, width: 95, minWidth: 95, maxWidth: 95 }}
            >
              <div className="mb-1.5 flex justify-center" style={{ color: sc.text }}>{meta.icon}</div>
              <div className="text-[11px] font-display font-semibold" style={{ color: sc.text }}>{meta.label}</div>
              <div className="text-[10px] text-doc-text-muted mt-0.5"><span className="metric">{s.duration_ms ?? 0}</span>ms</div>
              {summary && (
                <div className="text-[9px] text-doc-text-muted mt-1 line-clamp-2 leading-relaxed">{summary}</div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Audit badge */}
      {auditPassed !== undefined && (
        <div className="flex justify-center mt-4">
          <span
            className="text-[11px] font-medium rounded-full px-4 py-1.5"
            style={{
              background: auditPassed ? 'rgba(0,180,216,0.10)' : 'rgba(0,212,255,0.10)',
              border: auditPassed ? '1px solid rgba(0,180,216,0.22)' : '1px solid rgba(0,212,255,0.22)',
              color: auditPassed ? 'var(--glow)' : 'var(--ray)',
              fontFamily: 'DM Sans',
            }}
          >
            {auditPassed ? 'Audit Passed -- No Hallucinations Detected' : 'Audit Flagged -- Review Recommended'}
          </span>
        </div>
      )}
    </div>
  );
}

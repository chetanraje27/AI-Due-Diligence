import { motion, AnimatePresence } from 'framer-motion';
import { ChartBarIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import BlockSkeleton from '@/components/ui/BlockSkeleton';
import type { KPI } from '@/types/analysis';
import HUDFrame from '@/components/ui/HUDFrame';

interface Props {
  summary: string;
  chartData: { month: string; revenue: number; growth: number }[];
  kpis: KPI[];
  isLoading: boolean;
  isOpen: boolean;
  onToggle: () => void;
}

export default function AnalyticsSummaryCard({ summary, chartData, kpis, isLoading, isOpen, onToggle }: Props) {
  const coverageKpi = kpis.find(k => k.label === 'Coverage');
  const qualityKpi = kpis.find(k => k.label === 'Data Quality');
  const coverageVal = coverageKpi?.value || '0%';
  const categories = chartData.length;

  return (
    <div className="glass floaty scan-line rounded-[20px] p-[22px] relative overflow-hidden h-full">
      {isLoading ? (
        <BlockSkeleton />
      ) : (
        <>
          <HUDFrame />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ChartBarIcon className="w-[14px] h-[14px]" style={{ color: 'var(--particle)' }} />
              <span className="font-display text-[9px] font-medium uppercase tracking-[0.13em]"
                style={{ color: 'var(--text-deep)', fontFamily: 'DM Sans' }}>
                DD COVERAGE
              </span>
            </div>
            <span className="text-[10px] font-medium rounded-full px-[11px] py-[3px]"
              style={{
                background: parseInt(coverageVal) >= 60 ? 'rgba(0,180,216,0.10)' : 'rgba(255,80,80,0.10)',
                border: `1px solid ${parseInt(coverageVal) >= 60 ? 'rgba(0,180,216,0.25)' : 'rgba(255,80,80,0.25)'}`,
                color: parseInt(coverageVal) >= 60 ? 'var(--glow)' : '#ff6b6b',
                fontFamily: 'DM Sans',
              }}>
              {parseInt(coverageVal) >= 60 ? 'Good' : 'Gaps Found'}
            </span>
          </div>

          <div className="mt-[14px] flex items-baseline gap-2">
            <span className="metric" style={{ fontSize: 38, color: 'var(--text-bright)' }}>
              {coverageVal}
            </span>
            <span style={{ fontSize: 13, color: 'var(--text-abyss)', fontFamily: 'DM Sans' }}>
              coverage · {categories} categories
            </span>
          </div>

          <p className="leading-relaxed mt-2 line-clamp-2"
            style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 13, color: 'var(--text-mid)', lineHeight: 1.55 }}>
            {summary}
          </p>

          <button type="button" onClick={onToggle}
            className="inline-flex items-center gap-[5px] mt-[16px] cursor-pointer"
            style={{ fontFamily: 'DM Sans', fontSize: 10, letterSpacing: '0.08em', color: 'var(--glow)' }}>
            {isOpen ? '[ HIDE DETAILS ]' : '[ VIEW DETAILS ]'}
            <motion.span animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              style={{ display: 'inline-flex', alignItems: 'center' }}>
              <ChevronDownIcon className="w-4 h-4" />
            </motion.span>
          </button>

          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.38, ease: 'easeInOut' }}
                className="overflow-hidden"
                style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(0,180,216,0.14)' }}
              >
                {/* Categories found */}
                <p className="text-[10px] font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-abyss)' }}>
                  Categories Detected
                </p>
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {chartData.map((c, i) => (
                    <span key={i} className="text-[10px] rounded-full px-2.5 py-1 font-medium"
                      style={{ background: 'rgba(0,180,216,0.10)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)' }}>
                      {c.month}
                    </span>
                  ))}
                  {chartData.length === 0 && (
                    <span className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>No categories detected yet</span>
                  )}
                </div>

                {/* KPI cards */}
                <div className="flex gap-2 flex-wrap">
                  {kpis.map((kpi) => (
                    <div key={kpi.label} className="rounded-xl px-3 py-2"
                      style={{ background: 'rgba(0,180,216,0.10)', border: '1px solid rgba(0,180,216,0.18)' }}>
                      <p className="metric text-sm" style={{ color: 'var(--text-bright)' }}>{kpi.value}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{kpi.label}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

import { motion, AnimatePresence } from 'framer-motion';
import { ShieldExclamationIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import RiskGauge from '@/components/charts/RiskGauge';
import BlockSkeleton from '@/components/ui/BlockSkeleton';
import HUDFrame from '@/components/ui/HUDFrame';
import type { RiskCategory } from '@/types/analysis';

interface Props {
  score: number;
  level: string;
  summary: string;
  categories: RiskCategory[];
  isLoading: boolean;
  isOpen: boolean;
  onToggle: () => void;
}

export default function RiskSummaryCard({ score, level, summary, categories, isLoading, isOpen, onToggle }: Props) {
  const summaryTrunc = summary.split(/\s+/).filter(Boolean).slice(0, 12).join(' ');

  const fillByLevel: Record<string, string> = {
    low: 'rgba(0,150,183,0.55)',
    medium: 'rgba(0,180,216,0.80)',
    high: 'var(--ray)',
  };

  return (
    <div className="glass floaty scan-line rounded-[20px] p-[22px] relative overflow-hidden h-full">
      {isLoading ? (
        <BlockSkeleton />
      ) : (
        <>
          <HUDFrame />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldExclamationIcon className="w-[14px] h-[14px]" style={{ color: 'var(--glow)' }} />
              <span
                className="font-display text-[9px] font-medium uppercase tracking-[0.13em]"
                style={{ color: 'var(--text-deep)', fontFamily: 'DM Sans' }}
              >
                RISK FACTOR
              </span>
            </div>
            <span
              className="text-[10px] font-medium rounded-full px-[11px] py-[3px] uppercase"
              style={{
                background: 'rgba(0,180,216,0.10)',
                border: '1px solid rgba(0,180,216,0.25)',
                color: 'var(--ray)',
                fontFamily: 'DM Sans',
              }}
            >
              {level.toUpperCase()} · {score}
            </span>
          </div>

          <div className="mt-[14px]">
            <span className="metric" style={{ fontSize: 38, color: 'var(--text-bright)' }}>
              {score}
            </span>
            <span className="metric" style={{ fontSize: 16, color: 'var(--text-abyss)' }}>
              /100
            </span>
          </div>

          <p
            className="leading-relaxed mt-2 line-clamp-2"
            style={{
              fontFamily: 'DM Sans',
              fontWeight: 300,
              fontSize: 13,
              color: 'var(--text-mid)',
              lineHeight: 1.55,
            }}
          >
            {summaryTrunc}
          </p>

          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-[5px] mt-[16px] cursor-pointer"
            style={{
              fontFamily: 'DM Sans',
              fontSize: 10,
              letterSpacing: '0.08em',
              color: 'var(--glow)',
              transition: 'color 0.15s ease',
            }}
          >
            {isOpen ? '[ HIDE GRAPH ↑ ]' : '[ VIEW GRAPH ↓ ]'}
            <motion.span
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              style={{ display: 'inline-flex', alignItems: 'center' }}
            >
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
                style={{
                  marginTop: 16,
                  paddingTop: 16,
                  borderTop: '1px solid rgba(0,180,216,0.14)',
                }}
              >
                <RiskGauge score={score} />
                <div className="mt-[14px] space-y-[10px]">
                  {categories.map((cat, i) => {
                    const barFill =
                      cat.level === 'low'
                        ? 'rgba(0,150,183,0.55)'
                        : cat.level === 'medium'
                          ? 'rgba(0,180,216,0.80)'
                          : 'var(--ray)';

                    return (
                      <div key={cat.label} className="flex items-center gap-[10px]">
                        <span
                          className="text-xs w-24 flex-shrink-0"
                          style={{ fontFamily: 'DM Sans', fontWeight: 300, color: 'var(--text-mid)' }}
                        >
                          {cat.label}
                        </span>
                        <div
                          className="flex-1 h-[5px] rounded-full"
                          style={{ background: 'rgba(0,78,106,0.30)' }}
                        >
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${cat.value}%` }}
                            transition={{ duration: 0.7, delay: 0.1 * i, ease: 'easeOut' }}
                            className="h-full rounded-full"
                            style={{ background: barFill }}
                          />
                        </div>
                        <span
                          className="metric w-8 text-right"
                          style={{ fontSize: 11, color: 'var(--text-abyss)' }}
                        >
                          {cat.value}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

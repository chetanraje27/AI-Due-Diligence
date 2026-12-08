import { useState } from 'react';
import { apiRunAnalysis } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';
import ReviewBanner from '@/components/ui/ReviewBanner';
import SwotView from './SwotView';
import SentimentView from './SentimentView';
import LegalSentimentView from './LegalSentimentView';

type AnalysisType = 'swot' | 'sentiment' | 'legal-sentiment';

const PRESETS: Array<{ type: AnalysisType; label: string; icon: JSX.Element }> = [
  {
    type: 'swot', label: 'SWOT Analysis',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/></svg>,
  },
  {
    type: 'sentiment', label: 'Sentiment Analysis',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>,
  },
  {
    type: 'legal-sentiment', label: 'Legal Clause Sentiment',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  },
];

export default function AnalysisSection() {
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const [activeType, setActiveType] = useState<AnalysisType | null>(null);
  const [loading, setLoading] = useState<AnalysisType | null>(null);
  const [results, setResults] = useState<Record<string, Record<string, unknown>>>({});
  const [error, setError] = useState('');

  const handleRun = async (type: AnalysisType) => {
    if (!currentProject) return;
    if (results[type]) {
      setActiveType(activeType === type ? null : type);
      return;
    }
    setLoading(type);
    setActiveType(type);
    setError('');
    try {
      const r = await apiRunAnalysis(currentProject.id, type);
      setResults(prev => ({ ...prev, [type]: r.data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Analysis failed');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="mt-8">
      <div className="flex items-center gap-[14px] mb-5">
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
        <span style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 10, letterSpacing: '0.12em', color: 'var(--text-abyss)', textTransform: 'uppercase' }}>
          Deep Analysis
        </span>
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
      </div>

      {/* Preset buttons */}
      <div className="flex gap-2 justify-center flex-wrap mb-5">
        {PRESETS.map((p) => {
          const isActive = activeType === p.type;
          const hasResult = !!results[p.type];
          const isLoading = loading === p.type;
          return (
            <button
              key={p.type}
              onClick={() => handleRun(p.type)}
              disabled={isLoading}
              className="glass pressable rounded-xl px-4 py-2.5 flex items-center gap-2 transition-all"
              style={{
                border: isActive ? '1.5px solid var(--glow)' : '1px solid var(--glass-border)',
                color: isActive ? 'var(--ray)' : hasResult ? 'var(--glow)' : 'var(--text-mid)',
                fontSize: 12,
                fontFamily: 'DM Sans',
                fontWeight: 500,
                boxShadow: isActive ? '0 0 16px rgba(0,180,216,0.12)' : 'none',
                opacity: isLoading ? 0.6 : 1,
              }}
            >
              {p.icon}
              {isLoading ? 'Analyzing...' : p.label}
              {hasResult && !isActive && (
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--glow)' }} />
              )}
            </button>
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <p className="text-center text-[12px] mb-4" style={{ color: '#ff6b6b' }}>{error}</p>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center gap-2 py-8">
          <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
          <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
          <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
        </div>
      )}

      {/* Results */}
      {!loading && activeType && results[activeType] && (
        <div className="max-w-[800px] mx-auto">
          <ReviewBanner storageKey={`analysis-${activeType}-${useAnalysisStore.getState().currentProject?.id}`} />
          {activeType === 'swot' && <SwotView data={results.swot as any} />}
          {activeType === 'sentiment' && <SentimentView data={results.sentiment as any} />}
          {activeType === 'legal-sentiment' && <LegalSentimentView data={results['legal-sentiment'] as any} />}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/analysisStore';
import { apiGetStandards, apiGetUserInsights, apiGenerateInsights, apiDeleteKnowledgeEntry, type KnowledgeEntryInfo } from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'legal', label: 'Legal' },
  { value: 'tax', label: 'Tax' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'general', label: 'General' },
];

const CAT_COLORS: Record<string, string> = {
  legal: 'var(--glow)', tax: 'var(--ray)', commercial: '#48CAE4', general: '#e6b800',
};

type Tab = 'standards' | 'insights';

export default function KnowledgePage() {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<Tab>('standards');
  const [category, setCategory] = useState('');
  const [standards, setStandards] = useState<KnowledgeEntryInfo[]>([]);
  const [insights, setInsights] = useState<KnowledgeEntryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, [tab, category]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'standards') {
        setStandards(await apiGetStandards(category || undefined));
      } else {
        setInsights(await apiGetUserInsights());
      }
    } finally { setLoading(false); }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGenResult('');
    try {
      const r = await apiGenerateInsights();
      setGenResult(r.generated > 0 ? `${r.generated} insights generated` : r.message || 'No insights generated');
      if (r.generated > 0) await loadData();
      setTimeout(() => setGenResult(''), 4000);
    } catch (e) {
      setGenResult(e instanceof Error ? e.message : 'Failed');
    } finally { setGenerating(false); }
  };

  const handleDelete = async (id: string) => {
    await apiDeleteKnowledgeEntry(id);
    setInsights(prev => prev.filter(i => i.id !== id));
  };

  const entries = tab === 'standards' ? standards : insights;

  return (
    <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 md:px-8 h-14">
        <Link to="/projects"><AbyssLogo size="sm" /></Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <Link to="/projects" className="glass pressable rounded-full px-4 py-1.5 text-[12px] font-medium text-doc-text-secondary">
            Projects
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 px-4 md:px-8 pt-6 pb-12">
        <div className="max-w-4xl mx-auto">
          {/* Title */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display font-semibold text-[24px]" style={{ color: 'var(--text-bright)' }}>
                Knowledge Base
              </h2>
              <p className="text-[13px]" style={{ color: 'var(--text-abyss)' }}>
                DD standards, checklists, and AI-generated cross-project insights
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex gap-2">
              {([
                { key: 'standards' as Tab, label: 'DD Standards', count: standards.length },
                { key: 'insights' as Tab, label: 'Your Insights', count: insights.length },
              ]).map(t => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className="pressable rounded-xl px-4 py-2 text-[12px] font-medium shrink-0 active:scale-95"
                  style={{
                    background: tab === t.key ? 'rgba(0,180,216,0.12)' : 'transparent',
                    border: tab === t.key ? '1px solid rgba(0,180,216,0.25)' : '1px solid var(--glass-border)',
                    color: tab === t.key ? 'var(--glow)' : 'var(--text-abyss)',
                  }}>
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'insights' && (
              <button onClick={handleGenerate} disabled={generating}
                className="pressable flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-medium active:scale-95"
                style={{ background: 'var(--glow)', color: 'var(--abyss)', opacity: generating ? 0.5 : 1 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
                {generating ? 'Analyzing...' : 'Generate Insights'}
              </button>
            )}
          </div>

          {genResult && (
            <div className="rounded-xl px-4 py-2.5 mb-4 text-[12px]"
              style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.20)', color: '#4ade80' }}>
              {genResult}
            </div>
          )}

          {/* Category filter for standards */}
          {tab === 'standards' && (
            <div className="flex gap-1.5 mb-4 overflow-x-auto pb-1">
              {CATEGORIES.map(c => (
                <button key={c.value} onClick={() => setCategory(c.value)}
                  className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium shrink-0 active:scale-95"
                  style={{
                    background: category === c.value ? 'rgba(0,180,216,0.12)' : 'transparent',
                    border: category === c.value ? '1px solid rgba(0,180,216,0.25)' : '1px solid transparent',
                    color: category === c.value ? 'var(--glow)' : 'var(--text-abyss)',
                  }}>
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {/* Content */}
          {loading ? (
            <div className="flex gap-2 py-16 justify-center">
              <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
              <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
              <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
            </div>
          ) : entries.length === 0 ? (
            <div className="glass-deep rounded-2xl p-10 text-center" style={{ border: '1px solid var(--glass-border)' }}>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1" className="mx-auto mb-4" style={{ opacity: 0.3 }}>
                <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/>
              </svg>
              <h3 className="text-[15px] font-medium mb-2" style={{ color: 'var(--text-mid)' }}>
                {tab === 'insights' ? 'No Insights Yet' : 'No Standards Found'}
              </h3>
              <p className="text-[12px] max-w-md mx-auto" style={{ color: 'var(--text-abyss)' }}>
                {tab === 'insights'
                  ? 'Click "Generate Insights" to have AI analyze patterns across your projects.'
                  : 'Standards will load automatically.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {entries.map(entry => {
                const isExpanded = expandedId === entry.id;
                const catColor = CAT_COLORS[entry.category] || 'var(--text-abyss)';
                return (
                  <div key={entry.id}
                    className="glass rounded-2xl overflow-hidden transition-all"
                    style={{ border: '1px solid var(--glass-border)' }}>
                    {/* Header — always visible */}
                    <button onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="w-full flex items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-[rgba(0,180,216,0.03)]">
                      {/* Category dot */}
                      <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ background: catColor }} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-medium" style={{ color: 'var(--text-bright)' }}>
                          {entry.title}
                        </p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="text-[9px] font-bold uppercase rounded-full px-2 py-[1px]"
                            style={{ background: `${catColor}15`, color: catColor, border: `1px solid ${catColor}30` }}>
                            {entry.category}
                          </span>
                          {entry.source && (
                            <span className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{entry.source}</span>
                          )}
                          {entry.industry && (
                            <span className="text-[9px] rounded px-1.5 py-[1px]"
                              style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)' }}>
                              {entry.industry}
                            </span>
                          )}
                        </div>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="2"
                        className="shrink-0 mt-1 transition-transform" style={{ transform: isExpanded ? 'rotate(180deg)' : 'none' }}>
                        <path d="M6 9l6 6 6-6"/>
                      </svg>
                    </button>

                    {/* Expanded content */}
                    {isExpanded && (
                      <div className="px-5 pb-4" style={{ borderTop: '1px solid rgba(0,180,216,0.06)' }}>
                        <p className="text-[13px] leading-relaxed pt-3" style={{ color: 'var(--text-mid)', lineHeight: 1.8 }}>
                          {entry.content}
                        </p>
                        {entry.tags && entry.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {entry.tags.map((tag, i) => (
                              <span key={i} className="text-[9px] rounded px-2 py-[2px]"
                                style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)', border: '1px solid rgba(0,180,216,0.10)' }}>
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                        {tab === 'insights' && (
                          <div className="flex items-center justify-between mt-3 pt-2" style={{ borderTop: '1px solid rgba(0,180,216,0.06)' }}>
                            <span className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>
                              {entry.created_at ? new Date(entry.created_at).toLocaleDateString() : ''}
                            </span>
                            <button onClick={() => handleDelete(entry.id)}
                              className="pressable text-[10px] px-2 py-1 rounded hover:bg-[rgba(255,80,80,0.08)]"
                              style={{ color: '#ff6b6b' }}>
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

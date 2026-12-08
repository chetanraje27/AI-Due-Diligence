import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '@/store/analysisStore';
import {
  apiUploadFinancialData, apiListFinancialDatasets, apiGetVarianceAnalysis,
  apiGetFinancialMetrics, apiDeleteFinancialDataset,
  type FinancialDatasetInfo, type VarianceCategory, type FinancialMetric,
} from '@/api/client';

const CATEGORY_LABELS: Record<string, string> = {
  revenue: 'Revenue', cogs: 'Cost of Goods Sold', personnel: 'Personnel Costs',
  depreciation: 'Depreciation', opex: 'Operating Expenses', rent: 'Rent & Premises',
  interest: 'Interest & Financial', tax: 'Taxes', extraordinary: 'Extraordinary',
  fixed_assets: 'Fixed Assets', current_assets: 'Current Assets', bank: 'Bank & Cash',
  equity: 'Equity', liabilities: 'Liabilities', other: 'Other',
};

const CHART_LABELS: Record<string, string> = {
  skr03: 'SKR 03 (German Standard)', skr04: 'SKR 04 (German Standard)', custom: 'Custom', unknown: 'Unknown',
};

const TREND_ICONS: Record<string, { icon: string; color: string }> = {
  increasing: { icon: '↑', color: '#4ade80' },
  decreasing: { icon: '↓', color: '#ff6b6b' },
  fluctuating: { icon: '~', color: '#e6b800' },
  insufficient_data: { icon: '—', color: 'var(--text-abyss)' },
};

type Tab = 'overview' | 'variance' | 'mom' | 'yoy';

export default function FinancePage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const [datasets, setDatasets] = useState<FinancialDatasetInfo[]>([]);
  const [metrics, setMetrics] = useState<FinancialMetric[]>([]);
  const [variance, setVariance] = useState<Record<string, VarianceCategory> | null>(null);
  const [periods, setPeriods] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!project) { navigate('/projects'); return; }
    loadAll();
  }, [project?.id]);

  const loadAll = async () => {
    if (!project) return;
    setLoading(true);
    setLoadError('');
    try {
      const [ds, v, m] = await Promise.all([
        apiListFinancialDatasets(project.id),
        apiGetVarianceAnalysis(project.id).catch(() => ({ status: 'no_data', categories: null, periods: [] as string[] })),
        apiGetFinancialMetrics(project.id).catch(() => ({ status: 'no_data', metrics: [] })),
      ]);
      setDatasets(ds);
      if (v.categories) setVariance(v.categories);
      if (v.periods) setPeriods(v.periods);
      setMetrics(m.metrics || []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load financial data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !project) return;
    setUploading(true);
    setUploadResult('');
    try {
      const r = await apiUploadFinancialData(project.id, file);
      setUploadResult(`Imported ${r.entries_created} entries · ${CHART_LABELS[r.chart_type] || r.chart_type} detected · ${r.periods.length} periods`);
      await loadAll();
      setTimeout(() => setUploadResult(''), 5000);
    } catch (err) {
      setUploadResult(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    await apiDeleteFinancialDataset(id);
    await loadAll();
  };

  const fmt = (n: number, unit?: string) => {
    if (unit === '%') return `${n}%`;
    if (Math.abs(n) >= 1_000_000) return `€${(n / 1_000_000).toFixed(1)}M`;
    if (Math.abs(n) >= 10_000) return `€${(n / 1_000).toFixed(1)}K`;
    if (Math.abs(n) >= 1_000) return `€${(n / 1_000).toFixed(1)}K`;
    return `€${n.toFixed(0)}`;
  };

  const catEntries = variance ? Object.entries(variance).filter(([k]) =>
    ['revenue', 'cogs', 'personnel', 'opex', 'depreciation', 'rent', 'interest', 'tax'].includes(k)
  ) : [];

  const activeCat = selectedCat && variance?.[selectedCat] ? variance[selectedCat] : null;

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display font-semibold text-[20px]" style={{ color: 'var(--text-bright)' }}>Finance</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>
            {datasets.length} dataset{datasets.length !== 1 ? 's' : ''} uploaded
            {periods.length > 0 ? ` · ${periods.length} periods` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <input type="file" ref={fileRef} className="hidden" accept=".xlsx,.xls,.csv,.tsv" onChange={handleUpload} />
          <button onClick={() => fileRef.current?.click()} disabled={uploading}
            className="pressable flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-medium active:scale-95"
            style={{ background: 'var(--glow)', color: 'var(--abyss)', opacity: uploading ? 0.5 : 1 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            {uploading ? 'Importing...' : 'Import Accounting Data'}
          </button>
        </div>
      </div>

      {uploadResult && (
        <div className="rounded-xl px-4 py-2.5 mb-4 text-[12px]"
          style={{ background: uploadResult.includes('failed') ? 'rgba(255,80,80,0.08)' : 'rgba(74,222,128,0.08)',
            border: `1px solid ${uploadResult.includes('failed') ? 'rgba(255,80,80,0.20)' : 'rgba(74,222,128,0.20)'}`,
            color: uploadResult.includes('failed') ? '#ff6b6b' : '#4ade80' }}>
          {uploadResult}
        </div>
      )}

      {loading ? (
        <div className="flex gap-2 py-16 justify-center">
          <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
          <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
          <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
        </div>
      ) : !variance || catEntries.length === 0 ? (
        /* Empty state */
        <div className="glass-deep rounded-2xl p-10 text-center" style={{ border: '1px solid var(--glass-border)' }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1" className="mx-auto mb-4" style={{ opacity: 0.3 }}>
            <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>
          </svg>
          <h3 className="text-[16px] font-medium mb-2" style={{ color: 'var(--text-mid)' }}>No Financial Data</h3>
          <p className="text-[13px] mb-5 max-w-md mx-auto" style={{ color: 'var(--text-abyss)' }}>
            Upload an accounting file (Excel or CSV) with account numbers and period columns. Supports SKR 03 and SKR 04 chart of accounts.
          </p>
          <button onClick={() => fileRef.current?.click()}
            className="pressable rounded-xl px-6 py-3 text-[13px] font-semibold active:scale-95"
            style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
            Import Accounting Data
          </button>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
            {([
              { key: 'overview' as Tab, label: 'Key Metrics' },
              { key: 'variance' as Tab, label: 'Variance Summary' },
              { key: 'mom' as Tab, label: 'Month-over-Month' },
              { key: 'yoy' as Tab, label: 'Year-over-Year' },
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

          {/* ── Key Metrics ── */}
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-6">
                {metrics.map(m => (
                  <div key={m.key} className="glass rounded-xl p-4" style={{ border: '1px solid var(--glass-border)' }}>
                    <p className="text-[22px] font-bold font-mono" style={{ color: m.value > 0 ? 'var(--text-bright)' : '#ff6b6b' }}>
                      {m.unit === '%' ? `${m.value}%` : fmt(m.value)}
                    </p>
                    <p className="text-[10px] mt-1" style={{ color: 'var(--text-abyss)' }}>{m.label}</p>
                  </div>
                ))}
              </div>

              {/* Datasets list */}
              <p className="text-[10px] uppercase tracking-[0.12em] mb-2" style={{ color: 'var(--text-abyss)' }}>Uploaded Datasets</p>
              <div className="space-y-1.5">
                {datasets.map(d => (
                  <div key={d.id} className="glass rounded-xl px-4 py-3 flex items-center gap-3 group" style={{ border: '1px solid var(--glass-border)' }}>
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(74,222,128,0.08)' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium truncate" style={{ color: 'var(--text-bright)' }}>{d.filename}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>
                        {CHART_LABELS[d.chart_type] || d.chart_type} · {d.row_count} rows · {d.date_range || 'N/A'}
                      </p>
                    </div>
                    <button onClick={() => handleDelete(d.id)}
                      className="md:opacity-0 md:group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-[rgba(255,80,80,0.08)]"
                      style={{ color: 'var(--text-abyss)' }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── Variance Summary ── */}
          {tab === 'variance' && (
            <div className="glass rounded-2xl overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
              {/* Table header */}
              <div className="flex items-center gap-3 px-4 py-2.5 text-[10px] uppercase tracking-wide"
                style={{ color: 'var(--text-abyss)', borderBottom: '1px solid rgba(0,180,216,0.08)', background: 'rgba(0,180,216,0.03)' }}>
                <span className="flex-1">Category</span>
                <span className="w-24 text-right hidden sm:block">Total</span>
                <span className="w-20 text-right hidden md:block">Avg/Period</span>
                <span className="w-16 text-right">Trend</span>
                <span className="w-20 text-right hidden sm:block">Anomalies</span>
              </div>
              {catEntries.map(([cat, data], i) => {
                const t = TREND_ICONS[data.trend] || TREND_ICONS.insufficient_data;
                return (
                  <button key={cat} onClick={() => { setSelectedCat(cat); setTab('mom'); }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[rgba(0,180,216,0.04)]"
                    style={{ borderBottom: i < catEntries.length - 1 ? '1px solid rgba(0,180,216,0.08)' : 'none' }}>
                    <span className="flex-1 text-[13px] font-medium" style={{ color: 'var(--text-bright)' }}>
                      {CATEGORY_LABELS[cat] || cat}
                    </span>
                    <span className="w-24 text-right text-[12px] font-mono hidden sm:block" style={{ color: 'var(--text-mid)' }}>
                      {fmt(data.total)}
                    </span>
                    <span className="w-20 text-right text-[12px] font-mono hidden md:block" style={{ color: 'var(--text-abyss)' }}>
                      {fmt(data.avg)}
                    </span>
                    <span className="w-16 text-right text-[13px] font-bold" style={{ color: t.color }}>
                      {t.icon} {data.trend === 'insufficient_data' ? '' : data.trend.slice(0, 3)}
                    </span>
                    <span className="w-20 text-right text-[11px] hidden sm:block" style={{ color: data.anomalies.length > 0 ? '#e6b800' : 'var(--text-abyss)' }}>
                      {data.anomalies.length > 0 ? `${data.anomalies.length} found` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ── MoM Tab ── */}
          {tab === 'mom' && (
            <>
              {/* Category selector */}
              <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
                {catEntries.map(([cat]) => (
                  <button key={cat} onClick={() => setSelectedCat(cat)}
                    className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium shrink-0 active:scale-95"
                    style={{
                      background: selectedCat === cat ? 'rgba(0,180,216,0.12)' : 'transparent',
                      border: selectedCat === cat ? '1px solid rgba(0,180,216,0.25)' : '1px solid transparent',
                      color: selectedCat === cat ? 'var(--glow)' : 'var(--text-abyss)',
                    }}>
                    {CATEGORY_LABELS[cat] || cat}
                  </button>
                ))}
              </div>

              {activeCat && activeCat.mom_changes.length > 0 ? (
                <div className="glass rounded-2xl overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
                  <div className="flex items-center gap-3 px-4 py-2.5 text-[10px] uppercase tracking-wide"
                    style={{ color: 'var(--text-abyss)', borderBottom: '1px solid rgba(0,180,216,0.08)', background: 'rgba(0,180,216,0.03)' }}>
                    <span className="w-24">Period</span>
                    <span className="flex-1 text-right">Previous</span>
                    <span className="flex-1 text-right">Current</span>
                    <span className="flex-1 text-right">Change</span>
                    <span className="w-20 text-right">% Change</span>
                  </div>
                  {activeCat.mom_changes.map((m, i) => {
                    const isAnomaly = Math.abs(m.pct) > 30;
                    return (
                      <div key={i} className="flex items-center gap-3 px-4 py-2.5 text-[12px]"
                        style={{ borderBottom: i < activeCat.mom_changes.length - 1 ? '1px solid rgba(0,180,216,0.06)' : 'none',
                          background: isAnomaly ? 'rgba(230,184,0,0.04)' : 'transparent' }}>
                        <span className="w-24 font-mono text-[11px]" style={{ color: 'var(--text-mid)' }}>{m.to}</span>
                        <span className="flex-1 text-right font-mono" style={{ color: 'var(--text-abyss)' }}>{fmt(m.prev)}</span>
                        <span className="flex-1 text-right font-mono" style={{ color: 'var(--text-mid)' }}>{fmt(m.curr)}</span>
                        <span className="flex-1 text-right font-mono" style={{ color: m.change >= 0 ? '#4ade80' : '#ff6b6b' }}>
                          {m.change >= 0 ? '+' : ''}{fmt(m.change)}
                        </span>
                        <span className="w-20 text-right font-mono font-bold" style={{ color: isAnomaly ? '#e6b800' : m.pct >= 0 ? '#4ade80' : '#ff6b6b' }}>
                          {m.pct >= 0 ? '+' : ''}{m.pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>
                  {selectedCat ? 'No month-over-month data for this category' : 'Select a category above'}
                </p>
              )}
            </>
          )}

          {/* ── YoY Tab ── */}
          {tab === 'yoy' && (
            <>
              <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
                {catEntries.map(([cat]) => (
                  <button key={cat} onClick={() => setSelectedCat(cat)}
                    className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium shrink-0 active:scale-95"
                    style={{
                      background: selectedCat === cat ? 'rgba(0,180,216,0.12)' : 'transparent',
                      border: selectedCat === cat ? '1px solid rgba(0,180,216,0.25)' : '1px solid transparent',
                      color: selectedCat === cat ? 'var(--glow)' : 'var(--text-abyss)',
                    }}>
                    {CATEGORY_LABELS[cat] || cat}
                  </button>
                ))}
              </div>

              {activeCat && activeCat.yoy_changes.length > 0 ? (
                <div className="glass rounded-2xl overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
                  <div className="flex items-center gap-3 px-4 py-2.5 text-[10px] uppercase tracking-wide"
                    style={{ color: 'var(--text-abyss)', borderBottom: '1px solid rgba(0,180,216,0.08)', background: 'rgba(0,180,216,0.03)' }}>
                    <span className="w-24">Period</span>
                    <span className="flex-1 text-right">Previous Year</span>
                    <span className="flex-1 text-right">Current</span>
                    <span className="flex-1 text-right">Change</span>
                    <span className="w-20 text-right">% Change</span>
                  </div>
                  {activeCat.yoy_changes.map((y, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-2.5 text-[12px]"
                      style={{ borderBottom: i < activeCat.yoy_changes.length - 1 ? '1px solid rgba(0,180,216,0.06)' : 'none' }}>
                      <span className="w-24 font-mono text-[11px]" style={{ color: 'var(--text-mid)' }}>{y.period}</span>
                      <span className="flex-1 text-right font-mono" style={{ color: 'var(--text-abyss)' }}>{fmt(y.prev)}</span>
                      <span className="flex-1 text-right font-mono" style={{ color: 'var(--text-mid)' }}>{fmt(y.curr)}</span>
                      <span className="flex-1 text-right font-mono" style={{ color: y.change >= 0 ? '#4ade80' : '#ff6b6b' }}>
                        {y.change >= 0 ? '+' : ''}{fmt(y.change)}
                      </span>
                      <span className="w-20 text-right font-mono font-bold" style={{ color: y.pct >= 0 ? '#4ade80' : '#ff6b6b' }}>
                        {y.pct >= 0 ? '+' : ''}{y.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>
                  {selectedCat ? 'No year-over-year data (need 2+ years of data)' : 'Select a category above'}
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

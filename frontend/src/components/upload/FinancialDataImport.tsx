import { useState, useCallback } from 'react';
import { apiFmpSearch, apiFmpImport, type FmpCompany } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';

export default function FinancialDataImport() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FmpCompany[]>([]);
  const [searching, setSearching] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const loadDocuments = useAnalysisStore((s) => s.loadDocuments);

  const handleSearch = useCallback(async () => {
    if (!query.trim() || query.length < 2) return;
    setSearching(true);
    setError('');
    setResults([]);
    try {
      const r = await apiFmpSearch(query.trim());
      setResults(r);
      if (r.length === 0) setError('No companies found');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  }, [query]);

  const handleImport = useCallback(async (company: FmpCompany) => {
    if (!currentProject) {
      setError('Select a project first');
      return;
    }
    setImporting(company.symbol);
    setError('');
    try {
      const r = await apiFmpImport(currentProject.id, company.symbol, company.name);
      setSuccess(`Imported ${company.name} financials (${(r.size / 1024).toFixed(0)} KB) — ${r.sections.join(', ')}`);
      setResults([]);
      setQuery('');
      loadDocuments();
      setTimeout(() => setSuccess(''), 5000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(null);
    }
  }, [currentProject, loadDocuments]);

  return (
    <div className="w-full max-w-[640px] mx-auto">
      {/* Search bar */}
      <div className="glass flex items-center gap-[10px]" style={{ borderRadius: 999, padding: '10px 12px 10px 20px' }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgba(0,180,216,0.55)" strokeWidth="2" strokeLinecap="round">
          <path d="M3 3h7l2 7-2 7H3l2-7-2-7z"/><path d="M14 3h7l-2 7 2 7h-7l-2-7 2-7z"/>
        </svg>
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setError(''); }}
          onKeyDown={e => e.key === 'Enter' && handleSearch()}
          placeholder="Search company financials (e.g. Tesla, Apple, MSFT)..."
          className="flex-1 bg-transparent outline-none"
          style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 13, color: 'var(--text-bright)' }}
          disabled={searching}
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching || query.length < 2}
          className="glass pressable flex-shrink-0"
          style={{
            borderRadius: 999, padding: '6px 18px',
            fontFamily: 'DM Sans', fontWeight: 500, fontSize: 12,
            color: searching ? 'var(--text-muted)' : 'var(--glow)',
            opacity: query.length < 2 ? 0.4 : 1,
          }}
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="glass rounded-2xl mt-3 overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
          <p className="px-4 pt-3 pb-1 text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-abyss)' }}>
            Select company to import financial data
          </p>
          {results.map((c) => (
            <div
              key={c.symbol}
              className="flex items-center justify-between px-4 py-2.5 hover:bg-[rgba(0,180,216,0.06)] transition-colors cursor-pointer"
              style={{ borderTop: '1px solid rgba(0,180,216,0.08)' }}
              onClick={() => !importing && handleImport(c)}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold" style={{ color: 'var(--text-bright)' }}>{c.symbol}</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>{c.exchange}</span>
                </div>
                <p className="text-[12px] truncate" style={{ color: 'var(--text-mid)' }}>{c.name}</p>
              </div>
              <button
                disabled={importing === c.symbol}
                className="pressable text-[11px] font-medium rounded-full px-3 py-1 flex-shrink-0"
                style={{
                  background: importing === c.symbol ? 'rgba(0,180,216,0.05)' : 'rgba(0,180,216,0.10)',
                  border: '1px solid rgba(0,180,216,0.18)',
                  color: importing === c.symbol ? 'var(--text-muted)' : 'var(--glow)',
                }}
              >
                {importing === c.symbol ? 'Importing...' : 'Import'}
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-[11px] mt-2 ml-5" style={{ color: '#ff6b6b' }}>{error}</p>}
      {success && <p className="text-[11px] mt-2 ml-5" style={{ color: 'var(--glow)' }}>{success}</p>}
    </div>
  );
}

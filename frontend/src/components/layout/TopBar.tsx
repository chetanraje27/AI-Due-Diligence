import { useState, useCallback } from 'react';
import ThemeToggle from '@/components/ui/ThemeToggle';
import { useAuthStore, useAnalysisStore } from '@/store/analysisStore';
import { useNavigate } from 'react-router-dom';
import { apiGetSummary, apiSaveSummary, apiGenerateSummary } from '@/api/client';

interface Props {
  className?: string;
  chatRef?: React.RefObject<HTMLDivElement | null>;
  onMenuToggle?: () => void;
  pageTitle?: string;
}

export default function TopBar({ className = '', chatRef, onMenuToggle, pageTitle }: Props) {
  const { user, logout } = useAuthStore();
  const stats = useAnalysisStore((s) => s.stats);
  const messages = useAnalysisStore((s) => s.messages);
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const navigate = useNavigate();
  const initials = user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'DA';

  // Executive summary for export
  const [summaryText, setSummaryText] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [showSummaryEditor, setShowSummaryEditor] = useState(false);

  // PDF export
  const [exporting, setExporting] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleExport = useCallback(async () => {
    if (messages.length === 0) return;
    setExporting(true);
    setExportProgress('Preparing report...');
    try {
      const { default: jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const M = 14; // margin
      const W = pageW - M * 2; // text width
      let y = 20;

      // Strip non-ASCII for jsPDF compatibility, null-safe
      const clean = (s: unknown) => String(s ?? '').replace(/[^\x20-\x7E]/g, '').trim();

      const checkPage = (need: number = 10) => {
        if (y > 280 - need) { doc.addPage(); y = 20; }
      };

      const writeLines = (text: string, x: number, maxW: number, size = 9.5) => {
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(clean(text), maxW);
        for (const line of lines) {
          checkPage();
          doc.text(line, x, y);
          y += size * 0.48;
        }
      };

      const projectName = currentProject?.name || 'Untitled';
      const roleName = (user?.perspective || user?.role || 'analyst').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

      // ── Header ──
      doc.setFontSize(22); doc.setTextColor(10, 37, 53);
      doc.text('ABYSS', M, y);
      doc.setFontSize(11); doc.setTextColor(100);
      doc.text('AI Due Diligence Report', M + 38, y);
      y += 8;
      doc.setDrawColor(0, 180, 216); doc.setLineWidth(0.5);
      doc.line(M, y, pageW - M, y);
      y += 7;

      doc.setFontSize(9); doc.setTextColor(60);
      doc.text(`Project: ${clean(projectName)}${currentProject?.company_name ? '  |  Company: ' + clean(currentProject.company_name) : ''}${currentProject?.industry ? '  |  Industry: ' + clean(currentProject.industry) : ''}`, M, y);
      y += 5;
      doc.text(`Perspective: ${roleName}  |  Exported: ${new Date().toLocaleString()}  |  Docs: ${stats?.documents ?? 0}  |  Chunks: ${stats?.chunks ?? 0}`, M, y);
      y += 7;
      doc.setDrawColor(210); doc.setLineWidth(0.2);
      doc.line(M, y, pageW - M, y);
      y += 6;

      setExportProgress('Building header...');
      await new Promise(r => setTimeout(r, 100));

      // ── Filter: only successful Q&A pairs ──
      const pairs: Array<{ q: string; a: string; sa?: Record<string, unknown> }> = [];
      for (let i = 0; i < messages.length; i++) {
        const msg = messages[i];
        if (msg.role === 'user') {
          const next = messages[i + 1];
          if (next && next.role === 'assistant' && !next.text.startsWith('Error:') && !next.text.startsWith('Analysis failed')) {
            pairs.push({ q: msg.text, a: next.text, sa: next.graphData as Record<string, unknown> | undefined });
          }
        }
      }

      if (pairs.length === 0) {
        doc.setFontSize(11); doc.setTextColor(80);
        doc.text('No successful analyses to export.', M, y);
      }

      // ── TOC ──
      if (pairs.length > 1) {
        doc.setFontSize(11); doc.setTextColor(10, 37, 53);
        doc.setFont('helvetica', 'bold');
        doc.text('Table of Contents', M, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9); doc.setTextColor(80);
        pairs.forEach((p, i) => {
          checkPage(5);
          doc.text(`${i + 1}. ${clean(p.q).slice(0, 85)}`, M + 2, y);
          y += 4.5;
        });
        y += 4;
        doc.setDrawColor(210); doc.line(M, y, pageW - M, y);
        y += 8;
      }

      // ── Q&A ──
      for (let idx = 0; idx < pairs.length; idx++) {
        const pair = pairs[idx];
        setExportProgress(`Writing Q&A ${idx + 1} of ${pairs.length}...`);
        await new Promise(r => setTimeout(r, 50));

        checkPage(18);
        y += 2;

        // Question bar
        doc.setFillColor(0, 180, 216);
        doc.rect(M, y - 3.5, 2, 5, 'F');
        doc.setFontSize(10.5); doc.setTextColor(10, 37, 53);
        doc.setFont('helvetica', 'bold');
        doc.text(`Q${idx + 1}: ${clean(pair.q)}`, M + 5, y);
        y += 7;
        doc.setFont('helvetica', 'normal');

        // Answer
        doc.setTextColor(40);
        writeLines(pair.a, M + 4, W - 8);
        y += 2;

        const sa = pair.sa;
        if (!sa) { y += 4; return; }

        // Metrics
        const metrics = sa.metrics as Array<{ label: string; value: string }> | undefined;
        if (metrics && metrics.length > 0) {
          checkPage(8);
          doc.setFontSize(8.5); doc.setTextColor(0, 100, 140);
          doc.setFont('helvetica', 'bold');
          doc.text('Key Metrics:', M + 4, y); y += 4;
          doc.setFont('helvetica', 'normal'); doc.setTextColor(50);
          for (const m of metrics.slice(0, 6)) {
            checkPage();
            doc.text(`- ${clean(m.label)}: ${clean(m.value)}`, M + 8, y); y += 4;
          }
        }

        // Confidence bar
        const conf = sa.confidence as number | undefined;
        if (conf != null && conf > 0) {
          checkPage(6);
          doc.setFontSize(8.5); doc.setTextColor(0, 100, 140);
          doc.text(`Confidence: ${conf}%`, M + 4, y);
          doc.setFillColor(230, 235, 240);
          doc.roundedRect(M + 38, y - 2.5, 40, 3, 1, 1, 'F');
          doc.setFillColor(0, 180, 216);
          doc.roundedRect(M + 38, y - 2.5, Math.max(40 * conf / 100, 2), 3, 1, 1, 'F');
          y += 5;
        }

        // Findings
        const findings = sa.findings as Array<{ severity: string; title: string; description: string }> | undefined;
        if (findings && findings.length > 0) {
          y += 2; checkPage(8);
          doc.setFontSize(8.5); doc.setTextColor(0, 100, 140);
          doc.setFont('helvetica', 'bold');
          doc.text(`Findings (${findings.length}):`, M + 4, y); y += 4.5;
          doc.setFont('helvetica', 'normal');
          const sevColors: Record<string, [number, number, number]> = {
            critical: [190, 30, 30], high: [190, 80, 30], medium: [170, 130, 0], low: [0, 100, 140], info: [100, 100, 100]
          };
          for (const f of findings.slice(0, 10)) {
            checkPage(10);
            const sev = (f.severity || 'info').toLowerCase();
            const [r, g, b] = sevColors[sev] || sevColors.info;
            doc.setTextColor(r, g, b); doc.setFont('helvetica', 'bold');
            doc.text(`[${sev.toUpperCase()}]`, M + 8, y);
            const sevW = doc.getTextWidth(`[${sev.toUpperCase()}] `);
            doc.setTextColor(30); doc.setFont('helvetica', 'normal');
            doc.text(clean(f.title), M + 8 + sevW, y);
            y += 4;
            if (f.description) {
              doc.setTextColor(80);
              writeLines(f.description, M + 12, W - 26, 8.5);
            }
            y += 1;
          }
        }

        // Red flags
        const flags = sa.red_flags as Array<{ title: string; description: string }> | undefined;
        if (flags && flags.length > 0) {
          y += 2; checkPage(8);
          doc.setFontSize(8.5); doc.setTextColor(190, 50, 50);
          doc.setFont('helvetica', 'bold');
          doc.text(`Red Flags (${flags.length}):`, M + 4, y); y += 4.5;
          doc.setFont('helvetica', 'normal');
          for (const rf of flags.slice(0, 6)) {
            checkPage(8);
            doc.setTextColor(170, 40, 40);
            doc.text(`>> ${clean(rf.title)}`, M + 8, y); y += 4;
            if (rf.description) {
              doc.setTextColor(80);
              writeLines(rf.description, M + 12, W - 26, 8.5);
            }
          }
        }

        // Recommendations
        const recs = sa.recommendations as string[] | undefined;
        if (recs && recs.length > 0) {
          y += 2; checkPage(8);
          doc.setFontSize(8.5); doc.setTextColor(0, 100, 140);
          doc.setFont('helvetica', 'bold');
          doc.text('Recommendations:', M + 4, y); y += 4.5;
          doc.setFont('helvetica', 'normal'); doc.setTextColor(50);
          for (const r of recs.slice(0, 5)) {
            checkPage();
            doc.text(`> ${clean(r)}`, M + 8, y); y += 4;
          }
        }

        // Separator
        y += 3; checkPage(3);
        doc.setDrawColor(220); doc.setLineWidth(0.15);
        doc.line(M + 4, y, pageW - M - 4, y); y += 6;
      }

      setExportProgress('Finalizing...');
      await new Promise(r => setTimeout(r, 100));

      // ── Footer ──
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(7); doc.setTextColor(160);
        doc.text(`ABYSS AI DD  -  ${clean(projectName)}  -  Page ${i}/${pages}`, pageW / 2, 290, { align: 'center' });
      }

      setExportProgress('Downloading PDF...');
      doc.save(`abyss-${projectName.replace(/\s+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`);
      setExportProgress('Done!');
      await new Promise(r => setTimeout(r, 800));
    } catch (e) {
      // PDF export error handled via UI progress message
      setExportProgress(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
      await new Promise(r => setTimeout(r, 3000));
    } finally {
      setExporting(false);
      setShowExportModal(false);
      setExportProgress('');
    }
  }, [messages, user, currentProject, stats]);

  return (
    <>
    <header
      className={`glass-deep sticky top-0 z-30 px-3 md:px-6 flex items-center justify-between ${className}`}
      style={{ borderBottom: '1px solid var(--glass-border-soft)', minHeight: 48 }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {/* Hamburger — mobile only */}
        {onMenuToggle && (
          <button
            type="button"
            onClick={onMenuToggle}
            className="lg:hidden p-1.5 -ml-1 rounded-lg hover:bg-[rgba(0,180,216,0.10)] active:scale-95 transition-all"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-bright)" strokeWidth="2" strokeLinecap="round">
              <path d="M3 12h18M3 6h18M3 18h18"/>
            </svg>
          </button>
        )}
        <span
          className="font-display font-medium text-sm md:text-base text-doc-text shrink-0"
          style={{ fontFamily: 'DM Sans', fontWeight: 400, color: 'var(--text-bright)' }}
        >
          {pageTitle || 'Analysis'}
        </span>
        {stats && (
          <span className="text-[10px] md:text-[11px] text-doc-text-muted hidden sm:inline truncate">
            {stats.documents} docs · {stats.queries} queries
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
        <ThemeToggle />

        <button
          type="button"
          className="glass pressable rounded-full px-3 md:px-5 py-[5px] md:py-[7px] text-[10px] md:text-xs font-medium text-doc-text-secondary hover:bg-[rgba(0,180,216,0.10)] hidden sm:block"
          onClick={() => navigate('/role')}
        >
          {user?.perspective?.replace(/_/g, ' ') || 'Set perspective'}
        </button>

        {/* Export */}
        <button type="button" onClick={() => setShowExportModal(true)}
          className="glass pressable rounded-full px-3 md:px-5 py-[5px] md:py-[7px] text-[10px] md:text-xs font-medium text-doc-text-secondary hover:bg-[rgba(0,180,216,0.10)]">
          Export
        </button>

        <div className="relative">
          <div
            className="w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center text-[11px] md:text-[13px] font-medium cursor-pointer"
            style={{
              background: 'rgba(0,180,216,0.14)',
              border: '1px solid rgba(0,180,216,0.25)',
              color: 'var(--glow)',
            }}
            onClick={() => setShowLogoutConfirm(v => !v)}
            title="Logout"
          >
            {initials}
          </div>
          {showLogoutConfirm && (
            <div className="absolute right-0 top-11 z-50 glass-deep rounded-xl p-3 w-[180px]"
              style={{ border: '1px solid var(--glass-border)', boxShadow: 'var(--shadow-lift)' }}>
              <p className="text-[12px] mb-2" style={{ color: 'var(--text-mid)' }}>Sign out?</p>
              <div className="flex gap-2">
                <button onClick={() => { logout(); setShowLogoutConfirm(false); }}
                  className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium"
                  style={{ background: 'rgba(255,80,80,0.15)', border: '1px solid rgba(255,80,80,0.25)', color: '#ff6b6b' }}>
                  Sign out
                </button>
                <button onClick={() => setShowLogoutConfirm(false)}
                  className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium"
                  style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid var(--glass-border)', color: 'var(--text-mid)' }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>

    {/* Export modal — outside header to avoid stacking context */}
    {showExportModal && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={() => { if (!exporting) setShowExportModal(false); }}
        >
          <div
            className="glass-deep rounded-2xl p-6 w-[340px]"
            style={{ border: '1px solid var(--glass-border)', boxShadow: 'var(--shadow-lift)' }}
            onClick={e => e.stopPropagation()}
          >
            {!exporting ? (
              <>
                <h3 className="text-[15px] font-semibold mb-1" style={{ color: 'var(--text-bright)' }}>Export</h3>

                {/* Executive Summary Editor */}
                <button onClick={async () => {
                  if (!showSummaryEditor && currentProject) {
                    setSummaryLoading(true);
                    try { const r = await apiGetSummary(currentProject.id); setSummaryText(r.summary || ''); } finally { setSummaryLoading(false); }
                  }
                  setShowSummaryEditor(!showSummaryEditor);
                }}
                  className="w-full text-left text-[11px] mb-3 flex items-center gap-2 pressable rounded-lg px-3 py-2"
                  style={{ background: 'rgba(0,180,216,0.06)', border: '1px solid rgba(0,180,216,0.12)', color: 'var(--glow)' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  {showSummaryEditor ? 'Hide Summary Editor' : 'Edit Executive Summary (included in DOCX)'}
                </button>

                {showSummaryEditor && (
                  <div className="mb-4 rounded-xl p-3" style={{ background: 'rgba(0,78,106,0.10)', border: '1px solid var(--glass-border)' }}>
                    <textarea value={summaryText} onChange={e => setSummaryText(e.target.value)}
                      placeholder="Write or generate an executive summary..."
                      rows={5} className="w-full rounded-lg px-3 py-2 text-[11px] outline-none resize-none mb-2"
                      style={{ background: 'rgba(0,78,106,0.15)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', lineHeight: 1.6 }} />
                    <div className="flex gap-2">
                      <button onClick={async () => {
                        if (!currentProject) return;
                        setSummaryLoading(true);
                        try { await apiSaveSummary(currentProject.id, summaryText); } finally { setSummaryLoading(false); }
                      }} className="pressable rounded-md px-3 py-1 text-[10px] font-medium"
                        style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
                        Save
                      </button>
                      <button onClick={async () => {
                        if (!currentProject) return;
                        setSummaryLoading(true);
                        try { const r = await apiGenerateSummary(currentProject.id); setSummaryText(r.summary); } finally { setSummaryLoading(false); }
                      }} disabled={summaryLoading}
                        className="pressable rounded-md px-3 py-1 text-[10px] font-medium"
                        style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)' }}>
                        {summaryLoading ? '...' : 'AI Generate'}
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[12px] mb-3" style={{ color: 'var(--text-abyss)' }}>Choose what to export:</p>

                <div className="space-y-2 mb-4">
                  {/* Q&A Analysis */}
                  <button onClick={handleExport} disabled={messages.length === 0}
                    className="w-full glass pressable rounded-xl px-4 py-3 text-left flex items-center gap-3 transition-all hover:border-[rgba(0,180,216,0.30)]"
                    style={{ border: '1px solid var(--glass-border)', opacity: messages.length === 0 ? 0.4 : 1 }}>
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(0,180,216,0.10)', color: 'var(--glow)' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                    </div>
                    <div className="flex-1">
                      <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>Q&A Analysis</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>All queries, findings, metrics, and recommendations</p>
                    </div>
                    <span className="text-[9px] font-mono shrink-0" style={{ color: 'var(--text-abyss)' }}>PDF</span>
                  </button>

                  {/* Full DD Report */}
                  {currentProject && (
                    <button onClick={async () => {
                      setExporting(true); setExportProgress('Generating report...');
                      try {
                        const base = (import.meta as any).env?.VITE_API_URL ?? '/api';
                        const token = localStorage.getItem('aidd_token');
                        const res = await fetch(`${base}/export/${currentProject.id}/docx`, { headers: token ? { 'Authorization': `Bearer ${token}` } : {} });
                        if (!res.ok) throw new Error('Export failed');
                        setExportProgress('Downloading...');
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a'); a.href = url;
                        a.download = `abyss-${currentProject.name.replace(/\s+/g, '-').toLowerCase()}-dd-report.docx`;
                        a.click(); URL.revokeObjectURL(url);
                        setExportProgress('Done!'); await new Promise(r => setTimeout(r, 800));
                      } catch (e) { setExportProgress(`Failed: ${e instanceof Error ? e.message : 'Error'}`); await new Promise(r => setTimeout(r, 2000)); }
                      finally { setExporting(false); setShowExportModal(false); setExportProgress(''); }
                    }}
                      className="w-full glass pressable rounded-xl px-4 py-3 text-left flex items-center gap-3 transition-all hover:border-[rgba(0,180,216,0.30)]"
                      style={{ border: '1px solid var(--glass-border)' }}>
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(0,180,216,0.10)', color: 'var(--ray)' }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                      </div>
                      <div className="flex-1">
                        <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>Full DD Report</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Request list, DD test results, Q&A summary</p>
                      </div>
                      <span className="text-[9px] font-mono shrink-0" style={{ color: 'var(--text-abyss)' }}>DOCX</span>
                    </button>
                  )}

                  {/* Request List + Data */}
                  {currentProject && (
                    <button onClick={async () => {
                      setExporting(true); setExportProgress('Generating spreadsheet...');
                      try {
                        const base = (import.meta as any).env?.VITE_API_URL ?? '/api';
                        const token = localStorage.getItem('aidd_token');
                        const res = await fetch(`${base}/export/${currentProject.id}/xlsx`, { headers: token ? { 'Authorization': `Bearer ${token}` } : {} });
                        if (!res.ok) throw new Error('Export failed');
                        setExportProgress('Downloading...');
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a'); a.href = url;
                        a.download = `abyss-${currentProject.name.replace(/\s+/g, '-').toLowerCase()}-data.xlsx`;
                        a.click(); URL.revokeObjectURL(url);
                        setExportProgress('Done!'); await new Promise(r => setTimeout(r, 800));
                      } catch (e) { setExportProgress(`Failed: ${e instanceof Error ? e.message : 'Error'}`); await new Promise(r => setTimeout(r, 2000)); }
                      finally { setExporting(false); setShowExportModal(false); setExportProgress(''); }
                    }}
                      className="w-full glass pressable rounded-xl px-4 py-3 text-left flex items-center gap-3 transition-all hover:border-[rgba(0,180,216,0.30)]"
                      style={{ border: '1px solid var(--glass-border)' }}>
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(74,222,128,0.10)', color: '#4ade80' }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
                      </div>
                      <div className="flex-1">
                        <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>Request List & Test Data</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Workstream sheets with status, scores, and findings</p>
                      </div>
                      <span className="text-[9px] font-mono shrink-0" style={{ color: 'var(--text-abyss)' }}>XLSX</span>
                    </button>
                  )}
                </div>

                <button onClick={() => setShowExportModal(false)}
                  className="w-full text-center text-[11px] py-1" style={{ color: 'var(--text-abyss)' }}>Cancel</button>
              </>
            ) : (
              <div className="text-center py-4">
                <div className="flex items-center justify-center gap-2 mb-3">
                  <div className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
                  <div className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
                  <div className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
                </div>
                <p className="text-[13px] font-medium" style={{ color: 'var(--text-bright)' }}>{exportProgress}</p>
                <div className="mt-3 h-[3px] rounded-full overflow-hidden" style={{ background: 'rgba(0,180,216,0.12)' }}>
                  <div className="h-full rounded-full" style={{
                    background: 'linear-gradient(90deg, var(--glow), var(--ray))',
                    width: exportProgress.includes('Done') ? '100%' : exportProgress.includes('Download') ? '80%' : '40%',
                    transition: 'width 0.4s ease',
                  }} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

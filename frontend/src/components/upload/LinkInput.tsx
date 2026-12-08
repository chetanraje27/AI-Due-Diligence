import { useState } from 'react';
import { LinkIcon } from '@heroicons/react/20/solid';
import { apiUploadUrl } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';

export default function LinkInput() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const loadDocuments = useAnalysisStore((s) => s.loadDocuments);

  const handleAttach = async () => {
    if (!url.trim()) return;
    if (!currentProject) {
      setError('Select a project first');
      return;
    }

    // Basic URL validation
    try {
      new URL(url);
    } catch {
      setError('Enter a valid URL');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const r = await apiUploadUrl(currentProject.id, url.trim());
      setSuccess(`Attached: ${r.filename} (${(r.size / 1024).toFixed(0)} KB) — processing...`);
      setUrl('');
      loadDocuments();
      setTimeout(() => setSuccess(''), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch URL');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[640px] mx-auto">
      <div
        className="glass flex items-center gap-[10px]"
        style={{ borderRadius: 999, padding: '10px 12px 10px 20px' }}
      >
        <LinkIcon className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(0,180,216,0.55)' }} />
        <input
          type="url"
          value={url}
          onChange={(e) => { setUrl(e.target.value); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && handleAttach()}
          placeholder="Paste a document URL or web link..."
          className="flex-1 bg-transparent outline-none"
          style={{
            fontFamily: 'DM Sans',
            fontWeight: 300,
            fontSize: 13,
            color: 'var(--text-bright)',
          }}
          disabled={loading}
        />
        <button
          type="button"
          onClick={handleAttach}
          disabled={loading || !url.trim()}
          className="glass pressable flex-shrink-0"
          style={{
            borderRadius: 999,
            padding: '6px 18px',
            fontFamily: 'DM Sans',
            fontWeight: 500,
            fontSize: 12,
            color: loading ? 'var(--text-muted)' : 'var(--glow)',
            opacity: !url.trim() ? 0.4 : 1,
          }}
        >
          {loading ? 'Fetching...' : 'Attach'}
        </button>
      </div>
      {error && (
        <p className="text-[11px] mt-2 ml-5" style={{ color: '#ff6b6b' }}>{error}</p>
      )}
      {success && (
        <p className="text-[11px] mt-2 ml-5" style={{ color: 'var(--glow)' }}>{success}</p>
      )}
    </div>
  );
}

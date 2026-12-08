import { useState, useEffect } from 'react';
import { apiReviewQuery } from '@/api/client';

interface Props {
  /** Backend ID to call review API — pass queryId for Q&A */
  queryId?: string | null;
  /** Unique key for localStorage persistence (for non-query reviews) */
  storageKey?: string;
  /** Initial status */
  initialStatus?: string;
  /** Called when status changes */
  onStatusChange?: (status: string) => void;
}

export default function ReviewBanner({ queryId, storageKey, initialStatus = 'pending_review', onStatusChange }: Props) {
  // Load persisted status from localStorage if storageKey provided
  const [status, setStatus] = useState(() => {
    if (queryId && initialStatus !== 'pending_review') return initialStatus;
    if (storageKey) {
      const saved = localStorage.getItem(`review_${storageKey}`);
      if (saved) return saved;
    }
    return initialStatus;
  });
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [loading, setLoading] = useState(false);

  // Sync initialStatus changes (e.g. when query data loads)
  useEffect(() => {
    if (initialStatus && initialStatus !== 'pending_review') {
      setStatus(initialStatus);
    }
  }, [initialStatus]);

  const handleAction = async (action: 'approve' | 'reject' | 'edit', edited?: string) => {
    setLoading(true);
    try {
      if (queryId) {
        await apiReviewQuery(queryId, action, edited);
      }
      const newStatus = action === 'edit' ? 'edited' : action === 'approve' ? 'approved' : 'rejected';
      setStatus(newStatus);
      // Persist to localStorage
      if (storageKey) {
        localStorage.setItem(`review_${storageKey}`, newStatus);
      }
      onStatusChange?.(newStatus);
    } finally {
      setLoading(false);
      setEditing(false);
    }
  };

  if (status === 'approved') {
    return (
      <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 mt-2 inline-flex" style={{ background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.15)' }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        <span className="text-[10px] font-medium" style={{ color: '#4ade80' }}>Approved</span>
      </div>
    );
  }

  if (status === 'edited') {
    return (
      <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 mt-2 inline-flex" style={{ background: 'rgba(0,180,216,0.06)', border: '1px solid rgba(0,180,216,0.15)' }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        <span className="text-[10px] font-medium" style={{ color: 'var(--glow)' }}>Edited & Approved</span>
      </div>
    );
  }

  if (status === 'rejected') {
    return (
      <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 mt-2 inline-flex" style={{ background: 'rgba(255,80,80,0.06)', border: '1px solid rgba(255,80,80,0.15)' }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ff6b6b" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
        <span className="text-[10px] font-medium" style={{ color: '#ff6b6b' }}>Rejected</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl px-3 py-2.5 mt-2" style={{ background: 'rgba(230,184,0,0.06)', border: '1px solid rgba(230,184,0,0.16)' }}>
      <div className="flex items-center gap-2 mb-2">
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#e6b800' }} />
        <span className="text-[10px] font-semibold" style={{ color: '#e6b800' }}>Pending Review</span>
        <span className="text-[9px]" style={{ color: 'var(--text-abyss)' }}>AI-generated — requires approval</span>
      </div>
      {!editing ? (
        <div className="flex gap-1.5">
          <button onClick={() => handleAction('approve')} disabled={loading}
            className="pressable rounded-md px-2.5 py-1 text-[10px] font-medium"
            style={{ background: 'rgba(74,222,128,0.10)', border: '1px solid rgba(74,222,128,0.22)', color: '#4ade80' }}>
            {loading ? '...' : 'Approve'}
          </button>
          <button onClick={() => setEditing(true)}
            className="pressable rounded-md px-2.5 py-1 text-[10px] font-medium"
            style={{ background: 'rgba(0,180,216,0.06)', border: '1px solid rgba(0,180,216,0.16)', color: 'var(--glow)' }}>
            Edit
          </button>
          <button onClick={() => handleAction('reject')} disabled={loading}
            className="pressable rounded-md px-2.5 py-1 text-[10px] font-medium"
            style={{ background: 'rgba(255,80,80,0.06)', border: '1px solid rgba(255,80,80,0.16)', color: '#ff6b6b' }}>
            Reject
          </button>
        </div>
      ) : (
        <div>
          <textarea value={editText} onChange={e => setEditText(e.target.value)} rows={2}
            placeholder="Edit the AI output..."
            className="w-full rounded-lg px-3 py-2 text-[11px] outline-none resize-none mb-2 bg-transparent"
            style={{ border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} />
          <div className="flex gap-1.5">
            <button onClick={() => handleAction('edit', editText)} disabled={loading}
              className="pressable rounded-md px-2.5 py-1 text-[10px] font-medium"
              style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
              Save & Approve
            </button>
            <button onClick={() => setEditing(false)} className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

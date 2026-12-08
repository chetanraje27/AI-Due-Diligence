import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiGetAuditTrail, type AuditLogEntry } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';

const ACTION_ICON: Record<string, string> = {
  POST: '#4ade80', PUT: '#e6b800', DELETE: '#ff6b6b', GET: 'var(--glow)',
};

export default function AuditTrailPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!project) { navigate('/projects'); return; }
    setLoading(true);
    apiGetAuditTrail(project.id, 100).then(setLogs).finally(() => setLoading(false));
  }, [project?.id]);

  const formatAction = (action: string) => {
    const [method, ...pathParts] = action.split(' ');
    const path = pathParts.join(' ').replace('/api/', '');
    return { method, path };
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="font-display font-semibold text-[20px] mb-1" style={{ color: 'var(--text-bright)' }}>Activity Log</h2>
      <p className="text-[12px] mb-6" style={{ color: 'var(--text-abyss)' }}>
        All actions tracked — who did what, when. {logs.length} entries.
      </p>

      {loading ? (
        <div className="flex justify-center py-12 gap-2">
          <span className="w-[5px] h-[5px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
          <span className="w-[5px] h-[5px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
          <span className="w-[5px] h-[5px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
        </div>
      ) : (
        <div className="space-y-1">
          {logs.map(log => {
            const { method, path } = formatAction(log.action);
            const color = ACTION_ICON[method] || 'var(--text-abyss)';
            return (
              <div key={log.id} className="glass rounded-xl px-4 py-2.5 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)' }}>
                <span className="text-[8px] font-bold uppercase rounded px-1.5 py-[2px] shrink-0 font-mono"
                  style={{ background: `${color}12`, color, border: `1px solid ${color}25` }}>
                  {method}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-mono truncate" style={{ color: 'var(--text-mid)' }}>{path}</p>
                </div>
                <span className="text-[11px] shrink-0" style={{ color: 'var(--text-bright)' }}>{log.user_name}</span>
                <span className="text-[9px] shrink-0" style={{ color: 'var(--text-abyss)' }}>{formatTime(log.created_at)}</span>
              </div>
            );
          })}
          {logs.length === 0 && (
            <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>No activity recorded yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

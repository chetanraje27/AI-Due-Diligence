import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiGetTeam, apiRemoveTeamMember, apiSendInvite, apiGetProjectInvites, apiGetAuditTrail, apiGetVDRSettings, apiUpdateVDRSettings, type TeamMember, type ProjectInvite, type AuditLogEntry, type VDRSettings } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';

const ROLE_LABEL: Record<string, { label: string; color: string }> = {
  admin: { label: 'Admin', color: '#e6b800' },
  buy_side_legal: { label: 'Buy Side — Legal', color: 'var(--glow)' },
  buy_side_tax: { label: 'Buy Side — Tax', color: 'var(--ray)' },
  buy_side_commercial: { label: 'Buy Side — Commercial', color: '#48CAE4' },
  sell_side: { label: 'Sell Side', color: '#4ade80' },
};

const INVITE_ROLES = [
  { value: 'buy_side_legal', label: 'Buy Side — Legal' },
  { value: 'buy_side_tax', label: 'Buy Side — Tax' },
  { value: 'buy_side_commercial', label: 'Buy Side — Commercial' },
  { value: 'sell_side', label: 'Sell Side' },
  { value: 'admin', label: 'Admin' },
];

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  pending: { bg: 'rgba(230,184,0,0.10)', color: '#e6b800' },
  accepted: { bg: 'rgba(74,222,128,0.10)', color: '#4ade80' },
  declined: { bg: 'rgba(255,80,80,0.10)', color: '#ff6b6b' },
};

export default function TeamPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<ProjectInvite[]>([]);
  const [activity, setActivity] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState('buy_side_legal');
  const [invMessage, setInvMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState('');
  const [vdrSettings, setVdrSettings] = useState<VDRSettings>({ watermark_enabled: true, download_enabled: true, download_roles: [] });
  const [showVDR, setShowVDR] = useState(false);

  useEffect(() => {
    if (!project) { navigate('/projects'); return; }
    Promise.all([
      apiGetTeam(project.id).then(setMembers),
      apiGetProjectInvites(project.id).then(setInvites).catch(() => {}),
      apiGetAuditTrail(project.id, 20).then(setActivity).catch(() => {}),
      apiGetVDRSettings(project.id).then(setVdrSettings).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [project?.id]);

  const handleVDRUpdate = async (updates: Partial<VDRSettings>) => {
    if (!project) return;
    const newSettings = { ...vdrSettings, ...updates };
    setVdrSettings(newSettings);
    await apiUpdateVDRSettings(project.id, updates);
  };

  const handleRemove = async (memberId: string) => {
    if (!project) return;
    await apiRemoveTeamMember(project.id, memberId);
    setMembers(m => m.filter(x => x.id !== memberId));
  };

  const handleSendInvite = async () => {
    if (!project || !invEmail.trim()) return;
    setSending(true);
    setSendResult('');
    try {
      await apiSendInvite(project.id, invEmail.trim(), invRole, invMessage || undefined);
      setSendResult('Invitation sent!');
      setInvEmail('');
      setInvMessage('');
      // Refresh invites
      apiGetProjectInvites(project.id).then(setInvites).catch(() => {});
      setTimeout(() => setSendResult(''), 3000);
    } catch (e) {
      setSendResult(e instanceof Error ? e.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const buySide = members.filter(m => m.role.startsWith('buy_side'));
  const sellSide = members.filter(m => m.role === 'sell_side');
  const admins = members.filter(m => m.role === 'admin');
  const pendingInvites = invites.filter(i => i.status === 'pending');

  const inputStyle = { background: 'rgba(22,28,36,0.80)', border: '1px solid var(--glass-border)', color: 'var(--text-bright)' };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-semibold text-[20px]" style={{ color: 'var(--text-bright)' }}>Team</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>
            {members.length} member{members.length !== 1 ? 's' : ''}{pendingInvites.length > 0 ? ` · ${pendingInvites.length} pending` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setShowVDR(!showVDR); setShowInvite(false); }}
            className="pressable flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium active:scale-95"
            style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            <span className="hidden sm:inline">Security</span>
          </button>
          <button onClick={() => { setShowInvite(!showInvite); setShowVDR(false); }}
            className="pressable flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-medium active:scale-95"
            style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>
            </svg>
            Invite
          </button>
        </div>
      </div>

      {/* Invite form */}
      {showInvite && (
        <div className="glass-deep rounded-2xl p-5 mb-5" style={{ border: '1px solid var(--glass-border)' }}>
          <p className="text-[13px] font-medium mb-3" style={{ color: 'var(--text-bright)' }}>Send Invitation</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <input value={invEmail} onChange={e => setInvEmail(e.target.value)}
              placeholder="Email address" type="email"
              className="rounded-xl px-4 py-2.5 text-sm outline-none placeholder:text-doc-text-muted"
              style={inputStyle} />
            <select value={invRole} onChange={e => setInvRole(e.target.value)}
              className="rounded-xl px-4 py-2.5 text-sm outline-none"
              style={inputStyle}>
              {INVITE_ROLES.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <input value={invMessage} onChange={e => setInvMessage(e.target.value)}
            placeholder="Personal message (optional)"
            className="w-full rounded-xl px-4 py-2.5 text-sm outline-none placeholder:text-doc-text-muted mb-3"
            style={inputStyle} />
          <div className="flex items-center gap-3">
            <button onClick={handleSendInvite} disabled={sending || !invEmail.trim()}
              className="pressable rounded-xl px-5 py-2 text-[13px] font-medium disabled:opacity-50"
              style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
              {sending ? 'Sending...' : 'Send Invite'}
            </button>
            {sendResult && (
              <span className="text-[12px]" style={{ color: sendResult.includes('sent') ? '#4ade80' : '#ff6b6b' }}>
                {sendResult}
              </span>
            )}
          </div>
        </div>
      )}

      {/* VDR Security Settings */}
      {showVDR && (
        <div className="glass-deep rounded-2xl p-5 mb-5" style={{ border: '1px solid var(--glass-border)' }}>
          <p className="text-[13px] font-medium mb-4" style={{ color: 'var(--text-bright)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5" className="inline mr-2" style={{ marginTop: -2 }}>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            VDR Security Settings
          </p>

          {/* Watermark toggle */}
          <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid rgba(0,180,216,0.08)' }}>
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--text-mid)' }}>Document Watermarks</p>
              <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Overlay username + date on document viewer</p>
            </div>
            <button onClick={() => handleVDRUpdate({ watermark_enabled: !vdrSettings.watermark_enabled })}
              className="pressable w-10 h-5 rounded-full relative transition-colors"
              style={{ background: vdrSettings.watermark_enabled ? 'var(--glow)' : 'rgba(0,180,216,0.15)' }}>
              <div className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                style={{ background: '#fff', left: vdrSettings.watermark_enabled ? 22 : 2 }} />
            </button>
          </div>

          {/* Download toggle */}
          <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid rgba(0,180,216,0.08)' }}>
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--text-mid)' }}>Allow Downloads & Exports</p>
              <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Enable DOCX/XLSX/PDF export for team members</p>
            </div>
            <button onClick={() => handleVDRUpdate({ download_enabled: !vdrSettings.download_enabled })}
              className="pressable w-10 h-5 rounded-full relative transition-colors"
              style={{ background: vdrSettings.download_enabled ? 'var(--glow)' : 'rgba(0,180,216,0.15)' }}>
              <div className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                style={{ background: '#fff', left: vdrSettings.download_enabled ? 22 : 2 }} />
            </button>
          </div>

          {/* Download role restriction */}
          {vdrSettings.download_enabled && (
            <div className="py-3">
              <p className="text-[12px] font-medium mb-1" style={{ color: 'var(--text-mid)' }}>Restrict Downloads To</p>
              <p className="text-[10px] mb-3" style={{ color: 'var(--text-abyss)' }}>Leave all unchecked to allow everyone</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: 'admin', label: 'Admin' },
                  { value: 'buy_side_legal', label: 'Buy Legal' },
                  { value: 'buy_side_tax', label: 'Buy Tax' },
                  { value: 'buy_side_commercial', label: 'Buy Commercial' },
                  { value: 'sell_side', label: 'Sell Side' },
                ].map(r => {
                  const checked = vdrSettings.download_roles.includes(r.value);
                  return (
                    <button key={r.value}
                      onClick={() => {
                        const newRoles = checked
                          ? vdrSettings.download_roles.filter(x => x !== r.value)
                          : [...vdrSettings.download_roles, r.value];
                        handleVDRUpdate({ download_roles: newRoles });
                      }}
                      className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium active:scale-95"
                      style={{
                        background: checked ? 'rgba(0,180,216,0.12)' : 'transparent',
                        border: checked ? '1px solid rgba(0,180,216,0.30)' : '1px solid var(--glass-border)',
                        color: checked ? 'var(--glow)' : 'var(--text-abyss)',
                      }}>
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pending invites */}
      {pendingInvites.length > 0 && (
        <div className="mb-5">
          <p className="text-[10px] uppercase tracking-[0.12em] mb-2" style={{ color: 'var(--text-abyss)' }}>Pending Invitations</p>
          <div className="space-y-1.5">
            {pendingInvites.map(inv => {
              const rl = ROLE_LABEL[inv.role] || { label: inv.role, color: 'var(--text-mid)' };
              const st = STATUS_STYLE[inv.status || 'pending'];
              return (
                <div key={inv.id} className="glass rounded-xl px-4 py-2.5 flex items-center gap-3"
                  style={{ border: '1px solid var(--glass-border)' }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] shrink-0"
                    style={{ background: 'rgba(230,184,0,0.10)', color: '#e6b800' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[12px]" style={{ color: 'var(--text-bright)' }}>{inv.email}</span>
                  </div>
                  <span className="text-[9px] font-bold uppercase rounded-full px-2 py-[2px] shrink-0"
                    style={{ background: `${rl.color}12`, color: rl.color, border: `1px solid ${rl.color}25` }}>
                    {rl.label}
                  </span>
                  <span className="text-[9px] rounded-full px-2 py-[2px] shrink-0"
                    style={{ background: st.bg, color: st.color }}>
                    Pending
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex gap-2 py-8 justify-center">
          <span className="w-[5px] h-[5px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
          <span className="w-[5px] h-[5px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
          <span className="w-[5px] h-[5px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
        </div>
      ) : (
        <div className="space-y-6">
          {[
            { title: 'Admins', list: admins },
            { title: 'Buy Side', list: buySide },
            { title: 'Sell Side', list: sellSide },
          ].map(group => group.list.length > 0 && (
            <div key={group.title}>
              <p className="text-[10px] uppercase tracking-[0.12em] mb-2" style={{ color: 'var(--text-abyss)' }}>{group.title}</p>
              <div className="space-y-1.5">
                {group.list.map(m => {
                  const rl = ROLE_LABEL[m.role] || { label: m.role, color: 'var(--text-mid)' };
                  return (
                    <div key={m.id} className="glass rounded-xl px-4 py-3 flex items-center gap-3 group"
                      style={{ border: '1px solid var(--glass-border)' }}>
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                        style={{ background: 'rgba(0,180,216,0.10)', color: 'var(--glow)' }}>
                        {m.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-[13px] font-medium" style={{ color: 'var(--text-bright)' }}>{m.name}</span>
                        <p className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>{m.email}</p>
                      </div>
                      <span className="text-[9px] font-bold uppercase rounded-full px-2 py-[2px] shrink-0"
                        style={{ background: `${rl.color}12`, color: rl.color, border: `1px solid ${rl.color}25` }}>
                        {rl.label}
                      </span>
                      {m.role !== 'admin' && (
                        <button onClick={() => handleRemove(m.id)}
                          className="md:opacity-0 md:group-hover:opacity-100 transition-opacity pressable p-1 rounded"
                          style={{ color: '#ff6b6b' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {members.length === 0 && (
            <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>
              No team members yet. Send invitations to add people.
            </p>
          )}
        </div>
      )}

      {/* Team Activity Feed */}
      {activity.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center gap-3 mb-3">
            <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.20),transparent)' }} />
            <span className="text-[10px] uppercase tracking-[0.12em] shrink-0" style={{ color: 'var(--text-abyss)' }}>Team Activity</span>
            <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.20),transparent)' }} />
          </div>
          <div className="space-y-1">
            {activity.map(log => {
              const initials = log.user_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
              const time = formatTimeAgo(log.created_at);
              const actionIcon = getActionIcon(log.action);
              return (
                <div key={log.id} className="flex items-start gap-3 rounded-xl px-4 py-2.5 hover:bg-[rgba(0,180,216,0.03)] transition-colors">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 mt-0.5"
                    style={{ background: 'rgba(0,180,216,0.10)', color: 'var(--glow)' }}>
                    {initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                      <span style={{ color: 'var(--text-bright)', fontWeight: 500 }}>{log.user_name}</span>
                      {' '}{log.action.toLowerCase()}
                    </p>
                    <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{time}</p>
                  </div>
                  <span className="text-[14px] shrink-0 mt-1" style={{ opacity: 0.5 }}>{actionIcon}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function getActionIcon(action: string): string {
  const a = action.toLowerCase();
  if (a.includes('upload')) return '📄';
  if (a.includes('query') || a.includes('submitted')) return '💬';
  if (a.includes('audit') || a.includes('dd test') || a.includes('ran')) return '🔍';
  if (a.includes('planning')) return '📋';
  if (a.includes('created project')) return '🆕';
  if (a.includes('joined')) return '👤';
  if (a.includes('export')) return '📥';
  if (a.includes('request') || a.includes('import')) return '📝';
  if (a.includes('deleted')) return '🗑️';
  if (a.includes('folder')) return '📁';
  if (a.includes('viewed')) return '👁️';
  return '•';
}

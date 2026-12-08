import { useState, useRef } from 'react';
import { PaperClipIcon, ArrowUpIcon } from '@heroicons/react/20/solid';
import { useAnalysisStore } from '@/store/analysisStore';

export default function ChatInput() {
  const [text, setText] = useState('');
  const sendMessage = useAnalysisStore((s) => s.sendMessage);
  const isChatLoading = useAnalysisStore((s) => s.isChatLoading);
  const addRealFiles = useAnalysisStore((s) => s.addRealFiles);
  const fileRef = useRef<HTMLInputElement>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || isChatLoading) return;
    sendMessage(trimmed);
    setText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addRealFiles(Array.from(e.target.files));
    }
  };

  return (
    <div className="sticky bottom-6 z-20">
      <div
        className="glass-bright flex items-center gap-[10px]"
        style={{
          borderRadius: 999,
          padding: '10px 12px 10px 20px',
          boxShadow: '0 0 32px rgba(0,180,216,0.14), 0 16px 48px rgba(0,0,0,0.60)',
          border: '1px solid rgba(0,180,216,0.28)',
        }}
      >
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="transition-colors"
          style={{ color: 'var(--text-abyss)' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--glow)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-abyss)'; }}
        >
          <PaperClipIcon className="w-[18px] h-[18px]" />
        </button>
        <input ref={fileRef} type="file" multiple className="hidden" onChange={handleAttach} />
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          onInput={(e) => {
            const el = e.currentTarget;
            el.style.height = 'auto';
            const next = Math.min(el.scrollHeight, 4 * 24);
            el.style.height = `${next}px`;
          }}
          placeholder="Send a query to the deep..."
          rows={1}
          className="flex-1 bg-transparent outline-none resize-none overflow-hidden"
          style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 14, color: 'var(--text-bright)' }}
          disabled={isChatLoading}
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isChatLoading || !text.trim()}
          className="pressable rounded-full w-9 h-9 flex items-center justify-center flex-shrink-0 disabled:opacity-40"
          style={{
            background: 'var(--glow)',
            color: 'var(--abyss)',
            boxShadow: '0 0 18px rgba(0,180,216,0.55)',
            transition: 'all 0.22s cubic-bezier(0.34,1.56,0.64,1)',
          }}
        >
          <ArrowUpIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

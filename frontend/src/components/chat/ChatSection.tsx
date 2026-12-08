import { useEffect, useRef, useState } from 'react';
import { useAnalysisStore } from '@/store/analysisStore';
import { apiGetSuggestions } from '@/api/client';
import ChatMessageComp from './ChatMessage';
import ChatInput from './ChatInput';

export default function ChatSection() {
  const messages = useAnalysisStore((s) => s.messages);
  const isChatLoading = useAnalysisStore((s) => s.isChatLoading);
  const sendMessage = useAnalysisStore((s) => s.sendMessage);
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isChatLoading]);

  // Load suggestions when project changes and no messages
  useEffect(() => {
    if (!currentProject || messages.length > 0) return;
    setLoadingSuggestions(true);
    apiGetSuggestions(currentProject.id)
      .then(r => setSuggestions(r.suggestions || []))
      .catch(() => setSuggestions([]))
      .finally(() => setLoadingSuggestions(false));
  }, [currentProject?.id, messages.length]);

  const handleSuggestion = (q: string) => {
    sendMessage(q);
    setSuggestions([]);
  };

  return (
    <div>
      {/* Divider */}
      <div className="flex items-center gap-[14px] mt-9 mb-7 max-w-[700px] mx-auto">
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
        <span
          className="whitespace-nowrap"
          style={{
            fontFamily: 'DM Sans',
            fontWeight: 300,
            fontSize: 10,
            letterSpacing: '0.12em',
            color: 'var(--text-abyss)',
            textTransform: 'uppercase',
          }}
        >
          SURFACE QUERIES
        </span>
        <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
      </div>

      {/* Messages */}
      <div className="max-w-[780px] mx-auto flex flex-col gap-[18px] pb-[100px]">

        {/* Suggestions — show when no messages */}
        {messages.length === 0 && !isChatLoading && (
          <div className="flex flex-col items-center py-8">
            {loadingSuggestions ? (
              <div className="flex items-center gap-2">
                <span className="w-[5px] h-[5px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
                <span className="w-[5px] h-[5px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
                <span className="w-[5px] h-[5px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
              </div>
            ) : suggestions.length > 0 ? (
              <>
                <p className="text-[11px] uppercase tracking-[0.12em] mb-4" style={{ color: 'var(--text-abyss)' }}>
                  Suggested questions
                </p>
                <div className="flex flex-col gap-2 w-full max-w-[500px]">
                  {suggestions.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => handleSuggestion(q)}
                      className="glass pressable rounded-2xl px-5 py-3 text-left transition-all hover:border-[rgba(0,180,216,0.35)]"
                      style={{
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-mid)',
                        fontSize: 13,
                        fontFamily: 'DM Sans',
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5" strokeLinecap="round" className="shrink-0" style={{ opacity: 0.6 }}>
                          <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
                        </svg>
                        <span>{q}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-[13px]" style={{ color: 'var(--text-abyss)' }}>
                Ask anything about your uploaded documents
              </p>
            )}

          </div>
        )}

        {messages.map((msg) => (
          <ChatMessageComp key={msg.id} message={msg} />
        ))}

        {isChatLoading && (
          <div className="flex justify-start">
            <div className="glass rounded-[4px_18px_18px_18px] px-4 py-3 flex items-center gap-[5px]">
              <span className="w-[7px] h-[7px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
              <span className="w-[7px] h-[7px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
              <span className="w-[7px] h-[7px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="max-w-[780px] mx-auto">
        <ChatInput />
      </div>
    </div>
  );
}

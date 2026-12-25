import { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  AlertCircle,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ChatMessage, ChatSession, ErpState } from '../types/erp';
import { buildErpContextSnapshot } from '../utils/analytics';
import { MarkdownRenderer } from './MarkdownRenderer';

interface AiAssistantViewProps {
  state: ErpState;
  onUpdateSessions: (sessions: ChatSession[]) => void;
  onBack: () => void;
}

const SUGGESTIONS = [
  'ئایا کام ٥ کڕیارمان قەرز گەورەن، ژمارە تەلەفۆنەکانیشیانم پێ بدە',
  'داهات و قازانجی پوخت و خەرجییەکانی ئەم مانگە چەندە؟',
  'باشترین ٥ کاڵای فرۆشراو کامانەن؟',
  'کام کاڵایان لە کۆگا کەمن و پێویستە دابین بکرێنەوە؟',
];

const THINKING_STEPS = ['بیردەکاتەوە...', 'دەگەڕێت لە داتای JUST...', 'ئامادەکردنی خشتە و پوختە...'];

export function AiAssistantView({ state, onUpdateSessions, onBack }: AiAssistantViewProps) {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    state.chatSessions[0]?.id ?? null,
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const activeSession = state.chatSessions.find((s) => s.id === activeSessionId) ?? null;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, loading]);

  useEffect(() => {
    if (!loading) {
      setThinkingIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setThinkingIdx((prev) => (prev + 1) % THINKING_STEPS.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [loading]);

  function startNewChat() {
    setActiveSessionId(null);
    setInput('');
  }

  function deleteSession(id: string) {
    const next = state.chatSessions.filter((s) => s.id !== id);
    onUpdateSessions(next);
    if (activeSessionId === id) {
      setActiveSessionId(next[0]?.id ?? null);
    }
  }

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || loading) return;

    setInput('');
    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: now,
    };

    let currentSessionId = activeSessionId;
    let updatedSessions = [...state.chatSessions];
    let priorHistory: { role: 'user' | 'assistant'; content: string }[] = [];

    if (!currentSessionId || !updatedSessions.some((s) => s.id === currentSessionId)) {
      const newSession: ChatSession = {
        id: `chat-${Date.now()}`,
        title: text.slice(0, 38) + (text.length > 38 ? '...' : ''),
        updatedAt: now,
        messages: [userMsg],
      };
      currentSessionId = newSession.id;
      updatedSessions = [newSession, ...updatedSessions];
      setActiveSessionId(currentSessionId);
    } else {
      updatedSessions = updatedSessions.map((s) => {
        if (s.id !== currentSessionId) return s;
        priorHistory = s.messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content }));
        return { ...s, updatedAt: now, messages: [...s.messages, userMsg] };
      });
    }

    onUpdateSessions(updatedSessions);
    setLoading(true);

    try {
      const erpContext = buildErpContextSnapshot(state);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          erpContext,
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      const assistantMsg: ChatMessage =
        !res.ok || !data.reply
          ? {
              id: `e-${Date.now()}`,
              role: 'assistant',
              content: data.error || 'نەتوانرا وەڵام وەربگیرێت. تکایە دووبارە هەوڵ بدەرەوە.',
              createdAt: new Date().toISOString(),
              error: true,
            }
          : {
              id: `a-${Date.now()}`,
              role: 'assistant',
              content: data.reply,
              createdAt: new Date().toISOString(),
            };

      const withReply = updatedSessions.map((s) =>
        s.id === currentSessionId
          ? { ...s, updatedAt: new Date().toISOString(), messages: [...s.messages, assistantMsg] }
          : s,
      );
      onUpdateSessions(withReply);
    } catch {
      const errMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: 'پەیوەندی بە سێرڤەرەوە نەکرا. تکایە دڵنیابەرەوە لە هێڵی ئینتەرنێت و دووبارە هەوڵ بدەرەوە.',
        createdAt: new Date().toISOString(),
        error: true,
      };
      const withErr = updatedSessions.map((s) =>
        s.id === currentSessionId
          ? { ...s, updatedAt: new Date().toISOString(), messages: [...s.messages, errMsg] }
          : s,
      );
      onUpdateSessions(withErr);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-[calc(100dvh-84px)] min-h-[420px] sm:h-[calc(100dvh-96px)] sm:min-h-[560px] flex rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] overflow-hidden animate-just-in">
      {/* Right Sidebar: Chat History */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-l border-[#E5E8EE] dark:border-[#2E2E2E] bg-[#F8FAFC] dark:bg-[#171717] p-3">
        <button
          type="button"
          onClick={startNewChat}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0F172A] dark:bg-[#2563EB] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>چاتی نوێ</span>
        </button>

        <div className="mt-4 flex-1 overflow-y-auto space-y-1">
          {state.chatSessions.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-[#94A3B8]">
              تا ئێستا هیچ گفتوگۆیەک نییە
            </p>
          ) : (
            state.chatSessions.map((s) => (
              <div
                key={s.id}
                className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                  s.id === activeSessionId
                    ? 'bg-white dark:bg-[#2A2A2A] text-[#0F172A] dark:text-[#F4F4F5] font-semibold shadow-sm'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:bg-white/60 dark:hover:bg-[#262626]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSessionId(s.id)}
                  className="flex-1 text-right truncate py-0.5"
                >
                  {s.title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteSession(s.id)}
                  aria-label={`سڕینەوەی گفتوگۆی ${s.title}`}
                  className="opacity-0 group-hover:opacity-100 p-1 text-[#94A3B8] hover:text-[#DC2626] transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-[#E5E8EE] dark:border-[#303030] text-xs font-medium text-[#475569] dark:text-[#E4E4E7] hover:bg-white dark:hover:bg-[#262626] transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>گەڕانەوە بۆ داشبۆرد</span>
        </button>
      </aside>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile compact header */}
        <div className="md:hidden px-4 py-3 border-b border-[#E5E8EE] dark:border-[#2E2E2E] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]"
          >
            <ArrowRight className="w-4 h-4" /> داشبۆرد
          </button>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]"
          >
            <MessageSquarePlus className="w-4 h-4" /> چاتی نوێ
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {!activeSession || activeSession.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] dark:bg-[#262626] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#F4F4F5]">
                چۆن دەتوانم ئەمڕۆ یارمەتیت بدەم؟
              </h1>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#A1A1AA]">
                دەست بکە بە گفتوگۆکردن لەگەڵ ژیری دەستکردی JUST — هەموو داتاکانی فرۆشتن، قەرز، کۆگا و قازانج بە زیندوویی شیکار دەکات.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="p-3.5 rounded-2xl border border-[#E5E8EE] dark:border-[#303030] bg-[#F8FAFC] dark:bg-[#262626] hover:border-[#2563EB] dark:hover:border-[#3B82F6] hover:bg-[#EFF6FF]/60 dark:hover:bg-[#2E2E2E] text-right text-[13px] font-medium text-[#1E293B] dark:text-[#E4E4E7] transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {activeSession.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-start'}`}
                >
                  {msg.role === 'user' ? (
                    <div className="mr-auto max-w-[85%] rounded-2xl rounded-tl-md bg-[#0F172A] dark:bg-[#2563EB] text-white px-4 py-3 text-sm leading-7">
                      {msg.content}
                    </div>
                  ) : (
                    <div
                      className={`w-full rounded-2xl px-4 py-3.5 border ${
                        msg.error
                          ? 'bg-[#FEF2F2] dark:bg-[#3B1D1D] border-[#FECACA] dark:border-[#5C2222] text-[#B91C1C] dark:text-[#FCA5A5]'
                          : 'bg-[#F8FAFC] dark:bg-[#262626] border-[#E5E8EE] dark:border-[#303030]'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">
                        {msg.error ? (
                          <AlertCircle className="w-4 h-4 text-[#DC2626]" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span className={msg.error ? 'text-[#DC2626]' : ''}>
                          {msg.error ? 'ئاگاداری' : 'ژیری دەستکردی JUST'}
                        </span>
                      </div>
                      {msg.error ? (
                        <p className="text-sm leading-6">{msg.content}</p>
                      ) : (
                        <MarkdownRenderer content={msg.content} />
                      )}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#F8FAFC] dark:bg-[#262626] border border-[#E5E8EE] dark:border-[#303030] text-sm text-[#475569] dark:text-[#A1A1AA]">
                  <Sparkles className="w-4 h-4 text-[#2563EB] animate-thinking" />
                  <span>{THINKING_STEPS[thinkingIdx]}</span>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="p-4 border-t border-[#E5E8EE] dark:border-[#2E2E2E] bg-white dark:bg-[#1E1E1E]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="max-w-3xl mx-auto flex items-end gap-2 rounded-2xl border border-[#CBD5E1] dark:border-[#3A3A3A] bg-[#F8FAFC] dark:bg-[#262626] p-2 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20 transition-all"
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              rows={1}
              placeholder="نامەیەک بنووسە بۆ شیکارکردنی داتاکانی JUST..."
              className="flex-1 resize-none bg-transparent px-3 py-2 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none max-h-32"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="ناردنی پرسیار"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#2563EB] text-white disabled:opacity-40 hover:bg-[#1D4ED8] transition-colors shrink-0"
            >
              <Send className="w-4 h-4 -scale-x-100" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

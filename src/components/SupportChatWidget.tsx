import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { EASE_SMOOTH } from './MotionPrimitives';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

interface SupportChatWidgetProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const STARTER_PROMPTS = [
  'আমার জন্য কোন কোর্সটি ভালো হবে?',
  'আবেদন করার নিয়ম ও কী কী কাগজপত্র লাগবে?',
  'ভর্তি ফি, কোর্সের মেয়াদ ও বয়সের সীমা কত?',
  'সনদ কি দেশে ও বিদেশে চাকরির জন্য বৈধ?',
];

const INITIAL_WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'model',
  text:
    'আসসালামু আলাইকুম! আমি কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু-এর ভর্তি সহায়তা সহকারী। পছন্দের ট্রেড নির্বাচন, কোর্সের মেয়াদ, বয়সের সীমা, প্রয়োজনীয় কাগজপত্র বা অনলাইন আবেদন সম্পর্কে যেকোনো প্রশ্ন করতে পারেন।',
};

function renderSafeMessageText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        const cleaned = line.replace(/\*\*(.*?)\*\*/g, '$1');
        const isBullet = /^[-*•]\s+/.test(cleaned);
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="text-[var(--green-700)] font-bold mt-0.5" aria-hidden="true">
                •
              </span>
              <span>{cleaned.replace(/^[-*•]\s+/, '')}</span>
            </div>
          );
        }
        return <p key={idx}>{cleaned}</p>;
      })}
    </div>
  );
}

export function SupportChatWidget({ currentPath, onNavigate }: SupportChatWidgetProps) {
  const settings = useSiteSettings();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [isOpen, messages.length, sending]);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  useEffect(() => {
    function handleOpenRequest(e: Event) {
      const custom = e as CustomEvent<{ prompt?: string }>;
      setIsOpen(true);
      if (custom.detail?.prompt) {
        void sendMessage(custom.detail.prompt);
      }
    }
    window.addEventListener('ttc-open-support-chat', handleOpenRequest);
    return () => window.removeEventListener('ttc-open-support-chat', handleOpenRequest);
  });

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLastFailedPrompt(null);
    setSending(true);

    try {
      const res = await fetch('/api/ai-support-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyForApi,
          currentPath,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        reply?: string;
        message?: string;
      };

      if (!res.ok || data.status !== 'success' || !data.reply) {
        setLastFailedPrompt(trimmed);
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'model',
            isError: true,
            text:
              data.message ||
              'এই মুহূর্তে উত্তর পাওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা সরাসরি তথ্য কেন্দ্রে যোগাযোগ করুন।',
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply || '',
        },
      ]);
    } catch {
      setLastFailedPrompt(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          isError: true,
          text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। আপনার ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleReset() {
    if (sending) return;
    setMessages([INITIAL_WELCOME]);
    setLastFailedPrompt(null);
    setInput('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  const showStarterPrompts = messages.length === 1 && !sending;

  return (
    <div className="print:hidden">
      <AnimatePresence>
        {isOpen && (
          <motion.section
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.95 }}
            transition={{ duration: 0.28, ease: EASE_SMOOTH }}
            style={{ transformOrigin: 'bottom right' }}
            aria-label="টিটিসি রামু লাইভ সহায়তা চ্যাট"
            className="fixed bottom-[134px] md:bottom-20 right-3 sm:right-5 z-50 w-[calc(100vw-24px)] sm:w-[400px] max-h-[min(560px,calc(100dvh-154px))] md:max-h-[min(580px,calc(100dvh-100px))] flex flex-col bg-white border border-[var(--line)] rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[var(--green-900)] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-[var(--amber)]">
                  <i className="bi bi-headset text-lg" aria-hidden="true"></i>
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold leading-tight truncate">
                    টিটিসি ভর্তি সহায়তা ডেস্ক
                  </h2>
                  <p className="text-[11.5px] text-[#cfe3da] truncate mt-0.5">
                    কোর্স নির্বাচন ও আবেদন নির্দেশনা
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={sending}
                  title="নতুন কথোপকথন শুরু করুন"
                  aria-label="নতুন কথোপকথন শুরু করুন"
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#cfe3da] hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <i className="bi bi-arrow-counterclockwise text-base" aria-hidden="true"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="চ্যাট বন্ধ করুন"
                  aria-label="চ্যাট বন্ধ করুন"
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#cfe3da] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <i className="bi bi-x-lg text-base" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[var(--paper)] min-h-[240px]">
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 ${
                      msg.role === 'user'
                        ? 'bg-[var(--green-900)] text-white rounded-br-sm'
                        : msg.isError
                          ? 'bg-[var(--bad-bg)] text-[var(--bad)] border border-[#f4c3bd] rounded-bl-sm'
                          : 'bg-white text-[var(--ink)] border border-[var(--line)] rounded-bl-sm'
                    }`}
                  >
                    {renderSafeMessageText(msg.text)}

                  {msg.isError && lastFailedPrompt && (
                    <div className="mt-2.5 pt-2 border-t border-[#f4c3bd] flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        className="px-2.5 py-1 rounded-lg bg-white text-[var(--bad)] border border-[#f4c3bd] text-xs font-bold hover:bg-[#fff7f6] cursor-pointer"
                      >
                        আবার চেষ্টা করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onNavigate('/support?tab=ticket');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white text-[var(--ink)] border border-[var(--line)] text-xs font-bold hover:bg-[var(--paper)] cursor-pointer"
                      >
                        হেল্পডেস্ক টিকিট
                      </button>
                    </div>
                    )}
                  </div>
                </motion.div>
              ))}

              {showStarterPrompts && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12, duration: 0.25 }}
                  className="pt-1 space-y-1.5"
                >
                  <p className="text-[11.5px] font-bold text-[var(--muted)] px-1">
                    দ্রুত জিজ্ঞাসা করুন:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <motion.button
                        key={prompt}
                        type="button"
                        whileHover={{ y: -1, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => void sendMessage(prompt)}
                        className="text-left text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-[var(--line)] text-[var(--green-900)] hover:bg-[var(--green-50)] hover:border-[var(--green-700)] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {sending && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="bg-white border border-[var(--line)] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs font-semibold text-[var(--muted)] flex items-center gap-2">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      {[0, 1, 2].map((dot) => (
                        <motion.span
                          key={dot}
                          animate={{ y: [0, -4, 0] }}
                          transition={{
                            repeat: Infinity,
                            duration: 0.75,
                            delay: dot * 0.14,
                            ease: 'easeInOut',
                          }}
                          className="w-1.5 h-1.5 rounded-full bg-[var(--green-700)]"
                        />
                      ))}
                    </span>
                    <span>উত্তর তৈরি হচ্ছে...</span>
                  </div>
                </motion.div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Quick Action Links */}
            <div className="px-3.5 py-2 bg-white border-t border-[var(--line)] flex items-center justify-between gap-2 text-[11.5px] shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onNavigate('/apply');
                  }}
                  className="font-bold text-[var(--green-900)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  অনলাইন আবেদন →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onNavigate('/support?tab=verify');
                  }}
                  className="font-semibold text-[var(--muted)] hover:text-[var(--green-900)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  সনদ যাচাই
                </button>
              </div>
              <a
                href={`tel:${(settings.supportPhone || '01886210305').replace(/[^0-9+]/g, '')}`}
                className="font-bold text-[var(--green-700)] hover:underline whitespace-nowrap tabular-nums"
              >
                কল: {settings.supportPhone}
              </a>
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleSubmit}
              className="p-2.5 bg-white border-t border-[var(--line)] flex items-center gap-2 shrink-0"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="কোর্স বা ভর্তি সম্পর্কে লিখুন..."
                maxLength={1000}
                disabled={sending}
                aria-label="সহায়তা প্রশ্ন লিখুন"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--green-700)] focus:bg-white disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="বার্তা পাঠান"
                className="h-11 px-4 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold hover:bg-[var(--green-700)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span>পাঠান</span>
                <i className="bi bi-send-fill text-xs" aria-hidden="true"></i>
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Compact Floating Launcher Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05, y: -2 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'লাইভ সহায়তা বন্ধ করুন' : 'লাইভ সহায়তা চ্যাট খুলুন'}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        className="fixed bottom-[76px] md:bottom-5 right-3 sm:right-5 z-40 h-12 w-12 sm:w-auto sm:px-4 rounded-full bg-[var(--green-900)] text-white border border-white/20 shadow-lg hover:bg-[var(--green-700)] transition-colors inline-flex items-center justify-center gap-2 font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
      >
        <i
          className={`bi ${isOpen ? 'bi-x-lg' : 'bi-chat-dots-fill animate-float-gentle'} text-base text-[var(--amber)]`}
          aria-hidden="true"
        ></i>
        <span className="hidden sm:inline">{isOpen ? 'বন্ধ করুন' : 'লাইভ সহায়তা'}</span>
      </motion.button>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSiteSettings } from '../hooks/useSiteSettings';
import type { SupportPresetQa } from '../types';
import { EASE_SMOOTH } from './MotionPrimitives';

interface QaHistoryEntry {
  id: string;
  presetId: string;
  question: string;
  answer: string;
  linkLabel?: string;
  linkPath?: string;
}

interface SupportChatWidgetProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

function renderSafeAnswerText(text: string) {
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

export function SupportChatWidget({ currentPath: _currentPath, onNavigate }: SupportChatWidgetProps) {
  const settings = useSiteSettings();
  const [isOpen, setIsOpen] = useState(false);
  const [presets, setPresets] = useState<SupportPresetQa[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('সব');
  const [history, setHistory] = useState<QaHistoryEntry[]>([]);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  const fetchPresets = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/support-presets');
      const data = (await res.json()) as {
        status?: string;
        items?: SupportPresetQa[];
      };
      if (!res.ok || data.status !== 'success') {
        setLoadError('প্রশ্নোত্তর তালিকা লোড করা যায়নি।');
        return;
      }
      const activeItems = Array.isArray(data.items)
        ? data.items.filter((item) => item.active)
        : [];
      setPresets(activeItems);
    } catch {
      setLoadError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void fetchPresets();
    }
  }, [isOpen, fetchPresets]);

  useEffect(() => {
    function handleUpdated() {
      if (isOpen) {
        void fetchPresets();
      }
    }
    window.addEventListener('ttc-support-presets-updated', handleUpdated);
    return () => window.removeEventListener('ttc-support-presets-updated', handleUpdated);
  }, [isOpen, fetchPresets]);

  useEffect(() => {
    if (isOpen && history.length > 0) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, history.length]);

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
    function handleOpenRequest() {
      setIsOpen(true);
    }
    window.addEventListener('ttc-open-support-chat', handleOpenRequest);
    return () => window.removeEventListener('ttc-open-support-chat', handleOpenRequest);
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of presets) {
      if (item.category && item.category.trim()) {
        set.add(item.category.trim());
      }
    }
    return Array.from(set);
  }, [presets]);

  useEffect(() => {
    if (selectedCategory !== 'সব' && !categories.includes(selectedCategory)) {
      setSelectedCategory('সব');
    }
  }, [categories, selectedCategory]);

  const filteredPresets = useMemo(() => {
    if (selectedCategory === 'সব') return presets;
    return presets.filter((item) => (item.category || '').trim() === selectedCategory);
  }, [presets, selectedCategory]);

  function handleSelectPreset(item: SupportPresetQa) {
    setHistory((prev) => [
      ...prev,
      {
        id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        presetId: item.id,
        question: item.question,
        answer: item.answer,
        linkLabel: item.linkLabel,
        linkPath: item.linkPath,
      },
    ]);
  }

  function handleReset() {
    setHistory([]);
    setSelectedCategory('সব');
  }

  function handleNavigateLink(path: string) {
    setIsOpen(false);
    onNavigate(path);
  }

  const lastAskedId = history.length > 0 ? history[history.length - 1].presetId : null;
  const remainingPresets =
    history.length === 0
      ? filteredPresets
      : filteredPresets.filter((item) => item.id !== lastAskedId);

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
            aria-label="ফেঞ্চুগঞ্জ টিটিসি সহায়তা ও প্রশ্নোত্তর"
            className="fixed bottom-[134px] md:bottom-20 right-3 sm:right-5 z-50 w-[calc(100vw-24px)] sm:w-[400px] max-h-[min(560px,calc(100dvh-154px))] md:max-h-[min(580px,calc(100dvh-100px))] flex flex-col bg-white border border-[var(--line)] rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[var(--green-900)] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-[var(--amber)]">
                  <i className="bi bi-question-circle-fill text-lg" aria-hidden="true"></i>
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold leading-tight truncate">
                    সহায়তা ও প্রশ্নোত্তর ডেস্ক
                  </h2>
                  <p className="text-[11.5px] text-[#cfe3da] truncate mt-0.5">
                    প্রশ্ন নির্বাচন করে তাৎক্ষণিক উত্তর দেখুন
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleReset}
                    title="সকল প্রশ্নের তালিকায় ফিরে যান"
                    aria-label="সকল প্রশ্নের তালিকায় ফিরে যান"
                    className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#cfe3da] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <i className="bi bi-arrow-counterclockwise text-base" aria-hidden="true"></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="বন্ধ করুন"
                  aria-label="সহায়তা ও প্রশ্নোত্তর বন্ধ করুন"
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#cfe3da] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <i className="bi bi-x-lg text-base" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[var(--paper)] min-h-[260px]">
              {/* Welcome Bubble */}
              <div className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-white text-[var(--ink)] border border-[var(--line)] text-[13.5px] leading-relaxed">
                  আসসালামু আলাইকুম! ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্রের সহায়তা ডেস্কে স্বাগতম।
                  নিচের তালিকা থেকে আপনার প্রয়োজনীয় প্রশ্নে ক্লিক করে সরাসরি অফিশিয়াল উত্তর
                  দেখুন।
                </div>
              </div>

              {/* Conversation History (Preset Q -> Admin Answer) */}
              {history.map((entry) => (
                <div key={entry.id} className="space-y-2">
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[86%] rounded-2xl rounded-br-sm px-3.5 py-2 bg-[var(--green-900)] text-white text-[13px] font-semibold leading-snug">
                      {entry.question}
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.24, delay: 0.05, ease: EASE_SMOOTH }}
                    className="flex justify-start"
                  >
                    <div className="max-w-[92%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-white text-[var(--ink)] border border-[var(--line)] space-y-2.5">
                      {renderSafeAnswerText(entry.answer)}
                      {entry.linkPath && (
                        <div className="pt-1.5 border-t border-[#eef1ec]">
                          <button
                            type="button"
                            onClick={() => handleNavigateLink(entry.linkPath!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--green-50)] border border-[#c5dfd2] text-[var(--green-900)] text-xs font-bold hover:bg-[#dceee5] transition-colors cursor-pointer"
                          >
                            <span>{entry.linkLabel || 'বিস্তারিত দেখুন'}</span>
                            <i className="bi bi-arrow-right" aria-hidden="true"></i>
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </div>
              ))}

              {/* Preset Question Selector */}
              <div className="pt-1 space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <p className="text-[11.5px] font-extrabold text-[var(--muted)]">
                    {history.length === 0 ? 'প্রশ্ন নির্বাচন করুন:' : 'আরও প্রশ্ন দেখুন:'}
                  </p>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="text-[11px] font-bold text-[var(--green-700)] hover:underline cursor-pointer"
                    >
                      সবগুলো দেখান
                    </button>
                  )}
                </div>

                {categories.length > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('সব')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                        selectedCategory === 'সব'
                          ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                          : 'bg-white text-[var(--muted)] border-[var(--line)] hover:text-[var(--green-900)]'
                      }`}
                    >
                      সব ({presets.length})
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                          selectedCategory === cat
                            ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                            : 'bg-white text-[var(--muted)] border-[var(--line)] hover:text-[var(--green-900)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {loading && presets.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--muted)] bg-white rounded-xl border border-[var(--line)]">
                    প্রশ্নোত্তর তালিকা লোড হচ্ছে...
                  </div>
                ) : loadError ? (
                  <div className="p-3 rounded-xl bg-[var(--bad-bg)] border border-[#f4c3bd] text-xs text-[var(--bad)] space-y-2">
                    <p className="font-semibold">{loadError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchPresets()}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#f4c3bd] text-[var(--bad)] font-bold cursor-pointer"
                    >
                      আবার চেষ্টা করুন
                    </button>
                  </div>
                ) : remainingPresets.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white border border-dashed border-[var(--line)] text-center text-xs text-[var(--muted)]">
                    {presets.length === 0
                      ? 'এই মুহূর্তে কোনো প্রিসেট প্রশ্নোত্তর যোগ করা হয়নি। প্রয়োজনে সরাসরি ফোন করুন অথবা হেল্পডেস্ক টিকিট জমা দিন।'
                      : 'নির্বাচিত বিভাগে আর কোনো প্রশ্ন বাকি নেই।'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {remainingPresets.map((item) => (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => handleSelectPreset(item)}
                        className="w-full text-left px-3 py-2.5 rounded-xl bg-white border border-[var(--line)] hover:bg-[var(--green-50)] hover:border-[var(--green-700)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-[12.5px] font-bold text-[var(--green-900)] leading-snug">
                          {item.question}
                        </span>
                        <i
                          className="bi bi-chevron-right text-xs text-[var(--green-700)] shrink-0"
                          aria-hidden="true"
                        ></i>
                      </motion.button>
                    ))}
                  </div>
                )}
              </div>

              <div ref={listEndRef} />
            </div>

            {/* Footer Direct Contact Bar */}
            <div className="px-3.5 py-2.5 bg-white border-t border-[var(--line)] flex items-center justify-between gap-2 text-[11.5px] shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleNavigateLink('/support?tab=ticket')}
                  className="font-bold text-[var(--green-900)] hover:underline whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                >
                  <i className="bi bi-ticket-detailed" aria-hidden="true"></i>
                  <span>টিকিট জমা দিন</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateLink('/support?tab=verify')}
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
        aria-label={isOpen ? 'সহায়তা ও প্রশ্নোত্তর বন্ধ করুন' : 'সহায়তা ও প্রশ্নোত্তর খুলুন'}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        className="fixed bottom-[76px] md:bottom-5 right-3 sm:right-5 z-40 h-12 w-12 sm:w-auto sm:px-4 rounded-full bg-[var(--green-900)] text-white border border-white/20 shadow-lg hover:bg-[var(--green-700)] transition-colors inline-flex items-center justify-center gap-2 font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
      >
        <i
          className={`bi ${isOpen ? 'bi-x-lg' : 'bi-question-circle-fill animate-float-gentle'} text-base text-[var(--amber)]`}
          aria-hidden="true"
        ></i>
        <span className="hidden sm:inline">{isOpen ? 'বন্ধ করুন' : 'সহায়তা'}</span>
      </motion.button>
    </div>
  );
}

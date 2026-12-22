import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { CourseItem } from '../types';
import { EASE_SMOOTH } from './MotionPrimitives';

type FaqCategory =
  | 'সবগুলো'
  | 'ভর্তি ফি ও ভাতা'
  | 'কোর্সের মেয়াদ ও যোগ্যতা'
  | 'সনদের বৈধতা ও যাচাই'
  | 'আবেদন ও পরীক্ষা';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'সবগুলো'>;
  question: string;
  answer: string[];
  actionLabel?: string;
  actionPath?: string;
}

interface FaqSectionProps {
  courses: CourseItem[];
  onNavigate: (path: string) => void;
}

const CATEGORIES: FaqCategory[] = [
  'সবগুলো',
  'ভর্তি ফি ও ভাতা',
  'কোর্সের মেয়াদ ও যোগ্যতা',
  'সনদের বৈধতা ও যাচাই',
  'আবেদন ও পরীক্ষা',
];

const STATIC_FAQS: FaqItem[] = [
  {
    id: 'faq-fee-1',
    category: 'ভর্তি ফি ও ভাতা',
    question: 'ফেঞ্চুগঞ্জ টিটিসিতে অনলাইনে আবেদন ও কোর্স ভর্তির জন্য কত টাকা ফি লাগে?',
    answer: [
      'এই পোর্টালের মাধ্যমে অনলাইনে ভর্তি আবেদন ফরম পূরণ করা সম্পূর্ণ বিনামূল্যে করা যায়। কোনো ধরনের আবেদন ফি বা অনলাইন সার্ভিস চার্জ নেই।',
      'সরকারি প্রকল্পভিত্তিক প্রশিক্ষণ (যেমন: ASSET / SEIP / নিয়মিত সরকারি বরাদ্দকৃত কোর্স) সম্পূর্ণ বিনা খরচে পরিচালিত হয়। নিয়মিত শর্ট কোর্সের ক্ষেত্রে শুধুমাত্র সরকার নির্ধারিত নামমাত্র ভর্তি/রেজিস্ট্রেশন ফি অফিস কাউন্টারে রশিদের মাধ্যমে প্রযোজ্য হয়।',
    ],
    actionLabel: 'অনলাইনে আবেদন করুন',
    actionPath: '/apply',
  },
  {
    id: 'faq-fee-2',
    category: 'ভর্তি ফি ও ভাতা',
    question: 'প্রশিক্ষণ চলাকালীন কি সরকারি ভাতা বা যাতায়াত খরচ দেওয়া হয়?',
    answer: [
      'হ্যাঁ, প্রকল্পভিত্তিক (যেমন: ASSET বা বিশেষ সরকারি দক্ষতা উন্নয়ন প্রকল্প) কোর্সসমূহে নিয়মিত ক্লাসে উপস্থিতি (সর্বনিম্ন ৮০% হাজিরা) এবং বিধি মোতাবেক শর্ত পূরণ সাপেক্ষে সরকারি নিয়মানুযায়ী প্রশিক্ষণ ভাতা বা যাতায়াত ভাতা প্রদান করা হয়।',
      'ভাতা সংক্রান্ত বিস্তারিত শর্তাবলি প্রতিটি ব্যাচের ভর্তি নোটিশ ও ওরিয়েন্টেশন ক্লাসে জানিয়ে দেওয়া হয়।',
    ],
  },
  {
    id: 'faq-fee-3',
    category: 'ভর্তি ফি ও ভাতা',
    question: 'ভর্তি ফরম জমা দিতে বা সিট নিশ্চিত করতে কোনো অতিরিক্ত খরচ বা মধ্যস্থতাকারী লাগে কি?',
    answer: [
      'একদমই না। ফেঞ্চুগঞ্জ টিটিসি একটি সরকারি প্রতিষ্ঠান—এখানে ভর্তি প্রক্রিয়া সম্পূর্ণ স্বচ্ছ এবং মেধা ও নির্ধারিত সাক্ষাৎকার/বাছাইয়ের মাধ্যমে সম্পন্ন হয়।',
      'দালাল বা তৃতীয় পক্ষের সাথে কোনো আর্থিক লেনদেন করবেন না। কাগজপত্র সরাসরি একাডেমিক ভবনের নিচতলার তথ্য কেন্দ্রে জমা দিন।',
    ],
  },
  {
    id: 'faq-dur-1',
    category: 'কোর্সের মেয়াদ ও যোগ্যতা',
    question: 'চলমান কোর্সগুলোর মেয়াদ কত মাস এবং ক্লাসের সময়সূচি কী?',
    answer: [
      'ড্রাইভিং উইথ অটোমেকানিক্স কোর্সের মেয়াদ ৪ মাস। অন্যদিকে ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার, ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (4G/6G) এবং কম্পিউটার অফিস অ্যাপ্লিকেশন কোর্সের মেয়াদ ৩ মাস।',
      'ক্লাস সাধারণত সকাল শিফট (সকাল ৯:০০টা – দুপুর ১:০০টা) এবং বিকাল শিফট (দুপুর ২:০০টা – সন্ধ্যা ৬:০০টা) অনুযায়ী পরিচালিত হয়। ভর্তির সময় আপনি পছন্দের শিফট নির্বাচন করতে পারবেন।',
    ],
  },
  {
    id: 'faq-dur-2',
    category: 'কোর্সের মেয়াদ ও যোগ্যতা',
    question: 'বিভিন্ন কোর্সে ভর্তির জন্য ন্যূনতম বয়সসীমা ও শিক্ষাগত যোগ্যতা কী?',
    answer: [
      'ড্রাইভিং উইথ অটোমেকানিক্স কোর্সের জন্য আবেদনকারীর বয়স ২১ থেকে ৪৫ বছরের মধ্যে এবং ন্যূনতম অষ্টম শ্রেণি বা সমমান পাস হতে হবে।',
      'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার (১৮–৪০ বছর), ওয়েল্ডিং অ্যান্ড ফেব্রিকেশন (১৮–৪০ বছর) এবং কম্পিউটার অফিস অ্যাপ্লিকেশন (১৮–৩৫ বছর) কোর্সের জন্য ট্রেডভেদে জেএসসি/এসএসসি বা সমমান শিক্ষাগত যোগ্যতা প্রয়োজন। অনলাইন ফরমে জন্মতারিখ দিলে স্বয়ংক্রিয়ভাবে বয়সের যোগ্যতা যাচাই হয়।',
    ],
  },
  {
    id: 'faq-cert-1',
    category: 'সনদের বৈধতা ও যাচাই',
    question: 'প্রশিক্ষণ শেষে প্রাপ্ত সনদ কোন সংস্থার অধীনে দেওয়া হয় এবং এর বৈধতা কেমন?',
    answer: [
      'প্রশিক্ষণ সফলভাবে সম্পন্ন ও মূল্যায়ন পরীক্ষায় উত্তীর্ণ হওয়ার পর জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) এবং বাংলাদেশ কারিগরি শিক্ষা বোর্ড (BTEB) / NTVQF (Level-1 ও Level-2) মানদণ্ডের সরকারি সনদ প্রদান করা হয়।',
      'এই সনদ দেশের সরকারি-বেসরকারি প্রতিষ্ঠান, শিল্পকারখানা এবং বিদেশে (বিশেষত মধ্যপ্রাচ্য, ইউরোপ ও পূর্ব এশিয়া) কর্মসংস্থান ও ভিসা প্রসেসিংয়ের ক্ষেত্রে সম্পূর্ণ বৈধ ও স্বীকৃত।',
    ],
  },
  {
    id: 'faq-cert-2',
    category: 'সনদের বৈধতা ও যাচাই',
    question: 'ফেঞ্চুগঞ্জ টিটিসি থেকে ইস্যুকৃত সনদপত্র অনলাইনে কীভাবে যাচাই করা যায়?',
    answer: [
      'প্রদত্ত প্রতিটি ডিজিটাল সনদে একটি ইউনিক সনদ নম্বর এবং QR কোড থাকে। পোর্টালের "সহায়তা ও যাচাই" পেজে গিয়ে সনদ নম্বর (যেমন: TTC-RMU-2026-001) অথবা প্রশিক্ষণার্থীর রোল নম্বর লিখে তাৎক্ষণিকভাবে সনদের সত্যতা যাচাই করা যায়।',
      'চাকরিদাতা বা বিদেশগামী এজেন্সিও এই অনলাইন যাচাই সুবিধা ব্যবহার করে সরাসরি সনদের স্ট্যাটাস দেখতে পারেন।',
    ],
    actionLabel: 'অনলাইনে সনদ যাচাই করুন',
    actionPath: '/support?tab=verify',
  },
  {
    id: 'faq-cert-3',
    category: 'সনদের বৈধতা ও যাচাই',
    question: 'কোর্স শেষ করার পর চাকরির ক্ষেত্রে কোনো সহায়তা পাওয়া যায় কি?',
    answer: [
      'হ্যাঁ, উত্তীর্ণ প্রশিক্ষণার্থীরা এই পোর্টালের "জব সেবা" (/jobs) সেকশন থেকে অনুমোদিত দেশি-বিদেশি নিয়োগদাতাদের চলমান চাকরির বিজ্ঞপ্তিতে সরাসরি আবেদন করতে পারেন এবং টিটিসি জব প্লেসমেন্ট সেলের মাধ্যমে সাক্ষাৎকার ও নিয়োগ সহায়তা পান।',
    ],
    actionLabel: 'জব পোর্টাল দেখুন',
    actionPath: '/jobs',
  },
  {
    id: 'faq-app-1',
    category: 'আবেদন ও পরীক্ষা',
    question: 'অনলাইনে আবেদন করার পর কী কী কাগজপত্র অফিসে জমা দিতে হয়?',
    answer: [
      'আবেদন সাবমিট করার পর পোর্টাল থেকে আবেদনপত্রটি PDF আকারে ডাউনলোড ও প্রিন্ট করতে হবে।',
      'প্রিন্টকৃত ফরমের সাথে সদ্য তোলা ২ কপি পাসপোর্ট সাইজের রঙিন ছবি, জাতীয় পরিচয়পত্র (NID) বা জন্মনিবন্ধনের ফটোকপি, সর্বশেষ শিক্ষাগত যোগ্যতার সনদের ফটোকপি এবং প্রযোজ্য ক্ষেত্রে পাসপোর্ট বা বিআরটিএ লাইসেন্সের কপি সংযুক্ত করে একাডেমিক ভবনের নিচতলায় (তথ্য কেন্দ্র) জমা দিতে হবে।',
    ],
  },
  {
    id: 'faq-app-2',
    category: 'আবেদন ও পরীক্ষা',
    question: 'ভর্তি পরীক্ষার তারিখ ও প্রবেশপত্র (Admit Card) কীভাবে সংগ্রহ করব?',
    answer: [
      'কাগজপত্র যাচাই-বাছাই শেষে নির্বাচিত প্রার্থীদের স্ট্যাটাস পোর্টালে হালনাগাদ করা হয়। হোম পেজের "আবেদনপত্র ও প্রবেশপত্র ডাউনলোড" অংশে আপনার রোল/NID ও মোবাইল নম্বর দিয়ে স্ট্যাটাস দেখতে পারবেন।',
      'অবস্থা "নির্বাচিত" দেখালে সাথে সাথেই প্রবেশপত্র ডাউনলোড করা যাবে, যেখানে পরীক্ষার তারিখ, সময় ও কক্ষ নম্বর উল্লেখ থাকবে।',
    ],
  },
];

export function FaqSection({ courses, onNavigate }: FaqSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<FaqCategory>('সবগুলো');
  const [openId, setOpenId] = useState<string>('faq-fee-1');

  const activeCoursesCount = courses.filter((c) => c.active).length;

  const filteredFaqs =
    selectedCategory === 'সবগুলো'
      ? STATIC_FAQS
      : STATIC_FAQS.filter((item) => item.category === selectedCategory);

  function handleCategoryChange(category: FaqCategory) {
    setSelectedCategory(category);
    const nextList =
      category === 'সবগুলো'
        ? STATIC_FAQS
        : STATIC_FAQS.filter((item) => item.category === category);
    if (nextList.length > 0 && !nextList.some((i) => i.id === openId)) {
      setOpenId(nextList[0].id);
    }
  }

  function handleAskLiveSupport() {
    window.dispatchEvent(
      new CustomEvent('ttc-open-support-chat', {
        detail: {},
      })
    );
  }

  return (
    <section className="card-box space-y-5" id="faqSection" aria-labelledby="faq-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="faq-heading" className="text-xl font-extrabold text-[var(--ink)]">
            সাধারণ জিজ্ঞাসা ও ভর্তি নির্দেশিকা (FAQ)
          </h2>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            ভর্তি ফি, চলমান {activeCoursesCount > 0 ? activeCoursesCount : '৪'}টি ট্রেডের মেয়াদ,
            যোগ্যতা এবং সরকারি সনদের বৈধতা সংক্রান্ত গুরুত্বপূর্ণ প্রশ্নোত্তর
          </p>
        </div>

        <button
          type="button"
          onClick={handleAskLiveSupport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[var(--green-50)] text-[var(--green-900)] border border-[#c5dfd2] hover:bg-[#dceee5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <i className="bi bi-question-circle-fill text-[var(--green-700)]" aria-hidden="true"></i>
          সহায়তা ও প্রশ্নোত্তর খুলুন
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="tablist"
        aria-label="প্রশ্নোত্তর বিভাগ"
      >
        {CATEGORIES.map((category) => {
          const isActive = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleCategoryChange(category)}
              className={`relative px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                isActive
                  ? 'text-white border-[var(--green-900)]'
                  : 'bg-[var(--paper)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)] hover:bg-white'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="faq-category-pill"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-[var(--green-900)] -z-0"
                />
              )}
              <span className="relative z-10">{category}</span>
            </button>
          );
        })}
      </div>

      {/* Accordion List */}
      <div className="border border-[var(--line)] rounded-xl bg-white divide-y divide-[var(--line)] overflow-hidden">
        {filteredFaqs.map((item, idx) => {
          const isOpen = openId === item.id;
          const numLabel = String(idx + 1).padStart(2, '0');
          const panelId = `faq-panel-${item.id}`;
          const triggerId = `faq-trigger-${item.id}`;

          return (
            <div key={item.id} className={isOpen ? 'bg-[#fafbf9]' : 'bg-white'}>
              <h3 className="m-0">
                <button
                  id={triggerId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId((prev) => (prev === item.id ? '' : item.id))}
                  className="w-full px-4 sm:px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-[#fafbf9] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--muted)] font-semibold">
                      <span className="tabular-nums text-[var(--green-700)] font-bold">
                        {numLabel}.
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                    </div>
                    <p className="text-[15px] font-bold text-[var(--ink)] leading-snug">
                      {item.question}
                    </p>
                  </div>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    className={`w-8 h-8 rounded-lg border border-[var(--line)] bg-white flex items-center justify-center shrink-0 mt-0.5 text-[var(--green-900)] ${
                      isOpen ? 'bg-[var(--green-50)] border-[#c5dfd2]' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <i className="bi bi-chevron-down text-sm"></i>
                  </motion.span>
                </button>
              </h3>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: EASE_SMOOTH }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 sm:px-5 pb-4 pt-0 space-y-2.5 text-sm text-[#2d3a34] leading-relaxed">
                      <div className="pt-1 border-t border-[#eaeee9] space-y-2">
                        {item.answer.map((paragraph, pIdx) => (
                          <p key={pIdx} className="max-w-[74ch]">
                            {paragraph}
                          </p>
                        ))}
                      </div>
                      {item.actionLabel && item.actionPath && (
                        <div className="pt-1">
                          <a
                            href={item.actionPath}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(item.actionPath!);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--green-900)] hover:text-[var(--green-700)] hover:underline"
                          >
                            <span>{item.actionLabel}</span>
                            <i className="bi bi-arrow-right" aria-hidden="true"></i>
                          </a>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Bottom Assistance Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[var(--muted)]">
        <p>
          আরও দ্রুত উত্তর দেখতে সহায়তা ডেস্কে নির্ধারিত প্রশ্নোত্তর দেখুন অথবা হেল্পডেস্ক টিকিট
          জমা দিন।
        </p>
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={handleAskLiveSupport}
            className="font-bold text-[var(--green-900)] hover:underline whitespace-nowrap cursor-pointer"
          >
            প্রশ্নোত্তর ডেস্ক খুলুন
          </button>
          <a
            href="/support?tab=ticket"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/support?tab=ticket');
            }}
            className="font-bold text-[var(--green-700)] hover:underline whitespace-nowrap"
          >
            সহায়তা টিকিট জমা দিন →
          </a>
        </div>
      </div>
    </section>
  );
}

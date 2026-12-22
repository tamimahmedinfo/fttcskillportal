import { useMemo, useState } from 'react';
import { sanitizeDigitsInput, sanitizePhoneInput } from '../utils/bengaliText';
import { SimulatedSmsCard } from './SimulatedSmsPreview';
import { MfsOnlineCheckoutPanel } from './MfsOnlineCheckoutPanel';
import { MoneyReceiptModal } from './MoneyReceiptModal';
import { isMfsProvider } from '../data/mfsPayment';
import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import type {
  ApplicationRecord,
  MoneyReceiptRecord,
  PaymentChannelCategory,
  PaymentMethod,
  PaymentRecord,
  SmsNotificationRecord,
} from '../types';

interface PaymentSimulationModalProps {
  refNo: string;
  applicantName?: string;
  courseName?: string;
  mobile: string;
  defaultAmount?: number;
  instituteName?: string;
  govtSealUrl?: string;
  onClose: () => void;
  onSuccess?: (result: {
    payment: PaymentRecord;
    sms: SmsNotificationRecord | null;
    application?: ApplicationRecord;
  }) => void;
}

type GatewayTab = 'CARDS' | 'MOBILE_BANKING' | 'NET_BANKING';
type UtilityPanel = 'support' | 'faq' | 'offers' | 'account' | null;

interface MfsOption {
  id: string;
  label: string;
  subLabel: string;
  backendMethod: PaymentMethod;
  color: string;
  shortCode: string;
}

interface NetBankOption {
  id: string;
  label: string;
  subLabel: string;
  color: string;
  shortCode: string;
}

const MFS_WALLETS: MfsOption[] = [
  { id: 'bKash', label: 'bKash', subLabel: 'বিকাশ', backendMethod: 'bKash', color: '#e2136e', shortCode: 'bK' },
  { id: 'Nagad', label: 'Nagad', subLabel: 'নগদ', backendMethod: 'Nagad', color: '#f26522', shortCode: 'Ng' },
  { id: 'Rocket', label: 'Rocket', subLabel: 'রকেট', backendMethod: 'Rocket', color: '#8c3494', shortCode: 'Rc' },
  { id: 'Upay', label: 'upay', subLabel: 'উপায়', backendMethod: 'Upay', color: '#00529b', shortCode: 'Up' },
  { id: 'CellFin', label: 'CellFin', subLabel: 'সেলফিন', backendMethod: 'CellFin', color: '#008c45', shortCode: 'CF' },
  { id: 'mCash', label: 'mCash', subLabel: 'এমক্যাশ', backendMethod: 'Upay', color: '#1b559c', shortCode: 'mC' },
  { id: 'Tap', label: 'tap', subLabel: 'ট্যাপ', backendMethod: 'Nagad', color: '#6b2d90', shortCode: 'tp' },
  { id: 'OK Wallet', label: 'OK Wallet', subLabel: 'ওকে ওয়ালেট', backendMethod: 'Rocket', color: '#0b6fb8', shortCode: 'OK' },
  { id: 'SureCash', label: 'SureCash', subLabel: 'শিওরক্যাশ', backendMethod: 'bKash', color: '#0f5fb8', shortCode: 'SC' },
];

const NET_BANKS: NetBankOption[] = [
  { id: 'AB Direct', label: 'AB Direct', subLabel: 'AB Bank', color: '#b91c1c', shortCode: 'AB' },
  { id: 'Islami Bank', label: 'Islami Bank', subLabel: 'iBanking', color: '#047857', shortCode: 'IBBL' },
  { id: 'Citytouch', label: 'Citytouch', subLabel: 'City Bank', color: '#dc2626', shortCode: 'City' },
  { id: 'MTB', label: 'MTB', subLabel: 'Mutual Trust', color: '#0f766e', shortCode: 'MTB' },
  { id: 'BRAC Bank', label: 'BRAC Bank', subLabel: 'Astha', color: '#1d4ed8', shortCode: 'BRAC' },
  { id: 'MyPrime', label: 'MyPrime', subLabel: 'Prime Bank', color: '#334155', shortCode: 'MP' },
  { id: 'Sonali e-Sheba', label: 'Sonali Bank', subLabel: 'e-Sheba', color: '#15803d', shortCode: 'SB' },
  { id: 'EBL SKY', label: 'EBL SKY', subLabel: 'Eastern Bank', color: '#0369a1', shortCode: 'EBL' },
  { id: 'iPay / Bank Asia', label: 'Bank Asia', subLabel: 'iPay / SMART', color: '#4338ca', shortCode: 'BA' },
];

const SAVED_CHECKOUT_KEY = 'ttc_saved_gateway_hint_v1';

interface SavedGatewayHint {
  cardBrand: string;
  maskedLast4: string;
  holderName: string;
  expiry: string;
}

function detectCardBrand(digits: string): 'VISA' | 'Mastercard' | 'AMEX' | 'UnionPay' | 'NexusPay' {
  if (digits.startsWith('4')) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'AMEX';
  if (digits.startsWith('62')) return 'UnionPay';
  return 'NexusPay';
}

function formatCardDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function PaymentSimulationModal({
  refNo,
  applicantName,
  courseName,
  mobile,
  defaultAmount = 500,
  instituteName = 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র',
  govtSealUrl = '/images/bd-seal.svg',
  onClose,
  onSuccess,
}: PaymentSimulationModalProps) {
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [activeTab, setActiveTab] = useState<GatewayTab>('MOBILE_BANKING');
  const [openUtility, setOpenUtility] = useState<UtilityPanel>(null);
  const [amount, setAmount] = useState<string>(String(defaultAmount > 0 ? defaultAmount : 500));
  const [editingAmount, setEditingAmount] = useState(false);

  // CARDS tab state
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState(applicantName || '');
  const [saveCardHint, setSaveCardHint] = useState(false);
  const [showSaveHelp, setShowSaveHelp] = useState(false);
  const [savedHint, setSavedHint] = useState<SavedGatewayHint | null>(() => {
    try {
      const raw = localStorage.getItem(SAVED_CHECKOUT_KEY);
      return raw ? (JSON.parse(raw) as SavedGatewayHint) : null;
    } catch {
      return null;
    }
  });

  // MOBILE BANKING tab state
  const [selectedWallet, setSelectedWallet] = useState<MfsOption | null>(null);
  const [walletMobile, setWalletMobile] = useState(mobile);
  const [walletOtp, setWalletOtp] = useState('4829');

  // NET BANKING tab state
  const [selectedBank, setSelectedBank] = useState<NetBankOption | null>(null);
  const [bankUserId, setBankUserId] = useState('');
  const [bankRefMobile, setBankRefMobile] = useState(mobile);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    payment: PaymentRecord;
    receipt?: MoneyReceiptRecord | null;
    sms: SmsNotificationRecord | null;
  } | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const isSelectedPrimaryMfs =
    activeTab === 'MOBILE_BANKING' &&
    selectedWallet !== null &&
    isMfsProvider(selectedWallet.id);

  const numericAmount = Math.max(0, Number(amount) || 0);
  const cardDigits = cardNumber.replace(/\D/g, '');
  const detectedCardBrand = detectCardBrand(cardDigits);

  const isCardReady = useMemo(() => {
    return (
      cardDigits.length >= 13 &&
      /^\d{2}\/\d{2}$/.test(cardExpiry) &&
      cardCvv.replace(/\D/g, '').length >= 3 &&
      cardHolder.trim().length >= 2 &&
      numericAmount >= 50
    );
  }, [cardDigits.length, cardExpiry, cardCvv, cardHolder, numericAmount]);

  const isMobileBankingReady = useMemo(() => {
    const clean = walletMobile.replace(/\D/g, '');
    return (
      selectedWallet !== null &&
      clean.length === 11 &&
      clean.startsWith('01') &&
      walletOtp.trim().length >= 4 &&
      numericAmount >= 50
    );
  }, [selectedWallet, walletMobile, walletOtp, numericAmount]);

  const isNetBankingReady = useMemo(() => {
    const clean = bankRefMobile.replace(/\D/g, '');
    return (
      selectedBank !== null &&
      bankUserId.trim().length >= 3 &&
      clean.length === 11 &&
      clean.startsWith('01') &&
      numericAmount >= 50
    );
  }, [selectedBank, bankUserId, bankRefMobile, numericAmount]);

  const canPay =
    activeTab === 'CARDS'
      ? isCardReady
      : activeTab === 'MOBILE_BANKING'
        ? isMobileBankingReady
        : isNetBankingReady;

  function handleBackStep() {
    setErrorMsg(null);
    if (completed) {
      onClose();
      return;
    }
    if (activeTab === 'MOBILE_BANKING' && selectedWallet) {
      setSelectedWallet(null);
      return;
    }
    if (activeTab === 'NET_BANKING' && selectedBank) {
      setSelectedBank(null);
      return;
    }
    onClose();
  }

  function prefillTestCard(brandPrefix: string) {
    if (brandPrefix === 'VISA') {
      setCardNumber('4532 7100 8821 4242');
    } else if (brandPrefix === 'Mastercard') {
      setCardNumber('5412 7512 3412 8899');
    } else if (brandPrefix === 'AMEX') {
      setCardNumber('3782 8224 6310 005');
    } else {
      setCardNumber('6221 2600 1234 5678');
    }
    setCardExpiry('12/28');
    setCardCvv('842');
    if (!cardHolder.trim()) {
      setCardHolder(applicantName || 'TTC APPLICANT');
    }
  }

  async function handleConfirmPayment() {
    setErrorMsg(null);

    if (numericAmount < 50 || numericAmount > 50000) {
      setErrorMsg('সর্বনিম্ন ৫০ টাকা এবং সর্বোচ্চ ৫০,০০০ টাকা ফি প্রদান করা যাবে।');
      return;
    }

    let method: PaymentMethod = 'bKash';
    let channelCategory: PaymentChannelCategory = 'MOBILE_BANKING';
    let providerName = 'bKash';
    let maskedAccount = '';
    let payerMobile = mobile.replace(/\D/g, '');

    if (activeTab === 'CARDS') {
      if (!isCardReady) {
        setErrorMsg('সঠিক কার্ড নম্বর (১৩–১৬ ডিজিট), মেয়াদ (MM/YY), CVC/CVV এবং নাম লিখুন।');
        return;
      }
      method = 'Card';
      channelCategory = 'CARDS';
      providerName = detectedCardBrand;
      maskedAccount = `${detectedCardBrand} •••• ${cardDigits.slice(-4)}`;
      if (saveCardHint) {
        try {
          const hintObj: SavedGatewayHint = {
            cardBrand: detectedCardBrand,
            maskedLast4: cardDigits.slice(-4),
            holderName: cardHolder.trim(),
            expiry: cardExpiry,
          };
          localStorage.setItem(SAVED_CHECKOUT_KEY, JSON.stringify(hintObj));
          setSavedHint(hintObj);
        } catch {
          // Ignore storage error
        }
      }
    } else if (activeTab === 'MOBILE_BANKING') {
      if (!selectedWallet) {
        setErrorMsg('প্রথমে একটি মোবাইল ব্যাংকিং ওয়ালেট (bKash / Nagad / Rocket / Upay) নির্বাচন করুন।');
        return;
      }
      const cleanWalletMob = walletMobile.replace(/\D/g, '');
      if (cleanWalletMob.length !== 11 || !cleanWalletMob.startsWith('01')) {
        setErrorMsg('সঠিক ১১ ডিজিটের মোবাইল ওয়ালেট নম্বর (01XXXXXXXXX) দিন।');
        return;
      }
      if (walletOtp.trim().length < 4) {
        setErrorMsg('৪–৬ ডিজিটের ডেমো OTP / PIN কোড দিন।');
        return;
      }
      method = selectedWallet.backendMethod;
      channelCategory = 'MOBILE_BANKING';
      providerName = selectedWallet.label;
      payerMobile = cleanWalletMob;
      maskedAccount = `${selectedWallet.label} (${cleanWalletMob.slice(0, 3)}••••${cleanWalletMob.slice(-3)})`;
    } else {
      if (!selectedBank) {
        setErrorMsg('অনুগ্রহ করে আপনার ইন্টারনেট ব্যাংকিং ব্যাংক নির্বাচন করুন।');
        return;
      }
      const cleanBankMob = bankRefMobile.replace(/\D/g, '');
      if (bankUserId.trim().length < 3 || cleanBankMob.length !== 11 || !cleanBankMob.startsWith('01')) {
        setErrorMsg('ব্যাংকের ইউজার আইডি ও ১১ ডিজিটের নিবন্ধিত মোবাইল নম্বর দিন।');
        return;
      }
      method = 'Net Banking';
      channelCategory = 'NET_BANKING';
      providerName = selectedBank.label;
      payerMobile = cleanBankMob;
      maskedAccount = `${selectedBank.label} (${bankUserId.trim().slice(0, 12)})`;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refNo,
          mobile,
          method,
          channelCategory,
          providerName,
          maskedAccount,
          payerMobile,
          amount: numericAmount,
          purpose: 'ভর্তি ও নিবন্ধন ফি',
        }),
      });
      const json = (await res.json()) as {
        status: string;
        message?: string;
        payment?: PaymentRecord;
        sms?: SmsNotificationRecord | null;
        application?: ApplicationRecord;
      };

      if (res.ok && json.status === 'success' && json.payment) {
        setCompleted({ payment: json.payment, sms: json.sms || null });
        if (onSuccess) {
          onSuccess({
            payment: json.payment,
            sms: json.sms || null,
            application: json.application,
          });
        }
      } else {
        setErrorMsg(json.message || 'পেমেন্ট সম্পন্ন করা যায়নি।');
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="অনলাইন পেমেন্ট গেটওয়ে চেকআউট"
    >
      {/* SSLCommerz-inspired White Checkout Card with Overlapping Circular Crest */}
      <div className="relative w-full max-w-[430px] mt-10 mb-4 bg-white rounded-xl shadow-2xl overflow-visible border border-[#d6dde6]">
        {/* Top Utility Navigation Bar inside Card */}
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <button
            type="button"
            aria-label="পেছনে যান"
            onClick={handleBackStep}
            className="w-8 h-8 rounded-lg hover:bg-[#f1f5f9] text-[#1e293b] flex items-center justify-center border-0 bg-transparent cursor-pointer"
          >
            <i className="bi bi-chevron-left text-base font-bold" aria-hidden="true"></i>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
              title="ভাষা পরিবর্তন"
              className="px-2 py-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] text-[11px] font-bold text-[#334155] cursor-pointer flex items-center gap-1 whitespace-nowrap"
            >
              <i className="bi bi-translate text-[#3b71ca]" aria-hidden="true"></i>
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
            <button
              type="button"
              aria-label="গেটওয়ে বন্ধ করুন"
              onClick={onClose}
              className="w-8 h-8 rounded-lg hover:bg-[#fee2e2] text-[#64748b] hover:text-[#b91c1c] flex items-center justify-center border-0 bg-transparent cursor-pointer"
            >
              <i className="bi bi-x-lg text-sm" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        {/* Overlapping Circular Institute Seal */}
        <div className="relative flex justify-center -mt-14 mb-2 pointer-events-none">
          <div className="w-20 h-20 rounded-full bg-white border-2 border-[#3b71ca] shadow-md flex items-center justify-center overflow-hidden p-1.5">
            <img
              src={govtSealUrl}
              alt={instituteName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
        </div>

        {/* Merchant Name & Utility Action Row */}
        <div className="text-center px-5 pb-3 space-y-1">
          <h3 className="text-base font-extrabold text-[#1e293b] leading-tight">
            {instituteName}
          </h3>
          <p className="text-[11px] text-[#64748b] tabular-nums">
            {lang === 'en' ? 'Roll' : 'রোল'}: <strong className="text-[#0c3b2e]">{refNo}</strong>
            {courseName ? ` · ${courseName}` : ''}
          </p>

          {!completed && (
            <div className="grid grid-cols-4 gap-2 pt-2 max-w-[290px] mx-auto">
              {(
                [
                  { id: 'support', icon: 'bi-headset', en: 'Support', bn: 'সাপোর্ট' },
                  { id: 'faq', icon: 'bi-question-circle', en: 'FAQ', bn: 'প্রশ্নোত্তর' },
                  { id: 'offers', icon: 'bi-gift', en: 'Offers', bn: 'সুবিধা' },
                  { id: 'account', icon: 'bi-person-check', en: 'Account', bn: 'তথ্য' },
                ] as const
              ).map((item) => {
                const active = openUtility === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOpenUtility(active ? null : item.id)}
                    className={`flex flex-col items-center gap-0.5 py-1 rounded-lg border-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#eff6ff] text-[#1d4ed8]'
                        : 'bg-transparent text-[#475569] hover:text-[#1d4ed8]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full border border-[#cbd5e1] flex items-center justify-center text-xs bg-white">
                      <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    </span>
                    <span className="text-[10px] font-semibold whitespace-nowrap">
                      {lang === 'en' ? item.en : item.bn}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Utility Drawer */}
        {openUtility && !completed && (
          <div className="mx-4 mb-3 p-3 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] text-xs text-[#334155] space-y-1">
            {openUtility === 'support' && (
              <>
                <p className="font-bold text-[#1e293b]">পেমেন্ট গেটওয়ে সাপোর্ট ডেস্ক</p>
                <p className="tabular-nums">হেল্পলাইন: ০১৮১২-৩৪৫৬৭৮ · ইমেইল: fenchuganjttc.bd@gmail.com</p>
              </>
            )}
            {openUtility === 'faq' && (
              <>
                <p className="font-bold text-[#1e293b]">সচরাচর জিজ্ঞাসা</p>
                <p>
                  কার্ড, বিকাশ/নগদ/রকেট বা নেট ব্যাংকিং দিয়ে পেমেন্ট সম্পন্ন হলে সাথে সাথে TrxID এবং নিশ্চিতকরণ SMS পাবেন।
                </p>
              </>
            )}
            {openUtility === 'offers' && (
              <>
                <p className="font-bold text-[#15803d]">০% গেটওয়ে চার্জ (ভর্তি আবেদন ফি)</p>
                <p>সরকারি প্রশিক্ষণ কোর্সের আবেদন ও নিবন্ধন ফিতে কোনো অতিরিক্ত গেটওয়ে চার্জ প্রযোজ্য নয়।</p>
              </>
            )}
            {openUtility === 'account' && (
              <>
                <p className="font-bold text-[#1e293b]">আবেদনকারীর যাচাইকৃত তথ্য</p>
                <p className="tabular-nums">
                  {applicantName || 'আবেদনকারী'} · রোল: {refNo} · মোবাইল: {mobile}
                </p>
              </>
            )}
          </div>
        )}

        {!completed ? (
          <>
            {/* 3-Tab Blue Payment Channel Bar */}
            <div
              className="grid grid-cols-3 bg-[#4d82d6] text-white text-[11px] font-extrabold tracking-wide"
              role="tablist"
            >
              {(
                [
                  { id: 'CARDS', en: 'CARDS', bn: 'কার্ড' },
                  { id: 'MOBILE_BANKING', en: 'MOBILE BANKING', bn: 'মোবাইল ব্যাংকিং' },
                  { id: 'NET_BANKING', en: 'NET BANKING', bn: 'নেট ব্যাংকিং' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`py-2.5 px-1.5 text-center border-0 cursor-pointer transition-colors whitespace-nowrap relative ${
                      isActive
                        ? 'bg-[#3668b8] text-white'
                        : 'bg-transparent text-white/85 hover:bg-white/10'
                    }`}
                  >
                    <span>{lang === 'en' ? tab.en : tab.bn}</span>
                    {isActive && (
                      <span className="absolute bottom-0 left-2 right-2 h-[3px] bg-white rounded-t" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Channel Content Panel */}
            <div className="p-4 sm:p-5 space-y-3.5 min-h-[295px]">
              {/* Payable Fee Row (with edit toggle for custom amount testing) */}
              <div className="flex items-center justify-between text-xs bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-2">
                <span className="font-semibold text-[#475569]">
                  {lang === 'en' ? 'Payable Fee' : 'প্রদেয় ফি'}:
                </span>
                {editingAmount ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={50}
                      max={50000}
                      className="w-24 px-2 py-0.5 text-xs font-bold border border-[#cbd5e1] rounded tabular-nums text-right"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setEditingAmount(false)}
                      className="px-2 py-0.5 rounded bg-[#3668b8] text-white text-[10px] font-bold border-0 cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 tabular-nums">
                    <strong className="text-[#0c3b2e] text-sm">
                      ৳{numericAmount.toFixed(2)} BDT
                    </strong>
                    <button
                      type="button"
                      aria-label="পরিমাণ পরিবর্তন করুন"
                      onClick={() => setEditingAmount(true)}
                      className="text-[11px] font-semibold text-[#3b71ca] bg-transparent border-0 cursor-pointer hover:underline"
                    >
                      {lang === 'en' ? 'Edit' : 'পরিবর্তন'}
                    </button>
                  </div>
                )}
              </div>

              {/* ---------------- TAB 1: CARDS ---------------- */}
              {activeTab === 'CARDS' && (
                <div className="space-y-3">
                  {/* Card Network Icons Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { label: 'VISA', bg: '#1a1f71', fg: '#ffffff' },
                          { label: 'Mastercard', bg: '#eb001b', fg: '#ffffff' },
                          { label: 'AMEX', bg: '#2e77bc', fg: '#ffffff' },
                          { label: 'UnionPay', bg: '#007b84', fg: '#ffffff' },
                          { label: 'NexusPay', bg: '#0f766e', fg: '#ffffff' },
                        ] as const
                      ).map((net) => {
                        const selected = detectedCardBrand === net.label && cardDigits.length > 0;
                        return (
                          <button
                            key={net.label}
                            type="button"
                            onClick={() => prefillTestCard(net.label)}
                            title={`${net.label} টেস্ট নম্বর পূরণ করুন`}
                            style={{ backgroundColor: net.bg, color: net.fg }}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black tracking-tight border cursor-pointer transition-transform ${
                              selected ? 'ring-2 ring-[#3b71ca] scale-105 border-white' : 'border-transparent opacity-90 hover:opacity-100'
                            }`}
                          >
                            {net.label === 'Mastercard' ? 'MC' : net.label}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[11px] font-semibold text-[#3b71ca]">
                      Other Cards
                    </span>
                  </div>

                  {savedHint && (
                    <button
                      type="button"
                      onClick={() => {
                        setCardNumber(`4532 7100 8821 ${savedHint.maskedLast4}`);
                        setCardExpiry(savedHint.expiry);
                        setCardHolder(savedHint.holderName);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg border border-dashed border-[#93c5fd] bg-[#eff6ff] text-[11px] font-bold text-[#1d4ed8] cursor-pointer"
                    >
                      সংরক্ষিত কার্ড ব্যবহার করুন: {savedHint.cardBrand} •••• {savedHint.maskedLast4} ({savedHint.holderName})
                    </button>
                  )}

                  <div>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Enter Card Number"
                      placeholder={lang === 'en' ? 'Enter Card Number' : 'কার্ড নম্বর দিন'}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-semibold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardDisplay(e.target.value))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="MM/YY"
                      placeholder="MM/YY"
                      maxLength={5}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-semibold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    />
                    <div className="relative flex items-center">
                      <input
                        type="password"
                        inputMode="numeric"
                        aria-label="CVC/CVV"
                        placeholder="CVC/CVV"
                        maxLength={4}
                        className="w-full px-3 py-2.5 pr-9 rounded-lg border border-[#cbd5e1] text-sm font-semibold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(sanitizeDigitsInput(e.target.value, 4))}
                      />
                      <i
                        className="bi bi-credit-card-2-back text-[#64748b] absolute right-3 text-base pointer-events-none"
                        aria-hidden="true"
                      ></i>
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      aria-label="Card Holder Name"
                      placeholder={lang === 'en' ? 'Card Holder Name' : 'কার্ডধারীর নাম'}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                    />
                  </div>

                  <div className="flex items-center justify-between border border-[#e2e8f0] rounded-lg px-3 py-2 bg-[#f8fafc] text-xs">
                    <label className="flex items-center gap-2 cursor-pointer text-[#475569] font-medium">
                      <input
                        type="checkbox"
                        checked={saveCardHint}
                        onChange={(e) => setSaveCardHint(e.target.checked)}
                      />
                      <span>Save card &amp; remember me</span>
                    </label>
                    <button
                      type="button"
                      aria-label="নিরাপত্তা তথ্য"
                      onClick={() => setShowSaveHelp((prev) => !prev)}
                      className="w-5 h-5 rounded-full border border-[#f59e0b] text-[#d97706] text-[11px] font-bold flex items-center justify-center bg-white cursor-pointer"
                    >
                      ?
                    </button>
                  </div>

                  {showSaveHelp && (
                    <p className="text-[11px] text-[#64748b] bg-[#fffbeb] border border-[#fde68a] rounded-lg px-3 py-2">
                      নিরাপত্তার স্বার্থে পূর্ণাঙ্গ কার্ড নম্বর বা CVV কখনোই সংরক্ষণ করা হয় না; শুধুমাত্র শেষ ৪ ডিজিট হিন্ট হিসেবে রাখা হয়।
                    </p>
                  )}
                </div>
              )}

              {/* ---------------- TAB 2: MOBILE BANKING ---------------- */}
              {activeTab === 'MOBILE_BANKING' && (
                <div className="space-y-3">
                  {!selectedWallet ? (
                    <>
                      <p className="text-center text-[11px] text-[#64748b] font-medium">
                        {lang === 'en'
                          ? 'Select a Mobile Banking Wallet to proceed'
                          : 'পেমেন্ট করতে আপনার মোবাইল ওয়ালেট নির্বাচন করুন'}
                      </p>
                      <div className="grid grid-cols-3 border border-[#e2e8f0] rounded-lg overflow-hidden divide-x divide-y divide-[#e2e8f0] bg-white">
                        {MFS_WALLETS.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setSelectedWallet(w);
                              setErrorMsg(null);
                            }}
                            className="p-3 flex flex-col items-center justify-center gap-1.5 bg-white hover:bg-[#f8fafc] cursor-pointer border-0 transition-colors"
                          >
                            <span
                              style={{ backgroundColor: w.color }}
                              className="w-9 h-9 rounded-lg text-white text-xs font-black flex items-center justify-center shadow-xs"
                            >
                              {w.shortCode}
                            </span>
                            <span className="text-xs font-extrabold text-[#1e293b] leading-tight">
                              {w.label}
                            </span>
                            <span className="text-[10px] text-[#64748b] leading-none">
                              {w.subLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : isMfsProvider(selectedWallet.id) ? (
                    <MfsOnlineCheckoutPanel
                      provider={selectedWallet.id}
                      refNo={refNo}
                      mobile={mobile}
                      courseName={courseName}
                      fallbackAmount={numericAmount || 500}
                      onChangeProvider={() => {
                        setSelectedWallet(null);
                        setErrorMsg(null);
                      }}
                      onVerified={({ payment, receipt, sms }) => {
                        setCompleted({ payment, receipt: receipt || null, sms });
                        onSuccess?.({ payment, sms });
                      }}
                    />
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
                        <div className="flex items-center gap-2.5">
                          <span
                            style={{ backgroundColor: selectedWallet.color }}
                            className="w-9 h-9 rounded-lg text-white text-xs font-black flex items-center justify-center shrink-0"
                          >
                            {selectedWallet.shortCode}
                          </span>
                          <div>
                            <p className="text-sm font-extrabold text-[#1e293b]">
                              {selectedWallet.label} ({selectedWallet.subLabel})
                            </p>
                            <p className="text-[11px] text-[#64748b]">Merchant Payment Gateway</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedWallet(null)}
                          className="text-xs font-bold text-[#3b71ca] bg-transparent border-0 cursor-pointer hover:underline whitespace-nowrap"
                        >
                          পরিবর্তন
                        </button>
                      </div>

                      <div>
                        <label className="form-label text-xs" htmlFor="gwWalletNum">
                          Your {selectedWallet.label} Account Number <span className="req">*</span>
                        </label>
                        <input
                          id="gwWalletNum"
                          type="tel"
                          maxLength={16}
                          inputMode="tel"
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-bold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                          value={walletMobile}
                          onChange={(e) => setWalletMobile(sanitizePhoneInput(e.target.value))}
                        />
                      </div>
                      <div>
                        <label className="form-label text-xs" htmlFor="gwWalletOtp">
                          Verification OTP / Demo PIN <span className="req">*</span>
                        </label>
                        <input
                          id="gwWalletOtp"
                          type="password"
                          maxLength={6}
                          inputMode="numeric"
                          placeholder="4-6 digit OTP"
                          className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-bold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                          value={walletOtp}
                          onChange={(e) => setWalletOtp(sanitizeDigitsInput(e.target.value, 6))}
                        />
                        <p className="text-[11px] text-[#64748b] mt-1">
                          ডেমো OTP আগে থেকেই বসানো আছে; নিচের PAY বাটনে ক্লিক করলেই লেনদেন সম্পন্ন ও SMS পাঠানো হবে।
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ---------------- TAB 3: NET BANKING ---------------- */}
              {activeTab === 'NET_BANKING' && (
                <div className="space-y-3">
                  {!selectedBank ? (
                    <>
                      <p className="text-center text-[11px] text-[#64748b] font-medium">
                        {lang === 'en'
                          ? 'Choose your Internet Banking portal'
                          : 'আপনার ইন্টারনেট ব্যাংকিং ব্যাংক নির্বাচন করুন'}
                      </p>
                      <div className="grid grid-cols-3 border border-[#e2e8f0] rounded-lg overflow-hidden divide-x divide-y divide-[#e2e8f0] bg-white">
                        {NET_BANKS.map((bank) => (
                          <button
                            key={bank.id}
                            type="button"
                            onClick={() => {
                              setSelectedBank(bank);
                              setErrorMsg(null);
                            }}
                            className="p-3 flex flex-col items-center justify-center gap-1.5 bg-white hover:bg-[#f8fafc] cursor-pointer border-0 transition-colors"
                          >
                            <span
                              style={{ backgroundColor: bank.color }}
                              className="w-10 h-8 rounded-md text-white text-[10px] font-black flex items-center justify-center shadow-xs"
                            >
                              {bank.shortCode}
                            </span>
                            <span className="text-[11px] font-extrabold text-[#1e293b] leading-tight text-center">
                              {bank.label}
                            </span>
                            <span className="text-[10px] text-[#64748b] leading-none text-center">
                              {bank.subLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
                        <div className="flex items-center gap-2.5">
                          <span
                            style={{ backgroundColor: selectedBank.color }}
                            className="w-10 h-8 rounded-md text-white text-[10px] font-black flex items-center justify-center shrink-0"
                          >
                            {selectedBank.shortCode}
                          </span>
                          <div>
                            <p className="text-sm font-extrabold text-[#1e293b]">
                              {selectedBank.label}
                            </p>
                            <p className="text-[11px] text-[#64748b]">{selectedBank.subLabel} Internet Banking</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedBank(null)}
                          className="text-xs font-bold text-[#3b71ca] bg-transparent border-0 cursor-pointer hover:underline whitespace-nowrap"
                        >
                          ব্যাংক বদলান
                        </button>
                      </div>

                      <div>
                        <label className="form-label text-xs" htmlFor="gwBankUid">
                          Internet Banking User ID / A/C Ref <span className="req">*</span>
                        </label>
                        <input
                          id="gwBankUid"
                          type="text"
                          placeholder="e.g. fenchuganj.user99 বা A/C-4412"
                          className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-semibold text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                          value={bankUserId}
                          onChange={(e) => setBankUserId(e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="form-label text-xs" htmlFor="gwBankMob">
                          Registered Mobile (OTP Alert) <span className="req">*</span>
                        </label>
                        <input
                          id="gwBankMob"
                          type="tel"
                          maxLength={16}
                          inputMode="tel"
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2.5 rounded-lg border border-[#cbd5e1] text-sm font-bold tabular-nums text-[#1e293b] focus:outline-none focus:border-[#3b71ca]"
                          value={bankRefMobile}
                          onChange={(e) => setBankRefMobile(sanitizePhoneInput(e.target.value))}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="status-banner st-danger mb-0 text-xs">
                  <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Full-Width Sticky Bottom PAY Button (hidden when bKash/Nagad/Rocket dedicated panel is active) */}
            {!isSelectedPrimaryMfs && (
              <button
                type="button"
                disabled={submitting || !canPay}
                onClick={() => void handleConfirmPayment()}
                className={`w-full py-3.5 px-4 rounded-b-xl text-sm font-extrabold tracking-wide border-0 cursor-pointer transition-colors flex items-center justify-center gap-2 tabular-nums ${
                  canPay
                    ? 'bg-[#3668b8] hover:bg-[#2a5599] text-white'
                    : 'bg-[#cfd5dc] text-[#475569]'
                }`}
              >
                <i className="bi bi-hand-index-thumb-fill" aria-hidden="true"></i>
                <span>
                  {submitting
                    ? 'PROCESSING PAYMENT...'
                    : `PAY ${numericAmount.toFixed(2)} BDT`}
                </span>
              </button>
            )}
          </>
        ) : (
          /* Verified Gateway Payment Receipt + Auto-SMS View */
          <div className="p-5 space-y-4">
            <div className="status-banner st-success mb-0 text-xs">
              <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
              <span>
                পেমেন্ট গেটওয়ে ট্রানজেকশন সফল হয়েছে এবং নিবন্ধিত নম্বরে নিশ্চিতকরণ SMS পাঠানো হয়েছে।
              </span>
            </div>

            <div className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                <span className="text-[var(--muted)]">ট্রানজেকশন আইডি (TrxID)</span>
                <strong className="text-[var(--green-900)] text-sm">{completed.payment.trxId}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">গেটওয়ে চ্যানেল ও মাধ্যম</span>
                <strong className="text-[var(--ink)]">
                  {completed.payment.providerName || completed.payment.method}
                  {completed.payment.maskedAccount ? ` · ${completed.payment.maskedAccount}` : ''}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">পরিশোধিত পরিমাণ</span>
                <strong className="text-[var(--ok)]">৳{completed.payment.amount}.00 BDT</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">রিকনসিলিয়েশন স্ট্যাটাস</span>
                <strong className="text-[var(--ok)]">
                  {completed.payment.reconciliationStatus || 'যাচাইকৃত'} ✓
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">সময়</span>
                <span className="text-[var(--ink)]">{completed.payment.paidAt}</span>
              </div>
              {completed.receipt && (
                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2">
                  <span className="text-[var(--muted)]">ইস্যুকৃত রিসিট নং</span>
                  <strong className="text-[var(--green-900)]">{completed.receipt.receiptNo}</strong>
                </div>
              )}
            </div>

            {completed.sms && (
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-[var(--green-900)]">
                  স্বয়ংক্রিয় SMS ডেলিভারি প্রিভিউ
                </p>
                <SimulatedSmsCard sms={completed.sms} />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setShowReceiptModal(true)}
                className="px-4 py-2 rounded-xl border border-[var(--green-900)] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <i className="bi bi-qr-code-scan mr-1" aria-hidden="true"></i>
                QR মানি রিসিট ও PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
              >
                সম্পন্ন হয়েছে
              </button>
            </div>
          </div>
        )}
      </div>

      {showReceiptModal && completed && (
        <MoneyReceiptModal
          payment={completed.receipt ? undefined : completed.payment}
          customReceipt={completed.receipt || undefined}
          settings={{ ...DEFAULT_SITE_SETTINGS, instituteNameBn: instituteName, govtSealUrl }}
          onClose={() => setShowReceiptModal(false)}
        />
      )}
    </div>
  );
}

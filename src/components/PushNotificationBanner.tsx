import { usePushNotifications } from '../hooks/usePushNotifications';

interface PushNotificationBannerProps {
  token: string;
  showAdmissionToggle?: boolean;
  compact?: boolean;
}

export function PushNotificationBanner({
  token,
  showAdmissionToggle = true,
  compact = false,
}: PushNotificationBannerProps) {
  const push = usePushNotifications(token);

  if (!token) return null;

  if (!push.supported) {
    if (compact) return null;
    return (
      <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] text-xs text-[var(--muted)] flex items-center gap-2">
        <i className="bi bi-bell-slash shrink-0" aria-hidden="true"></i>
        <span>আপনার বর্তমান ব্রাউজারটি রিয়েল-টাইম ওয়েব পুশ নোটিফিকেশন সমর্থন করে না।</span>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-3.5 rounded-xl border border-[#b6dfc7] bg-[#f4fbf7] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              push.subscribed
                ? 'bg-[var(--green-900)] text-white'
                : 'bg-white border border-[#b6dfc7] text-[var(--green-900)]'
            }`}
          >
            <i
              className={`bi ${push.subscribed ? 'bi-bell-fill' : 'bi-bell'} text-sm`}
              aria-hidden="true"
            ></i>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[var(--green-900)] leading-snug">
              {push.subscribed
                ? `রিয়েল-টাইম ব্রাউজার নোটিফিকেশন চালু (${push.deviceCount}টি ডিভাইস)`
                : 'রিয়েল-টাইম ব্রাউজার পুশ নোটিফিকেশন'}
            </p>
            <p className="text-[11px] text-[#355243] leading-snug">
              {push.permission === 'denied'
                ? 'ব্রাউজার সেটিংস থেকে এই সাইটের নোটিফিকেশন অনুমতি ব্লক করা আছে।'
                : push.subscribed
                  ? 'নতুন অভ্যন্তরীণ মেইল বা ভর্তি স্ট্যাটাস পরিবর্তন হলে সাথে সাথে ব্রাউজারে অ্যালার্ট পাবেন।'
                  : 'ট্যাব বন্ধ থাকলেও নতুন মেইল ও ভর্তি আবেদনের আপডেট তাৎক্ষণিকভাবে জানতে চালু করুন।'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!push.subscribed ? (
            <button
              type="button"
              disabled={push.busy || push.permission === 'denied'}
              onClick={() => void push.subscribe()}
              className="px-3 py-1.5 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:bg-[var(--green-700)] disabled:opacity-55"
            >
              <i className="bi bi-bell-fill mr-1" aria-hidden="true"></i>
              {push.busy ? 'চালু হচ্ছে...' : 'পুশ চালু করুন'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={push.busy}
                onClick={() => void push.sendTestPush()}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#9fd4b6] text-[var(--green-900)] text-[11px] font-bold cursor-pointer hover:bg-[var(--green-50)] disabled:opacity-55"
              >
                <i className="bi bi-send-check mr-1" aria-hidden="true"></i>
                টেস্ট পাঠান
              </button>
              <button
                type="button"
                disabled={push.busy}
                onClick={() => void push.unsubscribe()}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[var(--line)] text-[var(--muted)] text-[11px] font-bold cursor-pointer hover:text-[var(--bad)] hover:border-red-200 disabled:opacity-55"
              >
                বন্ধ করুন
              </button>
            </>
          )}
        </div>
      </div>

      {push.subscribed && (
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#d4e9dd] text-[11px] font-semibold text-[var(--ink)]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[var(--green-900)]"
              checked={push.prefs.internalMail}
              disabled={push.busy}
              onChange={(e) => void push.updatePrefs({ internalMail: e.target.checked })}
            />
            অভ্যন্তরীণ মেইল অ্যালার্ট
          </label>
          {showAdmissionToggle && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                className="accent-[var(--green-900)]"
                checked={push.prefs.admissionStatus}
                disabled={push.busy}
                onChange={(e) => void push.updatePrefs({ admissionStatus: e.target.checked })}
              />
              ভর্তি স্ট্যাটাস আপডেট
            </label>
          )}
        </div>
      )}

      {push.error && (
        <p className="text-[11px] font-semibold text-[#b42318] flex items-center gap-1">
          <i className="bi bi-exclamation-circle-fill shrink-0" aria-hidden="true"></i>
          <span>{push.error}</span>
        </p>
      )}
      {push.statusMessage && !push.error && (
        <p className="text-[11px] font-semibold text-[#059669] flex items-center gap-1">
          <i className="bi bi-check-circle-fill shrink-0" aria-hidden="true"></i>
          <span>{push.statusMessage}</span>
        </p>
      )}
    </div>
  );
}

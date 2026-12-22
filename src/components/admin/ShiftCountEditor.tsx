import { buildShiftSlots, SHIFT_PRESET_TEMPLATES } from '../../utils/batchConfig';

interface ShiftCountEditorProps {
  idPrefix: string;
  label?: string;
  shifts: string[];
  onChange: (nextShifts: string[]) => void;
  helperText?: string;
}

export function ShiftCountEditor({
  idPrefix,
  label = 'শিফট সংখ্যা ও নাম/সময়',
  shifts,
  onChange,
  helperText = 'আপনি যতটি শিফট দেবেন, আবেদন ফর্মে ঠিক সেই কয়টি শিফটই দেখাবে।',
}: ShiftCountEditorProps) {
  const safeShifts = shifts.length > 0 ? shifts : [''];

  function handleCountChange(nextCount: number) {
    const clamped = Math.max(1, Math.min(10, nextCount));
    onChange(buildShiftSlots(clamped, safeShifts));
  }

  function handleUpdateShift(index: number, value: string) {
    const next = [...safeShifts];
    next[index] = value;
    onChange(next);
  }

  function handleAddShift() {
    if (safeShifts.length >= 10) return;
    const suggestion =
      SHIFT_PRESET_TEMPLATES.find((tpl) => !safeShifts.includes(tpl)) ||
      `শিফট-${safeShifts.length + 1}`;
    onChange([...safeShifts, suggestion]);
  }

  function handleRemoveShift(index: number) {
    if (safeShifts.length <= 1) {
      onChange(['']);
      return;
    }
    onChange(safeShifts.filter((_, i) => i !== index));
  }

  return (
    <div className="p-3 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="form-label mb-0" htmlFor={`${idPrefix}-count`}>
          {label} <span className="text-[11px] font-bold text-[var(--green-700)]">({safeShifts.length}টি)</span>
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {[1, 2, 3, 4].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => handleCountChange(count)}
              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                safeShifts.length === count
                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:border-[var(--green-700)]'
              }`}
            >
              {count}টি
            </button>
          ))}
          <input
            id={`${idPrefix}-count`}
            type="number"
            min={1}
            max={10}
            aria-label="শিফট সংখ্যা"
            value={safeShifts.length}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num) && num >= 1) handleCountChange(num);
            }}
            className="w-14 px-2 py-0.5 rounded-md border border-[var(--line)] bg-white text-[11px] font-bold text-center tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        {safeShifts.map((shiftValue, idx) => (
          <div key={`${idPrefix}-${idx}`} className="flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-md bg-[var(--green-50)] border border-[#c5dfd2] text-[11px] font-extrabold text-[var(--green-900)] grid place-items-center shrink-0 tabular-nums">
              {idx + 1}
            </span>
            <input
              type="text"
              className="form-control py-1.5 text-xs flex-1 min-w-0"
              placeholder={SHIFT_PRESET_TEMPLATES[idx] || `শিফট-${idx + 1} (যেমন: সকাল ৯টা–১টা)`}
              value={shiftValue}
              onChange={(e) => handleUpdateShift(idx, e.target.value)}
            />
            {safeShifts.length > 1 && (
              <button
                type="button"
                aria-label={`শিফট ${idx + 1} মুছুন`}
                onClick={() => handleRemoveShift(idx)}
                className="w-7 h-7 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] grid place-items-center cursor-pointer shrink-0"
              >
                <i className="bi bi-x-lg text-[10px]" aria-hidden="true"></i>
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-[11px] text-[var(--muted)]">{helperText}</p>
        {safeShifts.length < 10 && (
          <button
            type="button"
            onClick={handleAddShift}
            className="px-2.5 py-1 rounded-lg border border-[#c5dfd2] bg-white text-[11px] font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap"
          >
            <i className="bi bi-plus-lg mr-1" aria-hidden="true"></i>শিফট যোগ
          </button>
        )}
      </div>
    </div>
  );
}

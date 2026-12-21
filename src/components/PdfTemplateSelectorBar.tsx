import { PDF_TEMPLATES, getPdfTemplateMeta } from '../data/pdfTemplates';
import type { PdfTemplateId } from '../types';

interface PdfTemplateSelectorBarProps {
  value: PdfTemplateId;
  onChange: (next: PdfTemplateId) => void;
  label?: string;
  compact?: boolean;
}

export function PdfTemplateSelectorBar({
  value,
  onChange,
  label = 'টেমপ্লেট',
  compact = false,
}: PdfTemplateSelectorBarProps) {
  const active = getPdfTemplateMeta(value);

  return (
    <div
      className={`no-print inline-flex items-center gap-2 ${
        compact ? '' : 'px-2.5 py-1.5 rounded-xl bg-white border border-[var(--line)]'
      }`}
    >
      <span
        className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15"
        style={{ background: active.swatchGradient }}
        aria-hidden="true"
      />
      <label className="text-[11px] font-bold text-[var(--muted)] whitespace-nowrap shrink-0">
        {label}:
      </label>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as PdfTemplateId)}
        className="text-xs font-extrabold text-[var(--ink)] bg-transparent border-0 outline-none cursor-pointer pr-1"
      >
        {PDF_TEMPLATES.map((tpl) => (
          <option key={tpl.id} value={tpl.id}>
            {tpl.nameBn} ({tpl.nameEn})
          </option>
        ))}
      </select>
    </div>
  );
}

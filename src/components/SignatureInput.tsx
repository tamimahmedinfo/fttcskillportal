import { useRef, useState } from 'react';
import Swal from 'sweetalert2';

interface SignatureInputProps {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (dataUrl: string) => void;
  helperText?: string;
}

export function SignatureInput({
  id,
  label,
  required = false,
  value,
  onChange,
  helperText,
}: SignatureInputProps) {
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);

  function getPoint(ev: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(ev: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(ev.pointerId);
    const pt = getPoint(ev);
    drawingRef.current = true;
    hasStrokeRef.current = true;
    ctx.strokeStyle = '#0c1a14';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  }

  function handlePointerMove(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(ev);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function handlePointerEnd() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    onChange(canvas.toDataURL('image/png'));
  }

  function handleClearCanvas() {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    onChange('');
  }

  function handleUploadFile(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type.toLowerCase())) {
      void Swal.fire({
        icon: 'warning',
        title: 'ভুল ফরম্যাট',
        text: 'স্বাক্ষরের জন্য শুধুমাত্র PNG, JPG বা WEBP ছবি আপলোড করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      ev.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      void Swal.fire({
        icon: 'warning',
        title: 'ফাইল বড়',
        text: 'স্বাক্ষরের ছবির সাইজ সর্বোচ্চ ২ মেগাবাইটের মধ্যে হতে হবে।',
        confirmButtonColor: '#0c3b2e',
      });
      ev.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result) onChange(result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="p-3.5 rounded-xl border border-[var(--line)] bg-[#fafbf9] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="form-label mb-0" htmlFor={mode === 'upload' ? `${id}Upload` : id}>
          {label} {required && <span className="req">*</span>}
        </label>
        <div className="inline-flex bg-[#e5ebe7] p-0.5 rounded-lg gap-0.5">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border-0 cursor-pointer transition-colors ${
              mode === 'draw'
                ? 'bg-white text-[var(--green-900)] shadow-sm'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            <i className="bi bi-pen mr-1" aria-hidden="true"></i>আঁকুন
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border-0 cursor-pointer transition-colors ${
              mode === 'upload'
                ? 'bg-white text-[var(--green-900)] shadow-sm'
                : 'bg-transparent text-[var(--muted)]'
            }`}
          >
            <i className="bi bi-upload mr-1" aria-hidden="true"></i>আপলোড
          </button>
        </div>
      </div>

      {mode === 'draw' ? (
        <div className="space-y-2">
          <canvas
            id={id}
            ref={canvasRef}
            width={460}
            height={130}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            aria-label={label}
            className="w-full h-28 bg-white border-[1.5px] border-dashed border-[#9fb0a5] rounded-xl cursor-crosshair touch-none block"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--muted)]">
              মাউস বা আঙুল দিয়ে উপরের ঘরে স্বাক্ষর করুন
            </span>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[11px] font-bold text-[var(--ink)] cursor-pointer hover:bg-[var(--paper)]"
            >
              মুছে আবার আঁকুন
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label
            htmlFor={`${id}Upload`}
            className="flex flex-col items-center justify-center p-4 bg-white border-[1.5px] border-dashed border-[#9fb0a5] rounded-xl cursor-pointer hover:bg-[var(--green-50)] transition-colors text-center"
          >
            <i className="bi bi-image text-xl text-[var(--green-700)] mb-1" aria-hidden="true"></i>
            <span className="text-xs font-bold text-[var(--ink)]">
              স্বাক্ষরের ছবি নির্বাচন করুন (PNG / JPG / WEBP)
            </span>
            <input
              id={`${id}Upload`}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleUploadFile}
            />
          </label>
        </div>
      )}

      {value && (
        <div className="flex items-center justify-between gap-3 bg-white border border-[#c5dfd2] rounded-lg px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-bold text-[var(--ok)] whitespace-nowrap">
              <i className="bi bi-check-circle-fill mr-1" aria-hidden="true"></i>সংযুক্ত:
            </span>
            <img
              src={value}
              alt={`${label} প্রিভিউ`}
              className="h-9 max-w-[140px] object-contain"
            />
          </div>
          <button
            type="button"
            onClick={handleClearCanvas}
            className="text-[11px] font-bold text-[var(--bad)] bg-transparent border-0 cursor-pointer whitespace-nowrap"
          >
            সরান
          </button>
        </div>
      )}

      {helperText && <p className="text-[11px] text-[var(--muted)] mb-0">{helperText}</p>}
    </div>
  );
}

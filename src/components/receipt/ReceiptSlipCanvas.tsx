import { numberToBengaliWords, numberToEnglishWords } from '../../data/moneyReceipt';
import { computeReceiptTotals } from '../../data/moneyReceipt';
import type { MoneyReceiptLineItem, ReceiptDesignConfig, SiteSettings } from '../../types';
import { getLogoRadius, hexToRgba, resolveReceiptLogos } from '../../utils/receiptDesign';

export interface ReceiptSlipCanvasProps {
  settings: SiteSettings;
  design: ReceiptDesignConfig;
  receiptTitleBn: string;
  receiptTitleEn: string;
  receiptNo: string;
  copyLabel?: string;
  issuedDate: string;
  payerName: string;
  payerRef: string;
  mobile: string;
  courseName: string;
  batchTitle: string;
  method: string;
  trxRef: string;
  items: MoneyReceiptLineItem[];
  discount: number;
  paidAmount: number;
  remarks: string;
  qrDataUrl?: string;
  issuedBy?: string;
  compact?: boolean;
  blankMode?: boolean;
  forceTemplate?: ReceiptDesignConfig['defaultTemplate'];
}

export function ReceiptSlipCanvas({
  settings,
  design,
  receiptTitleBn,
  receiptTitleEn,
  receiptNo,
  copyLabel,
  issuedDate,
  payerName,
  payerRef,
  mobile,
  courseName,
  batchTitle,
  method,
  trxRef,
  items,
  discount,
  paidAmount,
  remarks,
  qrDataUrl,
  issuedBy,
  compact = false,
  blankMode = false,
  forceTemplate,
}: ReceiptSlipCanvasProps) {
  const activeTemplate = forceTemplate || design.defaultTemplate;
  const isMinimal = activeTemplate === 'minimal';
  const isGovtBorder = activeTemplate === 'govt_border';
  const isModernCard = activeTemplate === 'modern_card';

  const primaryColor = isMinimal ? '#111827' : design.primaryColor || '#0c3b2e';
  const accentColor = isMinimal ? '#374151' : design.accentColor || '#f59e0b';
  const softPrimaryBg = isMinimal ? '#f3f4f6' : hexToRgba(primaryColor, 0.08);
  const tintHeaderBg = isMinimal ? '#f3f4f6' : hexToRgba(primaryColor, 0.07);
  const borderColor = isMinimal ? '#111827' : primaryColor;

  const scaleFactor = design.fontScale === 'compact' ? 0.92 : design.fontScale === 'large' ? 1.09 : 1;
  const fs = (px: number) => `${Math.round(px * scaleFactor * 10) / 10}px`;

  const totals = computeReceiptTotals(items, discount, paidAmount);
  const { primary: primaryLogo, secondary: secondaryLogo } = resolveReceiptLogos(design, settings);
  const logoRadius = getLogoRadius(design.logoShape);
  const logoSize = compact ? Math.max(32, Math.round(design.logoSizePx * 0.8)) : design.logoSizePx;
  const hasSecondary = Boolean(secondaryLogo && (design.showSecondaryLogo || design.logoLayout === 'dual'));

  // Outer Border style resolution
  const outerBorderCss = (() => {
    if (isGovtBorder || design.borderStyle === 'double') {
      return `4px double ${borderColor}`;
    }
    if (design.borderStyle === 'dashed') {
      return `1.5px dashed ${borderColor}`;
    }
    if (design.borderStyle === 'minimal') {
      return '1px solid #cbd5e1';
    }
    return `1.5px solid ${borderColor}`;
  })();

  const outerRadius =
    isModernCard || design.borderStyle === 'rounded'
      ? '14px'
      : isGovtBorder || design.borderStyle === 'double'
        ? '4px'
        : '8px';

  const headerMode = isMinimal ? 'white' : isModernCard ? (design.headerBgStyle === 'white' ? 'solid' : design.headerBgStyle) : design.headerBgStyle;
  const isSolidHeader = headerMode === 'solid';
  const headerBg = isSolidHeader
    ? primaryColor
    : headerMode === 'tinted'
      ? tintHeaderBg
      : '#ffffff';
  const headerTextMain = isSolidHeader ? '#ffffff' : primaryColor;
  const headerTextSub = isSolidHeader ? 'rgba(255,255,255,0.88)' : '#334155';
  const headerBadgeBg = isSolidHeader ? '#ffffff' : softPrimaryBg;
  const headerBadgeBorder = isSolidHeader ? accentColor : primaryColor;
  const headerBadgeColor = isSolidHeader ? primaryColor : primaryColor;

  const showDualLogos = design.logoLayout === 'dual' && Boolean(secondaryLogo || primaryLogo);
  const logoEl = (src: string, alt: string) => (
    <div
      style={{
        width: `${logoSize}px`,
        height: `${logoSize}px`,
        borderRadius: logoRadius,
        overflow: 'hidden',
        flexShrink: 0,
        backgroundColor: isSolidHeader ? 'rgba(255,255,255,0.95)' : 'transparent',
        padding: isSolidHeader ? '3px' : '0px',
        display: 'grid',
        placeItems: 'center',
        border:
          design.logoShape === 'circle' || design.logoShape === 'rounded'
            ? `1px solid ${isSolidHeader ? 'rgba(255,255,255,0.4)' : hexToRgba(primaryColor, 0.22)}`
            : 'none',
      }}
    >
      <img
        src={src}
        alt={alt}
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
      />
    </div>
  );

  // Thermal 80mm POS template
  if (activeTemplate === 'thermal') {
    return (
      <div
        style={{
          maxWidth: '330px',
          margin: '0 auto',
          border: '1px dashed #111827',
          borderRadius: '6px',
          padding: '14px',
          backgroundColor: '#ffffff',
          color: '#111827',
          fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
          fontSize: fs(10.5),
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div style={{ textAlign: 'center', borderBottom: '1px dashed #111827', paddingBottom: '8px', marginBottom: '8px' }}>
          {primaryLogo && (
            <img
              src={primaryLogo}
              alt="Logo"
              style={{
                width: `${Math.min(48, design.logoSizePx)}px`,
                height: `${Math.min(48, design.logoSizePx)}px`,
                objectFit: 'contain',
                borderRadius: logoRadius,
                margin: '0 auto 4px',
                display: 'block',
              }}
            />
          )}
          <div style={{ fontWeight: 800, fontSize: fs(13), lineHeight: 1.25 }}>
            {settings.instituteNameBn || 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র'}
          </div>
          <div style={{ fontSize: fs(9.5), color: '#374151' }}>{settings.addressBn}</div>
          <div style={{ fontWeight: 800, fontSize: fs(10), marginTop: '4px', letterSpacing: '0.04em' }}>
            *** {receiptTitleBn} ***
          </div>
          {copyLabel && <div style={{ fontSize: fs(9), fontWeight: 700, marginTop: '2px' }}>[{copyLabel}]</div>}
        </div>

        <div style={{ lineHeight: 1.55, marginBottom: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>রশিদ নং:</span>
            <strong>{receiptNo}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>তারিখ:</span>
            <span>{blankMode ? '____/____/২০__' : issuedDate}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
            <span>নাম:</span>
            <strong style={{ textAlign: 'right' }}>{blankMode ? '____________' : payerName || '—'}</strong>
          </div>
          {payerRef && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>রোল/আইডি:</span>
              <span>{payerRef}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>মাধ্যম:</span>
            <span>{blankMode ? 'নগদ / MFS' : method}</span>
          </div>
        </div>

        <div style={{ borderTop: '1px dashed #111827', borderBottom: '1px dashed #111827', padding: '6px 0', marginBottom: '6px' }}>
          {items.map((it, i) => (
            <div key={it.id || i} style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '2px' }}>
              <span>
                {it.title} ×{blankMode ? '_' : it.qty}
              </span>
              <strong style={{ whiteSpace: 'nowrap' }}>
                {blankMode ? '____' : `৳${(Number(it.qty) * Number(it.unitPrice)).toLocaleString('en-IN')}`}
              </strong>
            </div>
          ))}
        </div>

        <div style={{ lineHeight: 1.5 }}>
          {!blankMode && discount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>ছাড়:</span>
              <span>-৳{discount.toLocaleString('en-IN')}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: fs(12), borderTop: '1px dashed #111827', paddingTop: '4px', marginTop: '3px' }}>
            <span>পরিশোধিত:</span>
            <span>{blankMode ? '৳ ______' : `৳${totals.paidAmount.toLocaleString('en-IN')}`}</span>
          </div>
          {!blankMode && totals.dueAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span>বকেয়া:</span>
              <span>৳{totals.dueAmount.toLocaleString('en-IN')}</span>
            </div>
          )}
        </div>

        {!blankMode && (
          <div style={{ textAlign: 'center', fontSize: fs(9.5), borderTop: '1px dashed #111827', marginTop: '6px', paddingTop: '5px' }}>
            {numberToBengaliWords(totals.paidAmount)}
          </div>
        )}
        {design.showQrCode && qrDataUrl && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '8px' }}>
            <img src={qrDataUrl} alt="QR" style={{ width: '62px', height: '62px' }} />
            <span style={{ fontSize: fs(8.5), color: '#475569' }}>যাচাই করতে স্ক্যান করুন</span>
          </div>
        )}
        {design.footerNote && (
          <div style={{ textAlign: 'center', fontSize: fs(8.5), color: '#4b5563', marginTop: '6px', lineHeight: 1.35 }}>
            {design.footerNote}
          </div>
        )}
      </div>
    );
  }

  // Standard / Govt Border / Modern Card / Minimal layout
  return (
    <div
      style={{
        border: outerBorderCss,
        borderRadius: outerRadius,
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
        position: 'relative',
        overflow: 'hidden',
        padding: isSolidHeader ? '0px' : compact ? '11px 14px' : '16px 20px',
      }}
    >
      {/* Accent bar on modern card */}
      {(isModernCard || design.borderStyle === 'minimal') && !isMinimal && (
        <div
          style={{
            height: isModernCard ? '5px' : '3px',
            background: `linear-gradient(90deg, ${primaryColor}, ${accentColor})`,
          }}
        />
      )}

      {/* Govt inner ornamental frame */}
      {isGovtBorder && !isSolidHeader && (
        <div
          style={{
            position: 'absolute',
            inset: '5px',
            border: `1px solid ${hexToRgba(accentColor, 0.55)}`,
            borderRadius: '2px',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Watermark */}
      {design.showWatermark && !isMinimal && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
            zIndex: 0,
            opacity: design.watermarkOpacity,
          }}
        >
          {design.watermarkType === 'logo' && primaryLogo ? (
            <img
              src={primaryLogo}
              alt=""
              style={{ width: compact ? '130px' : '180px', height: compact ? '130px' : '180px', objectFit: 'contain' }}
            />
          ) : (
            <div
              style={{
                transform: 'rotate(-20deg)',
                fontSize: compact ? '28px' : '40px',
                fontWeight: 900,
                color: primaryColor,
                letterSpacing: '0.06em',
                textAlign: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              {design.watermarkText || settings.instituteNameBn || 'ফেঞ্চুগঞ্জ টিটিসি'}
            </div>
          )}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          backgroundColor: headerBg,
          borderBottom: isSolidHeader ? `3px solid ${accentColor}` : `1.5px solid ${primaryColor}`,
          padding: isSolidHeader ? (compact ? '10px 14px' : '14px 20px') : compact ? '0 0 7px' : '0 0 9px',
          marginBottom: isSolidHeader ? '0' : compact ? '8px' : '10px',
          borderRadius: !isSolidHeader && headerMode === 'tinted' ? '6px 6px 0 0' : undefined,
        }}
      >
        {design.logoLayout === 'center' ? (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
              {primaryLogo && logoEl(primaryLogo, 'Primary Logo')}
              {hasSecondary && secondaryLogo && logoEl(secondaryLogo, 'Secondary Logo')}
            </div>
            {design.headerTopLine && (
              <p style={{ margin: 0, fontSize: fs(compact ? 8 : 9), color: headerTextSub, fontWeight: 600 }}>
                {design.headerTopLine}
              </p>
            )}
            <h3 style={{ margin: 0, fontSize: fs(compact ? 13 : 16), fontWeight: 800, color: headerTextMain, lineHeight: 1.2 }}>
              {settings.instituteNameBn || 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র'}
            </h3>
            <p style={{ margin: 0, fontSize: fs(compact ? 8 : 9.5), color: headerTextSub }}>
              {settings.addressBn || 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬'}
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px 14px',
                marginTop: '3px',
                width: '100%',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  padding: '2px 10px',
                  border: `1px solid ${headerBadgeBorder}`,
                  backgroundColor: headerBadgeBg,
                  borderRadius: '4px',
                  fontSize: fs(compact ? 9.5 : 11),
                  fontWeight: 800,
                  color: headerBadgeColor,
                }}
              >
                {receiptTitleBn}
                {receiptTitleEn ? ` (${receiptTitleEn})` : ''}
              </span>
              <span style={{ fontSize: fs(compact ? 8.5 : 9.5), fontWeight: 700, color: headerTextMain }}>
                রশিদ নং: {receiptNo} · তারিখ: {blankMode ? '____/____/২০__' : issuedDate}
              </span>
              {copyLabel && (
                <span
                  style={{
                    padding: '1px 7px',
                    borderRadius: '4px',
                    backgroundColor: '#fef3c7',
                    color: '#78350f',
                    fontWeight: 800,
                    fontSize: fs(8),
                  }}
                >
                  {copyLabel}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexDirection: design.logoLayout === 'right' ? 'row-reverse' : 'row',
            }}
          >
            {primaryLogo && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                {logoEl(primaryLogo, 'Primary Logo')}
                {!showDualLogos && hasSecondary && secondaryLogo && design.logoLayout !== 'right' && logoEl(secondaryLogo, 'Secondary Logo')}
              </div>
            )}

            <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
              {design.headerTopLine && (
                <p style={{ margin: 0, fontSize: fs(compact ? 8 : 9), color: headerTextSub, fontWeight: 600 }}>
                  {design.headerTopLine}
                </p>
              )}
              <h3 style={{ margin: '1px 0', fontSize: fs(compact ? 13 : 16), fontWeight: 800, color: headerTextMain, lineHeight: 1.2 }}>
                {settings.instituteNameBn || 'ফেঞ্চুগঞ্জ কারিগরি প্রশিক্ষণ কেন্দ্র'}
              </h3>
              <p style={{ margin: 0, fontSize: fs(compact ? 8 : 9.5), color: headerTextSub }}>
                {settings.addressBn || 'ফেঞ্চুগঞ্জ, সিলেট-৩১১৬'}
              </p>
              <div
                style={{
                  display: 'inline-block',
                  marginTop: '4px',
                  padding: '2px 10px',
                  border: `1px solid ${headerBadgeBorder}`,
                  backgroundColor: headerBadgeBg,
                  borderRadius: '4px',
                  fontSize: fs(compact ? 9.5 : 11),
                  fontWeight: 800,
                  color: headerBadgeColor,
                }}
              >
                {receiptTitleBn}
                {receiptTitleEn ? ` (${receiptTitleEn})` : ''}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: design.logoLayout === 'right' ? 'flex-start' : 'flex-end',
                textAlign: design.logoLayout === 'right' ? 'left' : 'right',
                fontSize: fs(compact ? 8.5 : 9.5),
                flexShrink: 0,
                minWidth: '108px',
                gap: '2px',
              }}
            >
              {showDualLogos && secondaryLogo && logoEl(secondaryLogo, 'Secondary Logo')}
              {copyLabel && (
                <span
                  style={{
                    display: 'inline-block',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    backgroundColor: '#fef3c7',
                    color: '#78350f',
                    fontWeight: 800,
                    fontSize: fs(8),
                  }}
                >
                  {copyLabel}
                </span>
              )}
              <div style={{ fontWeight: 800, color: headerTextMain }}>রশিদ নং: {receiptNo}</div>
              <div style={{ color: headerTextSub }}>তারিখ: {blankMode ? '____/____/২০__' : issuedDate}</div>
            </div>
          </div>
        )}
      </div>

      {/* Content Wrapper (adds padding when header is solid edge-to-edge) */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          padding: isSolidHeader ? (compact ? '10px 14px 12px' : '14px 20px 16px') : '0',
        }}
      >
        {/* Payer Info */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.35fr 1fr',
            gap: compact ? '4px 14px' : '6px 18px',
            fontSize: fs(compact ? 9.5 : 10.5),
            marginBottom: compact ? '7px' : '10px',
            backgroundColor: isModernCard ? hexToRgba(primaryColor, 0.04) : 'transparent',
            border: isModernCard ? `1px solid ${hexToRgba(primaryColor, 0.16)}` : 'none',
            borderRadius: isModernCard ? '8px' : '0',
            padding: isModernCard ? (compact ? '6px 10px' : '8px 12px') : '0',
          }}
        >
          <div>
            <strong>নাম:</strong>{' '}
            {blankMode ? '________________________________' : payerName || '—'}
          </div>
          <div>
            <strong>রোল / আইডি:</strong>{' '}
            {blankMode ? '____________________' : payerRef || '—'}
          </div>
          <div>
            <strong>কোর্স ও ব্যাচ:</strong>{' '}
            {blankMode
              ? '___________________________'
              : [courseName, batchTitle].filter(Boolean).join(' · ') || '—'}
          </div>
          <div>
            <strong>মোবাইল:</strong>{' '}
            {blankMode ? '____________________' : mobile || '—'}
          </div>
        </div>

        {/* Fee Table */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: fs(compact ? 9 : 10) }}>
          <thead>
            <tr style={{ backgroundColor: softPrimaryBg, color: primaryColor }}>
              <th style={{ border: '1px solid #334155', padding: compact ? '3px' : '5px', width: '30px' }}>ক্র.</th>
              <th style={{ border: '1px solid #334155', padding: compact ? '3px 6px' : '5px 8px', textAlign: 'left' }}>
                ফি / আদায়ের বিবরণ
              </th>
              <th style={{ border: '1px solid #334155', padding: compact ? '3px' : '5px', width: '48px' }}>সংখ্যা</th>
              <th style={{ border: '1px solid #334155', padding: compact ? '3px 6px' : '5px 8px', width: '78px', textAlign: 'right' }}>
                হার (৳)
              </th>
              <th style={{ border: '1px solid #334155', padding: compact ? '3px 6px' : '5px 8px', width: '86px', textAlign: 'right' }}>
                মোট (৳)
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={item.id || idx} style={{ height: compact ? '21px' : '25px' }}>
                <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{idx + 1}</td>
                <td style={{ border: '1px solid #475569', padding: compact ? '2px 6px' : '3px 8px', fontWeight: 600 }}>
                  {item.title}
                </td>
                <td style={{ border: '1px solid #475569', textAlign: 'center' }}>
                  {blankMode ? '' : item.qty}
                </td>
                <td style={{ border: '1px solid #475569', textAlign: 'right', paddingRight: '6px' }}>
                  {blankMode ? '' : Number(item.unitPrice).toLocaleString('en-IN')}
                </td>
                <td style={{ border: '1px solid #475569', textAlign: 'right', paddingRight: '6px', fontWeight: 700 }}>
                  {blankMode ? '' : (Number(item.qty) * Number(item.unitPrice)).toLocaleString('en-IN')}
                </td>
              </tr>
            ))}
            {blankMode && (
              <tr style={{ height: '21px' }}>
                <td style={{ border: '1px solid #475569', textAlign: 'center' }}>{items.length + 1}</td>
                <td style={{ border: '1px solid #475569' }} />
                <td style={{ border: '1px solid #475569' }} />
                <td style={{ border: '1px solid #475569' }} />
                <td style={{ border: '1px solid #475569' }} />
              </tr>
            )}
            {!blankMode && discount > 0 && (
              <tr>
                <td colSpan={4} style={{ border: '1px solid #475569', textAlign: 'right', padding: '3px 8px' }}>
                  ছাড় / মওকুফ:
                </td>
                <td style={{ border: '1px solid #475569', textAlign: 'right', padding: '3px 6px', fontWeight: 700, color: '#b42318' }}>
                  - ৳ {discount.toLocaleString('en-IN')}
                </td>
              </tr>
            )}
            <tr style={{ backgroundColor: softPrimaryBg, fontWeight: 800 }}>
              <td colSpan={4} style={{ border: '1px solid #334155', textAlign: 'right', padding: compact ? '3px 8px' : '4px 8px' }}>
                সর্বমোট পরিশোধিত (Paid):
              </td>
              <td style={{ border: '1px solid #334155', textAlign: 'right', padding: compact ? '3px 6px' : '4px 6px', color: primaryColor }}>
                {blankMode ? '৳ ________' : `৳ ${totals.paidAmount.toLocaleString('en-IN')}`}
              </td>
            </tr>
            {!blankMode && totals.dueAmount > 0 && (
              <tr>
                <td colSpan={4} style={{ border: '1px solid #334155', textAlign: 'right', padding: '3px 8px', color: '#b42318', fontWeight: 700 }}>
                  বকেয়া (Due):
                </td>
                <td style={{ border: '1px solid #334155', textAlign: 'right', padding: '3px 6px', color: '#b42318', fontWeight: 800 }}>
                  ৳ {totals.dueAmount.toLocaleString('en-IN')}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Words + Method + Remarks + Optional QR */}
        <div
          style={{
            marginTop: compact ? '6px' : '8px',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: fs(compact ? 8.5 : 9.5), lineHeight: 1.48, flex: 1 }}>
            <div>
              <strong>কথায়:</strong>{' '}
              {blankMode
                ? '________________________________________________ টাকা মাত্র'
                : `${numberToBengaliWords(totals.paidAmount)}${design.showAmountInWordsEn ? ` (${numberToEnglishWords(totals.paidAmount)})` : ''}`}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: '2px', color: '#334155' }}>
              <span>
                <strong>পরিশোধের মাধ্যম:</strong>{' '}
                {blankMode ? '☐ নগদ  ☐ বিকাশ  ☐ নগদ (MFS)  ☐ ব্যাংক' : method}
              </span>
              {!blankMode && trxRef && (
                <span>
                  <strong>রেফারেন্স/TrxID:</strong> {trxRef}
                </span>
              )}
              {!blankMode && (
                <span>
                  <strong>অবস্থা:</strong>{' '}
                  <strong style={{ color: totals.dueAmount > 0 ? '#b42318' : primaryColor }}>
                    {totals.status}
                  </strong>
                </span>
              )}
            </div>
            {remarks && (
              <div style={{ marginTop: '2px', color: '#475569' }}>
                <strong>মন্তব্য:</strong> {remarks}
              </div>
            )}
            {issuedBy && !blankMode && (
              <div style={{ marginTop: '1px', color: '#64748b', fontSize: fs(8) }}>
                প্রস্তুতকারক: {issuedBy}
              </div>
            )}
          </div>

          {design.showQrCode && qrDataUrl && (
            <div style={{ textAlign: 'center', flexShrink: 0 }}>
              <img
                src={qrDataUrl}
                alt="Receipt QR"
                style={{
                  width: compact ? '44px' : '54px',
                  height: compact ? '44px' : '54px',
                  border: `1px solid ${hexToRgba(primaryColor, 0.3)}`,
                  borderRadius: '4px',
                  padding: '2px',
                  backgroundColor: '#fff',
                }}
              />
              <div style={{ fontSize: '7.5px', color: '#475569' }}>যাচাই করুন</div>
            </div>
          )}
        </div>

        {/* Signatures */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: '12px',
            marginTop: compact ? '14px' : '22px',
            fontSize: fs(compact ? 8.5 : 9.5),
            textAlign: 'center',
            alignItems: 'end',
          }}
        >
          <div style={{ paddingTop: design.showStaggeredSignatures ? (compact ? '12px' : '16px') : '0' }}>
            <div style={{ borderTop: '1px solid #475569', width: '82%', margin: '0 auto 2px' }} />
            <span style={{ fontWeight: 600 }}>{design.signLeftLabel || 'প্রদানকারীর স্বাক্ষর'}</span>
          </div>
          <div style={{ paddingTop: design.showStaggeredSignatures ? (compact ? '6px' : '8px') : '0' }}>
            <div style={{ borderTop: '1px solid #475569', width: '82%', margin: '0 auto 2px' }} />
            <span style={{ fontWeight: 700 }}>{design.signMiddleLabel || 'আদায়কারী / হিসাবরক্ষক'}</span>
          </div>
          <div>
            {design.showPrincipalSignatureImg && settings.principalSignatureUrl && !blankMode && (
              <img
                src={settings.principalSignatureUrl}
                alt="Principal Signature"
                style={{ height: compact ? '22px' : '28px', margin: '0 auto 2px', objectFit: 'contain', display: 'block' }}
              />
            )}
            <div style={{ borderTop: `1.5px solid ${primaryColor}`, width: '82%', margin: '0 auto 2px' }} />
            <span style={{ fontWeight: 800, color: primaryColor }}>
              {design.signRightLabel || 'অধ্যক্ষ / দায়িত্বপ্রাপ্ত কর্মকর্তা'}
            </span>
          </div>
        </div>

        {/* Footer Note */}
        {design.footerNote && (
          <div
            style={{
              marginTop: compact ? '8px' : '10px',
              paddingTop: '5px',
              borderTop: `1px dashed ${hexToRgba(primaryColor, 0.3)}`,
              textAlign: 'center',
              fontSize: fs(compact ? 7.5 : 8.5),
              color: '#475569',
            }}
          >
            {design.footerNote}
          </div>
        )}
      </div>
    </div>
  );
}

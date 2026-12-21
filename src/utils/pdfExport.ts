import html2pdf from 'html2pdf.js';

export type PdfOrientation = 'portrait' | 'landscape';

export interface ExportPdfOptions {
  element: HTMLElement;
  filename: string;
  orientation?: PdfOrientation;
  /** Outer PDF margin in mm. Defaults to 0 (suitable for A4 sheet templates with internal padding). */
  marginMm?: number | [number, number, number, number];
  /** If true and content only slightly exceeds 1 A4 page, proportionally fit onto 1 clean A4 page. */
  fitSinglePageIfClose?: boolean;
  /** Optional continuation label printed softly at top of page 2..N on very large multi-page tables. */
  continuationHeader?: string;
  /** JPEG quality (0..1). Defaults to 0.95. */
  imageQuality?: number;
}

const PX_PER_MM = 96 / 25.4;
const UNSUPPORTED_COLOR_FN_RE = /\b(?:oklch|oklab|lch|lab|color-mix|color|light-dark)\s*\(/i;
const COLOR_PROPS = [
  'color',
  'backgroundColor',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'outlineColor',
  'textDecorationColor',
  'columnRuleColor',
  'fill',
  'stroke',
] as const;

let colorCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, string>();

function getColorCtx(): CanvasRenderingContext2D | null {
  if (colorCtx) return colorCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  colorCtx = canvas.getContext('2d', { willReadFrequently: true });
  return colorCtx;
}

function resolveCssVars(expr: string, rootStyles: CSSStyleDeclaration | null): string {
  if (!rootStyles || !expr.includes('var(')) return expr;
  let current = expr;
  for (let pass = 0; pass < 4 && current.includes('var('); pass++) {
    current = current.replace(
      /var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g,
      (_match, varName: string, fallback?: string) => {
        const val = rootStyles.getPropertyValue(varName).trim();
        if (val) return val;
        return fallback ? fallback.trim() : 'transparent';
      }
    );
  }
  return current;
}

function resolveColorToRgba(
  expr: string,
  rootStyles: CSSStyleDeclaration | null,
  fallback = 'rgba(0, 0, 0, 0)'
): string {
  const trimmed = expr.trim();
  if (!trimmed) return fallback;
  const resolvedInput = resolveCssVars(trimmed, rootStyles);
  const cached = colorCache.get(resolvedInput);
  if (cached) return cached;

  const ctx = getColorCtx();
  if (!ctx) return fallback;

  try {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#010203';
    const sentinel = ctx.fillStyle;
    ctx.fillStyle = resolvedInput;
    const after = ctx.fillStyle;

    if (
      after === sentinel &&
      !/^#010203$/i.test(resolvedInput) &&
      !/^rgba?\(\s*1\s*,\s*2\s*,\s*3/i.test(resolvedInput)
    ) {
      return fallback;
    }

    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const r = data[0];
    const g = data[1];
    const b = data[2];
    const a = data[3];
    const result =
      a === 255
        ? `rgb(${r}, ${g}, ${b})`
        : a === 0
          ? 'rgba(0, 0, 0, 0)'
          : `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`;
    colorCache.set(resolvedInput, result);
    return result;
  } catch {
    return fallback;
  }
}

/**
 * Balanced-parenthesis replacement for modern CSS color functions (`oklch`, `oklab`, `color-mix`, etc.)
 * which html2canvas 1.4.1 cannot parse and throws on.
 */
function replaceModernColorFunctions(
  input: string,
  rootStyles: CSSStyleDeclaration | null
): string {
  if (!input || !UNSUPPORTED_COLOR_FN_RE.test(input)) return input;

  const fnStartRe = /\b(oklch|oklab|lch|lab|color-mix|color|light-dark)\s*\(/gi;
  let out = '';
  let cursor = 0;

  while (cursor < input.length) {
    fnStartRe.lastIndex = cursor;
    const match = fnStartRe.exec(input);
    if (!match) {
      out += input.slice(cursor);
      break;
    }

    const startIdx = match.index;
    const openParenIdx = startIdx + match[0].length - 1;
    out += input.slice(cursor, startIdx);

    let depth = 0;
    let endIdx = openParenIdx;
    for (; endIdx < input.length; endIdx++) {
      const ch = input[endIdx];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) break;
      }
    }

    if (depth !== 0) {
      out += 'transparent';
      cursor = input.length;
      break;
    }

    const fnExpr = input.slice(startIdx, endIdx + 1);
    const fnLower = match[1].toLowerCase();
    const beforeSnippet = input.slice(Math.max(0, startIdx - 24), startIdx);
    if (/@supports/i.test(beforeSnippet)) {
      out += fnExpr;
    } else if (fnLower === 'color-mix' && /var\(/i.test(fnExpr) && !rootStyles) {
      out += 'rgba(12, 59, 46, 0.12)';
    } else {
      out += resolveColorToRgba(fnExpr, rootStyles, 'rgba(20, 32, 27, 0.85)');
    }

    cursor = endIdx + 1;
  }

  return out;
}

function normalizeMargin(
  marginMm: ExportPdfOptions['marginMm']
): [number, number, number, number] {
  if (typeof marginMm === 'number') {
    return [marginMm, marginMm, marginMm, marginMm];
  }
  if (Array.isArray(marginMm) && marginMm.length === 4) {
    return marginMm;
  }
  return [0, 0, 0, 0];
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function waitForImagesAndFonts(root: HTMLElement): Promise<void> {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    }
  } catch {
    // ignore
  }

  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === 'function') {
              img.decode().then(resolve, resolve);
            } else {
              resolve();
            }
            return;
          }
          const timer = setTimeout(resolve, 4000);
          const done = () => {
            clearTimeout(timer);
            resolve();
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        })
    )
  );
}

/**
 * html2canvas 1.4.1 renders empty boxes for SVG `<img>` sources and distorts `object-fit: cover` images.
 * This rasterizes SVGs to PNG and pre-crops `object-fit: cover` photos to exact container aspect ratios.
 */
async function normalizeImagesInClone(cloneRoot: HTMLElement): Promise<void> {
  const imgs = Array.from(cloneRoot.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src) return;
      const isSvg =
        src.startsWith('data:image/svg+xml') ||
        /\.svg(?:[?#].*)?$/i.test(src);

      const cs = window.getComputedStyle(img);
      const isCover = cs.objectFit === 'cover';
      const rect = img.getBoundingClientRect();

      if (!isSvg && !isCover) return;

      await new Promise<void>((resolve) => {
        const loader = new Image();
        loader.crossOrigin = 'anonymous';
        const timer = setTimeout(resolve, 3500);
        loader.onload = () => {
          clearTimeout(timer);
          try {
            const natW = loader.naturalWidth || 128;
            const natH = loader.naturalHeight || 128;
            if (isSvg) {
              const targetW = Math.max(Math.round(rect.width || natW), 128) * 2;
              const targetH = Math.max(Math.round(rect.height || natH), 128) * 2;
              const c = document.createElement('canvas');
              c.width = targetW;
              c.height = targetH;
              const ctx = c.getContext('2d');
              if (ctx) {
                const natRatio = natW / natH;
                const boxRatio = targetW / targetH;
                let dw = targetW;
                let dh = targetH;
                let dx = 0;
                let dy = 0;
                if (natRatio > boxRatio) {
                  dh = targetW / natRatio;
                  dy = (targetH - dh) / 2;
                } else {
                  dw = targetH * natRatio;
                  dx = (targetW - dw) / 2;
                }
                ctx.drawImage(loader, dx, dy, dw, dh);
                img.src = c.toDataURL('image/png');
                img.style.objectFit = 'contain';
              }
            } else if (isCover && rect.width > 8 && rect.height > 8) {
              // Pre-crop cover photo to exact rendered aspect ratio so html2canvas never stretches it
              const boxRatio = rect.width / rect.height;
              const natRatio = natW / natH;
              if (Math.abs(boxRatio - natRatio) > 0.04) {
                const outW = Math.min(900, Math.max(120, Math.round(rect.width * 2.5)));
                const outH = Math.min(900, Math.max(120, Math.round(rect.height * 2.5)));
                const c = document.createElement('canvas');
                c.width = outW;
                c.height = outH;
                const ctx = c.getContext('2d');
                if (ctx) {
                  let sx = 0;
                  let sy = 0;
                  let sw = natW;
                  let sh = natH;
                  if (natRatio > boxRatio) {
                    sw = natH * boxRatio;
                    sx = (natW - sw) / 2;
                  } else {
                    sh = natW / boxRatio;
                    sy = (natH - sh) / 2;
                  }
                  ctx.drawImage(loader, sx, sy, sw, sh, 0, 0, outW, outH);
                  img.src = c.toDataURL('image/jpeg', 0.94);
                  img.style.objectFit = 'fill';
                }
              }
            }
          } catch {
            // Keep original image on tainted canvas
          }
          resolve();
        };
        loader.onerror = () => {
          clearTimeout(timer);
          resolve();
        };
        loader.src = src;
      });
    })
  );
}

/**
 * Inline `#pdfWrapper::before` watermark as a real `<img>` node so html2canvas doesn't hide `z-index: -1` behind white bg.
 */
function preparePdfWrapperWatermark(cloneRoot: HTMLElement): void {
  if (cloneRoot.id !== 'pdfWrapper') return;
  cloneRoot.classList.add('pdf-watermark-inlined');

  const children = Array.from(cloneRoot.children) as HTMLElement[];
  for (const child of children) {
    if (!child.style.position) child.style.position = 'relative';
    if (!child.style.zIndex) child.style.zIndex = '1';
  }

  const wm = document.createElement('img');
  wm.src = '/images/watermark.png';
  wm.alt = '';
  wm.setAttribute('aria-hidden', 'true');
  wm.style.position = 'absolute';
  wm.style.top = '50%';
  wm.style.left = '50%';
  wm.style.transform = 'translate(-50%, -50%)';
  wm.style.width = '145mm';
  wm.style.height = '145mm';
  wm.style.objectFit = 'contain';
  wm.style.opacity = '0.075';
  wm.style.pointerEvents = 'none';
  wm.style.zIndex = '0';
  cloneRoot.insertBefore(wm, cloneRoot.firstChild);
}

/**
 * Strips scroll/overflow/modern color incompatibilities inside the cloned iframe document used by html2canvas,
 * while preserving clean symmetric vertical alignment & Bengali glyph bounds.
 */
function sanitizeClonedDocumentForHtml2Canvas(
  clonedDoc: Document,
  clonedElement: HTMLElement,
  fullPageWidthPx: number
): void {
  const win = clonedDoc.defaultView || window;
  const rootStyles = win.getComputedStyle(clonedDoc.documentElement);

  // Neutralize page-level padding/scrollbars (e.g. mobile bottom nav padding-bottom: 72px)
  clonedDoc.documentElement.style.margin = '0';
  clonedDoc.documentElement.style.padding = '0';
  clonedDoc.documentElement.style.overflow = 'visible';
  clonedDoc.documentElement.style.background = '#ffffff';
  clonedDoc.body.style.margin = '0';
  clonedDoc.body.style.padding = '0';
  clonedDoc.body.style.overflow = 'visible';
  clonedDoc.body.style.background = '#ffffff';
  clonedDoc.body.style.minHeight = '0';

  // Ensure html2pdf's fixed overlay & container flush strictly at (0, 0) at exact A4 width
  const overlay = clonedDoc.querySelector('.html2pdf__overlay') as HTMLElement | null;
  if (overlay) {
    overlay.style.opacity = '1';
    overlay.style.left = '0';
    overlay.style.top = '0';
    overlay.style.padding = '0';
    overlay.style.margin = '0';
    overlay.style.backgroundColor = '#ffffff';
  }
  const container = clonedDoc.querySelector('.html2pdf__container') as HTMLElement | null;
  if (container) {
    container.style.opacity = '1';
    container.style.backgroundColor = '#ffffff';
    container.style.width = `${fullPageWidthPx}px`;
    container.style.left = '0';
    container.style.top = '0';
    container.style.right = 'auto';
    container.style.margin = '0';
    container.style.padding = '0';
    container.style.transform = 'none';
  }

  // Reveal sandbox ancestor if used
  const sandboxEl = clonedElement.closest('[data-pdf-sandbox="true"]') as HTMLElement | null;
  if (sandboxEl) {
    sandboxEl.style.opacity = '1';
    sandboxEl.style.visibility = 'visible';
    sandboxEl.style.position = 'static';
  }

  // Sanitize inline <style> rules containing unsupported color functions (`oklch`, `oklab`, `color-mix`).
  // Also rewrite same-origin `<link rel="stylesheet">` carefully while preserving root-relative `url(...)`.
  const links = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"]'));
  for (const link of links) {
    try {
      const href = (link as HTMLLinkElement).href || '';
      if (href && !href.startsWith(window.location.origin)) {
        // Keep Google Fonts / CDN stylesheets intact
        continue;
      }
      const sheet = (link as HTMLLinkElement).sheet;
      if (sheet && sheet.cssRules) {
        let cssText = '';
        for (let i = 0; i < sheet.cssRules.length; i++) {
          cssText += sheet.cssRules[i].cssText + '\n';
        }
        if (UNSUPPORTED_COLOR_FN_RE.test(cssText)) {
          const style = clonedDoc.createElement('style');
          style.textContent = replaceModernColorFunctions(cssText, rootStyles);
          link.parentNode?.replaceChild(style, link);
        }
      }
    } catch {
      // Cross-origin stylesheet — keep intact
    }
  }

  const styles = Array.from(clonedDoc.querySelectorAll('style'));
  for (const styleEl of styles) {
    const raw = styleEl.textContent || '';
    if (UNSUPPORTED_COLOR_FN_RE.test(raw)) {
      styleEl.textContent = replaceModernColorFunctions(raw, rootStyles);
    }
  }

  // Clean, balanced A4 PDF typography & alignment normalization (NO lopsided baseline hacks!)
  const pdfFixStyle = clonedDoc.createElement('style');
  pdfFixStyle.textContent = `
    *, *::before, *::after {
      box-sizing: border-box !important;
      animation: none !important;
      transition: none !important;
    }
    html, body {
      font-family: "Anek Bangla", "Noto Sans Bengali", system-ui, -apple-system, sans-serif !important;
      -webkit-font-smoothing: antialiased !important;
    }
    .pdf-table th, .pdf-table td,
    .sheet-table th, .sheet-table td {
      vertical-align: middle !important;
      line-height: 1.45 !important;
      overflow: visible !important;
    }
    .official-notice-grid-table td {
      vertical-align: middle !important;
      line-height: 1.2 !important;
      padding: 4px 4px 6px 4px !important;
      overflow: visible !important;
    }
    .roll-box {
      display: inline-flex !important;
      flex-direction: column !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 6px 16px !important;
      line-height: 1.3 !important;
    }
    .roll-box .title,
    .roll-box .roll-number {
      line-height: 1.25 !important;
      margin: 0 !important;
    }
    .page-title,
    .sheet-banner-title {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 6px 24px !important;
      line-height: 1.35 !important;
      overflow: visible !important;
    }
    .course-name {
      display: inline-block !important;
      line-height: 1.35 !important;
      padding-bottom: 2px !important;
      border-bottom: 1px dashed #14634c !important;
      text-decoration: none !important;
    }
    .truncate {
      white-space: normal !important;
      overflow: visible !important;
      text-overflow: clip !important;
    }
    table {
      border-collapse: collapse !important;
      width: 100%;
    }
    tr, .signature-block, .sheet-sigs, .qr-section {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
    }
  `;
  clonedDoc.head.appendChild(pdfFixStyle);

  // Walk clonedElement subtree & bake remaining unsupported modern colors, drop backdrop-filter, stop clipping
  const nodes: HTMLElement[] = [
    clonedDoc.documentElement as HTMLElement,
    clonedDoc.body as HTMLElement,
    clonedElement,
    ...Array.from(clonedElement.querySelectorAll<HTMLElement>('*')),
  ];

  for (const el of nodes) {
    if (!el || !el.style) continue;
    const cs = win.getComputedStyle(el);

    for (const prop of COLOR_PROPS) {
      const val = cs[prop];
      if (val && UNSUPPORTED_COLOR_FN_RE.test(val)) {
        (el.style as unknown as Record<string, string>)[prop] = resolveColorToRgba(
          val,
          rootStyles,
          prop === 'color' ? '#14201b' : 'transparent'
        );
      }
    }

    if (cs.backgroundImage && UNSUPPORTED_COLOR_FN_RE.test(cs.backgroundImage)) {
      el.style.backgroundImage = replaceModernColorFunctions(cs.backgroundImage, rootStyles);
    }
    if (cs.boxShadow && UNSUPPORTED_COLOR_FN_RE.test(cs.boxShadow)) {
      el.style.boxShadow = 'none';
    }
    if (cs.textShadow && UNSUPPORTED_COLOR_FN_RE.test(cs.textShadow)) {
      el.style.textShadow = 'none';
    }
    if ((cs as unknown as { backdropFilter?: string }).backdropFilter && (cs as unknown as { backdropFilter?: string }).backdropFilter !== 'none') {
      (el.style as unknown as Record<string, string>).backdropFilter = 'none';
    }

    // Prevent vertical glyph slicing inside tables and flex containers
    const tag = el.tagName.toUpperCase();
    if (tag === 'TD' || tag === 'TH') {
      const fs = parseFloat(cs.fontSize) || 12;
      const lh = parseFloat(cs.lineHeight);
      if (!Number.isFinite(lh) || lh < fs * 1.32) {
        el.style.lineHeight = '1.42';
      }
    }

    // Avoid `overflow: hidden` slicing Bangla vowel marks on headings, badges, and receipt cards
    if (
      (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'P' || tag === 'SPAN') &&
      cs.overflow === 'hidden' &&
      !el.classList.contains('sr-only')
    ) {
      el.style.overflow = 'visible';
      el.style.whiteSpace = 'normal';
    }

    // Replace CSS text-decoration underline (which slices Bengali vowel signs in html2canvas) with bottom border
    if (cs.textDecorationLine && cs.textDecorationLine.includes('underline')) {
      el.style.textDecoration = 'none';
      if (cs.display === 'inline' || cs.display === 'inline-block' || cs.display === 'inline-flex') {
        el.style.borderBottom = `1.25px solid ${cs.color || '#14201b'}`;
        el.style.paddingBottom = '1px';
      }
    }
  }
}

interface TableRowUnit {
  kind: 'table-row';
  tableKey: string;
  tableEl: HTMLTableElement;
  colgroupHtml: string;
  theadEl: HTMLTableSectionElement | null;
  theadHeight: number;
  rowEl: HTMLTableRowElement;
  height: number;
}

interface BlockUnit {
  kind: 'block';
  el: HTMLElement;
  height: number;
  marginTop: number;
  marginBottom: number;
  isSignatureFooter: boolean;
  isHeading: boolean;
}

type LayoutUnit = TableRowUnit | BlockUnit;

function measureBlockMetrics(el: HTMLElement): { height: number; marginTop: number; marginBottom: number } {
  const rect = el.getBoundingClientRect();
  const cs = window.getComputedStyle(el);
  return {
    height: rect.height,
    marginTop: parseFloat(cs.marginTop) || 0,
    marginBottom: parseFloat(cs.marginBottom) || 0,
  };
}

function isLikelyHeadingElement(el: HTMLElement, height: number): boolean {
  const tag = el.tagName.toUpperCase();
  if (/^H[1-6]$/.test(tag)) return true;
  if (tag === 'P' && height < 48) {
    const txt = (el.textContent || '').trim();
    const cs = window.getComputedStyle(el);
    const weight = parseInt(cs.fontWeight || '400', 10);
    if (weight >= 700 && /[:ঃ)]$/.test(txt)) return true;
  }
  return false;
}

function collectLayoutUnits(root: HTMLElement, maxPageUsablePx: number): LayoutUnit[] {
  const units: LayoutUnit[] = [];
  let tableCounter = 0;

  const pushTable = (tableEl: HTMLTableElement) => {
    const tableKey = `tbl-${++tableCounter}`;
    const thead = tableEl.querySelector('thead');
    const colgroup = tableEl.querySelector('colgroup');
    const colgroupHtml = colgroup ? colgroup.outerHTML : '';
    const theadHeight = thead ? thead.getBoundingClientRect().height : 0;

    const tbodies = Array.from(tableEl.querySelectorAll(':scope > tbody'));
    const rows: HTMLTableRowElement[] =
      tbodies.length > 0
        ? tbodies.flatMap((tb) => Array.from(tb.querySelectorAll(':scope > tr')))
        : Array.from(tableEl.querySelectorAll(':scope > tr'));

    if (rows.length === 0) {
      const m = measureBlockMetrics(tableEl);
      units.push({
        kind: 'block',
        el: tableEl,
        height: m.height,
        marginTop: m.marginTop,
        marginBottom: m.marginBottom,
        isSignatureFooter: false,
        isHeading: false,
      });
      return;
    }

    for (const rowEl of rows) {
      const rowH = rowEl.getBoundingClientRect().height || 24;
      units.push({
        kind: 'table-row',
        tableKey,
        tableEl,
        colgroupHtml,
        theadEl: thead,
        theadHeight,
        rowEl,
        height: rowH,
      });
    }
  };

  const walkNode = (el: HTMLElement) => {
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none') return;

    const tag = el.tagName.toUpperCase();
    const isSig =
      el.classList.contains('sheet-sigs') ||
      el.classList.contains('qr-section') ||
      el.classList.contains('signatures');

    if (tag === 'TABLE') {
      pushTable(el as HTMLTableElement);
      return;
    }

    const directChildren = Array.from(el.children) as HTMLElement[];
    if (
      el.classList.contains('overflow-x-auto') &&
      directChildren.length === 1 &&
      directChildren[0].tagName.toUpperCase() === 'TABLE'
    ) {
      pushTable(directChildren[0] as HTMLTableElement);
      return;
    }

    // CSS Grid of many items (e.g., ID cards grid) — chunk strictly by row preserving exact width & gap
    if (cs.display === 'grid' && directChildren.length > 3) {
      const cols = Math.max(1, cs.gridTemplateColumns.split(/\s+/).filter(Boolean).length);
      const colGap = cs.columnGap && cs.columnGap !== 'normal' ? cs.columnGap : '10px';
      const rowGapNum = parseFloat(cs.rowGap) || 10;

      for (let i = 0; i < directChildren.length; i += cols) {
        const group = directChildren.slice(i, i + cols);
        const rowContainer = document.createElement('div');
        rowContainer.style.display = 'grid';
        rowContainer.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        rowContainer.style.columnGap = colGap;
        rowContainer.style.justifyItems = cs.justifyItems || 'center';
        rowContainer.style.alignItems = 'start';
        rowContainer.style.width = '100%';
        rowContainer.style.marginBottom = `${rowGapNum}px`;
        let maxH = 0;
        for (const item of group) {
          const m = measureBlockMetrics(item);
          maxH = Math.max(maxH, m.height);
          rowContainer.appendChild(item.cloneNode(true));
        }
        units.push({
          kind: 'block',
          el: rowContainer,
          height: maxH,
          marginTop: 0,
          marginBottom: rowGapNum,
          isSignatureFooter: false,
          isHeading: false,
        });
      }
      return;
    }

    // Large <ol>/<ul> lists split cleanly across pages
    if ((tag === 'OL' || tag === 'UL') && measureBlockMetrics(el).height > maxPageUsablePx * 0.4) {
      const lis = directChildren.filter((c) => c.tagName.toUpperCase() === 'LI');
      if (lis.length > 3) {
        const isUnstyled = cs.listStyleType === 'none';
        lis.forEach((li, idx) => {
          const singleList = document.createElement(tag.toLowerCase()) as HTMLOListElement;
          singleList.className = el.className;
          singleList.style.margin = '0 0 4px 0';
          if (tag === 'OL' && !isUnstyled) singleList.start = idx + 1;
          singleList.appendChild(li.cloneNode(true));
          units.push({
            kind: 'block',
            el: singleList,
            height: measureBlockMetrics(li).height,
            marginTop: 0,
            marginBottom: 4,
            isSignatureFooter: false,
            isHeading: false,
          });
        });
        return;
      }
    }

    const m = measureBlockMetrics(el);
    if (
      m.height > maxPageUsablePx * 0.4 &&
      directChildren.length > 1 &&
      !isSig &&
      !el.classList.contains('sheet-header') &&
      !el.classList.contains('sheet-meta-bar') &&
      !el.classList.contains('office-use-box')
    ) {
      for (const child of directChildren) {
        walkNode(child);
      }
      return;
    }

    units.push({
      kind: 'block',
      el,
      height: m.height,
      marginTop: m.marginTop,
      marginBottom: m.marginBottom,
      isSignatureFooter: isSig,
      isHeading: isLikelyHeadingElement(el, m.height),
    });
  };

  for (const child of Array.from(root.children) as HTMLElement[]) {
    walkNode(child);
  }

  return units;
}

function createEmptyInnerShell(templateRoot: HTMLElement): HTMLElement {
  const pageShell = templateRoot.cloneNode(false) as HTMLElement;
  pageShell.style.width = '100%';
  pageShell.style.maxWidth = '100%';
  pageShell.style.minHeight = 'auto';
  pageShell.style.height = 'auto';
  pageShell.style.margin = '0';
  pageShell.style.boxShadow = 'none';
  pageShell.style.boxSizing = 'border-box';
  pageShell.style.background = '#ffffff';
  if (
    pageShell.id === 'pdfWrapper' ||
    pageShell.id === 'attendanceSheetA4' ||
    pageShell.id === 'admissionResultSheetA4' ||
    pageShell.id === 'officialNoticeSheetA4' ||
    pageShell.id === 'idCardSheetA4'
  ) {
    pageShell.style.border = 'none';
    pageShell.style.borderRadius = '0';
  }
  return pageShell;
}

function buildA4PageElements(
  rootClone: HTMLElement,
  innerHeightPx: number,
  continuationHeader?: string
): HTMLElement[] {
  const cs = window.getComputedStyle(rootClone);
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const usableHeightPx = Math.max(200, innerHeightPx - padTop - padBottom - 16);

  const units = collectLayoutUnits(rootClone, usableHeightPx);
  if (units.length === 0) {
    return [rootClone];
  }

  const pages: HTMLElement[] = [];
  let currentPage = createEmptyInnerShell(rootClone);
  let usedHeight = 0;
  let prevMarginBottom = 0;
  let activeTableKey: string | null = null;
  let activeTableEl: HTMLTableElement | null = null;
  let activeTbody: HTMLTableSectionElement | null = null;

  const startNewPage = (withContHeader: boolean) => {
    pages.push(currentPage);
    currentPage = createEmptyInnerShell(rootClone);
    usedHeight = 0;
    prevMarginBottom = 0;
    activeTableKey = null;
    activeTableEl = null;
    activeTbody = null;

    if (withContHeader) {
      const bar = document.createElement('div');
      bar.style.display = 'flex';
      bar.style.justifyContent = 'space-between';
      bar.style.alignItems = 'center';
      bar.style.fontSize = '10px';
      bar.style.fontWeight = '700';
      bar.style.lineHeight = '1.45';
      bar.style.color = '#4b584f';
      bar.style.borderBottom = '1px solid #cbd5d0';
      bar.style.padding = '4px 0 6px 0';
      bar.style.marginBottom = '10px';

      const leftSpan = document.createElement('span');
      leftSpan.textContent =
        continuationHeader || 'কারিগরি প্রশিক্ষণ কেন্দ্র (টিটিসি), রামু — ধারাবাহিক তালিকা';
      const rightSpan = document.createElement('span');
      rightSpan.textContent = `পৃষ্ঠা ${pages.length + 1}`;
      bar.appendChild(leftSpan);
      bar.appendChild(rightSpan);

      currentPage.appendChild(bar);
      usedHeight += 34;
    }
  };

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];

    if (unit.kind === 'block') {
      const collapsedGap = usedHeight > 0 ? Math.max(prevMarginBottom, unit.marginTop) : 0;
      const needed = collapsedGap + Math.max(unit.height, 8);
      let minFollowHeight = 0;
      if (unit.isHeading && i + 1 < units.length) {
        const next = units[i + 1];
        minFollowHeight =
          next.kind === 'table-row'
            ? next.theadHeight + 6 + Math.max(next.height, 22)
            : Math.min(next.height, 44);
      }

      if (usedHeight > 30 && usedHeight + needed + minFollowHeight > usableHeightPx) {
        // Prevent orphaned signature blocks sitting alone at top of the next page:
        // pull the last table row along when moving a signature footer over.
        let pulledRow: HTMLTableRowElement | null = null;
        let pulledHeaderClone: HTMLTableSectionElement | null = null;
        let pulledColgroupHtml = '';
        let pulledTableClone: HTMLTableElement | null = null;
        if (unit.isSignatureFooter && activeTbody && activeTableEl && activeTbody.rows.length > 1) {
          pulledRow = activeTbody.rows[activeTbody.rows.length - 1];
          pulledTableClone = activeTableEl.cloneNode(false) as HTMLTableElement;
          const cg = activeTableEl.querySelector('colgroup');
          if (cg) pulledColgroupHtml = cg.outerHTML;
          const th = activeTableEl.querySelector('thead');
          if (th) pulledHeaderClone = th.cloneNode(true) as HTMLTableSectionElement;
          activeTbody.removeChild(pulledRow);
        }

        startNewPage(true);

        if (pulledRow && pulledTableClone) {
          if (pulledColgroupHtml) {
            pulledTableClone.insertAdjacentHTML('beforeend', pulledColgroupHtml);
          }
          if (pulledHeaderClone) {
            pulledTableClone.appendChild(pulledHeaderClone);
          }
          const tb = document.createElement('tbody');
          tb.appendChild(pulledRow);
          pulledTableClone.appendChild(tb);
          currentPage.appendChild(pulledTableClone);
          usedHeight += 64;
        }

        currentPage.appendChild(unit.el.cloneNode(true));
        usedHeight += Math.max(unit.height, 8);
      } else {
        currentPage.appendChild(unit.el.cloneNode(true));
        usedHeight += needed;
      }
      prevMarginBottom = unit.marginBottom;
      activeTableKey = null;
      activeTableEl = null;
      activeTbody = null;
    } else {
      const isSameTable = activeTableKey === unit.tableKey && activeTableEl && activeTbody;
      const headerOverhead = isSameTable ? 0 : unit.theadHeight + 8;
      const needed = headerOverhead + Math.max(unit.height, 18);

      if (usedHeight > 30 && usedHeight + needed > usableHeightPx) {
        startNewPage(true);
      }

      if (activeTableKey !== unit.tableKey || !activeTableEl || !activeTbody) {
        const tbl = unit.tableEl.cloneNode(false) as HTMLTableElement;
        tbl.style.width = '100%';
        tbl.style.borderCollapse = 'collapse';
        if (unit.colgroupHtml) {
          tbl.insertAdjacentHTML('beforeend', unit.colgroupHtml);
        }
        if (unit.theadEl) {
          tbl.appendChild(unit.theadEl.cloneNode(true));
        }
        const tbody = document.createElement('tbody');
        tbl.appendChild(tbody);
        currentPage.appendChild(tbl);

        activeTableKey = unit.tableKey;
        activeTableEl = tbl;
        activeTbody = tbody;
        usedHeight += unit.theadHeight + 8;
        prevMarginBottom = 0;
      }

      activeTbody.appendChild(unit.rowEl.cloneNode(true));
      usedHeight += Math.max(unit.height, 18);
    }
  }

  if (currentPage.children.length > 0) {
    pages.push(currentPage);
  }

  return pages.length > 0 ? pages : [rootClone];
}

function wrapInFullA4PageShell(
  innerNode: HTMLElement,
  fullPageWidthPx: number,
  fullPageHeightPx: number,
  margins: [number, number, number, number],
  centerContent = false
): HTMLElement {
  const [mTop, mRight, mBottom, mLeft] = margins;
  const shell = document.createElement('div');
  shell.style.width = `${fullPageWidthPx}px`;
  shell.style.minHeight = `${fullPageHeightPx}px`;
  shell.style.padding = `${mTop}mm ${mRight}mm ${mBottom}mm ${mLeft}mm`;
  shell.style.boxSizing = 'border-box';
  shell.style.background = '#ffffff';
  shell.style.margin = '0';
  shell.style.position = 'relative';
  shell.style.overflow = 'visible';
  if (centerContent) {
    shell.style.display = 'flex';
    shell.style.flexDirection = 'column';
    shell.style.justifyContent = 'center';
    shell.style.alignItems = 'center';
  }
  shell.appendChild(innerNode);
  return shell;
}

function getScaleForPageCount(pageCount: number): number {
  if (pageCount <= 3) return 2.25;
  if (pageCount <= 12) return 1.85;
  if (pageCount <= 35) return 1.5;
  return 1.25;
}

export async function exportElementToA4Pdf(options: ExportPdfOptions): Promise<void> {
  const {
    element,
    filename,
    orientation = 'portrait',
    marginMm,
    fitSinglePageIfClose = true,
    continuationHeader,
    imageQuality = 0.96,
  } = options;

  if (!element) {
    throw new Error('PDF export target element was not found.');
  }

  const margins = normalizeMargin(marginMm);
  const [mTop, mRight, mBottom, mLeft] = margins;
  const fullPageWidthMm = orientation === 'landscape' ? 297 : 210;
  const fullPageHeightMm = orientation === 'landscape' ? 210 : 297;
  const fullPageWidthPx = Math.round(fullPageWidthMm * PX_PER_MM);
  const fullPageHeightPx = Math.round(fullPageHeightMm * PX_PER_MM);

  const innerWidthMm = Math.max(50, fullPageWidthMm - mLeft - mRight);
  const innerHeightMm = Math.max(50, fullPageHeightMm - mTop - mBottom);
  const innerWidthPx = Math.round(innerWidthMm * PX_PER_MM);
  const innerHeightPx = Math.round(innerHeightMm * PX_PER_MM);

  await waitForImagesAndFonts(element);

  // Use a zero-opacity fixed sandbox pinned at (0,0) instead of far-offscreen negative left
  // so html2canvas always computes exact bounding coordinates without horizontal shifts.
  const sandbox = document.createElement('div');
  sandbox.setAttribute('aria-hidden', 'true');
  sandbox.setAttribute('data-pdf-sandbox', 'true');
  sandbox.style.position = 'fixed';
  sandbox.style.left = '0';
  sandbox.style.top = '0';
  sandbox.style.width = `${innerWidthPx}px`;
  sandbox.style.background = '#ffffff';
  sandbox.style.pointerEvents = 'none';
  sandbox.style.zIndex = '-99999';
  sandbox.style.opacity = '0';
  sandbox.style.overflow = 'visible';

  const preserveFrame = element.dataset.pdfPreserveFrame === 'true';
  const cloneRoot = element.cloneNode(true) as HTMLElement;
  cloneRoot.querySelectorAll('.no-print').forEach((n) => n.remove());
  cloneRoot.querySelectorAll<HTMLElement>('.overflow-x-auto, .overflow-y-auto').forEach((sc) => {
    sc.style.overflow = 'visible';
    sc.style.maxHeight = 'none';
    sc.style.width = '100%';
  });

  // Normalize clone dimensions cleanly to exact printable inner width
  cloneRoot.style.width = `${innerWidthPx}px`;
  cloneRoot.style.maxWidth = `${innerWidthPx}px`;
  if (!preserveFrame) {
    cloneRoot.style.minHeight = 'auto';
  }
  cloneRoot.style.height = 'auto';
  cloneRoot.style.margin = '0';
  cloneRoot.style.boxShadow = 'none';
  cloneRoot.style.boxSizing = 'border-box';
  cloneRoot.style.transform = 'none';
  cloneRoot.style.overflow = 'visible';
  if (
    cloneRoot.id === 'pdfWrapper' ||
    cloneRoot.id === 'attendanceSheetA4' ||
    cloneRoot.id === 'admissionResultSheetA4' ||
    cloneRoot.id === 'officialNoticeSheetA4' ||
    cloneRoot.id === 'idCardSheetA4'
  ) {
    cloneRoot.style.border = 'none';
    cloneRoot.style.borderRadius = '0';
  }

  preparePdfWrapperWatermark(cloneRoot);
  document.body.appendChild(sandbox);
  sandbox.appendChild(cloneRoot);

  try {
    await normalizeImagesInClone(cloneRoot);
    await waitForImagesAndFonts(cloneRoot);
    await nextFrame();
    await nextFrame();

    const measuredHeightPx = cloneRoot.scrollHeight || cloneRoot.getBoundingClientRect().height;
    const isSinglePageFit =
      preserveFrame ||
      measuredHeightPx <= innerHeightPx * (fitSinglePageIfClose ? 1.15 : 1.02);

    const innerPages: HTMLElement[] = isSinglePageFit
      ? [cloneRoot]
      : buildA4PageElements(cloneRoot, innerHeightPx, continuationHeader);

    // Mount every page inside a full A4 white shell (margins baked as CSS padding -> zero clipping)
    sandbox.innerHTML = '';
    sandbox.style.width = `${fullPageWidthPx}px`;

    const fullPageNodes: HTMLElement[] = innerPages.map((innerEl) => {
      innerEl.style.width = '100%';
      innerEl.style.maxWidth = '100%';
      innerEl.style.boxSizing = 'border-box';
      if (isSinglePageFit && innerEl.id === 'pdfWrapper' && measuredHeightPx <= innerHeightPx) {
        innerEl.style.minHeight = `${innerHeightPx}px`;
      }
      const shell = wrapInFullA4PageShell(
        innerEl,
        fullPageWidthPx,
        fullPageHeightPx,
        margins,
        preserveFrame
      );
      sandbox.appendChild(shell);
      return shell;
    });

    await nextFrame();

    const scale = getScaleForPageCount(fullPageNodes.length);
    const windowWidth = fullPageWidthPx;
    const windowHeight = fullPageHeightPx;

    let pdfDoc: {
      addPage: (format?: string, orientation?: PdfOrientation) => void;
      addImage: (
        imageData: string,
        format: string,
        x: number,
        y: number,
        w: number,
        h: number,
        alias?: string,
        compression?: string
      ) => void;
      save: (name: string) => void;
    } | null = null;

    for (let idx = 0; idx < fullPageNodes.length; idx++) {
      const pageShell = fullPageNodes[idx];
      // Show only the active page inside sandbox during capture so html2canvas height is exact
      for (let j = 0; j < fullPageNodes.length; j++) {
        fullPageNodes[j].style.display = j === idx ? (preserveFrame ? 'flex' : 'block') : 'none';
      }
      await nextFrame();

      const workerSeed = html2pdf();
      const workerOptions = {
        margin: 0,
        filename,
        image: { type: 'jpeg' as const, quality: imageQuality },
        pagebreak: { mode: [] as string[] },
        html2canvas: {
          scale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          x: 0,
          y: 0,
          width: fullPageWidthPx,
          windowWidth,
          windowHeight,
          logging: false,
          imageTimeout: 15000,
          onclone: (clonedDoc: Document, clonedEl: HTMLElement) => {
            sanitizeClonedDocumentForHtml2Canvas(clonedDoc, clonedEl, fullPageWidthPx);
          },
        },
        jsPDF: {
          unit: 'mm',
          format: 'a4',
          orientation,
        },
      };
      const pageWorker = workerSeed.set(workerOptions as Parameters<typeof workerSeed.set>[0]);

      await pageWorker.from(pageShell).toCanvas();

      const canvas = (await pageWorker.get('canvas')) as HTMLCanvasElement | null;
      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error(`Blank canvas rendered on PDF page ${idx + 1}.`);
      }

      const naturalMmHeight = (canvas.height / canvas.width) * fullPageWidthMm;
      const maxFullPagePxHeight =
        Math.floor(canvas.width * (fullPageHeightMm / fullPageWidthMm)) - 1;

      if (!pdfDoc) {
        let page1Canvas = canvas;
        if (canvas.height > maxFullPagePxHeight) {
          const fitCanvas = document.createElement('canvas');
          fitCanvas.width = canvas.width;
          fitCanvas.height = maxFullPagePxHeight;
          const fctx = fitCanvas.getContext('2d');
          if (fctx) {
            fctx.fillStyle = '#ffffff';
            fctx.fillRect(0, 0, fitCanvas.width, fitCanvas.height);
            const scaleRatio = maxFullPagePxHeight / canvas.height;
            const drawW = Math.min(fitCanvas.width, Math.round(canvas.width * scaleRatio));
            const offsetX = Math.round((fitCanvas.width - drawW) / 2);
            fctx.drawImage(canvas, offsetX, 0, drawW, fitCanvas.height);
            page1Canvas = fitCanvas;
          }
        }

        const page1Worker = html2pdf().set({
          margin: 0,
          filename,
          image: { type: 'jpeg', quality: imageQuality },
          jsPDF: { unit: 'mm', format: 'a4', orientation },
        });
        await page1Worker.from(page1Canvas).toPdf();
        pdfDoc = await page1Worker.get('pdf');

        if (!pdfDoc) {
          throw new Error('Failed to initialize PDF document.');
        }
      } else {
        const drawHeightMm = Math.min(naturalMmHeight, fullPageHeightMm);
        const drawWidthMm =
          naturalMmHeight > fullPageHeightMm
            ? fullPageWidthMm * (fullPageHeightMm / naturalMmHeight)
            : fullPageWidthMm;
        const offsetX = (fullPageWidthMm - drawWidthMm) / 2;

        const imgData = canvas.toDataURL('image/jpeg', imageQuality);
        pdfDoc.addPage('a4', orientation);
        pdfDoc.addImage(
          imgData,
          'JPEG',
          offsetX,
          0,
          drawWidthMm,
          drawHeightMm,
          undefined,
          'FAST'
        );
      }

      if (idx % 4 === 3) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (!pdfDoc) {
      throw new Error('PDF generation produced no pages.');
    }

    pdfDoc.save(filename);
  } finally {
    if (sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
  }
}

export interface ExportBatchPdfOptions {
  /** Array of DOM elements, each rendered cleanly onto its own A4 page(s) with zero cross-document bleed. */
  elements: HTMLElement[];
  filename: string;
  orientation?: PdfOrientation;
  marginMm?: number | [number, number, number, number];
  fitSinglePageIfClose?: boolean;
  imageQuality?: number;
  onProgress?: (current: number, total: number) => void;
  shouldCancel?: () => boolean;
}

/**
 * Exports multiple independent documents (e.g., admission forms, admit cards, money receipts)
 * into a single sequential, crisp A4 PDF with guaranteed clean page breaks between documents.
 */
export async function exportBatchDocumentsToA4Pdf(options: ExportBatchPdfOptions): Promise<void> {
  const {
    elements,
    filename,
    orientation = 'portrait',
    marginMm = 0,
    fitSinglePageIfClose = true,
    imageQuality = 0.92,
    onProgress,
    shouldCancel,
  } = options;

  if (!elements || elements.length === 0) {
    throw new Error('No document elements were provided for batch PDF export.');
  }

  const margins = normalizeMargin(marginMm);
  const [mTop, mRight, mBottom, mLeft] = margins;
  const fullPageWidthMm = orientation === 'landscape' ? 297 : 210;
  const fullPageHeightMm = orientation === 'landscape' ? 210 : 297;
  const fullPageWidthPx = Math.round(fullPageWidthMm * PX_PER_MM);
  const fullPageHeightPx = Math.round(fullPageHeightMm * PX_PER_MM);
  const innerWidthMm = Math.max(50, fullPageWidthMm - mLeft - mRight);
  const innerHeightMm = Math.max(50, fullPageHeightMm - mTop - mBottom);
  const innerWidthPx = Math.round(innerWidthMm * PX_PER_MM);
  const innerHeightPx = Math.round(innerHeightMm * PX_PER_MM);
  const scale = getScaleForPageCount(elements.length);

  type PdfInstance = {
    addPage: (format?: string, orientation?: PdfOrientation) => void;
    addImage: (
      imageData: string,
      format: string,
      x: number,
      y: number,
      w: number,
      h: number,
      alias?: string,
      compression?: string
    ) => void;
    save: (name: string) => void;
  };
  let pdfDoc: PdfInstance | null = null;

  const sandbox = document.createElement('div');
  sandbox.setAttribute('aria-hidden', 'true');
  sandbox.setAttribute('data-pdf-sandbox', 'true');
  sandbox.style.position = 'fixed';
  sandbox.style.left = '0';
  sandbox.style.top = '0';
  sandbox.style.width = `${fullPageWidthPx}px`;
  sandbox.style.background = '#ffffff';
  sandbox.style.pointerEvents = 'none';
  sandbox.style.zIndex = '-99999';
  sandbox.style.opacity = '0';
  sandbox.style.overflow = 'visible';
  document.body.appendChild(sandbox);

  try {
    for (let docIdx = 0; docIdx < elements.length; docIdx++) {
      if (shouldCancel?.()) {
        throw new Error('BATCH_CANCELLED');
      }
      onProgress?.(docIdx + 1, elements.length);

      const sourceEl = elements[docIdx];
      await waitForImagesAndFonts(sourceEl);

      sandbox.innerHTML = '';
      sandbox.style.width = `${innerWidthPx}px`;

      const cloneRoot = sourceEl.cloneNode(true) as HTMLElement;
      cloneRoot.querySelectorAll('.no-print').forEach((n) => n.remove());
      cloneRoot.style.width = `${innerWidthPx}px`;
      cloneRoot.style.maxWidth = `${innerWidthPx}px`;
      cloneRoot.style.minHeight = 'auto';
      cloneRoot.style.height = 'auto';
      cloneRoot.style.margin = '0';
      cloneRoot.style.boxShadow = 'none';
      cloneRoot.style.border = 'none';
      cloneRoot.style.borderRadius = '0';
      cloneRoot.style.boxSizing = 'border-box';
      cloneRoot.style.transform = 'none';
      cloneRoot.style.overflow = 'visible';

      if (cloneRoot.classList.contains('pdf-watermark-host')) {
        cloneRoot.id = 'pdfWrapper';
        preparePdfWrapperWatermark(cloneRoot);
      } else {
        preparePdfWrapperWatermark(cloneRoot);
      }

      sandbox.appendChild(cloneRoot);
      await normalizeImagesInClone(cloneRoot);
      await waitForImagesAndFonts(cloneRoot);
      await nextFrame();

      const measuredHeightPx = cloneRoot.scrollHeight || cloneRoot.getBoundingClientRect().height;
      const singlePage =
        fitSinglePageIfClose || measuredHeightPx <= innerHeightPx * 1.05;

      const innerPages = singlePage
        ? [cloneRoot]
        : buildA4PageElements(cloneRoot, innerHeightPx);

      sandbox.innerHTML = '';
      sandbox.style.width = `${fullPageWidthPx}px`;

      for (let pIdx = 0; pIdx < innerPages.length; pIdx++) {
        const innerEl = innerPages[pIdx];
        innerEl.style.width = '100%';
        innerEl.style.maxWidth = '100%';
        innerEl.style.boxSizing = 'border-box';
        const shell = wrapInFullA4PageShell(
          innerEl,
          fullPageWidthPx,
          fullPageHeightPx,
          margins,
          false
        );
        sandbox.appendChild(shell);
        await nextFrame();

        const workerSeed = html2pdf();
        const worker = workerSeed.set({
          margin: 0,
          filename,
          image: { type: 'jpeg' as const, quality: imageQuality },
          pagebreak: { mode: [] as string[] },
          html2canvas: {
            scale,
            useCORS: true,
            allowTaint: false,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            x: 0,
            y: 0,
            width: fullPageWidthPx,
            windowWidth: fullPageWidthPx,
            windowHeight: fullPageHeightPx,
            logging: false,
            imageTimeout: 15000,
            onclone: (clonedDoc: Document, clonedEl: HTMLElement) => {
              sanitizeClonedDocumentForHtml2Canvas(clonedDoc, clonedEl, fullPageWidthPx);
            },
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation },
        } as Parameters<typeof workerSeed.set>[0]);

        await worker.from(shell).toCanvas();
        const canvas = (await worker.get('canvas')) as HTMLCanvasElement | null;
        if (!canvas || canvas.width === 0 || canvas.height === 0) {
          throw new Error(`Blank canvas rendered for batch document ${docIdx + 1}`);
        }

        const maxFullPagePxHeight =
          Math.floor(canvas.width * (fullPageHeightMm / fullPageWidthMm)) - 1;
        let finalCanvas = canvas;
        if (canvas.height > maxFullPagePxHeight) {
          const fitCanvas = document.createElement('canvas');
          fitCanvas.width = canvas.width;
          fitCanvas.height = maxFullPagePxHeight;
          const fctx = fitCanvas.getContext('2d');
          if (fctx) {
            fctx.fillStyle = '#ffffff';
            fctx.fillRect(0, 0, fitCanvas.width, fitCanvas.height);
            const ratio = maxFullPagePxHeight / canvas.height;
            const drawW = Math.min(fitCanvas.width, Math.round(canvas.width * ratio));
            const offsetX = Math.round((fitCanvas.width - drawW) / 2);
            fctx.drawImage(canvas, offsetX, 0, drawW, fitCanvas.height);
            finalCanvas = fitCanvas;
          }
        }

        if (!pdfDoc) {
          const p1Worker = html2pdf().set({
            margin: 0,
            filename,
            image: { type: 'jpeg', quality: imageQuality },
            jsPDF: { unit: 'mm', format: 'a4', orientation },
          });
          await p1Worker.from(finalCanvas).toPdf();
          pdfDoc = (await p1Worker.get('pdf')) as PdfInstance | null;
          if (!pdfDoc) throw new Error('Failed to initialize batch PDF.');
        } else {
          const naturalMmH = (finalCanvas.height / finalCanvas.width) * fullPageWidthMm;
          const drawH = Math.min(naturalMmH, fullPageHeightMm);
          const drawW =
            naturalMmH > fullPageHeightMm
              ? fullPageWidthMm * (fullPageHeightMm / naturalMmH)
              : fullPageWidthMm;
          const offsetX = (fullPageWidthMm - drawW) / 2;
          const imgData = finalCanvas.toDataURL('image/jpeg', imageQuality);
          pdfDoc.addPage('a4', orientation);
          pdfDoc.addImage(imgData, 'JPEG', offsetX, 0, drawW, drawH, undefined, 'FAST');
        }

        sandbox.innerHTML = '';
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (!pdfDoc) {
      throw new Error('Batch PDF generation produced no pages.');
    }
    pdfDoc.save(filename);
  } finally {
    if (sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
  }
}

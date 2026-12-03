// Hisobotni PDF qilib saqlash: alohida oq A4 hujjat (yashirin iframe) brauzerning "PDF sifatida saqlash" oynasi orqali.
// Kutubxonasiz: matn haqiqiy (qidirsa, nusxa olsa bo'ladi), o'zbek harflari (ʻ ‘ ’) tizim shriftlarida chiqadi,
// ilovaning qorong'i mavzusi va telefon uslublari hujjatga ta'sir qilmaydi (iframe — alohida sahifa).

/** PDF hujjat uslubi: oq varaq, qora matn, jadvallar sahifa kengligida. */
export const PDF_CSS = `
@page { size: A4 portrait; margin: 14mm 12mm 16mm; }
:root { color-scheme: light; }
html, body { margin: 0; padding: 0; background: #fff !important; color: #111; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Arial, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", "DejaVu Sans", sans-serif; }
.report-doc { color: #111; font-size: 9.5pt; line-height: 1.35; }
.report-doc h1 { font-size: 16pt; margin: 0 0 3pt; }
.report-doc h2 { font-size: 12pt; margin: 14pt 0 5pt; }
.report-doc h3 { font-size: 10.5pt; margin: 10pt 0 4pt; }
.report-doc h1, .report-doc h2, .report-doc h3 { color: #111; break-after: avoid; page-break-after: avoid; }
.report-doc .rd-meta { color: #444; margin: 0 0 10pt; padding-bottom: 6pt; border-bottom: 1pt solid #111; }
.report-doc table { width: 100%; border-collapse: collapse; margin: 0 0 6pt; table-layout: auto; }
.report-doc thead { display: table-header-group; }
.report-doc tfoot { display: table-footer-group; }
.report-doc tr { break-inside: avoid; page-break-inside: avoid; }
.report-doc th, .report-doc td { border: 0.6pt solid #8a8f98; padding: 3pt 4pt; text-align: left; vertical-align: top; color: #111; overflow-wrap: break-word; word-break: normal; hyphens: manual; }
.report-doc th { background: #eef0f3; font-weight: 700; }
.report-doc .num, .report-doc .nw { white-space: nowrap; }
.report-doc .num { text-align: right; font-variant-numeric: tabular-nums; }
.report-doc tr.rd-total td { font-weight: 700; background: #f5f6f8; }
.report-doc tr.rd-year td { background: #f5f6f8; font-weight: 700; }
.report-doc .rd-empty { color: #555; font-style: italic; }
.report-doc .rd-summary td:first-child { width: 62%; }
.report-doc table.rd-kv th { width: 36%; background: #f5f6f8; font-weight: 600; }
.report-doc .rd-bad { color: #b00020; font-weight: 700; }
.report-doc .rd-ok { font-weight: 700; }
.report-doc .rd-page { break-before: page; page-break-before: always; }
.report-doc .rd-page > h2 { margin-top: 0; padding-bottom: 4pt; border-bottom: 1pt solid #111; }
.report-doc .rd-section-header { break-before: page; page-break-before: always; margin: 0 0 8pt; }
.report-doc .rd-section-header + .rd-page { break-before: avoid !important; page-break-before: avoid !important; }
.report-doc .rd-car-accordion-content.collapsed { display: block; }
.no-print, .rd-section-tools, .rd-car-accordion-btn { display: none !important; }
@media screen { body { padding: 12mm; max-width: 210mm; margin: 0 auto; } }
`;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Fayl nomi uchun xavfsiz matn (Windows/Android taqiqlagan belgilarsiz). */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'Hisobot';

/** To'liq HTML hujjat (PDF uchun). */
export function reportPdfHtml(bodyHtml: string, title: string): string {
  return `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><title>${escapeHtml(safeFileName(title))}</title><style>${PDF_CSS}</style></head><body>${bodyHtml}</body></html>`;
}

/**
 * Hisobotni PDF qilib saqlash oynasini ochadi (Chrome/Edge/Android: "PDF sifatida saqlash", iPhone: "Ulashish → Fayllarga saqlash").
 * Asosiy sahifaga tegmaydi: hujjat yashirin iframe'da chop etiladi va keyin o'chiriladi.
 */
export function savePdf(bodyHtml: string, fileName: string): void {
  document.querySelectorAll('iframe[data-pdf-export]').forEach((f) => f.remove());
  const name = safeFileName(fileName);
  const frame = document.createElement('iframe');
  frame.setAttribute('data-pdf-export', '');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none';
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    const prevTitle = document.title;
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      document.title = prevTitle;
      window.setTimeout(() => frame.remove(), 500);
    };
    win.addEventListener('afterprint', cleanup, { once: true });
    // afterprint kelmasa ham (ba'zi mobil brauzerlar) sarlavha tiklanadi.
    window.setTimeout(cleanup, 120_000);
    const go = () => {
      // Brauzer PDF fayliga sahifa sarlavhasini nom qilib beradi.
      document.title = name;
      win.focus();
      win.print();
    };
    const fonts = win.document.fonts;
    if (fonts?.ready) void fonts.ready.then(go, go);
    else go();
  };
  frame.srcdoc = reportPdfHtml(bodyHtml, name);
  document.body.appendChild(frame);
}

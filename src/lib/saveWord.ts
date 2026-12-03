// Hisobotni Word (.doc) fayl sifatida yuklab olish.

/** Word (.doc) uchun alohida (oq fonli) uslub. */
const WORD_CSS = `
.report-doc { background: #fff; color: #0f172a; font-family: Arial, sans-serif; font-size: 12pt; line-height: 1.45; }
.report-doc h1 { font-size: 18pt; margin: 0 0 2pt; }
.report-doc h2 { font-size: 13pt; margin: 18pt 0 6pt; }
.report-doc .rd-meta { color: #475569; margin: 0 0 12pt; }
.report-doc table { width: 100%; border-collapse: collapse; margin-bottom: 6pt; }
.report-doc th, .report-doc td { border: 1px solid #cbd5e1; padding: 4pt 6pt; text-align: left; vertical-align: top; }
.report-doc th { background: #f1f5f9; font-weight: 700; }
.report-doc td.num, .report-doc th.num { text-align: right; white-space: nowrap; }
.report-doc tr.rd-total td { font-weight: 700; background: #f8fafc; }
.report-doc .rd-empty { color: #64748b; font-style: italic; }
.report-doc .rd-summary td:first-child { width: 60%; }
.report-doc .rd-page { page-break-before: always; break-before: page; }
.report-doc h3 { font-size: 11.5pt; margin: 12pt 0 4pt; color: #047857; }
.report-doc table.rd-kv th { width: 38%; background: #f8fafc; font-weight: 600; }
.report-doc .rd-year td { background: #ecfdf5; font-weight: 700; }
.report-doc .rd-bad { color: #dc2626; font-weight: 700; }
.report-doc .rd-ok { color: #047857; font-weight: 700; }
.rd-car-accordion-content.collapsed { display: block; }
`;

export function saveWord(bodyHtml: string, fileName: string) {
  const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${fileName.replace(/[<>&]/g, '')}</title><style>${WORD_CSS}</style></head><body>${bodyHtml}</body></html>`;
  const url = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.replace(/[\\/:*?"<>|]/g, '-')}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// SMS / hisobchi / shartnoma matnlari (mobil ilovadagi sms_service.dart va insights.dart kabi).
import type { Car, Payment, Sale } from '../api/types';
import { formatDate, formatDateShort } from './dates';
import { firstName, formatMoney, formatPhone, phoneDigits } from './format';
import { isPlan, METHOD_LABEL, type SaleSummary } from './installment';
import { plateText } from './plate';

const so = 'so‘m';

const carLine = (sale: Sale, car?: Car | null) => {
  const model = car?.model ?? sale.car?.model ?? 'Avtomobil';
  const plate = plateText(car?.plate ?? sale.car?.plate ?? '');
  return plate ? `${model} (${plate})` : model;
};

export function saleConfirmationSms(sale: Sale, s: SaleSummary, car?: Car | null, signature = 'AvtoDiler'): string {
  const name = firstName(sale.buyerName);
  if (!isPlan(sale)) return `Hurmatli ${name}! ${carLine(sale, car)} xaridingiz bilan tabriklaymiz. To‘liq to‘landi: ${formatMoney(sale.price)} ${so}. ${signature}`;
  return [
    `Hurmatli ${name}! ${carLine(sale, car)} xaridi rasmiylashtirildi.`,
    `Narxi: ${formatMoney(s.total)} ${so}`,
    `To‘landi: ${formatMoney(s.paid)} ${so}`,
    `Qoldi: ${formatMoney(s.remaining)} ${so}`,
    `Muddat: ${sale.months} oy, har oy ${formatMoney(sale.monthlyPayment)} ${so}`,
    s.schedule[0] ? `1-to‘lov: ${formatDateShort(s.schedule[0].dueDate)}` : '',
    signature,
  ]
    .filter(Boolean)
    .join('\n');
}

export function reminderSms(sale: Sale, s: SaleSummary, car?: Car | null): string {
  const name = firstName(sale.buyerName);
  if (s.isOverdue) {
    return `Hurmatli ${name}! “${carLine(sale, car)}” bo‘yicha ${formatMoney(s.overdueAmount)} ${so} to‘lovingiz ${s.overdueDays} kun kechikmoqda. Iltimos, zudlik bilan to‘lovni amalga oshiring yoki biz bilan bog‘laning.`;
  }
  const n = s.next;
  if (!n) return '';
  return `Hurmatli ${name}! “${carLine(sale, car)}” avtomobili bo‘yicha ${formatDateShort(n.dueDate)} kuniga qadar ${formatMoney(n.left)} ${so} navbatdagi to‘lov muddati. O‘z vaqtida to‘lashingizni so‘raymiz.`;
}

export function paymentReceiptSms(sale: Sale, amount: number, receipt: string, remainingAfter: number, car?: Car | null): string {
  return `Hurmatli ${firstName(sale.buyerName)}! “${carLine(sale, car)}” uchun ${formatMoney(amount)} ${so} to‘lov qabul qilindi.${receipt ? ` Kvitansiya №${receipt}.` : ''} Qoldiq qarz: ${formatMoney(remainingAfter)} ${so}. Rahmat!`;
}

/** Hisobchiga: yangi sotuv. */
export function accountantSaleText(sale: Sale, s: SaleSummary, dealership: string, car?: Car | null): string {
  const lines = [
    `Yangi sotuv${dealership ? ` — ${dealership}` : ''}`,
    `Sana: ${formatDateShort(sale.saleDate)}`,
    `Xaridor: ${sale.buyerName}${sale.buyerPhone ? `, ${formatPhone(sale.buyerPhone)}` : ''}`,
    `Mashina: ${[car?.model ?? sale.car?.model, car?.year ?? sale.car?.year, plateText(car?.plate ?? sale.car?.plate ?? '')].filter(Boolean).join(', ')}`,
    `To‘lov: ${isPlan(sale) ? `Nasiya, ${sale.months} oy` : 'Naqd'}`,
    `Narxi: ${formatMoney(sale.price)} ${so}`,
  ];
  if (isPlan(sale)) {
    lines.push(`Boshlang‘ich: ${formatMoney(sale.downPayment)} ${so}`, `Har oy: ${formatMoney(sale.monthlyPayment)} ${so}`, `Qoldiq: ${formatMoney(s.remaining)} ${so}`);
  }
  return lines.join('\n');
}

/** Hisobchiga: to'lov qabul qilindi. */
export function accountantPaymentText(sale: Sale, p: Pick<Payment, 'amount' | 'date' | 'method' | 'receiptNumber'>, remainingAfter: number, car?: Car | null): string {
  return [
    'To‘lov qabul qilindi',
    `Sana: ${formatDateShort(p.date)}`,
    `Mijoz: ${sale.buyerName}`,
    `Mashina: ${carLine(sale, car)}`,
    `Summa: ${formatMoney(p.amount)} ${so} (${METHOD_LABEL[p.method] ?? 'Naqd'})`,
    p.receiptNumber ? `Kvitansiya: ${p.receiptNumber}` : '',
    `Qoldiq qarz: ${formatMoney(remainingAfter)} ${so}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** To'liq shartnoma matni (Telegram/WhatsApp orqali ulashish uchun). */
export function fullContractText(sale: Sale, s: SaleSummary, car?: Car | null): string {
  const out = [
    isPlan(sale) ? '📄 AVTOMOBIL BO‘LIB TO‘LASH SHARTNOMASI' : '📄 AVTOMOBIL SOTUV SHARTNOMASI',
    `Sana: ${formatDate(sale.saleDate)}`,
    '----------------------------------------',
    '👤 XARIDOR:',
    `Ism, familiya: ${sale.buyerName}`,
    `Telefon: ${sale.buyerPhone ? formatPhone(sale.buyerPhone) : '—'}`,
    '',
    '🚗 AVTOMOBIL:',
    `Model: ${car?.model ?? sale.car?.model ?? '—'}`,
    `Yili: ${car?.year ?? sale.car?.year ? `${car?.year ?? sale.car?.year}-yil` : '—'}`,
    `Davlat raqami: ${plateText(car?.plate ?? sale.car?.plate ?? '') || '—'}`,
    '',
    '💰 TO‘LOV SHARTLARI:',
    `Umumiy narx: ${formatMoney(sale.price)} ${so}`,
  ];
  if (isPlan(sale)) {
    out.push(
      `Boshlang‘ich to‘lov: ${formatMoney(sale.downPayment)} ${so}`,
      `Qoldiq summa: ${formatMoney(s.remaining)} ${so}`,
      `Muddat: ${sale.months} oy`,
      `Oylik to‘lov: ${formatMoney(sale.monthlyPayment)} ${so}`,
      '----------------------------------------',
      '📅 OYLIK TO‘LOV GRAFIGI:',
      ...s.schedule.map((i) => `${i.number}-oy (${formatDate(i.dueDate)}): ${i.state === 'paid' ? '✓ To‘langan' : `${formatMoney(i.left)} ${so}`}`),
    );
  } else {
    out.push('To‘lov: Naqd, to‘liq to‘langan');
  }
  out.push('----------------------------------------', 'AvtoDiler hisob tizimi orqali shakllantirildi.');
  return out.join('\n');
}

// ---------- Ochish: telefon, SMS, Telegram, ulashish ----------
export const telHref = (phone: string) => `tel:+998${phoneDigits(phone)}`;

export function smsHref(phone: string, body: string): string {
  const to = phoneDigits(phone) ? `+998${phoneDigits(phone)}` : '';
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  return `sms:${to}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
}

export const telegramShareHref = (text: string) => `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(text)}`;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      /* foydalanuvchi bekor qildi — nusxa olamiz */
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

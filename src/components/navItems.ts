import { Car, Database, Phone, TrendingUp, Users, Wallet } from 'lucide-react';

// Pastki menyu (telefon) — 4 ta tugma (sotish mashina kartasidan); `short` — pastki menyudagi qisqa nom.
// Hisobot ikkiga bo'lingan: Nasiya va Naqd. "Avvalgi mashinalar" faqat Mashinalar sahifasi tepasidagi tugmada (yon menyuda emas).
// `owner` — faqat salon egasiga (xodimda yashirin: hisobot, foyda, avvalgi mashinalar, saqlash).
export const NAV = [
  { to: '/cars', label: 'Mashinalar', short: 'Mashinalar', icon: Car, owner: false },
  { to: '/clients', label: 'Mijozlar', short: 'Mijozlar', icon: Users, owner: false },
  { to: '/hisobot', label: 'Hisobot', short: 'Hisobot', icon: Wallet, owner: true },
  { to: '/foyda', label: 'Foyda va xarajat', short: 'Foyda', icon: TrendingUp, owner: true },
] as const;

export const SIDE_NAV = [
  ...NAV,
  // Qo'ng'iroq bo'limi hali tayyor emas — sahifa "Jarayonda" deb ko'rsatadi.
  { to: '/call', label: 'Qo‘ng‘iroq', short: 'Qo‘ng‘iroq', icon: Phone, owner: false },
  { to: '/saqlash', label: 'Ma’lumotlarni saqlash', short: 'Saqlash', icon: Database, owner: true },
] as const;

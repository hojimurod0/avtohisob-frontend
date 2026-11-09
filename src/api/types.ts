// Ilova ichidagi ma'lumot turlari (camelCase). Server JSON (snake_case) mappers.ts da shularga aylanadi.
// ID lar — serverdagi UUID satrlar. Sanalar — "YYYY-MM-DD" satr (vaqt zonasi siljishi bo'lmasin).

export type ID = string;
/** "YYYY-MM-DD" */
export type DateStr = string;

export type UserRole = 'owner' | 'manager';

export interface AppUser {
  id: ID;
  name: string;
  phone: string;
  role: UserRole;
  dealershipName: string;
}

export type CarStatus = 'stock' | 'sold';

export interface Car {
  id: ID;
  model: string;
  year: number | null;
  /** Ko'rsatish uchun formatlangan: "01 A 123 BC", "Raqamsiz", "Tranzit · T123" */
  plate: string;
  status: CarStatus;
  price: number;
  /** Serverdagi `purchase_price` (bo'lsa). Asosiy tannarx — "Mashina olingan narxi" xarajati. */
  purchasePrice: number;
  totalExpenses: number;
  createdAt: DateStr;
  /** Mashina kimdan olingani (sotuvchi). */
  sellerName?: string;
  sellerPhone?: string;
}

export interface CarDraft {
  id?: ID;
  model: string;
  year: number | null;
  plate: string;
  price: number;
  sellerName?: string;
  sellerPhone?: string;
  /** Omborga kelgan sana (avvalgi mashinalarda — sotuv sanasi). */
  createdAt?: DateStr;
}

/** Qo'lda kiritilgan oylik reja: har oy qancha to'lashi kerak. */
export interface ScheduleRow {
  dueDate: DateStr;
  amount: number;
}

export interface Expense {
  id: ID;
  carId: ID;
  date: DateStr;
  title: string;
  amount: number;
}

/** Umumiy (mashinaga bog'lanmagan) xarajat: ijara, oylik, reklama va h.k. */
export interface Overhead {
  id: ID;
  date: DateStr;
  category: string;
  note: string;
  amount: number;
}

export type SaleType = 'cash' | 'plan';
export type SaleStatus = 'active' | 'closed' | 'cancelled';

export interface Sale {
  id: ID;
  carId: ID;
  car: { model: string; plate: string; year: number | null } | null;
  buyerName: string;
  buyerPhone: string;
  /** ID-karta / pasport raqami ("AD1234567"). */
  passportNumber: string;
  /** JShShIR — 14 ta raqam. */
  passportPinfl: string;
  /** Telefonda olingan pasport rasmi (oldi tomoni server manzili). Bo'sh — rasm yo'q. */
  passportPhoto: string;
  /** Pasportning orqa tomoni rasmi (server manzili). Bo'sh — rasm yo'q. */
  passportPhotoBack: string;
  type: SaleType;
  saleDate: DateStr;
  price: number;
  downPayment: number;
  actualDownPayment: number | null;
  months: number;
  firstDueDate: DateStr | null;
  monthlyPayment: number;
  lastPayment: number;
  financed: number;
  note: string;
  promiseDate: DateStr | null;
  promiseNote: string;
  status: SaleStatus;
  createdAt: DateStr;
  /** "Avvalgi mashinalar": ilovadan oldin sotilgan, tarixdan kiritilgan shartnoma. */
  legacy?: boolean;
  /** Qo'lda kiritilgan oylik reja (bo'lmasa — oylar teng bo'linadi). */
  customSchedule?: ScheduleRow[] | null;
}

export type PaymentKind = 'down' | 'installment' | 'cash';
export type PaymentMethod = 'cash' | 'card' | 'transfer';

export interface Payment {
  id: ID;
  saleId: ID;
  date: DateStr;
  amount: number;
  kind: PaymentKind;
  method: PaymentMethod;
  note: string;
  contractAmount: number | null;
  receiptNumber: string;
  isVoided: boolean;
  voidReason: string;
  voidedAt: string | null;
}

export interface SaleDraft {
  carId: ID;
  buyerName: string;
  buyerPhone: string;
  /** Ixtiyoriy: "AD1234567". */
  passportNumber?: string;
  /** Ixtiyoriy: 14 ta raqam. */
  passportPinfl?: string;
  /** Ixtiyoriy: pasport oldi tomoni rasmi (fayl). */
  passportPhotoFile?: File | null;
  /** Ixtiyoriy: pasport orqa tomoni rasmi (fayl). */
  passportPhotoBackFile?: File | null;
  type: SaleType;
  saleDate: DateStr;
  price: number;
  downPayment: number;
  months: number;
  firstDueDate: DateStr;
  note: string;
  /** Avvalgi (tarixiy) shartnoma. */
  legacy?: boolean;
  /** Qo'lda kiritilgan oylik reja. */
  customSchedule?: ScheduleRow[] | null;
}

/** Avvalgi mashina: mashina + shartnoma + to'langan oylar bitta so'rovda (POST /sales/legacy). */
export interface LegacySaleDraft {
  buyerName: string;
  buyerPhone: string;
  plate: string;
  model: string;
  year: number;
  sellerName?: string;
  sellerPhone?: string;
  saleDate: DateStr;
  price: number;
  downPayment: number;
  months: number;
  firstDueDate: DateStr | null;
  note?: string;
  /** Bo'sh — naqd (qoldiqsiz) sotuv. */
  schedule: (ScheduleRow & { paid: boolean })[];
}

export interface PaymentDraft {
  saleId: ID;
  amount: number;
  date: DateStr;
  method: PaymentMethod;
  note: string;
}

export interface Settings {
  dealershipName: string;
  accountantPhone: string;
  reminderEnabled: boolean;
  reminderTime: string;
}

export interface CashReport {
  date: DateStr | null;
  streetMoney: number;
  collectedToday: number;
  todayCount: number;
  overdueTotal: number;
  overdueCount: number;
  months: { month: DateStr; amount: number; count: number }[];
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  saleId: ID | null;
  createdAt: string | null;
}

export interface DataSnapshot {
  cars: Car[];
  sales: Sale[];
  payments: Payment[];
}

/** Backend bilan ishlash interfeysi: jonli server (remote.ts) yoki sinov rejimi (mock.ts). */
export interface Repository {
  readonly mode: 'remote' | 'mock';
  hasSession(): boolean;
  login(phone: string, password: string): Promise<AppUser>;
  me(): Promise<AppUser>;
  logout(): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;

  loadAll(): Promise<DataSnapshot>;
  getCashReport(date: DateStr): Promise<CashReport | null>;

  saveCar(car: CarDraft): Promise<Car>;
  deleteCar(id: ID): Promise<void>;
  /** Faqat sotuvchi (sotilgan mashinada ham ruxsat). */
  updateCarSeller(id: ID, name: string, phone: string): Promise<void>;
  getExpenses(carId: ID): Promise<Expense[]>;
  addExpense(carId: ID, e: { date: DateStr; title: string; amount: number }): Promise<void>;
  deleteExpense(id: ID): Promise<void>;
  /** Umumiy xarajatlar (ijara, oylik, reklama...). */
  getOverheads(): Promise<Overhead[]>;
  addOverhead(o: Omit<Overhead, 'id'>): Promise<Overhead>;
  deleteOverhead(id: ID): Promise<void>;

  createSale(d: SaleDraft): Promise<ID>;
  createLegacySale(d: LegacySaleDraft): Promise<ID>;
  cancelSale(saleId: ID, reason: string): Promise<void>;
  updatePassport(saleId: ID, number: string, pinfl: string): Promise<Sale>;
  uploadPassportPhoto(saleId: ID, side: 'front' | 'back', file: File): Promise<void>;
  addPayment(p: PaymentDraft): Promise<{ receiptNumber: string }>;
  voidPayment(paymentId: ID, reason: string): Promise<void>;
  getReportText(saleId: ID): Promise<string | null>;

  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;

  getNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}

// Ilova ichidagi ma'lumot turlari (camelCase). Server JSON (snake_case) mappers.ts da shularga aylanadi.
// ID lar — serverdagi UUID satrlar. Sanalar — "YYYY-MM-DD" satr (vaqt zonasi siljishi bo'lmasin).

export type ID = string;
/** "YYYY-MM-DD" */
export type DateStr = string;

/** `owner` — salon egasi; `staff` — xodim (hisobot, foyda, tannarx va boshqaruv yopiq). */
export type UserRole = 'owner' | 'staff';

export interface AppUser {
  id: ID;
  name: string;
  phone: string;
  role: UserRole;
  dealershipName: string;
  /** Xodim lavozimi (faqat matn: "Menejer", "Sotuvchi"). */
  position?: string;
}

/** Kim kiritgani (sotuv, to'lov). Eski yozuvlarda — null. */
export interface CreatedBy {
  id: ID;
  name: string;
}

/** Salon xodimi (Profil → Xodimlar, faqat egasi). */
export interface StaffMember {
  id: ID;
  name: string;
  phone: string;
  position: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface StaffDraft {
  name: string;
  phone: string;
  pin: string;
  position: string;
}

/** Mijozga ochiq qarz havolasi: `<WEB_URL>/q/<token>`. */
export interface PublicLink {
  token: string;
  createdAt: string | null;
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
  /** Serverdagi `purchase_price`: "Mashina olingan narxi" xarajatlari yig'indisi (kiritilmagan — 0). */
  purchasePrice: number;
  /** ESKI `total_expenses`: barcha xarajatlar, olingan narx BILAN (= `costTotal`). */
  totalExpenses: number;
  /** `expenses_total`: olingan narxsiz qolgan xarajatlar (ta'mir, hujjat...). */
  expensesTotal: number;
  /** `cost_total`: tannarx = olingan narx + xarajatlar. `purchasePrice + totalExpenses` — ikki marta hisoblash! */
  costTotal: number;
  /** `profit`: sotuv narxi − tannarx; faqat sotilgan va olingan narxi kiritilgan mashinada, aks holda null. */
  profit: number | null;
  /** Mashinani omborga qo'shgan foydalanuvchi (eski mashinalarda null). Sana — `createdAt`. */
  createdBy?: CreatedBy | null;
  /** Sotuvni kiritgan foydalanuvchi (`sale.sold_by`; eski sotuvlarda null). */
  soldBy?: CreatedBy | null;
  createdAt: DateStr;
  /** Asosiy (birinchi) rasm — ro'yxatdagi kartada ko'rsatiladi. */
  coverPhotoId?: string | null;
  /** Mashina kimdan olingani (sotuvchi). */
  sellerName?: string;
  sellerPhone?: string;
  /** Sotuvchining ID-karta / pasport raqami ("AD1234567"). Bo'sh — kiritilmagan. */
  sellerPassport?: string;
  /** Sotuvchining JShShIR (14 ta raqam). */
  sellerPinfl?: string;
  /** Sotuvchi pasportining oldi tomoni rasmi (server manzili, token bilan olinadi). Bo'sh — rasm yo'q. */
  sellerPassportPhoto?: string;
  /** Sotuvchi pasportining orqa tomoni rasmi (server manzili). */
  sellerPassportPhotoBack?: string;
  /** Rangi ("Oq", "Qora metallik"). Bo'sh — kiritilmagan (eski server/kesh: maydon yo'q). */
  color?: string;
  /** Probegi, km. null — kiritilmagan. */
  mileage?: number | null;
}

export interface CarDraft {
  id?: ID;
  model: string;
  year: number | null;
  plate: string;
  price: number;
  sellerName?: string;
  sellerPhone?: string;
  /** Ixtiyoriy: sotuvchi pasporti raqami. `undefined` — o'zgartirilmaydi, '' — tozalanadi. */
  sellerPassport?: string;
  /** Ixtiyoriy: sotuvchi JShShIR. `undefined` — o'zgartirilmaydi, '' — tozalanadi. */
  sellerPinfl?: string;
  /** Omborga kelgan sana (avvalgi mashinalarda — sotuv sanasi). */
  createdAt?: DateStr;
  /** Ixtiyoriy: rangi. `undefined` — yuborilmaydi (o'zgarmaydi), '' — tozalanadi. */
  color?: string;
  /** Ixtiyoriy: probegi (km). `undefined` — yuborilmaydi, null — tozalanadi. */
  mileage?: number | null;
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

/** Mashina rasmi (serverda). `url` — himoyalangan manzil, token bilan olinadi. */
export interface CarPhoto {
  id: ID;
  carId: ID;
  url: string;
  position: number;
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
  createdBy?: CreatedBy | null;
  /** Mijozga ochiq qarz havolasi (bo'lsa). */
  publicLink?: PublicLink | null;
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
  createdBy?: CreatedBy | null;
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
  /** Ixtiyoriy: rangi (bo'sh — yuborilmaydi). */
  color?: string;
  /** Ixtiyoriy: probegi, km (null — yuborilmaydi). */
  mileage?: number | null;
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
  /** Bir to'lov oynasidagi barcha urinishlarda bir xil: javob kelmay qayta bosilsa ikkinchi to'lov yozilmaydi. */
  idempotencyKey?: string;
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

/** Bildirishnomalar sahifasi va dilerning BARCHA o'qilmaganlari soni (server bermasa — null). */
export interface NotificationPage {
  items: AppNotification[];
  unreadCount: number | null;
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
  /** Sotuvchi pasporti raqami va JShShIR (sotilgan mashinada ham ruxsat). Bo'sh satr — tozalaydi. */
  updateCarSellerPassport(id: ID, number: string, pinfl: string): Promise<void>;
  /** Sotuvchi pasporti rasmi (oldi / orqasi). Qayta yuklansa eskisi almashtiriladi. */
  uploadCarPassportPhoto(id: ID, side: 'front' | 'back', file: File): Promise<void>;
  getExpenses(carId: ID): Promise<Expense[]>;
  /**
   * Bir nechta mashina xarajatlari bitta so'rovda (ko'pi bilan [EXPENSES_BULK_MAX] ta id). Ixtiyoriy: yo'q bo'lsa yoki
   * eski server 404 qaytarsa — har mashina alohida so'raladi.
   */
  getExpensesForCars?(carIds: ID[]): Promise<Record<ID, Expense[]>>;
  addExpense(carId: ID, e: { date: DateStr; title: string; amount: number }): Promise<void>;
  deleteExpense(id: ID): Promise<void>;
  /** Umumiy xarajatlar (ijara, oylik, reklama...). */
  getOverheads(): Promise<Overhead[]>;
  addOverhead(o: Omit<Overhead, 'id'>): Promise<Overhead>;
  deleteOverhead(id: ID): Promise<void>;
  /** Mashina rasmlari (eng ko'pi 8 ta). */
  getCarPhotos(carId: ID): Promise<CarPhoto[]>;
  addCarPhoto(carId: ID, file: File): Promise<CarPhoto>;
  deleteCarPhoto(carId: ID, photoId: ID): Promise<void>;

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

  /** Xodimlar (faqat egasi). */
  getStaff(): Promise<StaffMember[]>;
  createStaff(d: StaffDraft): Promise<StaffMember>;
  updateStaff(id: ID, patch: { name?: string; position?: string; isActive?: boolean }): Promise<StaffMember>;
  resetStaffPin(id: ID, pin: string): Promise<void>;
  /** Xodimni o'chirish (faqat egasi); tarixdagi "kim kiritgan" ismi saqlanadi. */
  deleteStaff(id: ID): Promise<void>;

  /** Mijozga qarz havolasi: yaratadi yoki borini qaytaradi. */
  createPublicLink(saleId: ID): Promise<PublicLink>;
  deletePublicLink(saleId: ID): Promise<void>;

  getNotifications(): Promise<NotificationPage>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}

/** `GET /expenses?car_ids=` bitta so'rovdagi mashinalar soni (server chegarasi 200). */
export const EXPENSES_BULK_MAX = 100;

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
  totalExpenses: number;
  createdAt: DateStr;
}

export interface CarDraft {
  id?: ID;
  model: string;
  year: number | null;
  plate: string;
  price: number;
}

export interface Expense {
  id: ID;
  carId: ID;
  date: DateStr;
  title: string;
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
  type: SaleType;
  saleDate: DateStr;
  price: number;
  downPayment: number;
  months: number;
  firstDueDate: DateStr;
  note: string;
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
  getExpenses(carId: ID): Promise<Expense[]>;
  addExpense(carId: ID, e: { date: DateStr; title: string; amount: number }): Promise<void>;
  deleteExpense(id: ID): Promise<void>;

  createSale(d: SaleDraft): Promise<ID>;
  cancelSale(saleId: ID, reason: string): Promise<void>;
  updatePromise(saleId: ID, promiseDate: DateStr | null, note: string): Promise<void>;
  addPayment(p: PaymentDraft): Promise<{ receiptNumber: string }>;
  voidPayment(paymentId: ID, reason: string): Promise<void>;
  getReportText(saleId: ID): Promise<string | null>;

  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;

  getNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}

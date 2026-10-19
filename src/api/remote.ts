// Jonli backend (mobil ilova ishlatadigan aynan shu API). Swagger: http://45.151.122.12:4000/api/docs
import { toApiPhone } from '../lib/format';
import { plateForApi } from '../lib/plate';
import { AppError, createHttp, listOf, mapOf, tokenStore, tokensFrom } from './http';
import { mapCar, mapCashReport, mapExpense, mapNotification, mapPayment, mapSale, mapSettings, mapUser } from './mappers';
import type { Repository, Settings } from './types';

const enc = encodeURIComponent;

export function createRemoteRepository(baseUrl: string, onUnauthorized: () => void): Repository {
  const http = createHttp(baseUrl, onUnauthorized);

  return {
    mode: 'remote',
    hasSession: () => !!tokenStore.get()?.accessToken,

    async login(phone, password) {
      const data = mapOf(await http.public('POST', '/auth/login', { phone: toApiPhone(phone), password }));
      const t = tokensFrom(data) ?? tokensFrom(mapOf(data.tokens));
      if (!t) throw new AppError('Server token qaytarmadi');
      tokenStore.set(t);
      return mapUser(data);
    },

    async me() {
      return mapUser(mapOf(await http.get('/auth/me')));
    },

    async logout() {
      const refreshToken = tokenStore.get()?.refreshToken;
      try {
        await http.post('/auth/logout', refreshToken ? { refresh_token: refreshToken } : {});
      } catch {
        /* token eskirgan bo'lsa ham chiqamiz */
      }
      tokenStore.clear();
    },

    async changePassword(oldPassword, newPassword) {
      await http.put('/auth/change-password', { old_password: oldPassword, new_password: newPassword });
    },

    async loadAll() {
      const [cars, sales, payments] = await Promise.all([
        http.getAll('/cars', { status: 'all' }),
        http.getAll('/sales', { status: 'all' }),
        http.getAll('/payments', { from: '2000-01-01', to: '2100-12-31' }),
      ]);
      return {
        cars: cars.map(mapCar),
        sales: sales.map(mapSale).filter((s) => s.status !== 'cancelled'),
        payments: payments.map(mapPayment),
      };
    },

    async getCashReport(date) {
      try {
        return mapCashReport(await http.get(`/reports/cash?date=${enc(date)}`));
      } catch {
        return null; // sahifa o'zi hisoblaydi
      }
    },

    async saveCar(car) {
      // Server faqat model, year, plate, price qabul qiladi (ortiqcha maydon → 400).
      const body: Record<string, unknown> = { model: car.model.trim(), plate: plateForApi(car.plate) };
      if (car.year) body.year = car.year;
      if (car.price > 0) body.price = car.price;
      const data = car.id ? await http.put(`/cars/${enc(car.id)}`, body) : await http.post('/cars', body);
      return mapCar(mapOf(data));
    },

    async deleteCar(carId) {
      await http.del(`/cars/${enc(carId)}`);
    },

    async getExpenses(carId) {
      return listOf(await http.get(`/cars/${enc(carId)}/expenses`)).map((e) => mapExpense(e, carId));
    },

    async addExpense(carId, e) {
      await http.post(`/cars/${enc(carId)}/expenses`, { date: e.date, title: e.title.trim(), amount: e.amount });
    },

    async deleteExpense(expenseId) {
      await http.del(`/expenses/${enc(expenseId)}`);
    },

    async createSale(d) {
      const body: Record<string, unknown> = {
        car_id: d.carId,
        buyer_name: d.buyerName.trim(),
        type: d.type,
        sale_date: d.saleDate,
        price: d.price,
      };
      const phone = toApiPhone(d.buyerPhone);
      if (phone) body.buyer_phone = phone;
      if (d.note.trim()) body.note = d.note.trim();
      if (d.type === 'plan') {
        body.down_payment = d.downPayment;
        body.actual_down_payment = d.downPayment;
        body.months = d.months;
        body.first_due_date = d.firstDueDate;
      }
      const data = mapOf(await http.post('/sales', body));
      const sale = mapOf(data.sale ?? data);
      return String(sale.id ?? '');
    },

    async cancelSale(saleId, reason) {
      await http.post(`/sales/${enc(saleId)}/cancel`, { reason });
    },

    async updatePromise(saleId, promiseDate, note) {
      await http.put(`/sales/${enc(saleId)}/promise`, { promise_date: promiseDate, promise_note: note });
    },

    async addPayment(p) {
      const body: Record<string, unknown> = { amount: p.amount, date: p.date, method: p.method };
      if (p.note.trim()) body.note = p.note.trim();
      const data = mapOf(await http.post(`/sales/${enc(p.saleId)}/payments`, body));
      const payment = mapOf(data.payment ?? data);
      return { receiptNumber: String(payment.receipt_number ?? '') };
    },

    async voidPayment(paymentId, reason) {
      await http.post(`/payments/${enc(paymentId)}/void`, { reason });
    },

    async getReportText(saleId) {
      try {
        const data = await http.get(`/sales/${enc(saleId)}/report-text`);
        if (typeof data === 'string') return data;
        const m = mapOf(data);
        return (m.text ?? m.report_text ?? null) as string | null;
      } catch {
        return null;
      }
    },

    async getSettings() {
      return mapSettings(mapOf(await http.get('/settings')));
    },

    async saveSettings(patch: Partial<Settings>) {
      const body: Record<string, unknown> = {};
      if (patch.dealershipName !== undefined) body.dealership_name = patch.dealershipName.trim();
      if (patch.accountantPhone !== undefined) {
        const p = toApiPhone(patch.accountantPhone);
        body.accountant_phone = p || '';
      }
      if (patch.reminderEnabled !== undefined) body.reminder_enabled = patch.reminderEnabled;
      if (patch.reminderTime !== undefined) body.reminder_time = patch.reminderTime;
      return mapSettings(mapOf(await http.put('/settings', body)));
    },

    async getNotifications() {
      return listOf(await http.get('/notifications?page=1&limit=50')).map(mapNotification);
    },

    async markNotificationRead(nid) {
      await http.post(`/notifications/${enc(nid)}/read`);
    },

    async markAllNotificationsRead() {
      await http.post('/notifications/read-all');
    },
  };
}

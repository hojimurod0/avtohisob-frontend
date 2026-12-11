// Jonli backend (AvtoHisob backend, ../backend). Swagger: http://localhost:4000/api/docs
import { toApiPhone } from "../lib/format";
import { API_V2, encodeSaleNote, saveSellerLocal } from "../lib/legacy";
import { API_PASSPORT, encodePassportNote } from "../lib/passport";
import { carPlatePayload } from "../lib/plate";
import {
  AppError,
  createHttp,
  listOf,
  mapOf,
  tokenStore,
  tokensFrom,
} from "./http";
import {
  mapCar,
  mapCarPhoto,
  mapCashReport,
  mapExpense,
  groupExpensesByCar,
  mapNotification,
  unreadCountOf,
  mapOverhead,
  mapPayment,
  mapProfitReport,
  mapPublicLink,
  mapSale,
  mapSettings,
  mapStaff,
  mapUser,
} from "./mappers";
import type { Repository, Settings } from "./types";

const enc = encodeURIComponent;

export function createRemoteRepository(
  baseUrl: string,
  onUnauthorized: () => void,
): Repository {
  const http = createHttp(baseUrl, onUnauthorized);

  return {
    mode: "remote",
    hasSession: () => !!tokenStore.get()?.accessToken,

    async login(phone, password) {
      const data = mapOf(
        await http.public("POST", "/auth/login", {
          phone: toApiPhone(phone),
          password,
        }),
      );
      const t = tokensFrom(data) ?? tokensFrom(mapOf(data.tokens));
      if (!t) throw new AppError("Server token qaytarmadi");
      tokenStore.set(t);
      return mapUser(data);
    },

    async me() {
      return mapUser(mapOf(await http.get("/auth/me")));
    },

    async logout() {
      const refreshToken = tokenStore.get()?.refreshToken;
      try {
        await http.post(
          "/auth/logout",
          refreshToken ? { refresh_token: refreshToken } : {},
        );
      } catch {
        /* token eskirgan bo'lsa ham chiqamiz */
      }
      tokenStore.clear();
    },

    async changePassword(oldPassword, newPassword) {
      const data = await http.put("/auth/change-password", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      // Server parol almashganda barcha eski sessiyalarni yopadi va shu qurilmaga yangi tokenlar beradi.
      const fresh = tokensFrom(data);
      if (fresh) tokenStore.set(fresh);
    },

    async loadAll() {
      const [cars, sales, payments] = await Promise.all([
        http.getAll("/cars", { status: "all" }),
        http.getAll("/sales", { status: "all" }),
        http.getAll("/payments", { from: "2000-01-01", to: "2100-12-31" }),
      ]);
      const all = sales.map(mapSale);
      return {
        cars: cars.map(mapCar),
        sales: all.filter((s) => s.status !== "cancelled"),
        payments: payments.map(mapPayment),
        cancelledSales: all.filter((s) => s.status === "cancelled"),
      };
    },

    async getCashReport(date) {
      try {
        return mapCashReport(await http.get(`/reports/cash?date=${enc(date)}`));
      } catch {
        return null; // sahifa o'zi hisoblaydi
      }
    },

    async getProfitReport(from, to) {
      const q = new URLSearchParams();
      if (from) q.set("from", from);
      if (to) q.set("to", to);
      const qs = q.toString();
      return mapProfitReport(await http.get(`/reports/profit${qs ? `?${qs}` : ""}`));
    },

    async saveCar(car) {
      // Server faqat model, year, plate, price qabul qiladi (ortiqcha maydon → 400).
      const body: Record<string, unknown> = { model: car.model.trim() };
      // Raqamsiz: yangi mashinaga noyob qiymat; tahrirda raqamsizligicha qolsa — raqam yuborilmaydi (serverdagisi qoladi).
      const plate = carPlatePayload(car.plate, !car.id);
      if (plate !== null) body.plate = plate;
      if (car.year) body.year = car.year;
      if (car.price > 0) body.price = car.price;
      const sellerName = (car.sellerName ?? "").trim();
      const sellerPhone = toApiPhone(car.sellerPhone ?? "");
      if (API_V2) {
        body.seller_name = sellerName;
        body.seller_phone = sellerPhone;
        // Pasport ixtiyoriy: berilmagan bo'lsa (undefined) serverdagisi o'zgarmaydi.
        if (car.sellerPassport !== undefined) body.seller_passport = car.sellerPassport.trim();
        if (car.sellerPinfl !== undefined) body.seller_pinfl = car.sellerPinfl.trim();
      }
      // Rang/probeg: faqat forma bergan bo'lsa (undefined — yuborilmaydi, eski server 400 bermasin).
      if (car.color !== undefined) body.color = car.color.trim();
      if (car.mileage !== undefined) body.mileage = car.mileage;
      const data = car.id
        ? await http.put(`/cars/${enc(car.id)}`, body)
        : await http.post("/cars", body);
      const saved = mapCar(mapOf(data));
      if (!API_V2 && saved.id)
        saveSellerLocal(saved.id, sellerName, sellerPhone);
      return saved;
    },

    async updateCarSeller(carId, name, phone) {
      await http.put(`/cars/${enc(carId)}`, {
        seller_name: name.trim(),
        seller_phone: toApiPhone(phone),
      });
    },

    async updateCarSellerPassport(carId, number, pinfl) {
      await http.put(`/cars/${enc(carId)}`, {
        seller_passport: number.trim(),
        seller_pinfl: pinfl.trim(),
      });
    },

    async uploadCarPassportPhoto(carId, side, file) {
      const form = new FormData();
      form.append("photo", file);
      const path =
        side === "back"
          ? `/cars/${enc(carId)}/passport-photo-back`
          : `/cars/${enc(carId)}/passport-photo`;
      await http.post(path, form);
    },

    async deleteCar(carId) {
      await http.del(`/cars/${enc(carId)}`);
    },

    async getExpenses(carId) {
      return listOf(await http.get(`/cars/${enc(carId)}/expenses`)).map((e) =>
        mapExpense(e, carId),
      );
    },

    async getExpensesForCars(carIds) {
      const q = carIds.map(enc).join(",");
      return groupExpensesByCar(carIds, listOf(await http.get(`/expenses?car_ids=${q}`)));
    },

    async addExpense(carId, e) {
      await http.post(`/cars/${enc(carId)}/expenses`, {
        date: e.date,
        title: e.title.trim(),
        amount: e.amount,
      });
    },

    async getCarPhotos(carId) {
      return listOf(await http.get(`/cars/${enc(carId)}/photos`)).map(mapCarPhoto);
    },

    async addCarPhoto(carId, file) {
      const form = new FormData();
      form.append("photo", file);
      return mapCarPhoto(mapOf(await http.post(`/cars/${enc(carId)}/photos`, form)));
    },

    async deleteCarPhoto(carId, photoId) {
      await http.del(`/cars/${enc(carId)}/photos/${enc(photoId)}`);
    },

    async deleteExpense(expenseId) {
      await http.del(`/expenses/${enc(expenseId)}`);
    },

    async getOverheads() {
      return listOf(await http.get("/overheads")).map(mapOverhead);
    },

    async addOverhead(o) {
      const data = await http.post("/overheads", {
        date: o.date,
        category: o.category.trim(),
        note: o.note.trim(),
        amount: o.amount,
      });
      return mapOverhead(mapOf(data));
    },

    async deleteOverhead(overheadId) {
      await http.del(`/overheads/${enc(overheadId)}`);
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
      const schedule =
        d.type === "plan" && d.customSchedule?.length ? d.customSchedule : null;
      // V2 gacha: avvalgi shartnoma belgisi va qo'lda kiritilgan reja izohda saqlanadi.
      const passportNumber = (d.passportNumber ?? "").trim();
      const passportPinfl = (d.passportPinfl ?? "").trim();
      let note = API_V2
        ? d.note.trim()
        : encodeSaleNote(d.note, !!d.legacy, schedule);
      // Pasport: backend v1.4 da alohida maydon, undan oldin — izohdagi belgi.
      if (API_PASSPORT) {
        if (passportNumber) body.passport_number = passportNumber;
        if (passportPinfl) body.passport_pinfl = passportPinfl;
      } else {
        note = encodePassportNote(note, passportNumber, passportPinfl);
      }
      if (note) body.note = note;
      if (API_V2 && d.legacy) body.is_legacy = true;
      if (API_V2 && schedule)
        body.schedule = schedule.map((r) => ({
          due_date: r.dueDate,
          amount: r.amount,
        }));
      if (d.type === "plan") {
        body.down_payment = d.downPayment;
        body.actual_down_payment = d.downPayment;
        body.months = d.months;
        body.first_due_date = d.firstDueDate;
      }
      const data = mapOf(await http.post("/sales", body));
      const sale = mapOf(data.sale ?? data);
      const saleId = String(sale.id ?? "");
      if (saleId) {
        if (d.passportPhotoFile) {
          try {
            const form = new FormData();
            form.append("photo", d.passportPhotoFile);
            await http.post(`/sales/${enc(saleId)}/passport-photo`, form);
          } catch {
            /* sotuv yaratildi, rasm yuklanmasa ham sotuv saqlanadi */
          }
        }

        if (d.passportPhotoBackFile) {
          try {
            const form = new FormData();
            form.append("photo", d.passportPhotoBackFile);
            await http.post(`/sales/${enc(saleId)}/passport-photo-back`, form);
          } catch {
            /* */
          }
        }
      }

      return saleId;
    },

    async createLegacySale(d) {
      // Bitta tranzaksiya: mashina (SOLD) + sotuv (is_legacy) + jadval + to'langan oylar.
      const isPlan = d.schedule.length > 0;
      const car: Record<string, unknown> = {
        model: d.model.trim(),
        year: d.year,
        plate: carPlatePayload(d.plate, true),
        price: d.price,
      };
      const sellerName = (d.sellerName ?? "").trim();
      const sellerPhone = toApiPhone(d.sellerPhone ?? "");
      if (sellerName) car.seller_name = sellerName;
      if (sellerPhone) car.seller_phone = sellerPhone;
      if (d.color?.trim()) car.color = d.color.trim();
      if (d.mileage != null) car.mileage = d.mileage;
      const sale: Record<string, unknown> = {
        buyer_name: d.buyerName.trim(),
        sale_date: d.saleDate,
        price: d.price,
        down_payment: isPlan ? d.downPayment : d.price,
      };
      const phone = toApiPhone(d.buyerPhone);
      if (phone) sale.buyer_phone = phone;
      if (d.note?.trim()) sale.note = d.note.trim();
      if (isPlan) {
        sale.months = d.months;
        if (d.firstDueDate) sale.first_due_date = d.firstDueDate;
      }
      const body: Record<string, unknown> = { car, sale };
      if (isPlan)
        body.schedule = d.schedule.map((r) => ({
          due_date: r.dueDate,
          amount: r.amount,
          paid: r.paid,
        }));
      const data = mapOf(await http.post("/sales/legacy", body));
      const created = mapOf(data.sale ?? data);
      return String(created.id ?? "");
    },

    async cancelSale(saleId, reason, refundAmount) {
      await http.post(`/sales/${enc(saleId)}/cancel`, {
        reason,
        ...(refundAmount !== undefined ? { refund_amount: Math.round(refundAmount) } : {}),
      });
    },

    async updateSale(saleId, patch) {
      return mapSale(mapOf(await http.patch(`/sales/${enc(saleId)}`, patch)));
    },

    async updatePassport(saleId, number, pinfl) {
      const data = await http.put(`/sales/${enc(saleId)}/passport`, {
        passport_number: number.trim(),
        passport_pinfl: pinfl.trim(),
      });

      return mapSale(mapOf(data));
    },

    async uploadPassportPhoto(saleId, side, file) {
      const form = new FormData();
      form.append("photo", file);
      const path =
        side === "back"
          ? `/sales/${enc(saleId)}/passport-photo-back`
          : `/sales/${enc(saleId)}/passport-photo`;
      await http.post(path, form);
    },

    async addPayment(p) {
      const body: Record<string, unknown> = {
        amount: p.amount,
        date: p.date,
        method: p.method,
      };
      if (p.note.trim()) body.note = p.note.trim();
      const data = mapOf(
        await http.post(
          `/sales/${enc(p.saleId)}/payments`,
          body,
          p.idempotencyKey ? { "Idempotency-Key": p.idempotencyKey } : undefined,
        ),
      );
      const payment = mapOf(data.payment ?? data);
      return { receiptNumber: String(payment.receipt_number ?? "") };
    },

    async voidPayment(paymentId, reason) {
      await http.post(`/payments/${enc(paymentId)}/void`, { reason });
    },

    async getReportText(saleId) {
      try {
        const data = await http.get(`/sales/${enc(saleId)}/report-text`);
        if (typeof data === "string") return data;
        const m = mapOf(data);
        return (m.text ?? m.report_text ?? null) as string | null;
      } catch {
        return null;
      }
    },

    async getSettings() {
      return mapSettings(mapOf(await http.get("/settings")));
    },

    async saveSettings(patch: Partial<Settings>) {
      const body: Record<string, unknown> = {};
      if (patch.dealershipName !== undefined)
        body.dealership_name = patch.dealershipName.trim();
      if (patch.accountantPhone !== undefined) {
        const p = toApiPhone(patch.accountantPhone);
        if (p) body.accountant_phone = p;
      }
      if (patch.reminderEnabled !== undefined)
        body.reminder_enabled = patch.reminderEnabled;
      if (patch.reminderTime !== undefined)
        body.reminder_time = patch.reminderTime;
      return mapSettings(mapOf(await http.put("/settings", body)));
    },

    async getStaff() {
      return listOf(await http.get("/staff")).map(mapStaff);
    },

    async createStaff(d) {
      const body: Record<string, unknown> = {
        name: d.name.trim(),
        phone: toApiPhone(d.phone),
        pin: d.pin,
      };
      if (d.position.trim()) body.position = d.position.trim();
      return mapStaff(mapOf(await http.post("/staff", body)));
    },

    async updateStaff(staffId, patch) {
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name.trim();
      if (patch.position !== undefined) body.position = patch.position.trim();
      if (patch.isActive !== undefined) body.is_active = patch.isActive;
      return mapStaff(mapOf(await http.patch(`/staff/${enc(staffId)}`, body)));
    },

    async resetStaffPin(staffId, pin) {
      await http.post(`/staff/${enc(staffId)}/reset-pin`, { pin });
    },

    async deleteStaff(staffId) {
      await http.del(`/staff/${enc(staffId)}`);
    },

    async createPublicLink(saleId) {
      const link = mapPublicLink(await http.post(`/sales/${enc(saleId)}/public-link`));
      if (!link) throw new AppError("Server havola qaytarmadi");
      return link;
    },

    async deletePublicLink(saleId) {
      await http.del(`/sales/${enc(saleId)}/public-link`);
    },

    async getNotifications() {
      const data = await http.get("/notifications?page=1&limit=50");
      return {
        items: listOf(data).map(mapNotification),
        unreadCount: unreadCountOf(data),
      };
    },

    async markNotificationRead(nid) {
      await http.post(`/notifications/${enc(nid)}/read`);
    },

    async markAllNotificationsRead() {
      await http.post("/notifications/read-all");
    },
  };
}

# AvtoDiler — veb-ilova (React + TypeScript)

Avtosalon uchun: mashina ombori, naqd va nasiya sotuv, qarzdorlar, kassa, foyda, bildirishnomalar.
Mobil ilova (Flutter) bilan **bir xil backendga** ulangan — telefonda nima kiritilsa, saytda ham ko'rinadi.

- Backend: `http://45.151.122.12:4000/api/v1` (Swagger: http://45.151.122.12:4000/api/docs)
- Kirish: telefon raqami (+998…) va 4 xonali PIN — mobil ilovadagi bilan bir xil.

---

## Tez yo'l: tayyor `dist/` papkani serverga qo'yish (nginx)

`dist/` — allaqachon yig'ilgan sayt. Node.js o'rnatish shart emas.

```bash
# 1. Fayllarni serverga ko'chirish
sudo mkdir -p /var/www/avtodiler
sudo cp -r dist/* /var/www/avtodiler/

# 2. nginx sozlamasi
sudo cp deploy/nginx.conf /etc/nginx/sites-available/avtodiler
sudo nano /etc/nginx/sites-available/avtodiler      # server_name ga domenni yozing
sudo ln -s /etc/nginx/sites-available/avtodiler /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 3. HTTPS (tavsiya)
sudo certbot --nginx -d avtodiler.uz -d www.avtodiler.uz
```

Muhim: `deploy/nginx.conf` dagi `location /api/` bloki `/api/...` so'rovlarini backendga uzatadi.
Usiz sayt ochiladi, lekin login ishlamaydi.

## Docker bilan

```bash
docker compose up -d --build      # http://SERVER_IP da ochiladi
```

Backend manzilini o'zgartirish: `docker-compose.yml` dagi `BACKEND_URL`.

## Vercel bilan

Repozitoriyni Vercel'ga ulang — `vercel.json` tayyor (build: `npm run build`, output: `dist`).
`/api` so'rovlari backendga uzatiladi.

## Kodni o'zgartirib qayta yig'ish

Node.js 20+ kerak.

```bash
npm install
npm run dev        # http://localhost:5190 — jonli backend bilan
npm run dev:mock   # http://localhost:5191 — serversiz sinov rejimi (namunaviy ma'lumotlar)
npm run build      # TypeScript tekshiruvi + dist/ papkaga yig'ish
npm run preview    # yig'ilgan dist/ ni tekshirish (http://localhost:4190)
```

Sozlamalar — `.env.example` ga qarang. Standart holatda brauzer `/api/v1` ga murojaat qiladi
(sayt bilan bir domen) va nginx/Vercel/Vite uni backendga uzatadi. Shu sababli sayt HTTPS bo'lsa ham
HTTP backend bilan "mixed content" xatosi bo'lmaydi.

Proxy'siz to'g'ridan-to'g'ri ulash kerak bo'lsa (masalan, oddiy statik hosting, sayt HTTP'da):
`VITE_API_URL=http://45.151.122.12:4000/api/v1 npm run build` — backend CORS'ga ruxsat bergan.

---

## Tuzilma

```
src/
  api/          backend bilan ishlash (http.ts — token, refresh, xatolar; remote.ts — endpointlar;
                mappers.ts — JSON → ilova turlari; mock.ts — sinov rejimi)
  lib/          hisob-kitob: installment.ts (nasiya jadvali, qarz, kechikish — mobil ilova bilan bir xil),
                kassa.ts, profit.ts, plate.ts (davlat raqami), texts.ts (SMS/shartnoma matnlari), notify.ts
  store/        app.tsx (foydalanuvchi va ma'lumotlar), notifications.tsx (har daqiqada tekshirish, ovoz), ui.tsx
  components/   umumiy UI (Layout, tugmalar, maydonlar, modal, shartnoma hujjati, to'lov qabul qilish)
  pages/        sahifalar
deploy/         nginx konfiguratsiyalari
```

## Sahifalar

| Yo'l | Sahifa |
|---|---|
| `/cars` | Mashinalar (omborda / sotilgan), qidiruv |
| `/cars/new`, `/cars/:id/edit` | Mashina olish / tahrirlash (davlat raqami, olingan narxi) |
| `/cars/:id` | Mashina: xarajatlar, foyda, kimga sotilgan |
| `/sell` | Sotish: naqd / nasiya, jadval, "Sotuv shartnomasi" hujjati |
| `/clients` | Sotilgan mashinalar: **Nasiya / Naqd / Qarzdorlar** |
| `/clients/:id` | Mijoz: oyma-oy jadval, to'lov qabul qilish, bekor qilish, va'da, SMS, chop etish |
| `/report` | Hisobot (kassa), oylar, `/report/profit` — foyda |
| `/notifications` | Bildirishnomalar va ularni yoqish (ovoz, kompyuter xabari, kunlik eslatma) |
| `/settings` | Profil: diler ma'lumotlari, yangi parol, chiqish |

Rollar: **menejer** sotuvni/to'lovni bekor qila olmaydi, mashina o'chira olmaydi, diler ma'lumotlarini o'zgartira olmaydi.

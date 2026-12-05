# AvtoHisob — veb-ilova (React + TypeScript)

Avtosalon uchun: mashina ombori, tannarx va xarajatlar, foyda, naqd va nasiya sotuv, qarzdorlar, kassa, hisobotlar, bildirishnomalar.
Mobil ilova (`../`, Flutter) bilan bir xil backendga ulanadi.

## Ishga tushirish (Node.js 20+)

```bash
npm install
npm run dev:mock   # serversiz sinov rejimi (namunaviy ma'lumotlar), kirish: istalgan raqam + 4 xonali PIN
npm run dev        # jonli backend bilan (.env dagi BACKEND_URL)
npm run build      # TypeScript tekshiruvi + dist/
```

## Asosiy qoidalar

- Summalar dollarda (`$`).
- Foyda = sotilgan narx − olingan narx − mashina xarajatlari. Mashina xarajati sotilgandan keyin hisobga kiradi.
- Reja muddati 1 oy va undan ko'p bo'lsa — nasiya, to'liq to'lov — naqd.
- Umumiy xarajatlar (ijara, oylik...) serverda saqlanadi (`/overheads`) — sayt va mobil ilovada bir xil.

## Tuzilma

`src/api` (backend, mock) · `src/lib` (hisob-kitob: costs, installment, kassa, legacy) · `src/store` (holat) · `src/components` · `src/pages`.

## Serverga chiqarish

`production` branch'ga push → GitHub Actions tekshiradi, build qiladi va serverga yuboradi (`.github/workflows/deploy.yml`).
Server sozlash, nginx va to'liq qo'llanma — backend reposidagi `DEPLOY.md`.

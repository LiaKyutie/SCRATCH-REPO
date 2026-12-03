# AgriTracePay (Phase 3-5 core)

Requires **Node.js 22.13 or newer** (built-in `node:sqlite`, no compiler needed).

1. `npm install`
2. `npm start` → open http://localhost:3000 (the database and sample data are created automatically on first run)

Folder layout: `server.js`, `package.json` in the root; `index.html`, `style.css`, `app.js` inside **`public/`**.
Delete `agritracepay.db` to reset all data. Existing databases are upgraded automatically on start (new demo accounts are added, nothing is erased).
Camera scanning needs `localhost` or HTTPS and internet access (the scanner library loads on demand); typing the batch code always works.
Before any real deployment, set a secret: `JWT_SECRET=some-long-random-text npm start`.

## Demo accounts (test network, mock mPHP token)

| Role | Sign in with | Password / PIN |
|---|---|---|
| Cooperative officer | officer@demo.agritracepay.test | officer123 |
| Logistics handler | HANDLER-DEMO-001 | handler123 |

**Buyers** (password `buyer123`): buyer@ (Laguna Public Market) · kainato@ (Ka Inato Restaurant) · luz@ (Luzviminda Snack Store) · stall14@ (Market Stall #14) · rosa@ (Cabuyao Fresh Mart) · dado@ (Dado's Carinderia) · tonyo@ (Tonyo's Fish Stand) · nena@ (Sala Grocery) — all `@demo.agritracepay.test`.

**Farmers / Fisherfolk** (PIN `123456`; mobile can be typed as `0917…` or `+63917…`):

| Name | Type | Barangay | Mobile |
|---|---|---|---|
| Juan de la Cruz | Fisherfolk | Banay-banay | 0912 345 6781 |
| Elena Bautista | Farmer | San Isidro | 0912 345 6789 |
| Pedro Mercado | Fisherfolk | Niugan | 0912 345 6783 |
| Ricardo Sarmiento | Farmer | Gulod | 0912 345 6784 |
| Maria Santos | Farmer | Marinig | 0917 123 4501 |
| Roberto Dela Peña | Fisherfolk | Bigaa | 0917 123 4502 |
| Lorna Aquino | Farmer | Casile | 0917 123 4503 |
| Danilo Villanueva | Fisherfolk | Banlic | 0917 123 4504 |
| Teresita Manalo | Farmer | Pulo | 0917 123 4505 |
| Alfredo Navarro | Fisherfolk | Baclaran | 0917 123 4506 |
| Corazon Pascual | Farmer | Sala | 0917 123 4507 |
| Eduardo Macaraeg | Fisherfolk | Butong | 0917 123 4508 |

New members registered by an officer get their own account when the officer enters a mobile number **and** a 6-digit PIN.

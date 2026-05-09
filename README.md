# Local Shop Backend (Phase 1)

Express + MongoDB + JWT backend that replaces direct Firestore calls from your frontend.

## What this Phase 1 backend gives you

✅ **Security:** API secrets stay on the server. Frontend can no longer be inspected to steal Cloudinary or DB credentials.
✅ **Bulk product upload:** CSV or XLSX, up to 5 MB, with row-by-row validation.
✅ **Auth with JWT:** 4 roles (customer / shop_owner / delivery / admin) with role-based route protection.
✅ **Cloudinary signed uploads:** Frontend uploads images directly to Cloudinary, but only after getting a signed token from your server.
✅ **Rate limiting:** Auth endpoints capped at 20 req / 15 min per IP. Other endpoints at 200.
✅ **Pagination:** `/api/products` returns paginated results so loading thousands of products is fast.

## What's NOT in Phase 1 (coming in Phase 2/3)

- Order endpoints (`orders`, `transport-orders`)
- Delivery agent endpoints
- Voice AI proxy (Sarvam)
- Next.js frontend rewrite
- Admin pricing config endpoints

These are intentionally deferred — Phase 1 already solves your stated problems (security + bulk upload).

---

## Setup (local)

```bash
cd backend
npm install
cp .env.example .env
# Edit .env — fill in MONGODB_URI, JWT_SECRET, CLOUDINARY_*
npm run dev
```

Server runs at `http://localhost:5000`. Test: `curl http://localhost:5000/health`

### Get the values for `.env`

| Variable | Where to get it |
|---|---|
| `MONGODB_URI` | Sign up at https://cloud.mongodb.com → free M0 cluster → Connect → Drivers → Node.js |
| `JWT_SECRET` | Run: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `CLOUDINARY_*` | https://console.cloudinary.com → Dashboard (you already have these) |

---

## Deploy to Render

1. Push the `backend/` folder to a GitHub repo (or its own subfolder of your existing repo)
2. Go to https://render.com → New → Web Service → connect repo
3. Settings:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Root Directory:** `backend` (if it's a subfolder of your main repo)
4. Add all `.env` variables in Render's Environment tab
5. Set `CORS_ORIGINS` to your Vercel URL (e.g. `https://local-shop-seven.vercel.app`)
6. Deploy. Render gives you a URL like `https://local-shop-api.onrender.com`

> **Note on Render free tier:** Service sleeps after 15 min of inactivity → first request after sleep takes ~30 sec to wake. For production, upgrade to the $7/mo Starter plan or use Railway / Fly.io.

---

## How to point your existing frontend at this API

In each HTML page that currently calls Firestore directly, replace the Firebase import with `fetch` calls to your API.

**Before** (in `js/app.js`):
```js
import { db } from "./firebase.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const prodSnap = await getDocs(collection(db,"products"));
const allProducts = prodSnap.docs.map(d=>d.data());
```

**After**:
```js
const API = "https://your-api.onrender.com/api";

const res = await fetch(`${API}/products?limit=50`);
const { products } = await res.json();
```

For authenticated endpoints (add product, etc.) include the JWT:
```js
const token = localStorage.getItem("token");
const res = await fetch(`${API}/products`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${token}`
  },
  body: JSON.stringify({ name, price, shopName, ... })
});
```

---

## API reference

### Auth
| Method | Endpoint | Auth | Body |
|---|---|---|---|
| POST | `/api/auth/register` | — | `{ name, email, password, phone?, role? }` |
| POST | `/api/auth/login` | — | `{ email, password }` |
| GET | `/api/auth/me` | Bearer | — |

### Shops
| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| GET | `/api/shops` | — | Query: `category`, `verified`, `near=lng,lat,radiusKm` |
| GET | `/api/shops/:id` | — | |
| POST | `/api/shops` | Bearer (shop_owner) | Creates shop, links to owner |
| PATCH | `/api/shops/:id` | Bearer (owner/admin) | |
| PATCH | `/api/shops/:id/toggle-open` | Bearer (owner/admin) | |

### Products
| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| GET | `/api/products` | — | Query: `shopName`, `category`, `search`, `page`, `limit` |
| GET | `/api/products/:id` | — | |
| POST | `/api/products` | Bearer (shop_owner/admin) | Single product |
| PATCH | `/api/products/:id` | Bearer (owner/admin) | |
| DELETE | `/api/products/:id` | Bearer (owner/admin) | Also deletes Cloudinary images |
| GET | `/api/products/bulk/template` | Bearer (shop_owner/admin) | Download XLSX template |
| POST | `/api/products/bulk` | Bearer (shop_owner/admin) | multipart `file=<csv\|xlsx>` |
| GET | `/api/products/upload/signature` | Bearer (shop_owner/admin) | Cloudinary signed-upload params |

---

## Migrating data from Firestore to MongoDB

You don't need to write code from scratch. Here's the simplest path:

1. **Export Firestore** → Firebase Console → Cloud Firestore → ⋮ menu → Export → choose Cloud Storage bucket → Export collections: `products`, `localshop-details`, `shops`
2. **Convert JSON** → use [firebase-export-to-json](https://www.npmjs.com/package/firebase-export-to-json) or write a 20-line Node script
3. **Import to MongoDB** → use `mongoimport` CLI or write a Node script that reads JSON and calls `Product.insertMany(...)` etc.

For users: existing Firebase Auth users will need to re-register (Firebase password hashes can't be migrated). On first login attempt, prompt them to "create a new password" via your existing email.

A migration script template will be in Phase 2.

---

## Bulk upload — how to use it

1. Login as shop_owner or admin → get JWT
2. Download template:
   ```
   GET /api/products/bulk/template
   Authorization: Bearer <token>
   ```
3. Fill in your products in the spreadsheet (one per row)
4. Upload:
   ```
   POST /api/products/bulk
   Authorization: Bearer <token>
   Content-Type: multipart/form-data
   file=<your-file.xlsx>
   ```
5. Response tells you how many inserted and which rows failed:
   ```json
   { "inserted": 47, "failed": 3, "errors": [{"row": 12, "error": "Missing price"}] }
   ```

---

## Project structure

```
backend/
├── server.js              # Entry point
├── db.js                  # MongoDB connection
├── package.json
├── .env.example
├── models/
│   ├── User.js            # Replaces Firebase Auth
│   ├── Shop.js            # Replaces localshop-details
│   ├── Product.js         # Replaces products collection
│   ├── Order.js           # For orders + transport-orders (Phase 2)
│   ├── DeliveryAgent.js   # Replaces delivery collection (Phase 2)
│   └── Category.js        # Replaces shops collection (categories)
├── routes/
│   ├── auth.js            # register, login, me
│   ├── shops.js           # shop CRUD
│   └── products.js        # product CRUD + bulk upload + signed uploads
├── middleware/
│   └── auth.js            # requireAuth, requireRole, requireShopOwnership
└── utils/
    ├── cloudinary.js      # Signed uploads, URL upload, delete
    └── parseSheet.js      # CSV/XLSX → product array
```

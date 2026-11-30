# ApnaBazaar

ApnaBazaar is a multi-vendor marketplace project. The public storefront is at `/`, the marketplace administrator portal is at `/admin`, and the seller portal is at `/vendor`.

## Local setup

1. Install Node.js 22 or newer.
2. Configure `Server/.env` for `MONGODB_URI`, `JWT_SECRET`, `PORT=4000`, and `CLIENT_ORIGIN=http://localhost:5174`. Configure `Client/.env` for `VITE_API_BASE_URL=/api/v1` and the local proxy target. Both `.env` files are excluded from Git; use each folder's `.env.example` as a template.
3. Install dependencies with `npm install`.
4. Create the first super administrator with `npm run setup:admin` from an interactive terminal. The command asks for the account name, email, and hidden password.
5. Add sample categories, products, vendors, customers, orders, and a return request with `npm run seed:demo`.
6. Start the API with `npm run dev:api`.
7. In a second terminal, start the web app with `npm run dev`.

Open `http://localhost:5174` for shopping, `http://localhost:5174/admin` for marketplace administration, or `http://localhost:5174/vendor` for sellers. Frontend code and its environment are in `Client/`; backend code and its private environment are in `Server/`.

## Current workflows

- Customer account registration and sign in.
- Public product and category browsing.
- Customer carts persisted in MongoDB.
- COD checkout with server-side pricing and conditional atomic stock decrements inside a MongoDB transaction.
- Idempotent checkout requests, customer order history, and cancellation of newly confirmed orders with stock release.
- Vendor applications, super-admin approval, vendor-owned product listings, and vendor order fulfillment updates.
- Admin authentication, category and product CRUD, vendor application review, order status updates, and database-backed dashboard metrics.
- Role checks, admin permissions, password hashing, JWT sessions, rate limiting, and Helmet security headers.

## Routes

- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `POST /api/v1/auth/vendor-application`
- `GET /api/v1/categories`, `GET /api/v1/products`
- `GET /api/v1/shopping/cart`, `PUT /api/v1/shopping/cart/items`, `POST /api/v1/shopping/orders/checkout`, `GET /api/v1/shopping/orders`, `POST /api/v1/shopping/returns`
- `/api/v1/admin/*` for authorized admin catalog, vendor, order, and dashboard actions
- `/api/v1/vendor/*` for authenticated vendor dashboard, products, and assigned orders

## Production notes

The development build is not yet a complete production marketplace. External payment providers, commissions and payouts, delivery-agent assignment/OTP, customer support, reporting exports, notifications, and staff administration need implementation and production credentials. COD is the only checkout method currently available. Configure production secrets, TLS, logging, and monitoring before deployment.

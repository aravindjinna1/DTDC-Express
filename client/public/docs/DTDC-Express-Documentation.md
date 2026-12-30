# DTDC Express

**Courier Booking and Tracking Application (MERN Stack)**

## Project Description

DTDC Express is a MERN Stack web application for domestic and international parcel booking, shipping charge estimation, live shipment tracking, and delivery management. It brings together customer booking forms, saved address books, GST tariff calculation, route maps, QR delivery passes, handover OTP checks, wallet payments, claims, recurring pickups, and role-based operations dashboards inside one web application.

The goal is to keep bookings, pricing breakdowns, scan history, invoices, and delivery exceptions in one place so customers, dispatch staff, and administrators can work from the same records instead of relying on separate spreadsheets or phone updates.

## Scenario / Problem Statement

A small business or studio regularly sends parcels within a city, across states, and occasionally overseas. When bookings are collected over messages, charges are estimated manually, and tracking status sits in separate tools, senders cannot quickly tell how box dimensions affect price, recipients have to call for updates, and staff lose track of which parcel is awaiting pickup, in transit, or delayed.

DTDC Express solves this by giving each role one workspace. Customers book parcels, see the exact weight and GST calculation before confirming, and get a tracking ID with a QR pass. Staff scan waybills and update transit milestones. Administrators review delays, resolve claims, adjust rate rules, and check audit logs.

## Real-Time Solution

DTDC Express uses Server-Sent Events (SSE) over `/api/realtime/stream` alongside REST APIs to keep open pages updated when shipment records or claims change:

- A customer confirms a single, bulk CSV, or recurring parcel booking. **System response:** `shipment_updated` notifies open dashboards, staff queues, and admin tables to refresh.
- Operations staff scans a waybill QR code or logs a pickup, hub transit, or delivery scan. **System response:** A timestamped tracking event is appended, an in-app notification is stored, and `shipment_updated` refreshes live tracking views.
- A recipient shares a 4-digit handover OTP during doorstep delivery. **System response:** The server verifies the code before marking the status as Delivered and saving proof of delivery.
- A customer opens a damage or delay claim, or an administrator resolves one. **System response:** `claim_updated` broadcasts the status change to the customer hub and admin claims queue.
- A business partner registers an HTTPS webhook URL. **System response:** Matching booking and tracking events send a JSON payload signed with `HMAC-SHA256`.

## System Requirements

### 1. Software Requirements
- Operating system: Windows 10/11, macOS or Linux
- Node.js 18 or newer (22 recommended) and npm
- MongoDB 6 or newer (local, MongoDB Atlas, or automatic in-memory fallback via `mongodb-memory-server` in development)
- Frontend: React 19, Vite 8, React Router 7, Axios, Tailwind CSS v4, Motion, Three.js, Recharts, Lucide React
- Backend: Express 4, Mongoose 9, `jsonwebtoken`, `bcryptjs`, CORS, `dotenv`, `express-rate-limit`, `qrcode`
- Optional external services: MongoDB Atlas, partner webhook endpoints, MCP-compatible client calling `/api/mcp`
- Tools: Visual Studio Code, Git, a modern browser (Chrome, Edge or Firefox with WebGL enabled; camera optional for QR scanning)

### 2. Hardware Requirements
- Processor: Intel Core i5 / AMD Ryzen 5 or above
- RAM: minimum 8 GB (16 GB recommended)
- Storage: 2 GB or more free space
- Display: 1366 × 768 or higher; layouts also adapt to mobile screens
- Camera (optional): webcam or phone camera for live QR barcode scanning (manual ID entry always works)
- Internet connection (HTTPS is required for browser camera access outside `localhost`)

## Epic 1 – Full-Stack Project Architecture

The browser talks to the Node.js server in two ways: standard HTTP requests for authentication, bookings, tracking, wallet actions, and admin operations, and Server-Sent Events (`/api/realtime/stream`) for live refresh updates. Optional partner agents can call `/api/mcp`.

- **Frontend runs on:** `http://localhost:5173`
- **Backend runs on:** `http://localhost:3000`

### Flow

```text
Customer / Operations Staff / Administrator
↓
React + Vite Frontend (client/)
↓
Express REST API, SSE Stream and MCP Endpoint (server/)
↓
JWT Authentication, Role Checks and Input Validation
↓
Controllers and Shared Tariff / Routing Rules
↓
Services (notifications, SSE broadcast, webhooks, MCP)
↓
MongoDB (12 Mongoose Collections)
↓
Live status refresh back to connected clients
```

### Entities (12 Mongoose Collections)

- **User:** name, email (unique), phone, passwordHash, role (`customer` / `staff` / `admin`), walletBalance, isActive, createdAt
- **Address:** userId, label, contactName, phone, line1, line2, city, state, postalCode, country
- **Shipment:** trackingId (unique), customerId, pickup/delivery snapshots, parcelType, weightKg, dimensions, serviceType, zone, estimatedCharge, chargeBreakdown, paymentStatus, currentStatus, pickupSchedule, proofOfDelivery, handoverOtp, declaredValue, insurancePremium, carbonKg, boxPreset, customsData, inTransitPreference, slaDueAt
- **TrackingEvent:** shipmentId, status, location, hubCode, remarks, updatedBy, eventAt
- **RateRule:** zone, serviceType, baseCharge, perKgCharge, minCharge, effectiveFrom, isActive
- **ShipmentAssignment:** shipmentId, staffId, assignedAt, assignmentStatus
- **AdminAuditLog:** adminId, entityType, entityId, action, reason, createdAt
- **Notification:** userId, shipmentId, trackingId, title, message, eventStatus, isRead
- **WalletTransaction:** userId, type (`credit` / `debit` / `refund`), amount, balanceAfter, description, referenceId
- **Claim:** shipmentId, trackingId, userId, type, description, claimAmount, photoDataUrl, status, resolutionNote, resolvedBy
- **RecurringPickup:** userId, label, addresses, parcelType, serviceType, weightKg, dimensions, frequency, pickupSlot, nextRunDate, runCount, isActive
- **ApiKey & WebhookSubscription:** userId, keyPrefix, keyHash (SHA-256), scopes; webhook url, events, secret (HMAC-SHA256), lastTriggeredAt, lastStatusCode

### Roles and Responsibilities

| Role | Responsibilities |
| --- | --- |
| Public Visitor | Views services, checks postal serviceability, estimates quotes, and tracks parcels via tracking ID (masked). |
| Customer | Books single/bulk/recurring parcels, manages addresses and profile, pays via wallet, edits in-transit delivery instructions, files claims, and manages API keys / webhooks. |
| Operations Staff | Processes dispatch queue, scans waybills, logs hub milestones, verifies handover OTPs, and records delivery outcomes. |
| Administrator | Oversees shipments with audited overrides, monitors SLA alerts and bottlenecks, resolves claims, manages rate rules and user accounts, and reviews audit logs. |

### MVC Pattern

- **Model layer (`server/models/index.js`):** 12 Mongoose schemas handling structure, enums, and indexes.
- **Controller layer (`server/controllers/`):** 9 controllers handling business logic, sharing pure helpers (`server/shared/`) and services (`server/services/`).
- **View layer (`client/src/pages/` & `server/routes/`):** React renders the UI; Express route modules return JSON.

## Epic 2 – Project Setup and Configuration

All code lives inside two separate folders — `client/` and `server/` — each with its own `package.json`, `package-lock.json`, and `node_modules/`.

![VS Code Explorer showing client and server folders](./screenshots/vscode-folder-structure.png)

### Backend Setup
```bash
cd server
npm install
npm run dev
```
Runs on: `http://localhost:3000` (check `http://localhost:3000/api/health`)

### Frontend Setup
```bash
cd client
npm install
npm run dev
```
Runs on: `http://localhost:5173` (proxies `/api` and `/docs` to port `3000`)

### Environment Variables (`.env`)
```env
PORT=3000
NODE_ENV=development
APP_URL="MY_APP_URL"
MONGODB_URI=
JWT_SECRET=
VITE_API_BASE_URL=/api
VITE_API_PROXY_TARGET=http://localhost:3000
```

## Epic 3 – Full-Stack Development

### Major Pages

| Route | Page |
| --- | --- |
| `/` | Landing page with quick tracking, 3D fleet corridor, services overview, and GST rate estimator |
| `/track`, `/track/:trackingId` | Privacy-masked public tracking, live route map, milestone timeline, and QR Delivery Pass |
| `/auth` | Sign-in, customer registration, and quick demo role access |
| `/book` | Single and bulk CSV parcel booking, Smart Box Optimizer, Carbon compare, Customs HS lookup |
| `/dashboard` | Customer KPIs, notifications, and shipment booking history |
| `/shipments/:id` | Shipment details, in-transit delivery controls, OTP display, printable GST & Commercial Invoice |
| `/addresses` | Saved pickup and delivery address book |
| `/hub` | Business Hub: prepaid wallet, spend charts, recurring pickups, claims, API keys, webhooks, MCP list |
| `/staff` | Operations dispatch queue, QR/barcode scanner modal, hub scan updates, OTP delivery verification |
| `/admin` | All shipments, SLA alerts, hub bottleneck chart, claims resolution, rate rules, users, audit log |
| `/profile` | Account details, contact info update, and password change |

### Security Features
- JWT verification (24h expiry) and server-side RBAC (`customer`, `staff`, `admin`)
- Password hashing with `bcryptjs`
- Public tracking masks street addresses and phone numbers
- Rate limiting: 40 auth requests/min; 100 tracking and MCP requests/min
- Strict allowed status transition matrix
- SHA-256 hashed API keys and `HMAC-SHA256` signed webhooks
- Audited admin overrides logged in `AdminAuditLog`

*The JWT token is stored in browser `localStorage` for demo convenience, and SMS/email gateways or real payment gateways are not wired in.*

## Epic 4 – Project Execution

1. Start backend: `cd server && npm install && npm run dev` (`http://localhost:3000`)
2. Start frontend: `cd client && npm install && npm run dev` (`http://localhost:5173`)
3. Open the app and sign in with a demo account:

| Role | Email | Password | Main Workspace |
| --- | --- | --- | --- |
| Customer | `aravind@customer.demo` | `Customer@123` | `/dashboard`, `/book`, `/hub` |
| Operations Staff | `priya.ops@dtdc.demo` | `Staff@123` | `/staff` |
| Administrator | `rajesh.admin@dtdc.demo` | `Admin@123` | `/admin` |

## Output Screenshots

1. Home Page (Light Theme) — ![Home Light](./screenshots/doc-home-light.png)
2. Home Page (Slate-Gray Dark Theme) — ![Home Dark](./screenshots/doc-home-dark.png)
3. Interactive 3D Fleet Corridor — ![3D Fleet](./screenshots/doc-fleet-3d.png)
4. Services Showcase — ![Services Showcase](./screenshots/doc-services-showcase.png)
5. Shipping Rate Estimator — ![Rate Estimator](./screenshots/doc-services-rates.png)
6. Domestic Shipment Tracking — ![Domestic Tracking](./screenshots/doc-tracking-domestic.png)
7. International Route Map — ![International Route Map](./screenshots/doc-tracking-map-intl.png)
8. Live Delivery Pass & QR Modal — ![Delivery Pass QR](./screenshots/doc-delivery-pass-qr.png)
9. Sign In & Registration — ![Auth Page](./screenshots/doc-auth-page.png)
10. Customer Dashboard — ![Customer Dashboard](./screenshots/doc-customer-dashboard.png)
11. Shipment Detail Page — ![Shipment Detail](./screenshots/doc-shipment-detail.png)
12. Printable Waybill & Invoices — ![Printable Waybill](./screenshots/doc-waybill-modal.png)
13. Book Parcel Page — ![Book Parcel](./screenshots/doc-book-parcel.png)
14. Box Optimizer, Carbon Compare & Customs Assistant — ![Box Optimizer](./screenshots/doc-book-optimizer-customs.png)
15. Saved Address Book — ![Saved Addresses](./screenshots/doc-addresses.png)
16. User Profile — ![Profile](./screenshots/doc-profile.png)
17. Business Hub Wallet (Light Theme) — ![Hub Wallet Light](./screenshots/doc-hub-wallet.png)
18. Business Hub Wallet (Slate-Gray Dark Theme) — ![Hub Wallet Dark](./screenshots/doc-hub-wallet-dark.png)
19. Recurring Business Pickups — ![Recurring Pickups](./screenshots/doc-hub-recurring.png)
20. Claims & Exception Center — ![Claims Center](./screenshots/doc-hub-claims.png)
21. Integrations (API Keys, Webhooks & MCP) — ![Integrations](./screenshots/doc-hub-integrations.png)
22. Operations Staff Queue — ![Staff Queue](./screenshots/doc-staff-queue.png)
23. Waybill QR / Barcode Scanner Modal — ![QR Scanner](./screenshots/doc-staff-qr-scanner.png)
24. Admin Console — Shipments & Overrides — ![Admin Shipments](./screenshots/doc-admin-shipments.png)
25. Admin Console — SLA Alerts & Claims — ![Admin SLA and Claims](./screenshots/doc-admin-sla-claims.png)
26. Admin Console — Shipping Rate Matrix — ![Admin Rate Rules](./screenshots/doc-admin-rates.png)
27. Browser DevTools — Network Tab — ![DevTools Network](./screenshots/devtools-network.png)

## Real-Time (SSE) Events & MCP Tools

| Channel | Client sends | Server sends / exposes |
| --- | --- | --- |
| SSE Stream (`GET /api/realtime/stream`) | Opens `EventSource` | `connected`, `shipment_updated`, `claim_updated` |
| MCP Endpoint (`GET / POST /api/mcp`) | `initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read` | Tools: `track_shipment`, `calculate_shipping_quote`, `check_serviceability`, `compare_carbon_footprint`, `recommend_optimal_box`; Resources: `dtdc://rates/active`, `dtdc://services/catalog` |

## Testing

### Checks Performed for this Document

| Check | Result |
| --- | --- |
| `server/shared/shippingRules.test.js` | Passed (8 / 8) |
| `server/shared/logisticsIntelligence.test.js` | Passed (5 / 5) |
| `client/src/components/fleet3d/fleetKinematics.test.js` | Passed (6 / 6) |
| `npm run build` | Passed |
| `npm run lint` | Passed (0 errors) |
| `GET /api/health`, `/api/tracking/DTDC90482174K`, `/api/mcp` | HTTP 200 with expected JSON payloads |
| Separate `client/` and `server/` package installation | Passed |

### Tests Still to be Run

| ID | Test case | Expected result |
| --- | --- | --- |
| T01 | Connect to a production MongoDB Atlas cluster | Data persists across server restarts |
| T02 | Scan a printed QR waybill on a physical phone camera over HTTPS | Scanner detects tracking ID and opens the shipment |
| T03 | Receive outbound webhook at a public HTTPS endpoint | `HMAC-SHA256` signature verifies cleanly |
| T04 | Call `/api/mcp` from an external MCP client | Tools list and quote/tracking calls return valid JSON-RPC results |
| T05 | Run concurrent bookings from multiple browser tabs | Unique tracking IDs generated with accurate wallet balances |
| T06 | Deploy separate frontend and backend hosts | CORS, SSE stream and API proxy routes behave reliably |

## Known Limitations
- The route map uses a built-in hub coordinate table and SVG projection rather than live GPS telemetry or Google Maps / Mapbox tiles.
- Prepaid wallet top-ups are simulated; no live payment gateway is connected.
- SMS and email notifications are not sent externally; alerts appear inside the web app and over SSE.
- When `MONGODB_URI` is not set in development, the fallback in-memory database resets on server restart.
- SSE client connections are kept in memory, so the backend runs as a single server instance.
- Auth tokens are stored in browser `localStorage` rather than `HttpOnly` cookies.
- The MCP endpoint is read-only and optional for normal app usage.

## Future Enhancements
- Live payment gateway integration for prepaid wallet top-ups and direct checkout
- Email and SMS notifications for bookings, out-for-delivery alerts, and OTPs
- Live map provider / courier GPS integration
- `HttpOnly` cookie sessions and refresh tokens
- Cloud object storage for claim evidence photos
- Redis pub/sub for scaling SSE broadcasts across multiple server instances
- Mobile app for pickup riders with offline barcode scanning

## Advantages of the System
- Keeps booking, pricing, live tracking, invoices, claims, and admin records in one web app
- Separate `client/` and `server/` folders with independent `package.json` files
- Shared calculation rules ensure quoted prices match server-saved charges
- Masks private recipient contact details on public tracking links
- Works on desktop and mobile screens with Light and Slate-Gray Dark themes
- Zero external API keys needed to run and test locally

## Conclusion

DTDC Express is a MERN Stack courier booking and tracking application covering customer bookings, upfront GST tariff calculation, route visualization, QR delivery passes, handover OTP checks, wallet analytics, claims, recurring pickups, staff dispatch operations, and administrator oversight. Server-Sent Events keep views updated without manual reloads, JWT and server-side role checks protect account data, and the clean two-folder setup allows the client and server to be run separately. The main next steps are connecting a hosted MongoDB Atlas database, adding real payment and notification gateways, and testing camera QR scanning on physical mobile devices.

**Demo Video Link:** https://drive.google.com/drive/folders/1c51h4BwS-dAYeelavpbOIbBqJvtTQ3S0?usp=sharing

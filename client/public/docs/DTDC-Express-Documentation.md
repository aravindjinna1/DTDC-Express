# DTDC Express — Courier Booking & Tracking

> **Full-Stack Project Documentation (v2.0)**
> **Architecture:** MERN Stack (`MongoDB`, `Express.js`, `React 19`, `Node.js`) · Clean Two-Folder MVC · Model Context Protocol (`2024-11-05`)
> **Date:** December 21, 2026 | **Author / Team:** Aravind Jinna & Team

**DTDC Express — Courier Booking and Tracking** is a full-stack web application built with the **MERN stack** following a clean two-folder **MVC + MCP** architecture (`client/` and `server/`). It enables customers to calculate upfront GST-inclusive shipping quotes, book single or bulk CSV parcels, optimize box dimensions, compare CO₂ emissions, prepare customs commercial invoices, pay via a prepaid shipping wallet, and track domestic and international shipments in real time via interactive route maps, SSE live updates, and QR delivery passes. Operations staff manage dispatch queues with camera/manual QR barcode scanning and handover OTP verification, while administrators oversee SLA delay alerts, hub bottlenecks, claims resolution, rate rules, staff accounts, and immutable audit logs.

---

## Project Description

The Courier Booking and Tracking Application is a centralized digital platform modeled on modern courier operations. Customers register securely, book domestic and international parcels, capture weight and box dimensions, preview zone-based GST charges, and receive a unique collision-resistant tracking ID (e.g., `DTDC90482174K`). Public visitors and authenticated customers track shipment milestones without exposing private recipient street lines or phone numbers.

The platform also includes 13 advanced logistics features: Three.js 3D Fleet Corridor, Live Domestic & Global Route Map, Smart Box Optimizer, Carbon Footprint Comparison, Customs & Commercial Invoice Assistant, Shareable Delivery Pass QR & Handover OTP, Camera Barcode Scanner, Recurring Business Pickups, Prepaid Wallet & Recharts Spend Analytics, Claims & Exception Center, In-Transit Delivery Controls, Real-Time Server-Sent Events (SSE), and a JSON-RPC 2.0 MCP Server with partner API keys and HMAC-SHA256 webhooks.

### Problem Statement

Courier customers often lack a single transparent system to book parcels, understand volumetric vs. actual weight charges, obtain a verifiable tracking reference, and track milestones across road, air, and ocean corridors. Manual booking logs and inconsistent status communication create uncertainty for customers and poor operational visibility for staff and administrators.

### Project Objectives

- Secure customer registration, sign-in, and server-enforced RBAC (`customer`, `staff`, `admin`) using JWT and bcrypt.
- Single and bulk CSV parcel booking with saved address book autofill and postal serviceability verification.
- Capture parcel weight, dimensions, contents category, declared value, and service tier (Standard, Express, Priority Air, International Air, International Sea).
- Authoritative upfront charge estimation using admin-configured zone rate rules, volumetric weight slabs, insurance, and 18% GST.
- Unique collision-resistant `DTDC*` tracking ID generation with QR delivery pass and 4-digit handover OTP.
- Privacy-masked public shipment tracking with live route map and SSE updates.
- Staff dispatch workflows with QR scanning, validated status transitions, OTP verification, and proof of delivery.
- Admin governance with SLA delay alerts, bottleneck charts, claims resolution, rate rule management, user provisioning, and audit logs.
- Public MCP JSON-RPC 2.0 server (`POST /api/mcp`) exposing 5 tools and 2 resources.

### Purpose & Core Workflow

```text
Customer Registers / Logs In -> Enters Pickup & Delivery Details -> Box Optimizer & Carbon Compare
-> GST Quote & Wallet/Prepaid Checkout -> Tracking ID, QR Pass & OTP Generated
-> Staff Scans Waybill & Records Hub Milestones -> Out for Delivery
-> OTP Verified / Proof of Delivery Recorded -> Live Tracking via Map & SSE
-> Admin Oversees SLA, Claims, Rates & Audit Logs
```

---

## Scenario

1. **Access the application:** Explore the 3D fleet corridor, switch between the default Light Theme and softened Slate-Gray Dark Theme, and test the upfront Rate Estimator.
2. **Sign in & manage profile:** Authenticate as a customer, review dashboard KPIs, saved addresses, and update contact details or password on `/profile`.
3. **Optimize box & check customs:** Select an international route (e.g., Bengaluru → Singapore), run the Smart Box Optimizer, compare Sea vs. Air CO₂ emissions, and search HS codes.
4. **Confirm booking & pay:** Toggle optional transit insurance and prepaid wallet checkout, receiving a tracking ID, printable GST/Commercial Invoice, QR Delivery Pass, and handover OTP.
5. **Live tracking & in-transit controls:** Share the privacy-masked tracking link showing the global route map (Bengaluru → Dubai Int. Gateway → Singapore) and adjust delivery mode (doorstep vs. hub pickup) mid-transit.
6. **Operations hub scan & delivery confirmation:** Staff scans the waybill QR code, logs hub scans, verifies the 4-digit handover OTP, and records proof of delivery.
7. **Business automation & claims:** Review Recharts spend analytics, schedule recurring pickups, file a delay inquiry, and configure API keys, HMAC webhooks, and MCP tools.
8. **Administrative oversight:** Admin reviews SLA delay alerts and bottleneck charts, resolves claims, publishes rate rules, and verifies immutable audit logs.

---

## System Requirements

### 1. Software Requirements

- **OS:** Windows 10/11, macOS, or Linux
- **Node.js:** v18+ (v22 recommended) & npm v9+
- **Frontend:** React `19.0.1`, Vite `8.3.0`, React Router DOM `7.18.7`, Axios `1.22.0`, Tailwind CSS `4.3.3`, Motion `12.23.24`, Three.js `0.187.0`, Recharts `3.11.3`, Lucide React `0.546.0`, QRCode `1.5.4`
- **Backend:** Express `4.21.2`, Mongoose `9.13.3`, `mongodb-memory-server@12.0.0`, `jsonwebtoken@9.0.3`, `bcryptjs@3.0.3`, `cors@2.8.6`, `dotenv@17.2.3`, `express-rate-limit@8.7.5`
- **Browser:** Chrome, Firefox, or Edge (latest) with WebGL support
- **Tools:** Visual Studio Code, Git & GitHub

### 2. Hardware Requirements

- **Processor:** Intel Core i5 (8th Gen+) / AMD Ryzen 5 or better
- **RAM:** Minimum 8 GB (16 GB recommended)
- **Storage:** 2 GB free disk space
- **Display:** 1366 × 768 or higher (verified at 1440 × 900 desktop and mobile)
- **Camera (optional):** Webcam or smartphone camera for live QR barcode scanning

### 3. Operating Environment

| Layer | Initial Plan | Implemented Stack |
| --- | --- | --- |
| **Frontend** | React (Vite), React Router, Axios, Bootstrap/CSS | React 19, Vite 8, Router v7, Axios, Tailwind CSS v4, Motion, Three.js, Recharts, QRCode |
| **Backend** | Node.js, Express REST API, JWT, bcrypt | Node.js ESM, Express 4, REST + SSE + MCP JSON-RPC 2.0, JWT, bcryptjs, HMAC webhooks |
| **Database** | MongoDB / Atlas, Mongoose | MongoDB Atlas or embedded `mongodb-memory-server` fallback; 12 Mongoose schemas |
| **Development** | Windows/macOS/Linux, VS Code, Git | Two-folder `client/` + `server/`, global root `.env`, native `node --test` |
| **Deployment** | Separate static + Node + MongoDB | Unified production Express server (`npm run build && npm start` on port 3000) |

---

## Epic 1 — Full-Stack Project Architecture

### Technical Architecture Diagram

```mermaid
flowchart LR
  subgraph Actors
    C[Customer / Visitor]
    S[Operations Staff]
    A[Administrator]
    M[MCP / AI Agents]
  end

  subgraph Client["client/ (React 19 + Vite 8)"]
    UI[10 SPA Pages & Modals]
    CTX[Auth & Theme Contexts]
    VIZ[Three.js 3D & Recharts]
    API[Axios Client + SSE Hook]
  end

  subgraph Server["server/ (Express 4 · MVC + MCP)"]
    MW[CORS · RateLimit · JWT · RBAC]
    RT[10 Route Modules & 9 Controllers]
    SVC[Services: SSE · Notif · HMAC · MCP]
    SH["server/shared/ (@shared)"]
  end

  subgraph Data["Persistence & Events"]
    DB[(MongoDB / Mongoose\n12 Collections)]
    WH[HMAC-SHA256 Webhooks]
  end

  Actors --> Client
  API <-->|JSON REST / SSE| MW
  M -->|POST /api/mcp| RT
  MW --> RT --> SVC --> DB
  SVC --> WH
  SH -.-> Client
  SH -.-> RT
```

### User Flow Diagram

```mermaid
flowchart LR
  U1[1. Discover & Estimate] --> U2[2. Register / Sign In]
  U2 --> U3[3. Book & Optimize]
  U3 --> U4[4. Quote & Confirm]
  U4 --> U5[5. Waybill, QR & OTP]
  U5 --> U6[6. Track & In-Transit Controls]
  U6 --> U7[7. Staff QR Scan & Transit]
  U7 --> U8[8. OTP Verified Delivery]
  U8 --> U9[9. Business Hub, SLA & Admin]
```

### Entity Relationship (ER) Summary (12 Mongoose Collections)

1. **`users`** — `_id`, `name`, `email` (unique), `passwordHash`, `phone`, `role` (`customer`/`staff`/`admin`), `walletBalance`, `isActive`, `createdAt`.
2. **`addresses`** — `_id`, `userId` (FK), `contactName`, `phone`, `line1`, `line2`, `city`, `state`, `postalCode`, `country`, `label`.
3. **`shipments`** — `_id`, `trackingId` (unique), `customerId` (FK), embedded `pickupAddress` & `deliveryAddress`, `parcelType`, `weightKg`, `dimensions`, `serviceType`, `zone`, `estimatedCharge`, `chargeBreakdown`, `paymentStatus`, `currentStatus`, `pickupSchedule`, `proofOfDelivery`, `handoverOtp`, `declaredValue`, `insurancePremium`, `carbonKg`, `boxPreset`, `customsData`, `inTransitPreference`, `slaDueAt`.
4. **`trackingEvents`** — `_id`, `shipmentId` (FK), `status`, `location`, `hubCode`, `remarks`, `updatedBy` (FK), `eventAt` (compound index `shipmentId + eventAt`).
5. **`rateRules`** — `_id`, `zone`, `serviceType`, `baseCharge`, `perKgCharge`, `minCharge`, `effectiveFrom`, `isActive`.
6. **`shipmentAssignments`** — `_id`, `shipmentId` (FK), `staffId` (FK), `assignedAt`, `assignmentStatus`.
7. **`adminAuditLogs`** — `_id`, `adminId` (FK), `entityType`, `entityId`, `action`, `reason`, `createdAt`.
8. **`notifications`** *(extended)* — `_id`, `userId` (FK), `shipmentId`, `trackingId`, `title`, `message`, `eventStatus`, `isRead`.
9. **`walletTransactions`** *(extended)* — `_id`, `userId` (FK), `type` (`credit`/`debit`/`refund`), `amount`, `balanceAfter`, `description`, `referenceId`.
10. **`claims`** *(extended)* — `_id`, `shipmentId` (FK), `trackingId`, `userId` (FK), `type`, `description`, `claimAmount`, `photoDataUrl`, `status`, `resolutionNote`, `resolvedBy`.
11. **`recurringPickups`** *(extended)* — `_id`, `userId` (FK), `label`, embedded addresses, `parcelType`, `serviceType`, `weightKg`, `dimensions`, `frequency`, `pickupSlot`, `nextRunDate`, `runCount`, `isActive`.
12. **`apiKeys` & `webhookSubscriptions`** *(extended)* — SHA-256 hashed API keys (`keyPrefix`, `keyHash`, `scopes[]`) and HMAC-SHA256 webhooks (`url`, `events[]`, `secret`, `lastTriggeredAt`, `lastStatusCode`).

---

## Epic 2 — Project Setup & Configuration

```bash
npm install
npm run dev        # Express API + Vite middleware on http://localhost:3000
npm run build      # Compiles client/ into dist/
npm start          # Serves production bundle + API on http://localhost:3000
npm run lint       # Static TypeScript validation
node --test server/shared/shippingRules.test.js server/shared/logisticsIntelligence.test.js client/src/components/fleet3d/fleetKinematics.test.js
```

### Global `.env.example`

```env
PORT=3000
NODE_ENV=development
APP_URL="MY_APP_URL"
MONGODB_URI=
JWT_SECRET=
VITE_API_BASE_URL=/api
GEMINI_API_KEY="MY_GEMINI_API_KEY"
```

### VS Code Explorer — Project Folder Structure

![DTDC Express VS Code Project Folder Structure](./screenshots/vscode-folder-structure.png)
*DTDC Express two-folder MVC + MCP project structure (`client/` and `server/`) in Visual Studio Code.*

---

## Epic 3 — Full-Stack Development & Implementation

### Client Routing Table

| Route | Component | Access | Description |
| --- | --- | --- | --- |
| `/` | `HomePage.jsx` | Public | Hero tracking, 3D fleet showcase, services & rate estimator |
| `/track`, `/track/:trackingId` | `TrackingPage.jsx` | Public | Masked tracker, Live Route Map, QR pass modal, timeline |
| `/auth` | `AuthPage.jsx` | Public | Sign-in/Register & quick demo role access |
| `/book` | `BookParcelPage.jsx` | Customer / Admin | Single/Bulk CSV booking, Box Optimizer, Carbon, Customs |
| `/dashboard` | `CustomerDashboardPage.jsx` | Authenticated | KPI summary, notifications & booking history |
| `/shipments/:id` | `ShipmentDetailPage` | Owner / Staff / Admin | In-transit controls, OTP, printable waybill/invoices |
| `/addresses` | `AddressesPage.jsx` | Authenticated | CRUD saved pickup & delivery addresses |
| `/hub` | `BusinessHubPage.jsx` | Authenticated | Wallet & Recharts analytics, Recurring, Claims, API/MCP |
| `/staff` | `StaffQueuePage.jsx` | Staff / Admin | Dispatch queue, QR scanner modal, hub scan, OTP verify |
| `/admin` | `AdminConsolePage.jsx` | Admin | Shipments, SLA & Claims charts, Rates, Users, Audit logs |
| `/profile` | `ProfilePage.jsx` | Authenticated | Profile overview, contact update, password change |

### MCP Server (`GET` & `POST /api/mcp` — Protocol `2024-11-05`)

- **Tools (5):** `track_shipment`, `calculate_shipping_quote`, `check_serviceability`, `compare_carbon_footprint`, `recommend_optimal_box`.
- **Resources (2):** `dtdc://rates/active`, `dtdc://services/catalog`.

### Output Screenshots

1. ![Home Light](./screenshots/doc-home-light.png) — *Home Page (Default Light Theme)*
2. ![Home Dark](./screenshots/doc-home-dark.png) — *Home Page (Softened Slate-Gray Dark Theme)*
3. ![3D Fleet](./screenshots/doc-fleet-3d.png) — *Interactive Three.js 3D Fleet Showcase*
4. ![Services Showcase](./screenshots/doc-services-showcase.png) — *Domestic & International Services Showcase*
5. ![Rate Estimator](./screenshots/doc-services-rates.png) — *Live GST Rate Estimator*
6. ![Domestic Tracking](./screenshots/doc-tracking-domestic.png) — *Privacy-Masked Domestic Tracking*
7. ![Global Route Map](./screenshots/doc-tracking-map-intl.png) — *Live Global Route Map (Bengaluru → Singapore)*
8. ![Delivery Pass QR](./screenshots/doc-delivery-pass-qr.png) — *Shareable Live Delivery Pass & QR Modal*
9. ![Auth Page](./screenshots/doc-auth-page.png) — *Authentication & Quick Role Access*
10. ![Customer Dashboard](./screenshots/doc-customer-dashboard.png) — *Customer Dashboard*
11. ![Shipment Detail](./screenshots/doc-shipment-detail.png) — *Shipment Detail & In-Transit Controls*
12. ![Printable Waybill](./screenshots/doc-waybill-modal.png) — *Printable Waybill, GST & Commercial Invoice Modal*
13. ![Book Parcel](./screenshots/doc-book-parcel.png) — *Book Parcel Pickup (Single & Bulk CSV)*
14. ![Box Optimizer & Carbon](./screenshots/doc-book-optimizer-customs.png) — *Smart Box Optimizer, Carbon Compare & Customs Assistant*
15. ![Addresses](./screenshots/doc-addresses.png) — *Saved Address Book*
16. ![Profile](./screenshots/doc-profile.png) — *User Profile & Password Settings*
17. ![Hub Wallet Light](./screenshots/doc-hub-wallet.png) — *Business Hub — Wallet & Recharts Spend Analytics (Light)*
18. ![Hub Wallet Dark](./screenshots/doc-hub-wallet-dark.png) — *Business Hub — Wallet & Analytics (Slate-Gray Dark)*
19. ![Hub Recurring](./screenshots/doc-hub-recurring.png) — *Recurring Business Pickups*
20. ![Hub Claims](./screenshots/doc-hub-claims.png) — *Claims & Exception Center*
21. ![Hub Integrations](./screenshots/doc-hub-integrations.png) — *API Keys, HMAC Webhooks & MCP Server*
22. ![Staff Queue](./screenshots/doc-staff-queue.png) — *Operations Staff Dispatch Queue*
23. ![QR Scanner Modal](./screenshots/doc-staff-qr-scanner.png) — *Waybill QR / Barcode Scanner Modal*
24. ![Admin Shipments](./screenshots/doc-admin-shipments.png) — *Administrator Console — Shipments & Reports*
25. ![Admin SLA & Claims](./screenshots/doc-admin-sla-claims.png) — *Administrator Console — SLA Alerts & Claims Queue*
26. ![Admin Rates](./screenshots/doc-admin-rates.png) — *Administrator Console — Shipping Rate Matrix*

> **[Placeholder — User to Add]:** Browser DevTools Network & Live SSE Stream (`/api/realtime/stream`) screenshot.

### Unit Test Results (`node --test` — 19 / 19 Passing)

- `server/shared/shippingRules.test.js`: **8 / 8 PASS**
- `server/shared/logisticsIntelligence.test.js`: **5 / 5 PASS**
- `client/src/components/fleet3d/fleetKinematics.test.js`: **6 / 6 PASS**

---

## Epic 4 — Project Execution

### Demo Accounts

| Role | Email | Password | Primary Workspace |
| --- | --- | --- | --- |
| Customer | `aravind@customer.demo` | `Customer@123` | `/dashboard`, `/book`, `/hub` |
| Operations Staff | `priya.ops@dtdc.demo` | `Staff@123` | `/staff` |
| Administrator | `rajesh.admin@dtdc.demo` | `Admin@123` | `/admin` |

### Links

- **Demo Video Link:** `[PLACEHOLDER — Insert Google Drive / YouTube / Loom walkthrough URL]`

---

## Software Development Life Cycle (SDLC)

```mermaid
flowchart LR
  P1[Requirement Analysis] --> P2[Planning] --> P3[Design] --> P4[Development] --> P5[Testing] --> P6[Deployment] --> P7[Maintenance]
  P7 -.->|Continuous Iteration| P1
```

| Phase | Deliverable |
| --- | --- |
| Requirement Analysis | Problem statement, FR-1–FR-10, UC-1–UC-6, RBAC & privacy rules |
| Planning | MERN + Tailwind v4 + Three.js + Recharts + MCP stack & two-folder structure |
| Design | 12-collection ER diagram, REST/SSE/MCP contracts, Light & Slate-Gray Dark themes |
| Development | Modular React pages, Express MVC controllers, 13 extended logistics features |
| Testing | 19/19 unit tests, production build, lint, and Playwright visual/functional checks |
| Deployment | Unified Express server serving compiled `dist/` + API on port 3000 |
| Maintenance | Documentation updates, contract hardening, roadmap for SMS/payment gateways |

---

## Revision History

| Version | Date | Author | Summary |
| --- | --- | --- | --- |
| 1.0 | 04/12/2026 | Project Team | Initial courier booking and tracking requirements specification |
| 2.0 | 21/12/2026 | Aravind Jinna & Team | Complete project documentation with 27 app & editor screenshots, 4 diagrams, MCP spec, and test results |

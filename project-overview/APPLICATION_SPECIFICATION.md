# Complete Application Architecture, Feature & Technical Specification

> **Purpose of Document**: Complete, objective technical and functional inventory of every feature, module, API route, database schema, and security control implemented in the codebase.

---

## 1. Executive Summary & System Overview

- **Platform Type**: Multi-storefront full-stack e-commerce web application, real-time order management hub, live visual website designer, AI-assisted voice & semantic product discovery engine, and dual-layer cloud/real-time backend.
- **Core Stack**:
  - **Framework**: Next.js 15 (App Router, `output: 'standalone'`, React 19, TypeScript 5.9)
  - **Styling & Animation**: Tailwind CSS v4, `@tailwindcss/typography`, Framer Motion (`motion/react`), Lucide icons (`lucide-react`), Google Fonts (`Bricolage Grotesque`, `Plus Jakarta Sans`, `IBM Plex Mono`)
  - **AI / Search**: `@google/genai` (Gemini API server-side integration with structured JSON output schema and LRU response caching)
  - **Cloud Database & Auth**: Firebase (`firebase/firestore`, `firebase/auth` with Google Sign-In) + custom hardened `firestore.rules` + `@firebase/eslint-plugin-security-rules`
  - **Real-Time Transport**: Native HTTP Server-Sent Events (SSE) Pub/Sub bus + Firestore `onSnapshot` real-time listeners
  - **Payments**: Dynamic & static UPI QR code generation (`qrcode`), UPI deep-link URI builder, 12-digit UTR validation, optional payment proof attachment, Cash on Delivery (COD)
  - **Scale Metrics (Codebase)**: 73 TypeScript/TSX source files across `app/`, `components/`, `lib/`, and `hooks/` (~26,877 lines of code), plus 35 automated unit tests across 7 test suites.

---

## 2. Application Routes & Pages

| Route | Purpose | Access Control |
|---|---|---|
| `/` | Unified flagship storefront landing hub featuring all 3 stores, live offers ticker, hero showcase, department routing, smart voice/text search, FAQ, "Why Choose Us" brand narrative, unified customer login/profile, order tracker, and shopkeeper portal entry | Public |
| `/stationery` | Dedicated **Stationery & Bulk Paper** store with isolated cart, isolated order history, isolated wishlist, department-specific promotional hoardings, and smart bulk quantity slab calculator | Public |
| `/print` | Dedicated **Custom Print Studio** store with isolated cart/orders/wishlist, interactive live print-preview customizer, artwork/logo upload, font/ink/placement customization | Public |
| `/gifts` | Dedicated **Curated & Custom Gifts** store with Ready-to-Gift vs Custom-Print filters, isolated cart/orders/wishlist, gift wrap/note toggles, and seasonal gifting hoardings | Public |
| `/shopkeeper` | Protected **Shopkeeper Operations Hub & Full-Screen Visual Website Designer** (`noindex, nofollow`) | Authenticated (Passcode Session + CSRF + Optional Google Admin Sync) |
| `/robots.ts` & `/sitemap.ts` | Dynamic SEO `robots.txt` (disallowing `/shopkeeper` & `/api/`) and XML sitemap for public storefronts | Public |
| `/loading.tsx`, `/error.tsx`, `/not-found.tsx` | Branded loading state, error boundary recovery UI, and custom 404 page | Public |

---

## 3. Customer-Facing Storefront Features

### 3.1 Multi-Store Isolation Under Unified Identity
- **One Customer Login Across 3 Stores**: Customers sign in once (`UnifiedLoginModal`, `UserProfileModal`) and retain one shared profile & shipping address book across `/`, `/stationery`, `/print`, and `/gifts`.
- **Strictly Isolated Per-Store State**: Carts, order histories, wishlists, and notifications are namespace-isolated per store so items from Stationery, Print Studio, and Gifts never mix unintentionally.

### 3.2 Product Discovery, Merchandising & Dynamic Catalog
- **Rich Catalog Engine (`lib/catalog.ts`)**:
  - 16 seeded catalog products across 3 departments with SKU, original price vs discounted price, GST calculation breakdown, stock status (`inStock`, `stockCount`), dispatch ETA tags, multiple product variants, spec tables, bulk tier pricing slabs, and customer reviews.
  - Dynamic syncing from the shopkeeper's backend changes (`/api/store-state`) so newly added products, edited prices, stock toggles, and published reviews reflect across visitor browsers.
- **Advanced Filtering & Sorting**:
  - Quick merchandising tabs: `All`, `Best Sellers`, `Recommended`, `New Arrivals`, `Bulk Paper & Packs`, `Ready-to-Gift`, `Custom Print`.
  - Sidebar filters: Multi-select subcategories, price bracket presets, minimum star rating (`4.7★ & above`), In-Stock-Only toggle, Custom-Print toggle, and sort modes (`Featured`, `Price: Low to High`, `Price: High to Low`, `Highest Rated`).
- **Live Promotional Hoardings & Ticker (`PromoStripAndCarousel.tsx`, `GiftStoreHoarding.tsx`)**:
  - Marquee offer ticker across store headers.
  - Interactive multi-slide promotional carousels with live countdown timers and in-grid promotional callouts that trigger deep category/filter actions.
- **Bulk Pricing Calculator (`ProductDetailModal.tsx`)**:
  - Interactive quantity/tier breakdown displaying unit price drops for institutional/bulk orders (e.g., 500 vs 2,000+ sheets), GST invoice eligibility, and multi-review submission/display.

### 3.3 Live Custom Print Preview (`LivePrintPreview.tsx`)
- Interactive real-time visual overlay positioned accurately per product surface type (`shirt`, `tote`, `notebook`, `mug`, `pen`, `cards`, `giftbox`).
- Live controls for custom primary text, secondary line/subtext, 4 typography styles (`Editorial Serif`, `Modern Sans`, `Classic Mono`, `Signature Italic`), 5 ink colors (`Prussian Ink`, `Cobalt Blue`, `Burnished Gold`, `Archival Crimson`, `Chalk White`), print placement selection, and client-side image/logo upload preview.

### 3.4 Voice Search & AI Semantic Shopping Assistant (`VoiceSearchPanel.tsx`, `hooks/use-voice-search.ts`, `app/api/smart-search/route.ts`)
- **Inline Vibrating Microphone UI**: Compact mic control inside the storefront search bar with animated listening rings and real-time speech transcript indicator (no intrusive modal overlays or language-tag clutter).
- **Web Speech API + Spoken Voice-Over Replies**: Hands-free voice recognition supporting natural English, Hindi, and Romanized Hindi queries, plus optional spoken confirmation readback (`lib/voice-speech.ts`).
- **Hybrid Fast Command Router + Gemini AI Understanding**:
  - Zero-latency local parser (`lib/voice-commands.ts`) handles instant commands (`add <product>`, `open cart`, `track order`, `open print studio`, budget brackets, stock filters).
  - Complex, descriptive, or "tip-of-the-tongue" queries (e.g., functional descriptions of items or Hindi/mixed queries) route server-side to Gemini (`POST /api/smart-search`) with strict structured schema validation, hallucination guard (only existing catalog IDs allowed), closest-alternative suggestions when out-of-catalog, and an in-memory LRU cache (5-minute TTL, 120 entries).

### 3.5 Zero-Fee Direct UPI & COD Checkout (`CartCheckoutDrawer.tsx`, `UpiQrPaymentBox.tsx`, `lib/upi-validation.ts`)
- **3-Step Guided Drawer**: `Cart Review` -> `Delivery & Payment` -> `Instant Order Confirmation`.
- **Direct Merchant UPI QR (0% Gateway Fee)**:
  - Generates dynamic QR codes (`upi://pay?...`) pre-filled with payee name, merchant UPI VPA, exact order amount, and unique order reference ID, alongside one-click mobile UPI deep-link launch (`GPay / PhonePe / Paytm`).
  - Supports fallback to shopkeeper-uploaded static QR image.
  - Strict 12-digit UTR/reference validation blocking empty, short, repeated/sequential fake numbers, and duplicate UTR submissions.
  - Optional payment screenshot attachment with client-side image compression.
- **Cash on Delivery (COD)**: Toggleable alternative with instant order submission.
- **GST Tax Breakdown & Gift Options**: Automatic GST split calculation, gift-wrap toggle, custom gift message note, and promo/offer support.

### 3.6 Real-Time Customer Order Tracking & Live Alerts (`OrderTrackerModal.tsx`, `OrderStatusTimeline.tsx`, `AccountOrdersView.tsx`, `OrderNotificationBell.tsx`, `OrderAlertToast.tsx`)
- **4-Stage Progress Timeline**: `1. Placed` -> `2. Processing` -> `3. Confirmed` -> `4. Shipped/Delivered`, plus explicit Cancelled state handling.
- **Cross-Browser Public Order Lookup & Live SSE Updates**:
  - Customers can search any Order ID via `/api/orders/track?orderId=...` from any device/browser.
  - Active customer orders and open tracker modals subscribe to `/api/orders/track/stream?orderId=...` (Server-Sent Events) so confirmations, delivery date/time changes, payment verification updates, and cancellations reflect live without page reloads.
  - In-app toast notifications, unread notification bell counter, and optional Web Browser Notification permission alerts.

### 3.7 Legal, Compliance & Policy Modal (`LegalPolicyModal.tsx`)
- Dedicated policy reader pre-structured with Privacy Policy, Terms of Service, Refund & Replacement Policy, Shipping Policy, GSTIN/CIN display slots, Grievance Officer info, and support contacts.

---

## 4. Shopkeeper Operations Hub (`/shopkeeper`)

Protected behind an owner authentication portal (`ShopkeeperPortal.tsx`) supporting mixed-case alphanumeric, space, hyphen, and barcode-symbol passcodes (4–128 chars) with `scrypt` hashing, timing-safe comparison, `HttpOnly` signed session cookies, and optional Google Firebase Admin sync (`Cloud Sync`).

### 4.1 Real-Time Customer Orders & Delivery Control Dashboard (`ShopkeeperHub.tsx`)
- **Zero-Reload Live Order Arrival**:
  - Maintains a persistent authenticated SSE connection (`/api/orders/stream`) plus optional Cloud Firestore `onSnapshot` listener.
  - Incoming orders from any external browser or device pop up immediately with a live alert banner, `"NEW LIVE"` card highlight badge, and optional synthesized Web Audio notification chime.
- **Live Metrics Overview**: Unique persons ordered count, pending/processing/confirmed breakdown, net order revenue (excluding cancelled orders), active stock ratio, and aggregate store rating.
- **6-State Filter Tabs & Store Segmentation**: Filter across `All`, `Pending`, `Processing`, `Confirmed`, `Delivered`, and `Cancelled`, plus store selector (`All 3 Stores`, `Stationery`, `Print Studio`, `Gifts`) and instant text search (Order ID, name, phone, city, SKU/item).
- **Order Action Controls**:
  - **Confirm Order** (with quick preset delivery chips: `Today (Same Day)`, `Tomorrow by 6 PM`, `2–3 Business Days`, `4–5 Business Days`, custom delivery text input, and optional customer delivery note)
  - **Mark Processing**, **Mark Delivered**, **Cancel Order** (with reason), **Restore Cancelled Order**
  - **Direct UPI UTR Payment Verification**: Verify UTR & confirm payment, or reject invalid UTR with note; inspect attached payment proof screenshot.
- **Operations Utilities**: Paginated rendering (25 orders/page + load more), one-click **CSV Order Export** (with formula-injection protection), sample demo order loader, and instant passcode rotation (when not locked via environment secret).

### 4.2 Products, Inventory & Pricing Manager
- Full CRUD management across all 3 storefronts: Add new products, edit names, SKUs, descriptions, subcategories, selling price, original MRP, stock counts, dispatch lead times, customizability toggles, bulk discount slabs, and custom product image uploads (auto-compressed client-side) or preset art keys.
- Changes persist immediately and publish across public storefronts via `/api/store-state` (and Firestore when Cloud Sync is connected).

### 4.3 Customer Reviews Moderation
- Add curated/verified customer reviews to any product, toggle review visibility (hide/unhide), or delete reviews, automatically recalculating product star ratings (`recalculateProductRating`).

### 4.4 Store Availability, UPI Config & Delivery Settings
- Toggle store **Open / Closed** status, configure custom closed notice, optionally pause checkout while closed, adjust free-shipping threshold (INR), default delivery promise text, hero/offer strip copy, and configure Direct UPI VPA, Payee Name, Dynamic vs Static QR mode, and static QR upload.

---

## 5. Full-Screen Visual Website Designer (`ShopkeeperDesignStudio.tsx`, `VisualEditsRuntime.tsx`, `lib/visual-editor-model.ts`, `lib/visual-editor-dom.ts`, `lib/visual-editor-bridge.ts`)

- **Interactive Full-Screen Live Preview Editor**: Embedded iframe bridge (`postMessage` with strict same-origin verification and normalized route allowlists blocking `/shopkeeper` or API routes).
- **3 Designer Modes**:
  - **Edit Mode**: Click any text, heading, button, or container on the live storefront pages (`/`, `/stationery`, `/print`, `/gifts`), edit text inline via keyboard or inspector, drag elements freely across X/Y coordinates (`dx`, `dy`), and drag **8 interactive edge & corner resize handles** (`n`, `s`, `e`, `w`, `ne`, `nw`, `se`, `sw`) to resize widths/heights live.
  - **Browse Mode**: Interact with the live website normally while keeping edits rendered.
  - **Hide Overlay / Preview Mode**: Inspect clean rendered output without selection outlines.
- **Inspector & Typography Controls**: Color swatches (`color` and `backgroundColor`), font size (10–96px), font weight (`400`–`800`), text alignment (`left`, `center`, `right`), border radius, visibility hide/restore toggle, optional 8px snap-to-grid toggle, and device viewport switcher (Desktop / Tablet / Mobile).
- **History & Multi-Browser Publishing**: 50-step Undo/Redo history stack, per-element reset, per-page reset, and one-click Publish pushing design overrides globally via `/api/store-state` so all public visitors see saved visual changes.

---

## 6. Backend API Architecture & High-Concurrency Scalability

### 6.1 Server API Endpoints (`app/api/*`)
| Endpoint | Methods | Purpose & Behavior |
|---|---|---|
| `/api/orders` | `GET`, `POST` | `GET` (shopkeeper-authenticated): returns merged orders sorted by recency. `POST` (public checkout): validates cart/items/customer/payment, recalculates GST/totals server-side, forces initial `statusStep = 1`, stores in O(1) index, and immediately emits SSE `order:created` event. |
| `/api/orders/stream` | `GET` | Authenticated SSE stream pushing `orders:init`, `order:created`, and `order:updated` in real time (`X-Accel-Buffering: no`, 20s heartbeat, subscriber cap guard). |
| `/api/orders/[orderId]` | `PATCH` | Authenticated + CSRF + same-origin guarded endpoint for shopkeeper order state transitions (`verify_payment`, `reject_payment`, `confirm`, `processing`, `deliver`, `cancel`, `restore`, `update_eta`), emitting live `order:updated` SSE events to both shopkeepers and tracking customers. |
| `/api/orders/track` | `GET` | Rate-limited public order lookup returning PII-masked order snapshot (masks phone digits except last 4, strips full street address, strips payment proofs). |
| `/api/orders/track/stream` | `GET` | Public per-order SSE stream pushing PII-safe order updates live to customer trackers and My Orders drawers. |
| `/api/store-state` | `GET`, `PUT` | `GET`: serves pre-serialized catalog, storefront config, and visual edits directly from RAM with SHA-1 `ETag` (`304 Not Modified`) and `Cache-Control: public, max-age=5, stale-while-revalidate=120`. `PUT` (shopkeeper-authenticated + CSRF): validates, updates RAM cache, atomically flushes to disk, and invalidates ETag. |
| `/api/shopkeeper/auth` | `GET`, `POST`, `DELETE` | Session status check + CSRF token issuance, passcode setup/login/rotation with brute-force sliding-window rate limiting (12 attempts / 5 min), and cookie logout. |
| `/api/smart-search` | `POST` | Server-side Gemini semantic search proxy with rate limiting, same-origin check, prompt catalog bounding, strict output sanitization, and 5-minute LRU cache. |
| `/api/health` | `GET` | Lightweight service healthcheck endpoint. |

### 6.2 Cloud Database & Real-Time Layer (`lib/server-order-hub.ts`, `lib/firebase.ts`, `lib/firestore-sync.ts`, `firestore.rules`)
- **Dual-Layer Persistence**:
  - In-memory O(1) `Map` hub (`globalThis` singleton bounded to 10,000 orders) with debounced atomic `.data/orders.json` and `.data/store-state.json` persistence (safe write-temp-and-rename pattern).
  - Firebase Firestore multi-region database (`orders`, `publicProducts`, `publicStoreConfig`, `admins`) for cloud order/config synchronization and Google-authenticated owner `onSnapshot` subscriptions.
- **Load & Rendering Optimizations**:
  - Pre-serialized JSON + `ETag` (`304`) caching on `/api/store-state` avoids per-request serialization or disk reads under heavy traffic.
  - `content-visibility: auto` + `contain-intrinsic-size` CSS optimization (`.tc-card-perf`) on dense product grids, `next/dynamic` code-splitting of heavy drawers/modals/design studio, `next/image` AVIF/WebP optimization, and debounced search filtering (`180ms`).
  - Paginated order rendering (25 cards per batch) prevents DOM bloat on large order volumes.

---

## 7. Security & Testing Posture

### 7.1 Application & Transport Security
- **Passcode Auth & Sessions (`lib/shopkeeper-auth.ts`)**: `crypto.scryptSync` per-user salted hashing with timing-safe verification (`timingSafeEqual`), HMAC-SHA256 signed session tokens with 8-hour TTL, `HttpOnly` + `SameSite=None; Secure; Partitioned` (HTTPS iframe-ready) cookies.
- **CSRF & Origin Protection (`lib/security.ts`)**: Stateless HMAC-signed 2-hour CSRF tokens validated on state-changing shopkeeper endpoints alongside strict same-origin `Origin`/`Referer` header verification.
- **Rate Limiting**: Sliding-window per-IP rate limiters across auth (`POST /api/shopkeeper/auth`), checkout (`POST /api/orders`), order lookup (`GET /api/orders/track`), and AI search (`POST /api/smart-search`).
- **Client-Side PII Vault (`lib/pii-crypto.ts`)**: Web Crypto **AES-256-GCM** encryption with a non-extractable 256-bit `CryptoKey` stored in IndexedDB and fresh 96-bit random IV per encrypted local customer profile/order record.
- **PII Masking & CSV Hardening**: Public order tracking endpoints strip payment proofs/full addresses/phone numbers; shopkeeper CSV export neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`).
- **Visual Patch Sanitization**: Strict allowlists for CSS color strings, bounded pixel coordinates/dimensions, text length caps, and rejection of `/shopkeeper` or `/api` targets.
- **HTTP Security Headers (`next.config.ts`)**: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (restricting camera/geolocation while allowing microphone on self), `Strict-Transport-Security`, `X-Robots-Tag: noindex, nofollow` on admin/order routes.

### 7.2 Firestore Security Rules & Blueprint (`firestore.rules`, `firebase-blueprint.json`, `security_spec.md`)
- `rules_version = '2'` with global default-deny catch-all rule.
- Strict PII isolation on `/orders/{orderId}` (`customerUid == request.auth.uid` or verified owner email with `email_verified == true`), zero `get()`/`exists()` inside `allow list` queries.
- Immutable audit fields (`orderId`, `customerUid`, `createdAt`), enforced `request.time` timestamps, strict field whitelisting (`hasAll` / `hasOnly` / `affectedKeys().hasOnly`), regex-validated document IDs, and hard block on client self-elevation in `/admins/{adminUid}`.
- ESLint validation via `@firebase/eslint-plugin-security-rules`.

### 7.3 Automated Test Suite (35 Unit Tests Across 7 Files)
- `firestore.rules.test.ts` — Security rule structural, PII-isolation, and anti-escalation assertions (4 tests)
- `lib/order-validation.test.ts` — Server total recalculation, initial state enforcement, PII masking, SSE+REST idempotent merge (4 tests)
- `lib/shopkeeper-auth.test.ts` — Mixed-case/symbol/barcode passcode hashing, session signing, input rules (3 tests)
- `lib/shopkeeper-commerce.test.ts` — Order state machine, unique customer count analytics, rating math, product validation, dashboard filtering (5 tests)
- `lib/smart-search-types.test.ts` — AI schema sanitization, malformed fallback, command routing distinction (4 tests)
- `lib/visual-editor-model.test.ts` — Route normalization, drag/resize geometry & anchoring, undo/redo, CSS sanitization (8 tests)
- `lib/voice-commands.test.ts` — Voice NLP query normalization, price brackets, navigation/cart commands, speech responses (7 tests)

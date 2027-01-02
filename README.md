# Natural Yield Woo Analytics App

Frontend analytics UX for Natural Yield WooCommerce data.

## Product focus

1. Search and filtering for commerce entities.
2. Historical trends for orders, customers, and stock.
3. Forecast-oriented decision support.

## 🚀 Deployment & Infrastructure Mapping (IMMUTABLE)

This section documents the exact architecture mapping and deployment commands required to ensure the correct Cloud Run services are updated and served by the Load Balancer.

### Architecture Mapping
The infrastructure uses a Global HTTP Load Balancer with Identity-Aware Proxy (IAP) enabled.

1. **Frontend App**:
   - **Cloud Run Service Name**: `woo-analytics-app`
   - **Network Endpoint Group (NEG)**: `woo-analytics-app-neg`
   - **Compute Backend Service**: `woo-analytics-app-backend`
   - **URL Map Routing**: Default route (`/*`)

2. **Backend Service**:
   - **Cloud Run Service Name**: `woo-analytics-service`
   - **Network Endpoint Group (NEG)**: `woo-analytics-service-neg`
   - **Compute Backend Service**: `woo-analytics-service-backend`
   - **URL Map Routing**: `/api/*`

**CRITICAL WARNING**: Do NOT deploy the backend to a Cloud Run service named `woo-analytics-service-backend`. That is the name of the *Compute Engine Backend Service*, not the Cloud Run service. Deploying to a Cloud Run service with that name will result in an orphaned deployment that the Load Balancer will never serve.

### Deployment Commands

**1. Deploy Frontend (from `woo-analytics-app` directory)**:
```powershell
$GIT_REF = git rev-parse --short HEAD
gcloud builds submit --project natural-yield-analytics --config deploy/production-cloudbuild.yaml --substitutions "_GIT_REF=$GIT_REF" .
gcloud run deploy woo-analytics-app --image "australia-southeast1-docker.pkg.dev/natural-yield-analytics/cloud-run-source-deploy/woo-analytics-app:$GIT_REF" --region australia-southeast1 --project natural-yield-analytics --quiet
```

Direct `gcloud run deploy --source .` frontend deployments are intentionally
unsupported because they cannot prove which Vite API URL was compiled into the
static bundle.

**2. Deploy Backend (from `woo-analytics-service` directory)**:
```bash
gcloud run deploy woo-analytics-service --source . --region australia-southeast1 --project natural-yield-analytics --quiet
```

**3. Invalidate CDN Cache (run after frontend/backend deployments)**:
```bash
gcloud compute url-maps invalidate-cdn-cache woo-analytics-url-map --path "/*" --project natural-yield-analytics --async
```

## Stack

1. Vite + React + TypeScript.
2. Material UI for dashboard components.
3. Recharts for chart visualizations.
4. Vitest + React Testing Library + Playwright for tests.

## UX structure

1. Global filter bar for date range, order status, and free text search.
2. Page routes:
   1. Overview
   2. Orders
   3. Customers
   4. Stock
   5. Forecast
3. Reusable panels:
   1. KPI cards
   2. Trend charts
   3. Data tables
   4. Forecast chart

## API integration

1. This app can call `woo-analytics-service` when `VITE_ANALYTICS_API_BASE_URL` is set.
2. Endpoints consumed:
   1. `/api/v1/orders/overview`
   2. `/api/v1/orders`
   2. `/api/v1/customers/overview`
   4. `/api/v1/customers`
   3. `/api/v1/stock/overview`
   6. `/api/v1/stock`
   7. `/api/v1/diagnostics/frontend-event`
3. The app fails fast when API configuration or responses are invalid; no seeded fallback data is used.

## Diagnostics

1. A toggleable API debug panel is available in the lower-right corner of the UI.
2. The panel shows request method, URL, status, timing, and error details.
3. Debug events are mirrored to backend diagnostics endpoint for Cloud Logging visibility.

## Local run

1. Install dependencies: `npm install`
2. Start dev server: `npm run dev`
3. Run unit/component tests: `npm test`
4. Run e2e tests: `npm run test:e2e`
5. Build: `npm run build`

## Deployment target

1. Recommended: Firebase Hosting.
2. Why:
   1. This frontend is an SPA and does not require server-side rendering.
   2. Firebase Hosting provides CDN delivery, simple routing rewrites, and low operational overhead.
3. Cloud Run remains suitable for the backend API service.

## Firebase deploy

1. Build: `npm run build`
2. Authenticate: `firebase login`
3. Deploy: `firebase deploy --only hosting`

## 2026-06-20 06:35 UTC
1. Updated PackingPage to show product_name (with attributes) instead of category.
2. Updated PackingPage to show 'Packed by: [username]' using IAP email.
3. Hidden FilterBar on PackingPage.
4. Made order cards clickable to expand/collapse and removed Show/Hide details buttons.
- Git build reference: fb70665b9008118b85cc29805c9fb5ca6cbbe79d

## 2026-06-20 09:05 UTC
1. Updated DashboardLayout to use a hamburger menu and drawer for better mobile responsiveness.
- Git build reference: d80da5823ffa8237b9eaf705841f2bf44f759917

## 2026-06-20 09:45 UTC
1. Updated PackingPage to support 3 states (unpacked, packing, packed) with appropriate buttons and labels.
- Git build reference: 3ef883941949b36d6181a54c0c214a009edc418e

## 2026-06-20 11:05 UTC
1. Fixed 422 error on packing by setting correct Content-Type header in fetchJson.
2. Displayed Subtotal, Shipping, and Total on PackingPage.
- Git build reference: ba8b4ace61505b9b2c874efb2c7cd240882e07db

## 2026-06-23 01:20 UTC
1. Added support for YITH Product Bundles (visual grouping and indentation).
2. Added First Time Customer indicator (1st Order badge).
3. Moved Pre Orders section to the bottom of the layout.
- Git build reference: 17bfb124c449d46ec290266b37d8bc5f68f169ed

### 2026-06-25 07:45 UTC
**TODOs Completed**:
1. Added ability to reorder line items in PO modal.
2. Added Google Drive Link to Purchase Orders (DB schema, API payload, UI).
3. Fixed PO modal width, table overflow, and multiline controls for Product Name and SKU.
4. Enhanced PO line items with variation attributes dynamically and in search.
**Git Build Reference**: ba1cad5

## 2026-08-06 11:20 UTC

1. TODOs completed:
   1. Added a `/preorders` overview page for allocation/reservation diagnostics and maintenance.
   2. Added preorder API client and hook coverage for diagnostics, allocations, reservations, PO allocation summaries, and bulk allocation.
   3. Surfaced preorder allocation directly in Purchase Orders, including full-PO bulk allocation and individual line allocation/status controls.
   4. Added Preorders navigation while keeping Purchase Orders as the primary allocation workflow.
2. Git build reference:
   1. App commit: `4a6edda0bd91fc0d1f27f9544ca48109588ecb99`
   2. Deployed Cloud Run revision: `woo-analytics-app-00100-w4q`
3. New understandings/learnings:
   1. Preorder allocation should be initiated from Purchase Orders rather than managed as a separate data-entry workflow.
   2. The Preorders page should act as an overview/maintenance surface for allocations and reservations.
4. Understood next steps (remaining TODOs):
   1. Validate a real PO bulk allocation and individual line allocation from the live app.
   2. Add richer PO line allocation controls if partial line quantities are needed later.

## 2026-08-07 10:03 UTC

1. TODOs completed:
   1. Added Preorders page allocation editing and manual Hold Qty maintenance.
   2. Changed Hold Qty from additive reservations to a manual hold total setter that can reduce to zero.
   3. Added Purchase Order bulk allocation progress feedback and fixed PO line ID matching for allocation display.
2. Git build reference:
   1. App commits: `e21d7ca6b6e8938c6b9d0127883555322fb48195`, `8de4e8b7b86b5e4b05f155297c1c979607c84a12`, `f824645ec083f16400ff9654c1ced13d7b158a4c`
   2. Latest deployed Cloud Run revision: `woo-analytics-app-00104-h26`
3. New understandings/learnings:
   1. Manual preorder holds need setter behaviour rather than additive reservation behaviour.
   2. Reservation totals need to stay auditable while still being easy to maintain from the Preorders page.
4. Understood next steps (remaining TODOs):
   1. Add reconciliation diagnostics/repair UI if backend repair endpoints become operationally necessary.
   2. Keep Purchase Orders as the primary allocation workflow and Preorders as the maintenance surface.

## 2026-08-07 23:26 UTC

1. TODOs completed:
   1. Added Purchase Order `Received` stock receipt preview controls.
   2. Added `Book Received Stock` action for received POs.
   3. Added a receipt preview table showing received qty, Manual Hold Qty, stock before, stock delta, expected stock after, and eligible/blocked PreOrder counts.
2. Git build reference:
   1. App commit: `548c69f2e5043ec99964698d7669b86e923f80d8`
3. New understandings/learnings:
   1. PO stock receipt needs an operator-visible dry-run preview before writing WooCommerce stock.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service facade is deployed.

## 2026-08-13 02:10 UTC

1. TODOs completed:
   1. Removed the aggregate Stock Trend panel from the Stock Items view.
   2. Added Stock Items drill-down actions that show item-level stock history and forecast usage history.
   3. Defaulted Stock Items loading to most-active stock movement sorting when no manual table sort is selected.
2. Git build reference:
   1. App commit: `e37d319`
3. New understandings/learnings:
   1. The existing Stock ledger chart modal was mounted inside an inactive tab block, preventing Stock Items actions from opening it.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision is deployed.

## 2026-08-13 05:15 UTC

1. TODOs completed:
   1. Added row-click Stock Items expansion with inline stock history and forecast charts.
   2. Removed the Stock Alerts widget from the Stock page.
   3. Added sticky Stock Items headers and a Stocktake tab with editable New Qty controls.
2. Git build reference:
   1. App commit: `53ffecc`
3. New understandings/learnings:
   1. Stock history needs to be visible directly from a Stock Items row, not only via a small action button.
   2. Stocktake should reuse the same stock update backend used by packing stock adjustments.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision is deployed.

## 2026-08-14 02:22 UTC

1. TODOs completed:
   1. Added stock target type and WSVI group visibility to the received stock preview table.
2. Git build reference:
   1. App commit: `4e70c50`
3. New understandings/learnings:
   1. Operators need to see whether a PO receipt will write to a simple product, variation, or WSVI group before booking stock.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after building and deploying the fixed plugin package.

## 2026-08-14 21:11 UTC

1. TODOs completed:
   1. Replaced inline Stock Items row expansion with an `Analyze` action that opens the stock analysis popup.
   2. Added popup summary cards for live ledger coverage and order-derived forecast coverage.
   3. Added full detail tables for live stock ledger points and historical order-derived forecast rows.
2. Git build reference:
   1. App commit: `82f55cb`
3. New understandings/learnings:
   1. Stock Items needs a larger analysis surface for precision because inline row charts hide too much context.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision is deployed.

## 2026-08-14 23:43 UTC

1. TODOs completed:
   1. Passed Stock page `startDate` and `endDate` filters into the Stock analysis popup.
   2. Added 7-day, 14-day, and dynamic forecast average window options.
   3. Added a toggleable rolling-average line alongside actual order-derived usage.
   4. Made the main app container and Home page chart panels full width with wrapping header controls.
2. Git build reference:
   1. App commit: `7b09101`
3. New understandings/learnings:
   1. The Stock page analysis popup needs a separate averaging window from the data date range so historical rows are not accidentally hidden.
   2. Dashboard chart headers should wrap controls rather than constraining chart width.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision is deployed.

## 2026-08-15 00:15 UTC

1. TODOs completed:
   1. Fixed Home page chart cards that were still shrink-wrapping instead of using full page width.
   2. Replaced old Home page MUI Grid item wrappers with full-width responsive CSS grid wrappers.
   3. Added visible Daily, Weekly, and Monthly aggregation controls beside the Home charts.
2. Git build reference:
   1. App commit: `dd2c33c`
3. New understandings/learnings:
   1. The current MUI version does not apply the old `Grid item xs={...}` layout props as expected, so Home chart wrappers need explicit CSS grid sizing.
   2. Home chart aggregation can reuse the existing global `granularity` filter and backend trend aggregation.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify Home charts fill the available page width.

## 2026-08-15 03:35 UTC

1. TODOs completed:
   1. Added Stock analysis popup controls for Daily, Weekly, and Monthly aggregation.
   2. Added Forecast Average controls directly inside the Stock analysis popup.
   3. Replaced the separate usage-average chart with a projected stock-level line overlaid on the Stock Level chart.
   4. Renamed forecast-history wording to `Historical Usage Inputs`.
2. Git build reference:
   1. App commit: `da793e1`
3. New understandings/learnings:
   1. Stock forecasting should be presented as future projected stock level based on historical usage, not as a forecast of history.
   2. Chart layout controls need to live in the popup where the user is analysing the stock item.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision and verify the Stock analysis popup behaviour in production.

## 2026-08-15 04:16 UTC

1. TODOs completed:
   1. Added historical usage bars to the Stock analysis popup chart.
   2. Kept actual stock level and projected stock level on the same chart timeline.
   3. Ensured old SKU usage history can extend the chart date axis even when stock-level ledger data only exists from later dates.
2. Git build reference:
   1. App commit: `a27b334`
3. New understandings/learnings:
   1. Historical order-derived usage can predate available stock-level ledger points, so the chart needs to display both data types on a shared date axis.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify `BSF-TRA-1020-SH-NH-BK-01-OLD` shows 2023 historical usage in the popup chart.

## 2026-08-15 04:45 UTC

1. TODOs completed:
   1. Added Stock analysis popup toggles for `Historical Usage`, `Excluded Usage`, `Actual Stock Level`, and `Projected Stock Level`.
   2. Added a popup `Movement Reason` selector with `Order Placed`, `Manual Edit`, `Order Restocked`, `Order Refunded`, and `All Movements`.
   3. Defaulted the Stock page movement reason to `Order Placed` and passed it into the popup while allowing popup-level changes.
2. Git build reference:
   1. App commit: `f8b75e6`
3. New understandings/learnings:
   1. The analysis popup needs independent series controls because historical usage, exclusions, actual stock, and projected stock answer different operational questions.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify the popup controls work against the production chart endpoint.

## 2026-08-15 07:08 UTC

1. TODOs completed:
   1. Added the new `Drill Down` dashboard route and navigation item.
   2. Added category and SKU selection modes with caps of 5 categories or 10 SKUs.
   3. Added actual, rolling average, and forecast series toggles with 7, 14, 30, 60, 90, and dynamic rolling windows.
   4. Added line/bar chart mode switching for commerce metrics.
2. Git build reference:
   1. App commit: `62f7cd5`
3. New understandings/learnings:
   1. Rolling-average forecasting should be represented as its own series rather than a projection drawn over the actual series.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify the new Drill Down dashboard works against the deployed service endpoint.

## 2026-08-15 09:29 UTC

1. TODOs completed:
   1. Added `Customer Segment` as a Drill Down dimension with `New Customer` and `Returning Customer` selections.
   2. Changed the default Drill Down page to show no chart data until a dimension value is selected.
   3. Kept actual values as bars in bar mode while rendering average and forecast series as lines.
   4. Disabled average and forecast series unless exactly one category, SKU, or customer segment is selected.
2. Git build reference:
   1. App commit: `5fbea53`
3. New understandings/learnings:
   1. Multi-series average plots become too noisy for this dashboard, so rolling averages should be constrained to single-series analysis.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify Drill Down chart controls behave correctly in production.

## 2026-08-15 23:17 UTC

1. TODOs completed:
   1. Added Copy to Clipboard controls to API Debug Panel entries for request/response payloads.
   2. Reset Stock Items, Stock Shortages, and Stocktake pagination to page 1 when shared filters change.
   3. Added `Last 12 Months` to the global Date Range dropdown.
   4. Added Stock Items controls for Avg Daily Usage, Days of Cover, and Projected Stockout range filtering.
2. Git build reference:
   1. App commit: `14a0ba2a5f08ce495ed9561291a59d7abe66910f`
3. New understandings/learnings:
   1. Stock Items forecast metric filters need to live in shared filter state so the existing data hooks refetch consistently.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision and verify the debug copy action, new date range, page reset, and Stock Items filters in production.

## 2026-08-16 00:53 UTC

1. TODOs completed:
   1. Changed Stock Items range controls so typing in fields such as `Days Cover Min` no longer reloads the table on every keystroke.
   2. Added `Apply` and `Clear` actions for Avg Daily Usage, Days of Cover, and Projected Stockout filters.
   3. Added a bulk filter updater so applying those fields updates shared filters in one operation.
2. Git build reference:
   1. App commit: `923d1fe25cd4f7419f9ffc7c6a87acaa944a85b6`
3. New understandings/learnings:
   1. Stock Items range inputs need draft state because reload-on-change makes multi-character numeric edits difficult.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify Stock Items only reloads when `Apply` or `Clear` is clicked.

## 2026-08-17 00:36 UTC

1. TODOs completed:
   1. Improved Stocktake mobile portrait layout by hiding `Category` on mobile.
   2. Combined SKU, product name, and parsed variant attributes into one mobile `Item` cell.
   3. Renamed `Qty To Be Packed` to `Unpacked`.
   4. Replaced Stocktake `Save` button text with a tick icon.
   5. Added approximate colour chips from variant attribute text.
2. Git build reference:
   1. App commit: `07209a0d77249dbf6ee4383172c3ea9f0af7bd31`
3. New understandings/learnings:
   1. Stocktake needs a purpose-built mobile row layout because the generic desktop table wastes portrait screen width.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision and verify Stocktake mobile portrait view uses the compact item column and tick save control.

## 2026-08-17 01:31 UTC

1. TODOs completed:
   1. Reworked mobile Stocktake rows into two sub-rows: full-width item details above and Qty/Unpacked/New Qty/save controls below.
   2. Used `variant_attributes` from the service for Product Variant Attribute values.
   3. Restored colour chip rendering from returned variant attributes.
   4. Made Stock page tabs scrollable on mobile portrait layouts.
2. Git build reference:
   1. App commit: `fc4654ed54e7d46c6b95da25fbd5c3e61b4eb094`
3. New understandings/learnings:
   1. Mobile Stocktake needs a custom list/card layout because table columns cannot make the product identity row span the full available width.
4. Understood next steps (remaining TODOs):
   1. Deploy the app revision after the service revision and verify the Stocktake tab is reachable and attributes/colour chips render on mobile.

## 2026-09-13 20:54 UTC

1. TODOs completed:
   1. Updated the Packing dimensions dialog to load an existing Shippit order before showing parcel edit actions.
   2. Added save support for editable Shippit order parcel dimensions.
   3. Added the no-Shippit-order notice: `Shippit Order doesn't exist - check Australia Post.`
   4. Deployed frontend revision `woo-analytics-app-00147-85q` and invalidated the CDN cache.
2. Git build reference:
   1. App commit: `6ec71aef1903bf3e64e696f91060e88bb17eebcd`.
3. New understandings/learnings:
   1. The default packing flow should edit Shippit's existing order when it exists, rather than creating a new quote-first workflow.
4. Understood next steps (remaining TODOs):
   1. Test a Shippit order and an Australia Post order from the Packing page to confirm the two user paths are clearly separated.

## 2026-09-17 04:16 UTC

1. TODOs completed:
   1. Seeded Packing Dimensions parcel rows from WooCommerce product dimensions when no existing Shippit order is available.
   2. Kept manual parcel entry available when WooCommerce product dimensions are missing.
   3. Avoided duplicate parcel rows for bundle child lines when the bundle parent has usable dimensions.
   4. Deployed frontend revision `woo-analytics-app-00165-h9q` and invalidated the CDN cache.
2. Git build reference:
   1. App commit: `18104eee0d5cde2713b7a82a80ed18936808e748`.
3. New understandings/learnings:
   1. Non-Shippit packing orders still need quote-ready seed dimensions, otherwise the dialog opens with blank parcel rows and cannot request Shippit quotes.
4. Understood next steps (remaining TODOs):
   1. Test an Australia Post order on the Packing page to confirm seeded dimensions are accurate before requesting Shippit quotes.

## 2026-09-17 08:32 UTC

1. TODOs completed:
   1. Defined a separate staging app deployment using the staging analytics API base URL.
   2. Added an explicit Docker staging build so Vite embeds the staging service URL.
   3. Deployed and verified the staging app, API debug panel, request/response capture, CORS, and Cloud Logging mirroring.
2. Git build reference:
   1. Deployed app commit: `99e421c56e11a4aa084bc8715c888e72718b416b`.
3. New understandings/learnings:
   1. The frontend selects its analytics backend at build time; the WordPress plugin environment assertion does not route frontend requests.
4. Understood next steps (remaining TODOs):
   1. No remaining Staging Analytics Isolation app TODOs.

## 2026-09-18 02:10 UTC

1. TODOs completed:
   1. Made the saved return case the required source for Shippit return creation.
   2. Replaced side-effecting label polling with a read-only status refresh.
   3. Added an explicit confirmation dialog for approving a return and generating its label.
   4. Added focused UI coverage for case-first creation, read-only refresh, and confirmed label generation.
2. Git build reference:
   1. Returns UI commit: `c1832d940844be52e1ed2309b54a1af3b5637e73`.
   2. Deployed staging revision: `woo-analytics-app-staging-00007-tnw`.
3. New understandings/learnings:
   1. Shippit label generation is a business action, not a polling operation, and requires explicit operator intent.
   2. Quantity inputs must be frozen after saving the authoritative case so the shipment cannot diverge from the recorded return.
4. Understood next steps (remaining TODOs):
   1. Complete Product Owner acceptance testing in the staging Returns page.
   2. Keep production unchanged until acceptance is complete.

## 2026-09-20 00:42 UTC — Chat customer identity labels

1. TODOs completed:
   1. Replaced numeric-only chat labels with verified customer names where available.
   2. Added safe fallback to the WordPress display name.
   3. Added guest email, claimed order and new-sales context to the authorized Inbox.
   4. Added guest email as a CRM lookup identity while keeping order claims unverified.
   5. Redacted names and order references from API diagnostics.
2. New understandings/learnings:
   1. Conversation identity snapshots avoid an N+1 CRM lookup for every Inbox refresh.
   2. Guest-submitted order numbers must remain visibly unverified until associated by an operator.
3. Understood next steps (remaining TODOs):
   1. Deploy and validate the customer labels against staging conversations.
   2. Add the audited guest-to-customer/order association workflow.

## 2026-09-20 01:01 UTC — Customer identity staging deployment

1. TODOs completed:
   1. Deployed guarded image `f365e2a` as revision `woo-analytics-app-staging-00026-mzp`.
   2. Verified the active Customer 1978 conversation contains a customer display name.
   3. Verified guest identity claims and new-sales status reach the operator Inbox API.
2. New understandings/learnings:
   1. Names can be displayed without additional per-row CRM requests because they are conversation snapshots.
   2. Claimed guest orders remain explicitly unverified in the operator UI.
3. Understood next steps (remaining TODOs):
   1. Complete Product Owner visual acceptance.
   2. Build audited guest association controls.

## 2026-09-20 02:26 UTC — Current customer page hyperlink

1. TODOs completed:
   1. Added an operator hyperlink from the reported page title/path to the configured WordPress storefront.
   2. Opened customer pages in a separate tab with `noopener`/`noreferrer`.
   3. Restricted destinations to relative storefront paths and removed query strings/fragments.
2. New understandings/learnings:
   1. The environment-controlled storefront origin prevents conversation data from selecting an arbitrary host.
3. Understood next steps (remaining TODOs):
   1. Deploy and visually confirm the hyperlink in staging.

## 2026-09-20 02:30 UTC — Current-page hyperlink deployed

1. TODOs completed:
   1. Deployed guarded image `e8922b4` as revision `woo-analytics-app-staging-00027-hm8`.
   2. Verified TypeScript, Inbox component behavior and safe storefront URL construction.
2. New understandings/learnings:
   1. Existing privacy-safe page paths require no backend migration.
3. Understood next steps (remaining TODOs):
   1. Complete Product Owner visual acceptance.

## 2026-09-18 09:57 UTC

1. TODOs completed since the previous main push:
   1. Added an isolated staging application build bound to the staging analytics service and verified API diagnostics and Cloud Logging mirroring.
   2. Added Partial Fulfillment and Combine Orders packing workflows with authoritative action guards and parcel quote dialogs.
   3. Added Shipped and Delivered order-status filters for the Shippit lifecycle workflow.
   4. Expanded Returns with authoritative case-first processing, shipment and packing details, quote selection, live-booking confirmation, read-only refresh, and label retrieval.
   5. Added the Reshipments page with source-order item selection, product search, inventory-effect controls, destination editing, parcel dimensions, quote failures, and live-shipment confirmation.
   6. Fixed the Returns workflow to require Save Return Case before quoting and to submit the validated return-case identifier.
2. Git build reference:
   1. Main push range: `38bdd01..f3f97d0`.
   2. Latest app build: `f3f97d0550c3cb586e02f0f5a43518e4f4c367c1`.
   3. Deployed staging revision: `woo-analytics-app-staging-00012-69x`.
3. New understandings/learnings:
   1. The Returns UI must freeze saved line quantities and quote that authoritative case rather than reconstructing mutable request lines.
   2. Shippit return creation is a live booking action and must be clearly separated from read-only status and label retrieval.
   3. Sanitised staging addresses must be visibly rejected and replaced with validated test destinations before requesting carrier quotes.
4. Understood next steps (remaining TODOs):
   1. Continue Product Owner acceptance testing for Returns and Reshipments on staging.
   2. Keep production unchanged until staging acceptance is complete.

## 2026-09-19 06:58 UTC — NY Chat CRM Inbox

1. TODOs completed:
   1. Added Open, Assigned, Waiting and Closed NY Chat queues.
   2. Added conversation history, idempotent replies, assignment and workflow actions.
   3. Embedded linked WooCommerce customer CRM details.
   4. Redacted chat content and operator email addresses from the existing API debug mirror.
2. New understandings/learnings:
   1. The staging CRM app and API require direct Cloud Run IAP before an operator Inbox can be exposed safely.
   2. Browser requests must include IAP credentials while all NY Chat internal credentials remain server-side.
   3. The existing toggleable API debug panel can diagnose Inbox traffic without retaining transcript content.
3. Understood next steps (remaining TODOs):
   1. Validate domain-restricted IAP login and the Inbox on staging.
   2. Add realtime replies and reconnect/replay handling.
   3. Add audited manual association for guest conversations.

## 2026-09-19 07:39 UTC — NY Chat Inbox staging deployment

1. TODOs completed:
   1. Built and deployed Git build `4a63bf0` as `woo-analytics-app-staging-4a63bf0`.
   2. Restricted staging access to the `naturalyield.com.au` domain through direct Cloud Run IAP.
   3. Passed TypeScript compilation and the focused Inbox queue/reply component test.
   4. Verified unauthenticated `/chat` access is redirected to Google login.
2. New understandings/learnings:
   1. The repository's complete frontend suite has pre-existing failures in `App.test.tsx`, `ReturnsPage.test.tsx` and Playwright test discovery; the new Inbox test passes independently.
   2. Credentialed browser API requests and unauthenticated IAP `OPTIONS` handling are both required for the separate staging app and API origins.
3. Understood next steps (remaining TODOs):
   1. Complete Product Owner browser acceptance of `/chat`.
   2. Add realtime updates and audited guest association.
   3. Keep production unchanged until staging acceptance is complete.

## 2026-09-19 08:09 UTC — Staging same-origin correction

1. TODOs addressed:
   1. Diagnosed browser API failures caused by separate app and API IAP sessions.
   2. Changed the staging build to use `https://analytics-staging.naturalyield.com.au` for API requests.
   3. Provisioned same-origin load-balancer routing for the app and `/api/*`.
2. New understandings/learnings:
   1. A browser fetch cannot complete an interactive IAP redirect for a separately authenticated API origin.
   2. Staging must mirror production's single hostname and path routing to preserve one operator session.
3. Understood next steps (remaining TODOs):
   1. Deploy the corrected staging build after the managed certificate becomes active.
   2. Validate dashboard and NY Chat API traffic through the shared hostname.

## 2026-09-19 08:24 UTC — Same-origin staging deployment

1. TODOs completed:
   1. Deployed Git build `969e51f` as `woo-analytics-app-staging-969e51f`.
   2. Activated `https://analytics-staging.naturalyield.com.au` with managed TLS and domain-restricted IAP.
   3. Restricted direct Cloud Run ingress and enabled complete load-balancer diagnostics.
2. New understandings/learnings:
   1. Both the app and `/api/*` now use the same Google-managed IAP client and hostname.
3. Understood next steps (remaining TODOs):
   1. Complete Product Owner browser validation at the new staging URL.

## 2026-09-19 09:12 UTC — Guarded return cancellation interface

1. TODOs completed since the previous main push:
   1. Added a dedicated Cancel Return action for eligible requested and approved returns.
   2. Added a confirmation dialog showing the authoritative Shippit state and exact recorded stock quantity that will be restored.
   3. Removed generic cancellation as a selectable status transition.
   4. Reused the same operation identifier across retries and added focused cancellation regression coverage.
   5. Passed the focused Returns tests and production TypeScript build, then deployed the staging interface.
2. Git build reference:
   1. Feature commit: `e8b75c7f8167ac547015986348db9a66ed8d591d`.
   2. Staging revision: `woo-analytics-app-staging-e8b75c7`.
3. New understandings/learnings:
   1. Operators must see both carrier and inventory consequences before confirming cancellation.
   2. Cancellation errors must keep the original operation identifier available for an idempotent retry.
4. Understood next steps (remaining TODOs):
   1. Complete Product Owner acceptance testing through the staging Returns page.
   2. Keep production unchanged until staging acceptance is complete.

## 2026-09-19 20:30 UTC — Production Returns interface deployment

1. TODOs completed:
   1. Deployed the alternate return-sender address controls and guarded cancellation interface to production.
   2. Routed 100 percent of production frontend traffic to revision `woo-analytics-app-d30f49b`.
   3. Invalidated the production CDN cache and verified no error-severity logs for the deployed revision.
2. Git build reference:
   1. Deployed app build: `d30f49b8f1199338a361cbd0ebf796edefe051db`.
3. New understandings/learnings:
   1. The previous production frontend contained the Reshipment retry repair but predated the alternate return-sender controls.
4. Understood next steps (remaining TODOs):
   1. Confirm the alternate sender control after refreshing the production Returns page and loading an order's returnable items.

## 2026-09-19 22:03 UTC — Environment-bound frontend build guard

1. TODOs addressed:
   1. Diagnosed staging revision `woo-analytics-app-staging-a0dae14` as a source deployment compiled with the production API default.
   2. Removed the Dockerfile's silent production API default.
   3. Added staging and production image builds that verify the expected compiled API hostname and reject the opposite environment.
   4. Added immutable Git revision metadata to frontend images.
2. New understandings/learnings:
   1. A Cloud Run source deployment can silently rebuild Vite assets with Dockerfile defaults and replace a correctly environment-bound image.
   2. Frontend environment isolation must be verified against compiled assets, not inferred from Cloud Run runtime variables.
3. Understood next steps (remaining TODOs):
   1. Build the latest app commit through the guarded staging pipeline.
   2. Deploy that exact image and validate that API events remain on the staging hostname.

## 2026-09-19 22:07 UTC — Guarded staging bundle deployed

1. TODOs completed:
   1. Built Git revision `5fda01f` through the environment-bound staging pipeline.
   2. Verified the compiled bundle contains the staging API hostname and excludes the production hostname.
   3. Deployed `woo-analytics-app-staging-5fda01f` with 100 percent traffic while preserving the latest Returns changes.
   4. Verified the deployed revision has no error-severity Cloud Logging entries.
2. New understandings/learnings:
   1. Cloud Run service build annotations can remain from older source deployments; the serving image reference and compiled-bundle guard are the authoritative deployment evidence.
3. Understood next steps (remaining TODOs):
   1. Refresh the staging browser and confirm API diagnostics use `analytics-staging.naturalyield.com.au`.

## 2026-09-19 22:34 UTC — Chat notifications and realtime Inbox

1. TODOs completed:
   1. Added a top-right NY Chat mailbox icon with a 60-second unread refresh and conversation badge.
   2. Added per-conversation unread indicators and automatic read receipts.
   3. Added realtime active-conversation updates with reconnect and deduplication.
   4. Added current customer page and last-seen context.
   5. Added authenticated image upload and display.
2. New understandings/learnings:
   1. The notification badge counts conversations with unread customer messages rather than raw message volume.
   2. The active conversation remains current through SSE while the 60-second refresh covers background queues.
3. Understood next steps (remaining TODOs):
   1. Deploy the guarded staging build and complete browser acceptance.
   2. Keep production unchanged until acceptance is complete.

## 2026-09-20 23:55 UTC — CRM customer email history

1. TODOs completed:
   1. Added a modular Email History section to the shared customer CRM panel.
   2. Added inbound/outbound direction, message date, subject, preview and authenticated Gmail search links.
   3. Added explicit connector states for unconfigured, unavailable and stale synchronization.
   4. Redacted customer email query values, subjects, snippets and message-address fields from the API debug panel and mirrored Cloud Logging events.
2. New understandings/learnings:
   1. The shared customer panel makes email history available from Customers, Packing and NY Chat without duplicating integration logic.
   2. Gmail original-message links are search links because the Gmail API does not provide durable browser permalinks.
   3. The UI must expose connector health honestly and must not display seeded or fallback message history.
3. Understood next steps (remaining TODOs):
   1. Deploy the backend and frontend to staging with the connector disabled until an isolated staging mailbox exists.
   2. Complete the Workspace read-only authorization and initial bounded sync.
   3. Validate customer matching, Gmail links and privacy-safe diagnostics before production access.

## 2026-09-21 00:10 UTC — CRM email history staging deployment

1. TODOs completed:
   1. Passed TypeScript validation and focused component tests in Cloud Build.
   2. Built the environment-guarded image for Git build `eadd41f`.
   3. Deployed the image to revision `woo-analytics-app-staging-00028-rm6` with 100 percent staging traffic.
   4. Verified the deployed revision has no error-severity Cloud Logging entries.
2. Git build reference:
   1. `eadd41f3f6da3b7ea0e5f051b930ed359f8cebde`
3. New understandings/learnings:
   1. The CRM can expose the connector's disabled state without seeded messages or cross-environment mailbox access.
4. Understood next steps (remaining TODOs):
   1. Complete the isolated Workspace staging mailbox and connector authorization.
   2. Validate the first real synchronized conversation and Gmail search link through IAP.

## 2026-09-21 07:54 UTC — Site Health dashboard staging deployment

1. TODOs completed since the previous main push:
   1. Added a modular Site Health route and navigation entry.
   2. Added WordPress and host-health panels with expandable authoritative evidence and recommendations.
   3. Added explicitly requested PageSpeed Insights/Lighthouse and CrUX audits with BigQuery-backed history.
   4. Added separate page/origin CrUX states and warnings when Lighthouse audits an HTTP error or authentication challenge.
   5. Preserved API request and response visibility through the global toggleable diagnostics panel.
   6. Passed focused tests, TypeScript validation, linting and production builds in Cloud Build.
   7. Deployed and verified staging revision `woo-analytics-app-staging-00031-k75`.
2. Git build reference:
   1. Site Health dashboard foundation: `79a22483e5c7477a1986b2819adf5dbc7c432253`.
   2. Deployed dashboard build: `66377d12376867a1626e8b350a0c0c25b366414f`.
3. New understandings/learnings:
   1. A Lighthouse category score is not trustworthy unless the audited document has a successful HTTP response and no Lighthouse runtime error.
   2. Staging Basic Auth produces a deliberately visible partial audit instead of being presented as storefront health.
   3. IAP remains the user-authentication boundary, while Cloud Run requires load-balancer invocation permission and restricted ingress.
4. Understood next steps (remaining TODOs):
   1. Complete Product Owner acceptance testing of the Site Health dashboard through staging IAP.
   2. Review the surfaced WordPress health findings before planning remediation.
   3. Keep production unchanged until an approved production rollout.

## 2026-09-21 06:13 UTC — Production Chat and Gmail CRM UI release

1. TODOs completed:
   1. Prepared the accepted Chat Inbox, notification, realtime, page-context and image-upload surfaces for production.
   2. Prepared Gmail customer history with POST-body email lookup, redacted diagnostics and original-message links.
   3. Preserved environment-bound build guards so the production bundle cannot reference staging APIs.
2. Git build reference:
   1. Production UI build: `f09f39e`.
3. New understandings/learnings:
   1. The production UI can be deployed before Gmail activation because it reports the connector state without inventing history.
4. Understood next steps (remaining TODOs):
   1. Deploy the immutable production bundle after the backend and Chat service are ready.
   2. Validate through production IAP with Chat restricted to administrators.
   3. Keep public Chat activation behind a separate approval gate.

## 2026-09-21 08:50 UTC — Production CRM UI deployment

1. TODOs completed:
   1. Passed the complete frontend test and production-build guard suite in Cloud Build.
   2. Deployed immutable image `65184a3` to `woo-analytics-app-00170-r5h` with 100 percent traffic.
   3. Kept the Chat storefront surface administrators-only during production acceptance.
2. Git build reference:
   1. Production UI build: `65184a3`.
3. New understandings/learnings:
   1. The deployed Gmail history UI can display live inbound and outbound records without exposing email addresses in request URLs or diagnostics.
4. Understood next steps (remaining TODOs):
   1. Observe the administrator pilot.
   2. Keep public Chat activation behind the separate approval gate.

## 2026-09-21 20:58 UTC — Chat Inbox readability

1. TODOs completed:
   1. Replaced the dark-green operator message background with a neutral grey.
   2. Added explicit neutral borders and readable text colour while preserving right alignment.
   3. Passed the complete frontend test, lint and production-build suite in Cloud Build.
2. Git build reference:
   1. Production Inbox candidate: `bb6e607`.
3. New understandings/learnings:
   1. The theme's `primary.light` token resolves too dark for message-body text in the production palette.
4. Understood next steps (remaining TODOs):
   1. Build and deploy the immutable production image directly without a staging deployment.
   2. Verify operator-message contrast through the production Inbox.

## 2026-10-04 01:25 UTC — Operations, carts, journeys and purchasing release

1. TODOs completed since the previous main push:
   1. Added targeted packing refresh, decimal quantity editing, partial-shipment visibility and freshness telemetry.
   2. Added document-template macro management and reshipment modification, cancellation and action-queue controls.
   3. Added reliable bulk purchase-order product selection, preorder shipment status and sticky bulk actions.
   4. Added reserve allocation, deposit percentage, balance-invoice, unallocation and final-shipping controls.
   5. Added separate Shippit quote, booking and label-printing workflows.
   6. Clarified Site Health Lighthouse and CrUX states.
   7. Added authoritative cart analysis to the Cart page and Chat Inbox with responsive two-pane navigation and collapsed abandonment analysis.
   8. Added automated-cart quarantine visibility and precise recovery eligibility reasons.
   9. Added customer identity, CRM deep links and shared manual coupon controls across Cart, CRM and Chat.
   10. Added visitor intent details to Cart and Chat plus a ranked, filterable Visitor Journeys directory.
   11. Classified expected missing journey profiles as empty states rather than errors.
   12. Added WSVI-aware Stock Qty to purchase-order read-only and edit line lists.
2. Git build reference:
   1. Frontend release head: `507673f`.
   2. Deployed Cloud Run revision: `woo-analytics-app-00203-b5d`.
3. New understandings/learnings:
   1. Cart and journey context is most useful when the same authoritative detail can be opened from operational carts, customer CRM and Chat.
   2. Expected absent journey profiles must remain visible in diagnostics without being raised as faults.
   3. Purchase-order users need physical Stock Qty alongside Available preorder capacity because the two values answer different operational questions.
4. Understood next steps (remaining TODOs):
   1. Observe production purchase-order and visitor-engagement screens during normal authenticated use.
   2. Define Product Owner-approved eligibility and presentation rules before adding automatic coupon offers.
   3. Expand automated Chat only after authoritative content and human hand-off boundaries are approved.

## 2026-10-04 03:17 UTC — Corrected stock forecasting release

1. TODOs completed since the previous main push:
   1. Added Enabled only, All products and Disabled only filtering to Stock Items.
   2. Made Enabled only the default operational view.
   3. Added sortable Days of Cover and Needs Reorder columns to expanded purchase-order line results.
   4. Added the same forecast fields to Edit Purchase Order and newly selected products.
   5. Added forecast-source, observation-window and effective-lead-time context to field tooltips.
   6. Passed frontend tests, lint, production build guards and CDN invalidation.
2. Git build reference:
   1. Frontend build: `4ed97e281a59012ae202d8d9c6f7f9c89d81ed26`.
   2. Deployed Cloud Run revision: `woo-analytics-app-00204-m7j`.
3. New understandings/learnings:
   1. Purchase-order decisions require physical stock, forecast cover and reorder status together.
   2. Disabled products should remain available for audit without cluttering the default operational stock view.
4. Understood next steps (remaining TODOs):
   1. Observe forecast fields in normal Stock and Purchase Order workflows.
   2. Review forecast accuracy against completed purchase cycles before introducing safety-stock policy.

## 2026-10-05 06:20 UTC — Purchase order export and Drive folders

1. TODOs completed since the previous main push:
   1. Added Export PDF and Export Google Sheet actions on Purchase Orders.
   2. Mapped every purchase-order template field, including the Natural Yield purchase number, with the `po_` prefix.
   3. Showed Google Drive Folder and Google Sheet as separate read-only fields with Open Folder and Open Sheet.
   4. Refreshed the purchase order after PDF and Sheet export so the saved folder and sheet links appear.
   5. Kept API request and response details in the toggleable debug panel.
2. Git build reference:
   1. Frontend build: `c05a2ee96e6b4eeb36aa8ed87d619ffce7336215`.
   2. Deployed Cloud Run revision: `woo-analytics-app-00208-8rw`.
3. New understandings/learnings:
   1. The Drive field is the purchase order folder. The Sheet field is the latest exported spreadsheet.
   2. Export messages need to say whether the generated file was saved in the purchase order folder.
4. Understood next steps (remaining TODOs):
   1. Confirm PDF and Sheet export from the purchase order screen.
   2. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.

## 2026-10-06 07:31 UTC — Purchase order actions, Apply, and Security

1. TODOs completed since the previous main push:
   1. Opened purchase order sheets in a new tab and left the purchase order list in place, including the supplier sheet.
   2. Sent the opened sheet tab to the spreadsheet after export.
   3. Asked whether to open the saved spreadsheet or create a new version when one is already stored.
   4. Opened or replaced a purchase order PDF and left the purchase order page in place.
   5. Kept the purchase order editor open after Apply, including the supplier lookup used by the editor tests.
   6. Added Security, with Registered accounts as its first page for customer accounts that have no orders.
2. Git build reference:
   1. Sheet export flow: `15cb7fd818ce6bca4aa52129be9db5dd869e1a3e`, `58dceeddd1ffbe89c9c6199a5513f0b73407789e`, `cd3813f4d3421f6534abaa6cb4b990a2dc3e571a`.
   2. PDF open or replace: `31d07c33a1e87c8ce729b9827e0cd00fc065f5c1`.
   3. Apply: `aa6ed9a8d19c2abede7f8a5efd492e4daedbeb56`, `8291d34215ab6b95b85f5302217a2819f4eb215c`.
   4. Security: `a2885291cbcc32d287af3c32e62ee87e1d7c3d2a`.
   5. Deployed Cloud Run revision: `woo-analytics-app-00214-qff`.
3. New understandings/learnings:
   1. Reloading the purchase order list replaces the page with its loading state, so export and Apply update the open record in place.
   2. The export tab is opened during the click and navigates itself when the file URL is ready.
   3. `/security` opens `/security/registered-accounts`. Later Security sections are additional entries in the section list.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.

## 2026-10-07 07:14 UTC — Recently Packed grouping and Australia Post quote choice

1. TODOs completed since the previous main push:
   1. Showed same-customer grouping and merge on Recently Packed.
   2. Showed Australia Post quotes beside Shippit quotes in the fulfillment quote list and sent the selected carrier when booking.
2. Git build reference:
   1. Recently Packed grouping: `9c8be35cff8ad0794912d326a858c7dfcca97f02`.
   2. Australia Post quote choice: `1b1244b5386deb72132166ea98dbb91850e9da9b`.
   3. Deployed Cloud Run revision: `woo-analytics-app-00215-9vb`. Image `1b1244b`.
3. New understandings/learnings:
   1. Recently Packed groups orders for the same customer so those orders can be merged.
   2. The fulfillment quote list shows both carriers, and the booking request carries the carrier the packer selected.
   3. The production Australia Post licence is already valid for Labels Pro price id `3`. Staging activation of a price-id-`1` Pro key stored `edition_mismatch`. Labels Pro is a higher tier on the same WPRuby product, not a merged licence.
   4. Australia Post oversize and `B31` weight errors are carrier limits. They are not defects in this app.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. Elementor production stays on core `4.3.1`. Staging was trialed at `4.3.4` and then restored to `4.3.1` to match production.

## 2026-10-09 10:10 UTC — Returns page, document templates, and print station printers

1. TODOs completed since the previous main push:
   1. Kept the Returns page on the Returns API only: quote, accept into Shippit New Orders, and request label confirms the return and allocates the courier. Removed the standard pickup return mode.
   2. Let a Requested return case be edited before it has a shipment.
   3. Let a created return open its label, print it with the NY Print Agent, and generate the customer email and insert letter.
   4. Added the Product Return template trigger, Edit Mappings, and editing of an existing template's source Doc.
   5. Listed Product Return macros for Edit Mappings: `customer_first_name`, `order_number`, `return_case_number`, `tracking_number`, `tracking_url`, `carrier_name`, `return_instruction`, `product_name`, `product_sku`, `quantity`, `product_description`, and `product_variation_attributes`. `{{token}}` placeholders work. `product_description` stays the WooCommerce description. `product_variation_attributes` is the variation attribute names and values.
   6. Added a Send to field on Send customer email and required confirmation before sending.
   7. Showed an empty cart when a Chat visitor has no cart. Other 404 responses stay errors.
   8. Let Print Jobs set a station's A4 and Shippit label printers.
   9. Enabled Submit Selected Quote to create a Shippit order when the packing order does not have one yet, without booking it.
2. Git build reference:
   1. Book returns from the Book button: `5b27d9e2dfb0765e5fd2921be1f827a2c8bb06fe`.
   2. Accept a return quote into New Orders: `f0546f519673f5a618764cb5373c25a5d568a91b`.
   3. Standard pickup return option: `8000c5478eac389a8ae2d84736894aecbbe7bead`.
   4. Standard pickup quotes: `094d1a3bf4c1a1c8347f074b1e7723c54b99de60`.
   5. Edit a Requested return: `8edcc5349a16a308899b9c17469133ca14832456`.
   6. Submit Selected Quote: `37e1b329e5dda59a9a51325176a3d9eec711488e`.
   7. Edit action on a Requested case: `b02e6dd94e5a2cbb7e1c54610c8b70cc29cbf120`.
   8. Return sender prefill: `6355354a5346bb2c4d0e69a7008fefbee85268d4`.
   9. Remove standard pickup: `8cd913abb73c7ff2210f8a1b4eb1e53be3eec65c`.
   10. Return quote, accept, label, and instruction steps: `78168390f0247568dc2ea0f4074a26ec556a2910`.
   11. Product Return template trigger: `3e9587b106b737789a0456b1a2b57cdf0295b100`.
   12. Product Return template trigger follow-up: `4910c066b5974d4c947dfb606ac367100695d50d`.
   13. Created-return label, print, email, and insert letter: `be0c9dafa4e44efb65c5c8519bfda484f6d782c4`.
   14. Editable template source Doc: `b04673e7a0a17275449252bf629046e76cad474c`.
   15. Product description macro: `20329c4a6058d516b82c1f4b82e27a943f63d791`.
   16. Variation attributes macro: `a265e6c47097c2d3c43f8f7f8658edfe2c63438c`.
   17. Empty cart for a visitor with no cart: `6d78c8733a35db263ab839ec2815054f2aefb541`.
   18. Send to field: `d7a02b45f25e9c62193d2fbd13007efe5d5b88b9`.
   19. Print station printers: `974de75666745a9732bd32d09b7d79ed4e53c2f7`.
   20. This section commit is the push that records them.
3. New understandings/learnings:
   1. Request label confirms the return and allocates the courier. The Returns page no longer offers standard pickup.
   2. Send customer email waits for confirmation and uses the Send to address. It leaves the return sender and the order billing email unchanged.
   3. A Chat visitor with no cart is an empty cart. Other 404 responses remain errors.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. Elementor production stays on core `4.3.1`. Staging was trialed at `4.3.4` and then restored to `4.3.1` to match production.

## 2026-10-13 07:11 UTC — Supplier SKU mapping page and purchase-order invoice upload

1. TODOs completed since the previous main push:
   1. Supplier SKU Mapping: added the page at `/supplier-sku-mapping` with upload, a preview table and status filters, manual product select, include/replace, replace-all-conflicts with before/after, commit confirmation, per-row results, and a read-only alias table. The debug panel summarizes the multipart request and the large preview response. New purchase-order lines copy Supplier SKU and price only when the product's supplier is the purchase-order supplier and the currencies match, with a visible warning otherwise and without overwriting edited values. A draft purchase order defaults its currency to the chosen supplier's default currency. Commit `ef7eab018c694420c90eea6b2fbeaea642301f0a`.
   2. Supplier SKU Mapping: the Matched Woo product column shows the name (parent name for variations), attributes by term name, then id, SKU, and status. The same display is used for ambiguous candidate lists, manual-select options, commit confirmation, and per-row commit results. Commit `691e4554519f863d2d2f048a9cfa289c11d935e2`.
   3. Supplier SKU Mapping: the matched-name test asserts the "Chosen by hand" caption inside the row. Commit `7a81eaa01047e01d3860913057bf8bb79a835b1d`.
   4. Purchase order: added supplier invoice upload on the purchase order editor and kept the returned Drive links in the form so Save does not clear them. Commit `e95f2d6ccc2d38bbd2bf57b63f85aad2a2a42f05`.
2. Git build reference:
   1. Supplier SKU Mapping page: `ef7eab018c694420c90eea6b2fbeaea642301f0a`.
   2. Matched Woo product name: `691e4554519f863d2d2f048a9cfa289c11d935e2`.
   3. Matched-name test assertion: `7a81eaa01047e01d3860913057bf8bb79a835b1d`.
   4. Supplier invoice upload: `e95f2d6ccc2d38bbd2bf57b63f85aad2a2a42f05`.
   5. This section commit is the push that records them.
3. New understandings/learnings:
   1. This main range still previews a supplier catalog from a PDF upload. The Google Sheet preview, guest packing match, and substitution UI are on other local branches and are not in this push.
   2. Supplier SKU and price are copied onto a new purchase-order line only when the product supplier and currency match the purchase order.
   3. Save keeps the Drive links returned by the supplier invoice upload.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. Elementor production stays on core `4.3.1`. Staging was trialed at `4.3.4` and then restored to `4.3.1` to match production.
   4. The print-agent signed release is still open.

## 2026-10-13 07:23 UTC — Packing match, substitution, and supplier catalog sheet

1. TODOs completed since the previous main push:
   1. Packing: group a guest order with the one registered customer that shares its phone or email, using the service `customer_match_key`. Commit `65f004409863c7a0f6d847fa44856d123663e148`.
   2. Packing: substitute an unshipped order line from the packing screen. Commit `e62b97718ae09e3459cf06976068aeb46a191741`.
   3. Supplier SKU Mapping: preview the catalog Google Sheet saved on the supplier. GreenStalk no longer uses a PDF upload. Commit `eb9f228542d0303a913299535535570a89e36d37`.
2. Git build reference:
   1. Guest packing match: `65f004409863c7a0f6d847fa44856d123663e148`.
   2. Packing product substitution: `e62b97718ae09e3459cf06976068aeb46a191741`.
   3. Supplier catalog Google Sheet: `eb9f228542d0303a913299535535570a89e36d37`.
   4. These commits were already deployed before this push, as Cloud Run revision `woo-analytics-app-00239-j9h` from image `eb9f228`.
   5. This section commit is the push that records them.
3. New understandings/learnings:
   1. The deployed sheet tip already contained the guest-match and substitution commits. Merging that tip onto main kept the invoice upload and product-name commits that were already on main.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. Elementor production stays on core `4.3.1`. Staging was trialed at `4.3.4` and then restored to `4.3.1` to match production.
   4. The print-agent signed release is still open.

## 2026-10-13 09:34 UTC — Extra shipping email and held booking

1. TODOs completed since the previous main push:
   1. Packing: email the customer a pending order for extra shipping and hold booking until it is paid. The packing screen shows the GST-inclusive difference and keeps booking disabled until the pending fee order is paid. The email is from shop@naturalyield.com.au through template 5 trigger `additional_shipping`. Resend reuses the unpaid order. A different quote while that order is unpaid is refused. Commit `e3a129bb027477a8ce66101eab0590a5c7fb7210` (2026-10-13 08:53:21 UTC).
   2. Packing: give the reserve packing test recommended parcels so Finalise can enable. This is the deployed app build. Commit `b826bf8ba0c54754f638a69ada472ca1568bce4d` (2026-10-13 09:02:46 UTC).
2. Git build reference:
   1. Inclusive difference and booking held until the pending order is paid: `e3a129bb027477a8ce66101eab0590a5c7fb7210`.
   2. Deployed app build, reserve packing test parcels: `b826bf8ba0c54754f638a69ada472ca1568bce4d`.
   3. This section commit is the push that records them.
3. New understandings/learnings:
   1. No production customer was emailed and no production extra order was created.
   2. Google Doc `1xR5i7x061FvayhgGm0wOawmFidVKpSMIx7OPZ941E14` was not readable, so the Doc body was not compared with the seven tokens.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. Elementor production stays on core `4.3.1`. Staging was trialed at `4.3.4` and then restored to `4.3.1` to match production.
   4. The print-agent signed release is still open.
   5. Gmail history-cursor recovery was blocked and is not finished.
   6. The chat "don't show this again" prompt remains plan only.
   7. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2026-10-21 02:50 UTC — Packing R dialog, cart bundle nest, awaiting-stock

1. TODOs completed since the previous main push:
   1. Packing: move replacement SKU and quantity into an R dialog next to the Woo chip so the packing row is not too wide. Commit `88c884c5cc68186624c0f35e3c8ab9e0b77fbe8c`.
   2. Nest cart bundle children under the parent on Chat Inbox and Carts using the packing-page layout. Share `CartLineItems` plus `nestCartLines` through `CartDetail`. Commit `921186d7ffb860e2c65bc24250e732bb952628cc`.
   3. Cart bundle children indent but stay in original order; nest under the BSF-BDL parent like packing. Match each kit child to its parent cart-item HMAC instead of leaving indented children in capture order. Commit `d2c0408b0a63bc055c3032806de3d87231ff1cd5`.
   4. Packing: show orders when the list request outlasts the poll. Keep one packing list request in flight so a response slower than the 5s poll clears the spinner and renders orders. Commit `2248fc4d34891f6bfa5aacef9dc42a4ccefc81e3`.
   5. Awaiting-stock false positive for already-reduced lines. Packing Awaiting Stock uses remaining vs `reduced_stock` when fulfillment supplies it, so already-reduced out-of-stock lines stay Ready to Pack. Commit `1a8354f1e7f365deca8465db77625bd655aab9da`.
2. Git build reference:
   1. Packing list request outlasts the poll: `2248fc4d34891f6bfa5aacef9dc42a4ccefc81e3`.
   2. Packing R button replace-SKU dialog: `88c884c5cc68186624c0f35e3c8ab9e0b77fbe8c`.
   3. Awaiting Stock remaining vs `reduced_stock`: `1a8354f1e7f365deca8465db77625bd655aab9da`.
   4. Cart/Chat bundle nesting: `921186d7ffb860e2c65bc24250e732bb952628cc`.
   5. Parent HMAC attach for kit children: `d2c0408b0a63bc055c3032806de3d87231ff1cd5`.
   6. This section commit is the push that records them.
3. New understandings/learnings:
   1. Replacement SKU and quantity on the packing row made the row too wide. An R dialog next to the Woo chip is the layout that fits.
   2. Chat Inbox and Carts have to share the packing nest helper. Indent alone leaves kit children in capture order.
   3. Kit children attach to the parent cart-item HMAC, not to the first matching SKU in list order.
   4. A packing list response slower than the 5s poll must not start a second request or the spinner never clears.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. The print-agent signed release is still open.
   4. Gmail history-cursor recovery was blocked and is not finished.
   5. The chat "don't show this again" prompt remains plan only.
   6. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2026-10-26 08:40 UTC — Mapping commit feedback, Auto Order, and PO line sort

1. TODOs completed since the previous main push:
   1. Mapping commit succeeded silently; show in-progress and sticky updated/skipped/failed counts. Keep the two-step confirm, show Committing N rows on both buttons, and pin the server counts above the table so written rows drop out of the commit count. Commit `00ff0ab4f3472be9148404efdcf3467ec00b5f02`.
   2. Cloud Build flake: increase Supplier SKU Mapping commit test timeout to 30s so Auto Order deploy can finish. The 96-row mapping commit test exceeded the default 15s on Cloud Build (16.7s). Commit `29579e5a0813237147cd9d2b88d92d59f2622c70`.
   3. Show pre-ordered and backordered qty on PO lines from reserved pre-orders vs processing stock-wait demand. Commit `7d5c6874183d3566a91aa5e026ae705260376aee`.
   4. Freeze PO line headers. Auto Order sets qty from demand, lead time, cover days, stock, backorders, and pre-orders, and greens qty cells when the recommendation is greater than 0. Commit `acb2eee70673ef3d3e021caf66d9dc4642dfba12`.
   5. Select PO lines and move to top/bottom or sort by Woo SKU; persist sort_order so Sheet/PDF follow after save. Commit `d07171121c58c39c707b24bc4af143c15b727919`.
2. Git build reference:
   1. Mapping commit sticky feedback: `00ff0ab4f3472be9148404efdcf3467ec00b5f02`.
   2. Mapping commit test timeout 30s: `29579e5a0813237147cd9d2b88d92d59f2622c70`.
   3. PO demand columns: `7d5c6874183d3566a91aa5e026ae705260376aee`.
   4. Auto Order and sticky PO headers: `acb2eee70673ef3d3e021caf66d9dc4642dfba12`.
   5. PO line select/move/SKU sort: `d07171121c58c39c707b24bc4af143c15b727919`.
   6. This section commit is the push that records them.
3. New understandings/learnings:
   1. Mapping commit needs sticky updated/skipped/failed counts. A silent success leaves written rows in the commit count.
   2. The 96-row mapping commit test can exceed Cloud Build's default 15s. Only that test timeout was raised to 30s.
   3. Auto Order can recommend qty 0. Green the qty cell only when the recommendation is greater than 0.
   4. Sheet/PDF follow the saved `sort_order`. Move and SKU sort have to persist before export.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. The print-agent signed release is still open.
   4. Gmail history-cursor recovery was blocked and is not finished.
   5. The chat "don't show this again" prompt remains plan only.
   6. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2026-11-04 06:20 UTC — Coupon free ship/email, packing parcels, PO qty filters, IAP reload

1. TODOs completed since the previous main push:
   1. Chat/coupon create can set WooCommerce `free_shipping` and `email_restrictions`; prefill email from chat/customer; staff may override. Commit `bb3f6be78620fcb3453ff24c1caed2ee18f7b1d9` (2026-10-26 21:07:14 UTC).
   2. Allow standalone free-shipping coupons without a product discount amount. Commit `157650667d63a0b3b9968d3c377421ec94c23599` (2026-10-26 21:44:05 UTC).
   3. Coupon dialog did not prefill customer 2011 email and Create stayed disabled. Prefill restriction email from Woo user, billing, identity, and guest sources, and enable Create for free-shipping or a positive amount without requiring email. Commit `d0b31a8b15d4821ff0d875f33b778bd60cd9e6e0` (2026-10-27 03:35:43 UTC).
   4. Partial shipment quotes use the same multi-parcel L W H editor as the full-order path. Commit `986a23d06bbf1444569c3811500f49afe3f9b6a0` (2026-10-27 04:35:15 UTC).
   5. Filter PO edit lines by qty zero, qty positive, or all; display-only, save still includes hidden zeros. Commit `32d33dbac75f7cea7493c7e059e2838818082902` (2026-10-27 05:50:44 UTC).
   6. PO edit line filter can show pre-ordered qty > 0 or backordered qty > 0. Commit `ea701a0c11f10373340202cf248de3bd7e8399ec` (2026-10-27 07:32:32 UTC).
   7. Stale IAP fetch Failed to fetch should reload for Google login instead of looking like a dead inbox API. Commit `e7e4279a72c63f972cf04683ef34a724e098cd0f` (2026-11-04 05:40:11 UTC).
2. Git build reference:
   1. Coupon free-shipping and email restrictions: `bb3f6be78620fcb3453ff24c1caed2ee18f7b1d9`.
   2. Standalone free-shipping coupons: `157650667d63a0b3b9968d3c377421ec94c23599`.
   3. Coupon email prefill and Create enablement: `d0b31a8b15d4821ff0d875f33b778bd60cd9e6e0`.
   4. Packing partial multi-parcel editor: `986a23d06bbf1444569c3811500f49afe3f9b6a0`.
   5. PO qty line filters: `32d33dbac75f7cea7493c7e059e2838818082902`.
   6. PO pre-ordered/backordered qty filters: `ea701a0c11f10373340202cf248de3bd7e8399ec`.
   7. IAP Failed-to-fetch reload: `e7e4279a72c63f972cf04683ef34a724e098cd0f`.
   8. This section commit is the push that records them.
3. New understandings/learnings:
   1. Create stays enabled for free-shipping or a positive amount even when the restriction email is empty.
   2. PO qty filters are display-only. Save still includes hidden zero-qty lines.
   3. A stale IAP `Failed to fetch` is a Google login reload, not a dead inbox API.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. The print-agent signed release is still open.
   4. Gmail history-cursor recovery was blocked and is not finished.
   5. The chat "don't show this again" prompt remains plan only.
   6. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2026-11-12 05:02 UTC — Customers Bans UI and Vitest fix (00257)

1. TODOs completed since the previous main push:
   1. Customers → Bans sub-page UI: Overview/Bans tabs, `/customers/bans` before `:customerId`, CRUD + match preview + soft deactivate via `fetchJson`. Commit `524bca3c05b0b29e51e50ec4c8b3ad6f7a5c8fb9` (2026-11-12 03:34:40 UTC).
   2. Vitest globals fix for `CustomerBansPage.test.tsx` so production Cloud Build `npm test` passes / deploy `00257`. Commit `dfad45269602861df9391e05dd9fec14e4621093` (2026-11-12 03:50:20 UTC).
2. Git build reference:
   1. Customers → Bans UI: `524bca3c05b0b29e51e50ec4c8b3ad6f7a5c8fb9`.
   2. CustomerBansPage Vitest globals fix / deploy `00257`: `dfad45269602861df9391e05dd9fec14e4621093`.
   3. This section commit is the push that records them.
3. New understandings/learnings:
   1. Route `/customers/bans` must be registered before `/customers/:customerId` or the bans page is captured as a customer id.
   2. Production Cloud Build Vitest needs explicit globals imports in `CustomerBansPage.test.tsx`; missing them fails `npm test` even when local runs look fine.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. The print-agent signed release is still open.
   4. Gmail history-cursor recovery was blocked and is not finished.
   5. The chat "don't show this again" prompt remains plan only.
   6. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2026-11-17 04:13 UTC — Create Order from authoritative cart UI

1. TODOs completed since the previous main push:
   1. CRM profile Contact/Billing/Shipping display and WordPress user link. Commits `86d2305`, `76fb065`.
   2. `CreateOrderDialog` on CartDetail (Chat Authoritative WordPress cart + Carts page): line list, create-or-apply coupon, GST-inclusive custom shipping, guest full address, converted-cart confirmation, copy pay link / admin link, auto-insert pay link into chat when opened from Inbox; ApiDebugPanel redacts payment_url. Commit `dd4ff755f40b1ab5c3ad0ac00d7effb76d13f0ae`.
2. Git build reference:
   1. Create Order dialog: `dd4ff755f40b1ab5c3ad0ac00d7effb76d13f0ae`.
   2. This section commit is the push that records them.
3. New understandings/learnings:
   1. Chat pay-link delivery is operator-visible insertion into the existing conversation (same pattern as coupon delivery), not a customer email.
4. Understood next steps (remaining TODOs):
   1. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   2. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   3. The print-agent signed release is still open.
   4. Gmail history-cursor recovery was blocked and is not finished.
   5. The chat "don't show this again" prompt remains plan only.
   6. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2027-01-01 01:35 UTC — SEO Queue, Product Harvester UI, and non-blocking background image sync

1. TODOs completed since the previous main push:
   1. Print Jobs requeue & PDF actions: added `PRINT` requeue and `PDF` buttons on print job rows and enabled `PRINT` across all rows, surfacing backend refusal errors cleanly. Commits `bc14e0e`, `a9ad1ab`.
   2. SEO Queue (`/seo`): added Rank Math + Google Search Console prioritised opportunity backlog, AI proposal generator/review drawer, `Sync Snapshot` button, proposal status badges, and workflow status filtering. Commits `001765b`, `5aff942`, `eaa2f1c`.
   3. Product Harvester (`/product-harvester`): added supplier catalogue sync controls (`Bootstrap Farmer`, `GreenStalk`, `Ladbrooke`), GMC `<500×500px` backlog table with scope/source/status filters, side-by-side current vs candidate (`>=500×500px`) comparison, alternate variant thumbnail picker, supplier search & custom URL extraction drawer, one-click `Open iStock #ID` links, bulk iStock drag-and-drop dropzone, `Approve & Apply`, `Rollback`, and `Refresh GMC Feeds`. Commit `3f5d888` (revision `woo-analytics-app-00269-db7`).
   4. Product Harvester non-blocking background sync: replaced full-table `loadAll()` refreshes on row upload/apply/reject/rollback/drawer selection with a bounded background sync queue (`MAX_CONCURRENT_BACKGROUND_SYNCS = 2`), instant per-row local previews, client-side `<canvas>` downscaling (`<=1800px`, `>=500×500px`, 90% quality) for large studio/iStock originals, in-place row state updates, silent KPI card refreshes, and non-layout-shifting toast notifications. Deployed via guarded `deploy/production-cloudbuild.yaml` to Cloud Run revision `woo-analytics-app-00270-wds` and invalidated CDN cache. Commit `922544c`.
2. Git build reference:
   1. Print jobs requeue & PDF actions: `bc14e0e`, `a9ad1ab`.
   2. SEO Queue UI: `001765b`, `5aff942`, `eaa2f1c`.
   3. Product Harvester UI: `3f5d888`.
   4. Product Harvester background sync & client-side upload resize: `922544c`.
   5. Deployed production frontend revision: `woo-analytics-app-00270-wds`.
   6. This section commit is the push that records them.
3. New understandings/learnings:
   1. Frontend production deployments must always build through `deploy/production-cloudbuild.yaml` rather than `gcloud run deploy --source .` because the `Dockerfile` requires explicit `VITE_ANALYTICS_API_BASE_URL` and `BUILD_GIT_REF` build arguments.
   2. Calling `setLoading(true)` after per-row uploads unmounts `<TableBody>` and resets scroll position; updating row `proposal` state in place from the mutation response while silently refreshing overview KPIs preserves scroll position and keeps sibling rows interactive.
   3. Scaling `>1800px` iStock downloads client-side on an offscreen `<canvas>` reduces upload payloads from ~15–20 MB to ~200–350 KB while guaranteeing Google Merchant Centre `>=500×500px` compliance.
4. Understood next steps (remaining TODOs):
   1. Review and apply remaining supplier proposals and licensed iStock uploads on `/product-harvester`, then trigger `Refresh GMC Feeds`.
   2. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   3. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   4. The print-agent signed release is still open.
   5. Gmail history-cursor recovery was blocked and is not finished.
   6. The chat "don't show this again" prompt remains plan only.
   7. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

## 2027-01-01 07:00 UTC — Rank Math score progress badges & full Proposals list on /seo

1. TODOs completed since the previous main push:
   1. Updated `/seo` (`SeoPage.tsx` & `seoApi.ts`) to display color-coded Rank Math score chips (`>=81` green, `51–80` amber, `<=50` red), `before → after (+gain)` progress badges on applied backlog rows, proposals table rows, and the proposal review drawer (including Dry Run score previews).
   2. Surfaced site-wide `Avg RM Score` and `avg gain` on the top KPI summary card and increased the Proposals tab fetch limit to 500 with authoritative total count.
2. Git build reference:
   1. Recorded in this commit and deployed via `deploy/production-cloudbuild.yaml` to Cloud Run `woo-analytics-app`.

## 2027-01-02 03:25 UTC — Seed & Supplier Sync UI, Default SKU Prefix, Notification Bell & Editable Sync Preferences

1. TODOs completed since the previous main push:
   1. Suppliers Default SKU Prefix (`SuppliersPage.tsx`, `SupplierModal.tsx`, `suppliersApi.ts`): added `Default SKU Prefix` column chips (`BSF`, `GS`, `SD-AL`, `SD-HV`, `SD-SM`, etc.) on `/suppliers` and editable prefix input in the Add/Edit Supplier modal.
   2. Top-bar Pending Proposal Notification Bell (`HarvesterNotificationBell.tsx`, `DashboardLayout.tsx`): added 60-second polling badge in the global app header linking directly to `/product-harvester` when pending seed/supplier proposals await review.
   3. Seed & Supplier Sync Workspace (`SeedHarvesterPanel.tsx`, `ProductHarvesterPage.tsx`, `harvesterApi.ts`):
      - Added top-level tabs on `/product-harvester` for **Seed & Supplier Sync** and **GMC Image Replacements (<500px)**.
      - Added KPI summary cards, active sync-policy summary chips (`Stock/Backorders`, `Price Updates`, `New Pack Sizes`, `SKU Mappings`, `New Products` showing `Auto-Apply` vs `Manual Approval`), `Harvest Suppliers`, `Run Daily Sync Now`, `Send Digest Email`, bulk `Approve & Apply Selected`, proposal type/status/search filters, and detailed proposal review/edit drawer (SKU, title, shipping class, pack variations with weight/dimensions/WSVI group, supplier image preview, Vertex AI short & full HTML descriptions, and Rank Math SEO fields).
      - Added **Sync Preferences & Pricing** configuration modal (`GET/PUT /api/v1/harvester/seed/pricing-config`) allowing operators to toggle automatic vs manual application per update type (`availability`, `price_update` on existing mapped products, `new_variation`, `sku_mapping` + minimum confidence threshold, `new_product`), toggle Vertex AI copy generation and email digests, set a notification email override and default shipping class, and tune Ausallium/Seedmart repack tier multipliers.
2. Git build reference:
   1. Recorded in this commit and deployed via `deploy/production-cloudbuild.yaml` to Cloud Run `woo-analytics-app`.

## 2027-01-02 04:15 UTC — Vertex AI Product Image Studio UI (individual & batch white background + zoom)

1. TODOs completed since the previous main push:
   1. Updated `/product-harvester` (`ProductHarvesterPage.tsx`, `harvesterApi.ts`) with full-catalogue scopes (`All Published Primary Images` and `All Published Primary + Gallery Images` including `>=500px` products), post ID search & WP Edit deep links, client-side pagination (`25/50/100/250`), universal row checkboxes, per-row **AI White BG + Zoom**, batch **Stage AI White BG + Zoom (N)** / **AI Optimise & Apply Immediately (N)** streaming concurrently in the background without page reloads, and **AI Studio Settings** (target square resolution `800–1500px`, subject zoom `%`, candidate vs current source toggle, auto-apply toggle, and custom prompt instructions).
   2. Updated **Seed & Supplier Sync** (`SeedHarvesterPanel.tsx`) with per-proposal **AI White BG + Zoom** on `new_product` proposals and the **Auto-optimise new product supplier images with Vertex AI** switch in **Sync Preferences & Pricing**.
2. Git build reference:
   1. Recorded in this commit and deployed via `deploy/production-cloudbuild.yaml` to Cloud Run `woo-analytics-app`.

## 2027-01-02 05:25 UTC — Revert to Original, Find on iStock & Upload controls across both Harvester tabs

1. TODOs completed since the previous main push:
   1. Added **Revert to Original** across both **Seed & Supplier Sync** (`SeedHarvesterPanel.tsx`, restoring `original_supplier_image_url`) and **GMC Image Replacements & AI Studio** (`ProductHarvesterPage.tsx`, discarding staged drafts or rolling back applied WordPress attachments).
   2. Added **Find on iStock ↗** (`buildIstockSearchUrl` in `harvesterApi.ts`) and direct **Upload Image** controls on both tabs (including inside the Seed Proposal Edit modal and Image Replacement drawer), plus category chips, editable category selector, and `visual_subject_note` warning banners for bulb-onion / non-microgreen supplier varieties.
2. Git build reference:
   1. Recorded in this commit and deployed via `deploy/production-cloudbuild.yaml` to Cloud Run `woo-analytics-app`.

## 2027-01-02 09:25 UTC — SKU mapping PO/RRP pricing basis, dual-listed taxonomy chips & 6-pillar sub-category selector

1. TODOs completed since the previous main push:
   1. Surfaced `[pricing_basis]` provenance (`PO #... ($X/kg)` vs `bulk pack rate ($X/kg)` and `supplier RRP` vs `RRP curve`) on `sku_mapping` proposal rows in `SeedHarvesterPanel.tsx` so operators can verify wholesale cost and RRP curve derivation at a glance. Commit `c49605b` (revision `woo-analytics-app-00277-cjk`).
   2. Added multi-category `Categories: ...` crossover chips on `new_product` proposal rows and expanded the Seed Proposal Edit modal (`SeedHarvesterPanel.tsx`) with all 19 canonical sub-categories across the 6-pillar **Seeds & Bulbs** hierarchy (*Microgreen Seeds*, *Sprouting Seeds*, *Microgreen Seed Mixes*, *Leafy Greens & Salad Seeds*, *Brassica & Cole Crop Seeds*, *Root Vegetable Seeds*, *Fruiting & Vine Vegetable Seeds*, *Pea, Bean & Legume Seeds*, *Culinary Herb Seeds*, *Medicinal & Tea Herb Seeds*, *Onion Bulbs*, *Garlic Bulbs & Cloves*, *Shallot & Leek Bulbs*, *Allium Seeds*, *Edible Flower Seeds*, *Cut & Cottage Flower Seeds*, *Beneficial Insect & Pollinator Mixes*, *Cover Crop & Green Manure Seeds*, *Pasture, Grazing & Forage Seeds*). Commit `9a26420` (Cloud Build `6be5abae-3dc6-48c8-8445-79be79f93f40`, revision `woo-analytics-app-00278-nnp`, CDN cache invalidated).
2. Git build reference:
   1. SKU mapping PO/RRP pricing basis display: `c49605b`.
   2. 6-pillar sub-category selector & dual-listed taxonomy chips: `9a26420`.
   3. Deployed production frontend revision: `woo-analytics-app-00278-nnp`.
   4. This section commit is the push that records them.
3. New understandings/learnings:
   1. Showing `pricing_basis` inline next to `Cost` and `Suggested Retail` makes PO wholesale rates vs proportional bulk-pack fallbacks and direct supplier RRP vs curve-interpolated pack sizes immediately auditable without opening the modal.
4. Understood next steps (remaining TODOs):
   1. Review and approve remaining supplier proposals and licensed iStock uploads on `/product-harvester`.
   2. Decide how PO-20260516-2 should show a folder once its PDF can be placed there.
   3. WPRuby site-count and Labels Pro entitlement for staging is with WPRuby support.
   4. The print-agent signed release is still open.
   5. Gmail history-cursor recovery was blocked and is not finished.
   6. The chat "don't show this again" prompt remains plan only.
   7. Confirm the Additional Shipping Email Google Doc placeholders match the seven mapped tokens before the first real send.

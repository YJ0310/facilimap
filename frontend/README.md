# FaciliMap Frontend (`/frontend`)

Static HTML/CSS/ES-module frontend for **T10 (Frontend & Leaflet Base)**, **T16 (Leaflet Map at FCSIT)**, **T17 (Custom Category Pins)**, **T18 (Live Keyword Search)**, **T19 (Category Filter Chips)**, and **T26 (Facility Detail Modal)**, aligned with the T09 wireframes and T07/T08/T14/T15/T21 specifications.

## Structure
- `index.html` — Semantic app shell (navbar, debounced search bar, dynamic T07 category chips, Leaflet map stage + toolbar + live coordinate readout + pin legend, Facility Detail modal/sheet, mobile bottom sheet & tab bar).
- `css/styles.css` — Responsive stylesheet supporting desktop split layout (`1440px`), 2-column Detail Modal (`720px`), custom SVG category pins, chip count badges, search match highlights, and mobile bottom-anchored sheet (`375px`, zero horizontal overflow, `44px+` touch targets).
- `js/config.js` — Shared `FACILIMAP_CONFIG` (`apiBaseUrl`, FCSIT UM center `[3.1282, 101.6506]`, campus `maxBounds`, OpenStreetMap tile URL & attribution, and T07 categories).
- `js/api.js` — `T14`, `T15`, and `T21` REST client (`buildFacilitiesUrl`, `fetchFacilities`, `buildCategoriesUrl`, `fetchCategories`, `buildFacilityDetailUrl`, `fetchFacilityById`, `sanitizeSearchQuery`).
- `js/filters.js` — Dynamic category filter chips (`renderCategoryChips`, `computeFallbackCategories`) synced with `GET /api/categories` counts, toggle-to-All behavior, and keyboard arrow navigation.
- `js/detailModal.js` — Facility Detail modal/mobile sheet (`createFacilityDetailModal`, `formatVerificationTimestamp`, `buildDirectionsUrl`, `buildReportCountSummary`) wired to `GET /api/facilities/:id`, coordinate copy, Google Maps directions, `?facility=<id>` deep linking, and Report Issue handoff.
- `js/map.js` — Dedicated Leaflet map module (`createCampusMap`): initializes OSM tiles, metric scale bar, FCSIT focus circle & center marker, `facilityLayer` group, `centerOnFcsit()`, and `locateUser()`.
- `js/pins.js` — Custom category pin renderer (`CATEGORY_PIN_REGISTRY`, `createCategoryDivIcon`, `getMarkerAccessibleName`, `highlightKeywordHtml`, `renderFacilityPins`) for `motorcycle_parking`, `water_dispenser`, and `toilet`.
- `js/sampleFacilities.js` — Offline fallback preview FCSIT facility records matching T08 `FACILITY` + `CATEGORY` fields when the backend server is stopped.
- `js/app.js` — Application bootstrap wiring `220ms` debounced live keyword search (`AbortController` cancellation), dynamic category chips, facility detail modal with deep links, view switching, and `window.FaciliMapApp`.

## Run Locally
Start the backend API (`http://localhost:3000/api`) and serve `/frontend` over HTTP:
```bash
cd frontend
npx serve -l 5173
```
Or with Python:
```bash
python -m http.server 5173 --directory frontend
```
Then open `http://localhost:5173`.

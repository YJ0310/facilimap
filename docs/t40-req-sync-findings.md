# T40 · Requirement, Survey & 3D Coordinate Sync Findings

Cross-check of **T11 GPS survey findings** (`docs/t11-fcsit-gps-survey.md`), **T08/T54 migrated data dictionary & SQLite schema** (`docs/master-data-dictionary.md`, `database/schema.sql`, `database/migrate_t54.cjs`), and **T52 3D floor coordinates** (`frontend/3d-floorplan.html`, `frontend/js/floorplan3dData.js`), unblocking **T53** and **T41**.

---

## 1. T08 + T54 Data Dictionary & Schema Reconciliation

| Entity | T08/T54 Schema (`database/schema.sql`) | Backend & Frontend Alignment | Status |
|---|---|---|---|
| `CATEGORY` | `category_id`, `name`, `icon_key` | Matches `docs/facility-categories.md` (`motorcycle_parking`, `water_dispenser`, `toilet`) and `FACILITY_CATEGORIES_3D` in `floorplan3dData.js`. | Synced |
| `FACILITY` | `facility_id`, `category_id`, `name`, `building`, `floor`, `latitude`, `longitude`, `opening_hours`, `status`, `last_verified_at`, `last_verified_by` | T23 adds `last_verified_by`; T28 stamps `last_verified_at` via `POST /api/admin/facilities/:id/verify` only. `T29` adds 5 `FACILITY`-only edge fixtures (`9001–9005`) via `--edge`. | Synced |
| `ISSUE_REPORT` | `report_id`, `reporter_user_id`, `reporter_token_hash`, `facility_id`, `custom_location`, `description`, `reported_lat`, `reported_lng`, `photo_ref`, `status`, `created_at` | `migrate_t54.cjs` migrates legacy `latitude`/`longitude` to `reported_lat`/`reported_lng` and adds `reporter_token_hash` + `custom_location`. `POST /api/reports` accepts `reported_lat`/`reported_lng` or legacy `latitude`/`longitude` and requires `facility_id` or `custom_location`. | Synced (doc updated) |
| `ADMIN_REVIEW_LOG` | `review_id`, `report_id`, `admin_user_id`, `previous_status`, `new_status`, `reviewed_at` | Statuses `pending`, `in_review`, `resolved`, `rejected` (with T35 API aliases `submitted -> pending`, `verified -> in_review`). | Synced |
| `USER` | `user_id`, `role` (`user` / `admin`) | Seeded with `seed-test-user` and `seed-test-admin`. | Synced |

**Frontend T54 follow-up note:** `buildReportPayload` in `frontend/js/api.js` reads `reported_lat ?? latitude` and sends `latitude`/`longitude` without `custom_location`; `backend/src/report-submission.js` accepts both coordinate key pairs, while general campus reports without `facility_id` require `custom_location` on the API.

---

## 2. T11 Survey vs. T52 3D Floor Coordinates (`STATIC_3D_FACILITY_NODES`)

All 14 T12/T13 facilities (`1001–1014`) in `database/seed_facilities.json` map 1:1 to `STATIC_3D_FACILITY_NODES` and `CAMPUS_3D_WAYPOINTS` in `frontend/js/floorplan3dData.js`. Comparing T11/seed GPS coordinates against `planToGps(x, y)` from the T52 evacuation-map 3D layout:

| ID | Seed ID | Floor | T52 3D `(x, y)` | T11/Seed `(lat, lng)` | T52 `planToGps(x, y)` | Offset (m) | Waypoint | Sync Note |
|---:|---|---|---|---|---|---:|---|---|
| `1001` | `t-a1` | `A1` | `(59.25, 21.75)` | `3.1281277, 101.6505407` | `3.128093, 101.650463` | 9.5 | `a1-toilet` | Matches A1 SW Ladies' Toilet (OSM anchor) |
| `1002` | `t-a2` | `A2` | `(59.25, 24.00)` | `3.1285040, 101.6506990` | `3.128125, 101.650471` | 49.2 | `a2-toilet` | **T52 moved A2 Ladies' Toilet to SW wing** (T11 kept pre-T52 provisional pin) |
| `1003` | `t-a3` | `A3` | `(59.00, 23.00)` | `3.1284980, 101.6506360` | `3.128110, 101.650464` | 47.2 | `a3-toilet` | **T52 moved A3 Men's Toilet to SW wing** (T11 kept pre-T52 provisional pin) |
| `1004` | `t-b1` | `B1` | `(28.00, 56.75)` | `3.1285771, 101.6501276` | `3.128552, 101.650197` | 8.2 | `b1-nw-toilet` | Matches B1 North `Men's Toilet` (`B1 M-WC`, OSM anchor) |
| `1005` | `t-b1-central` | `B1` | `(26.25, 49.50)` | `3.1284030, 101.6501170` | `3.128447, 101.650149` | 6.1 | `b1-central-toilet` | Matches B1 Central `Ladies' Toilet` (`B1 L-WC`) |
| `1006` | `t-b2` | `B2` | `(28.50, 56.00)` | `3.1286090, 101.6503340` | `3.128542, 101.650201` | 16.6 | `b2-toilet` | Matches B2 North `Toilet` (`B2 WC`) |
| `1007` | `t-b3` | `B3` | `(32.75, 60.00)` | `3.1285810, 101.6503270` | `3.128603, 101.650269` | 6.9 | `b3-toilet` | Matches B3 North `Toilet` (`B3 WC`) |
| `1008` | `w-a1` | `A1` | `(67.00, 22.50)` | `3.1281614, 101.6504877` | `3.128112, 101.650563` | 10.0 | `a1-water` | Matches A1 Front Corridor / Main Entrance (OSM anchor) |
| `1009` | `mp-a-back` | `OUTDOOR` | `(52.50, 65.50)` | `3.1286980, 101.6504720` | `3.128703, 101.650536` | 7.1 | `out-moto-back` | Matches North Courtyard / Back Parking (Street View anchor) |
| `1010` | `w-a2` | `A2` | `(66.25, 25.50)` | `3.1284380, 101.6506580` | `3.128154, 101.650564` | 33.3 | `a2-water` | **T52 moved A2 dispenser to Foyer/SW corridor** |
| `1011` | `w-a3` | `A3` | `(64.50, 25.00)` | `3.1284330, 101.6506080` | `3.128145, 101.650540` | 32.9 | `a3-water` | **T52 moved A3 dispenser to Foyer/SW corridor** |
| `1012` | `w-b1` | `B1` | `(30.25, 40.50)` | `3.1283500, 101.6502190` | `3.128325, 101.650167` | 6.4 | `b1-water` | Matches B1 central corridor / Pondok area |
| `1013` | `w-b2` | `B2` | `(24.50, 50.00)` | `3.1284390, 101.6501320` | `3.128452, 101.650129` | 1.5 | `b2-water` | Matches B2 central corridor near Student Lounge |
| `1014` | `w-b3` | `B3` | `(28.50, 55.00)` | `3.1285810, 101.6502800` | `3.128528, 101.650197` | 11.0 | `b3-water` | Matches B3 corridor outside SL2 / Toilet |

---

## 3. Additional Survey & Seed Observations

1. **Preserving Baseline Seed IDs & GPS:** `database/seed_facilities.json` keeps T11 coordinates until field verification so T13/T14/T22/T45 baseline tests remain stable, while `mergeLiveFacilityStatuses()` links live DB records to T52 3D coordinates by `facility_id`.
2. **Opening Hours Default:** `database/seed_facilities.json` keeps `opening_hours: null` for all 13 indoor facilities (per T11, pending field confirmation), whereas `floorplan3dData.js` supplies `'08:00 - 22:00'` as a static fallback in the 3D panel.
3. **B1 Lab & Landmark Naming:** T11's `MM4` landmark does not appear on the T52 evacuation-map `B1` floor (which uses `MM3`, `MM5`, and `MM6`).
4. **T29 Edge Fixtures (`9001–9005`):** Stored separately in `database/seed_edge_facilities.json` (`--edge`) for admin/filter edge testing; intentionally excluded from `STATIC_3D_FACILITY_NODES` (`1001–1014`).

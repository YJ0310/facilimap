# T08 · FaciliMap Master Data Dictionary

## DFD-to-SQLite mapping

| DFD data store | SQLite tables | Data represented |
| --- | --- | --- |
| D1 · Facilities | `FACILITY`, `CATEGORY` | Campus facility records and the shared categories used for map pins and filters. |
| D2 · Issue Reports | `ISSUE_REPORT`, `ADMIN_REVIEW_LOG` | Submitted issues, their current status, and the history of administrator review actions. |
| D3 · Users & Admins | `USER` | User identities and role information used to distinguish regular users from administrators. |

## Table and field definitions

The table names follow the repository README. The field names below are proposed logical names for the T05 schema. Match physical column names, SQL types, and constraints to the schema when it lands.

| Table | Proposed fields | Meaning |
| --- | --- | --- |
| `CATEGORY` | `category_id`, `name`, `icon_key` | Category identifier, display name, and marker lookup key. T07 defines Motorcycle Parking, Water Dispenser, and Toilet. |
| `FACILITY` | `facility_id`, `category_id`, `name`, `building`, `floor`, `latitude`, `longitude`, `opening_hours`, `status`, `last_verified_at`, `last_verified_by` (T23) | Facility identifier, category, display name, location and coordinates, hours, operational status, and the most recent verification time and admin actor. |
| `ISSUE_REPORT` | `report_id`, `reporter_user_id`, `reporter_token_hash` (T54), `facility_id`, `custom_location` (T54), `description`, `reported_lat` (T54), `reported_lng` (T54), `photo_ref`, `status`, `created_at` | Report identifier, legacy user or SHA-256 anonymous reporter token hash (XOR `CHECK`), linked facility or free-text `custom_location`, issue details, submitted pin coordinates, optional private photo reference, current status, and submission time. |
| `ADMIN_REVIEW_LOG` | `review_id`, `report_id`, `admin_user_id`, `previous_status`, `new_status`, `reviewed_at` | One review event, including the report reviewed, the reviewing administrator, the status change, and its timestamp. |
| `USER` | `user_id`, `role` | Stable account identifier and the role used to distinguish regular users from administrators. |

## Relationships

- Each facility belongs to one category. A category can be used by multiple facilities.
- T23 adds a nullable verifier reference from FACILITY to USER for the dedicated admin verify action. Existing verified timestamps can have an unknown actor.
- A report belongs to its submitting user and can reference a facility where applicable.
- Each review event references one report and one administrator from `USER`. A report can have multiple review events. `ISSUE_REPORT` holds the current status and `ADMIN_REVIEW_LOG` records the changes.

## T54 report migration reconciliation (Synced in T40)

`database/schema.sql`, `database/migrate_t54.cjs`, `backend/src/report-submission.js`, `backend/src/my-reports.js`, and `backend/src/admin-reports.js` now implement the T54 report model on `dev`:

| Concern | Physical schema (`database/schema.sql`) | API & Frontend Alignment |
| --- | --- | --- |
| Anonymous reporter | `reporter_user_id` (nullable `USER` FK) and `reporter_token_hash` (nullable 64-char lowercase hex SHA-256) with XOR `CHECK`. | `POST /api/reports` hashes `X-Reporter-Token` via `hashReporterToken()` and stores only `reporter_token_hash`; `GET /api/reports/my` scopes by token hash. |
| Linked facility vs general report | `facility_id` is a nullable `FACILITY` FK (`ON DELETE RESTRICT`). | `parseReportInput()` requires either a valid `facility_id` or non-empty `custom_location` (`1–200` chars). |
| Free-text location | `custom_location` (`TEXT`, nullable). | Supported by `POST /api/reports`, `GET /api/reports/my`, and `GET /api/admin/reports`; legacy pre-T54 rows migrate with `custom_location = NULL`. |
| Reported coordinates | `reported_lat` and `reported_lng` (`REAL`, range-checked). | `POST /api/reports` accepts `reported_lat`/`reported_lng` (preferred) or legacy `latitude`/`longitude`; `GET /api/admin/reports` exposes `reported_lat`/`reported_lng` (and legacy aliases `latitude`/`longitude`). |
| Report status & review history | `status` in `ISSUE_REPORT` and `previous_status`/`new_status` in `ADMIN_REVIEW_LOG` use `pending`, `in_review`, `resolved`, `rejected`. | T35 (`report-status.js`) and T34 (`admin-reports.js`) map API aliases `submitted -> pending` and `verified -> in_review` while retaining all existing review logs across `migrate_t54.cjs`. |

The D2 mapping remains `ISSUE_REPORT` and `ADMIN_REVIEW_LOG`. `database/migrate_t54.cjs` preserves all report IDs, photo references, coordinates, statuses, and `ADMIN_REVIEW_LOG` foreign keys. See [T40 Requirement & Survey Sync](t40-req-sync-findings.md) for the full T11 + T54 + T52 reconciliation.

## Sources

- Spirit Systems, *WIA2006 Task for Week 6*, “Diagram 0 DFD (Data Flow Diagram Level 0)”
- [FaciliMap README](https://github.com/YJ0310/facilimap#3-database-setup-database), database setup
- [T07 facility categories](https://github.com/YJ0310/facilimap/pull/1), category labels and icon keys

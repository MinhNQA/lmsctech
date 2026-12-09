# System Design Document (SDD) — LMS CTech (v0.1)

## 1. System Overview & Architecture Goals
* **Product Name:** LMS CTech
* **Baseline Specification:** `lmsctech.docx` (Business Requirements Specification v0.1 — Blended Learning LMS)
* **Technology Stack:**
  * **Frontend:** Next.js (React, TypeScript, Tailwind CSS), responsive Vietnamese UI modeled after `https://lms.ptit.edu.vn/auth/login`
  * **Backend:** NestJS (TypeScript, `@nestjs/mongoose`, `@nestjs/throttler`, `class-validator`)
  * **Database:** MongoDB (with runtime ON/OFF toggle) + Browser `localStorage` fallback/hybrid mode
* **Runtime Mode & Demo Control:**
  * **Mode 1 (`backend+frontend+db`):** Full persistence via NestJS REST API and MongoDB.
  * **Mode 2 (`frontend-localstorage+backend`):** Client-side persistence in `localStorage` paired with NestJS backend endpoints for authentication, server-authoritative timers/scoring, and file/export handling—allowing the demo to run seamlessly even when MongoDB is toggled **OFF**.

---

## 2. Use Cases (`lmsctech.docx` v0.1 Scope)

The system implements `UC01–UC17` across five roles (**Sinh viên**, **Giảng viên**, **NV Quản lý nội dung**, **NV Giáo vụ**, **Admin**) using school-provisioned accounts (no self-registration):

### 2.1. Identity & Access Management
* **`UC01` — Login / Logout:** Generic error message on invalid credentials (no field enumeration), temporary login lockout after 5 consecutive failed attempts, and active session protection so idle timeouts do not interrupt an active quiz attempt.
* **`UC02` — Profile & Password Management:** Update contact details and change password with policy validation.
* **`UC03` — Account & RBAC Management (Admin):** Create, edit, activate/deactivate, reset passwords, assign roles, and bulk-import accounts; blocks deactivating oneself or the last active Admin; writes `AuditLog`.

### 2.2. Courses & Learning Materials
* **`UC04` — Course & Core Material Management (NV Quản lý nội dung):** Build hierarchy (`Khóa học → Chương → Bài học → Video/Tài liệu`), upload or link videos/files, reorder content, and warn before deleting items already viewed/downloaded.
* **`UC06` — Video & Material Consumption (Sinh viên):** Watch course videos with interval-based progress tracking and download materials. Unlocks chapter quizzes only after watching **$\ge 80\%$** of total chapter video duration (unique segments only; skipping does not count; chapters without videos bypass the gate).
* **`UC07` — Class Supplementary Materials (Giảng viên):** Upload class-specific files (PDF, Slide, Word) up to **500MB per class**.

### 2.3. Quizzes (Direct Authoring — No Question Bank in v0.1)
* **`UC08` — Create & Publish Quiz (Giảng viên):** Author questions directly (manual entry or Excel/CSV import), configure duration, open/close schedule, shuffle options, and attempt count (integer $\ge 1$, default `1`, or unlimited; increase-only after publish). Supports duplicating quizzes and granting extra attempts to individual students. Once attempts exist, questions cannot be added/removed—only answer keys can be corrected with automatic regrading and `AuditLog`.
* **`UC09` — Take Quiz (Sinh viên):** Server-authoritative countdown timer and debounced auto-save. Switching tabs or disconnecting does **not** warn, lock, auto-submit, or consume an extra attempt. Reconnecting resumes saved answers and remaining server time; saved answers auto-submit when time expires or the quiz closes.
* **`UC10` — View Quiz Results (Sinh viên):** View all attempts, individual attempt scores, highest official score, and answer explanations (when allowed by the lecturer).

### 2.4. Assignments, Grading & Progress Tracking
* **`UC11` — Create Assignment (Giảng viên):** Create assignments with title, description, attachments, open time, and strict deadline (v0.1 locks at deadline with no late-submission window).
* **`UC12` — Submit Assignment (Sinh viên):** Single submission per assignment (up to **50MB** in Word, Excel, Zip, or PDF). Transitions status (`Chưa nộp → Đã nộp → Chờ chấm → Đã có điểm`).
* **`UC13` — Grade, Publish & Edit Scores (Giảng viên):** Grade submissions (`0–10`) with comments, mark non-submissions as `0` or `Vắng`, and publish individually or in bulk. After publishing, up to 2 edits require no reason; from the **3rd edit onward**, a reason is mandatory and logged in `AuditLog`.
* **`UC14` — Personal Progress Dashboard (Sinh viên):** View per-course video `%` by chapter, highest quiz scores, assignment scores, pending items, and provisional average score.
* **`UC15` — Class Progress Monitoring (Giảng viên):** Filter/sort student progress table, inspect individual students, and view score distributions.

### 2.5. Class Closure & System Audit
* **`UC16` — Close Class & Export Grade Sheet (NV Giáo vụ):** Validates that all students have complete, published component scores or `Vắng` statuses, locks the class to read-only, and exports the final grade sheet to Excel (optional PDF).
* **`UC17` — Search Audit Logs (Admin):** Filter and inspect read-only `AuditLog` entries by time range, actor, and action type.

---

## 3. Sequence Diagrams

### 3.1. Reconnect-Safe Quiz Attempt & Auto-Save (`UC09`)

```text
Student (Next.js)        NestJS API (Guards + QuizSvc)       MongoDB / Memory-LS Store
      |                             |                                |
      |-- POST /quizzes/:id/start -->|                                |
      |                             |-- Verify >=80% video & turns ->|
      |                             |-- Create attempt (server endsAt)|
      |<-- 201 {attemptId, endsAt} -|                                |
      |                             |                                |
      |-- PATCH /attempts/:id/ans ->|                                |
      |                             |-- Upsert saved answers -------->|
      |<-- 200 {savedAt, status} ---|                                |
      |                             |                                |
      |   [Tab switch / Disconnect] |                                |
      |   (No lock / No extra turn) |                                |
      |                             |                                |
      |-- GET /attempts/:id/resume->|                                |
      |                             |-- Calc remaining = endsAt - now|
      |<-- 200 {answers, remaining} |                                |
      |                             |                                |
      |-- POST /attempts/:id/submit | (or Scheduler on expiry)       |
      |                             |-- Grade (0-10) & max score --->|
      |<-- 200 {score, bestScore} --|                                |
```

### 3.2. Demo Mode Seed, MongoDB ON/OFF Toggle & Mode Switch

```text
Admin / Tester (Next.js)     NestJS API (SystemDemoCtrl)      MongoDB (Mongoose)     LocalStorage / Fallback
      |                             |                                |                          |
      |-- PATCH /system/config ---->|                                |                          |
      |   {dbEnabled, runtimeMode}  |                                |                          |
      |                             |-- Connect / Disconnect DB ---->|                          |
      |                             |<-- Connection Status ----------|                          |
      |<-- 200 {activeConfig} ------|                                |                          |
      |                             |                                |                          |
      |-- POST /demo/seed --------->|                                |                          |
      |                             |-- Seed deterministic v0.1 data>| (if dbEnabled = true)    |
      |                             |                                |-- Return seed snapshot ->|
      |<-- 200 {seedPayload} -------|                                |                          |
```

---

## 4. Tech Stack per Module & NestJS Controllers

### 4.1. Frontend Modules (`Next.js` + `React` + `TypeScript`)
| Module | Screens | Technologies & Responsibilities |
| :--- | :--- | :--- |
| **Auth & Portal Shell** | `SCR-01`, `SCR-02` | Next.js App Router, PTIT-inspired login UI, role-aware sidebar/header, demo role quick-login bar, account lockout alerts |
| **Storage & Mode Adapter** | Global | Repository pattern switching transparently between `backend+frontend+db` (REST API) and `frontend-localstorage+backend` (`localStorage` + backend sync/timers) |
| **Course & Video Player** | `SCR-04`, `SCR-06`, `SCR-07`, `SCR-08` | Course tree navigation, HTML5/HLS video player with watched-interval merging (`BR-03`), supplementary file manager (`500MB` cap) |
| **Quiz Builder & Runner** | `SCR-09`, `SCR-10`, `SCR-11`, `SCR-12` | Direct quiz editor, CSV/Excel parser, preview mode, server-synced countdown timer, auto-save indicator, reconnect recovery |
| **Assignments & Grading** | `SCR-13`, `SCR-14`, `SCR-15` | Assignment publisher, single-file uploader (`50MB` max), centralized grading grid, `Vắng` toggle, 3rd-edit reason modal |
| **Dashboards, Closure & Audit** | `SCR-03`, `SCR-05`, `SCR-16`–`SCR-19` | Student/lecturer progress charts, class-close prerequisite checklist, Excel export trigger, read-only audit log table |

### 4.2. Backend Modules (`NestJS` + `TypeScript`)
* **`SystemDemoModule`:** Controls live MongoDB connection toggling (`dbEnabled`), runtime mode reporting (`runtimeMode`), and deterministic demo dataset seeding/resetting.
* **`AuthRbacModule`:** JWT authentication, salted password hashing (`Argon2id`/`bcrypt`), consecutive failure tracking (lockout at 5 attempts), and `@Roles()` authorization guards.
* **`CoursesMediaModule`:** Course/chapter/lesson hierarchy, unique video-segment progress calculation, supplementary storage quota enforcement (`500MB`/class), and file upload validation (`50MB`/submission).
* **`AssessmentsModule`:** Direct quiz creation/import, extra-attempt grants, server-authoritative timers, auto-save/resume/auto-submit, assignment deadlines, and audited score edits.
* **`AnalyticsAuditModule`:** Progress aggregation queries, class-closure gatekeeper (`BR-24`), Excel gradebook generator, and append-only `AuditLog` service.

### 4.3. NestJS Controllers & Endpoints
| Controller | Key Routes | Responsibility |
| :--- | :--- | :--- |
| `AuthController` | `POST /auth/login`, `POST /auth/logout`, `PATCH /auth/password`, `GET/PATCH /users/me` | Authentication, lockout enforcement, profile & password updates (`UC01–UC02`) |
| `UsersController` | `GET/POST /users`, `PATCH /users/:id`, `POST /users/import` | Admin account CRUD, RBAC role assignment, bulk import (`UC03`) |
| `CoursesController` | `GET/POST /courses`, `POST /courses/:id/chapters`, `POST /lessons/:id/media`, `POST /classes/:id/materials` | Course hierarchy, core media, and `500MB` class supplements (`UC04`, `UC07`) |
| `ClassesController` | `GET/POST /classes`, `POST /classes/:id/enroll-import`, `POST /classes/:id/close`, `GET /classes/:id/grades/export` | Class creation, student import, class closing & Excel export (`UC05`, `UC16`) |
| `ProgressController` | `POST /videos/:id/progress`, `GET /progress/me`, `GET /classes/:id/progress` | Segmented video tracking (`>=80%` gate) & personal/class dashboards (`UC06`, `UC14–UC15`) |
| `QuizzesController` | `GET/POST /quizzes`, `POST /quizzes/import`, `POST /quizzes/:id/grant-attempt`, `POST /quizzes/:id/start`, `PATCH /attempts/:id/answers`, `POST /attempts/:id/submit`, `GET /attempts/:id/result` | Quiz authoring/import, extra attempt grants, server timer, auto-save & scoring (`UC08–UC10`) |
| `AssignmentsController` | `GET/POST /assignments`, `POST /assignments/:id/submit`, `PATCH /submissions/:id/grade` | Assignment creation, single submission, grading & audited regrading (`UC11–UC13`) |
| `AuditController` | `GET /audit-logs` | Read-only querying of sensitive `AuditLog` records (`UC17`) |
| `SystemDemoController` | `GET /system/state`, `PATCH /system/config`, `POST /demo/seed`, `POST /demo/reset` | MongoDB ON/OFF toggle, runtime mode switching, and demo data seeding/control |

---

## 5. Full-Stack Data Flow (Frontend $\rightarrow$ Backend $\rightarrow$ MongoDB)

### 5.1. Dual-Mode & MongoDB Toggle Architecture
1. **Frontend (`Next.js`):** Displays a control bar badge showing `DB: ON/OFF` and `Mode: DB+FE+BE | LocalStorage+BE`. All UI views call a single repository interface (`IDataProvider`).
2. **Backend (`NestJS`):** `SystemDemoService` manages the active runtime flags (`dbEnabled`, `runtimeMode`). When `dbEnabled` is toggled `OFF`, Mongoose disconnects cleanly and the backend routes requests through an in-memory/stateless adapter while returning state payloads that the frontend mirrors in `localStorage` (`lms_ctech_v01_*`).
3. **MongoDB Collections (when `dbEnabled = true`):**
   * `users` (unique indexes on `username`, `email`)
   * `courses` (embedded or referenced `chapters` and `lessons`)
   * `classes` & `enrollments` (unique compound index `{ classId, studentId }`)
   * `video_progress` (stores merged watched intervals `[[startSec, endSec]]` and computed `percent`)
   * `quizzes` & `quiz_attempts` (stores `serverEndsAt`, `answers`, `score`, `bestScore`, `status: 'DangLam' | 'DaNop'`)
   * `assignments` & `submissions` (stores `fileUrl`, `submittedAt`, `score`, `status`, `editCount`)
   * `audit_logs` (immutable append-only records with `{ actorId, action, targetType, targetId, oldValue, newValue, reason, ip, createdAt }`)

---

## 6. Security & Anti-Abuse Architecture

### 6.1. Preventing Assessment & Progress Cheating (Aligned with v0.1 Rules)
* **Hidden Answer Keys (`NFR-SEC-05`):** Correct option flags (`isCorrect`) and explanations are stripped from all `QuizzesController` responses while an attempt is in `DangLam` status.
* **Server-Authoritative Timers (`BR-15`, `BR-16`):** Quiz expiration (`endsAt`) is calculated and enforced exclusively on the NestJS server. A background scheduler / lazy expiration check auto-submits saved answers once `now >= endsAt` or `now >= quiz.closeAt`.
* **Segment-Based Video Verification (`BR-03`):** The server merges watched timestamp intervals (`[start, end]`) rather than trusting client-sent percentages, ensuring fast-forwarding does not unlock the `80%` quiz gate and rewatching does not double-count.
* **Non-Punitive Reconnect Design (`BR-13`, `NFR-SEC-04`):** Tab switches and network drops never lock or auto-submit a quiz, and JWT/session refresh rules prevent mid-exam logouts.

### 6.2. API Hardening, RBAC & Rate Limiting
* **Server-Side RBAC & Ownership Checks (`NFR-SEC-02`):** Every endpoint applies `JwtAuthGuard` and `RolesGuard`, followed by resource-ownership checks (students only access enrolled classes and their own attempts/submissions; lecturers only modify assigned classes; closed classes reject all write operations).
* **Input & File Validation (`NFR-SEC-06`):** Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) rejects unexpected fields. File uploads enforce MIME/extension allowlists (`Word`, `Excel`, `Zip`, `PDF`), `50MB` per-submission limits, and `500MB` per-class supplementary quotas.
* **Authentication Protection (`NFR-SEC-01`, `NFR-SEC-04`):** Passwords use salted hashing (`Argon2id`/`bcrypt`), login errors are generic, and 5 consecutive failed logins trigger a temporary account lock.
* **Rate Limiting (`@nestjs/throttler`):**
  * **Strict Auth Tier:** Tight rate limits on `POST /auth/login` and `PATCH /auth/password` (e.g., 5–10 requests/minute per IP/account) to prevent brute-force attacks.
  * **Standard API Tier:** Global throttling across read/write routes to prevent scraping and API flooding, with idempotent keys on quiz answer saves and submissions (`NFR-REL-05`).
* **Immutable Audit Trail (`NFR-SEC-07`, `BR-30`):** `AuditController` exposes `GET` routes only—no update or delete endpoints exist for `audit_logs`.
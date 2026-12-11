# Backend changes required

**For:** the backend team (`MLZ-School-Backend`)
**Date:** 11 December 2026
**Based on:** the client's review `docs/VERIFICATION_AND_CHANGE_REPORT.pdf` (6 Dec 2026), the current website scope, and a read-only check of backend `master` at `71ce069`.

The frontend has already done everything today's API allows (branch `revert-old-ui`). Every item below needs a change on the server. Each one lists what the code does today (with `file:line` from `src/`), the change to make, and what the frontend will do once it lands. Client item numbers refer to the PDF, for example "Super Admin 2".

**Priority**
- **P0:** security or data exposure; fix before the next release.
- **P1:** a client requirement that is blocked without it.
- **P2:** correctness or a clean-up the client will notice.

---

## 1. Security (P0)

### 1.1 Passwords are stored and returned in plain text
- **Storage:** `User.password` is stored in plain text (`prisma/schema.prisma:20`). Commit `2feab2c` deleted `password.util.ts` and the backfill script. Plain-text passwords are now written by:
  - `super-admin.service.ts:281` (addUser)
  - `principal.service.ts:854` (createStudent)
  - `auth.service.ts:141` (resetPassword)
  - `super-admin.service.ts:665` (changeUserPassword)
  - `prisma/seed.ts:154`
- **Login:** `auth.service.ts:25-27` compares with `===` unless the value starts with `$2`.
- **Exposure in responses:**
  - `GET /principal/classrooms/:id/students` returns each student's `password` (`principal.service.ts:941, 982`).
  - `GET /super-admin/users` returns `password` for every role (`super-admin.service.ts:101-122` and the mappers at `:152/171/190/208/230`).
- **Admin reset is blocked:** `changeUserPassword` requires `currentPassword === stored` (`super-admin.service.ts:659`, `ChangePasswordDto` `dto.ts:100-103`). The admin must know the old password, and any account that already has a bcrypt hash can never be reset.

**Change:**
1. Restore hashing (bcrypt) on every write.
2. On login, re-hash any remaining plain value after a successful match.
3. Run a one-off backfill.
4. Remove `password` from every select.
5. Super Admin reset: make `currentPassword` optional for SUPER_ADMIN (set a new password, or email a reset link).

**Frontend after:** remove the masked-password column and reveal from Super Admin → Users. It exists only because of `25db4ac`; the Principal views no longer show passwords. Change-password will then send only the new password.

### 1.2 Live SMTP credential committed to the repo
`.env.example` (tracked; last changed in `de7e286`) contains the real Gmail app password; it matches the local `.env`.

**Change:**
1. Revoke and rotate that app password now.
2. Put a placeholder in `.env.example`.
3. Consider removing it from git history.
4. Keep real values only in the deployment environment (Render).

### 1.3 Non-teaching staff are real Accounts-portal logins
Super Admin 3. Creating a `STAFF` user creates a `User` with role **ACCOUNTANT** plus a `Staff` row (`super-admin.service.ts:281, :402`). `CreateUserDto` requires an email and password for every role (`dto.ts:66-71`). Login is refused only when the user has a Staff row and no Accountant row (`auth.service.ts:62-64`), so one code path decides whether a staff member can sign into Accounts.

**Change:**
- Store non-teaching staff with no login: no `User` row (make `Staff.userId` optional), or a dedicated STAFF role that `auth` always refuses.
- For staff, email is optional and there is no password.
- Fix the side bug: `updateUser` on a staff member falls into the ACCOUNTANT branch and `accountant.update` throws, so editing staff returns a 500 (`super-admin.service.ts:583-610`).
- `GET /operations/user-by-role?role=ACCOUNTANT` can return a staff user (`operations.service.ts:82-87`). Filter it with `accountant: { isNot: null }`.

**Frontend today:** "Add Non-Teaching Staff" is a separate form with no credential fields. Because the DTO demands a password, the page sends a long random one that is never shown.
**Frontend after:** stop sending email and password for staff.

### 1.4 Self-edit endpoints are open (and accept privileged fields)
Principal 10, Teacher 8, Principal 11. The UI no longer offers self-editing, but the API still does, with no DTO validation (bodies are plain TS types):

| Endpoint | What it lets the caller change | Where |
|---|---|---|
| `PATCH /principal/update-profile` | salary, status, email. It also writes `designation`/`department`, which the Principal model lacks, so it throws. | `principal.controller.ts:31`, `principal.service.ts:54-111` |
| `PATCH /teacher/update-profile` | employeeId, salary, status, joiningDate, email | `teacher.service.ts:193-257` (`:231-242`) |
| `PATCH /student/update-profile` | fullName, address, contacts, email | `student.service.ts:750-782` |
| `POST /upload/profile-image` | the caller's own photo, for any role | `upload.controller.ts:19-88` |

**Change:**
- Remove these routes for PRINCIPAL, TEACHER and STUDENT, or restrict them to SUPER_ADMIN.
- Block self-upload for those roles.
- Add DTO classes with `class-validator` to the routes that remain.

### 1.5 Anyone can message anyone
`POST /operations/message` checks only that the receiver exists and is active (`operations.service.ts:241-278`). There is no rate limit (no throttler in the app). A student can message any `userId`, although the client allows students to write only to their teachers and the principal.

**Change:**
- Enforce receiver scope per role. A student may write to their classroom's teachers and an active principal; office staff are read-only for students.
- Add a throttler.

### 1.6 Minor: role matching by substring
`roles.guard.ts:18` uses `includes`, so a required role `ADMIN` is satisfied by `SUPER_ADMIN`. Compare exact values.

---

## 2. Super Admin

| # | Client item | Today | Change | Pri |
|---|---|---|---|---|
| 2.1 | Super Admin 2: delete profiles | `DELETE /super-admin/users/:userId` only sets `isActive=false` (`super-admin.service.ts:643-651`). | Product decision (11 Dec): **keep deactivation as "Delete"**. No change now. If a hard delete is wanted later, define what happens to payments, marks, messages and attendance first. | – |
| 2.2 | Super Admin 4: newest accounts first | Every list is ordered `fullName asc` and doesn't return `createdAt` (`super-admin.service.ts:102-121`). Only `User` has `createdAt` (`schema.prisma:23`). | Select `user.createdAt`, return it, and order by `user: { createdAt: 'desc' }` for every tab. **Frontend after:** drop its fallback sort. | P1 |
| 2.3 | Super Admin 5: email delivery | No email is sent on any user creation. SMTP is used only by forgot-password (`auth.service.ts:18, 108-123`). The transporter is hard-coded to `service: 'gmail'` (`smtp.util.ts:20`), so `SMTP_HOST/PORT/FROM` are ignored. Send errors are swallowed while the API still reports "sent" (`auth.service.ts:117-122`). Unknown emails get a 404, which reveals which addresses exist. | Add a mail service that honours `SMTP_*`. Portal users (teachers, administrative staff, students) get account-creation mail with credentials or a set-password link, from `addUser` and `principal.createStudent`. Non-teaching staff get a **welcome-only** mail with no ID or password. Log or return failures. Answer forgot-password the same way whether or not the email exists. | P1 |
| 2.4 | Super Admin 6: profile images for users | No way to set another user's photo. `PATCH users/:userId` has no `profileImage`, and `GET users` doesn't return it. | Add `POST /super-admin/users/:userId/profile-image` (or `profileImage` on the PATCH) and return `profileImage` in `GET users`. **Frontend after:** add the upload control to User Management. | P1 |
| 2.5 | Super Admin 1: dashboard data accuracy | `dashboard-kpis` (`super-admin.service.ts:55-82`): totals include inactive users; `administrativeStaff` counts accountants only; `activeNotices` counts all notices; `monthlyRevenue` sums the **last 30 payments of any status** (including PENDING/FAILED); `pendingAdmissions` counts students with this year's `admissionYear` (there's no approval step). | Count active users only. Administrative staff = principals + accountants. Rename `activeNotices` or add an expiry. Drop `monthlyRevenue`: the dashboard now uses this month's income from `GET /accounts/balance`, which the product owner confirmed is the right figure. Rename `pendingAdmissions` to `admissionsThisYear`, or define a real pending state. **Frontend today:** labels every figure honestly and takes administrative staff from the user list. | P2 |
| 2.6 | Super Admin 10: database cleanup | Nothing exists. | **Needs the client's original specification.** Don't invent retention or deletion rules. | spec |

---

## 3. Principal

| # | Client item | Today | Change | Pri |
|---|---|---|---|---|
| 3.1 | Principal 1 and 3: create classroom | `name` is required (`dto.ts:26-28`). `classType` is optional and defaults to SECONDARY (`dto.ts:43-47`, `principal.service.ts:761`). There's no uniqueness check (`:759-762`) and no `@@unique` on `Classroom` (`schema.prisma:282-305`). `classType` drives primary grades vs secondary marks and the report-card template (`teacher.service.ts:683`, `report-card-svg.ts:337`). | Add `@@unique([grade, section])` plus a case-insensitive pre-check that returns **409** "Class 7 - Section E already exists". Derive `classType` from the grade on the server (Nursery–Class 5 PRIMARY, 6–12 SECONDARY). Build `name` from grade and section. Add `description String?`, shown as "Class 7 - Section E (Science Section)". **Frontend today:** sends the generated name and the derived class type, and blocks duplicates it can see. | P1 |
| 3.2 | Principal 2: classroom ordering | `grade` is a String sorted alphabetically (`principal.service.ts:707`, `operations.service.ts:440`). That puts "10" before "2" and Nursery/LKG/UKG after "12". | Add a numeric `gradeOrder` (Nursery −3, LKG −2, UKG −1, 1…12) and order by `gradeOrder, section` everywhere classrooms are listed. **Frontend today:** sorts on the client. | P2 |
| 3.3 | Principal 4: subjects and teachers | One teacher can already teach several subjects in a class (`TeacherSubject @@unique([teacherId, subjectId])`, `schema.prisma:429`). `addSubjectWithTeacher` checks only that the Teacher row exists, not `isActive` (`principal.service.ts:545-550`). `updateSubject` replaces all of a subject's teachers with one (`:580-589`). Every subject route is PRINCIPAL-only (`principal.controller.ts:376-415`). | Reject inactive teachers and any user whose role isn't TEACHER, so a principal can never be a subject teacher. **Needs spec:** the client says "the Class Teacher assigns subject groups and teacher responsibilities". If confirmed, add class-teacher-scoped `POST/PATCH /teacher/class/:id/subjects`. | P2 / spec |
| 3.4 | Principal 6: admit-card contents | Subjects are ordered `name asc` (`principal.service.ts:1114-1118`, schedule `:1152-1155`). The card prints `rollNumber ?? admissionNumber` (`admit-card-svg.ts:18, 21`; payload `:1142`), not `classRoll`. The photo is `student.profileImage` (`svg.ts:17`), and no one but the student can set it. `admit-card-template.ts` is dead code. | Sort the exam schedule by `examDate`. Print `classRoll`. Let the principal upload the photo (3.7) so the photo box fills. Delete the dead template. | P1 |
| 3.5 | Principal 7: scheduled release | There's no release field on `AdmitCard` or `Exam` (`schema.prisma:525-557`). `GET /student/admit-cards` returns every card (`student.service.ts:664-672`). | Add `AdmitCard.releaseAt DateTime?`, plus `PATCH /principal/admit-cards/release` `{ classroomId, examType, releaseAt }`. The student endpoint filters `releaseAt <= now`. **Frontend after:** a date and time picker on Admit Cards, and a "Releases on …" note for students. | P1 |
| 3.6 | Principal 9: mass messaging to students | No principal endpoint returns a student's `userId`: `getAllStudents` (`principal.service.ts:161-172`), `getStudentDetail` (`:241-311`, which also lacks `profileImage`) and `getClassroomStudents` (`:977-1003`). `GET /principal/message-recipients` has no students (`:722-749`). | Add `userId`, classroom name and section to `GET /principal/students`, or add students to the recipients list. **Frontend today:** the Students audience covers only students who have already written in. | P1 |
| 3.7 | Principal 11: edit student pictures | No principal endpoint uploads a student's photo. Personal and academic edits already work (`PATCH /principal/students/:id/personal`, `/academic`). | Add `POST /principal/students/:id/profile-image`, and return `profileImage` in student detail. **Frontend after:** add a photo control in the student record. | P1 |
| 3.8 | Principal 8: eligibility | Eligibility is a manual flag through `PATCH /accounts/students/:id/eligibility`, open to ACCOUNTANT and PRINCIPAL (`accounts.controller.ts:350-376`). Nothing changes it automatically. | **No change.** This matches "an authorised person makes them eligible". The UI now shows the fee position and a clear Make-eligible step. | – |

---

## 4. Teacher

| # | Client item | Today | Change | Pri |
|---|---|---|---|---|
| 4.1 | Teacher 2: attendance edit window (agreed: **2 hours by default, configurable up to 24**) | `POST /operations/attendance` enforces the class teacher (`operations.service.ts:169-171`) and one submission per class per day (`:177-185`). There's no edit endpoint for teachers. The principal's `PATCH` (`principal.controller.ts:227`, `principal.service.ts:371-384`) doesn't validate `status`. `Attendance` has no `createdAt`/`updatedAt`; `date` stores the submit instant (`:189`). So `@@unique([studentId, date])` (`schema.prisma:500`) uses a timestamp and prevents nothing. | Add `createdAt`/`updatedAt`, store `date` as the school day (date only), and make the unique constraint `[studentId, day]`. Add a setting `attendanceEditWindowHours` (default 2, max 24). Add `PATCH /operations/attendance/:classroomId/:date` `[{ studentId, status }]`: class teacher only, while `now − first record's createdAt ≤ window`, otherwise 403. Return `markedAt` and `editableUntil` from `GET /operations/attendance/:classroomId/:date`. Validate `status` in the principal PATCH. **Frontend after:** an "Edit register" button within the window. | P1 |
| 4.2 | Teacher 4: one measure on the Students page | `GET /teacher/class/:id/students` (`teacher.service.ts:381-431`): `attendance` is the latest single status; `overallGrade` maps the raw score of the most recent **legacy** `Mark` to a grade; `lastExam` is that Mark's exam. There's no classroom-access check. | Return `attendancePercentage` for the session (a groupBy, as `principal.service.ts:952-962` does) and drop `overallGrade`/`lastExam`. Check that the caller teaches the class. **Frontend today:** works out attendance % for the current month from the history (one request per marked day). | P2 |
| 4.3 | Teacher 7: only the class teacher edits marks | The rule is the **opposite** of the client's: a teacher edits only the subjects they teach, and the class teacher gets no extra subjects (`teacher.service.ts:621-641, :714, :799-801`). Remarks are FINAL-only and class-teacher-only (`:670, :827-830`). Co-scholastic is SECONDARY-only and class-teacher-only (`:672, :838-841`). | In `getClassroomAccess`, give the class teacher every subject of their class and make subject teachers read-only (403 on `saveStudentAssessment`). If the client wants Half Yearly remarks, allow them; `StudentExamRemark` already has `examType`. **Frontend today:** read-only for subject teachers. The class teacher still can't edit other teachers' subjects until this lands. | P1 |

---

## 5. Student

| # | Client item | Today | Change | Pri |
|---|---|---|---|---|
| 5.1 | Student 3: correct contacts | `GET /student/message-recipients` returns the class teacher, the first active principal, the first accountant and the super admin. There are **no subject teachers** (`student.service.ts:784-840`). `GET /operations/classroom/:id/teachers` returns `Teacher.id`, not `userId`, and has no `@Roles` (`operations.service.ts:410-435`, `operations.controller.ts:27-33`). | Add the classroom's subject teachers (active, with `user.id`, `fullName`, role TEACHER) to the student recipients. Add `@Roles` and `userId` to the classroom-teachers endpoint. **Frontend today:** shows a proper error and retry instead of "No senders". | P1 |
| 5.2 | Student 6 + Common 1: result publication | There's no status field. A report card counts as released once every subject is complete (`report-card.service.ts:38-47, :100`). `PATCH /principal/marks-entry-setting` only toggles entry flags (`principal.service.ts:751-757`, raw SQL), which gate teacher saves (`teacher.service.ts:757-761`), not publication. | Add a `ResultPublication` table (`classroomId, session, examType, status DRAFT \| IN_REVIEW \| PUBLISHED, scheduledAt?, publishedAt?, reviewedBy?`). Flow: marks are complete → move to review (or schedule) → the principal reviews → the principal publishes. No extra roles. Endpoints: `GET /principal/results/publication?classroomId&examType`, `POST …/submit-review`, `POST …/publish` (optional `scheduledAt`). Student report-card endpoints return only PUBLISHED results (or those whose `scheduledAt ≤ now`). **Frontend after:** a principal review/publish screen, and student Results respecting the status. | P1 |
| 5.3 | Student 5: all results across school life | `GET /student/report-cards` already lists every session and class. | No change, unless older sessions turn out to be missing in real data. | – |

---

## 6. Accounts

| # | Client item | Today | Change | Pri |
|---|---|---|---|---|
| 6.1 | Accounts 8: profile page | There's no endpoint for the signed-in accountant. Login returns a name only for students and teachers (`auth.service.ts:66-84`). | Add `GET /accounts/me` (fullName, employeeId, designation, contacts, profileImage), and return `fullName` for **every** role at login. **Frontend today:** the page shows email, role and status and says the rest isn't provided yet. | P1 |
| 6.2 | Accounts 3: class roll numbers | Fee rows include `classRoll` (`accounts.service.ts:75`), and the class list is ordered by it (`:268`). Blank rolls mean `classRoll` is null in the data: promotion doesn't renumber (`principal.service.ts:1301-1305, :682-688`), and auto-assign uses count + 1 (`:863-866`), which can duplicate. | Renumber `classRoll` on promotion (or run roll-arrange automatically), backfill the nulls, and assign the next free number instead of count + 1. Add classRoll to `GET /accounts/students/search` (`accounts.service.ts:282-324`). | P1 |
| 6.3 | Accounts 6: "Other" description | `categoryName` is accepted and optional (`dto.ts:176, 217, 245`). | **No change.** It stays optional (product decision, 11 Dec). | – |
| 6.4 | Accounts 7: notices newest first | Already ordered newest first (`operations.service.ts:362-367`). | No change. | – |
| 6.5 | Messages: student list for accountants | Accountants may call `GET /teacher/class/:id/students` (`teacher.controller.ts:108-110`), so the Accounts Messages page makes one request per class. | Optional (P2): add a student directory for office roles (`userId, name, class, section`) to replace about 30 requests. | P2 |

---

## 7. Messaging (Super Admin, Principal, Teacher)

The client wants "New Message" to send one message to many recipients (individuals, whole groups, or the whole school), each as a **separate conversation**. The frontend does this today by uploading the attachment once and then posting one message per person, four at a time.

**Change (P2, recommended):**
- Add `POST /operations/messages/bulk` `{ receiverIds[], content, attachment? }` for staff roles only.
- Validate each receiver against the sender's scope (1.5), cap the size (for example 2,000), `createMany` in one transaction, and return `{ sent, failed: [{ receiverId, reason }] }`.
- Add the throttler from 1.5.

**Frontend after:** switch to the bulk call; the retry-failed-only behaviour stays.

---

## 8. Already correct (no backend change)
- Attendance: one register per class per day, class teacher only. Only the edit window (4.1) is missing.
- Accountants may load class students (`teacher.controller.ts:108-110`).
- Notices are newest first.
- Eligibility is a manual toggle for the principal and accountant.
- One teacher may teach several subjects in a class.
- `categoryName` is optional for income and expenses.
- `GET /student/report-cards` covers every session.

## 9. Needs a specification from the client
- Database cleanup (Super Admin 10).
- "Class Teacher assigns subject groups and teacher responsibilities" (Principal 4).
- Landing-page hero changes (frontend; deferred by the product owner).

## 10. Suggested order
1. **P0 security:** 1.1 hashing and removing passwords from responses, 1.2 rotating the SMTP password, 1.3 staff without login, 1.4 self-edit routes, 1.5 message scope and throttling.
2. **P1 blockers:** 4.3 marks permissions, 5.2 result publication, 4.1 attendance edit window, 3.1 classroom uniqueness and naming, 3.4 and 3.5 admit cards, 3.6 and 5.1 message recipients, 2.3 email, 2.2 ordering, 2.4 and 3.7 photos, 6.1 accountant profile, 6.2 class rolls.
3. **P2:** 2.5 KPIs, 3.2 grade order, 3.3 subject guards, 4.2 attendance %, 6.5 student directory, 7 bulk messages, 1.6 roles guard.

For each item, tell the frontend team the final route and response shape. The matching "Frontend after" step is small and is listed with each item.

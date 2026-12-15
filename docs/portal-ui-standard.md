# MLZS portal UI standard

Every portal (Super Admin, Principal, Teacher, Student, Accounts) uses the **original UI**. This document describes that standard, the shared pieces to reuse, and what each portal offers. The rule that enforces it is in [`CLAUDE.md`](../CLAUDE.md), and the base visual reference is [`design_style.txt`](../design_style.txt).

## 1. History

| When | What happened |
|---|---|
| Before 11 Nov 2026 | The original UI, commit `3d903fa`. |
| 11 Nov 2026 | The portals were redesigned: gradient summaries, a drawer on phones, sentence case and a quiet card style. |
| 6 Dec 2026 | The client's review asked for the gradient theme to go and the original palette to return, along with mobile, popup and toast fixes and many functional items (`docs/VERIFICATION_AND_CHANGE_REPORT.pdf`). |
| 11 Dec 2026 | The redesign was reverted page by page to the original look. Features added in or after the redesign were kept and redrawn in the original look, except where the client asked for something to go. The client's report was then worked through, frontend only. |

The redesigned code is kept on branch `backup/new-ui-2026-12-11` for reference. Don't copy its look back.

## 2. The look

- **Shell:**
  - Pages are `bg-gray-50`.
  - Desktop has a fixed dark `slate-900` sidebar: the logo, the "<PORTAL> PORTAL" label, the nav links (the current one highlighted in the portal accent), and a user block at the bottom (photo or initial, name, email, profile link) with a red Logout.
  - The sidebar collapses with the accent-coloured round toggle.
- **Accents:**

  | Portal | Accent |
  |---|---|
  | Super Admin | rose |
  | Principal | purple |
  | Teacher | emerald |
  | Student | blue |
  | Accounts | amber/orange |

  Status colours are fixed: green for paid/present/eligible, red for unpaid/absent/not eligible, amber for partial/warning.
- **No gradients** anywhere in the portals. Banners that used to be gradients are now solid accent colours (e.g. `bg-emerald-700`, `bg-blue-600`, `bg-purple-600`).
- **Cards:** white, `rounded-xl`/`2xl`, `shadow-sm`, with a 4px accent top or left border. Stat cards are an icon square plus a label and figure. Hover lift is the original behaviour on link cards.
- **Type:**
  - Page titles are `text-3xl font-bold text-gray-800` with a `text-gray-500` subtitle.
  - Table headers are uppercase `text-xs`.
  - Rupees use `en-IN` grouping.
- **Controls:** the original pill buttons, `rounded-xl` selects and inputs, and an old-style pager ("Showing 1 – 10 of N", Prev, numbers, Next; "Page x of y" on phones).
- **Don't box everything:** a list of notices, announcements or entries is one panel with dividers, not a card per item.

## 3. Phones and tablets (client requirement)

- **Phone navigation:** `components/navigation/MobileRoleNavigation.tsx` shows a tile menu on the portal home, and inner pages have "Back to menu". There is no drawer and no top bar.
- **Widths:** every page must work at 390, 768, 1024 and 1440 px, with no horizontal page scroll, no clipping and no overlap.
- **Tables:** below `md` (`lg` where the sidebar leaves too little room) a table becomes stacked rows, primary information first, with label/value pairs and full-width actions. The table returns from that breakpoint up.
- **Controls:** filters and pills wrap, and touch targets are at least 40 px. Anything pinned (such as the Student "Pay now" bar) is sticky in flow, so nothing is hidden under it.
- **Global CSS:** `globals.css` still wraps table cells below 768 px. Pages that keep a table on phones opt out with `ac-table` or `max-md:whitespace-nowrap!`.

## 4. Popups and toasts (client requirement)

- **Popups:** use the panel `flex max-h-[90dvh] flex-col overflow-hidden`, header `shrink-0`, body `min-h-0 flex-1 overflow-y-auto`, and footer actions `shrink-0`. The scrollbar never runs beside or over the header. Escape closes the popup and focus returns to the opener. The Principal portal uses `components/principal/ModalShell.tsx` for this.
- **Toasts:** use the global `Toaster` in `components/Providers.tsx`. It is a white card with dark text and a coloured left edge (blue info, green success, red error), inset 16px on each side so it fits a phone. Custom toasts (e.g. Super Admin's deactivate-with-Undo) use the same look and have a 40px action button.

## 5. Shared pieces

| File | Use |
|---|---|
| `components/messages/MessagesCenter.tsx` | The messaging page for every portal (see 5.1). |
| `components/messages/attachments.tsx` | File attachments for messages: picker, view, upload-then-send. The upload limit is 10 MB. |
| `components/navigation/MobileRoleNavigation.tsx` | The phone tile menu and "Back to menu". |
| `components/Providers.tsx` | Redux and the global toaster. |
| `components/PhotoUpload.tsx` | Photo picker for a user or student. It shrinks the picture to an 800 px JPEG and saves it at once. Only the Super Admin and the principal (students only) get it. |
| `components/accounts/{helpers.ts,controls.tsx,ledger.tsx,LedgerScreen.tsx}` | Accounts helpers: money, CSV, pills, pager, search, day grouping, and the shared Income/Expenses ledger. |
| `components/principal/{ModalShell.tsx,helpers.tsx}` | Principal popup shell, pager, pills, stat card, day grouping. |
| `components/teacher/{OldControls.tsx,helpers.ts,marksLogic.ts,messageRecipients.ts,MessagesGate.tsx,attendanceSummary.ts,EditRegisterDialog.tsx}` | Teacher controls, grade/score rules, recipient building, attendance %, and the popup that corrects a saved register. |
| `components/student/{helpers.ts,Pagination.tsx,publishedMarks.ts}` | Student pager, day grouping, dates, and the filter that hides unpublished exam marks. |

### 5.1 MessagesCenter

The list is single-column, and a conversation opens in a popup. Each person row shows name, role, class and the last message.

**Props:**
- `recipients: { id, name, role, group?, className?, section?, readOnly? }[]`:
  - `group` creates tabs with counts.
  - `className` and `section` add class and section filters, in school order (Nursery, LKG, UKG/KG, 1…12).
  - `readOnly` keeps a person listed and readable but excludes them from compose, with replies off.
- `massMessaging`: the top button becomes **New Message**, where you tick Everyone, whole groups, a filtered class or section, or individuals. Each person gets a separate copy (never a group chat). An attachment is uploaded once. Sending uses `POST /operations/messages/bulk` (up to 2000 people per request; never one request per person, because the server allows 30 messages a minute). A "Send result" popup lists anyone who was not reached, with the reason. It is on for Super Admin, Principal and Teacher; Accounts uses the single-recipient compose.
- `canCompose={false}` hides the top button. Students use this and write by opening a contact.
- `backHref`, `readOnlyRoles`.

**Built in:**
- A "Recent" filter and "Show more" paging.
- Polling: the open thread every 5 s and the list every 30 s, both paused in hidden tabs.
- People who wrote to you but aren't in `recipients` appear under "Other senders".
- Deep links: `?to=<userId>`, `?class=<className>`, `?section=`.

## 6. What each portal offers

### Super Admin
- **Dashboard:** the original cleaner dashboard (the client asked for it back), honestly labelled. It shows students and teachers (all records), administrative staff (principals and accountants), notices, income this month (from the Accounts P&L) and admissions this year, plus quick links. The fake System Status card is gone.
- **User Management:**
  - Tabs: Teachers, Staff (non-teaching), Students, Administrative Staff, each with a count and a `?tab=` link.
  - Search by name, email or ID, windowed pagination, and password reveal for portal users.
  - Off/On with an Undo toast, and Delete with a confirmation (the backend deactivates; see the handoff).
  - A separate **Add Non-Teaching Staff** form with no credentials.
  - Validation for email, password, phone, Aadhaar and name. Newest first where the data allows.
  - Photos: added or changed in Edit User, and shown in the list.
- **Notice Board:**
  - Category colours: General blue, Holidays emerald, Events orange, Exams purple, Emergency red.
  - Filter with counts, search, grouping by day, composer with preview and link validation, edit, and delete with a confirmation.
- **Messages:** tabs for Principals, Accountants, Teachers and Students (with class and section), plus mass messaging.
- **Financial Overview:** read-only.
  - Month and year selects with a ‹ › stepper, three cards with plain-language comparisons, and a spend meter.
  - A six-month chart (click a bar to open that month), category breakdowns, and an entries table with filter and pagination.
- **Profile:** linked from the sidebar user block and the phone menu.
- Income and Expenses belong to Accounts; `/super-admin/income|expenses` redirect to Financial.

### Accounts
- **Fee Management home:**
  - The original class cards, with "Fees at a glance" figures.
  - An integrated Find a Student search.
  - Level pills, class search and a "Fees not set" filter.
  - Per class: fee settings (tuition, transport, annual charges with an end date, and class-wide Other fees with a confirm step).
- **Class page:**
  - Collected vs billed, and status counts and pills.
  - Students listed by class roll, 10 per page.
  - Record payment (blocks overpayment), and eligibility with a confirm step.
- **Student fee page (layout fixed by the accountant):**
  - A back link, avatar and name, eligibility and transport chips with pencils, and six figure tiles.
  - The full monthly table with Remarks and Action columns. Inline edits are allowed only on billable unpaid months.
  - Excel export, an earlier-years dues banner and a contact card.
- **Income and Expenses (shared ledger):**
  - Period: This month, Academic year or All time.
  - A compact summary with a category split, category pills, search and sorting.
  - 10 per page, a total row and CSV export.
  - The "Other" category offers an optional description.
  - Cheque numbers are required for cheques; NEFT is allowed.
- **Analysis:**
  - Three cards with plain-language comparisons, a spend meter and a six-month chart.
  - Category breakdowns and an entries list.
  - It refreshes automatically after any income or expense change.
- **Latest Payments:** summary cards, search, mode pills, grouping by day, pagination.
- **Notice Board:** read-only, newest first, with a simplified category filter.
- **Messages:** tabs for Principal and admin, Class teachers and Students (all classes, with class and section), single-recipient compose. The client is satisfied with these, so no change.
- **Profile:** `/accounts/profile`, read-only, from `GET /accounts/me` (photo, employee ID, designation, department, contacts), plus the password link.

### Principal
- **Classrooms:**
  - Figures for classrooms, students vs seats, active teachers and classes without a class teacher.
  - Marks-entry switches (Half Yearly and Final).
  - Attendance corrections: how long a class teacher can change a saved register (30 minutes to 24 hours).
  - **One numeric order** (Nursery, LKG, UKG, 1…12, then section) with "Jump to" grade links, search, level pills and a "No class teacher" filter.
  - Cards show a seats meter.
- **Create Classroom:**
  - Grade and section only; the name is generated ("Class 7 - Section E") with an optional description in brackets.
  - No class-type field.
  - Duplicate grade and section are blocked.
- **Classroom:**
  - Class teacher, eligibility and type tiles.
  - Students with search, sort, eligibility and inactive pills, 10 per page, and the parent contact column from `2xl`.
  - The **student record** popup: Personal, Academic & Eligibility and Fees.
    - The principal can edit personal, contact and parent details, and add or change the photo.
    - **Passwords are never shown.**
    - Making a student eligible is a clear step.
  - Settings: class teacher and subjects. One teacher may teach several subjects, and only teachers are listed.
  - Admit student (validated), Promote (choose, then review, with grade and capacity warnings), and Arrange rolls.
- **Teachers:** figures, All / Class / Subject / Inactive pills, search, compact subject tags per class, contact, 10 per page.
- **Admit cards:**
  - Class select, Half Yearly and Final, and exam dates in exam-date order ("X of Y set").
  - Eligible students only, by class roll, with search and pills.
  - Per-student Preview and PDF, and bulk download with progress.
  - "Review eligibility" for ineligible students.
  - **Release to Students:** release now or at a chosen date and time. Cards generated before that time are held too.
- **Results:** `/principal/results`.
  - Half Yearly and Final, every class with its marks progress and status, search, 10 per page.
  - Each class goes Draft, In review, then Published (now or scheduled). A class can't go to review while marks are missing; the popup lists who and which subject.
  - Withdraw hides published results again.
- **Notice Board:** publish, edit and delete, with category colours, search, grouping by day, composer preview and 10 per page.
- **Messages:** tabs for Teachers, School office and Students, plus mass messaging.
- **Profile:** read-only. The school administration makes changes.

### Teacher
- **Home:** welcome greeting with the teacher's name, summary cards (classes, class teacher of), class cards (own class first) and a "Mark today's attendance" link. "Students you teach" was removed at the client's request.
- **Classroom:** a "You are the class teacher" or "You teach …" line, tools (Students, Announcements, Messages, Attendance, Marks), and the latest announcements.
- **Subjects & Teachers** (class teacher only): add a subject, rename it, and choose its teachers. Removing a subject stays with the principal.
- **Students:** search, 10 per page, class roll, **attendance % this month** (the one measure the client asked for), and a Message link per student.
- **Attendance:**
  - Today's register from the by-date endpoint, with summary and split bar.
  - Marking popup: All present / All absent, search, and a review of absentees.
  - One register per day. The class teacher can correct it with **Edit Attendance** until the time limit the principal set; the page shows that time.
  - The Download button was removed at the client's request.
- **Attendance history:** month stepper, summary, Marked / Not marked, 10 per page, and a day register popup with a Present/Absent filter and Edit while the time limit allows. Its Excel download stays.
- **Announcements:** composer with a title counter, live preview and link check; search, grouping by day, 10 per page.
- **Marks:**
  - Half Yearly and Final tabs, progress pills, search and 10 per page.
  - **Only the class teacher edits**; subject teachers see read-only "View".
  - Primary classes use grades; secondary classes use components plus co-scholastic grades. Remarks are on the Final exam.
- **Notice Board:** read-only, with search and grouping by day.
- **Messages:** tabs for Students (by class and section), Principal and School office (read-only), plus mass messaging.
- **Profile:** read-only. The school office makes changes.

### Student
- **Home:** the original box/card home: classroom (roll, next online class), latest exams, this month's fees, latest notices, online classes.
- **Classroom:** a solid banner, latest announcements, and your teachers with Message links.
- **Announcements:** teacher filter, search, grouping by day, 10 per page.
- **Messages:** tabs for Teachers, Principal and School office (read-only). There is no compose button; students write by opening a contact.
- **Results:**
  - Upcoming exams (when any), with eligibility and admit card.
  - **All report cards across the student's school life**, with PDF and image downloads.
  - Each exam shows its state: not published, in review, "Releases on …" or published.
  - Published result sheets, and marks by class. Unpublished Half Yearly and Final marks are never shown, here or in Profile.
  - Exams was merged into Results, and `/student/exams` redirects there.
- **Admit cards:** card grid with preview and PDF. A held card shows its release time instead.
- **Notice Board:** search, grouping by day, 10 per page, attachments.
- **Fee payment (Razorpay):**
  - Annual summary with a paid meter, and All / Due / Paid months.
  - A sticky summary on desktop and a sticky "Pay now" bar on phones.
  - Receipts and earlier-year dues.
- **Profile:** read-only (the client asked that students not edit their own data or photo), plus Reset Password.
- The sidebar scrollbar is thin and unobtrusive.

## 7. Removed on purpose

These stay out of the UI:
- **Fake or dead controls:**
  - System Status card.
  - "Create teacher" (it only faked success).
  - "Active" badges.
  - The student "Download marksheet" button (it only logged to the console).
  - Student-detail Attendance and Exams tabs (the API returns no such data).
  - The no-op Filter and ⋮ buttons.
- **Removed at the client's request:**
  - The teacher attendance Download button.
  - "Students you teach".
  - Self-editing of principal, teacher and student profiles.
  - Student passwords in the principal views.

## 8. Backend gaps

The client items that needed server changes are described in [`backend-changes-required.md`](backend-changes-required.md). On 15 December 2026 the frontend was connected to result publication, admit-card release, attendance correction, photo upload, the accountant profile, class-teacher subjects and bulk messages.

Still open on the server:

- `GET /student/profile` returns unpublished marks in `marksByClass`. The pages hide them, but the API must not send them.
- `GET /student/profile` has no `profileImage`, so a student's uploaded photo doesn't show in their own portal.
- The principal's classroom-students response still contains student passwords. The UI never shows them.
- The principal's subject update replaces all of a subject's teachers with one.
- A new admit card is visible to the student as soon as it is created. The admit-card page re-applies the release time after each card.
- There is no list endpoint for result status, so the Results page makes one request per class shown.

Don't build UI against endpoints that don't exist yet.

## 9. Verifying a change

1. `npx tsc --noEmit -p .` and `npx eslint <changed files>` (0 errors).
2. Screenshot every changed route at 390, 768, 1024 and 1440 against the mocked API in `scripts/ui-tour/` (local, untracked). It needs no login: set `accessToken` and `authUser` in localStorage and route `http://localhost:6969/**` to the mock.
3. Open every popup at 390 and 1440 with long content. Check that the header stays put, nothing is clipped and there's no page overflow. Then look at the captures.

# User flows: browser test report

**Run date:** 18 November 2026
**Script followed:** [user-flows.md](user-flows.md)
**Result:** 262 checks, 210 passed, 40 failed, 12 are notes or items for you to decide.

The main storyline works end to end. Admissions, attendance, announcements, messaging, notices, online fee payment, admit cards, marks entry, report cards and promotion all work.

The failures cluster in three places:
- **Fees at the accounts counter.** The accountant's numbers disagree with the student's, the annual fee can be collected twice, and edits double-count dues.
- **Razorpay webhook security.** A student can mark their own fees as paid without paying.
- **What happens to a student's records after promotion or a class change.**

---

## How this was run

- **Database.** A fresh, separate database (`mlzs_flowtest`) seeded with only a Super Admin. The dev database `mlzs_dev` was not touched.
- **Backend.** Compiled from the current `MLZ-School-Backend/src` and run on port 6970.
  - The backend already running on port 6969 is compiled from 12 November source, which is older than the code.
- **Frontend.** The running `next dev` on port 3000, driven by Playwright (headless Chromium). Its API calls were rerouted to the test backend.
- **Stubbed services.** Razorpay and S3 were replaced with local stand-ins, because the local `.env` has placeholder Razorpay keys and no AWS credentials.
  - Everything from our own code onward is real: order creation, signature checks, settlement, receipts, PDF generation.
  - Only the calls to Razorpay's and Amazon's servers were faked.
- **Date.** Every check ran on 18 November 2026. There is no clock control, so the date-dependent cases in Part 3 (E5, F14, E8.5) were not run. The fee matrix used January wherever the script says April, because January is the first payable month on 18 November.
- **Browser vs API.** Each phase of the storyline was driven through the browser. Where the script says "through the API", or where the same action had to be repeated for 14 students, the same API call the page makes was used.

---

## Critical: fix before real money goes through

### 1. Anyone can mark fees as paid without paying

- **Where:** [razorpay-webhook.controller.ts](../../../MLZS-Backend/MLZ-School-Backend/src/razorpay/razorpay-webhook.controller.ts)
- **What's wrong:** the signature is only checked when the `x-razorpay-signature` header is present (`if (signature && !verify…)`).
- **Reproduced:**
  1. S12 started a payment for March, which creates an order.
  2. S12 posted an `order.paid` webhook with a made-up payment ID and no signature header.
  3. March was marked **paid, ONLINE** with no money taken.
  4. This works with `RAZORPAY_WEBHOOK_SECRET` set. A bad signature is rejected; a missing one is accepted.
  5. With the secret unset (as in local `.env`), verification is skipped entirely.

### 2. Real Razorpay webhooks never record a payment

- **Where:** the same controller.
- **What's wrong:** it reads `body.payload.object`, but Razorpay sends `payload.order.entity` and `payload.payment.entity`.
- **Result:** the handler throws a TypeError, the error is caught and logged, and Razorpay gets 200 OK.
- **Why it matters:** if a parent pays and the browser never sends the confirm call (closed tab, network drop), the money is taken but the month stays unpaid.

### 3. Paying the same month in two tabs charges twice

- Two orders can be created for the same unpaid month.
- After the first is confirmed, the second is refused with "A selected month has already been paid".
- With real Razorpay, that second payment has already been captured. Nothing records it and nothing refunds it.

### 4. The annual fee is collected twice at the counter

- The counter dialog pre-fills **₹15,150** for one month: ₹3,000 tuition + **the full ₹12,000 annual charge** + ₹150 late fee. The cause is `computeFees` in `accounts.service.ts`, which adds `annualCharges` to every month.
- S05 paid this in cash, and S07 by cheque plus NEFT. Both students' annual fee still shows **₹12,000 still due**, because counter payments never update `annualPaidAmount`.
- After the annual end date, S05's February carried the ₹12,000 again (February total ₹15,150).

### 5. Editing a month makes students pay earlier months again

- Saving a month in the accountant's **Edit month** dialog stores the running "previous due" in that month's row.
  - S10: February stored ₹4,100 and March ₹12,050.
- The student's payment page adds that amount again, on top of the earlier months themselves.
- For January to March, S10 was asked for **₹4,150 + ₹8,050 + ₹16,200 = ₹28,400**. The correct total is about ₹12,050.

### 6. Passwords are stored and shown in plain text

- Every account created through the Super Admin or Principal UI is stored with its password unhashed. Only the seeded Super Admin is hashed.
- Plain-text passwords are returned by `/super-admin/users` and by the principal's classroom student list. The Super Admin UI has a Password column.

### 7. The first principal is created inactive and can't log in

- **Where:** `super-admin.service.ts` `addUser`.
- **What's wrong:** it creates the login first, then deactivates "the active principal" with `findFirst`. On a fresh install that query matches the account just created.
- **Result:** P1 was created inactive and couldn't log in until reactivated by hand.
- When a principal already exists, which account gets deactivated depends on which one the query returns first.

---

## Failures by area

### Staff and setup

| Check | What happened |
|---|---|
| A1 / A-login-P1 | New principal created inactive (critical item 7). |
| A6 | The subject's Teacher dropdown hides teachers who already teach in that class. A primary class teacher can't be given both EVS and Maths. The backend accepts it. |
| A9 | The Accounts portal has no notice board page, so the accountant never sees notices. |
| E1.1 / E10.4 | A deactivated teacher's open session keeps working (GET `/teacher/my-classes` → 200). Only new logins are blocked. |
| E1.6 | Making a teacher class teacher of a second class returns a 500 error, not a clear message. |

### Students and admissions

| Check | What happened |
|---|---|
| E2.1 | A student admitted on 18 November owes **11 months (January to November), ₹34,650** including a late fee on each month. Billing ignores the admission date. |
| B1 | No admission date field. The admission number suffix comes from `Math.random()`, and the "CMWL" prefix is the start of the database ID, the same for every class. (Marked CHECK.) |
| E2.3 | A deactivated ("left") student still appears in the principal's class list and the accountant's fee list, still holds a seat (a new admission was refused as "full"), and is still counted as unpaid. |
| E2.10 | The principal has no way to edit a student's details in the UI. The endpoints exist. |

### Daily teaching

| Check | What happened |
|---|---|
| C1 | Students can't see their attendance anywhere. `/student/academics` redirects to the dashboard, and neither the dashboard nor Classroom shows it. |
| C2 | The principal can't correct or add attendance in the UI. The endpoints work. |
| C3 | Announcement notifications are saved, but the student portal has no notification bell or list. |
| C4 | Students can't submit homework (no feature). Sending it as a message attachment works. |
| E9.8 | A teacher can post an announcement to a class they don't teach (T1 → 9-A: 201), and those students are notified. |

### Fees

| Check | What happened |
|---|---|
| E4.7 | The same month has three different totals. For November, the student sees ₹3,150, the accountant's class page shows ₹15,150, and the accountant's student page shows no late fees and a running total. |
| F5–F7 | Every counter payment fails with "Fee record not found" until the accountant has opened that student's fee page and saved that month. The toast explains this, but it is one extra step per student per month. |
| F5 | The Edit month dialog previews "New total ₹3,000", but the server stores ₹15,050 with a hard-coded ₹50 late fee (the class late fee is ₹150). |
| F9 | With a ₹500 discount, one month showed ₹2,500 (edit preview), ₹2,550 (accountant) and ₹2,650 (student). |
| F13 | A ₹50,000 overpayment is blocked, but ₹5,000 against a month the student sees as ₹3,150 is accepted. |
| E3.4 | A paid month can be edited. Re-saving S05's paid January stored a total of −₹100. |
| F8 | Receipts have no late-fee line. The items add up to ₹3,000 while the total says ₹3,150. |
| F11 | Failed and abandoned online orders stay PENDING permanently. |
| E3.2 | The "Turn off transport" dialog says all 2026 months will be set to ₹0. They weren't. |
| E3.5 | A transport fee can be saved through the API while transport is off. |
| D2 | **The accountant can't message any student.** Accounts → Messages → Students says "This list couldn't be loaded", because it loads class lists from a teacher-only endpoint (403). Defaulters can't be contacted. The exam-eligibility switch does work. |

### Exams

| Check | What happened |
|---|---|
| E7.1 | The server doesn't check exam eligibility. A direct API call issued a final admit card to S08, who is not eligible, and it appears in S08's portal. The UI correctly disables the button. |
| E3 | Co-scholastic grades have backend support but no UI anywhere, so secondary report cards can't include them. |
| E3 | (CHECK) A class teacher can enter and overwrite marks for every subject in the class. This is by design in `getClassroomAccess`. |

### Promotion and class changes

| Check | What happened |
|---|---|
| G3 / E8.5 | Right after promotion, the student's Results page switches to the new class ("0 of 2 subjects"). The half-yearly and final report cards they just received are no longer reachable. |
| E2.6 | The same happens after a mid-year section change: S06's 9-A marks disappeared after moving to 9-B. |
| E8.4 | Dues carry over, but every unpaid month of the year is repriced at the new class's rate. S08's February (a 9-A month) went from ₹3,150 to ₹3,650. |
| E8.3 | Promotion offers every other class, including Class 5 - A for Class 9 students, with no warning. |

---

## What passed

- **Setup.**
  - Super Admin creates teachers, accountant and staff, each with an auto-generated employee ID.
  - Staff accounts can't log in.
  - The principal creates classrooms, subjects and class teachers.
  - The accountant sets fees, and an annual charge without an end date is refused.
- **Admissions.**
  - The duplicate-email check works.
  - Roll arrange by name works.
  - Class capacity is enforced at admission and at promotion.
  - A class with students can't be deleted.
- **Attendance.** The class teacher marks attendance once a day. A second submission and subject teachers are refused, in the UI and through the API.
- **Announcements and notices.**
  - Announcements reach only the right class, and attachment links open.
  - Notices post, edit, delete and filter by category on the Teacher, Student and Super Admin portals.
  - The accountant is refused (403) when posting a notice.
- **Messages.**
  - Student → class teacher and teacher → student messages work.
  - The class teacher sees the thread.
  - Over-size (413) and `.exe` attachments are refused.
  - Messages to yourself or to a deactivated user are refused, and so are messages over 5,000 characters.
- **Online fees.**
  - One month, three months in one order, and an annual instalment all work, including the instalment limit.
  - After the annual end date, the overdue annual fee is forced onto the first unpaid month and can't be edited.
  - Pay-in-order is enforced in the UI and the API, and paying a month twice is refused.
  - Failed payment then retry, and a part cash payment with the rest online, both work.
  - The class-wide other fee skips paid students and replaces rather than stacks.
  - Receipts open, and another student's receipt is refused.
- **Exams.**
  - Partial exam dates block saving.
  - Admit card preview, single PDF and bulk (13 of 13 eligible) work, and students see their cards.
  - Changing an exam date and reissuing replaces the card.
  - Marks entry is locked until the principal opens it and after it closes.
  - Subject teachers are limited to their own subjects. Out-of-range marks and grades are refused.
  - Only the class teacher can write remarks, up to 1,000 characters.
  - The report card publishes itself once every subject is complete, and the PDF downloads.
  - Primary grade entry works.
- **Promotion.**
  - Selected students move to the new class and the held-back students stay.
  - Paid months stay paid, and the student sees the new class and class teacher.
- **Access.**
  - Wrong-portal URLs are redirected.
  - Calling another role's API is refused (403).
  - The principal handover works in both directions.
  - A bad reset token is refused.

---

## Not tested

- **Date-dependent cases:** the late fee before and after the 10th (E5.1–E5.5), last year's unpaid dues (F14), and promotion before vs after 1 April (E8.5). These need control of the server clock.
- **Real Razorpay checkout and real S3 uploads.** Both were stubbed.
- **Feature gaps the script already flags:** E2.2 (joining after the half-yearly), E3.3 (class-wide transport rate), E7.8 (marking a student absent from an exam) and E8.8 (graduating the final class).

---

## Notes

- **Forgot-password email (B2).** The test backend used the Gmail SMTP settings in `.env`. B2 tried to send a reset email to `s12@flowtest.local`, which doesn't exist, so nothing could be delivered.
- **The test database is still there** for inspection. Remove it with `dropdb mlzs_flowtest`.
- **Raw results.** Screenshots, accessibility snapshots and the per-check results (`final.json`) are in the session scratchpad. They are temporary and will be cleared eventually.

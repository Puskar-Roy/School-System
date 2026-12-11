# MLZS user flows and edge cases

This is an end-to-end test script for the five portals: Super Admin, Principal, Teacher, Student and Accounts. Run it top to bottom on a fresh database and you will have walked through one full school year. Part 1 is the main storyline. Part 2 covers the fee payment combinations, with one student for each. Part 3 lists the edge cases. Part 4 lists what the code suggests is broken or missing. Check each of those items before you file it.

Every step gives the actor, where they go, what they do and what should happen. If what you see differs from the expected result, log it, and include the step number.

---

## 0. Before you start

### Rules the system enforces

You need these rules to judge whether a result is correct.

| Area | Rule |
|---|---|
| Principal | Only one principal can be active. Adding or reactivating a principal deactivates the current one. |
| "Other staff" | Staff accounts (driver, sweeper and so on) can't log in to any portal. |
| Classrooms | A classroom has a capacity, 40 by default. Admission and promotion are refused when it is full. A classroom can't be deleted while it has students. |
| Subjects | Each subject belongs to one classroom and has a teacher. Names must be unique within a classroom. |
| Attendance | Only the class teacher can take it. It is submitted once per school day and can't be edited afterwards. Only the principal can fix one student's record or add a missed day. |
| Messaging | Students can write to their class teacher and the principal. The office (accountant and super admin) can write to students, but students can't reply to them. |
| Notices | Only the Super Admin and the Principal can post, edit or delete notices. The accountant can't. |
| Fees, months | Fees run by calendar year, January to December. Months must be paid in order, so March can't be paid before February. |
| Fees, late fee | After the 10th of the month, every unpaid month that is due gets the classroom's flat late fee. |
| Fees, annual charge | The annual charge can be paid in instalments on any month until its expiry date. After that date, the whole remaining balance is added to the earliest unpaid month, and that month must be included in the next payment. |
| Fees, counter | The accountant can take part payments in cash, card, cheque or NEFT, but never more than the balance. A month counts as paid only when nothing is owed on it. |
| Admit cards | Every subject in the classroom needs an exam date before any admit card can be made. The principal's screen selects only exam-eligible students by default. |
| Marks | Entry is closed until the principal opens it, separately for half-yearly and final. Subject teachers enter marks only for their own subjects. Only the class teacher enters remarks (final only) and co-scholastic grades (secondary classes only). |
| Report card | A term's report card is published automatically once every subject in the class has complete marks for that term. There is no publish button. |
| Academic session | The session runs April to March (for example 2026-27). Marks and report cards are stored per session. |
| Promotion | The principal picks the students and the target class by hand. The system doesn't check marks, attendance or fees. |

### Cast

Create these accounts in Part 1. The student names tell you which payment flow each one tests in Part 2.

| Code | Role | Notes |
|---|---|---|
| SA | Super Admin | Seeded account |
| P1 | Principal | Main principal |
| P2 | Principal | Added in edge case E1.3 to test the principal handover |
| AC | Accountant | |
| T1 | Teacher | Class teacher of Grade 5-A (primary) |
| T2 | Teacher | Class teacher of Grade 9-A (secondary), also teaches Maths in 9-A |
| T3 | Teacher | Subject teacher (English) in 5-A and 9-A, class teacher of none |
| T4 | Teacher | Spare teacher, used when someone leaves |
| ST1 | Staff | Driver. Can't log in. |
| S01–S14 | Students | Mostly Grade 9-A. See the payment matrix in Part 2. |
| S20 | Student | Grade 5-A, used for the primary report card |

### Classrooms

| Class | Type | Capacity | Tuition | Late fee | Annual charge | Annual expiry |
|---|---|---|---|---|---|---|
| Grade 5-A | Primary | 40 | ₹2,000 | ₹100 | ₹6,000 | 30 Jun |
| Grade 9-A | Secondary | 20 | ₹3,000 | ₹150 | ₹12,000 | 30 Jun |
| Grade 9-B | Secondary | 3 | ₹3,000 | ₹150 | ₹12,000 | 30 Jun |
| Grade 10-A | Secondary | 20 | ₹3,500 | ₹150 | ₹12,000 | 30 Jun |

Grade 9-B has a capacity of 3 on purpose, so you can test the capacity limits.

### Dates

Many rules depend on today's date: the late fee after the 10th, annual expiry, the session changing in April, and attendance once per day. To test across months, either change the clock on the backend server, or edit the date fields in the database and say so in your notes. Each step names the date it assumes.

---

## Part 1. The main storyline

### Phase A. Setting up the school (early April)

**A1. Super Admin adds a principal.**
SA → Super Admin → Users → Add user → Principal. Fill in name, email, password, joining date and contact.
- Expected: the user appears under Principals as Active, with an employee ID generated automatically.
- Check: log in at `/login/principal` as P1. The dashboard loads.
- Check: try `/login/teacher` with P1's details. P1 is blocked or sent to the right portal.

**A2. Super Admin adds an accountant.**
SA → Users → Add user → Accountant.
- Expected: AC is listed and can log in at `/login/accounts`.

**A3. Super Admin adds teachers T1–T4.**
SA → Users → Add user → Teacher, four times. Give each one qualifications and a salary.
- Expected: all four are listed and each can log in at `/login/teacher`.
- Expected: P1 → Teachers shows T1–T4.

**A4. Super Admin adds a staff member.**
SA → Users → Add user → Staff (Driver).
- Expected: ST1 is listed under staff.
- Check: try to log in as ST1 on any portal. It fails with "This account does not have portal access."
- Check: ST1 does not appear as a message recipient for teachers or students.

**A5. Principal creates classrooms.**
P1 → Classrooms → New classroom. Create the four classrooms in the table above, choosing primary or secondary and the capacity.
- Expected: each classroom shows 0 of its capacity.
- Check: creating one without a name, grade or section is refused with a clear message.

**A6. Principal adds subjects and assigns teachers to them.**
P1 → Classroom 9-A → Subjects. Add Maths (T2), English (T3) and Science (T4). In 5-A, add English (T3), EVS (T1) and Maths (T1).
- Expected: each teacher sees the classroom under My Classes.
- Check: adding a second subject called "Maths" to 9-A is refused.

**A7. Principal assigns class teachers.**
P1 → Classroom 5-A → set T1 as class teacher. Do the same for 9-A with T2.
- Expected: T1 and T2 see the class with a "class teacher" label. Only they get the Attendance option for it.

**A8. Accountant sets the fee structure.**
AC → Payments (class fees) → for each classroom, enter tuition, late fee, annual charge and annual expiry date.
- Check: an annual charge without an expiry date is refused.
- Expected: the student fee screens show these amounts from now on.

**A9. Principal posts a welcome notice.**
P1 → Notice board → New notice, tagged General.
- Expected: it shows on the Teacher, Student, Accounts and Super Admin notice boards.

### Phase B. Admissions (April)

**B1. Principal adds students.**
P1 → Students → Add student. Add S01–S14 to 9-A and S20 to 5-A. Give S10 transport.
- Expected: each student gets an admission number automatically if the field is empty or the number is taken, and a class roll that continues the sequence (1, 2, 3 and so on).
- Check: reusing an email that already exists is refused with "A user with this email already exists".
- Check: P1 → Classroom 9-A → Roll arrange renumbers the class roll alphabetically.

**B2. Student opens the portal.**
S01 → `/login/student`.
- Expected: the dashboard shows the right class, class teacher (T2), roll number and today's fees.
- Check: S01 → Profile → change password, log out, and log in with the new password.
- Check: Forgot password on the login page sends a reset email. Note that SMTP must be set up locally for this.

### Phase C. Daily teaching (April to September)

**C1. Teacher takes attendance.**
T2 → 9-A → Attendance. Mark S03 and S07 absent and everyone else present, then submit.
- Expected: it saves. History shows today's sheet.
- Check: submitting again the same day is refused with "Today's attendance has already been submitted".
- Check: T3, who is a subject teacher only, has no attendance option for 9-A, and the backend refuses a direct request.
- Check: S03 sees the absence in their attendance and academics.

**C2. Principal corrects attendance.**
P1 → Students → S03 → Attendance → change the absence to present. Then add a day that was missed.
- Expected: the change shows in T2's history and in S03's view.
- Check: adding a day that already has a record is refused.

**C3. Teacher sends class notes and an announcement.**
T3 → 9-A → Announcements → post "Chapter 3 notes" with an attachment link. T2 → 9-A → post "PTM on Saturday".
- Expected: S01–S14 each get a "New announcement" notification and see both posts under Classroom → Announcements, with the attachment opening.
- Check: S20 in 5-A doesn't see them.

**C4. Student submits work.** *(Not supported. See Part 4.)*
There is no homework or assignment upload for students. Until there is, log this step as "blocked" and don't skip it silently. As a workaround, S01 can send the work as a message attachment to the class teacher (C5).

**C5. Student messages a teacher.**
S01 → Classroom → Messages → Teachers → T2 → "When is the unit test?", with a PDF attached of 10 MB or less.
- Expected: it sends. T2 sees an unread conversation from S01.
- Check: an attachment over 10 MB, or an unsupported type such as `.exe`, is refused with a clear message.
- Check: an empty message without an attachment is refused.
- Check: S01 can't start a conversation with T3, the subject teacher, because only the class teacher is listed. See E9.2.

**C6. Teacher replies.**
T2 → Messages → Students → 9-A → S01 → reply.
- Expected: S01 sees the reply in the same conversation within about 30 seconds (the page polls).

**C7. Principal sends a notice.**
P1 → Notice board → "Half-yearly exams from 15 Sep", tagged Exams, with a link.
- Expected: it shows on every portal, under the Exams filter as well as All.
- Check: P1 edits the notice and the change appears everywhere. P1 deletes a test notice and it disappears everywhere.

### Phase D. Monthly fees (April onwards)

**D1. Student pays fees.**
S01 → Fees → Pay → select April → pay online through Razorpay in test mode.
- Expected: April shows Paid in ONLINE mode, and a receipt is available.
- Expected: AC → Payments → Latest shows the payment within a few seconds. Super Admin → Financial includes it.

**D2. Accountant chases defaulters.** *(Partly supported. See Part 4.)*
On 15 April, AC → Student fees → 9-A shows S08 (who hasn't paid) as unpaid, with the ₹150 late fee.
- AC → Messages → Students → 9-A → S08 → "Your April fees are overdue."
- Expected: S08 sees the message but can't reply, because the office is read-only for students.
- There is no bulk notice to defaulters, and the accountant can't post on the notice board. If the school wants a general reminder, P1 posts it from the Notice board.
- Optional: AC sets S08 to not eligible for exams. This is what stops the admit card later.

**D3. Student who missed the deadline pays with the fine.**
On 15 April, S08 → Fees → April shows tuition plus ₹150 late fee. Pay online.
- Expected: April is paid. The receipt shows the penalty as its own line.

**D4. The other ways to pay.**
Part 2 has one student per payment combination.

### Phase E. Half-yearly exams (September)

**E1. Principal sets the exam schedule.**
P1 → Admit card → Grade 9-A → Half-yearly → enter a date for every subject → Save.
- Check: if any subject has no date, downloading an admit card is refused and the message names the missing subjects.
- Check: if a subject has no teacher and the class has no class teacher, saving the schedule is refused.

**E2. Principal releases admit cards for the half-yearly exam.**
P1 → Admit card → 9-A → Half-yearly → Select all eligible → Download.
- Expected: one PDF per student. Each student sees the card under Admit cards.
- Expected: S08, if marked not eligible in D2, is left out of "Select all eligible" and is listed under the Ineligible filter.
- Check: P1 previews a single card, which shows photo, roll, class and the subject-wise dates.

**E3. Teacher evaluates the half-yearly exam.**
1. T2 → Exams → 9-A → Half-yearly → try to enter marks. Entry is closed with "The principal has not enabled marks entry".
2. P1 → turn on half-yearly marks entry.
3. T2 enters Maths for every student: PT-1, MA-1, SEA-1 and the half-yearly exam mark. T3 enters English and T4 enters Science.
4. T2, as class teacher, enters co-scholastic grades (A1–E) for Term 1.
- Check: T3 can't enter Maths ("You are not assigned to teach Maths").
- Check: a component above its maximum is refused. So is a co-scholastic grade outside A1–E.
- Check for 5-A (primary): T1 enters descriptive grades (BG, PG, PF, NA) for Term 1 and Term 2.

**E4. Report card publishes itself.**
- Expected: while any subject in 9-A is incomplete, S01 → Results shows "not published yet".
- Expected: as soon as the last subject is complete, S01 can view and download the half-yearly report card.
- P1 turns marks entry off. T2 can't edit any more.

### Phase F. Teaching continues (October to February)

Repeat C1, C3, C5–C7 and D1 each month. Run the edge cases in Part 3 during this period.

### Phase G. Final exams (March)

**G1. Principal sets the final exam schedule and releases admit cards.**
Same steps as E1–E2, with Final selected.
- Check: half-yearly cards are still visible to students alongside the final cards.

**G2. Teacher evaluates the final exam.**
P1 turns on final marks entry. Subject teachers enter PT-2, MA-2, SEA-2 and the yearly exam mark. T2 enters Term 2 co-scholastic grades and final remarks for each student.
- Check: T3 can't enter remarks, because only the class teacher can.
- Check: remarks over the length limit are refused.
- Expected: the report card shows both terms and the remarks once all subjects are complete.

**G3. Principal promotes the classes.**
Before 31 March, P1 → Promotion → 9-A → target 10-A.
- Select every student who passed. Leave out S13 and S14, who failed.
- Expected: the selected students now show under 10-A, and 9-A keeps only S13 and S14.
- Check: promoted students see 10-A, its subjects and its class teacher on the dashboard.
- Check: their 9-A report card and earlier fee receipts are still reachable. See Part 4, items 6 and 7, before you decide.

---

## Part 2. Fee payment combinations, one student each

Each row is its own test. Use the student named in the row so the results don't mix. All are in 9-A, with tuition ₹3,000, late fee ₹150, annual charge ₹12,000 and annual expiry 30 June.

| # | Student | Date | Flow | Expected |
|---|---|---|---|---|
| F1 | S01 | 5 Apr | Online, one month (April) | Paid, ONLINE, receipt. No late fee. |
| F2 | S02 | 5 Apr | Online, three months in one payment (April, May, June) | One Razorpay order for ₹9,000. All three months paid. One receipt lists all three. |
| F3 | S03 | 5 Apr | Online, April plus an annual instalment of ₹4,000 | Pays ₹7,000. Annual paid ₹4,000, remaining ₹8,000. |
| F4 | S04 | 5 Jul (after expiry) | Has paid April to June with no annual instalment. Pays July. | July shows ₹3,000 + ₹12,000 annual balance + ₹0 late fee. The amount can't be edited or removed. Paying clears the annual balance. |
| F5 | S05 | 5 Apr | Pays April in cash at the counter (AC records ₹3,000, CASH) | Paid, CASH. The student sees April paid. It shows in AC's latest payments. |
| F6 | S06 | 5 Apr | Part payment: AC records ₹1,000 cash. Then the student pays the rest online. | After the cash: April is part paid with ₹2,000 left. The student's pay screen asks for ₹2,000. After paying online, April is paid and the total paid is ₹3,000. |
| F7 | S07 | 5 Apr | Two counter payments in different modes: ₹1,500 by cheque, then ₹1,500 by NEFT | Part paid after the first, paid after the second. Two payment rows with different modes. |
| F8 | S08 | 15 Apr | Late payment (D3) | Penalty ₹150 shown and paid. |
| F9 | S09 | 5 Apr | AC applies a ₹500 discount (scholarship) to April. Then a class-wide ₹300 picnic fee is added to April. | April = 3,000 − 500 + 300 = ₹2,800. Students who already paid April are not charged the picnic fee, and the screen reports them as skipped. |
| F10 | S10 | 5 Apr to Aug | Transport: AC sets ₹800 transport on April to June. In July the route changes and AC sets ₹1,000 from July. | April to June ₹3,800 each, July onwards ₹4,000. Months already paid are not changed. |
| F11 | S11 | 5 Apr | Starts a Razorpay payment and cancels it, or uses a test card that fails. Then retries. | No month is marked paid after the failure. The retry works without "already paid" or duplicate-order errors. |
| F12 | S12 | 5 May | Tries to pay May while April is unpaid, by selecting May only or by calling the API directly | The UI selects April automatically. The API refuses with "Please pay April before May." |
| F13 | S13 | 5 Apr | AC tries to record ₹5,000 cash against a ₹3,000 month | Refused with "Amount ₹5000 is more than the outstanding balance". |
| F14 | S14 | 5 Jan next year | December of last year is unpaid. Pays January. | Decide what should happen and confirm it with the school. See Part 4, item 4. |
| F15 | S01 | 5 Apr | Pays April a second time from another tab | Refused with "April is already paid". |
| F16 | S02 | Any | Opens the receipt for a past payment | The receipt shows each month, the annual share and the payment mode. Another student can't open S02's receipt by changing the ID in the URL. |

---

## Part 3. Edge cases by area

### E1. Staff joining, leaving and changing roles

| # | Scenario | Steps | Expected |
|---|---|---|---|
| E1.1 | Teacher leaves mid-term | SA deactivates T3. | T3 can't log in. T3 disappears from students' message lists. P1 reassigns English in 5-A and 9-A to T4, and T4 now sees those classes. Also check whether T3 stays logged in on a session that was already open (Part 4, item 10). |
| E1.2 | Class teacher leaves | SA deactivates T2, the class teacher of 9-A. | 9-A has no one who can take attendance until P1 assigns T4 as class teacher. Students have no class teacher to message until then. Exam scheduling for subjects with no teacher falls back to the class teacher. |
| E1.3 | New principal | SA adds P2. | P1 is deactivated automatically and can't log in. P2 sees all classrooms and students. The marks entry switches reset to off for P2. Check whether open half-yearly or final entry closes during the handover. |
| E1.4 | Former principal returns | SA reactivates P1. | P2 is deactivated. Only one principal is active at any time. |
| E1.5 | Accountant replaced | SA deactivates AC and adds AC2. | Students' Office contact is now AC2. Ledger entries keep the name "Added by AC". |
| E1.6 | One teacher is class teacher of two classes | P1 assigns T1 as class teacher of 9-B while T1 is class teacher of 5-A. | Expected to be refused or to move T1, because a teacher can be class teacher of only one class. Check that the message is clear and not a database error. |
| E1.7 | Teacher's subject is deleted | P1 deletes Science from 9-A after half-yearly marks are entered. | The Science exams, marks and assessments for 9-A are deleted. Admit cards move to a sibling exam. The half-yearly report card now counts only the remaining subjects, and may publish if all of those are complete. Confirm this is what the school wants. |
| E1.8 | Duplicate staff email | SA adds a teacher with an email that already exists. | "Email already in use". |
| E1.9 | Staff password reset | SA → user → change password. | The new password works and the old one doesn't. |

### E2. Students joining and leaving mid-year

| # | Scenario | Steps | Expected |
|---|---|---|---|
| E2.1 | Joins mid-year | On 5 Aug, P1 admits S15 to 9-A with admission date 5 Aug. | Expected: billed from August only. Actual: check whether January to July show as due, with late fees, and block August because of the "pay in order" rule. See Part 4, item 3. Attendance and announcements before August shouldn't show. |
| E2.2 | Joins after half-yearly | S15 (from E2.1) has no half-yearly marks. | Until a teacher enters something for S15, does the class report card stay unpublished for everyone, or only for S15? Check whether teachers can mark S15 as not applicable. |
| E2.3 | Leaves mid-year (transfer certificate) | SA deactivates S05 in October. | S05 can't log in. Check whether S05 still appears in the class list, the attendance sheet, the fee lists and defaulter counts, admit card selection and promotion, and whether S05 still uses a seat. See Part 4, item 9. |
| E2.4 | Leaves with dues | S08 owes September and October, then leaves. | AC can still see and collect the dues. They stay in the reports and are not silently dropped. |
| E2.5 | Rejoins | SA reactivates S05. | Old fees, marks and attendance come back unchanged. |
| E2.6 | Section change mid-year | P1 → Promotion → move S06 from 9-A to 9-B in July, with the same grade. | S06 sees the 9-B timetable, teachers and announcements. Fees paid in 9-A still show as paid. The months still due are billed at 9-B's rate. The half-yearly marks entered in 9-A are still visible. See Part 4, items 6 and 7. |
| E2.7 | Class is full | 9-B (capacity 3) has 3 students. P1 adds a fourth or moves one in. | Refused with "9-B is full (capacity 3)" or "Only 0 seats available". |
| E2.8 | Wrong class at admission | P1 admits S16 to 5-A by mistake, then moves them to 9-A the same day. | No fee rows for 5-A are left behind, and S16's class roll is correct in 9-A. |
| E2.9 | Delete a classroom that has students | P1 deletes 9-B while it still has students. | Refused with "Move or remove all students before deleting this classroom". Try the same with a class whose only students are deactivated. |
| E2.10 | Student edits profile | S01 changes phone and address. P1 changes academic details. | Both changes save. A student can't change their class or admission number. |

### E3. Transport

| # | Scenario | Expected |
|---|---|---|
| E3.1 | Turns transport on mid-year (S11 from September) | After AC turns transport on, AC enters transport fees for September onwards. August and earlier stay unchanged. |
| E3.2 | Turns transport off mid-year (S10 from November) | November onwards drop to ₹0 transport. Check whether existing unpaid months keep the old transport amount after the switch is turned off, and whether AC has to zero them by hand. |
| E3.3 | Route or fare changes for everyone | There is no class-wide transport rate. AC has to edit each student and each month. Count how long this takes for 20 students and report it as a gap if it is painful. |
| E3.4 | Fare changes on a month already paid | AC edits transport on a paid month. Expected: refused, or the receipt doesn't change. |
| E3.5 | Transport fee entered while transport is off | The accountant UI blocks it with "Transport is off for this student". Try the API directly too. |

### E4. Fee structure changes

| # | Scenario | Expected |
|---|---|---|
| E4.1 | Tuition goes up mid-year (₹3,000 to ₹3,300 from October) | Paid months keep ₹3,000. Months that are unbilled and unpaid show ₹3,300. Check months that already have a fee row (for example from F10 or F9) as well. |
| E4.2 | Late fee changes | The new amount applies only to months not yet paid. |
| E4.3 | Annual charge changes after some students paid part of it | Remaining = new total − paid. It can't go negative. |
| E4.4 | Annual expiry date moved later | Before expiry, the overdue balance stops being forced onto the next month. |
| E4.5 | Discount larger than the month's fee | Total doesn't go below ₹0, or the change is refused. |
| E4.6 | Class-wide "other fee" applied twice to the same month | The second amount replaces the first. It isn't added on top. |
| E4.7 | Accountant and student totals agree | For S03, S06 and S09, compare AC → student detail and the student's own Fees screen month by month. They must match exactly. See Part 4, item 1. |
| E4.8 | Previous dues entered by hand | AC enters ₹2,000 previous due on S14's April. The student must pay it with April. |

### E5. Late fees and dates

| # | Scenario | Expected |
|---|---|---|
| E5.1 | Pay on the 10th | No late fee. |
| E5.2 | Pay on the 11th | Late fee added. |
| E5.3 | Month already overdue, paid in the first ten days of the next month | S12 hasn't paid September. On 5 October, September should still carry its late fee. Check whether it disappears until the 11th. See Part 4, item 2. |
| E5.4 | Three months overdue | Each unpaid month gets one late fee. They don't compound. |
| E5.5 | Online payment straddles midnight on the 10th | Start paying at 23:59 on the 10th and finish after midnight. The amount charged is the amount shown when the order was created. |

### E6. Payment failures and money integrity

| # | Scenario | Expected |
|---|---|---|
| E6.1 | Browser closed after Razorpay success, before the confirm call | The Razorpay webhook settles the payment, and the month shows paid on refresh. This needs the webhook URL and secret set up. |
| E6.2 | Webhook and confirm both arrive | Settled once. No double counting in paid amount or income. |
| E6.3 | Fee changed between order and payment | AC adds a discount while S11's Razorpay window is open. The month is settled for what was charged, and the books aren't left with a negative or leftover balance. |
| E6.4 | Two tabs pay the same month | Only one succeeds. The other is refused before charging, or flagged for refund. |
| E6.5 | Counter payment in each mode | Record one payment each in CASH, CARD, CHEQUE and NEFT. Each mode shows correctly on the receipt and in income. |
| E6.6 | Month not billed yet | AC records cash for a future month with no fee row. Refused with "Fee record not found", and the UI explains what to do. |

### E7. Exams, admit cards and marks

| # | Scenario | Expected |
|---|---|---|
| E7.1 | Ineligible student's admit card | P1 manually selects S08, who is not eligible, and downloads. Expected: blocked, or at least warned. See Part 4, item 5. |
| E7.2 | Eligibility restored after payment | S08 pays, AC sets them eligible again, and P1 issues the card. S08 sees it. |
| E7.3 | Exam date changed after cards are issued | P1 changes Maths from 16 Sep to 18 Sep and downloads again. The student's card shows the new date, and the old card is replaced, not kept as a second copy. |
| E7.4 | Subject added after cards are issued | P1 adds Computer to 9-A. New cards are refused until Computer has a date. |
| E7.5 | Marks entry closed mid-way | P1 turns half-yearly entry off while T3 is typing. Saving fails with a clear message, and the marks already saved remain. |
| E7.6 | Marks entry is school-wide | Opening half-yearly entry opens it for every class at once. Confirm the school is happy with that (Part 4, item 8). |
| E7.7 | Partial marks | T2 saves PT-1 only, then comes back later for the rest. Both sittings are kept. |
| E7.8 | Absent for an exam | How does a teacher record "absent" rather than 0? Check that the report card still publishes. |
| E7.9 | Primary vs secondary | 5-A shows grade fields. 9-A shows number fields. A grade code typed into a secondary field is refused. |

### E8. Promotion and year-end

| # | Scenario | Expected |
|---|---|---|
| E8.1 | Detained students | S13 and S14 stay in 9-A. Next session they appear with the new 9-A intake. Their old report card is still reachable. |
| E8.2 | Promote into a class that is too small | 9-A has 12 students and 9-B has room for 3. Refused with "Only 3 seats available". |
| E8.3 | Promote to a lower or same grade | P1 picks 5-A as the target for 9-A students. The UI lists every other class. Expected: at least a warning. |
| E8.4 | Promotion with dues | S08 owes fees and is promoted. Dues still show and can be collected after the move. |
| E8.5 | Promotion before vs after 1 April | Promote one class on 31 March and another on 2 April. Compare what each student's Results page shows. See Part 4, item 7. |
| E8.6 | Class roll after promotion | Promoted students keep their old roll numbers, so 10-A may have duplicate rolls. P1 runs Roll arrange to fix them. |
| E8.7 | Class teacher next year | T2 stays class teacher of 9-A, with the detained students and the new intake. 10-A needs its own class teacher. |
| E8.8 | Final-year class | Grade 12 students leave. There is no "graduate" action, so check what P1 is expected to do (deactivate through SA?). |

### E9. Messaging and notices

| # | Scenario | Expected |
|---|---|---|
| E9.1 | Student replies to the accountant | Reply is disabled. The UI says why. |
| E9.2 | Student wants to ask a subject teacher | Only the class teacher and the principal are listed. If T3 writes first, S01 sees T3's conversation and can reply. |
| E9.3 | Message to a deactivated user | Refused with "That person can no longer receive messages". |
| E9.4 | Message to yourself (API) | Refused. |
| E9.5 | Very long message | Refused above the limit, with a message saying to shorten it or split it. |
| E9.6 | Notice with emergency tag | Shows under Emergency and All on every portal. |
| E9.7 | Accountant tries to post a notice | The accountant has no notice board UI, and the API refuses with 403. |
| E9.8 | Teacher announces to a class they don't teach | T3 posts an announcement to 10-A through the API. Expected: refused. See Part 4, item 11. |

### E10. Access and security

| # | Scenario | Expected |
|---|---|---|
| E10.1 | Wrong portal URL | A student opens `/principal`. Redirected to unauthorized or to login. |
| E10.2 | API with another role's token | A student token calls `/accounts/...`. 403. |
| E10.3 | Another student's data | S01 requests S02's receipt or report card by ID. Refused. |
| E10.4 | Deactivated mid-session | SA deactivates S05 while S05 is logged in. S05 should be logged out on the next request. See Part 4, item 10. |
| E10.5 | Expired reset link | Reset link used after expiry or twice. "Invalid or expired token". |
| E10.6 | Passwords visible to staff | Super Admin → Users and Principal → Classroom students. Check whether passwords are shown or returned in the API response. See Part 4, item 12. |

---

## Part 4. Gaps and suspected bugs found in the code

These come from reading the code, not from running it. Reproduce each one with the related test before you raise it. Paths are relative to each repo's `src/`.

1. **The accountant's balance may include the annual charge every month.**
   - Where: `accounts/accounts.service.ts`, functions `computeFees` and `outstandingFor`.
   - In the accountant's calculation, each month's balance is tuition + annual charge + transport + other + previous dues + late fee − discount.
   - The student's screen (`common/fee-calculation.service.ts`) adds the annual charge only through instalments or the overdue carry.
   - Result: the counter could accept up to ₹12,000 more for a month than the student is shown.
   - Related tests: E4.7, F5–F7.

2. **The late fee depends on today's date, not the month.**
   - Where: `common/fee-calculation.service.ts`.
   - The late fee applies when the month is due and today is after the 10th.
   - Result: on the 1st to the 10th of any month, every older unpaid month loses its late fee.
   - Separately, `upsertStudentMonthlyFee` in `accounts/accounts.service.ts` fixes the late fee at ₹50 or ₹100 instead of the classroom's late fee.
   - Related tests: E5.3, F8.

3. **Students who join mid-year are billed from January.**
   - The fee screens create all twelve months and ignore the admission date.
   - Result: a student admitted in August sees January to July as due, and the "pay in order" rule then blocks them.
   - Related test: E2.1.

4. **Dues don't carry across the year boundary in the same way on both screens.**
   - The accountant's student detail carries last year's unpaid balance into January.
   - The student's Fees screen and the "pay in order" check look at one calendar year only.
   - `endOfMonthRollOver` exists but nothing calls it.
   - Related test: F14.

5. **Admit card eligibility is checked only in the UI.**
   - Where: `principal/principal.service.ts`, function `createAdmitCard`.
   - It never checks `examEligibility`, so a student who is not eligible can still be given a card by selecting them by hand.
   - Related test: E7.1.

6. **Fees after a class change.**
   - Fee rows are keyed by student, classroom, month and year.
   - When a student moves class with a month unpaid, paying it creates a second row under the new class. The old unpaid row may stay visible.
   - Related tests: E2.6, E8.4.

7. **The report card follows the current class.**
   - Results read marks for the student's current classroom and the current session.
   - Promote after 1 April: last year's card is no longer shown.
   - Promote before 1 April: the student's current-session card points at the new class, which has no marks.
   - There is no screen for past report cards.
   - Related tests: G3, E8.5.

8. **Marks entry switches are school-wide.**
   - They are stored on the principal record, not per class.
   - They also reset when a new principal account is created.
   - Related tests: E7.6, E1.3.

9. **Deactivated students are still counted.**
   - Class lists, capacity checks, attendance sheets, fee lists, admit card lists and promotion don't filter on whether the student's account is active.
   - Related tests: E2.3, E2.9.

10. **Deactivation only blocks new logins.**
    - The JWT check (`auth/strategies/jwt.strategy.ts`) doesn't look at whether the account is active.
    - Result: a user who is already logged in keeps access until their token expires.
    - Related tests: E10.4, E1.1.

11. **Announcements aren't checked against the teacher's classes.**
    - Where: `operations/operations.service.ts`, function `createAnnouncement`.
    - Any teacher can post to any classroom ID.
    - Related test: E9.8.

12. **Passwords are returned to staff.**
    - Super Admin's user list and the principal's classroom student list select `password`.
    - Login also still accepts passwords stored in plain text.
    - Confirm whether this is intended. If it is, make sure stored passwords are at least hashed.
    - Related test: E10.6.

13. **Features in the requested flow that don't exist yet:**
    - Students can't submit homework or assignments (C4).
    - There is no bulk "notice to defaulters", and the accountant can't post notices (D2).
    - There is no class-wide transport rate (E3.3).
    - There is no graduate or transfer-certificate action (E8.8).
    - Nothing creates teacher salary payments, so Teacher → Salary will always be empty.

14. **The legacy Razorpay webhook path sets transport fees to the tuition amount.**
    - Where: `razorpay/razorpay-webhook.service.ts`.
    - This only affects old single-month orders.

15. **Failed Razorpay payments stay "pending".**
    - `payment.failed` is only logged and the order is never marked failed.
    - Check that abandoned orders don't clutter the reports or block a retry.
    - Related test: F11.

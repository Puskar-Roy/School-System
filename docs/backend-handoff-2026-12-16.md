# Backend handoff, 16 December 2026

For the backend developer, from the full site test on 16 December. Line numbers are from backend `master` at `d76b572`.

- **Sections 1 to 4: ready to build.**
- **Sections 5 to 8: waiting for the client.** The client has been asked. Don't build these until the answer is filled in.

The code in sections 1 to 4 was applied to a copy of that commit, built, and tested against the real website with a separate database. The backend repo itself has not been changed. No database migration is needed.

**Ready to build**

| # | Change | File | Priority |
|---|---|---|---|
| 1 | Stop students and teachers reading other classes' announcements | `operations.controller.ts`, `operations.service.ts` | High (data exposure) |
| 2 | Refuse promotion to a lower grade | `principal.service.ts` | High |
| 3 | Send the student's photo in their own profile | `student.service.ts` | Medium |
| 4 | Count inactive students in "Admissions in {year}" | `super-admin.service.ts` | Low |

None of these four needs a website change afterwards.

**Waiting for the client**

| # | Question | Who would do the work | Client's answer |
|---|---|---|---|
| 5 | How long should people stay logged in? | Backend, website optional | Pending |
| 6 | Can the class teacher change marks after they're published? | Backend and website | Pending |
| 7 | Can results be published with marks missing? | Backend | Pending |
| 8 | Should a subject keep all its teachers when it's renamed? | Website, backend only for option B | Pending |

---

## 1. Announcements: check who is asking

**Problem.** `GET /operations/announcements/:classroomId` has no role or class check. Any logged-in user can read any class's announcements by changing the ID in the URL. The website only ever asks for the user's own classes.

**Required behaviour**

| Caller | Allowed |
|---|---|
| Student | Own current class only, otherwise 403 |
| Teacher | Classes where they are the class teacher or teach a subject, otherwise 403 |
| Principal, Super Admin | Any class |
| Accountant | 403 (the Accounts portal doesn't use announcements) |

This follows the check already in `getClassroomTeachers` (`operations.service.ts:577`). The teacher rule matches the one for posting, in `createAnnouncement` (`:116`).

**`src/operations/operations.controller.ts:21`**

```diff
     @Get('announcements/:classroomId')
+    @Roles(Role.STUDENT, Role.TEACHER, Role.PRINCIPAL, Role.SUPER_ADMIN)
     @ApiOperation(...)
-    getAnnouncements(@Param('classroomId') classroomId: string) {
-        return this.operationsService.getAnnouncements(classroomId);
+    getAnnouncements(@Req() req: any, @Param('classroomId') classroomId: string) {
+        return this.operationsService.getAnnouncements(classroomId, { userId: req.user.sub, role: req.user.role });
     }
```

**`src/operations/operations.service.ts:92`**

```diff
-    async getAnnouncements(classroomId: string) {
+    /** A student sees only their own class; a teacher only classes they teach. */
+    async getAnnouncements(classroomId: string, viewer: { userId: string; role: string }) {
+        if (viewer.role === 'STUDENT') {
+            const student = await this.prisma.student.findUnique({ where: { userId: viewer.userId }, select: { classroomId: true } });
+            if (student?.classroomId !== classroomId) throw new ForbiddenException('You can only see the announcements of your own classroom');
+        }
+        if (viewer.role === 'TEACHER') {
+            const taught = await this.prisma.classroom.count({
+                where: {
+                    id: classroomId,
+                    OR: [
+                        { classTeacher: { userId: viewer.userId } },
+                        { subjects: { some: { teachers: { some: { teacher: { userId: viewer.userId } } } } } },
+                    ],
+                },
+            });
+            if (!taught) throw new ForbiddenException('You can only see the announcements of classes you teach');
+        }
+
         return this.prisma.announcement.findMany({
```

**Tested:** student's own class 200, another class 403; teacher's four classes 200, another class 403; principal and Super Admin 200; accountant 403.

---

## 2. Promotion: refuse a lower grade

**Problem.** A principal can move a student from Class 9 to Class 5. Neither promotion endpoint compares grades:

- `POST /principal/promote` (`promoteStudents`, `principal.service.ts:1360`), which the website uses
- `POST /principal/students/:studentId/promote` (`promoteStudent`, `:638`)

`GET /principal/classrooms/:classroomId/next-classes` (`getNextClassrooms`, `:1337`) also offers every class, so lower grades appear in the website's list. The website only shows a warning.

**Required behaviour**

- A higher grade is allowed.
- The same grade is allowed, because this is how students change section.
- A lower grade returns 400 and moves nobody. In a bulk request, one student who would move down rejects the whole request.
- `next-classes` returns only classes of the same or a higher grade.

Compare with `gradeOrderOf(grade)`, already imported in this file, rather than the stored `gradeOrder` column. It puts Nursery, LKG and UKG before Class 1.

**`src/principal/principal.service.ts`**

```diff
+    /** Students move up a grade, or to another section of the same grade; never down. */
+    private assertNotLowerGrade(from: { name: string; grade: string }, to: { name: string; grade: string }) {
+        if (gradeOrderOf(to.grade) < gradeOrderOf(from.grade)) {
+            throw new BadRequestException(`${to.name} is a lower grade than ${from.name}. Students can only be moved to the same grade or a higher one.`);
+        }
+    }
+
     async promoteStudent(data: { studentId: string; newClassroomId: string }) {
         const [student, newClassroom] = await Promise.all([
-            this.prisma.student.findUnique({ where: { id: data.studentId } }),
+            this.prisma.student.findUnique({ where: { id: data.studentId }, include: { classroom: { select: { name: true, grade: true } } } }),
             this.prisma.classroom.findUnique({ where: { id: data.newClassroomId } }),
         ]);
         ...
         if (newClassroom.id === student.classroomId) throw new BadRequestException('The student is already in this class');
+        this.assertNotLowerGrade(student.classroom, newClassroom);
```

In `getNextClassrooms`:

```diff
-        return classrooms.map((cls) => ({
+        return classrooms.filter((cls) => gradeOrderOf(cls.grade) >= gradeOrderOf(current.grade)).map((cls) => ({
```

In `promoteStudents`, before `keepFeesWithCurrentClass`, so a refused request changes nothing:

```diff
-            include: { classroom: { select: { name: true } } },
+            include: { classroom: { select: { name: true, grade: true } } },
         });
         if (!students.length) throw new BadRequestException(...);
+        for (const student of students) this.assertNotLowerGrade(student.classroom, targetClassroom);
         await this.keepFeesWithCurrentClass(students.map((student) => student.id));
```

**Tested:** Class 9 to 5 returns 400 on both endpoints; Class 9A to 9B and Class 9 to 10 return 201. The website's list for Class 9A shows only 9B, 9C and Classes 10 to 12.

**Confirm before releasing.** Today, moving a student back down is the only way to undo a mistaken promotion. With this change, nobody can do that from the website. If the school needs an undo, it should be a separate action (for example, Super Admin only) and not an exception to this rule.

---

## 3. Student profile: include the photo

**Problem.** `GET /student/profile` leaves out `profileImage`, so students see a placeholder icon. The photo is saved, and the Super Admin and principal can already see it. The website already reads `personal.profileImage` on the profile page and in the sidebar.

**`src/student/student.service.ts:151`**, in `getFullProfile`:

```diff
             personal: {
                 ...
                 residentialAddress: student.residentialAddress,
+                profileImage: student.profileImage ?? null,
             },
```

**Tested:** with a photo set, it appears on the profile page and in the sidebar at phone, tablet and desktop widths. Without one, the placeholder stays.

---

## 4. Super Admin dashboard: admissions count

**Background.** The client wants dashboard totals to include inactive people. Total Students and Total Teachers are already fixed in the website, which now counts the full user list. Please leave `totalStudents` and `totalTeachers` in `GET /super-admin/dashboard-kpis` as they are.

**Problem.** "Admissions in {year}" still leaves out students who were admitted this year and later deactivated. The user list has no admission year, so the website can't count them.

**`src/super-admin/super-admin.service.ts:102`**, in `getDashboardKpis`:

```diff
-            this.prisma.student.count({ where: { ...active, admissionYear: new Date().getFullYear() } }),
+            this.prisma.student.count({ where: { admissionYear: new Date().getFullYear() } }),
```

Update the "Active people only" comment above the method to match.

**Tested:** the figure matches the database count of students with that admission year.

---

# Waiting for the client

Each section gives what happens today, the options, and a suggestion to use if the client has no preference. The options below have not been built or tested.

## 5. Automatic logout after 60 minutes

**Today.** A login lasts 60 minutes from sign-in, even while the person is working (`expiresIn: '60m'`, `src/auth/auth.module.ts:21`). There is no way to renew it. The next request then gets a 401 and the website goes to the login page, so a teacher loses any marks they haven't saved.

**Question for the client.** How long should people stay logged in?

| Option | Work |
|---|---|
| A. Keep 60 minutes | None on the server. The website could warn people before the time is up. |
| B. A longer fixed time, such as a school day (10 hours) | Change `expiresIn`. |
| C. Log out only after a period of no activity | Add an endpoint that renews the token. The website calls it while the person is active. |

**Suggestion:** B. It is one line, and a deactivated account still loses access immediately because `jwt.strategy.ts` checks `isActive` on every request. The downside is that someone who forgets to log out of a shared computer stays logged in for longer.

## 6. Changing marks after they are published

**Today.** `saveStudentAssessment` (`src/teacher/teacher.service.ts:733`) checks that marks entry is switched on and that the caller is the class teacher. It doesn't check whether the results are published. A change shows on the student's report card immediately, and clearing a mark hides that exam's results from the student.

**Question for the client.** Once results are published, can the class teacher still change marks?

| Option | Work |
|---|---|
| A. Yes, as today | None. |
| B. No. The principal withdraws the results first, the teacher corrects them, and the principal publishes again | Refuse the save when that class, session and exam is `PUBLISHED`, including when it is scheduled for later. Withdrawing already exists: `POST /principal/results/publication/withdraw`. |

**Suggestion:** B. Return a 409 with a message such as "These results are published. Ask the principal to withdraw them before changing marks." The website would then also make the marks sheet read-only. While results are withdrawn, the whole class can't see them.

## 7. Publishing with marks missing

**Today.** `submitReview` (`src/common/result-publication.service.ts:126`) refuses incomplete marks, but `publish` (`:151`) doesn't check again. If a mark is cleared during review, the results still publish, and the affected student sees "Not published yet" instead of that exam's results.

**Question for the client.** If a mark is missing when the principal publishes, what should happen?

| Option | Work |
|---|---|
| A. Publish anyway, as today. Students with missing marks see their results once the marks are filled in | None. |
| B. Refuse to publish until every mark is in | In `publish`, run the same `completeness` check as `submitReview` and return the same 400 message. |

**Suggestion:** B. It applies the rule that already exists at the review step. A scheduled release is checked when the principal schedules it, so a mark cleared after that could still be missing at release. Option B in section 6 closes that gap.

## 8. Renaming a subject removes co-teachers

**Today.** The principal's edit form holds one teacher, and the website sends that teacher's ID with every save, including a simple rename. When `updateSubject` (`src/principal/principal.service.ts:530`) receives a `teacherId`, it deletes all the subject's teachers and adds only that one. Without a `teacherId`, it keeps them all.

**Question for the client.** When the principal edits a subject with two teachers, should both stay, and should the principal be able to change both?

| Option | Work |
|---|---|
| A. Keep all teachers on a rename. Choosing a different teacher still replaces them all | Website only: send `teacherId` only when it was changed. |
| B. Let the principal choose several teachers for a subject | Backend: accept `teacherIds: string[]` on `PATCH /principal/subjects/:subjectId` and pass it to `SubjectAssignmentService.updateSubject`, which already supports it. Website: allow several teachers in the form. |

**Suggestion:** A now, since it needs no backend work. Add B if the client wants it.

---

## Already fixed in the website

- **Student Reset Password.** The page sent the login token to `POST /auth/reset-password`, which only accepts the emailed token. It now emails the student a reset link through `POST /auth/forgot-password`. This needs `SMTP_USER`, `SMTP_PASS` and `FRONTEND_URL` to be set on the server.
- **Paid months showing ₹0 or "No fees have been set".** The website now shows `paidAmount` for paid months. Please keep `totalAmount` as the amount still owed.

## Please don't change

Passwords stay in plain text with no hashing. This is a client requirement.

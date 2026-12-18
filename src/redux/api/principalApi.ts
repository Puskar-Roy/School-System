import { baseApi } from './baseApi';

export interface PrincipalPersonal {
    fullName: string;
    dob: string;
    gender: string;
    residentialAddress: string;
    nationality: string | null;
    caste: string | null;
    isPwd: boolean;
    aadharNo: string | null;
    identificationMark: string | null;
    primaryContact: string;
    secondaryContact: string | null;
    email: string | null;
    bloodGroup: string | null;
}

export interface PrincipalOfficial {
    designation: string | null;
    department: string | null;
}

export interface PrincipalFullProfile {
    halfYearlyMarksEntryEnabled?: boolean;
    finalMarksEntryEnabled?: boolean;
    id: string;
    fullName: string;
    dob: string;
    gender: string;
    residentialAddress: string;
    nationality: string | null;
    caste: string | null;
    isPwd: boolean;
    aadharNo: string | null;
    identificationMark: string | null;
    primaryContact: string;
    secondaryContact: string | null;
    email: string | null;
    designation: string | null;
    department: string | null;
    userEmail: string;
    profileImage: string | null;
}

export interface ClassroomSummary {
    id: string;
    name: string;
    grade: string;
    section: string;
    classType: 'PRIMARY' | 'SECONDARY';
    capacity: number;
    total: number;
    classTeacher: { id: string; fullName: string; employeeId: string } | null;
}

export interface ClassroomStudent {
    id: string;
    admissionNo: string;
    fullName: string;
    email: string;
    password?: string;
    isActive: boolean;
    dob: Date;
    gender: string;
    residentialAddress: string;
    primaryContact: string;
    parentName?: string;
    parentContact?: string;
    rollNumber?: string | null;
    classRoll?: number | null;
    profileImage?: string | null;
    examEligibility: boolean;
    classroom?: { id: string; name: string; grade: string; section: string };
    attendancePercentage?: number;
    averageMarks?: number;
    feeStatus?: 'CLEARED' | 'PENDING' | 'OVERDUE';
}

export interface AdmitCardScheduleEntry {
    subjectId: string;
    subjectName: string;
    examDate: string | null;
}

export interface AdmitCardPreview {
    studentId: string;
    studentName: string;
    admissionNumber: string;
    rollNumber: string | null;
    classroom: { grade: string; section: string; name: string };
    examName: string;
    examDate: string | null;
    examSubject: string | null;
    subjects: string[];
    examSchedule: AdmitCardScheduleEntry[];
    profileImage: string | null;
    center: string;
    issuedAt: string;
    svg?: string;
}

export interface StudentListItem {
    studentId: string;
    admissionNumber: string;
    fullName: string;
    classroomId: string;
    classroomName: string;
    section: string;
    attendance: string | null;
    avgMarks: number | null;
    feeStatus: 'PAID' | 'UNPAID' | 'PARTIAL';
}

export interface TeacherSummary {
    id: string;
    fullName: string;
    employeeId: string;
    gender: string | null;
    designation: string | null;
    department: string | null;
    primaryContact: string | null;
    email: string | null;
    status: string;
    isActive: boolean;
    isClassTeacher: boolean;
    classTeacherOf: { name: string; grade: string; section: string } | null;
    subjects: { subjectName: string; classroomName: string }[];
}

export interface SubjectSummary {
    id: string;
    name: string;
    classroom: { id: string; name: string; grade: string; section: string };
    teachers: { id: string; fullName: string; employeeId: string }[];
}

export type ResultExamType = 'HALF_YEARLY' | 'FINAL';

/** Where one class's results for one exam stand. SCHEDULED: published with a release time still to come. */
export type ResultPhase = 'DRAFT' | 'IN_REVIEW' | 'SCHEDULED' | 'PUBLISHED';

export interface ResultPublication {
    classroomId: string;
    classroomName: string;
    session: string;
    examType: ResultExamType;
    status: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED';
    phase: ResultPhase;
    submittedAt: string | null;
    scheduledAt: string | null;
    publishedAt: string | null;
    marks: {
        totalSubjects: number;
        totalStudents: number;
        completeStudents: number;
        isComplete: boolean;
        /** The first 50 students with marks missing. */
        incomplete: Array<{ studentId: string; fullName: string; classRoll: number | null; missingSubjects: string[] }>;
    };
    canSubmitReview: boolean;
    canPublish: boolean;
}

export interface AdmitCardRelease {
    classroomId: string;
    examType: ResultExamType;
    /** Cards generated so far for this class and exam. */
    cardsIssued: number;
    /** Null: no release time is set, so issued cards are visible. */
    releaseAt: string | null;
    /** True when cards of this class and exam have different release times. */
    mixed: boolean;
    releasedCards: number;
}

export interface SchoolSettings {
    attendanceEditWindowHours: number;
}

export const principalApi = baseApi.injectEndpoints({
    // Dev hot reload can evaluate this module twice; re-injecting the same endpoints is expected there.
    overrideExisting: process.env.NODE_ENV === "development",
    endpoints: (builder) => ({
        // Active super admin, accountants and teachers the principal can message.
        getPrincipalMessageRecipients: builder.query<Array<{ id: string; name: string; role: string }>, void>({
            query: () => ({ url: '/principal/message-recipients', method: 'GET' }),
        }),

        getAllClassrooms: builder.query<ClassroomSummary[], void>({
            query: () => ({ url: '/principal/classrooms', method: 'GET' }),
            providesTags: ['Classroom'],
        }),
        createClassroom: builder.mutation<ClassroomSummary, { name: string; grade: string; section: string; capacity: number; classType: 'PRIMARY' | 'SECONDARY' }>({
            query: (body) => ({ url: '/principal/classrooms', method: 'POST', body }),
            invalidatesTags: ['Classroom'],
        }),
        deleteClassroom: builder.mutation<{ id: string }, string>({
            query: (classroomId) => ({ url: `/principal/classrooms/${classroomId}`, method: 'DELETE' }),
            invalidatesTags: ['Classroom'],
        }),

        getClassroom: builder.query<ClassroomSummary, string>({
            query: (classroomId) => ({ url: `/principal/classrooms/${classroomId}`, method: 'GET' }),
        }),

        getClassroomStudents: builder.query<ClassroomStudent[], string>({
            query: (classroomId) => ({ url: `/principal/classrooms/${classroomId}/students`, method: 'GET' }),
            providesTags: (_result, _error, classroomId) => [{ type: 'ClassroomStudents', id: classroomId }],
        }),

        getNextClassrooms: builder.query<ClassroomSummary[], string>({
            query: (classroomId) => ({ url: `/principal/classrooms/${classroomId}/next-classes`, method: 'GET' }),
        }),

        getAllStudents: builder.query<StudentListItem[], void>({
            query: () => ({ url: '/principal/students', method: 'GET' }),
        }),

        getAllTeachers: builder.query<TeacherSummary[], void>({
            query: () => ({ url: '/principal/teachers', method: 'GET' }),
        }),

        getSubjectsByClassroom: builder.query<SubjectSummary[], string>({
            query: (classroomId) => ({ url: `/principal/subjects/${classroomId}`, method: 'GET' }),
            providesTags: ['Subject'],
        }),

        getExamSchedule: builder.query<AdmitCardScheduleEntry[], { classroomId: string; examType: string }>({
            query: ({ classroomId, examType }) => ({
                url: `/principal/classrooms/${classroomId}/exam-schedule?examType=${encodeURIComponent(examType)}`,
                method: 'GET',
            }),
            providesTags: (_result, _error, arg) => [{ type: 'ExamSchedule', id: `${arg.classroomId}:${arg.examType}` }],
        }),

        setExamSchedule: builder.mutation<AdmitCardScheduleEntry[], { classroomId: string; examType: string; schedule: Array<{ subjectId: string; examDate: string }> }>({
            query: (body) => ({ url: '/principal/exam-schedule', method: 'POST', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'ExamSchedule', id: `${arg.classroomId}:${arg.examType}` }],
        }),

        updateExamSchedule: builder.mutation<AdmitCardScheduleEntry[], { classroomId: string; examType: string; schedule: Array<{ subjectId: string; examDate: string }> }>({
            query: (body) => ({ url: '/principal/exam-schedule', method: 'PATCH', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'ExamSchedule', id: `${arg.classroomId}:${arg.examType}` }],
        }),

        assignClassTeacher: builder.mutation<unknown, { teacherId: string; classroomId: string }>({
            query: (body) => ({ url: '/principal/class-teacher', method: 'POST', body }),
            invalidatesTags: ['Classroom'],
        }),

        addSubjectWithTeacher: builder.mutation<unknown, { subjectName: string; classroomId: string; teacherId: string }>({
            query: (body) => ({ url: '/principal/subjects', method: 'POST', body }),
            invalidatesTags: ['Subject'],
        }),

        updateSubject: builder.mutation<unknown, { subjectId: string; name: string; teacherId?: string }>({
            query: ({ subjectId, ...body }) => ({ url: `/principal/subjects/${subjectId}`, method: 'PATCH', body }),
            invalidatesTags: ['Subject'],
        }),

        deleteSubject: builder.mutation<unknown, string>({
            query: (subjectId) => ({ url: `/principal/subjects/${subjectId}`, method: 'DELETE' }),
            invalidatesTags: ['Subject'],
        }),

        getPrincipalProfile: builder.query<PrincipalFullProfile, void>({
            query: () => ({ url: '/principal/profile', method: 'GET' }),
            providesTags: ['PrincipalProfile'],
            transformResponse: (res: PrincipalFullProfile & { user?: { email?: string }; email?: string }) => ({
                ...res,
                userEmail: res.user?.email ?? res.email,
            }),
        }),
        updateMarksEntrySetting: builder.mutation<{ enabled: boolean }, { examType: 'HALF_YEARLY' | 'FINAL'; enabled: boolean }>({
            query: (body) => ({ url: '/principal/marks-entry-setting', method: 'PATCH', body }),
            invalidatesTags: ['PrincipalProfile'],
        }),

        addStudent: builder.mutation<unknown, {
            admissionDate?: string;
            userEmail: string;
            password: string;
            admissionNumber: string;
            admissionYear: number;
            rollNumber?: string;
            classRoll?: number;
            fullName: string;
            dob: string;
            gender: string;
            residentialAddress: string;
            primaryContact: string;
            secondaryContact?: string;
            nationality?: string;
            caste?: string;
            isPwd?: boolean;
            aadharNo?: string;
            identificationMark?: string;
            transportOpted?: boolean;
            parentName?: string;
            parentContact?: string;
            classroomId: string;
        }>({
            query: (body) => ({ url: '/principal/students', method: 'POST', body }),
        }),

        // PATCH /principal/students/:id/personal and /academic (existing endpoints). Only the fields sent are changed.
        updateStudentPersonal: builder.mutation<unknown, { studentId: string; data: { fullName?: string; dob?: string; gender?: string; residentialAddress?: string; primaryContact?: string; secondaryContact?: string; email?: string } }>({
            query: ({ studentId, data }) => ({ url: `/principal/students/${studentId}/personal`, method: 'PATCH', body: data }),
            invalidatesTags: ['StudentDetail'],
        }),
        updateStudentAcademic: builder.mutation<unknown, { studentId: string; data: { parentName?: string; parentContact?: string } }>({
            query: ({ studentId, data }) => ({ url: `/principal/students/${studentId}/academic`, method: 'PATCH', body: data }),
            invalidatesTags: ['StudentDetail'],
        }),

        promoteStudents: builder.mutation<unknown, { studentIds: string[]; targetClassroomId: string }>({
            query: (body) => ({ url: '/principal/promote', method: 'POST', body }),
        }),

        // The photo printed on the student's admit card and report card (image as a data URL).
        uploadStudentPhoto: builder.mutation<{ success: boolean; studentId: string; imageUrl: string }, { studentId: string; classroomId: string; imageUrl: string }>({
            query: ({ studentId, imageUrl }) => ({ url: `/principal/students/${studentId}/profile-image`, method: 'POST', body: { imageUrl } }),
            invalidatesTags: (_result, _error, arg) => ['StudentDetail', { type: 'ClassroomStudents', id: arg.classroomId }],
        }),

        getStudentAdmitCardPreview: builder.query<AdmitCardPreview, { studentId: string; examType: string }>({
            query: ({ studentId, examType }) => ({
                url: `/principal/students/${studentId}/admit-card-preview?examType=${encodeURIComponent(examType)}`,
                method: 'GET',
            }),
        }),

        createAdmitCard: builder.mutation<Blob, { studentId: string; examType: 'HALF_YEARLY' | 'FINAL' }>({
            query: (body) => ({
                url: '/principal/admit-cards',
                method: 'POST',
                body,
                // fetchBaseQuery only understands 'json' | 'text' | 'content-type'
                // or a function; the string 'blob' was silently not applied, so the
                // page received a non-Blob and the download failed.
                responseHandler: (response: Response) => response.blob(),
            }),
        }),

        // ── Results: review, publish, withdraw (one class and one exam at a time) ──
        getResultPublication: builder.query<ResultPublication, { classroomId: string; examType: ResultExamType }>({
            query: (params) => ({ url: '/principal/results/publication', method: 'GET', params }),
            providesTags: (_result, _error, arg) => [{ type: 'ResultPublication', id: `${arg.classroomId}:${arg.examType}` }],
        }),
        submitResultReview: builder.mutation<ResultPublication, { classroomId: string; examType: ResultExamType }>({
            query: (body) => ({ url: '/principal/results/publication/submit-review', method: 'POST', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'ResultPublication', id: `${arg.classroomId}:${arg.examType}` }],
        }),
        // Leave scheduledAt out to publish straight away.
        publishResults: builder.mutation<ResultPublication, { classroomId: string; examType: ResultExamType; scheduledAt?: string }>({
            query: (body) => ({ url: '/principal/results/publication/publish', method: 'POST', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'ResultPublication', id: `${arg.classroomId}:${arg.examType}` }],
        }),
        withdrawResults: builder.mutation<ResultPublication, { classroomId: string; examType: ResultExamType }>({
            query: (body) => ({ url: '/principal/results/publication/withdraw', method: 'POST', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'ResultPublication', id: `${arg.classroomId}:${arg.examType}` }],
        }),

        // ── Admit-card release (applies to cards already generated) ──
        getAdmitCardRelease: builder.query<AdmitCardRelease, { classroomId: string; examType: ResultExamType }>({
            query: (params) => ({ url: '/principal/admit-cards/release', method: 'GET', params }),
            providesTags: (_result, _error, arg) => [{ type: 'AdmitCardRelease', id: `${arg.classroomId}:${arg.examType}` }],
        }),
        // releaseAt null: visible to students straight away.
        setAdmitCardRelease: builder.mutation<{ releaseAt: string | null; updated: number }, { classroomId: string; examType: ResultExamType; releaseAt: string | null }>({
            query: (body) => ({ url: '/principal/admit-cards/release', method: 'PATCH', body }),
            invalidatesTags: (_result, _error, arg) => [{ type: 'AdmitCardRelease', id: `${arg.classroomId}:${arg.examType}` }],
        }),

        getPrincipalSchoolSettings: builder.query<SchoolSettings, void>({
            query: () => ({ url: '/principal/settings', method: 'GET' }),
            providesTags: ['SchoolSettings'],
        }),
        updatePrincipalSchoolSettings: builder.mutation<SchoolSettings, SchoolSettings>({
            query: (body) => ({ url: '/principal/settings', method: 'PATCH', body }),
            invalidatesTags: ['SchoolSettings'],
        }),

        rollArrangeByName: builder.mutation<{ count: number }, { classroomId: string }>({
            query: ({ classroomId }) => ({
                url: `/principal/classrooms/${classroomId}/roll-arrange`,
                method: 'POST',
            }),
        }),
    }),
});

export const {
    useGetPrincipalProfileQuery,
    useGetPrincipalMessageRecipientsQuery,
    useUpdateMarksEntrySettingMutation,
    useGetAllClassroomsQuery,
    useCreateClassroomMutation,
    useDeleteClassroomMutation,
    useGetClassroomQuery,
    useGetClassroomStudentsQuery,
    useAddStudentMutation,
    useGetNextClassroomsQuery,
    usePromoteStudentsMutation,
    useUpdateStudentPersonalMutation,
    useUpdateStudentAcademicMutation,
    useGetAllStudentsQuery,
    useGetAllTeachersQuery,
    useGetSubjectsByClassroomQuery,
    useGetExamScheduleQuery,
    useSetExamScheduleMutation,
    useUpdateExamScheduleMutation,
    useAssignClassTeacherMutation,
    useAddSubjectWithTeacherMutation,
    useUpdateSubjectMutation,
    useDeleteSubjectMutation,
    useUploadStudentPhotoMutation,
    useGetStudentAdmitCardPreviewQuery,
    useCreateAdmitCardMutation,
    useRollArrangeByNameMutation,
    useGetResultPublicationQuery,
    useSubmitResultReviewMutation,
    usePublishResultsMutation,
    useWithdrawResultsMutation,
    useGetAdmitCardReleaseQuery,
    useSetAdmitCardReleaseMutation,
    useGetPrincipalSchoolSettingsQuery,
    useUpdatePrincipalSchoolSettingsMutation,
} = principalApi;

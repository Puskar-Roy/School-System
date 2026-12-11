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

export interface UpdatePrincipalProfilePayload {
    fullName?: string;
    dob?: string;
    gender?: string;
    residentialAddress?: string;
    primaryContact?: string;
    secondaryContact?: string;
    email?: string;
    designation?: string;
    department?: string;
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

        updatePrincipalProfile: builder.mutation<{ id: string; fullName: string }, UpdatePrincipalProfilePayload>({
            query: (body) => ({ url: '/principal/update-profile', method: 'PATCH', body }),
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

        uploadProfileImage: builder.mutation<{ success: boolean; imageUrl: string }, { imageUrl: string }>({
            query: (body) => ({ url: '/upload/profile-image', method: 'POST', body }),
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
    useUpdatePrincipalProfileMutation,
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
    useUploadProfileImageMutation,
    useGetStudentAdmitCardPreviewQuery,
    useCreateAdmitCardMutation,
    useRollArrangeByNameMutation,
} = principalApi;

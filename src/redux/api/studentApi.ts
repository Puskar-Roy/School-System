import { baseApi } from './baseApi';

// ─── Types ──────────────────────────────────────────────────────────

export interface StudentPersonal {
  fullName: string;
  dob: string;
  gender: string;
  nationality: string | null;
  caste: string | null;
  aadharNo: string | null;
  email: string | null;
  isPwd: boolean;
  primaryContact: string;
  secondaryContact: string | null;
  identificationMark: string | null;
  residentialAddress: string;
  profileImage: string | null;
}

export interface StudentAcademic {
  admissionNumber: string;
  admissionYear: number;
  admissionDate: string;
  rollNumber: string | null;
  classRoll: number | null;
  passingYear: number | null;
  transportOpted: boolean;
  parentName: string | null;
  parentContact: string | null;
}

export interface CurrentClass {
  id: string;
  name: string;
  grade: string;
  section: string;
}

export interface ExamSubject {
  name: string;
}

export interface ExamClassroom {
  name: string;
  grade: string;
}

export interface ExamInfo {
  id: string;
  name: string;
  examDate: string;
  submissionOpen: boolean;
  subject: ExamSubject;
  classroom: ExamClassroom;
}

export interface MarkEntry {
  id: string;
  score: number;
  examId: string;
  studentId: string;
  exam: ExamInfo;
}

export interface StudentProfileResponse {
  personal: StudentPersonal;
  academic: StudentAcademic;
  currentClass: CurrentClass;
  userEmail: string;
  marksByClass: Record<string, MarkEntry[]>;
}

export interface DashboardClassroom {
  id: string;
  name: string;
  classTeacher: string | null;
  studentCount: number;
  subjectCount: number;
  noticeCount: number;
}

export interface UpcomingOnlineClass {
  id: string;
  topic: string;
  meetingLink: string;
  date: string;
}

export interface LatestExam {
  id: string;
  name: string;
  examDate: string;
}

export interface DashboardResponse {
  classroom: DashboardClassroom;
  upcomingOnlineClasses: UpcomingOnlineClass[];
  latestExams: LatestExam[];
}

export interface ExamAdmitCard {
  fileUrl: string;
  issuedAt: string;
}

export interface ExamResultInfo {
  fileUrl: string;
  publishedAt: string;
}

export interface StudentExam {
  id: string;
  name: string;
  examDate: string;
  submissionOpen: boolean;
  subject: string;
  admitCard: ExamAdmitCard | null;
  result: ExamResultInfo | null;
}

export interface ExamsResponse {
  exams: StudentExam[];
}
export interface StudentAdmitCard { id: string; issuedAt: string; fileUrl: string; svgUrl: string | null; examName: string; examDate: string; releaseAt?: string | null; }

/** An admit card that is ready but not visible yet (GET /student/admit-cards/upcoming). */
export interface UpcomingAdmitCard { id: string; examName: string; examDate: string; releaseAt: string; }

// ─── Student Payment ────────────────────────────────────────────────

export interface MonthlyFeeRecord {
  id: string;
  month: number;
  year: number;
  /** False for months before the student's admission: nothing to pay. */
  billable: boolean;
  /** What is still owed on the month's own charges (totalAmount adds any overdue annual balance). */
  monthlyDue: number;
  tuitionFees: number;
  annualCharges: number;
  annualContributionRequired: number;
  transportFees: number;
  otherFees: number;
  penalty: number;
  discount: number;
  /** What is still owed on the month: 0 once it is paid. */
  totalAmount: number;
  isPaid: boolean;
  /** Everything received for the month, including any annual-fee instalment (annualPaid). */
  paidAmount: number;
  annualPaid?: number;
  paidAt: string | null;
  receiptUrl: string | null;
  paymentId: string | null;
}

export interface AnnualFeeSummary {
  total: number;
  paid: number;
  remaining: number;
  expiryDate: string | null;
  isOverdue: boolean;
  isConfigured: boolean;
}

export interface StudentMonthlyFeesResponse {
  year: number;
  annualSummary: AnnualFeeSummary;
  fees: MonthlyFeeRecord[];
  /** Unpaid months of earlier years. They have to be paid before this year's months. */
  earlierDues: Array<{ year: number; month: number; amount: number }>;
  earlierDueTotal: number;
}

export interface RazorpayOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  receipt: string;
  paymentReference: string;
}

export interface PaymentReceipt {
  receiptNumber: string;
  paidAt: string;
  student: {
    admissionNumber: string;
    fullName: string;
    parentName?: string | null;
    className: string;
    section: string;
  };
  academicSession: string;
  feesForPeriod: string;
  fees: {
    application: number;
    admission: number;
    security: number;
    annual: number;
    tuition: number;
    transport: number;
    stationery: number;
    miscellaneous: number;
  };
  total: number;
  paymentMode: string;
}

// ─── API ───────────────────────────────────────────────────────────

export interface ReportCardExamStatus {
  completedSubjects: number;
  totalSubjects: number;
  /** True once every subject is fully entered for this exam. */
  complete: boolean;
  /** Where the principal's review stands. SCHEDULED: will be released at `scheduledAt`. */
  status: 'DRAFT' | 'IN_REVIEW' | 'SCHEDULED' | 'PUBLISHED';
  scheduledAt: string | null;
  publishedAt: string | null;
  /** True once the marks are complete and the principal has published them. */
  released: boolean;
}

export interface StudentReportCard {
  session: string;
  classType: 'PRIMARY' | 'SECONDARY';
  classroomName: string;
  studentName: string;
  exams: { HALF_YEARLY: ReportCardExamStatus; FINAL: ReportCardExamStatus };
  available: boolean;
  issuedOn: string | null;
  svg: string | null;
}

/** One entry of GET /student/report-cards: a session and class the student has results in. */
export interface StudentReportCardEntry {
  session: string;
  classroomId: string;
  classroomName: string;
  classType: 'PRIMARY' | 'SECONDARY';
  /** The current session and the student's current class. */
  isCurrent: boolean;
  exams: { HALF_YEARLY: ReportCardExamStatus; FINAL: ReportCardExamStatus };
  available: boolean;
}

export const studentApi = baseApi.injectEndpoints({
  // Dev hot reload can evaluate this module twice; re-injecting the same endpoints is expected there.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (builder) => ({
    getProfile: builder.query<StudentProfileResponse, void>({
      query: () => ({ url: '/student/profile', method: 'GET' }),
    }),

    getDashboard: builder.query<DashboardResponse, void>({
      query: () => ({ url: '/student/dashboard', method: 'GET' }),
    }),

    getExams: builder.query<StudentExam[], void>({
      query: () => ({ url: '/student/exams', method: 'GET' }),
    }),
    getAdmitCards: builder.query<StudentAdmitCard[], void>({ query: () => ({ url: '/student/admit-cards', method: 'GET' }) }),
    getUpcomingAdmitCards: builder.query<UpcomingAdmitCard[], void>({ query: () => ({ url: '/student/admit-cards/upcoming', method: 'GET' }) }),

    // Report card for the current session; refetched on every visit so newly released results appear.
    getReportCard: builder.query<StudentReportCard, void>({ query: () => ({ url: '/student/report-card', method: 'GET' }) }),

    // Every session and class the student has results in (newest first), plus the current one.
    listReportCards: builder.query<StudentReportCardEntry[], void>({ query: () => ({ url: '/student/report-cards', method: 'GET' }) }),
    // A past (or current) report card by session and class; same shape as getReportCard.
    getReportCardFor: builder.query<StudentReportCard, { session: string; classroomId: string }>({
      query: ({ session, classroomId }) => ({
        url: `/student/report-cards/${encodeURIComponent(session)}/${encodeURIComponent(classroomId)}`,
        method: 'GET',
      }),
    }),

    getMessageRecipients: builder.query<Array<{ id: string; name: string; role: string }>, void>({
      query: () => ({ url: '/student/message-recipients', method: 'GET' }),
    }),

    // Monthly fee breakdown
    getMonthlyFees: builder.query<StudentMonthlyFeesResponse, number | void>({
      query: (year) => ({ url: `/student/fees/monthly${year ? `?year=${year}` : ''}`, method: 'GET' }),
    }),

    // Create Razorpay order
    createRazorpayOrder: builder.mutation<RazorpayOrderResponse, { year: number; items: Array<{ month: number; annualContribution?: number }> }>({
      query: (body) => ({ url: '/student/fees/monthly/order', method: 'POST', body }),
    }),

    // Confirm payment after Razorpay success
    confirmStudentPayment: builder.mutation<PaymentReceipt, {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }>({
      query: (body) => ({ url: '/student/fees/monthly/confirm', method: 'POST', body }),
    }),

    getPaymentReceipt: builder.query<PaymentReceipt, string>({
      query: (paymentId) => ({ url: `/student/payments/${paymentId}/receipt`, method: 'GET' }),
    }),
  }),
});

export const {
  useGetProfileQuery,
  useGetDashboardQuery,
  useGetExamsQuery,
  useGetAdmitCardsQuery,
  useGetUpcomingAdmitCardsQuery,
  useGetReportCardQuery,
  useListReportCardsQuery,
  useGetReportCardForQuery,
  useGetMessageRecipientsQuery,
  useGetMonthlyFeesQuery,
  useCreateRazorpayOrderMutation,
  useConfirmStudentPaymentMutation,
  useGetPaymentReceiptQuery,
} = studentApi;

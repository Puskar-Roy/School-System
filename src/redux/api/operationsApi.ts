import { baseApi } from './baseApi';

export type NoticeTag = 'ALL_NOTICES' | 'GENERAL' | 'HOLIDAYS' | 'EVENTS' | 'EXAMS' | 'EMERGENCY';

export interface Notice {
  id: string;
  title: string;
  content: string;
  senderName: string;
  link: string | null;
  file: string | null;
  tag: NoticeTag;
  createdAt: string;
}

export interface CreateNoticePayload {
  title: string;
  content: string;
  senderName: string;
  link?: string;
  file?: string;
  tag: NoticeTag;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  fileUrl: string | null;
  createdAt: string;
  teacherId: string;
  classroomId: string;
  teacher: { fullName: string };
}

export interface CreateAnnouncementPayload {
  title: string;
  content: string;
  fileUrl?: string;
  teacherId: string;
  classroomId: string;
}

export interface ClassroomTeacher {
  id: string;
  fullName: string;
  primaryContact: string | null;
  designation: string | null;
  isClassTeacher: boolean;
}

/** A file attached to a message, as returned by POST /operations/message/attachment. */
export interface MessageAttachment {
  url: string;
  name: string;
  type: string;
  size: number;
}

export interface ConversationItem {
  otherUserId: string;
  otherUserRole: string;
  /** Full name of the other person, when they have a profile. */
  otherUserName?: string | null;
  /** Text of the latest message, or "Attachment: <file name>" when it had no text. */
  lastMessage: string;
  lastAttachmentName?: string | null;
  lastMessageAt: string;
  direction: 'sent' | 'received';
}

export interface MessageItem {
  id: string;
  createdAt: string;
  content: string;
  senderId: string;
  receiverId: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  sender: { id: string; email: string; role: string };
  receiver: { id: string; email: string; role: string };
}

export interface ClassroomSection {
  id: string;
  name: string;
  grade: string;
  section: string;
  capacity: number;
  total: number;
  classTeacher: { id: string; fullName: string; userId?: string } | null;
}

export interface GradeSections {
  grade: string;
  sections: ClassroomSection[];
}

/** Result of a bulk send: how many copies went out, and who was skipped and why. */
export interface BulkMessageResult {
  sent: number;
  failed: Array<{ receiverId: string; reason: string }>;
}

/** Most people one POST /operations/messages/bulk call accepts. */
export const BULK_MESSAGE_LIMIT = 2000;

export const operationsApi = baseApi.injectEndpoints({
  // Dev hot reload can evaluate this module twice; re-injecting the same endpoints is expected there.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (builder) => ({
    getNotices: builder.query<Notice[], void>({
      query: () => ({ url: '/operations/notices', method: 'GET' }),
      providesTags: ['Notices'],
    }),

    getAnnouncements: builder.query<Announcement[], string>({
      query: (classroomId) => ({ url: `/operations/announcements/${classroomId}`, method: 'GET' }),
      providesTags: (_result, _error, classroomId) => [{ type: 'Announcements', id: classroomId }],
    }),

    getClassroomTeachers: builder.query<ClassroomTeacher[], string>({
      query: (classroomId) => ({ url: `/operations/classroom/${classroomId}/teachers`, method: 'GET' }),
    }),

    getSectionsByGrade: builder.query<GradeSections[], string | void>({
      query: (grade) => ({
        url: grade ? `/operations/classrooms?grade=${encodeURIComponent(grade)}` : '/operations/classrooms',
        method: 'GET',
      }),
    }),

    createAnnouncement: builder.mutation<Announcement, CreateAnnouncementPayload>({
      query: (body) => ({ url: '/operations/announcements', method: 'POST', body }),
      // Refresh the class's list so the new post appears without a reload.
      invalidatesTags: (_result, _error, body) => [{ type: 'Announcements', id: body.classroomId }],
    }),

    sendMessage: builder.mutation<{ id: string; content: string; senderId: string; receiverId: string }, { receiverId: string; content: string; attachment?: MessageAttachment }>({
      query: (body) => ({ url: '/operations/message', method: 'POST', body }),
      invalidatesTags: ['Conversations', 'Messages'],
    }),

    // One request for many people; each person still gets their own private copy.
    sendBulkMessage: builder.mutation<BulkMessageResult, { receiverIds: string[]; content: string; attachment?: MessageAttachment }>({
      query: (body) => ({ url: '/operations/messages/bulk', method: 'POST', body }),
      invalidatesTags: ['Conversations', 'Messages'],
    }),

    // Upload one file (multipart) before sending; pass the result as `attachment`.
    uploadMessageAttachment: builder.mutation<MessageAttachment, File>({
      query: (file) => {
        const body = new FormData();
        body.append('file', file, file.name);
        return { url: '/operations/message/attachment', method: 'POST', body };
      },
    }),

    getConversations: builder.query<ConversationItem[], string>({
      query: (userId) => ({ url: `/operations/conversations?userId=${encodeURIComponent(userId)}`, method: 'GET' }),
      providesTags: ['Conversations'],
    }),

    getConversation: builder.query<MessageItem[], { userId: string; otherUserId: string }>({
      query: ({ userId, otherUserId }) => ({
        url: `/operations/conversation?userId=${encodeURIComponent(userId)}&otherUserId=${encodeURIComponent(otherUserId)}`,
        method: 'GET',
      }),
      providesTags: (result, error, { otherUserId }) => [{ type: 'Messages', id: otherUserId }],
    }),

    getUserByRole: builder.query<{ id: string; role: string; email: string } | null, 'PRINCIPAL' | 'SUPER_ADMIN' | 'ACCOUNTANT'>({
      query: (role) => ({
        url: `/operations/user-by-role?role=${encodeURIComponent(role)}`,
        method: 'GET',
      }),
    }),

    createNotice: builder.mutation<Notice, CreateNoticePayload>({
      query: (body) => ({ url: '/operations/notices', method: 'POST', body }),
      invalidatesTags: ['Notices'],
    }),

    updateNotice: builder.mutation<Notice, { noticeId: string; data: Partial<CreateNoticePayload> }>({
      query: ({ noticeId, data }) => ({ url: `/operations/notices/${noticeId}`, method: 'PATCH', body: data }),
      invalidatesTags: ['Notices'],
    }),

    deleteNotice: builder.mutation<{ success: boolean; noticeId: string }, string>({
      query: (noticeId) => ({ url: `/operations/notices/${noticeId}`, method: 'DELETE' }),
      invalidatesTags: ['Notices'],
    }),
  }),
});

export const {
  useGetNoticesQuery,
  useGetAnnouncementsQuery,
  useGetClassroomTeachersQuery,
  useGetSectionsByGradeQuery,
  useCreateAnnouncementMutation,
  useSendMessageMutation,
  useSendBulkMessageMutation,
  useUploadMessageAttachmentMutation,
  useGetConversationsQuery,
  useGetConversationQuery,
  useGetUserByRoleQuery,
  useCreateNoticeMutation,
  useUpdateNoticeMutation,
  useDeleteNoticeMutation,
} = operationsApi;
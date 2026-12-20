/**
 * KinderPilot communication (phase 4), reached through `/api/bff`: the notification
 * bell, parent conversations, announcements, children's leave requests, message
 * texts, communication settings and SMS / WhatsApp accounts.
 * Shapes copied from `kinderpilot-api-types.ts` (Notifications, Messages, Attendance,
 * CommunicationSettings, MessageAccounts). Any response field can be null except ids,
 * counts and booleans.
 */

/* ── Notifications ── */

export const NOTIFICATION_TYPES = [
  "ANNOUNCEMENT",
  "MESSAGE",
  "FEES",
  "ABSENCE",
  "HEALTH",
  "PROGRESS",
  "OFFICE",
  "ATTENDANCE",
  "EMERGENCY",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_LABEL: Record<NotificationType, string> = {
  ANNOUNCEMENT: "Announcements",
  MESSAGE: "Messages",
  FEES: "Fees",
  ABSENCE: "Absence and leave",
  HEALTH: "Health",
  PROGRESS: "Progress reports",
  OFFICE: "Office",
  ATTENDANCE: "Check-in and check-out",
  EMERGENCY: "Emergencies",
};

/** Where a staff user goes from a notification of this type. */
export const NOTIFICATION_HREF: Partial<Record<NotificationType, string>> = {
  MESSAGE: "/communications?tab=messages",
  ANNOUNCEMENT: "/communications?tab=announcements",
  EMERGENCY: "/communications?tab=announcements",
  ABSENCE: "/communications?tab=leave",
  FEES: "/billing/payments",
  OFFICE: "/communications",
};

export type ApiNotification = {
  id: number;
  type?: NotificationType | null;
  title?: string | null;
  body?: string | null;
  studentId?: number | null;
  read: boolean;
  createdAt?: string | null;
};

export type NotificationPreference = {
  type: NotificationType;
  email?: boolean | null;
  sms?: boolean | null;
  whatsapp?: boolean | null;
};

export type PreferencesResponse = {
  email?: string | null;
  phone?: string | null;
  preferences?: NotificationPreference[] | null;
};

/** The bell asks for this when a page opens and then about once a minute (there is no live push). */
export const UNREAD_POLL_MS = 60_000;

/* ── Conversations ── */

export type Recipient = "OFFICE" | "TEACHER";
export const TOPICS = [
  { value: "GENERAL", label: "General" },
  { value: "FEES", label: "Fees" },
  { value: "HEALTH", label: "Health" },
  { value: "SUPPORT", label: "Support" },
  { value: "COMPLAINT", label: "Complaint" },
  { value: "SUGGESTION", label: "Suggestion" },
  { value: "PRAISE", label: "Praise" },
] as const;
export type Topic = (typeof TOPICS)[number]["value"];
/** These topics only go to the office. */
export const OFFICE_ONLY_TOPICS: Topic[] = ["COMPLAINT", "SUGGESTION", "PRAISE"];
export const topicLabel = (t: string | null | undefined) => TOPICS.find((x) => x.value === t)?.label ?? t ?? "—";

export type ConversationRequest = {
  studentId: number;
  parentUserId?: number;
  recipient: Recipient;
  topic: Topic;
  subject: string;
  text: string;
};

export type ApiConversation = {
  id: number;
  studentId?: number | null;
  studentName?: string | null;
  parentUserId?: number | null;
  parentName?: string | null;
  recipient?: Recipient | null;
  topic?: Topic | null;
  subject?: string | null;
  closed: boolean;
  unread: boolean;
  lastMessageAt?: string | null;
};

/** Newest first from the API. */
export type ApiMessage = {
  id: number;
  fromParent: boolean;
  senderName?: string | null;
  text?: string | null;
  sentAt?: string | null;
};

/** `GET /students/{id}/guardians`: not in the types file, so read defensively. */
export type ApiGuardian = {
  userId?: number | null;
  id?: number | null;
  fullName?: string | null;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  relationship?: string | null;
};
export const guardianUserId = (g: ApiGuardian) => g.userId ?? g.id ?? null;
export const guardianName = (g: ApiGuardian) =>
  g.fullName || g.name || [g.firstName, g.lastName].filter(Boolean).join(" ") || `Parent #${guardianUserId(g) ?? "?"}`;

/* ── Children's leave requests ── */

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type ApiChildLeave = {
  id: number;
  studentId?: number | null;
  studentName?: string | null;
  from?: string | null;
  to?: string | null;
  reason?: string | null;
  status?: LeaveStatus | null;
  decidedBy?: string | null;
  note?: string | null;
  createdAt?: string | null;
};

/* ── Announcements ── */

export type Audience = "PARENTS" | "STAFF" | "EVERYONE";
export const AUDIENCE_LABEL: Record<Audience, string> = {
  PARENTS: "Parents",
  STAFF: "Staff",
  EVERYONE: "Everyone",
};

export type BroadcastRequest = {
  branchId?: string;
  classroomId?: number;
  audience: Audience;
  emergency?: boolean;
  title: string;
  body: string;
};

export type ApiBroadcast = {
  id: number;
  /** The branch's number */
  branchId?: number | null;
  classroomId?: number | null;
  audience?: Audience | null;
  emergency: boolean;
  title?: string | null;
  body?: string | null;
  recipients: number;
  createdBy?: string | null;
  createdAt?: string | null;
};

export type Channel = "EMAIL" | "SMS" | "WHATSAPP";
export type BroadcastStatus = {
  broadcast?: ApiBroadcast | null;
  readInApp: number;
  deliveries?: { channel: Channel; status: "PENDING" | "SENT" | "FAILED"; deliveries: number }[] | null;
};

/* ── Message texts ── */

/** `changed` is false while the system's own text is used. Words in braces are filled in by the backend. */
export type ApiTemplate = {
  code: string;
  title?: string | null;
  body?: string | null;
  changed: boolean;
};

/* ── Communication settings ── */

export type ParentMessaging = "OFF" | "OFFICE" | "OFFICE_AND_TEACHER";
export const PARENT_MESSAGING_LABEL: Record<ParentMessaging, string> = {
  OFF: "Parents cannot write",
  OFFICE: "Parents write to the office",
  OFFICE_AND_TEACHER: "Parents write to the office and the teacher",
};

export type CommunicationValues = {
  parentMessaging?: ParentMessaging | null;
  smsEnabled?: boolean | null;
  whatsappEnabled?: boolean | null;
  quietFrom?: string | null;
  quietTo?: string | null;
  phoneCountryCode?: string | null;
};

export type CommunicationSettingsResponse = {
  branchId?: string | null;
  own?: CommunicationValues | null;
  effective?: (CommunicationValues & { timeZone?: string | null }) | null;
  /** What can really be sent: this branch or the company has an account for it */
  availableChannels?: Channel[] | null;
};

/* ── SMS / WhatsApp accounts ── */

export type AccountChannel = "SMS" | "WHATSAPP";

/** The secret is only sent the first time, or to change it. */
export type AccountRequest = {
  provider: string;
  accountId: string;
  secret?: string;
  sender: string;
  templateId?: string;
  active?: boolean;
};

/** `own` is false when the company's account is used. The secret is never sent back. */
export type ApiAccount = {
  channel: Channel;
  provider?: string | null;
  accountId?: string | null;
  sender?: string | null;
  templateId?: string | null;
  active: boolean;
  own: boolean;
};

export type AccountsResponse = {
  accounts?: ApiAccount[] | null;
  providers?: string[] | null;
};

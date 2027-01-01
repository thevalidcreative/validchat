/** Shapes sent to browsers. Ids are always the random uid, never the database id. */
export type Availability = { status: "online" | "away" | "closed"; opensAt: string | null };

export type FileDto = { id: string; name: string; mime: string; size: number; url: string };

export type MessageDto = {
  id: string;
  clientId: string | null;
  seq: number;
  kind: "MESSAGE" | "NOTE" | "EVENT";
  from: "agent" | "visitor";
  author: string | null;
  body: string;
  files: FileDto[];
  at: string;
};

export type VisitorDto = {
  id: string;
  name: string | null;
  email: string | null;
  online: boolean;
  site: string;
  pageUrl: string | null;
  pageTitle: string | null;
  locale: string | null;
  consentAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
};

export type ConversationStatus = "OPEN" | "PENDING" | "RESOLVED";

export type ConversationDto = {
  id: string;
  status: ConversationStatus;
  source: string;
  assignee: { id: string; name: string } | null;
  tags: { id: string; name: string }[];
  visitor: VisitorDto | null;
  lastText: string;
  lastAt: string;
  lastSeq: number;
  lastFrom: "agent" | "visitor";
  unread: boolean;
  visitorReadSeq: number;
  visitorDeliveredSeq: number;
  rating: number | null;
  ratingComment: string | null;
  createdAt: string;
};

/** What the visitor may know about their own conversation. */
export type VisitorConversationDto = {
  id: string;
  resolved: boolean;
  assignee: string | null;
  lastSeq: number;
  agentReadSeq: number;
  visitorReadSeq: number;
  rating: number | null;
};

export type Me = {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "ADMIN" | "AGENT";
  away: boolean;
  emailNotify: boolean;
  company: { name: string; key: string; installed: boolean };
  features: { email: boolean; ai: boolean };
};

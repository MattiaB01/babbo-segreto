export type EventStatus = 'open' | 'closed' | 'drawn';

export interface PublicEventSummary {
  id: string;
  code: string;
  title: string;
  description: string;
  budget: string;
  exchangeDate: string;
  masterName: string;
  status: EventStatus;
  autoExcludeFamilies: boolean;
  participantCount: number;
  revealedCount: number;
  createdAt: string;
  drawnAt: string | null;
}

export interface ParticipantRecord {
  id: string;
  eventId: string;
  name: string;
  email: string;
  familyGroup: string;
  wishlist: string;
  source: 'self' | 'master' | 'master_invite';
  isMaster: boolean;
  hasRevealed: boolean;
  revealedAt: string | null;
  createdAt: string;
}

export interface ExclusionRecord {
  id: string;
  eventId: string;
  giverId: string;
  blockedId: string;
  reason: 'manual' | 'family';
}

export interface DrawFeasibility {
  feasible: boolean;
  reason?: string;
  blockedPairsCount: number;
}

export interface EmailLogRecord {
  id: string;
  eventId: string;
  recipientName: string;
  recipientEmail: string;
  type: 'master_created' | 'invite' | 'joined' | 'group_closed' | 'draw_ready' | 'pin_reset' | 'reminder';
  subject: string;
  bodyHtml: string;
  bodyText: string;
  status: 'sent' | 'preview' | 'failed';
  errorMessage: string | null;
  createdAt: string;
}

export interface MasterDashboardData {
  event: PublicEventSummary;
  participants: ParticipantRecord[];
  exclusions: ExclusionRecord[];
  feasibility: DrawFeasibility;
  emailLogs: EmailLogRecord[];
  smtpStatus: {
    configured: boolean;
    host?: string;
    port?: number;
    missingKeys: string[];
  };
}

export interface RevealResult {
  giver: {
    name: string;
    familyGroup: string;
  };
  recipient: {
    name: string;
    familyGroup: string;
    wishlist: string;
  };
  event: {
    code: string;
    title: string;
    budget: string;
    exchangeDate: string;
    masterName: string;
  };
}

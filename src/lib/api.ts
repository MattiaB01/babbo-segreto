import type { MasterDashboardData, PublicEventSummary, RevealResult } from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Si è verificato un errore imprevisto.');
  }
  return data as T;
}

export const api = {
  createEvent: (payload: {
    title: string;
    description: string;
    budget: string;
    exchangeDate: string;
    masterName: string;
    masterEmail: string;
    masterParticipates: boolean;
    masterFamilyGroup: string;
    masterWishlist: string;
    masterPin: string;
    autoExcludeFamilies: boolean;
  }) =>
    requestJson<{
      masterKey: string;
      masterToken: string;
      dashboard: MasterDashboardData;
    }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createDemoEvent: () =>
    requestJson<{
      masterKey: string;
      masterToken: string;
      dashboard: MasterDashboardData;
    }>('/api/events/demo', {
      method: 'POST',
    }),

  getEvent: (code: string) =>
    requestJson<{ event: PublicEventSummary }>(`/api/events/${encodeURIComponent(code.trim().toUpperCase())}`),

  declineInvitation: (token: string) =>
    requestJson<{ message: string }>('/api/invitations/decline', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  joinEvent: (
    code: string,
    payload: {
      name: string;
      email: string;
      familyGroup: string;
      wishlist: string;
      pin: string;
    }
  ) =>
    requestJson<{ message: string; event: PublicEventSummary }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/join`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  deleteMyParticipation: (code: string, payload: { name: string; pin: string }) =>
    requestJson<{ message: string }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/participants/me`,
      { method: 'DELETE', body: JSON.stringify(payload) }
    ),

  deleteEvent: (code: string, token: string) =>
    requestJson<{ message: string }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
    ),

  revealMatch: (code: string, payload: { name: string; pin: string }) =>
    requestJson<RevealResult>(`/api/events/${encodeURIComponent(code.trim().toUpperCase())}/reveal`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  authMaster: (code: string, masterKey: string) =>
    requestJson<{ masterToken: string; dashboard: MasterDashboardData }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/auth`,
      {
        method: 'POST',
        body: JSON.stringify({ masterKey }),
      }
    ),

  getMasterDashboard: (code: string, token: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  updateSettings: (
    code: string,
    token: string,
    payload: {
      title?: string;
      description?: string;
      budget?: string;
      exchangeDate?: string;
      autoExcludeFamilies?: boolean;
    }
  ) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/settings`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  addParticipant: (
    code: string,
    token: string,
    payload: {
      name: string;
      email: string;
      familyGroup: string;
      wishlist: string;
    }
  ) =>
    requestJson<{ message: string; dashboard: MasterDashboardData }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/participants`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  updateParticipant: (
    code: string,
    token: string,
    participantId: string,
    payload: {
      name?: string;
      email?: string;
      familyGroup?: string;
      wishlist?: string;
    }
  ) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/participants/${participantId}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  deleteParticipant: (code: string, token: string, participantId: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/participants/${participantId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  resetParticipantPin: (code: string, token: string, participantId: string) =>
    requestJson<{ message: string; dashboard: MasterDashboardData }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/participants/${participantId}/reset-pin`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  remindParticipant: (code: string, token: string, participantId: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/participants/${participantId}/remind`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  addExclusion: (
    code: string,
    token: string,
    payload: { giverId: string; blockedId: string; mutual: boolean }
  ) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/exclusions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  deleteExclusion: (code: string, token: string, exclusionId: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/exclusions/${exclusionId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  closeGroup: (code: string, token: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/close`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  reopenGroup: (code: string, token: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/reopen`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  triggerDraw: (code: string, token: string) =>
    requestJson<MasterDashboardData>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/draw`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  remindAll: (code: string, token: string) =>
    requestJson<{ notifiedCount: number; dashboard: MasterDashboardData }>(
      `/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/remind-all`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  testEmail: (code: string, token: string) =>
    requestJson<{
      ok: boolean;
      status: 'sent' | 'preview' | 'failed';
      errorMessage: string | null;
      dashboard: MasterDashboardData;
    }>(`/api/events/${encodeURIComponent(code.trim().toUpperCase())}/master/test-email`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
};

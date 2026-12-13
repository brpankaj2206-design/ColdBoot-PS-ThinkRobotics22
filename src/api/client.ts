import { API_BASE_URL } from '../config';
import type { TerritoryFilterPills } from '../types/graph';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  headers: Record<string, string> = {}
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      msg = errBody?.detail?.error || errBody?.detail || errBody?.error || msg;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export const apiClient = {
  bootstrap: (asOf?: string | null) =>
    request<Record<string, unknown>>(asOf ? `/bootstrap?as_of=${encodeURIComponent(asOf)}` : '/bootstrap'),

  getEntityClaims: (entityId: string, asOf?: string | null) =>
    request<unknown[]>(
      `/entities/${encodeURIComponent(entityId)}/claims${asOf ? `?as_of=${encodeURIComponent(asOf)}` : ''}`
    ),

  getClaimEvidence: (claimId: string) =>
    request<unknown>(`/claims/${encodeURIComponent(claimId)}/evidence`),

  correctClaim: (
    claimId: string,
    payload: { proposed_value: string; reason: string; actor: string; approve_immediately: boolean }
  ) =>
    request<{ proposal_id: string; new_claim_id: string | null }>(
      `/claims/${encodeURIComponent(claimId)}/correct`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  flagClaim: (claimId: string, new_state: 'disputed' | 'stale', actor: string) =>
    request<{ id: string; status: string }>(`/claims/${encodeURIComponent(claimId)}/flag`, {
      method: 'POST',
      body: JSON.stringify({ new_state, actor }),
    }),

  approveProposal: (proposalId: string, as_subsidiary: boolean, roleHeader = 'steward') =>
    request<{ status: string; proposal_id: string }>(
      `/proposals/${encodeURIComponent(proposalId)}/approve`,
      { method: 'POST', body: JSON.stringify({ as_subsidiary }) },
      { 'X-Role': roleHeader }
    ),

  rejectProposal: (proposalId: string, reason: string) =>
    request<{ status: string; proposal_id: string }>(
      `/proposals/${encodeURIComponent(proposalId)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),

  reverseMerge: (mergeId: string, add_do_not_merge: boolean, actor: string, roleHeader = 'steward') =>
    request<{ status: string; merge_id: string; restored_entity_id: string }>(
      `/merges/${encodeURIComponent(mergeId)}/reverse`,
      { method: 'POST', body: JSON.stringify({ add_do_not_merge, actor }) },
      { 'X-Role': roleHeader }
    ),

  flagWrongMatch: (accountId: string, linked_identity_id: string, reason: string, actor: string) =>
    request<{ status: string; proposal_id: string }>(
      `/entities/${encodeURIComponent(accountId)}/flag-wrong-match`,
      { method: 'POST', body: JSON.stringify({ linked_identity_id, reason, actor }) }
    ),

  addContact: (
    accountId: string,
    payload: { name: string; title: string; role: string; email: string }
  ) =>
    request<{ id: string; claimId: string }>(
      `/entities/${encodeURIComponent(accountId)}/contacts`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  closeOrReopenTicket: (ticketId: string) =>
    request<{ ticket_id: string; status: string }>(
      `/demo/close-ticket/${encodeURIComponent(ticketId)}`,
      { method: 'POST' }
    ),

  overrideSuppression: (account_id: string, reason: string, actor: string) =>
    request<unknown>('/demo/override-suppression', {
      method: 'POST',
      body: JSON.stringify({ account_id, reason, actor }),
    }),

  clearOverrideSuppression: (accountId: string) =>
    request<unknown>(`/demo/override-suppression/${encodeURIComponent(accountId)}`, {
      method: 'DELETE',
    }),

  acceptSignal: (signalId: string) =>
    request<{ id: string; status: string; task_id: string }>(
      `/signals/${encodeURIComponent(signalId)}/accept`,
      { method: 'POST' }
    ),

  editSignal: (signalId: string, hypothesis_text: string) =>
    request<{ id: string; hypothesisText: string }>(
      `/signals/${encodeURIComponent(signalId)}/edit`,
      { method: 'POST', body: JSON.stringify({ hypothesis_text }) }
    ),

  rejectSignal: (signalId: string, reason: string, actor: string) =>
    request<{ id: string; status: string }>(
      `/signals/${encodeURIComponent(signalId)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason, actor }) }
    ),

  parseTerritory: (query: string) =>
    request<{ filters: TerritoryFilterPills; assumptions: string[]; mode: 'rules' | 'llm' }>(
      '/territory/parse',
      { method: 'POST', body: JSON.stringify({ query }) }
    ),

  runTerritory: (filters: TerritoryFilterPills) =>
    request<{
      matches: Array<{
        rank: number;
        accountId: string;
        accountName: string;
        state: string;
        city: string;
        ownerName: string;
        matchedCount: number;
        totalConditions: number;
        lastPurchaseLabel: string;
        publicSignalLabel: string;
        quoteStatusLabel: string;
        sensitivity: { isSuppressed: boolean; triggerTicket?: { id: string } | null };
        reasons: Array<{ label: string; claimId: string | null; citationNumber: number | null }>;
      }>;
      exclusions: Array<{ accountId: string; accountName: string; reason: string; detail: string }>;
      exclusionCounts: Record<string, number>;
      dataGapAccounts: Array<{ accountId: string; accountName: string; detail: string }>;
      notEvaluableCount: number;
      candidateCount: number;
      ownerWorkload: Record<string, number>;
    }>('/territory/run', { method: 'POST', body: JSON.stringify({ filters }) }),

  handleEnquiry: (enquiryId: string) =>
    request<{ id: string; handled: boolean }>(`/enquiries/${encodeURIComponent(enquiryId)}/handle`, {
      method: 'POST',
    }),

  flagEnquiryMismatch: (enquiryId: string) =>
    request<{ id: string; matchStatus: string }>(
      `/enquiries/${encodeURIComponent(enquiryId)}/flag-mismatch`,
      { method: 'POST' }
    ),

  proposeNetNewLead: (leadId: string) =>
    request<{ id: string; status: string }>(`/leads/${encodeURIComponent(leadId)}/propose`, {
      method: 'POST',
    }),

  dismissNetNewLead: (leadId: string, reason: string) =>
    request<{ id: string; status: string }>(`/leads/${encodeURIComponent(leadId)}/dismiss`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  createTask: (payload: {
    title: string;
    account_id: string;
    account_name: string;
    assignee_name: string;
    due_date?: string;
    kind?: string;
    evidence_note?: string;
  }) => request<{ id: string; title: string }>('/tasks', { method: 'POST', body: JSON.stringify(payload) }),

  toggleTask: (taskId: string) =>
    request<{ id: string; completed: boolean }>(`/tasks/${encodeURIComponent(taskId)}/toggle`, {
      method: 'POST',
    }),

  resetDemo: () => request<{ status: string }>('/demo/reset', { method: 'POST' }),
};

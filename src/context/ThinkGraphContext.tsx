import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { PERSONAS } from '../constants/personas';
import type {
  Account,
  AccountBom,
  AccountTabId,
  AuditEntry,
  BuyingRole,
  Claim,
  CommentItem,
  CompatibilityRule,
  ConnectorStatus,
  Contact,
  CorrectionProposal,
  DoNotMergeRule,
  EnquiryItem,
  ExistingMerge,
  MergeProposal,
  NetNewLead,
  NextNeedSignal,
  OrderRecord,
  Persona,
  PersonaId,
  QuoteRecord,
  SkuItem,
  SupportTicket,
  SuppressionOverride,
  TaskItem,
  TerritoryFilterPills,
  WorkspaceId,
} from '../types/graph';

interface SavedQueryItem {
  id: string;
  name: string;
  query: string;
}

interface BackendState {
  accounts: Account[];
  claims: Claim[];
  contacts: Contact[];
  orders: OrderRecord[];
  quotes: QuoteRecord[];
  boms: AccountBom[];
  tickets: SupportTicket[];
  overrides: SuppressionOverride[];
  signals: NextNeedSignal[];
  enquiries: EnquiryItem[];
  netNewLeads: NetNewLead[];
  catalogue: SkuItem[];
  compatibilityRules: CompatibilityRule[];
  mergeProposals: MergeProposal[];
  existingMerges: ExistingMerge[];
  doNotMergeRules: DoNotMergeRule[];
  corrections: CorrectionProposal[];
  connectors: ConnectorStatus[];
  tasks: TaskItem[];
  comments: CommentItem[];
  auditLog: AuditEntry[];
  savedQueries: SavedQueryItem[];
  dismissedQueueIds: string[];
  snoozedQueueIds: string[];
}

const EMPTY_STATE: BackendState = {
  accounts: [],
  claims: [],
  contacts: [],
  orders: [],
  quotes: [],
  boms: [],
  tickets: [],
  overrides: [],
  signals: [],
  enquiries: [],
  netNewLeads: [],
  catalogue: [],
  compatibilityRules: [],
  mergeProposals: [],
  existingMerges: [],
  doNotMergeRules: [],
  corrections: [],
  connectors: [],
  tasks: [],
  comments: [],
  auditLog: [],
  savedQueries: [],
  dismissedQueueIds: [],
  snoozedQueueIds: [],
};

const DEFAULT_TERRITORY_PILLS: TerritoryFilterPills = {
  states: ['KA', 'TN', 'MH', 'TG'],
  categories: ['Jetson', 'LiDAR', 'Carrier'],
  purchaseWindowMonths: 6,
  requireFundingOrHiring: true,
  requireFunding: false,
  requireHiring: false,
  recentSignalDays: 90,
  recentAmbiguousFlag: true,
  noOpenQuoteDays: 45,
  excludeSuppressed: true,
};

interface ThinkGraphContextValue extends BackendState {
  loading: boolean;
  error: string | null;
  activePersona: Persona;
  setActivePersonaId: (id: PersonaId) => void;
  activeWorkspace: WorkspaceId;
  setActiveWorkspace: (ws: WorkspaceId) => void;
  activeAccountId: string;
  activeAccountTab: AccountTabId;
  setActiveAccountTab: (tab: AccountTabId) => void;
  asOfDate: string | null;
  setAsOfDate: (date: string | null) => void;
  openAccount: (accountId: string, tab?: AccountTabId) => void;

  territoryQueryText: string;
  setTerritoryQueryText: (q: string) => void;
  territoryPills: TerritoryFilterPills;
  setTerritoryPills: React.Dispatch<React.SetStateAction<TerritoryFilterPills>>;
  territoryMode: 'rules' | 'llm';
  territoryAssumptions: string[];
  runTerritoryNLQuery: (text: string) => void;

  evidenceClaimId: string | null;
  openEvidence: (claimId: string) => void;
  closeEvidence: () => void;
  graphPanelAccountId: string | null;
  openGraphPanel: (accountId: string) => void;
  closeGraphPanel: () => void;
  compatibilitySkuId: string | null;
  openCompatibility: (skuId: string) => void;
  closeCompatibility: () => void;
  rightRailOpen: boolean;
  setRightRailOpen: (open: boolean) => void;
  rightRailTab: 'inbox' | 'tasks' | 'comments' | 'proposals';
  setRightRailTab: (tab: 'inbox' | 'tasks' | 'comments' | 'proposals') => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  crmEmbedAccountId: string | null;
  setCrmEmbedAccountId: (id: string | null) => void;
  correctionTargetClaimId: string | null;
  openCorrectionForClaim: (claimId: string) => void;
  closeCorrection: () => void;
  noticeBanner: { text: string; auditId?: string } | null;
  clearNotice: () => void;

  refreshState: () => Promise<void>;
  toggleTicketStatus: (ticketId: string) => void;
  overrideSuppression: (accountId: string, reason: string) => void;
  clearOverrideSuppression: (accountId: string) => void;
  submitCorrection: (claimId: string, proposedValue: string, reason: string, approveImmediately?: boolean) => void;
  approveCorrection: (correctionId: string) => void;
  rejectCorrection: (correctionId: string) => void;
  flagClaimState: (claimId: string, newState: 'disputed' | 'stale') => void;
  approveMergeProposal: (proposalId: string, asSubsidiary?: boolean) => void;
  rejectMergeProposal: (proposalId: string, reason: string) => void;
  reverseExistingMerge: (mergeId: string, addDoNotMerge: boolean) => void;
  flagWrongIdentityLink: (accountId: string, linkedIdentityId: string, reason: string) => void;
  promoteHierarchySoftLink: (accountId: string, nodeId: string) => void;
  addContactToAccount: (accountId: string, name: string, title: string, role: BuyingRole, email: string) => void;
  validateAccountBom: (bomId: string) => void;
  requestBomValidation: (accountId: string, bomName: string) => void;
  acceptSignal: (signalId: string) => void;
  editSignalHypothesis: (signalId: string, nextHypothesis: string) => void;
  rejectSignal: (signalId: string, reason: string) => void;
  snoozeSignal: (signalId: string) => void;
  markEnquiryHandled: (enquiryId: string) => void;
  flagEnquiryMismatch: (enquiryId: string) => void;
  proposeNetNewLeadToCrm: (leadId: string) => void;
  dismissNetNewLead: (leadId: string, reason: string) => void;
  createTask: (task: Omit<TaskItem, 'id' | 'completed'>) => void;
  toggleTaskComplete: (taskId: string) => void;
  addComment: (accountId: string, body: string, pinned?: boolean, claimId?: string) => void;
  createHandoff: (accountId: string, recipientName: string, note: string) => void;
  dismissHomeQueueItem: (accountId: string, reason: string) => void;
  snoozeHomeQueueItem: (accountId: string) => void;
  resyncConnector: (connectorId: string) => void;
  simulateCsvUpload: (rowsCount: number) => void;
  createProvisionalAccount: (name: string, city: string, state: Account['state']) => void;
  resetDemoData: () => void;
}

const ThinkGraphContext = createContext<ThinkGraphContextValue | null>(null);

export const ThinkGraphProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<BackendState>(EMPTY_STATE);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activePersonaId, setActivePersonaIdState] = useState<PersonaId>('meera');
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('home');
  const [activeAccountId, setActiveAccountId] = useState<string>('acct-acme');
  const [activeAccountTab, setActiveAccountTab] = useState<AccountTabId>('brief');
  const [asOfDate, setAsOfDate] = useState<string | null>(null);

  const [territoryQueryText, setTerritoryQueryText] = useState<string>(
    'Show companies in KA or TN that bought Jetson or LiDAR in the last 6 months, raised funding or hired robotics engineers recently, and have no open quote in 45 days'
  );
  const [territoryPills, setTerritoryPills] = useState<TerritoryFilterPills>(DEFAULT_TERRITORY_PILLS);
  const [territoryMode, setTerritoryMode] = useState<'rules' | 'llm'>('rules');
  const [territoryAssumptions, setTerritoryAssumptions] = useState<string[]>([]);

  const [evidenceClaimId, setEvidenceClaimId] = useState<string | null>(null);
  const [graphPanelAccountId, setGraphPanelAccountId] = useState<string | null>(null);
  const [compatibilitySkuId, setCompatibilitySkuId] = useState<string | null>(null);
  const [rightRailOpen, setRightRailOpen] = useState<boolean>(false);
  const [rightRailTab, setRightRailTab] = useState<'inbox' | 'tasks' | 'comments' | 'proposals'>('tasks');
  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [crmEmbedAccountId, setCrmEmbedAccountId] = useState<string | null>(null);
  const [correctionTargetClaimId, setCorrectionTargetClaimId] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<{ text: string; auditId?: string } | null>(null);

  const showNotice = useCallback((text: string, auditId?: string) => {
    setNoticeBanner({ text, auditId });
  }, []);

  const refreshState = useCallback(async () => {
    try {
      setError(null);
      const data = await apiClient.bootstrap(asOfDate);
      setState((prev) => ({
        ...EMPTY_STATE,
        ...(data as Partial<BackendState>),
        dismissedQueueIds: prev.dismissedQueueIds,
        snoozedQueueIds: prev.snoozedQueueIds,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to ThinkGraph backend');
    } finally {
      setLoading(false);
    }
  }, [asOfDate]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (commandOpen) setCommandOpen(false);
        else if (correctionTargetClaimId) setCorrectionTargetClaimId(null);
        else if (evidenceClaimId) setEvidenceClaimId(null);
        else if (compatibilitySkuId) setCompatibilitySkuId(null);
        else if (graphPanelAccountId) setGraphPanelAccountId(null);
        else if (crmEmbedAccountId) setCrmEmbedAccountId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, correctionTargetClaimId, evidenceClaimId, compatibilitySkuId, graphPanelAccountId, crmEmbedAccountId]);

  useEffect(() => {
    if (!noticeBanner) return;
    const timer = window.setTimeout(() => setNoticeBanner(null), 5500);
    return () => window.clearTimeout(timer);
  }, [noticeBanner]);

  const activePersona = useMemo(
    () => PERSONAS.find((p) => p.id === activePersonaId) ?? PERSONAS[0],
    [activePersonaId]
  );

  const setActivePersonaId = (id: PersonaId) => {
    setActivePersonaIdState(id);
    const p = PERSONAS.find((x) => x.id === id);
    if (p) {
      setActiveWorkspace(p.defaultWorkspace);
      showNotice(`Switched view to ${p.name} (${p.roleTitle})`);
    }
  };

  const openAccount = (accountId: string, tab?: AccountTabId) => {
    setActiveAccountId(accountId);
    setActiveAccountTab(tab ?? activePersona.defaultAccountTab);
    setActiveWorkspace('account360');
  };

  const runTerritoryNLQuery = (text: string) => {
    setTerritoryQueryText(text);
    setActiveWorkspace('territory');
    apiClient
      .parseTerritory(text)
      .then((res) => {
        setTerritoryPills(res.filters);
        setTerritoryMode(res.mode);
        setTerritoryAssumptions(res.assumptions);
      })
      .catch((err) => showNotice(`Territory parse failed: ${err.message}`));
  };

  const toggleTicketStatus = (ticketId: string) => {
    apiClient
      .closeOrReopenTicket(ticketId)
      .then(async (res) => {
        await refreshState();
        showNotice(
          res.status === 'closed'
            ? `${ticketId} closed in source — upsell suppression released.`
            : `${ticketId} re-opened — Do-Not-Pitch suppression active.`
        );
      })
      .catch((err) => showNotice(`Ticket update failed: ${err.message}`));
  };

  const overrideSuppression = (accountId: string, reason: string) => {
    apiClient
      .overrideSuppression(accountId, reason, activePersona.name)
      .then(async () => {
        await refreshState();
        showNotice(`Suppression override logged for ${accountId}.`);
      })
      .catch((err) => showNotice(`Override failed: ${err.message}`));
  };

  const clearOverrideSuppression = (accountId: string) => {
    apiClient
      .clearOverrideSuppression(accountId)
      .then(async () => {
        await refreshState();
        showNotice('Automatic Do-Not-Pitch suppression restored.');
      })
      .catch((err) => showNotice(`Clear override failed: ${err.message}`));
  };

  const submitCorrection = (
    claimId: string,
    proposedValue: string,
    reason: string,
    approveImmediately = true
  ) => {
    apiClient
      .correctClaim(claimId, {
        proposed_value: proposedValue,
        reason,
        actor: activePersona.name,
        approve_immediately: approveImmediately,
      })
      .then(async () => {
        setCorrectionTargetClaimId(null);
        await refreshState();
        showNotice('Claim superseded cleanly — prior value preserved in Timeline.');
      })
      .catch((err) => showNotice(`Correction failed: ${err.message}`));
  };

  const flagClaimState = (claimId: string, newState: 'disputed' | 'stale') => {
    apiClient
      .flagClaim(claimId, newState, activePersona.name)
      .then(async () => {
        await refreshState();
        showNotice(`Claim marked ${newState}.`);
      })
      .catch((err) => showNotice(`Flag failed: ${err.message}`));
  };

  const approveMergeProposal = (proposalId: string, asSubsidiary = false) => {
    const roleHeader = activePersona.canApproveMerges ? 'steward' : 'sales';
    apiClient
      .approveProposal(proposalId, asSubsidiary, roleHeader)
      .then(async () => {
        await refreshState();
        showNotice(asSubsidiary ? `Linked ${proposalId} as subsidiary.` : `Approved merge ${proposalId}.`);
      })
      .catch((err) => showNotice(`Merge approval failed: ${err.message}`));
  };

  const rejectMergeProposal = (proposalId: string, reason: string) => {
    apiClient
      .rejectProposal(proposalId, reason)
      .then(async () => {
        await refreshState();
        showNotice(`Rejected ${proposalId} and saved permanent Do-Not-Merge rule.`);
      })
      .catch((err) => showNotice(`Reject failed: ${err.message}`));
  };

  const reverseExistingMerge = (mergeId: string, addDoNotMerge: boolean) => {
    const roleHeader = activePersona.canApproveMerges ? 'steward' : 'sales';
    apiClient
      .reverseMerge(mergeId, addDoNotMerge, activePersona.name, roleHeader)
      .then(async () => {
        await refreshState();
        showNotice(`Reversed merge ${mergeId} cleanly with zero data loss.`);
      })
      .catch((err) => showNotice(`Reversal failed: ${err.message}`));
  };

  const flagWrongIdentityLink = (accountId: string, linkedIdentityId: string, reason: string) => {
    apiClient
      .flagWrongMatch(accountId, linkedIdentityId, reason, activePersona.name)
      .then(async () => {
        await refreshState();
        showNotice('Link flagged as under-review and queued in Merge Review.');
      })
      .catch((err) => showNotice(`Flag wrong match failed: ${err.message}`));
  };

  const addContactToAccount = (
    accountId: string,
    name: string,
    title: string,
    role: BuyingRole,
    email: string
  ) => {
    apiClient
      .addContact(accountId, { name, title, role, email })
      .then(async () => {
        await refreshState();
        showNotice(`Mapped ${name} into ${role} lane.`);
      })
      .catch((err) => showNotice(`Add contact failed: ${err.message}`));
  };

  const acceptSignal = (signalId: string) => {
    apiClient
      .acceptSignal(signalId)
      .then(async () => {
        await refreshState();
        showNotice('Signal approved and verification task created.');
      })
      .catch((err) => showNotice(`Accept signal failed: ${err.message}`));
  };

  const editSignalHypothesis = (signalId: string, nextHypothesis: string) => {
    apiClient
      .editSignal(signalId, nextHypothesis)
      .then(async () => {
        await refreshState();
        showNotice('Signal hypothesis updated.');
      })
      .catch((err) => showNotice(`Edit signal failed: ${err.message}`));
  };

  const rejectSignal = (signalId: string, reason: string) => {
    apiClient
      .rejectSignal(signalId, reason, activePersona.name)
      .then(async () => {
        await refreshState();
        showNotice(`Signal rejected (${reason}) — feedback event recorded.`);
      })
      .catch((err) => showNotice(`Reject signal failed: ${err.message}`));
  };

  const markEnquiryHandled = (enquiryId: string) => {
    apiClient
      .handleEnquiry(enquiryId)
      .then(async () => {
        await refreshState();
        showNotice(`Enquiry ${enquiryId} marked handled.`);
      })
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const flagEnquiryMismatch = (enquiryId: string) => {
    apiClient
      .flagEnquiryMismatch(enquiryId)
      .then(async () => {
        await refreshState();
        showNotice(`Enquiry ${enquiryId} unlinked for manual review.`);
      })
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const proposeNetNewLeadToCrm = (leadId: string) => {
    apiClient
      .proposeNetNewLead(leadId)
      .then(async () => {
        await refreshState();
        showNotice('Provisional CRM proposal queued (no outreach sent).');
      })
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const dismissNetNewLead = (leadId: string, reason: string) => {
    apiClient
      .dismissNetNewLead(leadId, reason)
      .then(async () => {
        await refreshState();
        showNotice(`Lead dismissed (${reason}).`);
      })
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const createTask = (task: Omit<TaskItem, 'id' | 'completed'>) => {
    apiClient
      .createTask({
        title: task.title,
        account_id: task.accountId,
        account_name: task.accountName,
        assignee_name: task.assigneeName,
        due_date: task.dueDate,
        kind: task.kind,
        evidence_note: task.evidenceNote,
      })
      .then(async () => {
        await refreshState();
        showNotice('Task created.');
      })
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const toggleTaskComplete = (taskId: string) => {
    apiClient
      .toggleTask(taskId)
      .then(refreshState)
      .catch((err) => showNotice(`Failed: ${err.message}`));
  };

  const resetDemoData = () => {
    setAsOfDate(null);
    apiClient
      .resetDemo()
      .then(async () => {
        setState((prev) => ({ ...prev, dismissedQueueIds: [], snoozedQueueIds: [] }));
        await refreshState();
        showNotice('Database reset to clean synthetic seed.');
      })
      .catch((err) => showNotice(`Reset failed: ${err.message}`));
  };

  return (
    <ThinkGraphContext.Provider
      value={{
        ...state,
        loading,
        error,
        activePersona,
        setActivePersonaId,
        activeWorkspace,
        setActiveWorkspace,
        activeAccountId,
        activeAccountTab,
        setActiveAccountTab,
        asOfDate,
        setAsOfDate,
        openAccount,
        territoryQueryText,
        setTerritoryQueryText,
        territoryPills,
        setTerritoryPills,
        territoryMode,
        territoryAssumptions,
        runTerritoryNLQuery,
        evidenceClaimId,
        openEvidence: (claimId) => setEvidenceClaimId(claimId),
        closeEvidence: () => setEvidenceClaimId(null),
        graphPanelAccountId,
        openGraphPanel: (id) => setGraphPanelAccountId(id),
        closeGraphPanel: () => setGraphPanelAccountId(null),
        compatibilitySkuId,
        openCompatibility: (id) => setCompatibilitySkuId(id),
        closeCompatibility: () => setCompatibilitySkuId(null),
        rightRailOpen,
        setRightRailOpen,
        rightRailTab,
        setRightRailTab,
        commandOpen,
        setCommandOpen,
        crmEmbedAccountId,
        setCrmEmbedAccountId,
        correctionTargetClaimId,
        openCorrectionForClaim: (id) => setCorrectionTargetClaimId(id),
        closeCorrection: () => setCorrectionTargetClaimId(null),
        noticeBanner,
        clearNotice: () => setNoticeBanner(null),
        refreshState,
        toggleTicketStatus,
        overrideSuppression,
        clearOverrideSuppression,
        submitCorrection,
        approveCorrection: () => {},
        rejectCorrection: () => {},
        flagClaimState,
        approveMergeProposal,
        rejectMergeProposal,
        reverseExistingMerge,
        flagWrongIdentityLink,
        promoteHierarchySoftLink: () => {},
        addContactToAccount,
        validateAccountBom: () => {},
        requestBomValidation: () => {},
        acceptSignal,
        editSignalHypothesis,
        rejectSignal,
        snoozeSignal: () => {},
        markEnquiryHandled,
        flagEnquiryMismatch,
        proposeNetNewLeadToCrm,
        dismissNetNewLead,
        createTask,
        toggleTaskComplete,
        addComment: () => {},
        createHandoff: () => {},
        dismissHomeQueueItem: (accountId) =>
          setState((prev) => ({ ...prev, dismissedQueueIds: [...prev.dismissedQueueIds, accountId] })),
        snoozeHomeQueueItem: (accountId) =>
          setState((prev) => ({ ...prev, snoozedQueueIds: [...prev.snoozedQueueIds, accountId] })),
        resyncConnector: () => {},
        simulateCsvUpload: () => {},
        createProvisionalAccount: () => {},
        resetDemoData,
      }}
    >
      {children}
    </ThinkGraphContext.Provider>
  );
};

export function useThinkGraph(): ThinkGraphContextValue {
  const ctx = useContext(ThinkGraphContext);
  if (!ctx) throw new Error('useThinkGraph must be used inside ThinkGraphProvider');
  return ctx;
}

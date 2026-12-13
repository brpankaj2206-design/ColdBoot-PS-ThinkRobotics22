export type PersonaId = 'meera' | 'rohan' | 'vikram' | 'ananya' | 'karthik';

export interface Persona {
  id: PersonaId;
  name: string;
  initials: string;
  roleTitle: string;
  territory: string;
  defaultWorkspace: WorkspaceId;
  briefDensity: 'full' | 'compact' | 'summary' | 'technical';
  defaultAccountTab: AccountTabId;
  canApproveMerges: boolean;
  canOverrideSuppression: boolean;
  canValidateBom: boolean;
  canViewStewardship: boolean;
}

export type WorkspaceId =
  | 'home'
  | 'account360'
  | 'territory'
  | 'leads'
  | 'next-need'
  | 'merge-review';

export type AccountTabId =
  | 'brief'
  | 'timeline'
  | 'buying-group'
  | 'support';

export type ClaimClass = 'AUDITED_INTERNAL' | 'PUBLIC_EVIDENCE' | 'INFERRED';

export type TrustState =
  | 'verified'
  | 'supported'
  | 'single-source'
  | 'disputed'
  | 'stale'
  | 'inferred'
  | 'unknown';

export interface EvidenceSource {
  id: string;
  type:
    | 'Zoho CRM'
    | 'Storefront ERP'
    | 'IndiaMART (Simulated)'
    | 'GeM (Simulated)'
    | 'MCA Registry'
    | 'Public News'
    | 'Careers Feed'
    | 'Support Desk'
    | 'Email / RFQ'
    | 'Human Correction';
  recordRef: string;
  authority: 'high' | 'medium' | 'low';
  fetchedAt: string; // YYYY-MM-DD
  excerpt: string;
  licenceNote?: string;
  simulated?: boolean;
}

export interface ClaimVersion {
  value: string;
  changedAt: string;
  changedBy: string;
  reason: string;
}

export interface Claim {
  id: string;
  citationNumber: number;
  accountId: string;
  category:
    | 'identity'
    | 'purchase'
    | 'quote'
    | 'support'
    | 'buying-group'
    | 'funding'
    | 'hiring'
    | 'tender'
    | 'hypothesis'
    | 'location';
  statement: string;
  predicate: string;
  objectValue: string;
  claimClass: ClaimClass;
  trustState: TrustState;
  validFrom: string; // YYYY-MM-DD
  validTo: string | null; // null = open
  ingestedAt: string; // YYYY-MM-DD
  supersededAt: string | null;
  supersededByClaimId?: string;
  supersedesClaimId?: string;
  sources: EvidenceSource[];
  confidenceLabel: string;
  conflictAlternative?: {
    sourceName: string;
    value: string;
    fetchedAt: string;
    excerpt: string;
  };
  verifyStep?: string;
  reasoningCitations?: number[];
  relatedSkuId?: string;
  history: ClaimVersion[];
  learnedFromFeedback?: boolean;
}

export interface LinkedIdentity {
  id: string;
  source: string;
  externalId: string;
  displayName: string;
  matchBasis: string;
  confidence: number;
  status: 'linked' | 'under-review';
  simulated?: boolean;
}

export interface HierarchyNode {
  id: string;
  name: string;
  kind: 'group' | 'legal-entity' | 'plant' | 'lab' | 'department';
  city: string;
  gstin?: string;
  edgeType: 'confirmed' | 'soft-link' | 'public-derived';
  ordersCount: number;
  openQuotesCount: number;
  revenueInrLakhs: number;
  linkedRecordsCount: number;
  children?: HierarchyNode[];
}

export type BuyingRole =
  | 'Engineering'
  | 'R&D'
  | 'Operations'
  | 'Procurement'
  | 'Finance'
  | 'Management';

export interface Contact {
  id: string;
  accountId: string;
  name: string;
  title: string;
  role: BuyingRole;
  email: string;
  channel: 'Email' | 'Phone' | 'WhatsApp';
  interactionsCount: number;
  lastInteraction: string;
  validFrom: string;
  validTo: string | null; // null = active
  ingestedEndedAt?: string;
  status: 'active' | 'left' | 'stale';
  claimId?: string;
}

export interface OrderRecord {
  id: string;
  accountId: string;
  skuId: string;
  skuName: string;
  category: 'Jetson' | 'LiDAR' | 'Carrier' | 'Camera' | 'Enclosure' | 'Actuator';
  qty: number;
  date: string;
  source: 'Storefront' | 'ERP' | 'GeM (Simulated)';
  amountInrLakhs: number;
  claimId: string;
}

export interface QuoteRecord {
  id: string;
  accountId: string;
  skuSummary: string;
  createdAt: string;
  ageDays: number;
  status: 'open' | 'closed-won' | 'expired';
  amountInrLakhs: number;
  claimId: string;
}

export interface BomLine {
  id: string;
  rawPartText: string;
  resolvedSkuId: string | null;
  qty: number;
}

export interface AccountBom {
  id: string;
  accountId: string;
  name: string;
  updatedAt: string;
  validatedBy: string | null;
  validatedAt: string | null;
  lines: BomLine[];
}

export interface SupportTicket {
  id: string;
  accountId: string;
  type: 'RMA' | 'Delivery Delay' | 'Refund Dispute' | 'Warranty';
  summary: string;
  openedAt: string;
  closedAt: string | null;
  ageDays: number;
  severity: 'P1' | 'P2' | 'P3';
  status: 'open' | 'closed';
  owner: string;
  claimId: string;
}

export interface SuppressionOverride {
  accountId: string;
  overriddenBy: string;
  overriddenAt: string;
  reason: string;
}

export interface Account {
  id: string;
  name: string;
  legalEntity: string;
  parentName?: string;
  gstin: string;
  pan: string;
  cin?: string;
  state: 'KA' | 'TN' | 'MH' | 'DL' | 'TG';
  city: string;
  sector: 'Robotics OEM' | 'Autonomous Drones' | 'University Lab' | 'Industrial Automation' | 'Defence & Space';
  ownerId: PersonaId | null;
  ownerName: string;
  isProvisional?: boolean;
  coverageCount: number;
  coverageTotal: number;
  publicSourcesFound: number;
  publicSourcesTotal: number;
  publicCoverageLabel: 'High' | 'Moderate' | 'Thin' | 'None';
  publicGapText: string;
  linkedIdentities: LinkedIdentity[];
  hierarchy: HierarchyNode;
  priorityConflicts: string[];
  sharedGoalPoints: { id: string; text: string; citationNumber: number; claimId: string }[];
  suggestedQuestions: string[];
  hasRecentFunding: boolean;
  fundingDate?: string;
  hasRecentRoboticsHiring: boolean;
  hiringDate?: string;
  hiringRolesCount?: number;
}

export type ProgressionStageId =
  | 'devkit'
  | 'carrier'
  | 'sensors'
  | 'enclosure'
  | 'production'
  | 'bulk'
  | 'fleet';

export interface NextNeedSignal {
  id: string;
  accountId: string;
  predictedNeed: string;
  shortTag: string;
  confidence: 'High' | 'Medium-High' | 'Medium';
  freshnessDays: number;
  currentStage: ProgressionStageId;
  nextStage: ProgressionStageId;
  ownedStages: ProgressionStageId[];
  internalClaimIds: string[];
  publicClaimIds: string[];
  hypothesisText: string;
  compatibleRuleId: string;
  compatibleSkuIds: string[];
  confirmCriteria: string;
  disproveCriteria: string;
  status: 'active' | 'accepted' | 'rejected' | 'snoozed';
  rejectReason?: string;
}

export interface EnquiryItem {
  id: string;
  source: 'IndiaMART' | 'GeM' | 'Email' | 'Storefront';
  simulated?: boolean;
  rawCompany: string;
  summary: string;
  receivedAt: string;
  matchedAccountId: string | null;
  matchConfidence: number;
  matchStatus: 'auto-matched' | 'needs-review';
  candidateCount: number;
  historySnippet: string;
  handled: boolean;
}

export interface NetNewLead {
  id: string;
  name: string;
  orgType: 'Startup' | 'University' | 'Industrial' | 'OEM';
  state: 'KA' | 'TN' | 'MH' | 'TG';
  parentOrg: string | null;
  evidenceSummary: string;
  evidenceDate: string;
  citationRef: string;
  relevanceReason: string;
  lookalikeAccountId: string;
  dedupStatus: 'not-in-crm' | 'possible-match' | 'moved-to-expand';
  checkedSourcesCount: number;
  licenceNote: string;
  status: 'open' | 'crm-proposed' | 'dismissed';
  dismissReason?: string;
  relatedProposalId?: string;
}

export interface SkuItem {
  id: string;
  name: string;
  family: 'Compute' | 'Carriers' | 'Sensors' | 'Enclosures';
  series: string;
  status: 'Active' | 'End-of-Life' | 'Limited';
  priceInr: number;
  specs: string;
  aliases: string[];
  customerPartMaps: number;
  datasheetRef: string;
  reorderIntervalDays: number;
  lifecycleNext: string[];
}

export interface CompatibilityRule {
  id: string;
  sourceSkuId: string;
  targetSkuId: string;
  relation: 'compatible' | 'requires-adapter' | 'incompatible';
  note: string;
  sourceDoc: string;
  validatedBy: string;
  validatedAt: string;
}

export interface MatchFeature {
  feature: string;
  detail: string;
  weight: number;
}

export interface MergeProposal {
  id: string;
  kind: 'ambiguous-match' | 'flagged-wrong' | 'hierarchy' | 'conflict';
  confidence: number;
  confidenceBand: 'Ambiguous' | 'Flagged' | 'Low';
  recordA: {
    source: string;
    name: string;
    gstin: string;
    city: string;
    email: string;
    accountId?: string;
  };
  recordB: {
    source: string;
    name: string;
    gstin: string;
    city: string;
    email: string;
  };
  features: MatchFeature[];
  riskNote: string;
  impactSummary: string;
  status: 'pending' | 'approved' | 'edited-subsidiary' | 'rejected' | 'deferred';
}

export interface ExistingMerge {
  id: string;
  mergedTitle: string;
  mergedAt: string;
  method: 'Auto (Tier 1)' | 'Steward Approved (Tier 2)';
  confidence: number;
  flaggedBy?: string;
  flaggedAt?: string;
  flaggedReason?: string;
  recordsRestored: string[];
  claimsReattachingCount: number;
  undoEffect: string;
  accountIdA: string;
  accountNameA: string;
  accountNameB: string;
  gstinA?: string;
  gstinB?: string;
  cityA?: string;
  cityB?: string;
  status: 'active' | 'reversed';
}

export interface DoNotMergeRule {
  id: string;
  entityA: string;
  entityB: string;
  createdAt: string;
  createdBy: string;
  reason: string;
}

export interface CorrectionProposal {
  id: string;
  accountId: string;
  claimId: string;
  fieldLabel: string;
  currentValue: string;
  proposedValue: string;
  reason: string;
  submittedBy: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ConnectorStatus {
  id: string;
  name: string;
  mode: 'LIVE READ-ONLY' | 'FILE UPLOAD' | 'SIMULATED' | 'CURATED SAMPLE';
  lastSync: string;
  recordCount: number;
  rejectedCount: number;
  rejectedReasons: string[];
  latencyMs: number;
  status: 'healthy' | 'delayed' | 'paused';
  delayNote?: string;
  lawfulBasis: string;
  schedule: string;
  sampleFields: string[];
}

export interface TaskItem {
  id: string;
  title: string;
  accountId: string;
  accountName: string;
  assigneeName: string;
  dueDate: string;
  kind: 'follow-up' | 'validation' | 'handoff' | 'support';
  evidenceNote: string;
  completed: boolean;
  handedOffFrom?: string;
}

export interface CommentItem {
  id: string;
  accountId: string;
  authorName: string;
  createdAt: string;
  body: string;
  pinned?: boolean;
  claimId?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  tier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  actor: string;
  action: string;
  objectRef: string;
  beforeSummary: string;
  afterSummary: string;
}

export interface TerritoryFilterPills {
  states: ('KA' | 'TN' | 'MH' | 'DL' | 'TG')[];
  categories: ('Jetson' | 'LiDAR' | 'Carrier' | 'Camera' | 'Enclosure' | 'Actuator')[];
  purchaseWindowMonths: number;
  requireFundingOrHiring: boolean;
  requireFunding: boolean;
  requireHiring: boolean;
  recentSignalDays: number;
  recentAmbiguousFlag: boolean;
  noOpenQuoteDays: number | null;
  excludeSuppressed: boolean;
}

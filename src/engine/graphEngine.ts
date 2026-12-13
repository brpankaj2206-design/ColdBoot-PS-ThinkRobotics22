import type {
  Account,
  BuyingRole,
  Claim,
  CompatibilityRule,
  Contact,
  OrderRecord,
  QuoteRecord,
  SkuItem,
  SupportTicket,
  SuppressionOverride,
  TerritoryFilterPills,
} from '../types/graph';

export const REFERENCE_TODAY = '2026-12-12';

export function daysBetween(dateA: string, dateB: string): number {
  const a = Date.parse(dateA + 'T00:00:00Z');
  const b = Date.parse(dateB + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Bi-temporal claim projection:
 * - When asOfDate is null (LIVE): returns claims currently active (not superseded)
 *   plus optionally superseded claims when includeSuperseded = true.
 * - When asOfDate is a YYYY-MM-DD string: reconstructs what the system KNEW at asOfDate:
 *   only claims with ingestedAt <= asOfDate AND validFrom <= asOfDate,
 *   and NOT yet superseded at asOfDate (supersededAt === null || supersededAt > asOfDate).
 */
export function getClaimsAsOf(
  claims: Claim[],
  asOfDate: string | null,
  includeSuperseded = false
): Claim[] {
  if (!asOfDate) {
    return claims.filter((c) => includeSuperseded || c.supersededAt === null);
  }

  return claims.filter((c) => {
    if (c.ingestedAt > asOfDate) return false;
    if (c.validFrom > asOfDate) return false;
    const wasSupersededByThen = c.supersededAt !== null && c.supersededAt <= asOfDate;
    if (!includeSuperseded && wasSupersededByThen) return false;
    return true;
  });
}

/**
 * Bi-temporal contact projection:
 * If a contact left AFTER asOfDate or the system learned they left AFTER asOfDate,
 * they appear active as of that historical date!
 */
export function getContactsAsOf(contacts: Contact[], asOfDate: string | null): Contact[] {
  if (!asOfDate) return contacts;
  return contacts
    .filter((c) => c.validFrom <= asOfDate)
    .map((c) => {
      if (c.status === 'left' && c.ingestedEndedAt && c.ingestedEndedAt > asOfDate) {
        return {
          ...c,
          status: 'active' as const,
          validTo: null,
        };
      }
      return c;
    });
}

export interface SensitivityEvaluation {
  isSuppressed: boolean;
  isOverridden: boolean;
  triggerTicket: SupportTicket | null;
  ruleLabel: string | null;
  overrideInfo: SuppressionOverride | null;
}

/**
 * Deterministic Support Sensitivity Rule Engine:
 * Suppresses commercial upsell when an open RMA/Dispute exceeds 7 days
 * or any P1 ticket is currently open (unless a Tier 3 manager override is logged).
 * Also respects As-Of date so historical replay accurately hides future RMAs.
 */
export function evaluateAccountSensitivity(
  accountId: string,
  tickets: SupportTicket[],
  overrides: SuppressionOverride[],
  asOfDate: string | null = null
): SensitivityEvaluation {
  const accountTickets = tickets.filter((t) => {
    if (t.accountId !== accountId) return false;
    if (asOfDate) {
      if (t.openedAt > asOfDate) return false;
      if (t.closedAt && t.closedAt <= asOfDate) return false;
      return true;
    }
    return t.status === 'open';
  });

  const trigger =
    accountTickets.find(
      (t) =>
        t.severity === 'P1' ||
        ((t.type === 'RMA' || t.type === 'Refund Dispute' || t.type === 'Delivery Delay') &&
          t.ageDays > 7)
    ) ?? null;

  if (!trigger) {
    return {
      isSuppressed: false,
      isOverridden: false,
      triggerTicket: null,
      ruleLabel: null,
      overrideInfo: null,
    };
  }

  const overrideInfo = !asOfDate
    ? overrides.find((o) => o.accountId === accountId) ?? null
    : null;

  const ruleLabel =
    trigger.severity === 'P1'
      ? `P1 ${trigger.type} open (${trigger.ageDays}d) → Do-Not-Pitch active`
      : `${trigger.type} open > 7 days (${trigger.ageDays}d) → expansion pitches suppressed`;

  return {
    isSuppressed: !overrideInfo,
    isOverridden: Boolean(overrideInfo),
    triggerTicket: trigger,
    ruleLabel,
    overrideInfo,
  };
}

/**
 * Natural Language -> Structured Territory Filter Pills (deterministic parser)
 * Flags ambiguous phrases like "recently" so the user can inspect and edit them.
 */
export function parseTerritoryQuery(rawText: string): TerritoryFilterPills {
  const q = rawText.toLowerCase();

  const states: TerritoryFilterPills['states'] = [];
  if (q.includes('karnataka') || /\bka\b/.test(q)) states.push('KA');
  if (q.includes('tamil nadu') || /\btn\b/.test(q)) states.push('TN');
  if (q.includes('maharashtra') || /\bmh\b/.test(q)) states.push('MH');
  if (q.includes('telangana') || /\btg\b/.test(q)) states.push('TG');
  if (q.includes('delhi') || /\bdl\b/.test(q)) states.push('DL');

  const categories: TerritoryFilterPills['categories'] = [];
  if (q.includes('jetson') || q.includes('orin')) categories.push('Jetson');
  if (q.includes('lidar')) categories.push('LiDAR');
  if (q.includes('carrier')) categories.push('Carrier');
  if (q.includes('camera')) categories.push('Camera');
  if (q.includes('enclosure')) categories.push('Enclosure');

  const monthMatch = q.match(/(\d+)\s*(?:month|months|mo)/);
  const purchaseWindowMonths = monthMatch ? Math.max(1, Number(monthMatch[1])) : 12;

  const hasFunding = q.includes('fund') || q.includes('series') || q.includes('grant');
  const hasHiring = q.includes('hir') || q.includes('job') || q.includes('role');
  const requireFundingOrHiring = hasFunding && hasHiring;

  const recentAmbiguousFlag = q.includes('recent');
  const signalDaysMatch = q.match(/signal[^\d]{0,12}(\d+)\s*d/);
  const recentSignalDays = signalDaysMatch ? Number(signalDaysMatch[1]) : 90;

  let noOpenQuoteDays: number | null = null;
  const quoteMatch = q.match(/no\s+open\s+quot(?:e|ation)[^\d]{0,18}(\d+)\s*(?:day|days|d)/);
  if (quoteMatch) {
    noOpenQuoteDays = Number(quoteMatch[1]);
  } else if (q.includes('no open quot')) {
    noOpenQuoteDays = 45;
  }

  return {
    states,
    categories,
    purchaseWindowMonths,
    requireFundingOrHiring,
    requireFunding: hasFunding && !hasHiring,
    requireHiring: hasHiring && !hasFunding,
    recentSignalDays,
    recentAmbiguousFlag,
    noOpenQuoteDays,
    excludeSuppressed: q.includes('exclude suppressed') || q.includes('no support issue'),
  };
}

export interface TerritoryMatchRow {
  account: Account;
  rank: number;
  matchedCount: number;
  totalConditions: number;
  reasons: { label: string; claimId?: string; citationNumber?: number }[];
  lastPurchaseLabel: string;
  publicSignalLabel: string;
  quoteStatusLabel: string;
  sensitivity: SensitivityEvaluation;
  rolesMapped: number;
  missingRoles: BuyingRole[];
  championName: string;
  staleContactsCount: number;
}

export interface TerritoryExclusionItem {
  account: Account;
  reasonCategory: 'open-quote' | 'support-suppressed' | 'geography' | 'purchase' | 'public-signal';
  detail: string;
}

export interface TerritoryExecutionResult {
  matches: TerritoryMatchRow[];
  exclusions: TerritoryExclusionItem[];
  exclusionCounts: Record<TerritoryExclusionItem['reasonCategory'], number>;
  dataGapAccounts: Account[];
}

const ALL_ROLES: BuyingRole[] = [
  'Engineering',
  'R&D',
  'Operations',
  'Procurement',
  'Finance',
  'Management',
];

export function computeBuyingGroupSummary(accountId: string, contacts: Contact[]) {
  const acctContacts = contacts.filter((c) => c.accountId === accountId);
  const activeRoles = new Set<BuyingRole>();
  let staleCount = 0;
  let champion: Contact | null = null;

  for (const c of acctContacts) {
    if (c.status === 'active') {
      activeRoles.add(c.role);
      if (!champion || c.interactionsCount > champion.interactionsCount) {
        champion = c;
      }
    } else {
      staleCount += 1;
    }
  }

  const missingRoles = ALL_ROLES.filter((r) => !activeRoles.has(r));
  return {
    rolesMapped: activeRoles.size,
    totalRoles: ALL_ROLES.length,
    missingRoles,
    championName: champion ? `${champion.name} (${champion.role})` : 'Unmapped',
    staleContactsCount: staleCount,
  };
}

/**
 * Deterministic multi-hop Territory Query execution across Accounts, Orders, Quotes,
 * Public Signals, Support Tickets, and Buying Group contacts.
 */
export function executeTerritoryQuery(
  accounts: Account[],
  orders: OrderRecord[],
  quotes: QuoteRecord[],
  claims: Claim[],
  tickets: SupportTicket[],
  overrides: SuppressionOverride[],
  contacts: Contact[],
  pills: TerritoryFilterPills
): TerritoryExecutionResult {
  const matches: TerritoryMatchRow[] = [];
  const exclusions: TerritoryExclusionItem[] = [];
  const dataGapAccounts: Account[] = [];

  const exclusionCounts: Record<TerritoryExclusionItem['reasonCategory'], number> = {
    'open-quote': 0,
    'support-suppressed': 0,
    geography: 0,
    purchase: 0,
    'public-signal': 0,
  };

  for (const account of accounts) {
    if (account.isProvisional) continue;

    if (account.publicSourcesFound === 0) {
      dataGapAccounts.push(account);
    }

    const sensitivity = evaluateAccountSensitivity(account.id, tickets, overrides, null);
    const reasons: TerritoryMatchRow['reasons'] = [];
    let totalConditions = 0;
    let matchedCount = 0;

    // 1. Geography condition
    if (pills.states.length > 0) {
      totalConditions += 1;
      if (pills.states.includes(account.state)) {
        matchedCount += 1;
        reasons.push({ label: `Region ${account.state} (${account.city})` });
      } else {
        exclusions.push({
          account,
          reasonCategory: 'geography',
          detail: `State ${account.state} outside selected (${pills.states.join(', ')})`,
        });
        exclusionCounts.geography += 1;
        continue;
      }
    }

    // 2. Purchase condition
    const acctOrders = orders.filter((o) => o.accountId === account.id);
    const matchingOrders = acctOrders.filter((o) => {
      const withinMonths = daysBetween(o.date, REFERENCE_TODAY) <= pills.purchaseWindowMonths * 31;
      const catMatch =
        pills.categories.length === 0 || pills.categories.includes(o.category);
      return withinMonths && catMatch;
    });

    if (pills.categories.length > 0) {
      totalConditions += 1;
      if (matchingOrders.length > 0) {
        matchedCount += 1;
        const latest = matchingOrders[0];
        const claim = claims.find((c) => c.id === latest.claimId);
        reasons.push({
          label: `${latest.skuName} ×${latest.qty} (${formatShortDate(latest.date)})`,
          claimId: claim?.id,
          citationNumber: claim?.citationNumber,
        });
      } else {
        exclusions.push({
          account,
          reasonCategory: 'purchase',
          detail: `No ${pills.categories.join('/')} order within ${pills.purchaseWindowMonths} mo`,
        });
        exclusionCounts.purchase += 1;
        continue;
      }
    }

    // 3. Public signal condition
    const needsPublic =
      pills.requireFundingOrHiring || pills.requireFunding || pills.requireHiring;
    const fundingWithin =
      account.hasRecentFunding &&
      account.fundingDate &&
      daysBetween(account.fundingDate, REFERENCE_TODAY) <= pills.recentSignalDays;
    const hiringWithin =
      account.hasRecentRoboticsHiring &&
      account.hiringDate &&
      daysBetween(account.hiringDate, REFERENCE_TODAY) <= pills.recentSignalDays;

    let publicPassed = true;
    if (pills.requireFundingOrHiring) {
      totalConditions += 1;
      publicPassed = Boolean(fundingWithin || hiringWithin);
    } else if (pills.requireFunding) {
      totalConditions += 1;
      publicPassed = Boolean(fundingWithin);
    } else if (pills.requireHiring) {
      totalConditions += 1;
      publicPassed = Boolean(hiringWithin);
    }

    if (needsPublic) {
      if (publicPassed) {
        matchedCount += 1;
        if (fundingWithin && account.fundingDate) {
          const fundingClaim = claims.find(
            (c) => c.accountId === account.id && c.category === 'funding' && !c.supersededAt
          );
          reasons.push({
            label: `Funding event (${formatShortDate(account.fundingDate)})`,
            claimId: fundingClaim?.id,
            citationNumber: fundingClaim?.citationNumber,
          });
        }
        if (hiringWithin && account.hiringDate) {
          const hiringClaim = claims.find(
            (c) => c.accountId === account.id && c.category === 'hiring' && !c.supersededAt
          );
          reasons.push({
            label: `${account.hiringRolesCount ?? 2} robotics roles (${formatShortDate(
              account.hiringDate
            )})`,
            claimId: hiringClaim?.id,
            citationNumber: hiringClaim?.citationNumber,
          });
        }
      } else {
        exclusions.push({
          account,
          reasonCategory: 'public-signal',
          detail:
            account.publicSourcesFound === 0
              ? 'No verified public-signal coverage'
              : `No qualifying signal within ${pills.recentSignalDays} days`,
        });
        exclusionCounts['public-signal'] += 1;
        continue;
      }
    }

    // 4. Open quote condition
    const acctOpenQuotes = quotes.filter(
      (q) => q.accountId === account.id && q.status === 'open'
    );
    const recentOpenQuote =
      pills.noOpenQuoteDays !== null
        ? acctOpenQuotes.find((q) => q.ageDays <= pills.noOpenQuoteDays!)
        : null;

    if (pills.noOpenQuoteDays !== null) {
      totalConditions += 1;
      if (!recentOpenQuote) {
        matchedCount += 1;
        reasons.push({ label: `No open quotation in ${pills.noOpenQuoteDays}d` });
      } else {
        exclusions.push({
          account,
          reasonCategory: 'open-quote',
          detail: `Open quote ${recentOpenQuote.id} (${recentOpenQuote.ageDays}d old)`,
        });
        exclusionCounts['open-quote'] += 1;
        continue;
      }
    }

    // 5. Support sensitivity exclusion pill (optional)
    if (pills.excludeSuppressed && sensitivity.isSuppressed) {
      exclusions.push({
        account,
        reasonCategory: 'support-suppressed',
        detail: sensitivity.ruleLabel ?? 'Active support sensitivity',
      });
      exclusionCounts['support-suppressed'] += 1;
      continue;
    }

    const latestOrder = matchingOrders[0] ?? acctOrders[0];
    const lastPurchaseLabel = latestOrder
      ? `${latestOrder.skuName} ×${latestOrder.qty}`
      : 'None in window';

    const signalParts: string[] = [];
    if (fundingWithin) signalParts.push('Funding');
    if (hiringWithin) signalParts.push(`${account.hiringRolesCount ?? 2} roles`);
    const publicSignalLabel =
      signalParts.length > 0 ? signalParts.join(' · ') : account.publicSourcesFound === 0 ? 'No coverage' : 'None in window';

    const quoteStatusLabel =
      acctOpenQuotes.length > 0
        ? `${acctOpenQuotes[0].id} (${acctOpenQuotes[0].ageDays}d)`
        : 'None';

    const bg = computeBuyingGroupSummary(account.id, contacts);

    matches.push({
      account,
      rank: 0,
      matchedCount: Math.max(1, matchedCount),
      totalConditions: Math.max(1, totalConditions),
      reasons,
      lastPurchaseLabel,
      publicSignalLabel,
      quoteStatusLabel,
      sensitivity,
      rolesMapped: bg.rolesMapped,
      missingRoles: bg.missingRoles,
      championName: bg.championName,
      staleContactsCount: bg.staleContactsCount,
    });
  }

  // Deterministic ranking: unsuppressed first, higher coverage + signal recency first
  matches.sort((a, b) => {
    if (a.sensitivity.isSuppressed !== b.sensitivity.isSuppressed) {
      return a.sensitivity.isSuppressed ? 1 : -1;
    }
    const scoreA =
      a.matchedCount * 10 +
      (a.account.hasRecentFunding ? 4 : 0) +
      (a.account.hasRecentRoboticsHiring ? 3 : 0) +
      a.account.coverageCount;
    const scoreB =
      b.matchedCount * 10 +
      (b.account.hasRecentFunding ? 4 : 0) +
      (b.account.hasRecentRoboticsHiring ? 3 : 0) +
      b.account.coverageCount;
    return scoreB - scoreA;
  });

  matches.forEach((m, idx) => {
    m.rank = idx + 1;
  });

  return {
    matches,
    exclusions,
    exclusionCounts,
    dataGapAccounts,
  };
}

export interface BomLineValidationResult {
  lineNumber: number;
  rawText: string;
  qty: number;
  resolvedSku: SkuItem | null;
  status: 'compatible' | 'warning' | 'unknown' | 'no-rule';
  ruleId?: string;
  explanation: string;
}

/**
 * Deterministic BOM Validator:
 * Resolves each BOM line against catalogue SKUs and aliases, then checks
 * compatibility strictly against validated deterministic rules (never inventing compatibility).
 */
export function validateBomText(
  bomText: string,
  catalog: SkuItem[],
  rules: CompatibilityRule[]
): BomLineValidationResult[] {
  const rawLines = bomText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = rawLines.map((raw, idx) => {
    const qtyMatch = raw.match(/(?:x|×|qty[:\s]*)\s*(\d+)/i);
    const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
    const lower = raw.toLowerCase();

    const matchedSku =
      catalog.find(
        (sku) =>
          lower.includes(sku.id.toLowerCase()) ||
          lower.includes(sku.name.toLowerCase()) ||
          sku.aliases.some((alias) => lower.includes(alias.toLowerCase()))
      ) ?? null;

    return {
      lineNumber: idx + 1,
      rawText: raw,
      qty,
      resolvedSku: matchedSku,
    };
  });

  // Identify primary compute module in the BOM if present
  const primaryCompute = parsed.find((p) => p.resolvedSku?.family === 'Compute')?.resolvedSku ?? null;

  return parsed.map((item) => {
    if (!item.resolvedSku) {
      return {
        ...item,
        status: 'unknown',
        explanation: 'Not in Think Robotics catalogue; request part mapping before quoting.',
      };
    }

    if (!primaryCompute || item.resolvedSku.id === primaryCompute.id) {
      return {
        ...item,
        status: 'compatible',
        explanation: `Resolved to ${item.resolvedSku.id} (${item.resolvedSku.status}) — anchor compute SKU.`,
      };
    }

    const rule = rules.find(
      (r) =>
        (r.sourceSkuId === primaryCompute.id && r.targetSkuId === item.resolvedSku!.id) ||
        (r.targetSkuId === primaryCompute.id && r.sourceSkuId === item.resolvedSku!.id)
    );

    if (!rule) {
      return {
        ...item,
        status: 'no-rule',
        explanation: `No deterministic compatibility rule found between ${primaryCompute.name} and ${item.resolvedSku.name}; not asserted compatible.`,
      };
    }

    if (rule.relation === 'incompatible') {
      return {
        ...item,
        status: 'warning',
        ruleId: rule.id,
        explanation: `Incompatible (${rule.id}): ${rule.note}`,
      };
    }

    if (rule.relation === 'requires-adapter') {
      return {
        ...item,
        status: 'warning',
        ruleId: rule.id,
        explanation: `Requires adapter (${rule.id}): ${rule.note}`,
      };
    }

    return {
      ...item,
      status: 'compatible',
      ruleId: rule.id,
      explanation: `Validated compatible (${rule.id}): ${rule.note}`,
    };
  });
}

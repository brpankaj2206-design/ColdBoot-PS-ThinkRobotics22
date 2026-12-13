import React, { useState } from 'react';
import {
  Clock,
  Copy,
  Cpu,
  Edit3,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { useThinkGraph } from '../../../context/ThinkGraphContext';
import {
  computeBuyingGroupSummary,
  daysBetween,
  formatShortDate,
  getClaimsAsOf,
  getContactsAsOf,
  type SensitivityEvaluation,
} from '../../../engine/graphEngine';
import type { Account } from '../../../types/graph';
import {
  CitationButton,
  ClaimClassMarker,
  HonestGapRow,
  TrustStateText,
} from '../../shared/CommonUI';

export const AccountBriefTab: React.FC<{
  account: Account;
  sensitivity: SensitivityEvaluation;
  onJumpToSupport: () => void;
  onJumpToBuyingGroup: () => void;
}> = ({ account, sensitivity, onJumpToSupport, onJumpToBuyingGroup }) => {
  const {
    claims,
    contacts,
    asOfDate,
    openEvidence,
    openCorrectionForClaim,
    setActiveWorkspace,
  } = useThinkGraph();

  const [copiedBrief, setCopiedBrief] = useState(false);

  const visibleClaims = getClaimsAsOf(
    claims.filter((c) => c.accountId === account.id),
    asOfDate,
    false
  );
  const internalClaims = visibleClaims.filter((c) => c.claimClass === 'AUDITED_INTERNAL');
  const publicClaims = visibleClaims.filter((c) => c.claimClass === 'PUBLIC_EVIDENCE');
  const hypothesisClaims = visibleClaims.filter((c) => c.claimClass === 'INFERRED');

  const projectedContacts = getContactsAsOf(
    contacts.filter((c) => c.accountId === account.id),
    asOfDate
  );
  const bg = computeBuyingGroupSummary(account.id, projectedContacts);

  const handleCopyBrief = () => {
    const lines = [
      `ThinkGraph Proof-First Brief — ${account.name} (GSTIN: ${account.gstin})`,
      `As-Of: ${asOfDate ? formatShortDate(asOfDate) : 'LIVE 12 Dec 2026'}`,
      '',
      'AUDITED INTERNAL FACTS:',
      ...internalClaims.map((c) => `- [${c.citationNumber}] ${c.statement}`),
      '',
      'DATED PUBLIC EVIDENCE (SIMULATED):',
      ...(publicClaims.length > 0
        ? publicClaims.map((c) => `- [${c.citationNumber}] ${c.statement}`)
        : ['- No verified public evidence found in 4 permitted sources.']),
      '',
      'INFERRED HYPOTHESES:',
      ...hypothesisClaims.map((c) => `- [${c.citationNumber}] ${c.statement}`),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Honest Coverage Strip + Copy Action */}
      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-4 py-2.5 bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl text-xs">
        <div className="flex items-center gap-2 text-[#4A453E] min-w-0">
          <span className="font-semibold text-[#1F1D1A] whitespace-nowrap shrink-0">
            Public coverage: {account.publicCoverageLabel} ({account.publicSourcesFound}/{account.publicSourcesTotal})
          </span>
          <span className="text-[#847C71] shrink-0">·</span>
          <span className="truncate">{account.publicGapText}</span>
        </div>

        <button
          type="button"
          onClick={handleCopyBrief}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4A453E] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          {copiedBrief ? 'Copied brief' : 'Copy cited brief'}
        </button>
      </div>

      {/* Three-Column Proof-First Brief */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Column 1: AUDITED INTERNAL FACTS */}
        <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE8DC]">
            <ClaimClassMarker claimClass="AUDITED_INTERNAL" />
            <span className="font-mono text-[11px] text-[#847C71] tabular-nums">
              {internalClaims.length} fact{internalClaims.length === 1 ? '' : 's'}
            </span>
          </div>

          {internalClaims.length === 0 ? (
            <HonestGapRow text="No internal ERP/CRM facts recorded prior to this As-Of date." />
          ) : (
            <div className="space-y-3.5">
              {internalClaims.map((claim) => (
                <div key={claim.id} className="group space-y-1">
                  <p className="text-[13px] text-[#1F1D1A] leading-relaxed">
                    {claim.statement}
                    <CitationButton
                      number={claim.citationNumber}
                      onClick={() => openEvidence(claim.id)}
                    />
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#847C71]">
                    <div className="flex items-center gap-2">
                      <TrustStateText state={claim.trustState} />
                      <span>·</span>
                      <span className="font-mono tabular-nums">{formatShortDate(claim.validFrom)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCorrectionForClaim(claim.id)}
                      className="inline-flex items-center gap-1 text-[#6B645B] hover:text-[#BF4D1F] cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      Correct
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Buying Group Snapshot inside Internal Facts */}
          <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
            <div>
              <span className="font-medium text-[#1F1D1A]">
                Buying group: {bg.rolesMapped}/{bg.totalRoles} roles mapped
              </span>
              {bg.missingRoles.length > 0 && (
                <div className="text-[11px] text-[#8C3411] mt-0.5">
                  Missing: {bg.missingRoles.slice(0, 3).join(', ')}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onJumpToBuyingGroup}
              className="text-[#BF4D1F] hover:underline font-medium cursor-pointer shrink-0"
            >
              Committee →
            </button>
          </div>
        </section>

        {/* Column 2: DATED PUBLIC EVIDENCE (SIMULATED) */}
        <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE8DC]">
            <div className="flex items-center gap-2">
              <ClaimClassMarker claimClass="PUBLIC_EVIDENCE" />
              <span className="font-mono text-[10px] text-[#8C5B10]">SIMULATED</span>
            </div>
            <span className="font-mono text-[11px] text-[#847C71] tabular-nums">
              {publicClaims.length} claim{publicClaims.length === 1 ? '' : 's'}
            </span>
          </div>

          {publicClaims.length === 0 ? (
            <HonestGapRow text="No verified public evidence found in 4 permitted sources for this date." />
          ) : (
            <div className="space-y-3.5">
              {publicClaims.map((claim) => (
                <div
                  key={claim.id}
                  className={`space-y-1.5 ${
                    claim.trustState === 'disputed'
                      ? 'p-3 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg'
                      : ''
                  }`}
                >
                  <p className="text-[13px] text-[#1F1D1A] leading-relaxed">
                    {claim.statement}
                    <CitationButton
                      number={claim.citationNumber}
                      onClick={() => openEvidence(claim.id)}
                    />
                  </p>
                  {claim.learnedFromFeedback && (
                    <div className="text-[11px] font-medium text-[#2E6F4E]">
                      Learned from your feedback · Verified
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#847C71]">
                    <div className="flex items-center gap-2">
                      <TrustStateText state={claim.trustState} />
                      <span>·</span>
                      <span className="font-mono tabular-nums">{formatShortDate(claim.validFrom)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCorrectionForClaim(claim.id)}
                      className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
                        claim.trustState === 'disputed'
                          ? 'text-[#BF4D1F] underline'
                          : 'text-[#6B645B] hover:text-[#BF4D1F]'
                      }`}
                    >
                      <Edit3 className="w-3 h-3" />
                      {claim.trustState === 'disputed' ? 'Resolve conflict' : 'Correct'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Explicit Gap Row */}
          {account.publicSourcesFound < account.publicSourcesTotal && (
            <HonestGapRow text="No verified GeM / public tender award found in simulated feeds." />
          )}
        </section>

        {/* Column 3: INFERRED HYPOTHESES & NEXT ACTIONS */}
        <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE8DC]">
            <ClaimClassMarker claimClass="INFERRED" />
            <span className="font-mono text-[11px] text-[#847C71]">Verify before pitching</span>
          </div>

          {/* Support Sensitivity Override on Next Actions */}
          {sensitivity.isSuppressed && sensitivity.triggerTicket ? (
            <div className="p-3.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C3411]">
                <ShieldAlert className="w-4 h-4 text-[#BF4D1F] shrink-0" />
                Upsell Actions Suppressed
              </div>
              <p className="text-xs text-[#7F2D0E] leading-relaxed">
                Next action replaced with: <strong>Resolve {sensitivity.triggerTicket.id} first</strong>{' '}
                (owner: {sensitivity.triggerTicket.owner}). Expansion recommendations unlock automatically once closed.
              </p>
              <button
                type="button"
                onClick={onJumpToSupport}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
              >
                Open Support & {sensitivity.triggerTicket.id}
              </button>
            </div>
          ) : null}

          {hypothesisClaims.length === 0 ? (
            <HonestGapRow text="Insufficient signal density to generate verified next-need hypotheses." />
          ) : (
            <div className="space-y-3.5">
              {hypothesisClaims.map((hyp) => (
                <div key={hyp.id} className="space-y-2 p-3.5 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg">
                  <p className="text-[13px] font-medium text-[#1F1D1A] leading-snug">
                    {hyp.statement}
                    <CitationButton
                      number={hyp.citationNumber}
                      onClick={() => openEvidence(hyp.id)}
                    />
                  </p>
                  {hyp.verifyStep && (
                    <p className="text-xs text-[#5A544C]">
                      <strong className="text-[#8C5B10]">How to verify:</strong> {hyp.verifyStep}
                    </p>
                  )}
                  {hyp.relatedSkuId && (
                    <button
                      type="button"
                      onClick={() => setActiveWorkspace('next-need')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BF4D1F] hover:underline cursor-pointer"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      Inspect SKU compatibility in Next-Need →
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {account.suggestedQuestions.length > 0 && (
            <div className="pt-3 border-t border-[#EFE8DC] space-y-2">
              <h4 className="text-xs font-semibold text-[#1F1D1A]">Suggested Discovery Questions</h4>
              <ol className="space-y-1.5 text-xs text-[#3D3831] list-decimal list-inside">
                {account.suggestedQuestions.map((q, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {q}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>

      {/* Shared-Goal Talking Points Strip */}
      {account.sharedGoalPoints.length > 0 && (
        <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#1F1D1A]">
              Shared-Goal Talking Points (Buying Committee Consensus)
            </h3>
            <span className="text-[11px] text-[#847C71]">Every point grounded in cited claims</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {account.sharedGoalPoints.map((pt) => (
              <div
                key={pt.id}
                className="p-3.5 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg text-xs"
              >
                <p className="text-[#2D2925] leading-relaxed">
                  {pt.text}
                  <CitationButton
                    number={pt.citationNumber}
                    onClick={() => openEvidence(pt.claimId)}
                  />
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

/**
 * Bi-Temporal Dual-Track Timeline with Interactive As-Of Scrubber
 */
const SCRUB_STOPS: { label: string; sub: string; date: string | null }[] = [
  { label: 'Jan 2025', sub: 'Initial CRM', date: '2025-02-01' },
  { label: '01 Mar 2026', sub: 'Pre-Departure', date: '2026-03-01' },
  { label: '15 Apr 2026', sub: 'Post-Bounce', date: '2026-04-15' },
  { label: '05 Nov 2026', sub: 'Series A Ingest', date: '2026-11-05' },
  { label: 'LIVE NOW', sub: '12 Dec 2026', date: null },
];

export const AccountTimelineTab: React.FC<{ account: Account }> = ({ account }) => {
  const { claims, asOfDate, setAsOfDate, openEvidence } = useThinkGraph();
  const [showSuperseded, setShowSuperseded] = useState(true);
  const [classFilter, setClassFilter] = useState<'all' | 'AUDITED_INTERNAL' | 'PUBLIC_EVIDENCE'>('all');

  const accountClaims = claims
    .filter((c) => c.accountId === account.id)
    .filter((c) => (classFilter === 'all' ? true : c.claimClass === classFilter))
    .filter((c) => (showSuperseded ? true : c.supersededAt === null))
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));

  const activeStopIndex = SCRUB_STOPS.findIndex((s) => s.date === asOfDate);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E4DCD0] rounded-xl px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#1F1D1A]">Track filter:</span>
          {(['all', 'AUDITED_INTERNAL', 'PUBLIC_EVIDENCE'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setClassFilter(f)}
              className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                classFilter === f
                  ? 'bg-[#F7E8DF] border-[#E5B9A3] text-[#8C3411] font-medium'
                  : 'bg-[#FAF7F2] border-[#E4DCD0] text-[#5A544C]'
              }`}
            >
              {f === 'all' ? 'All Events' : f === 'AUDITED_INTERNAL' ? 'Internal' : 'Public (SIMULATED)'}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-[#4A453E] cursor-pointer">
          <input
            type="checkbox"
            checked={showSuperseded}
            onChange={(e) => setShowSuperseded(e.target.checked)}
            className="accent-[#BF4D1F]"
          />
          <span>Show superseded claims (struck through)</span>
        </label>
      </div>

      {/* Dual-Track Bi-Temporal Matrix on Warm Dotted Surface */}
      <section className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EFE8DC] flex items-center justify-between bg-[#FAF7F2] text-xs">
          <div className="font-semibold text-[#1F1D1A] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#BF4D1F]" />
            Bi-Temporal Memory: Valid Time (Real World) vs. Learned Time (Ingested)
          </div>
          <span className="text-[#847C71]">Click any event to inspect provenance</span>
        </div>

        <div className="p-5 graph-dot-grid space-y-3">
          {accountClaims.length === 0 ? (
            <HonestGapRow text="Only sparse events recorded for this account filter." />
          ) : (
            accountClaims.map((claim) => {
              const lagDays = Math.max(0, daysBetween(claim.validFrom, claim.ingestedAt));
              const isFutureInAsOf =
                asOfDate !== null && (claim.ingestedAt > asOfDate || claim.validFrom > asOfDate);
              const isSupersededNow =
                claim.supersededAt !== null && (asOfDate === null || claim.supersededAt <= asOfDate);

              return (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => openEvidence(claim.id)}
                  className={`w-full text-left p-4 bg-white border rounded-xl transition-all cursor-pointer ${
                    isFutureInAsOf
                      ? 'opacity-35 border-dashed border-[#D8CEC0]'
                      : isSupersededNow
                      ? 'border-[#DFD5C7] bg-[#FAF7F2]/80'
                      : 'border-[#DDD4C7] hover:border-[#BF4D1F]'
                  }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    {/* Valid Time Track */}
                    <div className="md:col-span-3 space-y-0.5">
                      <div className="text-[10px] font-mono text-[#847C71]">VALID TIME (TRUE)</div>
                      <div className="font-mono text-xs font-semibold text-[#1F1D1A] tabular-nums">
                        {formatShortDate(claim.validFrom)}
                        {claim.validTo ? ` → ${formatShortDate(claim.validTo)}` : ''}
                      </div>
                    </div>

                    {/* Event Statement */}
                    <div className="md:col-span-6 space-y-1">
                      <div className="flex items-center gap-2">
                        <ClaimClassMarker claimClass={claim.claimClass} compact />
                        <span className="font-mono text-[11px] text-[#8C3411]">
                          [{claim.citationNumber}]
                        </span>
                        {isFutureInAsOf && (
                          <span className="text-[10px] font-mono text-[#847C71]">
                            (Not yet known on {formatShortDate(asOfDate!)})
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs leading-snug ${
                          isSupersededNow
                            ? 'line-through text-[#847C71]'
                            : 'text-[#1F1D1A] font-medium'
                        }`}
                      >
                        {claim.statement}
                      </p>
                      {isSupersededNow && claim.supersededAt && (
                        <div className="text-[11px] text-[#8C5B10]">
                          Superseded {formatShortDate(claim.supersededAt)} — preserved for audit replay
                        </div>
                      )}
                    </div>

                    {/* Ingestion Time Track */}
                    <div className="md:col-span-3 md:text-right space-y-0.5">
                      <div className="text-[10px] font-mono text-[#847C71]">LEARNED (INGESTED)</div>
                      <div className="font-mono text-xs text-[#3D3831] tabular-nums">
                        {formatShortDate(claim.ingestedAt)}
                      </div>
                      {lagDays > 0 && (
                        <div className="text-[11px] font-medium text-[#BF4D1F] tabular-nums">
                          +{lagDays}d ingestion lag
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Interactive As-Of Timeline Scrubber */}
        <div className="px-5 py-4 border-t border-[#E4DCD0] bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#1F1D1A]">
              Timeline Scrubber — As-Of Knowledge Replay
            </div>
            <div className="flex items-center gap-2">
              {asOfDate && (
                <span className="text-xs text-[#8C3411] font-medium">
                  Viewing knowledge as of {formatShortDate(asOfDate)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setAsOfDate(null)}
                disabled={asOfDate === null}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#4A453E] bg-[#FAF7F2] hover:bg-[#EFE9DF] disabled:opacity-45 border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Snap to Live
              </button>
            </div>
          </div>

          <div className="relative pt-2 pb-1">
            <div className="hidden sm:block absolute left-8 right-8 top-[18px] h-[2px] bg-[#E4DCD0]" />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 relative">
              {SCRUB_STOPS.map((stop, idx) => {
                const isSelected = activeStopIndex === idx;
                return (
                  <button
                    key={stop.label}
                    type="button"
                    onClick={() => setAsOfDate(stop.date)}
                    className="flex flex-col items-center text-center group cursor-pointer"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${
                        isSelected
                          ? 'bg-[#BF4D1F] border-[#BF4D1F] ring-4 ring-[#F7E8DF]'
                          : 'bg-white border-[#C4B8A7] group-hover:border-[#BF4D1F]'
                      }`}
                    />
                    <span
                      className={`mt-2 text-xs font-medium tabular-nums ${
                        isSelected ? 'text-[#8C3411] font-semibold' : 'text-[#3D3831]'
                      }`}
                    >
                      {stop.label}
                    </span>
                    <span className="text-[11px] text-[#847C71]">{stop.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

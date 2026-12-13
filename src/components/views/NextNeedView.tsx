import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Cpu, Edit3, ShieldAlert } from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { evaluateAccountSensitivity } from '../../engine/graphEngine';
import type { ProgressionStageId } from '../../types/graph';
import { CitationButton, ClaimClassMarker, ModalShell } from '../shared/CommonUI';

const STAGES: { id: ProgressionStageId; label: string }[] = [
  { id: 'devkit', label: 'Dev Kit' },
  { id: 'carrier', label: 'Carrier Board' },
  { id: 'sensors', label: 'Sensors / LiDAR' },
  { id: 'enclosure', label: 'Enclosure' },
  { id: 'production', label: 'Production Modules' },
  { id: 'bulk', label: 'Bulk Deployment' },
  { id: 'fleet', label: 'Fleet Support' },
];

export const NextNeedView: React.FC = () => {
  const {
    signals,
    accounts,
    claims,
    tickets,
    overrides,
    catalogue,
    compatibilityRules,
    openAccount,
    openEvidence,
    acceptSignal,
    editSignalHypothesis,
    rejectSignal,
  } = useThinkGraph();

  const [selectedId, setSelectedId] = useState<string>(signals[0]?.id ?? '');
  const [editingSignalId, setEditingSignalId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [rejectModalSignalId, setRejectModalSignalId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('Customer building hardware in-house');

  const visibleSignals = signals.filter((s) => s.status !== 'rejected');

  const categorized = visibleSignals.map((sig) => {
    const account = accounts.find((a) => a.id === sig.accountId)!;
    const sensitivity = evaluateAccountSensitivity(sig.accountId, tickets, overrides, null);
    return { sig, account, sensitivity };
  });

  const activeFeed = categorized.filter((c) => !c.sensitivity.isSuppressed);
  const heldBackFeed = categorized.filter((c) => c.sensitivity.isSuppressed);

  const selectedEntry =
    categorized.find((c) => c.sig.id === selectedId) ?? heldBackFeed[0] ?? activeFeed[0] ?? null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#1F1D1A] tracking-tight">Next-Need Signals</h1>
        <p className="text-sm text-[#6B645B] mt-1">
          Hardware progression intelligence grounded in inline deterministic SKU compatibility rules and cited evidence.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Feed (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A]">
                Active Signals ({activeFeed.length})
              </span>
              <span className="text-[#847C71]">Sorted by confidence</span>
            </div>
            {activeFeed.length === 0 ? (
              <div className="p-5 text-xs text-[#6B645B]">
                No eligible active signals. Check Held back signals below.
              </div>
            ) : (
              <div className="divide-y divide-[#F0E9DE]">
                {activeFeed.map(({ sig, account }) => {
                  const active = selectedEntry?.sig.id === sig.id;
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(sig.id);
                        setEditingSignalId(null);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        active ? 'bg-[#FAF3EC]' : 'hover:bg-[#FCF9F4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1F1D1A]">{account.name}</span>
                        <span className="font-mono text-[11px] text-[#2E6F4E]">{sig.confidence}</span>
                      </div>
                      <div className="text-xs text-[#4A453E] mt-1">{sig.shortTag}</div>
                      <div className="flex items-center justify-between text-[11px] text-[#847C71] mt-1">
                        <span>Rule {sig.compatibleRuleId}</span>
                        <span className="font-mono tabular-nums">
                          {sig.status === 'accepted' ? 'Approved ✓' : `${sig.freshnessDays}d fresh`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Held Back (Suppressed by Support Sensitivity) */}
          {heldBackFeed.length > 0 && (
            <div className="bg-[#FDF7F4] border border-[#E4B49D] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#ECD0C0] flex items-center justify-between text-xs font-semibold text-[#7F2D0E]">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#BF4D1F]" />
                  Held Back ({heldBackFeed.length})
                </span>
                <span className="font-normal text-[11px]">Support locked</span>
              </div>
              <div className="divide-y divide-[#F0DCD0] bg-white">
                {heldBackFeed.map(({ sig, account, sensitivity }) => {
                  const active = selectedEntry?.sig.id === sig.id;
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(sig.id);
                        setEditingSignalId(null);
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                        active ? 'bg-[#FBF0EA]' : 'hover:bg-[#FDF8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1F1D1A]">{account.name}</span>
                        <span className="font-mono text-[10px] font-semibold text-[#B42318]">HELD</span>
                      </div>
                      <div className="text-xs text-[#6B645B] mt-0.5">{sig.shortTag}</div>
                      <div className="text-[11px] text-[#8C3411] mt-1">
                        {sensitivity.triggerTicket?.id} open {sensitivity.triggerTicket?.ageDays}d
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Detail Panel (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-[#E4DCD0] rounded-xl p-6 space-y-6">
          {selectedEntry ? (
            (() => {
              const { sig, account, sensitivity } = selectedEntry;
              const internalClaims = claims.filter((c) => sig.internalClaimIds.includes(c.id));
              const publicClaims = claims.filter((c) => sig.publicClaimIds.includes(c.id));
              const compatSkus = catalogue.filter((s) => sig.compatibleSkuIds.includes(s.id));
              const matchedRules = compatibilityRules.filter(
                (r) =>
                  r.id === sig.compatibleRuleId ||
                  sig.compatibleSkuIds.includes(r.targetSkuId) ||
                  sig.compatibleSkuIds.includes(r.sourceSkuId)
              );

              return (
                <>
                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EFE8DC]">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#6B645B]">
                        <button
                          type="button"
                          onClick={() => openAccount(account.id, 'brief')}
                          className="font-semibold text-[#BF4D1F] hover:underline cursor-pointer"
                        >
                          {account.name}
                        </button>
                        <span>·</span>
                        <span>Confidence: {sig.confidence}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">Freshness: {sig.freshnessDays}d</span>
                      </div>
                      <h2 className="text-lg font-semibold text-[#1F1D1A] mt-1">
                        {sig.predictedNeed}
                      </h2>
                    </div>

                    {sig.status === 'accepted' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6F4E] bg-[#EDF5F0] border border-[#C6E0D0] px-3 py-1.5 rounded-md">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approved
                      </span>
                    )}
                  </div>

                  {/* Held-Back Suppression Banner (removes pitch buttons completely) */}
                  {sensitivity.isSuppressed && sensitivity.triggerTicket && (
                    <div className="p-4 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs text-[#7F2D0E]">
                        <ShieldAlert className="w-4 h-4 text-[#BF4D1F] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">
                            Signal Held Back — Do-Not-Pitch Suppression Active
                          </div>
                          <p className="mt-0.5">
                            Rule fired: {sensitivity.ruleLabel}. Pitch actions are removed until{' '}
                            <span className="font-mono">{sensitivity.triggerTicket.id}</span> closes in Support.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAccount(account.id, 'support')}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Resolve {sensitivity.triggerTicket.id} first
                      </button>
                    </div>
                  )}

                  {/* Hardware Progression Path (7 Stages) */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#1F1D1A]">
                      Hardware Progression Path
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {STAGES.map((stage) => {
                        const isOwned = sig.ownedStages.includes(stage.id);
                        const isNext = sig.nextStage === stage.id;
                        return (
                          <div
                            key={stage.id}
                            className={`p-2.5 rounded-lg border text-center transition-colors ${
                              isNext
                                ? 'bg-[#FAF2EC] border-[#BF4D1F] text-[#8C3411]'
                                : isOwned
                                ? 'bg-[#EDF5F0] border-[#BBD9C7] text-[#24593E]'
                                : 'bg-[#FAF7F2] border-[#E8E0D4] text-[#847C71]'
                            }`}
                          >
                            <div className="text-[11px] font-semibold leading-tight">
                              {stage.label}
                            </div>
                            <div className="font-mono text-[10px] mt-1">
                              {isNext ? 'NEXT △' : isOwned ? 'OWNED ✓' : 'Later'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Separated Evidence: Internal vs Public (SIMULATED) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg space-y-2">
                      <ClaimClassMarker claimClass="AUDITED_INTERNAL" />
                      {internalClaims.map((c) => (
                        <p key={c.id} className="text-xs text-[#2D2925] leading-relaxed">
                          {c.statement}
                          <CitationButton
                            number={c.citationNumber}
                            onClick={() => openEvidence(c.id)}
                          />
                        </p>
                      ))}
                    </div>

                    <div className="p-4 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg space-y-2">
                      <div className="flex items-center gap-2">
                        <ClaimClassMarker claimClass="PUBLIC_EVIDENCE" />
                        <span className="font-mono text-[10px] text-[#8C5B10]">SIMULATED</span>
                      </div>
                      {publicClaims.length > 0 ? (
                        publicClaims.map((c) => (
                          <p key={c.id} className="text-xs text-[#2D2925] leading-relaxed">
                            {c.statement}
                            <CitationButton
                              number={c.citationNumber}
                              onClick={() => openEvidence(c.id)}
                            />
                          </p>
                        ))
                      ) : (
                        <p className="text-xs text-[#847C71]">No public evidence attached.</p>
                      )}
                    </div>
                  </div>

                  {/* Inferred Hypothesis + Inline Edit */}
                  <div className="p-4 bg-white border border-[#E4DCD0] rounded-lg space-y-2.5">
                    <ClaimClassMarker claimClass="INFERRED" />
                    {editingSignalId === sig.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          aria-label="Edit signal hypothesis"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="w-full p-2.5 text-xs bg-[#FAF7F2] border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#BF4D1F]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (editDraft.trim()) {
                                editSignalHypothesis(sig.id, editDraft.trim());
                              }
                              setEditingSignalId(null);
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
                          >
                            Save Hypothesis Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSignalId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-[#5A544C] border border-[#DDD4C7] rounded-md cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#2D2925] leading-relaxed">{sig.hypothesisText}</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#F0E9DE] text-xs">
                      <div>
                        <span className="font-semibold text-[#2E6F4E]">Confirm if: </span>
                        <span className="text-[#4A453E]">{sig.confirmCriteria}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#8C5B10]">Disprove if: </span>
                        <span className="text-[#4A453E]">{sig.disproveCriteria}</span>
                      </div>
                    </div>
                  </div>

                  {/* Inline Deterministic SKU Compatibility Rules (No Separate Catalogue Screen) */}
                  <div className="p-4 bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1F1D1A] inline-flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-[#BF4D1F]" />
                        Deterministic SKU Compatibility Rules (Rule {sig.compatibleRuleId})
                      </span>
                      <span className="font-mono text-[11px] text-[#6B645B]">
                        Engineering-verified · Non-LLM lookup
                      </span>
                    </div>

                    {matchedRules.length > 0 && (
                      <div className="space-y-1.5">
                        {matchedRules.slice(0, 2).map((rule) => (
                          <div
                            key={rule.id}
                            className="px-3 py-2 bg-white border border-[#E8E0D4] rounded-lg text-xs flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#8C3411]">{rule.id}</span>
                              <span className="mx-1.5 text-[#847C71]">·</span>
                              <span className="font-mono text-[#1F1D1A]">{rule.sourceSkuId}</span>
                              <span className="mx-1.5 text-[#6B645B]">[{rule.relation}]</span>
                              <span className="font-mono text-[#1F1D1A]">{rule.targetSkuId}</span>
                              <p className="text-[11px] text-[#5A544C] mt-0.5">{rule.note}</p>
                            </div>
                            <span className="font-mono text-[10px] text-[#2E6F4E]">
                              {rule.sourceDoc} · {rule.validatedBy}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {compatSkus.map((sku) => (
                        <div
                          key={sku.id}
                          className="p-3 bg-white border border-[#E4DCD0] rounded-lg text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1F1D1A]">{sku.name}</span>
                            <span className="font-mono text-[10px] text-[#847C71]">{sku.id}</span>
                          </div>
                          <div className="text-[11px] text-[#5A544C]">
                            {sku.family} · {sku.specs}
                          </div>
                          <div className="font-mono text-[11px] text-[#2E6F4E]">
                            {sku.status} · ₹{sku.priceInr.toLocaleString('en-IN')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Human Control Actions: Approve / Edit / Reject — ONLY shown when NOT suppressed */}
                  {!sensitivity.isSuppressed && (
                    <div className="pt-3 border-t border-[#EFE8DC] flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={sig.status === 'accepted'}
                        onClick={() => acceptSignal(sig.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {sig.status === 'accepted' ? 'Approved' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDraft(sig.hypothesisText);
                          setEditingSignalId(sig.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#3D3831] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#DDD4C7] rounded-lg cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectModalSignalId(sig.id)}
                        className="px-3 py-2 text-xs font-medium text-[#8C3411] hover:underline cursor-pointer ml-auto"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </>
              );
            })()
          ) : (
            <p className="text-xs text-[#6B645B]">Select a signal to inspect progression details.</p>
          )}
        </div>
      </div>

      {/* Reject Signal Modal */}
      {rejectModalSignalId && (
        <ModalShell
          title="Reject Next-Need Signal"
          subtitle="A rejection reason is required so ThinkGraph calibrates future progression weights."
          onClose={() => setRejectModalSignalId(null)}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4">
            <div className="space-y-2 text-xs">
              {[
                'Customer building hardware in-house',
                'Budget frozen for current quarter',
                'Already purchased from competitor',
                'Incompatible with customer thermal constraints',
              ].map((reason) => (
                <label key={reason} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="sig-reject"
                    checked={rejectReason === reason}
                    onChange={() => setRejectReason(reason)}
                    className="accent-[#BF4D1F]"
                  />
                  <span className="text-[#1F1D1A]">{reason}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalSignalId(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5A544C] border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectSignal(rejectModalSignalId, rejectReason);
                  setRejectModalSignalId(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
              >
                Reject & Record Learning Event
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};

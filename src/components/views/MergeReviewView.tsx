import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  GitMerge,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { formatShortDate } from '../../engine/graphEngine';
import { ModalShell } from '../shared/CommonUI';

type QueueSelection =
  | { kind: 'existing'; id: string }
  | { kind: 'proposal'; id: string };

export const MergeReviewView: React.FC = () => {
  const {
    existingMerges,
    mergeProposals,
    doNotMergeRules,
    accounts,
    reverseExistingMerge,
    approveMergeProposal,
    rejectMergeProposal,
    openAccount,
  } = useThinkGraph();

  // Default to the flagged same-name trap M-0392 for the 6-minute demo
  const [selection, setSelection] = useState<QueueSelection>(() => {
    const firstActiveMerge = existingMerges.find((m) => m.status === 'active') ?? existingMerges[0];
    if (firstActiveMerge) return { kind: 'existing', id: firstActiveMerge.id };
    return { kind: 'proposal', id: mergeProposals[0]?.id ?? '' };
  });

  const [saveDoNotMerge, setSaveDoNotMerge] = useState(true);
  const [showEditNote, setShowEditNote] = useState(false);
  const [keptMergedIds, setKeptMergedIds] = useState<string[]>([]);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(
    'Distinct GSTIN & separate legal entity — never auto-merge'
  );

  const selectedExisting =
    selection.kind === 'existing'
      ? existingMerges.find((m) => m.id === selection.id) ?? null
      : null;

  const selectedProposal =
    selection.kind === 'proposal'
      ? mergeProposals.find((p) => p.id === selection.id) ?? null
      : null;

  const acmeAcct = accounts.find((a) => a.id === 'acct-acme');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1F1D1A] tracking-tight">Merge Review</h1>
          <p className="text-sm text-[#6B645B] mt-1">
            Reversible identity resolution: inspect ambiguous matches, reverse false merges with zero data loss, and save permanent Do-Not-Merge constraints.
          </p>
        </div>
        {acmeAcct && (
          <button
            type="button"
            onClick={() => openAccount('acct-acme', 'brief')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8C3411] bg-[#FAF2EC] hover:bg-[#F3DFD3] border border-[#E5C5B5] rounded-lg cursor-pointer"
          >
            Inspect Acme Robotics ({acmeAcct.linkedIdentities.length} linked records)
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 4 cols: Review Queue + Saved Do-Not-Merge Rules */}
        <div className="lg:col-span-4 space-y-4">
          {/* Flagged False Merges (Reversible) */}
          <section className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A] flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-[#BF4D1F]" />
                Flagged False Merges ({existingMerges.length})
              </span>
              <span className="font-mono text-[10px] text-[#8C3411]">REVERSIBLE</span>
            </div>
            <div className="divide-y divide-[#F0E9DE]">
              {existingMerges.map((m) => {
                const isSelected = selection.kind === 'existing' && selection.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'existing', id: m.id });
                      setShowEditNote(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#FAF3EC]' : 'hover:bg-[#FCF9F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#8C3411]">{m.id}</span>
                      {m.status === 'reversed' ? (
                        <span className="text-[11px] font-medium text-[#2E6F4E]">Reversed ✓</span>
                      ) : keptMergedIds.includes(m.id) ? (
                        <span className="text-[11px] font-medium text-[#5A544C]">Kept merged</span>
                      ) : (
                        <span className="font-mono text-[10px] font-semibold text-[#B42318]">
                          FLAGGED
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#1F1D1A] mt-1 leading-snug">
                      {m.accountNameA} + {m.accountNameB}
                    </div>
                    <div className="text-[11px] text-[#6B645B] mt-0.5">
                      Same-name trap · Distinct GSTIN & State
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Ambiguous Match Proposals */}
          <section className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A] flex items-center gap-1.5">
                <GitMerge className="w-3.5 h-3.5 text-[#BF4D1F]" />
                Ambiguous Matches ({mergeProposals.filter((p) => p.status === 'pending').length} open)
              </span>
            </div>
            <div className="divide-y divide-[#F0E9DE]">
              {mergeProposals.map((p) => {
                const isSelected = selection.kind === 'proposal' && selection.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'proposal', id: p.id });
                      setShowEditNote(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#FAF3EC]' : 'hover:bg-[#FCF9F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[11px] text-[#6B645B]">{p.id}</span>
                      <span
                        className={`font-mono text-[10px] uppercase font-semibold ${
                          p.status === 'pending'
                            ? 'text-[#A16207]'
                            : p.status === 'rejected'
                            ? 'text-[#B42318]'
                            : 'text-[#2E6F4E]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#1F1D1A] mt-1 leading-snug">
                      {p.recordA.name} ↔ {p.recordB.name}
                    </div>
                    <div className="text-[11px] text-[#847C71] mt-0.5 tabular-nums">
                      Score {Math.round(p.confidence * 100)}% · Human review required
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Saved Do-Not-Merge Rules */}
          <section className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A] flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-[#8C3411]" />
                Saved Do-Not-Merge Rules ({doNotMergeRules.length})
              </span>
            </div>
            <div className="divide-y divide-[#F0E9DE]">
              {doNotMergeRules.map((rule) => (
                <div key={rule.id} className="px-4 py-3 text-xs space-y-1">
                  <div className="font-semibold text-[#1F1D1A]">
                    {rule.entityA} <span className="text-[#BF4D1F]">≠</span> {rule.entityB}
                  </div>
                  <p className="text-[11px] text-[#5A544C] leading-snug">{rule.reason}</p>
                  <div className="font-mono text-[10px] text-[#847C71]">
                    {rule.createdBy} · {formatShortDate(rule.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right 8 cols: Side-by-Side Comparison & Reversible Controls */}
        <div className="lg:col-span-8 bg-white border border-[#E4DCD0] rounded-xl p-6 space-y-6">
          {selectedExisting ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EFE8DC]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B645B]">
                    <span className="font-mono font-semibold text-[#8C3411]">
                      Merge {selectedExisting.id}
                    </span>
                    <span>·</span>
                    <span>Merged {formatShortDate(selectedExisting.mergedAt)}</span>
                    <span>·</span>
                    <span>{selectedExisting.method}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-[#1F1D1A] mt-1">
                    Same-Name Trap: {selectedExisting.accountNameA} + {selectedExisting.accountNameB}
                  </h2>
                </div>

                {selectedExisting.status === 'reversed' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E6F4E] bg-[#EDF5F0] border border-[#C6E0D0] rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Reversed & Split Complete
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8C3411] bg-[#FBF0EA] border border-[#E4B49D] rounded-md">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#BF4D1F]" />
                    Flagged False Merge
                  </span>
                )}
              </div>

              {/* Side-by-Side Record Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold text-[#5A544C]">
                      RECORD A · CANONICAL ACCOUNT
                    </span>
                    <span className="font-mono text-[10px] text-[#2E6F4E]">Zoho + ERP</span>
                  </div>
                  <div className="text-sm font-semibold text-[#1F1D1A]">
                    {selectedExisting.accountNameA}
                  </div>
                  <div className="space-y-1 pt-1 text-[#4A453E]">
                    <div>
                      <span className="text-[#847C71]">GSTIN: </span>
                      <span className="font-mono font-semibold text-[#1F1D1A]">
                        {selectedExisting.gstinA ?? '29ABCDE1234F1Z5'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#847C71]">Location: </span>
                      <span>{selectedExisting.cityA ?? 'Bengaluru, KA'}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-[#FDF7F4] border border-[#E4B49D] rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold text-[#8C3411]">
                      RECORD B · WRONGLY LINKED
                    </span>
                    <span className="font-mono text-[10px] text-[#8C5B10]">Storefront · STORE-S88</span>
                  </div>
                  <div className="text-sm font-semibold text-[#1F1D1A]">
                    {selectedExisting.accountNameB}
                  </div>
                  <div className="space-y-1 pt-1 text-[#4A453E]">
                    <div>
                      <span className="text-[#847C71]">GSTIN: </span>
                      <span className="font-mono font-semibold text-[#B42318]">
                        {selectedExisting.gstinB ?? '27XYZAB9912K1Z3'} (Different PAN & State!)
                      </span>
                    </div>
                    <div>
                      <span className="text-[#847C71]">Location: </span>
                      <span>{selectedExisting.cityB ?? 'Pune, MH'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Match Evidence & Why Flagged */}
              <div className="p-4 bg-white border border-[#E4DCD0] rounded-xl space-y-2.5 text-xs">
                <div className="font-semibold text-[#1F1D1A]">Match Evidence Breakdown</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="p-2.5 bg-[#FAF7F2] border border-[#EAE2D6] rounded-lg">
                    <div className="text-[#847C71] text-[11px]">Name Token Similarity</div>
                    <div className="font-mono font-semibold text-[#1F1D1A] mt-0.5">+0.42 (“Acme”)</div>
                  </div>
                  <div className="p-2.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg">
                    <div className="text-[#8C3411] text-[11px]">GSTIN / PAN Check</div>
                    <div className="font-mono font-semibold text-[#B42318] mt-0.5">CONFLICT (-0.90)</div>
                  </div>
                  <div className="p-2.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg">
                    <div className="text-[#8C3411] text-[11px]">State & City Check</div>
                    <div className="font-mono font-semibold text-[#B42318] mt-0.5">KA ≠ MH</div>
                  </div>
                </div>
                <p className="text-[#4A453E] leading-relaxed pt-1">
                  <strong>Reason flagged:</strong>{' '}
                  {selectedExisting.flaggedReason ?? 'Distinct GSTIN & state detected by reviewer.'}
                </p>
              </div>

              {/* Restore Preview */}
              <div className="p-4 bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl space-y-2 text-xs">
                <div className="font-semibold text-[#1F1D1A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2E6F4E]" />
                  Zero-Data-Loss Restore Preview
                </div>
                <p className="text-[#3D3831] leading-relaxed">{selectedExisting.undoEffect}</p>
                <p className="text-[11px] text-[#5A544C]">
                  Restored records: {selectedExisting.recordsRestored.join(' · ')} ({selectedExisting.claimsReattachingCount} claims re-attached)
                </p>
                <p className="text-[11px] text-[#6B645B]">
                  Linked records on {selectedExisting.accountNameA}:{' '}
                  <strong className="text-[#1F1D1A] font-mono">
                    {selectedExisting.status === 'reversed' ? '5 (split completed)' : '6 → 5 upon split'}
                  </strong>
                </p>
              </div>

              {showEditNote && (
                <div className="p-3.5 bg-[#FEF8EC] border border-[#E5C98E] rounded-lg text-xs text-[#7A4D0B]">
                  <strong>Relation check:</strong> Separate PAN roots (<code>ABCDE1234F</code> vs{' '}
                  <code>XYZAB9912K</code>) confirm these are independent legal entities, not parent/subsidiary. Full split with a permanent Do-Not-Merge rule is recommended.
                </div>
              )}

              {/* Reversible Action Bar: Approve Split / Edit Relation / Reject */}
              {selectedExisting.status === 'active' ? (
                <div className="space-y-3 pt-2 border-t border-[#EFE8DC]">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1F1D1A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveDoNotMerge}
                      onChange={(e) => setSaveDoNotMerge(e.target.checked)}
                      className="accent-[#BF4D1F]"
                    />
                    <span>
                      Save permanent Do-Not-Merge constraint ({selectedExisting.accountNameA} ≠{' '}
                      {selectedExisting.accountNameB})
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => reverseExistingMerge(selectedExisting.id, saveDoNotMerge)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Approve Split & Reverse Merge
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditNote((prev) => !prev)}
                      className="px-3.5 py-2 text-xs font-medium text-[#3D3831] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#DDD4C7] rounded-lg cursor-pointer"
                    >
                      Edit Relation
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setKeptMergedIds((prev) =>
                          prev.includes(selectedExisting.id) ? prev : [...prev, selectedExisting.id]
                        )
                      }
                      className="px-3 py-2 text-xs font-medium text-[#6B645B] hover:text-[#1F1D1A] cursor-pointer ml-auto"
                    >
                      Reject Flag (Keep Merged)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-[#EDF5F0] border border-[#C6E0D0] rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-[#24593E]">
                  <span>
                    Split executed cleanly. <strong>{selectedExisting.accountNameB}</strong> is now unlinked and blocked from future auto-merges.
                  </span>
                  <button
                    type="button"
                    onClick={() => openAccount(selectedExisting.accountIdA, 'brief')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Verify on Account 360 →
                  </button>
                </div>
              )}
            </>
          ) : selectedProposal ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EFE8DC]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6B645B]">
                    <span className="font-mono font-semibold text-[#8C3411]">
                      Proposal {selectedProposal.id}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      Match score {Math.round(selectedProposal.confidence * 100)}%
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-[#1F1D1A] mt-1">
                    {selectedProposal.recordA.name} ↔ {selectedProposal.recordB.name}
                  </h2>
                </div>
                <span className="font-mono text-xs uppercase font-semibold text-[#8C5B10]">
                  {selectedProposal.status}
                </span>
              </div>

              {/* Side-by-Side Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {[
                  { label: 'RECORD A', rec: selectedProposal.recordA },
                  { label: 'RECORD B', rec: selectedProposal.recordB },
                ].map(({ label, rec }) => (
                  <div
                    key={label}
                    className="p-4 bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-[#5A544C]">
                        {label}
                      </span>
                      <span className="font-mono text-[10px] text-[#8C5B10]">
                        {rec.source}
                        {rec.source.includes('GeM') || rec.source.includes('IndiaMART')
                          ? ' · SIMULATED'
                          : ''}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#1F1D1A]">{rec.name}</div>
                    <div className="space-y-1 text-[#4A453E]">
                      <div>
                        <span className="text-[#847C71]">GSTIN: </span>
                        <span className="font-mono">{rec.gstin}</span>
                      </div>
                      <div>
                        <span className="text-[#847C71]">Location: </span>
                        <span>{rec.city}</span>
                      </div>
                      <div>
                        <span className="text-[#847C71]">Contact: </span>
                        <span className="font-mono">{rec.email}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Weighted Match Evidence */}
              <div className="p-4 bg-white border border-[#E4DCD0] rounded-xl space-y-2.5 text-xs">
                <div className="font-semibold text-[#1F1D1A]">Weighted Match Evidence</div>
                <div className="divide-y divide-[#F0E9DE]">
                  {selectedProposal.features.map((ev, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-medium text-[#1F1D1A]">{ev.feature}</span>
                        <span className="text-[#6B645B] ml-2">{ev.detail}</span>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          ev.weight < 0 ? 'text-[#B42318]' : 'text-[#2E6F4E]'
                        }`}
                      >
                        {ev.weight >= 0 ? '+' : ''}
                        {Math.round(ev.weight * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#6B645B] pt-1">
                  <strong>Risk & impact:</strong> {selectedProposal.riskNote} · {selectedProposal.impactSummary}
                </p>
              </div>

              {/* Approve / Edit / Reject Bar */}
              {selectedProposal.status === 'pending' && (
                <div className="pt-2 border-t border-[#EFE8DC] flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => approveMergeProposal(selectedProposal.id, false)}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg cursor-pointer"
                  >
                    Approve Merge
                  </button>
                  <button
                    type="button"
                    onClick={() => approveMergeProposal(selectedProposal.id, true)}
                    className="px-3.5 py-2 text-xs font-medium text-[#3D3831] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#DDD4C7] rounded-lg cursor-pointer"
                  >
                    Edit: Link as Subsidiary
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectTargetId(selectedProposal.id)}
                    className="px-3 py-2 text-xs font-medium text-[#8C3411] hover:underline cursor-pointer ml-auto"
                  >
                    Reject + Save Do-Not-Merge
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-[#6B645B]">Select a review item from the left queue.</p>
          )}
        </div>
      </div>

      {/* Reject Merge Proposal Modal */}
      {rejectTargetId && (
        <ModalShell
          title="Reject Merge & Save Do-Not-Merge Rule"
          subtitle="Prevents automated matchers from re-proposing this pair."
          onClose={() => setRejectTargetId(null)}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4">
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full p-2.5 text-xs border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#BF4D1F]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetId(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5A544C] border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectMergeProposal(rejectTargetId, rejectReason.trim() || 'Distinct legal entity');
                  setRejectTargetId(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
              >
                Reject & Save Constraint
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};

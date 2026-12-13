import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Inbox,
  X,
} from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { evaluateAccountSensitivity } from '../../engine/graphEngine';
import type { EnquiryItem } from '../../types/graph';
import { ClaimClassMarker, ModalShell } from '../shared/CommonUI';

export const HomeView: React.FC = () => {
  const {
    activePersona,
    accounts,
    quotes,
    tickets,
    overrides,
    enquiries,
    dismissedQueueIds,
    snoozedQueueIds,
    openAccount,
    markEnquiryHandled,
    flagEnquiryMismatch,
    dismissHomeQueueItem,
    snoozeHomeQueueItem,
    setActiveWorkspace,
  } = useThinkGraph();

  const [scope, setScope] = useState<'my-territory' | 'all'>('all');
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryItem | null>(null);
  const [dismissTargetId, setDismissTargetId] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState('Already in active discussion');

  // Hard-capped Top 5 Priority Queue
  const queueItems = accounts
    .filter((a) => !a.isProvisional)
    .filter((a) => !dismissedQueueIds.includes(a.id) && !snoozedQueueIds.includes(a.id))
    .filter((a) => (scope === 'my-territory' ? a.ownerId === activePersona.id || a.ownerId === null : true))
    .slice(0, 5)
    .map((account) => {
      const sensitivity = evaluateAccountSensitivity(account.id, tickets, overrides, null);
      const openQuote = quotes.find((q) => q.accountId === account.id && q.status === 'open');
      let why = '';
      if (sensitivity.isSuppressed && sensitivity.triggerTicket) {
        why = `Support sensitivity: ${sensitivity.triggerTicket.id} open ${sensitivity.triggerTicket.ageDays}d — resolve before commercial pitch`;
      } else if (openQuote) {
        why = `Open quote ${openQuote.id} (${openQuote.ageDays}d old) + matched IndiaMART (SIMULATED) enquiry`;
      } else if (account.hasRecentFunding && account.hasRecentRoboticsHiring) {
        why = `Raised funding & hiring ${account.hiringRolesCount ?? 3} robotics roles · no open quote`;
      } else if (account.hasRecentRoboticsHiring) {
        why = `Hiring ${account.hiringRolesCount ?? 2} embedded/ROS2 roles · installed Jetson base`;
      } else {
        why = `Installed Jetson & Servo footprint · awaiting Q1 expansion discovery`;
      }
      return { account, sensitivity, openQuote, why };
    });

  const suppressedCount = accounts.filter(
    (a) => evaluateAccountSensitivity(a.id, tickets, overrides, null).isSuppressed
  ).length;

  const openEnquiries = enquiries.filter((e) => !e.handled);

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1F1D1A] tracking-tight">
            Good morning, {activePersona.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#6B645B] mt-1">
            Saturday, 12 Dec 2026 · {activePersona.roleTitle} · {activePersona.territory}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center bg-[#EFE9DF] p-0.5 rounded-lg border border-[#DFD6C9] text-xs">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                scope === 'all' ? 'bg-white text-[#1F1D1A] shadow-xs' : 'text-[#6B645B] hover:text-[#1F1D1A]'
              }`}
            >
              All Territory
            </button>
            <button
              type="button"
              onClick={() => setScope('my-territory')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                scope === 'my-territory' ? 'bg-white text-[#1F1D1A] shadow-xs' : 'text-[#6B645B] hover:text-[#1F1D1A]'
              }`}
            >
              My Accounts
            </button>
          </div>
        </div>
      </div>

      {/* Primary Two-Column Layout: Top 5 Priority Queue + New Enquiries Intake */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Top 5 Priority Queue */}
        <section className="lg:col-span-7 bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EFE8DC] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1F1D1A]">Top 5 Priority Queue</h2>
              <p className="text-xs text-[#847C71]">
                Hard-capped at 5 accounts · Every item explains why it surfaced
              </p>
            </div>
            <span className="font-mono text-xs text-[#6B645B] tabular-nums">
              {queueItems.length} / 5
            </span>
          </div>

          {queueItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#1F1D1A]">Nothing urgent in your queue.</p>
              <p className="text-xs text-[#6B645B]">
                {suppressedCount} account{suppressedCount === 1 ? '' : 's'} currently held back for active support sensitivity.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0E9DE]">
              {queueItems.map(({ account, sensitivity, why }, index) => (
                <div key={account.id} className="px-5 py-4 hover:bg-[#FCF9F4] transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-[#847C71] tabular-nums">
                          0{index + 1}.
                        </span>
                        <button
                          type="button"
                          onClick={() => openAccount(account.id, 'brief')}
                          className="text-sm font-semibold text-[#1F1D1A] hover:text-[#BF4D1F] transition-colors text-left cursor-pointer"
                        >
                          {account.name}
                        </button>
                        <span className="text-xs text-[#847C71]">
                          {account.city}, {account.state}
                        </span>
                      </div>

                      {sensitivity.isSuppressed && sensitivity.triggerTicket ? (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C3411] leading-relaxed">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#BF4D1F] shrink-0" />
                          <span>
                            Pitch suppressed: {sensitivity.triggerTicket.id} open {sensitivity.triggerTicket.ageDays}d — resolve before outreach
                          </span>
                        </p>
                      ) : (
                        <p className="text-xs text-[#4A453E] leading-relaxed">{why}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                        <ClaimClassMarker claimClass="AUDITED_INTERNAL" compact />
                        {account.publicSourcesFound > 0 && (
                          <ClaimClassMarker claimClass="PUBLIC_EVIDENCE" compact />
                        )}
                        <span className="text-[#847C71] tabular-nums">
                          {account.linkedIdentities.length} linked records · Coverage {account.coverageCount}/{account.coverageTotal}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openAccount(account.id, sensitivity.isSuppressed ? 'support' : 'brief')
                        }
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          sensitivity.isSuppressed
                            ? 'text-[#7F2D0E] bg-[#FBF0EA] hover:bg-[#F5E1D6] border border-[#E4B49D]'
                            : 'text-white bg-[#BF4D1F] hover:bg-[#A23F17]'
                        }`}
                      >
                        {sensitivity.isSuppressed ? 'Check support' : 'Open brief'}
                      </button>
                      <div className="flex items-center gap-2 text-[11px] text-[#847C71]">
                        <button
                          type="button"
                          onClick={() => snoozeHomeQueueItem(account.id)}
                          className="hover:text-[#1F1D1A] cursor-pointer"
                        >
                          Snooze
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setDismissTargetId(account.id)}
                          className="hover:text-[#1F1D1A] cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right 5 cols: Enquiry Intake Panel */}
        <section className="lg:col-span-5 bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EFE8DC] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1F1D1A] flex items-center gap-2">
                <Inbox className="w-4 h-4 text-[#BF4D1F]" />
                New Enquiries Intake
              </h2>
              <p className="text-xs text-[#847C71]">
                Resolved against existing accounts before you dial
              </p>
            </div>
            <span className="font-mono text-xs text-[#6B645B] tabular-nums">
              {openEnquiries.length} open
            </span>
          </div>

          <div className="divide-y divide-[#F0E9DE]">
            {enquiries.map((enq) => {
              const matchedAcct = accounts.find((a) => a.id === enq.matchedAccountId);
              return (
                <div
                  key={enq.id}
                  className={`px-5 py-4 space-y-2 ${enq.handled ? 'opacity-55 bg-[#FAF7F2]' : 'hover:bg-[#FCF9F4]'}`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#1F1D1A]">{enq.source}</span>
                      {enq.simulated && (
                        <span className="font-mono text-[10px] text-[#8C5B10]">SIMULATED</span>
                      )}
                      <span className="text-[#847C71]">· {enq.receivedAt}</span>
                    </div>
                    {enq.handled ? (
                      <span className="text-[#2E6F4E] font-medium flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Handled
                      </span>
                    ) : enq.matchStatus === 'auto-matched' ? (
                      <span className="font-mono text-[11px] text-[#2E6F4E] tabular-nums">
                        Match {(enq.matchConfidence * 100).toFixed(0)}%
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-[#A16207]">Needs review</span>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[#1F1D1A]">
                      “{enq.rawCompany}”
                      {matchedAcct && (
                        <span className="font-normal text-[#5A544C]"> → {matchedAcct.name}</span>
                      )}
                    </div>
                    <p className="text-xs text-[#4A453E] mt-0.5">{enq.summary}</p>
                    <p className="text-[11px] text-[#847C71] mt-1">{enq.historySnippet}</p>
                  </div>

                  {!enq.handled && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedEnquiry(enq)}
                        className="px-2.5 py-1 text-xs font-medium text-[#1F1D1A] bg-[#F4EFE7] hover:bg-[#EAE2D6] border border-[#DDD4C7] rounded-md cursor-pointer"
                      >
                        Inspect intake
                      </button>
                      {matchedAcct ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openAccount(matchedAcct.id, 'brief')}
                            className="px-2.5 py-1 text-xs font-medium text-[#8C3411] hover:underline cursor-pointer"
                          >
                            Open Account 360
                          </button>
                          <button
                            type="button"
                            onClick={() => flagEnquiryMismatch(enq.id)}
                            className="px-2 py-1 text-[11px] text-[#6B645B] hover:text-[#B42318] cursor-pointer ml-auto"
                          >
                            Not this account
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveWorkspace('merge-review')}
                          className="px-2.5 py-1 text-xs font-medium text-[#BF4D1F] hover:underline cursor-pointer"
                        >
                          Review match →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Prototype Sample Data Footnote */}
      <footer className="pt-2 border-t border-[#E4DCD0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B645B]">
        <span>
          Multi-source data → Trusted graph → Four workflows → Human feedback → Compounding memory
        </span>
        <span className="font-mono text-[11px] text-[#847C71]">
          Sample data · IndiaMART, GeM & Public Evidence feeds are SIMULATED
        </span>
      </footer>

      {/* Enquiry Resolution Side Drawer */}
      {selectedEnquiry && (
        <aside
          aria-label="Enquiry Resolution Panel"
          className="fixed inset-y-0 right-0 z-40 w-full max-w-[420px] bg-white border-l border-[#DFD6C9] shadow-xl flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#EAE2D6] bg-[#FAF7F2]">
            <div>
              <h3 className="text-sm font-semibold text-[#1F1D1A]">Enquiry Resolution</h3>
              <p className="text-xs text-[#6B645B]">
                {selectedEnquiry.source} {selectedEnquiry.simulated ? '(SIMULATED)' : ''} · {selectedEnquiry.receivedAt}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedEnquiry(null)}
              aria-label="Close enquiry panel"
              className="p-1 text-[#6B645B] hover:text-[#1F1D1A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="p-3.5 bg-[#FAF7F2] border border-[#E4DCD0] rounded-lg space-y-1">
              <div className="text-[#847C71]">Parsed company string</div>
              <div className="text-sm font-semibold text-[#1F1D1A]">{selectedEnquiry.rawCompany}</div>
              <p className="text-[#3D3831] pt-1">{selectedEnquiry.summary}</p>
            </div>

            <div className="p-3.5 bg-white border border-[#E4DCD0] rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1F1D1A]">Identity Resolution Check</span>
                <span className="font-mono text-[#2E6F4E] tabular-nums">
                  Confidence {(selectedEnquiry.matchConfidence * 100).toFixed(0)}%
                </span>
              </div>
              <p className="text-[#5A544C] leading-relaxed">{selectedEnquiry.historySnippet}</p>
              <p className="text-[11px] text-[#847C71]">
                Episode stored immutably in the graph. No duplicate lead created in CRM.
              </p>
            </div>
          </div>
          <div className="p-4 border-t border-[#EAE2D6] bg-[#FAF7F2] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                markEnquiryHandled(selectedEnquiry.id);
                setSelectedEnquiry(null);
              }}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
            >
              Mark handled
            </button>
            {selectedEnquiry.matchedAccountId ? (
              <button
                type="button"
                onClick={() => {
                  const id = selectedEnquiry.matchedAccountId!;
                  setSelectedEnquiry(null);
                  openAccount(id, 'brief');
                }}
                className="px-3 py-2 text-xs font-medium text-[#1F1D1A] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                Open Account Brief
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedEnquiry(null);
                  setActiveWorkspace('merge-review');
                }}
                className="px-3 py-2 text-xs font-medium text-[#8C3411] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                Open Merge Review
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Dismiss with Reason Modal */}
      {dismissTargetId && (
        <ModalShell
          title="Dismiss from Today's Queue"
          subtitle="Dismissal reason feeds priority ranking calibration."
          onClose={() => setDismissTargetId(null)}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4">
            <div className="space-y-2 text-xs">
              {[
                'Already in active discussion',
                'Waiting on customer budget cycle',
                'Low commercial fit right now',
                'Assigned to another rep',
              ].map((r) => (
                <label key={r} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="dismiss-reason"
                    checked={dismissReason === r}
                    onChange={() => setDismissReason(r)}
                    className="accent-[#BF4D1F]"
                  />
                  <span className="text-[#1F1D1A]">{r}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDismissTargetId(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#5A544C] border border-[#DDD4C7] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissHomeQueueItem(dismissTargetId, dismissReason);
                  setDismissTargetId(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
              >
                Dismiss & Record Feedback
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};

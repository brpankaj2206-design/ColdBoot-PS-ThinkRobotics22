import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Edit3, ShieldCheck } from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { evaluateAccountSensitivity } from '../../engine/graphEngine';
import { ClaimClassMarker, Tier3ConfirmModal } from '../shared/CommonUI';

export const LeadsView: React.FC = () => {
  const {
    accounts,
    orders,
    signals,
    tickets,
    overrides,
    netNewLeads,
    openAccount,
    proposeNetNewLeadToCrm,
    dismissNetNewLead,
    setActiveWorkspace,
  } = useThinkGraph();

  // Strictly separated tabs: Expand vs Net-New
  const [tab, setTab] = useState<'expand' | 'net-new'>('expand');
  const [showHeldBack, setShowHeldBack] = useState(true);
  const [selectedLeadId, setSelectedLeadId] = useState<string>(netNewLeads[0]?.id ?? '');
  const [confirmCrmLeadId, setConfirmCrmLeadId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});

  const expandRows = signals
    .filter((s) => s.status !== 'rejected')
    .map((sig) => {
      const account = accounts.find((a) => a.id === sig.accountId)!;
      const acctOrders = orders.filter((o) => o.accountId === sig.accountId);
      const sensitivity = evaluateAccountSensitivity(sig.accountId, tickets, overrides, null);
      return { sig, account, acctOrders, sensitivity };
    })
    .filter((x) => Boolean(x.account));

  const eligibleExpand = expandRows.filter((r) => !r.sensitivity.isSuppressed);
  const heldBackExpand = expandRows.filter((r) => r.sensitivity.isSuppressed);

  const activeNetNew = netNewLeads.filter((l) => l.status !== 'dismissed');
  const selectedLead =
    activeNetNew.find((l) => l.id === selectedLeadId) ?? activeNetNew[0] ?? null;
  const lookalikeAcct = selectedLead
    ? accounts.find((a) => a.id === selectedLead.lookalikeAccountId)
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1F1D1A] tracking-tight">Lead Discovery</h1>
          <p className="text-sm text-[#6B645B] mt-1">
            Strictly segregated into Existing Customer Expansion and Net-New Organisations. Proposals use Approve / Edit / Reject — zero automated outreach.
          </p>
        </div>

        {/* Hard-separated Tabs */}
        <div className="inline-flex items-center bg-[#EFE9DF] p-1 rounded-lg border border-[#DFD6C9] text-xs">
          <button
            type="button"
            onClick={() => setTab('expand')}
            className={`px-3.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'expand'
                ? 'bg-white text-[#1F1D1A] shadow-xs'
                : 'text-[#6B645B] hover:text-[#1F1D1A]'
            }`}
          >
            Expand: Existing Customers ({expandRows.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('net-new')}
            className={`px-3.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'net-new'
                ? 'bg-white text-[#1F1D1A] shadow-xs'
                : 'text-[#6B645B] hover:text-[#1F1D1A]'
            }`}
          >
            Net-New: Not in CRM ({activeNetNew.length})
          </button>
        </div>
      </div>

      {tab === 'expand' ? (
        <div className="space-y-4">
          {/* Eligible Expansion Accounts */}
          <div className="bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A]">
                Eligible Expansion Opportunities ({eligibleExpand.length})
              </span>
              <span className="text-[#847C71]">Grounded in installed hardware & verified signals</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EAE2D6] bg-[#FAF7F2] text-[#6B645B]">
                    <th className="py-2.5 px-4 font-medium">Account</th>
                    <th className="py-2.5 px-4 font-medium">Installed Products</th>
                    <th className="py-2.5 px-4 font-medium">Suggested Progression</th>
                    <th className="py-2.5 px-4 font-medium">Confidence</th>
                    <th className="py-2.5 px-4 font-medium text-right">Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E9DE]">
                  {eligibleExpand.map(({ sig, account, acctOrders }) => (
                    <tr key={sig.id} className="hover:bg-[#FCF9F4]">
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => openAccount(account.id, 'brief')}
                          className="font-semibold text-sm text-[#1F1D1A] hover:text-[#BF4D1F] cursor-pointer text-left"
                        >
                          {account.name}
                        </button>
                        <div className="text-[11px] text-[#847C71]">
                          {account.city}, {account.state} · Owner: {account.ownerName}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#3D3831]">
                        {acctOrders.slice(0, 2).map((o) => `${o.skuName} ×${o.qty}`).join(', ')}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#1F1D1A]">{sig.predictedNeed}</div>
                        <div className="text-[11px] font-mono text-[#6B645B]">
                          Rule {sig.compatibleRuleId} · {sig.freshnessDays}d fresh
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#2E6F4E] font-medium">{sig.confidence}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveWorkspace('next-need')}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer whitespace-nowrap"
                        >
                          Review in Next-Need
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Held Back (Support Issue) Collapsible Group */}
          {heldBackExpand.length > 0 && (
            <div className="bg-[#FDF7F4] border border-[#E4B49D] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowHeldBack((prev) => !prev)}
                className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-[#7F2D0E] hover:bg-[#FAF0EA] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {showHeldBack ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  <AlertTriangle className="w-4 h-4 text-[#BF4D1F]" />
                  Held back — Active support sensitivity ({heldBackExpand.length})
                </span>
                <span className="font-normal text-[#8C3411]">
                  Pitch buttons removed until ticket closes
                </span>
              </button>

              {showHeldBack && (
                <div className="divide-y divide-[#F0D8CA] border-t border-[#E8C5B3] bg-white">
                  {heldBackExpand.map(({ sig, account, sensitivity }) => (
                    <div
                      key={sig.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => openAccount(account.id, 'support')}
                          className="font-semibold text-sm text-[#1F1D1A] hover:text-[#BF4D1F] cursor-pointer"
                        >
                          {account.name}
                        </button>
                        <div className="text-[#5A544C] mt-0.5">
                          Suppressed progression: {sig.predictedNeed}
                        </div>
                        <div className="text-[#8C3411] font-medium mt-0.5">
                          Rule fired: {sensitivity.ruleLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAccount(account.id, 'support')}
                        className="px-3 py-1.5 text-xs font-medium text-[#7F2D0E] bg-[#FBF0EA] hover:bg-[#F5E1D6] border border-[#E4B49D] rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Resolve {sensitivity.triggerTicket?.id} first
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Net-New Discovery Split Pane */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1D1A]">
                Discovered Net-New Organisations ({activeNetNew.length})
              </span>
              <span className="text-[#847C71]">Deduplicated across 5 sample sources · Public feeds SIMULATED</span>
            </div>
            <div className="divide-y divide-[#F0E9DE]">
              {activeNetNew.map((lead) => {
                const isSelected = selectedLead?.id === lead.id;
                const lookalike = accounts.find((a) => a.id === lead.lookalikeAccountId);
                return (
                  <div
                    key={lead.id}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className={`px-5 py-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#FAF3EC]' : 'hover:bg-[#FCF9F4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#1F1D1A]">{lead.name}</span>
                          <span className="text-xs text-[#847C71]">
                            {lead.orgType} · {lead.state}
                          </span>
                          {lead.status === 'crm-proposed' && (
                            <span className="text-[11px] font-medium text-[#2E6F4E] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Approved Proposal
                            </span>
                          )}
                        </div>
                        {lead.parentOrg && (
                          <div className="text-[11px] text-[#6B645B]">Parent: {lead.parentOrg}</div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-[#3D3831]">
                          <ClaimClassMarker claimClass="PUBLIC_EVIDENCE" compact />
                          <span>{lead.evidenceSummary}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        {lead.dedupStatus === 'not-in-crm' && (
                          <div className="text-[11px] text-[#2E6F4E] font-medium">
                            Not in CRM ({lead.checkedSourcesCount} sources)
                          </div>
                        )}
                        {lead.dedupStatus === 'possible-match' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveWorkspace('merge-review');
                            }}
                            className="text-[11px] text-[#BF4D1F] font-medium underline cursor-pointer"
                          >
                            Possible match: review →
                          </button>
                        )}
                        {lead.dedupStatus === 'moved-to-expand' && (
                          <div className="text-[11px] text-[#305678] font-medium">
                            Resolved → moved to Expand
                          </div>
                        )}
                        <div className="text-[11px] text-[#847C71]">
                          Lookalike: ~ {lookalike?.name.split(' ')[0]}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Detail Panel */}
          <div className="lg:col-span-5 bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4">
            {selectedLead ? (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#847C71]">
                    <span>
                      {selectedLead.orgType} · {selectedLead.state} ·{' '}
                      <span className="font-mono text-[10px] text-[#8C5B10]">SIMULATED</span>
                    </span>
                    <span className="font-mono">{selectedLead.citationRef}</span>
                  </div>
                  <h2 className="text-base font-semibold text-[#1F1D1A]">{selectedLead.name}</h2>
                  <p className="text-xs text-[#5A544C]">
                    Parent: {selectedLead.parentOrg ?? 'None found in public registry'}
                  </p>
                </div>

                <div className="p-3.5 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg space-y-1.5 text-xs">
                  <div className="font-semibold text-[#1F1D1A]">Why relevant</div>
                  {editingNoteId === selectedLead.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={customNotes[selectedLead.id] ?? selectedLead.relevanceReason}
                        onChange={(e) =>
                          setCustomNotes((prev) => ({
                            ...prev,
                            [selectedLead.id]: e.target.value,
                          }))
                        }
                        className="w-full p-2 text-xs bg-white border border-[#D8CEC0] rounded-md focus:outline-none focus:border-[#BF4D1F]"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(null)}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-[#BF4D1F] rounded cursor-pointer"
                      >
                        Save Edited Note
                      </button>
                    </div>
                  ) : (
                    <p className="text-[#3D3831] leading-relaxed">
                      {customNotes[selectedLead.id] ?? selectedLead.relevanceReason}
                    </p>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-[#F0E9DE]">
                    <span className="text-[#6B645B]">Deduplication check</span>
                    <span className="font-medium text-[#1F1D1A]">
                      Zoho, Store, IndiaMART, GeM, ERP ({selectedLead.checkedSourcesCount}/5)
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#F0E9DE]">
                    <span className="text-[#6B645B]">Lookalike customer</span>
                    {lookalikeAcct ? (
                      <button
                        type="button"
                        onClick={() => openAccount(lookalikeAcct.id, 'brief')}
                        className="font-medium text-[#BF4D1F] hover:underline cursor-pointer"
                      >
                        {lookalikeAcct.name}
                      </button>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                  <div className="flex items-start gap-1.5 pt-1 text-[11px] text-[#5A544C]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#2E6F4E] shrink-0 mt-0.5" />
                    <span>Source licence: {selectedLead.licenceNote}</span>
                  </div>
                </div>

                {/* Human Control Bar: Approve / Edit / Reject — zero automated outreach */}
                <div className="pt-2 border-t border-[#EFE8DC] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedLead.status === 'crm-proposed'}
                    onClick={() => setConfirmCrmLeadId(selectedLead.id)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] disabled:opacity-50 rounded-md cursor-pointer"
                  >
                    {selectedLead.status === 'crm-proposed' ? 'Approved (Proposal)' : 'Approve CRM Proposal'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingNoteId(editingNoteId === selectedLead.id ? null : selectedLead.id)
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#3D3831] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#DDD4C7] rounded-md cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissNetNewLead(selectedLead.id, 'Not relevant sector')}
                    className="px-2.5 py-2 text-xs font-medium text-[#8C3411] hover:underline cursor-pointer ml-auto"
                  >
                    Reject
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#6B645B]">No open Net-New leads remaining.</p>
            )}
          </div>
        </div>
      )}

      {confirmCrmLeadId && (
        <Tier3ConfirmModal
          title="Approve CRM Lead Proposal"
          consequence="Queues a provisional CRM lead proposal for human review. No automated email or outreach is sent by ThinkGraph."
          confirmLabel="Approve Proposal"
          onConfirm={() => proposeNetNewLeadToCrm(confirmCrmLeadId)}
          onClose={() => setConfirmCrmLeadId(null)}
        />
      )}
    </div>
  );
};

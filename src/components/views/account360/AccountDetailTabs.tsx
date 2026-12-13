import React, { useState } from 'react';
import { ShieldAlert, UserPlus } from 'lucide-react';
import { useThinkGraph } from '../../../context/ThinkGraphContext';
import {
  computeBuyingGroupSummary,
  formatShortDate,
  getContactsAsOf,
  type SensitivityEvaluation,
} from '../../../engine/graphEngine';
import type { Account, BuyingRole } from '../../../types/graph';
import { HonestGapRow, ModalShell, Tier3ConfirmModal } from '../../shared/CommonUI';

/* ---------------- BUYING GROUP TAB ---------------- */
const ROLE_LANES: BuyingRole[] = [
  'Engineering',
  'R&D',
  'Operations',
  'Procurement',
  'Finance',
  'Management',
];

export const AccountBuyingGroupTab: React.FC<{ account: Account }> = ({ account }) => {
  const { contacts, asOfDate, openEvidence, addContactToAccount } = useThinkGraph();
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<BuyingRole>('Finance');
  const [email, setEmail] = useState('');

  const projected = getContactsAsOf(
    contacts.filter((c) => c.accountId === account.id),
    asOfDate
  );
  const bg = computeBuyingGroupSummary(account.id, projected);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !title.trim()) return;
    addContactToAccount(account.id, name.trim(), title.trim(), role, email.trim() || 'pending@company.in');
    setName('');
    setTitle('');
    setEmail('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E4DCD0] rounded-xl px-5 py-3.5 text-xs">
        <div>
          <span className="font-semibold text-[#1F1D1A] tabular-nums">
            Committee coverage: {bg.rolesMapped} of {bg.totalRoles} roles mapped
          </span>
          {bg.missingRoles.length > 0 && (
            <span className="ml-2 text-[#8C3411]">
              · Gaps: {bg.missingRoles.join(', ')}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Add Contact
        </button>
      </div>

      {/* 6 Role Lanes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ROLE_LANES.map((lane) => {
          const laneContacts = projected.filter((c) => c.role === lane);
          const hasActive = laneContacts.some((c) => c.status === 'active');
          return (
            <div
              key={lane}
              className="bg-white border border-[#E4DCD0] rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-[#F0E9DE] pb-2 text-xs">
                <span className="font-semibold text-[#1F1D1A]">{lane}</span>
                {!hasActive && (
                  <span className="font-mono text-[10px] font-semibold text-[#8C3411]">GAP</span>
                )}
              </div>

              {laneContacts.length === 0 ? (
                <div className="p-3 bg-[#FAF7F2] border border-dashed border-[#D8CEC0] rounded-lg text-xs text-[#6B645B] space-y-2">
                  <p>No {lane.toLowerCase()} stakeholder mapped.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setRole(lane);
                      setShowAddModal(true);
                    }}
                    className="text-[#BF4D1F] hover:underline font-medium cursor-pointer"
                  >
                    + Map {lane} contact
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {laneContacts.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        c.status === 'left'
                          ? 'bg-[#FAF7F2] border-dashed border-[#D4C8B8]'
                          : 'bg-[#FCF9F4] border-[#E8E0D4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            c.status === 'left' ? 'line-through text-[#847C71]' : 'text-[#1F1D1A]'
                          }`}
                        >
                          {c.name}
                        </span>
                        {c.status === 'left' && (
                          <span className="text-[10px] font-mono text-[#8C5B10]">Left / Stale</span>
                        )}
                      </div>
                      <div className="text-[#5A544C]">{c.title}</div>
                      <div className="text-[11px] text-[#847C71] flex items-center justify-between pt-1">
                        <span>
                          {c.interactionsCount} {c.channel} touchpoints
                        </span>
                        {c.claimId && (
                          <button
                            type="button"
                            onClick={() => openEvidence(c.claimId!)}
                            className="text-[#BF4D1F] hover:underline cursor-pointer"
                          >
                            Evidence
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Priority Conflicts Panel */}
      {account.priorityConflicts.length > 0 && (
        <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-2.5 text-xs">
          <h3 className="font-semibold text-[#1F1D1A]">Priority Conflicts Across Committee</h3>
          <ul className="space-y-1.5 text-[#3D3831]">
            {account.priorityConflicts.map((pc, i) => (
              <li key={i} className="leading-relaxed">
                • {pc}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showAddModal && (
        <ModalShell
          title="Add Buying Group Contact"
          subtitle="Writes a governed role relationship into Account 360."
          onClose={() => setShowAddModal(false)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleAdd} className="space-y-3.5">
            <div>
              <label htmlFor="bg-name" className="block text-xs font-medium text-[#4A453E] mb-1">
                Full Name
              </label>
              <input
                id="bg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Meenakshi Rao"
                className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="bg-title" className="block text-xs font-medium text-[#4A453E] mb-1">
                Job Title
              </label>
              <input
                id="bg-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. VP Finance & Procurement"
                className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bg-role" className="block text-xs font-medium text-[#4A453E] mb-1">
                  Committee Role
                </label>
                <select
                  id="bg-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as BuyingRole)}
                  className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg bg-white"
                >
                  {ROLE_LANES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bg-email" className="block text-xs font-medium text-[#4A453E] mb-1">
                  Email
                </label>
                <input
                  id="bg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.in"
                  className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-[#5A544C] border border-[#DDD4C7] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg cursor-pointer"
              >
                Map Contact
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
};

/* ---------------- SUPPORT & SENSITIVITY TAB ---------------- */
export const AccountSupportTab: React.FC<{
  account: Account;
  sensitivity: SensitivityEvaluation;
}> = ({ account, sensitivity }) => {
  const {
    tickets,
    toggleTicketStatus,
    overrideSuppression,
    clearOverrideSuppression,
    openEvidence,
  } = useThinkGraph();

  const [showOverrideModal, setShowOverrideModal] = useState(false);

  const acctTickets = tickets.filter((t) => t.accountId === account.id);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-7 bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EFE8DC] flex items-center justify-between text-xs">
          <h3 className="font-semibold text-[#1F1D1A]">Support Tickets, RMAs & Delivery Events</h3>
          <span className="text-[#847C71]">Read-only sample support feed</span>
        </div>
        {acctTickets.length === 0 ? (
          <div className="p-5">
            <HonestGapRow text="No support tickets, RMAs, or delivery disputes recorded for this account." />
          </div>
        ) : (
          <div className="divide-y divide-[#F0E9DE]">
            {acctTickets.map((t) => (
              <div key={t.id} className="p-5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#1F1D1A]">{t.id}</span>
                    <span className="text-[#5A544C]">{t.type}</span>
                    <span className="font-mono text-[11px] text-[#8C3411]">{t.severity}</span>
                  </div>
                  <span
                    className={`font-mono font-semibold uppercase text-[11px] ${
                      t.status === 'open' ? 'text-[#B42318]' : 'text-[#2E6F4E]'
                    }`}
                  >
                    {t.status} · {t.ageDays}d
                  </span>
                </div>
                <p className="text-[#3D3831] leading-relaxed">{t.summary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#847C71]">
                  <span>
                    Opened {formatShortDate(t.openedAt)} · Owner: {t.owner}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openEvidence(t.claimId)}
                      className="text-[#BF4D1F] hover:underline cursor-pointer"
                    >
                      Evidence
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTicketStatus(t.id)}
                      className="px-2.5 py-1 font-medium text-[#1F1D1A] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#DDD4C7] rounded cursor-pointer"
                    >
                      {t.status === 'open'
                        ? `Simulate ${t.id} Closed in Source`
                        : `Re-open ${t.id} in Source`}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sensitivity State Panel */}
      <section className="lg:col-span-5 bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <ShieldAlert
            className={`w-4 h-4 ${sensitivity.isSuppressed ? 'text-[#BF4D1F]' : 'text-[#2E6F4E]'}`}
          />
          <h3 className="text-sm font-semibold text-[#1F1D1A]">Commercial Sensitivity Rule State</h3>
        </div>

        {sensitivity.isSuppressed && sensitivity.triggerTicket ? (
          <div className="space-y-3">
            <div className="p-3.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg text-[#7F2D0E] space-y-1">
              <div className="font-semibold">Do-Not-Pitch Lock ACTIVE</div>
              <p>Rule fired: {sensitivity.ruleLabel}</p>
              <p className="text-[11px] pt-1">
                Affected surfaces: Account Brief next actions, Next-Need Signals (Held back), Lead Discovery Expand (Held back), and Home Priority Queue.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleTicketStatus(sensitivity.triggerTicket!.id)}
                className="px-3.5 py-2 font-medium text-white bg-[#2E6F4E] hover:bg-[#23563C] rounded-md cursor-pointer"
              >
                Simulate {sensitivity.triggerTicket.id} Closed (Release Lock)
              </button>
              <button
                type="button"
                onClick={() => setShowOverrideModal(true)}
                className="px-3 py-2 font-medium text-[#7F2D0E] bg-white hover:bg-[#FAF4EF] border border-[#DFB5A1] rounded-md cursor-pointer"
              >
                Override Lock
              </button>
            </div>
          </div>
        ) : sensitivity.isOverridden ? (
          <div className="space-y-3">
            <div className="p-3.5 bg-[#FEF8EC] border border-[#E5C98E] rounded-lg text-[#7A4D0B]">
              <strong>Manager Override Active:</strong> Suppression bypassed by{' '}
              {sensitivity.overrideInfo?.overriddenBy}. Reason: {sensitivity.overrideInfo?.reason}
            </div>
            <button
              type="button"
              onClick={() => clearOverrideSuppression(account.id)}
              className="px-3 py-1.5 font-medium text-[#1F1D1A] bg-[#FAF7F2] border border-[#DDD4C7] rounded-md cursor-pointer"
            >
              Restore Automatic Suppression
            </button>
          </div>
        ) : (
          <div className="p-3.5 bg-[#EDF5F0] border border-[#C6E0D0] rounded-lg text-[#24593E] space-y-1">
            <div className="font-semibold">Eligible for Commercial Recommendations</div>
            <p>No open P1 tickets or RMAs exceeding 7 days. Next-Need signals and expansion pitches are live.</p>
          </div>
        )}
      </section>

      {showOverrideModal && (
        <Tier3ConfirmModal
          title="Override Do-Not-Pitch Suppression"
          consequence={`Re-enables commercial upsell recommendations on ${account.name} while ${sensitivity.triggerTicket?.id} remains open. Requires a recorded reason.`}
          confirmLabel="Confirm Override"
          requireReason
          reasonPlaceholder="e.g. Customer CEO explicitly requested Q1 volume quote in parallel with RMA dispatch"
          onConfirm={(reason) => overrideSuppression(account.id, reason)}
          onClose={() => setShowOverrideModal(false)}
        />
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Flag,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { evaluateAccountSensitivity, formatShortDate } from '../../engine/graphEngine';
import type { AccountTabId } from '../../types/graph';
import { SensitivityRibbon } from '../shared/CommonUI';
import { AccountBriefTab, AccountTimelineTab } from './account360/BriefAndTimelineTabs';
import { AccountBuyingGroupTab, AccountSupportTab } from './account360/AccountDetailTabs';

const TABS: { id: AccountTabId; label: string }[] = [
  { id: 'brief', label: 'Brief' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'buying-group', label: 'Buying Group' },
  { id: 'support', label: 'Support' },
];

export const Account360View: React.FC = () => {
  const {
    accounts,
    activeAccountId,
    activeAccountTab,
    setActiveAccountTab,
    setActiveWorkspace,
    tickets,
    overrides,
    asOfDate,
    setAsOfDate,
    openEvidence,
    flagWrongIdentityLink,
  } = useThinkGraph();

  const [showIdentitiesPopover, setShowIdentitiesPopover] = useState(false);

  const account = accounts.find((a) => a.id === activeAccountId) ?? accounts[0];
  if (!account) return null;

  const sensitivity = evaluateAccountSensitivity(account.id, tickets, overrides, asOfDate);

  return (
    <div className="space-y-5">
      {/* Persistent As-Of Time-Travel Banner when viewing past date */}
      {asOfDate && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#EFF4F8] border border-[#B8CEE0] rounded-lg text-xs text-[#234361]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              <strong>Bi-Temporal Replay Active:</strong> Viewing Account 360 strictly as ThinkGraph knew it on{' '}
              <span className="font-mono font-semibold">{formatShortDate(asOfDate)}</span>. Later claims, departures, and RMAs are hidden.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAsOfDate(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1 font-medium bg-white hover:bg-[#F5F9FC] border border-[#B8CEE0] rounded cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Snap to Live
          </button>
        </div>
      )}

      {/* Persistent Account Identity Strip */}
      <section className="bg-white border border-[#E4DCD0] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B645B]">
              <button
                type="button"
                onClick={() => setActiveWorkspace('home')}
                className="inline-flex items-center gap-1 text-[#5A544C] hover:text-[#1F1D1A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Home
              </button>
              {account.parentName && (
                <>
                  <span>/</span>
                  <span>Parent: {account.parentName}</span>
                </>
              )}
              {account.isProvisional && (
                <span className="font-mono text-[11px] font-semibold text-[#8C5B10]">
                  · Not yet a customer (Provisional)
                </span>
              )}
            </div>

            <h1 className="text-xl font-semibold text-[#1F1D1A] tracking-tight">
              {account.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5A544C]">
              <span className="font-mono">
                GSTIN <strong className="text-[#1F1D1A]">{account.gstin}</strong>
              </span>
              <span>·</span>
              <span className="font-mono">PAN {account.pan}</span>
              <span>·</span>
              <span>Owner: {account.ownerName}</span>
            </div>
          </div>

          {/* Right Header Control: Bi-Temporal As-Of Selector */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF7F2] border border-[#DED5C8] rounded-lg text-xs">
              <Clock className="w-3.5 h-3.5 text-[#BF4D1F]" />
              <span className="text-[#847C71]">As-of:</span>
              <select
                aria-label="As-of date selector"
                value={asOfDate ?? 'live'}
                onChange={(e) => setAsOfDate(e.target.value === 'live' ? null : e.target.value)}
                className="font-mono font-medium text-[#1F1D1A] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="live">Now (12 Dec)</option>
                <option value="2026-11-05">05 Nov 2026</option>
                <option value="2026-04-15">15 Apr 2026</option>
                <option value="2026-03-01">01 Mar 2026</option>
              </select>
            </label>
          </div>
        </div>

        {/* Linked Identities + Coverage Meter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0E9DE] text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setShowIdentitiesPopover((prev) => !prev)}
              className="inline-flex items-center gap-1.5 font-medium text-[#8C3411] hover:underline cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Linked identities: {account.linkedIdentities.length} (inspect / unlink)
            </button>
            <span className="text-[#847C71]">·</span>
            <span className="text-[#4A453E] tabular-nums">
              Evidence coverage: <strong>{account.coverageCount}/{account.coverageTotal}</strong> categories
            </span>
            <span className="text-[#847C71]">·</span>
            <span className="text-[#4A453E]">
              {account.city}, {account.state} ({account.sector})
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowIdentitiesPopover(true)}
            className="inline-flex items-center gap-1 text-[#6B645B] hover:text-[#B42318] cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            Flag wrong match
          </button>
        </div>

        {/* Expandable Linked Identities Lineage Panel */}
        {showIdentitiesPopover && (
          <div className="p-4 bg-[#FAF7F2] border border-[#DED5C8] rounded-xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-[#1F1D1A]">
                  Reversible Identity Lineage ({account.linkedIdentities.length} linked source records)
                </span>
                <p className="text-[11px] text-[#6B645B]">
                  Flagging a wrong match sends it to Merge Review to reverse the split and save a permanent Do-Not-Merge rule.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIdentitiesPopover(false)}
                className="text-[#6B645B] hover:text-[#1F1D1A] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="divide-y divide-[#E8E0D4] bg-white border border-[#E4DCD0] rounded-lg">
              {account.linkedIdentities.map((li) => (
                <div
                  key={li.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-[#1F1D1A]">
                      {li.source}: {li.displayName}{' '}
                      <span className="font-mono text-[11px] text-[#847C71]">({li.externalId})</span>
                      {li.simulated && (
                        <span className="ml-1.5 font-mono text-[10px] text-[#8C5B10]">SIMULATED</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6B645B]">
                      {li.matchBasis} · confidence{' '}
                      <span className="font-mono tabular-nums">{Math.round(li.confidence * 100)}%</span>
                    </div>
                  </div>
                  {li.status === 'under-review' ? (
                    <button
                      type="button"
                      onClick={() => setActiveWorkspace('merge-review')}
                      className="px-2.5 py-1 text-[11px] font-medium text-[#8C5B10] bg-[#FEF8EC] hover:bg-[#F9ECCF] border border-[#E5C98E] rounded cursor-pointer"
                    >
                      Review in Merge Review →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        flagWrongIdentityLink(
                          account.id,
                          li.id,
                          `Flagged mismatch for ${li.displayName} (${li.source})`
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium text-[#8C3411] bg-[#FAF2EC] hover:bg-[#F3DFD3] border border-[#E5C5B5] rounded cursor-pointer"
                    >
                      Flag / Unlink
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full-Width Support Sensitivity Ribbon */}
        <SensitivityRibbon
          sensitivity={sensitivity}
          accountName={account.name}
          onInspectEvidence={
            sensitivity.triggerTicket
              ? () => openEvidence(sensitivity.triggerTicket!.claimId)
              : undefined
          }
          onManageSupport={() => setActiveAccountTab('support')}
        />

        {/* Exactly 4 Account 360 Tabs: Brief, Timeline, Buying Group, Support */}
        <div
          role="tablist"
          aria-label="Account 360 sections"
          className="flex items-center gap-1 overflow-x-auto border-b border-[#EAE2D6] -mx-5 px-5 pt-1"
        >
          {TABS.map((t) => {
            const active = activeAccountTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveAccountTab(t.id)}
                className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#BF4D1F] text-[#8C3411]'
                    : 'border-transparent text-[#6B645B] hover:text-[#1F1D1A]'
                }`}
              >
                {t.label}
                {t.id === 'support' && sensitivity.isSuppressed && (
                  <span className="ml-1.5 font-mono text-[10px] text-[#B42318]">!</span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Tab Content */}
      <div>
        {activeAccountTab === 'brief' && (
          <AccountBriefTab
            account={account}
            sensitivity={sensitivity}
            onJumpToSupport={() => setActiveAccountTab('support')}
            onJumpToBuyingGroup={() => setActiveAccountTab('buying-group')}
          />
        )}
        {activeAccountTab === 'timeline' && <AccountTimelineTab account={account} />}
        {activeAccountTab === 'buying-group' && <AccountBuyingGroupTab account={account} />}
        {activeAccountTab === 'support' && (
          <AccountSupportTab account={account} sensitivity={sensitivity} />
        )}
      </div>
    </div>
  );
};

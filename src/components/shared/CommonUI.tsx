import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert, X } from 'lucide-react';
import type { ClaimClass, TrustState } from '../../types/graph';
import type { SensitivityEvaluation } from '../../engine/graphEngine';

/**
 * Semantic Class Marker (Blueprint D10 & §4.2):
 * Distinct geometric shape + text label (never color-only, never garish pills).
 */
export const ClaimClassMarker: React.FC<{ claimClass: ClaimClass; compact?: boolean }> = ({
  claimClass,
  compact = false,
}) => {
  if (claimClass === 'AUDITED_INTERNAL') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#3D3831] tracking-tight whitespace-nowrap shrink-0"
        title="Audited Internal Fact"
      >
        <span aria-hidden="true" className="text-[10px] leading-none text-[#2E6F4E]">
          ■
        </span>
        {compact ? 'Internal' : 'Audited Internal'}
      </span>
    );
  }
  if (claimClass === 'PUBLIC_EVIDENCE') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#305678] tracking-tight whitespace-nowrap shrink-0"
        title="Dated Public Evidence"
      >
        <span aria-hidden="true" className="text-[11px] leading-none">
          ◇
        </span>
        {compact ? 'Public' : 'Public Evidence'}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#8C5B10] tracking-tight whitespace-nowrap shrink-0"
      title="Inferred Hypothesis"
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        △
      </span>
      {compact ? 'Hypothesis' : 'Inferred Hypothesis'}
    </span>
  );
};

/**
 * Trust State Label (Blueprint §2.5):
 * Unboxed semantic text + subtle icon/marker; never a rounded capsule sandwich.
 */
export const TrustStateText: React.FC<{ state: TrustState }> = ({ state }) => {
  const map: Record<TrustState, { label: string; color: string }> = {
    verified: { label: 'Verified', color: 'text-[#2E6F4E]' },
    supported: { label: 'Supported', color: 'text-[#305678]' },
    'single-source': { label: 'Single-source', color: 'text-[#6A6358]' },
    disputed: { label: 'Disputed conflict', color: 'text-[#B42318] font-medium' },
    stale: { label: 'Stale', color: 'text-[#8C5B10]' },
    inferred: { label: 'Hypothesis', color: 'text-[#8C5B10]' },
    unknown: { label: 'No evidence', color: 'text-[#847C71]' },
  };
  const cfg = map[state];
  return <span className={`text-xs ${cfg.color} whitespace-nowrap shrink-0`}>{cfg.label}</span>;
};

/**
 * Interactive Citation Button [n] — invokes Global Evidence Drawer.
 */
export const CitationButton: React.FC<{
  number: number;
  onClick: () => void;
  label?: string;
}> = ({ number, onClick, label }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    aria-label={label ?? `Inspect evidence citation ${number}`}
    className="inline-flex items-center justify-center px-1.5 py-0.5 ml-1 font-mono text-[11px] font-medium text-[#8C3411] bg-[#F7E8DF] hover:bg-[#F0D5C5] border border-[#E5B9A3] rounded transition-colors cursor-pointer align-baseline tabular-nums"
  >
    [{number}]
  </button>
);

/**
 * Support Sensitivity Ribbon (Blueprint §4.2, §6.3, and Reference Image Do-Not-Pitch Alert Bar).
 */
export const SensitivityRibbon: React.FC<{
  sensitivity: SensitivityEvaluation;
  accountName: string;
  onInspectEvidence?: () => void;
  onManageSupport?: () => void;
  onRequestOverride?: () => void;
  compact?: boolean;
}> = ({
  sensitivity,
  accountName,
  onInspectEvidence,
  onManageSupport,
  onRequestOverride,
  compact = false,
}) => {
  if (!sensitivity.triggerTicket) return null;

  if (sensitivity.isOverridden && sensitivity.overrideInfo) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#FEF8EC] border border-[#E5C98E] rounded-lg text-sm text-[#7A4D0B]">
        <div className="flex items-center gap-2.5 min-w-0">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#A16207]" />
          <span className="truncate">
            <strong>Suppression Overridden:</strong> {sensitivity.triggerTicket.id} is still open ({sensitivity.triggerTicket.ageDays}d) · Overridden by{' '}
            {sensitivity.overrideInfo.overriddenBy} ({sensitivity.overrideInfo.reason})
          </span>
        </div>
        {onManageSupport && (
          <button
            type="button"
            onClick={onManageSupport}
            className="text-xs font-medium text-[#7A4D0B] underline hover:text-[#573504] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review in Support
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={`flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-[13px]'
      } bg-[#FBF0EA] border border-[#E4B49D] rounded-lg text-[#7F2D0E]`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 text-[#BF4D1F]`} />
        <p className="leading-snug truncate">
          <strong className="font-semibold">Do-Not-Pitch Alert:</strong> Active{' '}
          <span className="font-mono font-medium">{sensitivity.triggerTicket.id}</span> ({sensitivity.triggerTicket.type},{' '}
          <span className="tabular-nums">{sensitivity.triggerTicket.ageDays}d</span>) on {accountName}. Expansion pitches locked.
        </p>
      </div>
      {!compact && (
        <div className="flex items-center gap-2 shrink-0">
          {onInspectEvidence && (
            <button
              type="button"
              onClick={onInspectEvidence}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Evidence
            </button>
          )}
          {onManageSupport && (
            <button
              type="button"
              onClick={onManageSupport}
              className="px-3 py-1.5 text-xs font-medium text-[#7F2D0E] bg-white hover:bg-[#FAF4EF] border border-[#DFB5A1] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Support State
            </button>
          )}
          {onRequestOverride && (
            <button
              type="button"
              onClick={onRequestOverride}
              className="px-3 py-1.5 text-xs font-medium text-[#7F2D0E] bg-white hover:bg-[#FAF4EF] border border-[#DFB5A1] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Request Override
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Reusable Clean Modal Wrapper
 */
export const ModalShell: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ title, subtitle, onClose, children, maxWidthClass = 'max-w-lg' }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1D1A]/35 backdrop-blur-[1px] p-4"
    role="dialog"
    aria-modal="true"
    aria-label={title}
  >
    <div
      className={`w-full ${maxWidthClass} bg-white border border-[#DED5C8] rounded-xl shadow-lg overflow-hidden`}
    >
      <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#ECE4D8] bg-[#FAF7F2]">
        <div>
          <h3 className="text-base font-semibold text-[#1F1D1A]">{title}</h3>
          {subtitle && <p className="text-xs text-[#6B645B] mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="p-1 text-[#6B645B] hover:text-[#1F1D1A] rounded-md hover:bg-[#EFE9DF] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);

/**
 * Tier 3 Human Confirmation Modal (Blueprint §2.6 & §3.5)
 */
export const Tier3ConfirmModal: React.FC<{
  title: string;
  consequence: string;
  confirmLabel: string;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}> = ({
  title,
  consequence,
  confirmLabel,
  requireReason = false,
  reasonPlaceholder = 'Enter audit reason...',
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requireReason && !reason.trim()) {
      setError('An audit reason is required for this Tier 3 action.');
      return;
    }
    onConfirm(reason.trim());
    onClose();
  };

  return (
    <ModalShell
      title={title}
      subtitle="Tier 3 Human-Executed Action · Recorded in Immutable Audit Ledger"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 p-3.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg text-sm text-[#7F2D0E]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#BF4D1F]" />
          <p>{consequence}</p>
        </div>

        {requireReason && (
          <div>
            <label
              htmlFor="tier3-reason"
              className="block text-xs font-medium text-[#4A453E] mb-1.5"
            >
              Audit reason (required)
            </label>
            <textarea
              id="tier3-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              placeholder={reasonPlaceholder}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#BF4D1F]"
            />
            {error && <p className="text-xs text-[#B42318] mt-1">{error}</p>}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#F5F0E8] border border-[#DDD4C7] rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg transition-colors cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/**
 * Quiet Success / Action Confirmation Banner with Audit Link (Blueprint §4.3)
 */
export const NoticeToast: React.FC<{
  text: string;
  auditId?: string;
  onViewAudit?: () => void;
  onDismiss: () => void;
}> = ({ text, auditId, onViewAudit, onDismiss }) => (
  <div className="fixed bottom-4 right-4 z-40 max-w-md flex items-center gap-3 px-4 py-3 bg-[#1F1D1A] text-[#FAF7F2] rounded-lg shadow-lg border border-[#3B3630] text-xs">
    <CheckCircle2 className="w-4 h-4 text-[#73C296] shrink-0" />
    <div className="min-w-0 flex-1">
      <p className="leading-snug">{text}</p>
      {auditId && onViewAudit && (
        <button
          type="button"
          onClick={() => {
            onViewAudit();
            onDismiss();
          }}
          className="mt-1 font-mono text-[11px] text-[#E9A382] hover:underline cursor-pointer"
        >
          View audit entry {auditId} →
        </button>
      )}
    </div>
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Dismiss notification"
      className="p-1 text-[#A8A095] hover:text-white cursor-pointer"
    >
      <X className="w-3.5 h-3.5" />
    </button>
  </div>
);

/**
 * Honest Empty / Insufficient Evidence Row (Blueprint §4.3)
 */
export const HonestGapRow: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-start gap-2 px-3 py-2.5 bg-[#F8F5EF] border border-dashed border-[#D8CEC0] rounded-lg text-xs text-[#6B645B]">
    <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8A8277]" />
    <span>{text}</span>
  </div>
);

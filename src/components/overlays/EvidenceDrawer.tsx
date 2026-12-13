import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  FileText,
  History,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { formatShortDate } from '../../engine/graphEngine';
import type { Claim } from '../../types/graph';
import { ClaimClassMarker, TrustStateText } from '../shared/CommonUI';

export const EvidenceDrawer: React.FC = () => {
  const {
    evidenceClaimId,
    closeEvidence,
    openEvidence,
    claims,
    openCorrectionForClaim,
    flagClaimState,
  } = useThinkGraph();

  const [fetchedClaim, setFetchedClaim] = useState<Claim | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);

  useEffect(() => {
    if (!evidenceClaimId) {
      setFetchedClaim(null);
      return;
    }
    let cancelled = false;
    setLoadingEvidence(true);
    apiClient
      .getClaimEvidence(evidenceClaimId)
      .then((res) => {
        if (!cancelled) setFetchedClaim(res as Claim);
      })
      .catch(() => {
        if (!cancelled) setFetchedClaim(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvidence(false);
      });
    return () => {
      cancelled = true;
    };
  }, [evidenceClaimId]);

  const claim = fetchedClaim ?? claims.find((c) => c.id === evidenceClaimId) ?? null;

  // Claims in the same account for arrow-key citation stepping (Blueprint §5.15)
  const siblingClaims = claim
    ? claims
        .filter((c) => c.accountId === claim.accountId && !c.supersededAt)
        .sort((a, b) => a.citationNumber - b.citationNumber)
    : [];
  const currentIdx = claim ? siblingClaims.findIndex((c) => c.id === claim.id) : -1;

  useEffect(() => {
    if (!claim) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && currentIdx >= 0 && currentIdx < siblingClaims.length - 1) {
        openEvidence(siblingClaims[currentIdx + 1].id);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        openEvidence(siblingClaims[currentIdx - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [claim, currentIdx, siblingClaims, openEvidence]);

  if (!claim) return null;

  const handleCopyCitation = () => {
    const srcSummary = claim.sources.map((s) => `${s.type} (${s.recordRef})`).join('; ');
    const text = `[${claim.citationNumber}] ${claim.statement} — Sources: ${srcSummary} (Valid from ${claim.validFrom}, Learned ${claim.ingestedAt})`;
    navigator.clipboard?.writeText(text).catch(() => {});
  };

  return (
    <aside
      aria-label="Evidence and Provenance Drawer"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[440px] bg-white border-l border-[#DFD6C9] shadow-xl flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#EAE2D6] bg-[#FAF7F2]">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-[#8C3411] bg-[#F7E8DF] border border-[#E5B9A3] px-2 py-0.5 rounded tabular-nums">
            Citation [{claim.citationNumber}]
          </span>
          <span className="text-xs text-[#6B645B]">Provenance & Evidence</span>
        </div>
        <div className="flex items-center gap-1">
          {siblingClaims.length > 1 && (
            <>
              <button
                type="button"
                disabled={currentIdx <= 0}
                onClick={() => openEvidence(siblingClaims[currentIdx - 1].id)}
                aria-label="Previous citation"
                className="p-1.5 text-[#6B645B] hover:text-[#1F1D1A] disabled:opacity-35 rounded hover:bg-[#EFE9DF] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={currentIdx < 0 || currentIdx >= siblingClaims.length - 1}
                onClick={() => openEvidence(siblingClaims[currentIdx + 1].id)}
                aria-label="Next citation"
                className="p-1.5 text-[#6B645B] hover:text-[#1F1D1A] disabled:opacity-35 rounded hover:bg-[#EFE9DF] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={closeEvidence}
            aria-label="Close evidence drawer"
            className="p-1.5 text-[#6B645B] hover:text-[#1F1D1A] rounded hover:bg-[#EFE9DF] cursor-pointer ml-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {/* Claim statement */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <ClaimClassMarker claimClass={claim.claimClass} />
            <TrustStateText state={claim.trustState} />
          </div>
          <p className="text-[15px] font-medium text-[#1F1D1A] leading-snug">{claim.statement}</p>
          <p className="text-xs text-[#6B645B]">{claim.confidenceLabel}</p>
          {claim.learnedFromFeedback && (
            <p className="text-xs font-medium text-[#2E6F4E]">
              Learned from your feedback · Superseding claim active
            </p>
          )}
        </div>

        {/* Bi-temporal metadata */}
        <div className="grid grid-cols-2 gap-3 p-3.5 bg-[#FAF7F2] border border-[#E8E0D4] rounded-lg text-xs">
          <div>
            <div className="text-[#847C71] mb-0.5">Valid time (real world)</div>
            <div className="font-mono font-medium text-[#1F1D1A] tabular-nums">
              {formatShortDate(claim.validFrom)} → {claim.validTo ? formatShortDate(claim.validTo) : 'Open'}
            </div>
          </div>
          <div>
            <div className="text-[#847C71] mb-0.5">Ingested (when learned)</div>
            <div className="font-mono font-medium text-[#1F1D1A] tabular-nums">
              {formatShortDate(claim.ingestedAt)}
            </div>
          </div>
          {claim.supersededAt && (
            <div className="col-span-2 pt-2 border-t border-[#E8E0D4] text-[#8C5B10]">
              Superseded on <span className="font-mono">{formatShortDate(claim.supersededAt)}</span> — preserved for As-Of replay.
            </div>
          )}
        </div>

        {/* Conflict side-by-side if disputed */}
        {claim.conflictAlternative && (
          <div className="p-3.5 bg-[#FBF0EA] border border-[#E4B49D] rounded-lg space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C3411]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Disputed Source Conflict — Both Values Preserved
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 bg-white border border-[#E4D5C7] rounded">
                <div className="text-[11px] text-[#847C71]">{claim.sources[0]?.type}</div>
                <div className="font-medium text-[#1F1D1A] mt-0.5">Bengaluru, KA</div>
              </div>
              <div className="p-2.5 bg-white border border-[#E4D5C7] rounded">
                <div className="text-[11px] text-[#847C71]">{claim.conflictAlternative.sourceName}</div>
                <div className="font-medium text-[#1F1D1A] mt-0.5">{claim.conflictAlternative.value}</div>
              </div>
            </div>
            <p className="text-[11px] text-[#7F2D0E]">{claim.conflictAlternative.excerpt}</p>
          </div>
        )}

        {/* Supporting Sources & Exact Excerpts */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-[#5A544C] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Supporting Sources ({claim.sources.length})
          </h4>
          {claim.sources.map((src) => (
            <div key={src.id} className="p-3.5 bg-white border border-[#E4DCD0] rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#1F1D1A]">
                  {src.type}{' '}
                  {src.simulated && (
                    <span className="font-mono text-[10px] text-[#8C5B10] ml-1">SIMULATED</span>
                  )}
                </span>
                <span className="font-mono text-[11px] text-[#6B645B] tabular-nums">
                  {src.recordRef}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[#847C71]">
                <span>Authority: {src.authority}</span>
                <span>·</span>
                <span className="tabular-nums">Fetched {formatShortDate(src.fetchedAt)}</span>
              </div>
              <blockquote className="text-xs text-[#2D2925] bg-[#FAF7F2] px-3 py-2.5 rounded border border-[#EDE6DA] leading-relaxed">
                “{src.excerpt}”
              </blockquote>
              {src.licenceNote && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#5A544C]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2E6F4E] shrink-0" />
                  <span>{src.licenceNote}</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Version History */}
        {claim.history.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[#5A544C] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              Claim History
            </h4>
            <div className="space-y-2">
              {claim.history.map((h, i) => (
                <div
                  key={i}
                  className="text-xs px-3 py-2 bg-[#FAF7F2] border border-[#ECE4D8] rounded flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-medium text-[#1F1D1A]">{h.value}</div>
                    <div className="text-[11px] text-[#6B645B]">
                      {h.changedBy} · {h.reason}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#847C71] shrink-0 tabular-nums">
                    {formatShortDate(h.changedAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="px-5 py-3.5 border-t border-[#EAE2D6] bg-[#FAF7F2] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openCorrectionForClaim(claim.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md transition-colors cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Correct this
        </button>
        <button
          type="button"
          onClick={() => flagClaimState(claim.id, 'disputed')}
          className="px-2.5 py-1.5 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md transition-colors cursor-pointer"
        >
          Mark disputed
        </button>
        <button
          type="button"
          onClick={() => flagClaimState(claim.id, 'stale')}
          className="px-2.5 py-1.5 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md transition-colors cursor-pointer"
        >
          Mark stale
        </button>
        <button
          type="button"
          onClick={handleCopyCitation}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#F3EDE3] border border-[#DDD4C7] rounded-md transition-colors cursor-pointer ml-auto"
        >
          <Copy className="w-3 h-3" />
          Copy citation
        </button>
      </div>
    </aside>
  );
};

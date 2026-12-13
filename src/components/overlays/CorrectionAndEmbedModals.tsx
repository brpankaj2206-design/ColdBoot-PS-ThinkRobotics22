import React, { useEffect, useState } from 'react';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { ModalShell } from '../shared/CommonUI';

/**
 * Governed Claim Correction Modal:
 * Supersedes the prior claim without deleting history (shown struck-through in Timeline).
 */
export const CorrectionModal: React.FC = () => {
  const { correctionTargetClaimId, closeCorrection, claims, submitCorrection } = useThinkGraph();

  const claim = claims.find((c) => c.id === correctionTargetClaimId) ?? null;

  const [proposedValue, setProposedValue] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!claim) return;
    setProposedValue(
      claim.predicate === 'hq_city' ? 'Bengaluru, Karnataka (Pune is assembly branch)' : ''
    );
    setReason(
      claim.predicate === 'hq_city'
        ? 'Confirmed with Dev Menon — MCA Bengaluru address is registered HQ'
        : ''
    );
    setError('');
  }, [claim]);

  if (!claim) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposedValue.trim() || !reason.trim()) {
      setError('Please enter both the corrected value and the supporting reason.');
      return;
    }
    submitCorrection(claim.id, proposedValue.trim(), reason.trim(), true);
  };

  return (
    <ModalShell
      title="Correct Claim"
      subtitle="Writes a superseding claim — the prior value is preserved struck-through in Timeline for audit replay."
      onClose={closeCorrection}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 bg-[#FAF7F2] border border-[#E4DCD0] rounded-lg text-xs">
          <div className="text-[#847C71]">Current claim [{claim.citationNumber}]</div>
          <div className="font-medium text-[#1F1D1A] mt-0.5">{claim.statement}</div>
        </div>

        <div>
          <label htmlFor="corr-value" className="block text-xs font-medium text-[#4A453E] mb-1">
            Corrected value
          </label>
          <input
            id="corr-value"
            type="text"
            value={proposedValue}
            onChange={(e) => {
              setProposedValue(e.target.value);
              setError('');
            }}
            placeholder="e.g. Bengaluru, Karnataka (verified on call)"
            className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#BF4D1F]"
          />
        </div>

        <div>
          <label htmlFor="corr-reason" className="block text-xs font-medium text-[#4A453E] mb-1">
            Evidence / reason for correction
          </label>
          <textarea
            id="corr-reason"
            rows={2}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="e.g. Confirmed with Dev Menon during Q1 planning call"
            className="w-full px-3 py-2 text-sm border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#BF4D1F]"
          />
        </div>

        {error && <p className="text-xs text-[#B42318]">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={closeCorrection}
            className="px-4 py-2 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#F5F0E8] border border-[#DDD4C7] rounded-lg cursor-pointer"
          >
            Reject / Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg cursor-pointer"
          >
            Approve & Supersede Claim
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

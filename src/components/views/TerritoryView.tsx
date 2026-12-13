import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  Search,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useThinkGraph } from '../../context/ThinkGraphContext';
import { CitationButton } from '../shared/CommonUI';

export const TerritoryView: React.FC = () => {
  const {
    accounts,
    savedQueries,
    territoryQueryText,
    setTerritoryQueryText,
    territoryPills,
    setTerritoryPills,
    territoryMode,
    territoryAssumptions,
    runTerritoryNLQuery,
    openAccount,
    openEvidence,
  } = useThinkGraph();

  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showExclusions, setShowExclusions] = useState(true);
  const [running, setRunning] = useState(false);
  const [apiResult, setApiResult] = useState<Awaited<ReturnType<typeof apiClient.runTerritory>> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRunning(true);
    apiClient
      .runTerritory(territoryPills)
      .then((res) => {
        if (!cancelled) setApiResult(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRunning(false);
      });
    return () => {
      cancelled = true;
    };
  }, [territoryPills]);

  const result = useMemoFallback(apiResult, accounts);

  const handleExportCsv = () => {
    const header = 'Rank,Account,State,Last Purchase,Public Signal,Quote Status,Owner\n';
    const rows = result.matches
      .map(
        (m) =>
          `${m.rank},"${m.account.name}",${m.account.state},"${m.lastPurchaseLabel}","${m.publicSignalLabel}","${m.quoteStatusLabel}","${m.account.ownerName}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thinkgraph-territory-results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1F1D1A] tracking-tight">
            Territory Queries
          </h1>
          <p className="text-sm text-[#6B645B] mt-1">
            Natural-language territory search translated into editable deterministic graph filters.
          </p>
        </div>

        <select
          aria-label="Load saved territory query"
          onChange={(e) => {
            if (e.target.value) runTerritoryNLQuery(e.target.value);
          }}
          defaultValue=""
          className="pl-3 pr-8 py-1.5 text-xs font-medium text-[#4A453E] bg-white border border-[#DED5C8] rounded-lg focus:outline-none focus:border-[#BF4D1F] cursor-pointer"
        >
          <option value="" disabled>
            Saved queries...
          </option>
          {savedQueries.map((sq) => (
            <option key={sq.id} value={sq.query}>
              {sq.name}
            </option>
          ))}
        </select>
      </div>

      {/* Natural Language Query Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runTerritoryNLQuery(territoryQueryText);
        }}
        className="bg-white border border-[#DED5C8] rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="flex items-start gap-2.5 flex-1">
          <Search className="w-4 h-4 text-[#847C71] mt-1 shrink-0" />
          <textarea
            rows={2}
            aria-label="Natural language territory query"
            value={territoryQueryText}
            onChange={(e) => setTerritoryQueryText(e.target.value)}
            className="w-full text-sm text-[#1F1D1A] resize-none focus:outline-none leading-snug"
            placeholder="Ask a multi-hop territory question..."
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Interpret & Run
        </button>
      </form>

      {/* Translucent Interpretation Strip: Editable Logic Pills */}
      <section className="bg-[#FAF7F2] border border-[#E4DCD0] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#1F1D1A]">
              Interpreted filters (edit any condition — execution is 100% deterministic)
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#D8CEC0] text-[#5A544C]">
              mode: {territoryMode}
            </span>
            {running && <span className="text-[11px] text-[#847C71]">Running...</span>}
          </div>
          <span className="text-[#847C71]">
            {territoryAssumptions.length > 0
              ? territoryAssumptions[0]
              : territoryPills.recentAmbiguousFlag
              ? 'Flagged “recently” as a date window — adjustable below'
              : `Signal window locked to ${territoryPills.recentSignalDays} days`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Geography Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#D8CEC0] rounded-lg">
            <span className="font-mono text-[10px] text-[#847C71]">GEO</span>
            {(['KA', 'TN', 'MH', 'TG'] as const).map((st) => {
              const active = territoryPills.states.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() =>
                    setTerritoryPills((prev) => ({
                      ...prev,
                      states: active
                        ? prev.states.filter((x) => x !== st)
                        : [...prev.states, st],
                    }))
                  }
                  className={`px-1.5 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F7E8DF] text-[#8C3411] font-semibold'
                      : 'text-[#847C71] hover:bg-[#F4EFE7]'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {/* Purchase Category + Window Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#D8CEC0] rounded-lg">
            <span className="font-mono text-[10px] text-[#847C71]">PURCHASE</span>
            {(['Jetson', 'LiDAR', 'Carrier'] as const).map((cat) => {
              const active = territoryPills.categories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setTerritoryPills((prev) => ({
                      ...prev,
                      categories: active
                        ? prev.categories.filter((x) => x !== cat)
                        : [...prev.categories, cat],
                    }))
                  }
                  className={`px-1.5 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F7E8DF] text-[#8C3411] font-medium'
                      : 'text-[#847C71] hover:bg-[#F4EFE7]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <span className="text-[#847C71]">· {territoryPills.purchaseWindowMonths} mo</span>
          </div>

          {/* Ambiguous "recently" Signal Window Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#E5B9A3] rounded-lg">
            <span className="font-mono text-[10px] text-[#8C3411]">SIGNAL</span>
            <span className="text-[#1F1D1A] font-medium">Funding OR Robotics jobs</span>
            <span className="text-[#847C71]">· “recently” =</span>
            <select
              aria-label="Adjust recently signal window"
              value={territoryPills.recentSignalDays}
              onChange={(e) =>
                setTerritoryPills((prev) => ({
                  ...prev,
                  recentSignalDays: Number(e.target.value),
                  recentAmbiguousFlag: false,
                }))
              }
              className="font-mono text-[11px] font-semibold text-[#8C3411] bg-[#FAF2EC] px-1.5 py-0.5 rounded cursor-pointer focus:outline-none"
            >
              <option value={30}>30 days</option>
              <option value={60}>60 days</option>
              <option value={90}>90 days</option>
              <option value={180}>180 days</option>
            </select>
          </div>

          {/* Open Quote Exclusion Pill */}
          {territoryPills.noOpenQuoteDays !== null ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#D8CEC0] rounded-lg">
              <span className="font-mono text-[10px] text-[#847C71]">QUOTE</span>
              <span className="text-[#1F1D1A]">
                No open quotation ({territoryPills.noOpenQuoteDays}d)
              </span>
              <button
                type="button"
                aria-label="Remove no open quote condition"
                onClick={() =>
                  setTerritoryPills((prev) => ({ ...prev, noOpenQuoteDays: null }))
                }
                className="text-[#847C71] hover:text-[#1F1D1A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setTerritoryPills((prev) => ({ ...prev, noOpenQuoteDays: 45 }))}
              className="px-2.5 py-1.5 bg-white border border-dashed border-[#C8BEB0] hover:border-[#BF4D1F] rounded-lg text-[#5A544C] cursor-pointer"
            >
              + No open quote (45d)
            </button>
          )}

          {/* Exclude Suppressed Pill */}
          <button
            type="button"
            onClick={() =>
              setTerritoryPills((prev) => ({
                ...prev,
                excludeSuppressed: !prev.excludeSuppressed,
              }))
            }
            className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
              territoryPills.excludeSuppressed
                ? 'bg-[#FBF0EA] border-[#E4B49D] text-[#8C3411] font-medium'
                : 'bg-white border-dashed border-[#C8BEB0] text-[#5A544C] hover:border-[#BF4D1F]'
            }`}
          >
            {territoryPills.excludeSuppressed ? 'Excluding support-suppressed' : '+ Exclude suppressed'}
          </button>
        </div>
      </section>

      {/* Main Content Split: Ranked Matches Table (8 cols) + Exclusions & Data Gaps (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E4DCD0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EFE8DC] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#1F1D1A] tabular-nums">
              {result.matches.length} matching account{result.matches.length === 1 ? '' : 's'}
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5A544C] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E4DCD0] rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          {result.matches.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#1F1D1A]">
                Zero accounts matched all strict constraints.
              </p>
              <p className="text-xs text-[#6B645B]">
                Relaxing the 45-day open quotation filter or widening the signal window restores eligible accounts.
              </p>
              <button
                type="button"
                onClick={() =>
                  setTerritoryPills((prev) => ({
                    ...prev,
                    noOpenQuoteDays: null,
                    recentSignalDays: 180,
                  }))
                }
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-md cursor-pointer"
              >
                Relax quote & signal window
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EAE2D6] bg-[#FAF7F2] text-[#6B645B]">
                    <th className="py-2.5 px-3 font-medium">#</th>
                    <th className="py-2.5 px-3 font-medium">Account</th>
                    <th className="py-2.5 px-3 font-medium">Match</th>
                    <th className="py-2.5 px-3 font-medium">Last Purchase</th>
                    <th className="py-2.5 px-3 font-medium">Public Signal (SIMULATED)</th>
                    <th className="py-2.5 px-3 font-medium">Quote</th>
                    <th className="py-2.5 px-3 font-medium">Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E9DE]">
                  {result.matches.map((row) => {
                    const isExpanded = Boolean(expandedRows[row.account.id]);
                    return (
                      <React.Fragment key={row.account.id}>
                        <tr className="hover:bg-[#FCF9F4] transition-colors">
                          <td className="py-3 px-3 font-mono text-[#847C71] tabular-nums">
                            {row.rank}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Toggle match reasons for ${row.account.name}`}
                                onClick={() =>
                                  setExpandedRows((prev) => ({
                                    ...prev,
                                    [row.account.id]: !isExpanded,
                                  }))
                                }
                                className="text-[#847C71] hover:text-[#1F1D1A] cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openAccount(row.account.id, 'brief')}
                                className="font-semibold text-[#1F1D1A] hover:text-[#BF4D1F] text-left cursor-pointer"
                              >
                                {row.account.name}
                              </button>
                            </div>
                            <div className="pl-5 text-[11px] text-[#847C71]">
                              {row.account.city}, {row.account.state}
                              {row.sensitivity.isSuppressed && (
                                <span className="ml-2 text-[#B42318] font-medium">
                                  · Suppressed ({row.sensitivity.triggerTicket?.id})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-[#2E6F4E] font-medium">
                            {row.matchedCount}/{row.totalConditions}
                          </td>
                          <td className="py-3 px-3 text-[#3D3831]">{row.lastPurchaseLabel}</td>
                          <td className="py-3 px-3 text-[#305678]">◇ {row.publicSignalLabel}</td>
                          <td className="py-3 px-3 font-mono text-[#5A544C]">
                            {row.quoteStatusLabel}
                          </td>
                          <td className="py-3 px-3 text-[#4A453E]">
                            {row.account.ownerName === 'Unassigned' ? (
                              <span className="text-[#A16207] font-medium">Unowned</span>
                            ) : (
                              row.account.ownerName.split(' ')[0]
                            )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[#FAF7F2]">
                            <td colSpan={7} className="px-6 py-3">
                              <div className="text-[11px] font-semibold text-[#5A544C] mb-1.5">
                                Why matched (cited deterministic proof):
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#3D3831]">
                                {row.reasons.map((r, i) => (
                                  <span key={i} className="inline-flex items-center">
                                    • {r.label}
                                    {r.claimId && r.citationNumber && (
                                      <CitationButton
                                        number={r.citationNumber}
                                        onClick={() => openEvidence(r.claimId!)}
                                      />
                                    )}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right 4 cols: Exclusions & Data Gaps */}
        <div className="lg:col-span-4">
          <section className="bg-white border border-[#E4DCD0] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#1F1D1A]">
                Exclusions & Data Gaps ({result.exclusions.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowExclusions((prev) => !prev)}
                className="text-[11px] font-medium text-[#BF4D1F] hover:underline cursor-pointer"
              >
                {showExclusions ? 'Hide list' : 'Inspect'}
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-[#4A453E]">
              <div className="flex justify-between">
                <span>Open quote within window</span>
                <span className="font-mono tabular-nums">{result.exclusionCounts['open-quote']}</span>
              </div>
              <div className="flex justify-between">
                <span>Support-suppressed</span>
                <span className="font-mono tabular-nums">{result.exclusionCounts['support-suppressed']}</span>
              </div>
              <div className="flex justify-between">
                <span>Outside state / category</span>
                <span className="font-mono tabular-nums">
                  {result.exclusionCounts.geography + result.exclusionCounts.purchase}
                </span>
              </div>
              <div className="flex justify-between">
                <span>No qualifying recent signal</span>
                <span className="font-mono tabular-nums">{result.exclusionCounts['public-signal']}</span>
              </div>
            </div>

            {showExclusions && result.exclusions.length > 0 && (
              <div className="pt-2.5 border-t border-[#EFE8DC] space-y-2 text-xs">
                {result.exclusions.map((ex, i) => (
                  <div key={i} className="p-2.5 bg-[#FAF7F2] rounded border border-[#EAE2D6]">
                    <button
                      type="button"
                      onClick={() => openAccount(ex.account.id, 'brief')}
                      className="font-medium text-[#1F1D1A] hover:text-[#BF4D1F] cursor-pointer"
                    >
                      {ex.account.name}
                    </button>
                    <div className="text-[11px] text-[#6B645B] mt-0.5">{ex.detail}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2.5 border-t border-[#EFE8DC] flex items-start gap-2 text-[11px] text-[#6B645B]">
              <AlertTriangle className="w-3.5 h-3.5 text-[#8C5B10] shrink-0 mt-0.5" />
              <span>
                Data coverage gap: <strong className="text-[#1F1D1A]">{result.dataGapAccounts.length}</strong> account(s) have zero public-signal coverage and could not be evaluated on funding/hiring.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

function useMemoFallback(
  apiResult: Awaited<ReturnType<typeof import('../../api/client').apiClient.runTerritory>> | null,
  accounts: import('../../types/graph').Account[]
) {
  if (!apiResult) {
    return {
      matches: [],
      exclusions: [],
      exclusionCounts: { 'open-quote': 0, 'support-suppressed': 0, geography: 0, purchase: 0, 'public-signal': 0 },
      dataGapAccounts: [],
    };
  }
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return {
    matches: apiResult.matches.map((m) => ({
      ...m,
      account: byId.get(m.accountId) ?? {
        id: m.accountId,
        name: m.accountName,
        state: m.state,
        city: m.city,
        ownerName: m.ownerName,
      },
    })),
    exclusions: apiResult.exclusions.map((ex) => ({
      ...ex,
      account: byId.get(ex.accountId) ?? { id: ex.accountId, name: ex.accountName },
    })),
    exclusionCounts: apiResult.exclusionCounts,
    dataGapAccounts: apiResult.dataGapAccounts,
  };
}

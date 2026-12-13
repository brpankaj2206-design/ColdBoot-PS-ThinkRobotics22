import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, Search, Terminal, User, X } from 'lucide-react';
import { useThinkGraph } from '../../context/ThinkGraphContext';

export const CommandPalette: React.FC = () => {
  const {
    commandOpen,
    setCommandOpen,
    accounts,
    contacts,
    openAccount,
    runTerritoryNLQuery,
    setAsOfDate,
    setActiveWorkspace,
    resetDemoData,
  } = useThinkGraph();

  const [query, setQuery] = useState('');

  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  const isNaturalLanguage =
    lower.startsWith('show ') || lower.startsWith('find ') || lower.startsWith('which ');
  const isSlash = lower.startsWith('/');

  const matchedAccounts = useMemo(() => {
    if (!trimmed || isNaturalLanguage || isSlash) return accounts.slice(0, 5);
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(lower) ||
        a.gstin.toLowerCase().includes(lower) ||
        a.pan.toLowerCase().includes(lower) ||
        a.city.toLowerCase().includes(lower)
    );
  }, [accounts, trimmed, lower, isNaturalLanguage, isSlash]);

  const matchedContacts = useMemo(() => {
    if (!trimmed || isNaturalLanguage || isSlash) return [];
    return contacts.filter(
      (c) => c.name.toLowerCase().includes(lower) || c.email.toLowerCase().includes(lower)
    );
  }, [contacts, trimmed, lower, isNaturalLanguage, isSlash]);

  if (!commandOpen) return null;

  const executeSlash = (cmd: string) => {
    const parts = cmd.trim().split(/\s+/);
    const root = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ');

    if (root === '/brief') {
      const target =
        accounts.find((a) => a.name.toLowerCase().includes(arg.toLowerCase())) ?? accounts[0];
      openAccount(target.id, 'brief');
    } else if (root === '/asof') {
      setAsOfDate(arg || '2026-03-01');
      openAccount('acct-acme', 'timeline');
    } else if (root === '/merge-review') {
      setActiveWorkspace('merge-review');
    } else if (root === '/reset') {
      resetDemoData();
    }
    setQuery('');
    setCommandOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    if (isNaturalLanguage) {
      runTerritoryNLQuery(trimmed);
      setQuery('');
      setCommandOpen(false);
    } else if (isSlash) {
      executeSlash(trimmed);
    } else if (matchedAccounts.length > 0) {
      openAccount(matchedAccounts[0].id, 'brief');
      setQuery('');
      setCommandOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-[#1F1D1A]/35 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global Search and Command"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#DED5C8] rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-3 px-4 py-3.5 border-b border-[#ECE4D8]">
          <Search className="w-4 h-4 text-[#847C71] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account, GSTIN, PAN, type 'Show companies...', or /asof 2026-03-01"
            className="flex-1 text-sm text-[#1F1D1A] placeholder:text-[#9A9287] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            aria-label="Close search"
            className="p-1 text-[#847C71] hover:text-[#1F1D1A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-4">
          {isNaturalLanguage && (
            <button
              type="button"
              onClick={() => {
                runTerritoryNLQuery(trimmed);
                setQuery('');
                setCommandOpen(false);
              }}
              className="w-full flex items-center justify-between gap-3 p-3 bg-[#FAF7F2] hover:bg-[#F3ECE2] border border-[#E4DCD0] rounded-lg text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-[#8C3411]">
                  Run as Territory Natural-Language Query
                </div>
                <div className="text-xs text-[#5A544C] mt-0.5">{trimmed}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#BF4D1F] shrink-0" />
            </button>
          )}

          {isSlash && (
            <div className="space-y-1">
              <div className="px-2 text-[11px] font-medium text-[#847C71]">Slash Commands</div>
              {[
                { cmd: '/brief Acme', desc: 'Open proof-first brief for Acme Robotics' },
                { cmd: '/asof 2026-03-01', desc: 'Time-travel Account 360 to 01 Mar 2026' },
                { cmd: '/merge-review', desc: 'Jump to Merge Review & Split Queue' },
                { cmd: '/reset', desc: 'Reset sample dataset to clean initial state' },
              ].map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => executeSlash(item.cmd)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-[#FAF7F2] rounded-md cursor-pointer text-left"
                >
                  <span className="font-mono font-medium text-[#1F1D1A] flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-[#BF4D1F]" />
                    {item.cmd}
                  </span>
                  <span className="text-[#6B645B]">{item.desc}</span>
                </button>
              ))}
            </div>
          )}

          {!isNaturalLanguage && !isSlash && (
            <>
              <div>
                <div className="px-2 mb-1.5 text-[11px] font-medium text-[#847C71]">Accounts</div>
                <div className="space-y-0.5">
                  {matchedAccounts.map((acct) => (
                    <button
                      key={acct.id}
                      type="button"
                      onClick={() => {
                        openAccount(acct.id, 'brief');
                        setQuery('');
                        setCommandOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 hover:bg-[#FAF7F2] rounded-md text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="w-4 h-4 text-[#847C71] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#1F1D1A] truncate">{acct.name}</div>
                          <div className="text-[11px] text-[#6B645B] font-mono">
                            GSTIN {acct.gstin} · {acct.city}, {acct.state}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] text-[#847C71] shrink-0">
                        {acct.linkedIdentities.length} identities
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {matchedContacts.length > 0 && (
                <div>
                  <div className="px-2 mb-1.5 text-[11px] font-medium text-[#847C71]">People</div>
                  {matchedContacts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        openAccount(c.accountId, 'buying-group');
                        setQuery('');
                        setCommandOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 hover:bg-[#FAF7F2] rounded-md text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <User className="w-4 h-4 text-[#847C71]" />
                        <div>
                          <div className="text-xs font-medium text-[#1F1D1A]">{c.name}</div>
                          <div className="text-[11px] text-[#6B645B]">
                            {c.title} · {c.role}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#ECE4D8] bg-[#FAF7F2] flex items-center justify-between text-[11px] text-[#847C71]">
          <span>
            Try: <span className="font-mono">/asof 2026-03-01</span> ·{' '}
            <span className="font-mono">/merge-review</span> ·{' '}
            <span className="font-mono">Show companies in KA...</span>
          </span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
};

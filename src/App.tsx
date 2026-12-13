import React, { useState } from 'react';
import {
  Building2,
  Compass,
  GitMerge,
  Home,
  Menu,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ThinkGraphProvider, useThinkGraph } from './context/ThinkGraphContext';
import { formatShortDate } from './engine/graphEngine';
import type { WorkspaceId } from './types/graph';
import { EvidenceDrawer } from './components/overlays/EvidenceDrawer';
import { CommandPalette } from './components/overlays/CommandPalette';
import { CorrectionModal } from './components/overlays/CorrectionAndEmbedModals';
import { NoticeToast } from './components/shared/CommonUI';
import { HomeView } from './components/views/HomeView';
import { Account360View } from './components/views/Account360View';
import { TerritoryView } from './components/views/TerritoryView';
import { LeadsView } from './components/views/LeadsView';
import { NextNeedView } from './components/views/NextNeedView';
import { MergeReviewView } from './components/views/MergeReviewView';

const ThinkGraphMark: React.FC = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 28 28"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect width="28" height="28" rx="7" fill="#E9DFD1" />
    <circle cx="9.5" cy="14" r="2.75" fill="#1F1D1A" />
    <circle cx="19" cy="8.75" r="2.25" fill="#BF4D1F" />
    <circle cx="19" cy="19.25" r="2.25" fill="#1F1D1A" />
    <path
      d="M11.8 12.7L16.9 9.9M11.8 15.3L16.9 18.1"
      stroke="#5A544C"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

const AppShell: React.FC = () => {
  const {
    loading,
    error,
    refreshState,
    activeWorkspace,
    setActiveWorkspace,
    accounts,
    activeAccountId,
    asOfDate,
    mergeProposals,
    existingMerges,
    setCommandOpen,
    noticeBanner,
    clearNotice,
    resetDemoData,
  } = useThinkGraph();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const reviewPendingCount =
    mergeProposals.filter((m) => m.status === 'pending').length +
    existingMerges.filter((m) => m.status === 'active').length;

  const activeAccount = accounts.find((a) => a.id === activeAccountId) ?? accounts[0];

  const navItems: {
    id: WorkspaceId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'account360', label: 'Account 360', icon: Building2 },
    { id: 'territory', label: 'Territory Queries', icon: Compass },
    { id: 'leads', label: 'Lead Discovery', icon: Sparkles },
    { id: 'next-need', label: 'Next-Need Signals', icon: TrendingUp },
    { id: 'merge-review', label: 'Merge Review', icon: GitMerge, badge: reviewPendingCount },
  ];

  const pageTitleMap: Record<WorkspaceId, { title: string; subtitle: string }> = {
    home: { title: "Today's Priorities", subtitle: 'Think Robotics · Prototype Knowledge Graph' },
    account360: {
      title: activeAccount?.name ?? 'Account 360',
      subtitle: activeAccount
        ? `GSTIN ${activeAccount.gstin} · PAN ${activeAccount.pan}`
        : 'Unified Customer Profile',
    },
    territory: {
      title: 'Territory Queries',
      subtitle: 'Natural language to editable deterministic filters',
    },
    leads: { title: 'Lead Discovery', subtitle: 'Expand existing customers · Net-new deduplication' },
    'next-need': {
      title: 'Next-Need Signals',
      subtitle: 'Hardware progression & deterministic SKU compatibility',
    },
    'merge-review': {
      title: 'Merge Review',
      subtitle: 'Reversible identity resolution & permanent Do-Not-Merge rules',
    },
  };

  const currentHeader = pageTitleMap[activeWorkspace];

  const navigate = (ws: WorkspaceId) => {
    setActiveWorkspace(ws);
    setMobileNavOpen(false);
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#F4EFE7] border-r border-[#E4DCD0]">
      {/* Brand Lockup */}
      <div className="px-4 py-4 flex items-center justify-between border-b border-[#E8E0D4]">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <ThinkGraphMark />
          <div>
            <div className="text-[15px] font-bold tracking-tight text-[#1F1D1A] leading-tight">
              ThinkGraph
            </div>
            <div className="text-[11px] text-[#7A7267] leading-tight">
              Customer Knowledge Graph
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1 text-[#6B645B] hover:text-[#1F1D1A] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 6 Primary Workspaces (+ Global Evidence Drawer = 7 Prototype Screens) */}
      <nav aria-label="Prototype workspaces" className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeWorkspace === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#EFE1D6] text-[#8C3411] font-semibold'
                  : 'text-[#4A453E] hover:bg-[#ECE5DA] hover:text-[#1F1D1A]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#BF4D1F]' : 'text-[#7A7267]'}`}
                />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[#8C3411] bg-[#E8D2C3] px-1.5 py-0.5 rounded tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Prototype Footer */}
      <div className="p-3 border-t border-[#E4DCD0]">
        <button
          type="button"
          onClick={() => {
            resetDemoData();
            setMobileNavOpen(false);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#5A544C] bg-white hover:bg-[#FAF7F2] border border-[#DDD4C7] rounded-lg transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Demo Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF7F2] text-[#1F1D1A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#1F1D1A]/35"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 lg:px-7 bg-[#FAF7F2]/95 backdrop-blur-xs border-b border-[#E6DED2] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 text-[#5A544C] hover:text-[#1F1D1A] rounded-lg hover:bg-[#EFE9DF] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#1F1D1A] truncate">
                {currentHeader.title}
              </div>
              <div className="text-[11px] text-[#7A7267] font-mono truncate hidden sm:block">
                {currentHeader.subtitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Search entity, PAN, GSTIN, or run command"
            className="flex-1 max-w-md flex items-center justify-between gap-2 px-3 py-1.5 bg-white hover:bg-[#FCF9F4] border border-[#DFD6C9] rounded-lg text-xs text-[#847C71] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Search account, GSTIN, PAN, or /command...</span>
            </span>
            <kbd className="hidden sm:inline-block font-mono text-[10px] px-1.5 py-0.5 bg-[#F4EFE7] border border-[#E2D9CC] rounded text-[#6B645B] shrink-0">
              ⌘K
            </kbd>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden md:inline-flex items-center px-2.5 py-1.5 rounded-lg border font-mono text-[11px] whitespace-nowrap tabular-nums ${
                asOfDate
                  ? 'bg-[#EFF4F8] border-[#B8CEE0] text-[#234361] font-medium'
                  : 'bg-[#F4EFE7] border-[#E2D9CC] text-[#4A453E]'
              }`}
            >
              {asOfDate ? `AS-OF: ${formatShortDate(asOfDate)}` : 'LIVE: 12 Dec 2026'}
            </span>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-7 pt-6 pb-16">
          {loading ? (
            <div className="p-12 text-center text-sm text-[#6B645B]">
              Loading ThinkGraph knowledge graph from backend...
            </div>
          ) : error ? (
            <div className="p-8 bg-[#FBF0EA] border border-[#E4B49D] rounded-xl text-center space-y-3">
              <div className="text-sm font-semibold text-[#8C3411]">Backend Connection Error</div>
              <p className="text-xs text-[#7F2D0E]">{error}</p>
              <button
                type="button"
                onClick={() => refreshState()}
                className="px-4 py-2 text-xs font-medium text-white bg-[#BF4D1F] hover:bg-[#A23F17] rounded-lg cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeWorkspace === 'home' && <HomeView />}
              {activeWorkspace === 'account360' && <Account360View />}
              {activeWorkspace === 'territory' && <TerritoryView />}
              {activeWorkspace === 'leads' && <LeadsView />}
              {activeWorkspace === 'next-need' && <NextNeedView />}
              {activeWorkspace === 'merge-review' && <MergeReviewView />}
            </>
          )}
        </main>
      </div>

      {/* Global Evidence Drawer (Screen #7) + Command & Correction Overlays */}
      <EvidenceDrawer />
      <CommandPalette />
      <CorrectionModal />

      {noticeBanner && (
        <NoticeToast text={noticeBanner.text} onDismiss={clearNotice} />
      )}
    </div>
  );
};

export default function App() {
  return (
    <ThinkGraphProvider>
      <AppShell />
    </ThinkGraphProvider>
  );
}

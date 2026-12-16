import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Search, SlidersHorizontal } from 'lucide-react';
import {
  computeOneInN,
  computeWinWorth,
  getSideChance,
  isLongShot,
  SECTORS,
  SPORTS_SUBS,
} from '../lib/rules';
import type {
  BoardWhen,
  CallSide,
  PlayerCall,
  PlayerProfile,
  QuestionItem,
  Sector,
  SportsSub,
} from '../types/prophet';
import { AdSpot } from './AdSpot';
import { QuestionCard } from './QuestionCard';

export type BoardSectorTab = Sector | 'Trending' | 'Long shots';

interface BoardViewProps {
  profile: PlayerProfile | null;
  questions: QuestionItem[];
  callsMap: Record<string, PlayerCall>;
  nowMs: number;
  initialSector?: BoardSectorTab;
  initialWhen?: BoardWhen | 'all';
  pendingCallQuestionId?: string | null;
  pendingCallSide?: CallSide | null;
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
}

type SortMode = 'ending' | 'most-called' | 'biggest-worth';

const PAGE_SIZE = 30;

export const BoardView: React.FC<BoardViewProps> = ({
  profile,
  questions,
  callsMap,
  nowMs,
  initialSector = 'Trending',
  initialWhen = 'all',
  pendingCallQuestionId = null,
  pendingCallSide = null,
  onSelectSide,
}) => {
  const [sectorTab, setSectorTab] = useState<BoardSectorTab>(initialSector);
  const [sportsSub, setSportsSub] = useState<SportsSub | 'All'>('All');
  const [whenFilter, setWhenFilter] = useState<BoardWhen | 'all'>(initialWhen);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>(
    initialSector === 'Long shots' ? 'biggest-worth' : 'ending',
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setSectorTab(initialSector);
    if (initialSector === 'Long shots') {
      setSortMode('biggest-worth');
    }
  }, [initialSector]);

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();

    const maxOneInN = (q: QuestionItem) =>
      Math.max(
        computeOneInN(getSideChance(q.p_frozen, 'yes')),
        computeOneInN(getSideChance(q.p_frozen, 'no')),
      );

    const maxWorth = (q: QuestionItem) =>
      Math.max(
        computeWinWorth(getSideChance(q.p_frozen, 'yes')),
        computeWinWorth(getSideChance(q.p_frozen, 'no')),
      );

    const list = questions.filter((q) => {
      if (q.outcome !== null) return false;
      if (whenFilter !== 'all' && q.when !== whenFilter) return false;
      if (sectorTab === 'Long shots') {
        if (!isLongShot(maxOneInN(q))) return false;
      } else if (sectorTab !== 'Trending' && q.sector !== sectorTab) {
        return false;
      }
      if (sectorTab === 'Sports' && sportsSub !== 'All' && q.sub !== sportsSub) return false;
      if (
        qLower &&
        !q.text.toLowerCase().includes(qLower) &&
        !q.sector.toLowerCase().includes(qLower) &&
        !(q.summary ?? '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });

    const effectiveSort: SortMode = sectorTab === 'Long shots' ? 'biggest-worth' : sortMode;

    return [...list].sort((a, b) => {
      if (effectiveSort === 'most-called') {
        const diff = b.calls_yes + b.calls_no - (a.calls_yes + a.calls_no);
        if (diff !== 0) return diff;
      } else if (effectiveSort === 'biggest-worth') {
        const diff = maxWorth(b) - maxWorth(a);
        if (diff !== 0) return diff;
      }
      return new Date(a.ends).getTime() - new Date(b.ends).getTime();
    });
  }, [questions, sectorTab, sportsSub, whenFilter, search, sortMode]);

  const pageItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const chunks: QuestionItem[][] = [];
  for (let i = 0; i < pageItems.length; i += 8) {
    chunks.push(pageItems.slice(i, i + 8));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            Browse all questions
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Make as many calls as you like — every pick is automatically Sealed in gold.
          </p>
        </div>

        {/* Today / This week / All toggle */}
        <div
          role="group"
          aria-label="Filter by settlement window"
          className="inline-flex rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-1 self-start sm:self-auto"
        >
          {(['all', 'today', 'week'] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => {
                setWhenFilter(w);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-pressed={whenFilter === w}
              className={`rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap transition-colors ${
                whenFilter === w
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--brand)]'
              }`}
            >
              {w === 'all' ? 'All' : w === 'today' ? 'Today' : 'This week'}
            </button>
          ))}
        </div>
      </div>

      {/* Sector Tabs including dedicated Long shots tab sorted by biggest worth */}
      <div role="tablist" aria-label="Sectors" className="flex flex-wrap items-center gap-2">
        {(['Trending', 'Long shots', ...SECTORS] as const).map((tab) => {
          const active = sectorTab === tab;
          const isLongShotsTab = tab === 'Long shots';
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSectorTab(tab);
                setSportsSub('All');
                if (tab === 'Long shots') {
                  setSortMode('biggest-worth');
                }
                setVisibleCount(PAGE_SIZE);
              }}
              className={`btn-chunky inline-flex items-center gap-1.5 rounded-2xl border-2 px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                active
                  ? isLongShotsTab
                    ? 'border-[var(--gold)] border-b-[#9E6900] bg-[var(--gold)] text-[var(--ink)]'
                    : 'border-[var(--brand)] border-b-[#3C26A6] bg-[var(--brand)] text-white'
                  : isLongShotsTab
                    ? 'border-[var(--gold)]/70 border-b-[var(--gold)] bg-[var(--gold-soft)] text-[#7D5200] hover:bg-[var(--gold)]/25'
                    : 'border-[var(--line)] border-b-[#CFC7E3] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--brand-soft)]/50'
              }`}
            >
              {isLongShotsTab && <Flame className="h-3.5 w-3.5" aria-hidden="true" />}
              {tab}
            </button>
          );
        })}
      </div>

      {/* Sports Sub-Chips */}
      {sectorTab === 'Sports' && (
        <div
          role="group"
          aria-label="Sports leagues"
          className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[var(--yes)]/30 bg-[var(--yes-soft)]/70 p-3"
        >
          <span className="text-xs font-bold text-[var(--yes)] mr-1">Sports:</span>
          {(['All', ...SPORTS_SUBS] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => {
                setSportsSub(sub);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-pressed={sportsSub === sub}
              className={`rounded-xl px-3 py-1 text-xs font-bold cursor-pointer transition-colors ${
                sportsSub === sub
                  ? 'bg-[var(--yes)] text-white'
                  : 'bg-[var(--surface)] text-[var(--yes)] border border-[var(--yes)]/30 hover:bg-[var(--yes-soft)]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Search + Sort Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <label className="relative flex-1">
          <span className="sr-only">Search questions</span>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search questions by topic, team, or event..."
            className="w-full rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--brand)] focus:outline-none"
          />
        </label>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--brand)] shrink-0" aria-hidden="true" />
          <label htmlFor="board-sort-select" className="sr-only">
            Sort questions
          </label>
          <select
            id="board-sort-select"
            value={sectorTab === 'Long shots' ? 'biggest-worth' : sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="w-full sm:w-auto rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none cursor-pointer"
          >
            <option value="ending">Ending soonest</option>
            <option value="most-called">Most called</option>
            <option value="biggest-worth">Biggest worth first</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-semibold text-[var(--muted)]">
        <span className="tabular-nums">
          Showing {pageItems.length} of {filtered.length} open question
          {filtered.length === 1 ? '' : 's'}
          {sectorTab === 'Long shots' ? ' · sorted by biggest worth' : ''}
        </span>
        <span className="inline-flex items-center gap-1 text-[#7D5200]">
          <Flame className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
          Long shot = 1 in 10 or longer
        </span>
      </div>

      {/* Question Grid with full-width AdSpot after every 8th card (150px above and below) */}
      {filtered.length === 0 ? (
        <div className="prophet-card p-10 text-center">
          <p className="font-display text-lg font-bold text-[var(--ink)]">
            No questions match those filters
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Try clearing your search or switching back to Trending and All.
          </p>
          <button
            type="button"
            onClick={() => {
              setSectorTab('Trending');
              setSportsSub('All');
              setWhenFilter('all');
              setSearch('');
              setSortMode('ending');
            }}
            className="btn-chunky mt-4 rounded-2xl border-b-[#3C26A6] bg-[var(--brand)] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div>
          {chunks.map((chunk, chunkIdx) => (
            <React.Fragment key={`chunk-${chunkIdx}`}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {chunk.map((q) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    existingCall={callsMap[q.id]}
                    nowMs={nowMs}
                    isSignedIn={Boolean(profile)}
                    selectedSide={pendingCallQuestionId === q.id ? pendingCallSide : null}
                    onSelectSide={onSelectSide}
                  />
                ))}
              </div>
              {chunk.length === 8 && chunkIdx < chunks.length - 1 && (
                <AdSpot name="board" adFree={profile?.adFree ?? false} spaced />
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="btn-chunky rounded-2xl border-2 border-[var(--line)] border-b-[#CFC7E3] bg-[var(--surface)] px-6 py-3 text-sm font-bold text-[var(--brand)] hover:bg-[var(--brand-soft)]/50 cursor-pointer"
          >
            Show more ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};

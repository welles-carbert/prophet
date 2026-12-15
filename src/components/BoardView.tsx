import React, { useMemo, useState } from 'react';
import { Flame, Search, SlidersHorizontal } from 'lucide-react';
import {
  computeOneInN,
  getSideChance,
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

interface BoardViewProps {
  profile: PlayerProfile;
  questions: QuestionItem[];
  callsMap: Record<string, PlayerCall>;
  nowMs: number;
  initialSector?: Sector | 'Trending';
  initialWhen?: BoardWhen | 'all';
  onSelectSide: (question: QuestionItem, side: CallSide) => void;
}

type SortMode = 'ending' | 'most-called' | 'long-shots';

const PAGE_SIZE = 30;

export const BoardView: React.FC<BoardViewProps> = ({
  profile,
  questions,
  callsMap,
  nowMs,
  initialSector = 'Trending',
  initialWhen = 'all',
  onSelectSide,
}) => {
  const [sectorTab, setSectorTab] = useState<Sector | 'Trending'>(initialSector);
  const [sportsSub, setSportsSub] = useState<SportsSub | 'All'>('All');
  const [whenFilter, setWhenFilter] = useState<BoardWhen | 'all'>(initialWhen);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('ending');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();

    const list = questions.filter((q) => {
      if (q.outcome !== null) return false;
      if (whenFilter !== 'all' && q.when !== whenFilter) return false;
      if (sectorTab !== 'Trending' && q.sector !== sectorTab) return false;
      if (sectorTab === 'Sports' && sportsSub !== 'All' && q.sub !== sportsSub) return false;
      if (qLower && !q.text.toLowerCase().includes(qLower) && !q.sector.toLowerCase().includes(qLower)) {
        return false;
      }
      return true;
    });

    const maxOneInN = (q: QuestionItem) =>
      Math.max(
        computeOneInN(getSideChance(q.p_frozen, 'yes')),
        computeOneInN(getSideChance(q.p_frozen, 'no')),
      );

    return [...list].sort((a, b) => {
      if (sortMode === 'most-called') {
        const diff = b.calls_yes + b.calls_no - (a.calls_yes + a.calls_no);
        if (diff !== 0) return diff;
      } else if (sortMode === 'long-shots') {
        const diff = maxOneInN(b) - maxOneInN(a);
        if (diff !== 0) return diff;
      }
      return new Date(a.ends).getTime() - new Date(b.ends).getTime();
    });
  }, [questions, sectorTab, sportsSub, whenFilter, search, sortMode]);

  const pageItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  // Group into chunks of 8 cards so we can render a full-width AdSpot with 150px space above & below after every 8th card
  const chunks: QuestionItem[][] = [];
  for (let i = 0; i < pageItems.length; i += 8) {
    chunks.push(pageItems.slice(i, i + 8));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0C2538]">
            Browse all questions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Make as many calls as you like. Every question shows its frozen worth for the day.
          </p>
        </div>

        {/* Today / This week / All toggle */}
        <div
          role="group"
          aria-label="Filter by settlement window"
          className="inline-flex rounded-2xl border-2 border-[#CBE4F6] bg-white p-1 self-start sm:self-auto"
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
                  ? 'bg-[#0284C7] text-white'
                  : 'text-slate-600 hover:text-[#0284C7]'
              }`}
            >
              {w === 'all' ? 'All' : w === 'today' ? 'Today' : 'This week'}
            </button>
          ))}
        </div>
      </div>

      {/* Sector Tabs */}
      <div
        role="tablist"
        aria-label="Sectors"
        className="flex flex-wrap items-center gap-2"
      >
        {(['Trending', ...SECTORS] as const).map((tab) => {
          const active = sectorTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSectorTab(tab);
                setSportsSub('All');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`btn-chunky rounded-2xl border-2 px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#0284C7] border-b-[#0369A1] bg-[#0284C7] text-white'
                  : 'border-[#CBE4F6] border-b-[#9CC9E8] bg-white text-[#0C2538] hover:bg-sky-50'
              }`}
            >
              {tab === 'Trending' ? 'Trending' : tab}
            </button>
          );
        })}
      </div>

      {/* Sports Sub-Chips */}
      {sectorTab === 'Sports' && (
        <div
          role="group"
          aria-label="Sports leagues"
          className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-3"
        >
          <span className="text-xs font-bold text-emerald-800 mr-1">Sports:</span>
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
                  ? 'bg-[#10B981] text-white'
                  : 'bg-white text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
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
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
            className="w-full rounded-2xl border-2 border-[#CBE4F6] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0C2538] placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none"
          />
        </label>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#0284C7] shrink-0" aria-hidden="true" />
          <label htmlFor="board-sort-select" className="sr-only">
            Sort questions
          </label>
          <select
            id="board-sort-select"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="w-full sm:w-auto rounded-2xl border-2 border-[#CBE4F6] bg-white px-3.5 py-2.5 text-sm font-bold text-[#0C2538] focus:border-[#0284C7] focus:outline-none cursor-pointer"
          >
            <option value="ending">Ending soonest</option>
            <option value="most-called">Most called</option>
            <option value="long-shots">Long shots first</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span className="tabular-nums">
          Showing {pageItems.length} of {filtered.length} open question{filtered.length === 1 ? '' : 's'}
        </span>
        <span className="inline-flex items-center gap-1 text-amber-700">
          <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          Long shot = 1 in 10 or longer
        </span>
      </div>

      {/* Question Grid with full-width AdSpot after every 8th card (150px above and below) */}
      {filtered.length === 0 ? (
        <div className="prophet-card p-10 text-center">
          <p className="font-display text-lg font-bold text-[#0C2538]">
            No questions match those filters
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing your search or switching back to Trending and All.
          </p>
          <button
            type="button"
            onClick={() => {
              setSectorTab('Trending');
              setSportsSub('All');
              setWhenFilter('all');
              setSearch('');
            }}
            className="btn-chunky mt-4 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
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
                    onSelectSide={onSelectSide}
                  />
                ))}
              </div>
              {/* Full-width ad spot after every 8th card with 150px space above and below */}
              {chunk.length === 8 && chunkIdx < chunks.length - 1 && (
                <AdSpot name="board" adFree={profile.adFree} spaced />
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
            className="btn-chunky rounded-2xl border-2 border-[#CBE4F6] border-b-[#9CC9E8] bg-white px-6 py-3 text-sm font-bold text-[#0284C7] hover:bg-sky-50 cursor-pointer"
          >
            Show more ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};

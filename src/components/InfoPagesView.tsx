import React from 'react';
import { Award, BookOpenCheck, Mail, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { AdSpot } from './AdSpot';
import type { AppView } from './Header';

interface InfoPagesViewProps {
  page: 'how-it-works' | 'about' | 'contact' | 'privacy' | 'disclosure';
  adFree: boolean;
  onNavigate: (view: AppView) => void;
}

export const InfoPagesView: React.FC<InfoPagesViewProps> = ({ page, adFree, onNavigate }) => {
  if (page === 'how-it-works') {
    return (
      <article className="space-y-6">
        <div className="prophet-card p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
            Rules in plain words
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#0C2538]">
            How Prophet works
          </h1>
          <p className="mt-2 text-base text-slate-700">
            Prophet is a free real-world prediction game built around one feeling: <strong>“I called that.”</strong> Points only. Nothing is bought, wagered, or won.
          </p>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border-2 border-[#CBE4F6] bg-[#F7FCFF] p-4">
              <h2 className="font-display text-lg font-bold text-[#0C2538]">
                1. Unlimited Yes or No calls
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Browse <strong>Today</strong> (settles by 6pm Central) and <strong>This week</strong> (settles by Sunday 6pm Central) across 7 sectors. Calls lock 15 minutes before each question ends. The crowd split stays hidden until you make your call.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#CBE4F6] bg-[#F7FCFF] p-4">
              <h2 className="font-display text-lg font-bold text-[#0C2538]">
                2. Fair, simple scoring
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Every side has a frozen daily worth: if a call is a <strong>1 in 4</strong> underdog, getting it right is worth <strong>+300 points</strong> (<code>+round(100 × (N − 1))</code>). Every miss costs <strong>−100 points</strong>. Void questions score 0 and don’t affect accuracy.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-4">
              <h2 className="flex items-center gap-1.5 font-display text-lg font-bold text-amber-900">
                <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
                3. The Seal &amp; True Prophet
              </h2>
              <p className="mt-1.5 text-sm text-amber-950/80">
                You get 1 Seal per day for Today questions and 1 per week for This week questions — usable only on long shots (<strong>1 in 10+</strong>). Sealed cards glow gold with no extra points. If a <strong>Sealed 1 in 20+</strong> call comes true, you earn the rare <strong>True Prophet</strong> tag: pinned in gold to your Ledger and a gold mark beside your name in leagues for 7 days.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-4">
              <h2 className="flex items-center gap-1.5 font-display text-lg font-bold text-emerald-900">
                <BookOpenCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                4. Win tiers &amp; Correct Ledger
              </h2>
              <p className="mt-1.5 text-sm text-emerald-950/80">
                Right calls flip with a tier: <strong>Glimpse</strong> (under 1 in 2), <strong>Foresight</strong> (1 in 2–5), <strong>Second Sight</strong> (1 in 5–10), and <strong>Oracle’s Eye</strong> (1 in 10+). Calling a winner that under 10% of Prophets picked earns <strong>Lone Prophet</strong>. Every win lives forever in your Correct Ledger.
              </p>
            </div>
          </div>

          {/* Mid-page AD SPOT: how-it-works */}
          <AdSpot name="how-it-works" adFree={adFree} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border-2 border-[#CBE4F6] bg-[#F7FCFF] p-4">
              <h2 className="flex items-center gap-1.5 font-display text-lg font-bold text-[#0C2538]">
                <Trophy className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                5. Eight Weekly Leagues
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Climb from <strong>Novice → Seer → Mystic → Augur → Visionary → Oracle → Grand Oracle → Prophet</strong>. Each Monday at 6am Central, the top 7 in each group of up to 30 promote, and the bottom 5 demote (never out of Novice). In Prophet league, the top 3 earn the <strong>Week’s Prophet</strong> badge.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#CBE4F6] bg-[#F7FCFF] p-4">
              <h2 className="flex items-center gap-1.5 font-display text-lg font-bold text-[#0C2538]">
                <Award className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                6. Where questions come from
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Questions and results come from public prediction data, checked automatically. Worth freezes once each morning after 6am Central so everyone plays the same board all day. If a question has no outcome 48 hours after it ends, it automatically voids.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => onNavigate('board')}
              className="btn-chunky rounded-2xl border-b-[#059669] bg-[#10B981] px-6 py-3 text-sm font-bold text-white cursor-pointer"
            >
              Start making calls →
            </button>
          </div>
        </div>
      </article>
    );
  }

  if (page === 'about') {
    return (
      <article className="prophet-card p-6 sm:p-8 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">About Prophet</p>
        <h1 className="font-display text-3xl font-bold text-[#0C2538]">
          Built for the joy of “I called that.”
        </h1>
        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
          Prophet is a free, points-only prediction game about real-world events. We built it so anyone who follows sports, politics, tech, science, business, world news, or pop culture can test their instincts, keep a permanent Correct Ledger of their best calls, and climb weekly leagues for bragging rights — without risking a cent.
        </p>
        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
          No coins, no chips, no cash prizes, and no fake players. Just real questions, fair scoring that rewards spotting underdogs, and a daily Time Machine side game to test your memory of history.
        </p>
      </article>
    );
  }

  if (page === 'contact') {
    return (
      <article className="prophet-card p-6 sm:p-8 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">Contact</p>
        <h1 className="font-display text-3xl font-bold text-[#0C2538]">Get in touch</h1>
        <p className="text-sm sm:text-base text-slate-700">
          Have feedback, spotted a question issue, or need help with your account? Email us directly:
        </p>
        <a
          href="mailto:straight.up.biz@outlook.com"
          className="btn-chunky inline-flex items-center gap-2 rounded-2xl border-b-[#0369A1] bg-[#0284C7] px-5 py-3 text-sm font-bold text-white"
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          straight.up.biz@outlook.com
        </a>
      </article>
    );
  }

  if (page === 'privacy') {
    return (
      <article className="prophet-card p-6 sm:p-8 space-y-4">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
          <ShieldCheck className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          Privacy Policy
        </p>
        <h1 className="font-display text-3xl font-bold text-[#0C2538]">Your data on Prophet</h1>
        <ul className="list-disc pl-5 space-y-2.5 text-sm text-slate-700 leading-relaxed">
          <li>
            <strong>Accounts:</strong> You can play instantly with an anonymous/guest session, or link a Google account via Firebase Authentication to sync your progress across devices.
          </li>
          <li>
            <strong>What we store:</strong> Your display name, favorite sectors, calls, Correct Ledger entries, weekly league score, Time Machine progress, and your email address only if you choose to link an account. Emails are never shown publicly.
          </li>
          <li>
            <strong>Public Correct Ledger (opt-in):</strong> Public ledgers are off by default. If you turn yours on in Profile, visitors can see your display name, league, accuracy, True Prophet count, and Correct Ledger entries — never your email.
          </li>
          <li>
            <strong>Abuse protection:</strong> Prophet uses Firebase App Check / reCAPTCHA and server-side rate limits to keep leagues fair for human players.
          </li>
          <li>
            <strong>Ads &amp; cookies:</strong> Static advertisement slots may use cookies once third-party ad partners are enabled. You can manage browser cookies at any time.
          </li>
          <li>
            <strong>Delete your account:</strong> You can permanently delete your account and all stored game records anytime from your Profile page, or email{' '}
            <a href="mailto:straight.up.biz@outlook.com" className="font-bold text-[#0284C7] underline">
              straight.up.biz@outlook.com
            </a>
            .
          </li>
          <li>
            <strong>Age requirement:</strong> Prophet is intended for players aged 13 and older only.
          </li>
        </ul>
      </article>
    );
  }

  return (
    <article className="prophet-card p-6 sm:p-8 space-y-4">
      <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">Disclosure</p>
      <h1 className="font-display text-3xl font-bold text-[#0C2538]">
        Free entertainment game disclosure
      </h1>
      <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
        Prophet is a free game played purely for entertainment and bragging rights. All scores are non-monetary points with zero cash value. Nothing can be bought, wagered, traded, or won.
      </p>
      <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
        Prophet does not contain affiliate links at this time. Nothing on this site is gambling, betting, investment, legal, or financial advice.
      </p>
    </article>
  );
};

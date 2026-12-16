import {
  getCentralDateKey,
  getSundayCutoffUtc,
  getTodayCutoffUtc,
  makeSummary,
} from '../src/lib/rules';
import type { QuestionItem, Sector, SportsSub } from '../src/types/prophet';

interface SampleQuestionSeed {
  id: string;
  text: string;
  rawDescription: string;
  sector: Sector;
  sub: SportsSub | null;
  when: 'today' | 'week';
  hoursFromCutoff: number; // negative = before cutoff
  minutesFromNow?: number; // when provided, settles soon (for "Settling soon" row in dev)
  p: number;
}

const SAMPLE_SEEDS: SampleQuestionSeed[] = [
  // POLITICS (6)
  {
    id: 'q_pol_1',
    text: 'Senate passes the bipartisan housing supply bill in today’s floor vote',
    rawDescription:
      'This market will resolve to "Yes" if the US Senate passes the bipartisan housing supply bill on the floor before the evening gavel. According to the official Senate Roll Call tally.',
    sector: 'Politics',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1,
    minutesFromNow: 78,
    p: 0.34,
  },
  {
    id: 'q_pol_2',
    text: 'White House announces a new national clean-grid permitting rule',
    rawDescription:
      'Resolves Yes if the White House publishes a formal clean-grid permitting rule announcement today. According to White House press releases.',
    sector: 'Politics',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    minutesFromNow: 145,
    p: 0.22,
  },
  {
    id: 'q_pol_3',
    text: 'House committee advances the federal youth online safety framework',
    rawDescription:
      'This market resolves Yes if the House Energy and Commerce Committee votes to advance the youth online safety bill to the full floor. Based on Congress.gov committee actions.',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -30,
    p: 0.56,
  },
  {
    id: 'q_pol_4',
    text: 'Both chambers agree on a full-year transit funding package before Sunday',
    rawDescription:
      'Will resolve to "Yes" if both the House and Senate pass identical text for the full-year transit funding package before Sunday evening. Verified by Congressional Record.',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -12,
    p: 0.08, // 1 in 12.5 Long shot
  },
  {
    id: 'q_pol_5',
    text: 'Supreme Court grants review on the municipal broadband authority dispute',
    rawDescription:
      'Resolves Yes if the Supreme Court order list grants certiorari in the municipal broadband authority case this week. According to Supreme Court order lists.',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -40,
    p: 0.42,
  },
  {
    id: 'q_pol_6',
    text: 'Governors of at least five states announce a joint high-speed rail compact',
    rawDescription:
      'This market resolves Yes if five or more state governors jointly announce a multi-state high-speed rail compact before Sunday. Based on official governor press offices.',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -6,
    p: 0.04, // 1 in 25 True Prophet eligible!
  },

  // SPORTS (10 across NFL, NBA, MLB, NHL, Soccer, College, Other)
  {
    id: 'q_spt_nba_1',
    text: 'Lakers beat the Celtics in tonight’s marquee matchup',
    rawDescription:
      'This market will resolve to "Yes" if the Los Angeles Lakers win tonight’s regular-season NBA game against the Boston Celtics including overtime. According to official NBA box scores.',
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    hoursFromCutoff: -0.5,
    minutesFromNow: 62,
    p: 0.25, // 1 in 4 => +300
  },
  {
    id: 'q_spt_nba_2',
    text: 'Any NBA player records a 50-point game in tonight’s slate',
    rawDescription:
      'Resolves Yes if any player scores 50 or more official points in a single NBA game completed on tonight’s slate. According to official NBA game logs.',
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    hoursFromCutoff: -0.25,
    minutesFromNow: 118,
    p: 0.09, // 1 in 11 Long shot
  },
  {
    id: 'q_spt_nfl_1',
    text: 'Chiefs win their Sunday game by more than 10 points',
    rawDescription:
      'Will resolve to "Yes" if the Kansas City Chiefs win their Sunday NFL matchup by 11 or more points at the final whistle. According to official NFL gamebooks.',
    sector: 'Sports',
    sub: 'NFL',
    when: 'week',
    hoursFromCutoff: -2,
    p: 0.36,
  },
  {
    id: 'q_spt_nfl_2',
    text: 'An NFL team scores a defensive or special-teams touchdown in the first quarter Sunday',
    rawDescription:
      'Resolves Yes if any NFL game played Sunday features a defensive or special-teams touchdown during the first quarter. Verified by official NFL play-by-play logs.',
    sector: 'Sports',
    sub: 'NFL',
    when: 'week',
    hoursFromCutoff: -4,
    p: 0.05, // 1 in 20 True Prophet eligible!
  },
  {
    id: 'q_spt_mlb_1',
    text: 'Dodgers announce a multi-year free-agent pitching signing this week',
    rawDescription:
      'This market resolves Yes if the Los Angeles Dodgers officially announce a contract of two or more years with a free-agent pitcher before Sunday. According to MLB team announcements.',
    sector: 'Sports',
    sub: 'MLB',
    when: 'week',
    hoursFromCutoff: -20,
    p: 0.28,
  },
  {
    id: 'q_spt_nhl_1',
    text: 'Oilers and Rangers combine for seven or more goals tonight',
    rawDescription:
      'Will resolve to "Yes" if the Edmonton Oilers and New York Rangers score at least 7 combined goals including overtime and shootout winner. According to official NHL game summaries.',
    sector: 'Sports',
    sub: 'NHL',
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.44,
  },
  {
    id: 'q_spt_soc_1',
    text: 'Arsenal keeps a clean sheet in this weekend’s Premier League fixture',
    rawDescription:
      'Resolves Yes if Arsenal finishes this weekend’s Premier League match without conceding a single goal. Verified by Premier League official match stats.',
    sector: 'Sports',
    sub: 'Soccer',
    when: 'week',
    hoursFromCutoff: -14,
    p: 0.48,
  },
  {
    id: 'q_spt_soc_2',
    text: 'A goalkeeper scores or assists a goal in a top-five European league match this week',
    rawDescription:
      'Resolves Yes if any starting or substitute goalkeeper is officially credited with a goal or assist in England, Spain, Germany, Italy, or France’s top division. According to official league match reports.',
    sector: 'Sports',
    sub: 'Soccer',
    when: 'week',
    hoursFromCutoff: -3,
    p: 0.03, // 1 in 33 True Prophet eligible!
  },
  {
    id: 'q_spt_col_1',
    text: 'An unranked college basketball team upsets a top-5 opponent this week',
    rawDescription:
      'Will resolve to "Yes" if an unranked Division I men’s basketball team defeats an AP Top 5 opponent before Sunday evening. Based on NCAA final scores.',
    sector: 'Sports',
    sub: 'College',
    when: 'week',
    hoursFromCutoff: -10,
    p: 0.19,
  },
  {
    id: 'q_spt_oth_1',
    text: 'A first-time winner takes home the PGA weekend tournament trophy',
    rawDescription:
      'Resolves Yes if the official winner of this weekend’s PGA Tour event captures their first-ever PGA Tour title. According to PGA Tour official results.',
    sector: 'Sports',
    sub: 'Other',
    when: 'week',
    hoursFromCutoff: -1,
    p: 0.16,
  },

  // POP CULTURE (5)
  {
    id: 'q_pop_1',
    text: 'Animated family sequel tops the US Friday box office',
    rawDescription:
      'This market will resolve to "Yes" if the animated family sequel finishes #1 in estimated US Friday ticket sales. According to Box Office Mojo weekend estimates.',
    sector: 'Pop Culture',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.75,
    minutesFromNow: 95,
    p: 0.64,
  },
  {
    id: 'q_pop_2',
    text: 'A surprise midnight album drop hits #1 on streaming charts today',
    rawDescription:
      'Resolves Yes if an album released without prior seven-day advance announcement reaches #1 on the US Daily Top Albums chart today. Verified by official streaming chart updates.',
    sector: 'Pop Culture',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.25,
    p: 0.05, // 1 in 20 Today True Prophet eligible!
  },
  {
    id: 'q_pop_3',
    text: 'Netflix’s top English-language TV show holds #1 for a third straight week',
    rawDescription:
      'Will resolve to "Yes" if last week’s #1 English-language Netflix TV series remains #1 on the weekly Top 10 list. According to Netflix Top 10 weekly rankings.',
    sector: 'Pop Culture',
    sub: null,
    when: 'week',
    hoursFromCutoff: -18,
    p: 0.52,
  },
  {
    id: 'q_pop_4',
    text: 'Weekend US box office total clears $130 million across all releases',
    rawDescription:
      'Resolves Yes if total combined US Friday-to-Sunday box office revenue across all tracked theatrical films reaches $130 million or higher. According to Comscore weekend estimates.',
    sector: 'Pop Culture',
    sub: null,
    when: 'week',
    hoursFromCutoff: -2,
    p: 0.31,
  },
  {
    id: 'q_pop_5',
    text: 'A debut indie film lands a 95%+ critics score on opening weekend',
    rawDescription:
      'Resolves Yes if a theatrical debut independent film with at least 40 published reviews holds a 95% or higher critics rating by Sunday evening. Based on Rotten Tomatoes critics consensus.',
    sector: 'Pop Culture',
    sub: null,
    when: 'week',
    hoursFromCutoff: -8,
    p: 0.09, // 1 in 11 Long shot
  },

  // TECH (6)
  {
    id: 'q_tech_1',
    text: 'Apple ships an unscheduled iOS point update before evening',
    rawDescription:
      'This market will resolve to "Yes" if Apple releases a public iOS point or security update to general devices before the timer ends. According to Apple security releases.',
    sector: 'Tech',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1,
    minutesFromNow: 162,
    p: 0.18,
  },
  {
    id: 'q_tech_2',
    text: 'A new open-weight coding model tops the public coding benchmark today',
    rawDescription:
      'Resolves Yes if a newly released open-weight model claims #1 overall on the public software-engineering leaderboard today. Verified by official benchmark leaderboard entries.',
    sector: 'Tech',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.08, // 1 in 12.5 Long shot
  },
  {
    id: 'q_tech_3',
    text: 'Major cloud provider unveils a custom arm-based inference server chip',
    rawDescription:
      'Resolves Yes if AWS, Google Cloud, or Microsoft Azure formally unveils a new custom ARM-based inference processor this week. Based on official company newsrooms.',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -28,
    p: 0.45,
  },
  {
    id: 'q_tech_4',
    text: 'A free productivity app overtakes social apps at #1 on the US App Store',
    rawDescription:
      'Will resolve to "Yes" if a Productivity-category app reaches #1 overall on the US iPhone Free Apps chart at any point this week. According to Apple App Store rankings.',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -16,
    p: 0.24,
  },
  {
    id: 'q_tech_5',
    text: 'Waymo announces expansion of driverless rides to a brand-new US metro',
    rawDescription:
      'Resolves Yes if Waymo announces paid or public rider-only expansion into a US metropolitan area not previously announced. According to Waymo official blog.',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -22,
    p: 0.33,
  },
  {
    id: 'q_tech_6',
    text: 'An open-source browser engine announces native WebGPU 2.0 support this week',
    rawDescription:
      'Resolves Yes if Chromium, Gecko, or WebKit publishes an official release note shipping native WebGPU 2.0 support by Sunday. Verified by official browser engine release notes.',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -5,
    p: 0.04, // 1 in 25 True Prophet eligible!
  },

  // BUSINESS (4)
  {
    id: 'q_biz_1',
    text: 'Weekly US initial jobless claims come in below 215,000',
    rawDescription:
      'This market will resolve to "Yes" if the US Department of Labor reports seasonally adjusted initial jobless claims strictly below 215,000. According to the Department of Labor weekly release.',
    sector: 'Business',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1.5,
    p: 0.58,
  },
  {
    id: 'q_biz_2',
    text: 'Average US 30-year fixed mortgage rate drops below 6.1% this week',
    rawDescription:
      'Resolves Yes if Freddie Mac’s Primary Mortgage Market Survey reports an average 30-year fixed mortgage rate below 6.10% this week. According to Freddie Mac weekly survey.',
    sector: 'Business',
    sub: null,
    when: 'week',
    hoursFromCutoff: -24,
    p: 0.29,
  },
  {
    id: 'q_biz_3',
    text: 'A Fortune 500 retailer announces a major same-day drone delivery partnership',
    rawDescription:
      'Resolves Yes if any Fortune 500 retail chain announces a new multi-city same-day drone delivery rollout before Sunday. Verified by company press releases.',
    sector: 'Business',
    sub: null,
    when: 'week',
    hoursFromCutoff: -15,
    p: 0.1, // 1 in 10 Long shot
  },
  {
    id: 'q_biz_4',
    text: 'US consumer sentiment index beats consensus expectations in Friday’s release',
    rawDescription:
      'Will resolve to "Yes" if the University of Michigan headline Consumer Sentiment reading exceeds the median economist forecast on Friday. According to University of Michigan Surveys of Consumers.',
    sector: 'Business',
    sub: null,
    when: 'week',
    hoursFromCutoff: -36,
    p: 0.47,
  },

  // WORLD (4)
  {
    id: 'q_wld_1',
    text: 'European Central Bank holds its benchmark policy rate unchanged',
    rawDescription:
      'This market resolves Yes if the ECB Governing Council leaves its main deposit facility rate unchanged at today’s policy meeting. According to the European Central Bank policy statement.',
    sector: 'World',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1.25,
    p: 0.72,
  },
  {
    id: 'q_wld_2',
    text: 'Japan’s bullet train network announces a new next-gen test speed milestone',
    rawDescription:
      'Resolves Yes if JR East or JR Central announces a new test-run top speed milestone for next-generation Shinkansen trains this week. According to JR official announcements.',
    sector: 'World',
    sub: null,
    when: 'week',
    hoursFromCutoff: -26,
    p: 0.21,
  },
  {
    id: 'q_wld_3',
    text: 'EU member states finalize the digital travel credential pilot timeline',
    rawDescription:
      'Will resolve to "Yes" if the Council of the European Union publishes a finalized launch timeline for cross-border digital travel credentials. Verified by official EU Council releases.',
    sector: 'World',
    sub: null,
    when: 'week',
    hoursFromCutoff: -18,
    p: 0.54,
  },
  {
    id: 'q_wld_4',
    text: 'UN ocean treaty reaches its next ratification milestone before Sunday',
    rawDescription:
      'Resolves Yes if additional countries deposit instruments of ratification pushing the UN High Seas Treaty past its next milestone count before Sunday. According to UN Treaty Collection.',
    sector: 'World',
    sub: null,
    when: 'week',
    hoursFromCutoff: -6,
    p: 0.08, // 1 in 12.5 Long shot
  },

  // SCIENCE (5)
  {
    id: 'q_sci_1',
    text: 'SpaceX completes today’s orbital launch window on the first attempt',
    rawDescription:
      'This market will resolve to "Yes" if SpaceX lifts off within today’s primary orbital launch window without scrubbing and achieves orbital insertion. According to SpaceX mission webcast.',
    sector: 'Science',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.75,
    minutesFromNow: 130,
    p: 0.66,
  },
  {
    id: 'q_sci_2',
    text: 'NOAA issues a G3 or stronger geomagnetic storm watch today',
    rawDescription:
      'Resolves Yes if the NOAA Space Weather Prediction Center issues an official G3 (Strong) or higher geomagnetic storm watch today. According to NOAA SWPC alerts.',
    sector: 'Science',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.05, // 1 in 20 Today True Prophet eligible!
  },
  {
    id: 'q_sci_3',
    text: 'James Webb Space Telescope team releases a new exoplanet atmosphere study',
    rawDescription:
      'Resolves Yes if NASA, ESA, or STScI publishes a new JWST exoplanet atmospheric spectroscopy press release this week. According to official NASA JWST releases.',
    sector: 'Science',
    sub: null,
    when: 'week',
    hoursFromCutoff: -20,
    p: 0.39,
  },
  {
    id: 'q_sci_4',
    text: 'A US city breaks a daily high-temperature record by more than 4°F this week',
    rawDescription:
      'Will resolve to "Yes" if any major National Weather Service station in the US exceeds its previous daily high-temperature record by more than 4°F this week. According to NWS daily climate reports.',
    sector: 'Science',
    sub: null,
    when: 'week',
    hoursFromCutoff: -8,
    p: 0.61,
  },
  {
    id: 'q_sci_5',
    text: 'Fusion startup publishes a peer-reviewed net-gain plasma confinement milestone',
    rawDescription:
      'Resolves Yes if a private fusion company publishes a peer-reviewed journal paper demonstrating a net-gain plasma confinement milestone before Sunday. Verified by Nature or Science publications.',
    sector: 'Science',
    sub: null,
    when: 'week',
    hoursFromCutoff: -4,
    p: 0.04, // 1 in 25 True Prophet eligible!
  },
];

export function buildSampleQuestions(now: Date = new Date()): QuestionItem[] {
  const dateKey = getCentralDateKey(now);
  let todayCutoffMs = getTodayCutoffUtc(now).getTime();
  // Ensure "today" sample questions are always open (> 3 hours from now) in preview even after 4pm Central
  const minOpenMs = now.getTime() + 4 * 60 * 60 * 1000;
  if (todayCutoffMs < minOpenMs) {
    todayCutoffMs = now.getTime() + 6 * 60 * 60 * 1000;
  }

  let sundayCutoffMs = getSundayCutoffUtc(now).getTime();
  if (sundayCutoffMs < now.getTime() + 24 * 60 * 60 * 1000) {
    sundayCutoffMs = now.getTime() + 72 * 60 * 60 * 1000;
  }

  return SAMPLE_SEEDS.map((seed) => {
    let safeEnd: number;
    if (typeof seed.minutesFromNow === 'number') {
      safeEnd = now.getTime() + seed.minutesFromNow * 60 * 1000;
    } else {
      const baseMs = seed.when === 'today' ? todayCutoffMs : sundayCutoffMs;
      const rawEnd = baseMs + seed.hoursFromCutoff * 60 * 60 * 1000;
      safeEnd = Math.max(rawEnd, now.getTime() + 190 * 60 * 1000);
    }
    return {
      id: seed.id,
      text: seed.text,
      summary: makeSummary(seed.rawDescription),
      sector: seed.sector,
      sub: seed.sub,
      ends: new Date(safeEnd).toISOString(),
      when: seed.when,
      p: seed.p,
      p_frozen: seed.p,
      frozen_date: dateKey,
      outcome: null,
      settled_at: null,
      calls_yes: 0,
      calls_no: 0,
      hidden: false,
      needs_check: true,
      sample: true,
    };
  });
}

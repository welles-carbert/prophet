import { getCentralDateKey, getSundayCutoffUtc, getTodayCutoffUtc } from '../src/lib/rules';
import type { QuestionItem, Sector, SportsSub } from '../src/types/prophet';

interface SampleQuestionSeed {
  id: string;
  text: string;
  sector: Sector;
  sub: SportsSub | null;
  when: 'today' | 'week';
  hoursFromCutoff: number; // negative = before cutoff
  p: number;
}

const SAMPLE_SEEDS: SampleQuestionSeed[] = [
  // POLITICS (6)
  {
    id: 'q_pol_1',
    text: 'Senate passes the bipartisan housing supply bill in today’s floor vote',
    sector: 'Politics',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1,
    p: 0.34,
  },
  {
    id: 'q_pol_2',
    text: 'White House announces a new national clean-grid permitting rule',
    sector: 'Politics',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.22,
  },
  {
    id: 'q_pol_3',
    text: 'House committee advances the federal youth online safety framework',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -30,
    p: 0.56,
  },
  {
    id: 'q_pol_4',
    text: 'Both chambers agree on a full-year transit funding package before Sunday',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -12,
    p: 0.08, // 1 in 12.5 Long shot
  },
  {
    id: 'q_pol_5',
    text: 'Supreme Court grants review on the municipal broadband authority dispute',
    sector: 'Politics',
    sub: null,
    when: 'week',
    hoursFromCutoff: -40,
    p: 0.42,
  },
  {
    id: 'q_pol_6',
    text: 'Governors of at least five states announce a joint high-speed rail compact',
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
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.25, // 1 in 4 => +300
  },
  {
    id: 'q_spt_nba_2',
    text: 'Any NBA player records a 50-point game in tonight’s slate',
    sector: 'Sports',
    sub: 'NBA',
    when: 'today',
    hoursFromCutoff: -0.25,
    p: 0.09, // 1 in 11 Long shot
  },
  {
    id: 'q_spt_nfl_1',
    text: 'Chiefs win their Sunday game by more than 10 points',
    sector: 'Sports',
    sub: 'NFL',
    when: 'week',
    hoursFromCutoff: -2,
    p: 0.36,
  },
  {
    id: 'q_spt_nfl_2',
    text: 'An NFL team scores a defensive or special-teams touchdown in the first quarter Sunday',
    sector: 'Sports',
    sub: 'NFL',
    when: 'week',
    hoursFromCutoff: -4,
    p: 0.05, // 1 in 20 True Prophet eligible!
  },
  {
    id: 'q_spt_mlb_1',
    text: 'Dodgers announce a multi-year free-agent pitching signing this week',
    sector: 'Sports',
    sub: 'MLB',
    when: 'week',
    hoursFromCutoff: -20,
    p: 0.28,
  },
  {
    id: 'q_spt_nhl_1',
    text: 'Oilers and Rangers combine for seven or more goals tonight',
    sector: 'Sports',
    sub: 'NHL',
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.44,
  },
  {
    id: 'q_spt_soc_1',
    text: 'Arsenal keeps a clean sheet in this weekend’s Premier League fixture',
    sector: 'Sports',
    sub: 'Soccer',
    when: 'week',
    hoursFromCutoff: -14,
    p: 0.48,
  },
  {
    id: 'q_spt_soc_2',
    text: 'A goalkeeper scores or assists a goal in a top-five European league match this week',
    sector: 'Sports',
    sub: 'Soccer',
    when: 'week',
    hoursFromCutoff: -3,
    p: 0.03, // 1 in 33 True Prophet eligible!
  },
  {
    id: 'q_spt_col_1',
    text: 'An unranked college basketball team upsets a top-5 opponent this week',
    sector: 'Sports',
    sub: 'College',
    when: 'week',
    hoursFromCutoff: -10,
    p: 0.19,
  },
  {
    id: 'q_spt_oth_1',
    text: 'A first-time winner takes home the PGA weekend tournament trophy',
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
    sector: 'Pop Culture',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.75,
    p: 0.64,
  },
  {
    id: 'q_pop_2',
    text: 'A surprise midnight album drop hits #1 on streaming charts today',
    sector: 'Pop Culture',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.25,
    p: 0.05, // 1 in 20 Today True Prophet eligible!
  },
  {
    id: 'q_pop_3',
    text: 'Netflix’s top English-language TV show holds #1 for a third straight week',
    sector: 'Pop Culture',
    sub: null,
    when: 'week',
    hoursFromCutoff: -18,
    p: 0.52,
  },
  {
    id: 'q_pop_4',
    text: 'Weekend US box office total clears $130 million across all releases',
    sector: 'Pop Culture',
    sub: null,
    when: 'week',
    hoursFromCutoff: -2,
    p: 0.31,
  },
  {
    id: 'q_pop_5',
    text: 'A debut indie film lands a 95%+ critics score on opening weekend',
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
    sector: 'Tech',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1,
    p: 0.18,
  },
  {
    id: 'q_tech_2',
    text: 'A new open-weight coding model tops the public coding benchmark today',
    sector: 'Tech',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.08, // 1 in 12.5 Long shot
  },
  {
    id: 'q_tech_3',
    text: 'Major cloud provider unveils a custom arm-based inference server chip',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -28,
    p: 0.45,
  },
  {
    id: 'q_tech_4',
    text: 'A free productivity app overtakes social apps at #1 on the US App Store',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -16,
    p: 0.24,
  },
  {
    id: 'q_tech_5',
    text: 'Waymo announces expansion of driverless rides to a brand-new US metro',
    sector: 'Tech',
    sub: null,
    when: 'week',
    hoursFromCutoff: -22,
    p: 0.33,
  },
  {
    id: 'q_tech_6',
    text: 'An open-source browser engine announces native WebGPU 2.0 support this week',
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
    sector: 'Business',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1.5,
    p: 0.58,
  },
  {
    id: 'q_biz_2',
    text: 'Average US 30-year fixed mortgage rate drops below 6.1% this week',
    sector: 'Business',
    sub: null,
    when: 'week',
    hoursFromCutoff: -24,
    p: 0.29,
  },
  {
    id: 'q_biz_3',
    text: 'A Fortune 500 retailer announces a major same-day drone delivery partnership',
    sector: 'Business',
    sub: null,
    when: 'week',
    hoursFromCutoff: -15,
    p: 0.1, // 1 in 10 Long shot
  },
  {
    id: 'q_biz_4',
    text: 'US consumer sentiment index beats consensus expectations in Friday’s release',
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
    sector: 'World',
    sub: null,
    when: 'today',
    hoursFromCutoff: -1.25,
    p: 0.72,
  },
  {
    id: 'q_wld_2',
    text: 'Japan’s bullet train network announces a new next-gen test speed milestone',
    sector: 'World',
    sub: null,
    when: 'week',
    hoursFromCutoff: -26,
    p: 0.21,
  },
  {
    id: 'q_wld_3',
    text: 'EU member states finalize the digital travel credential pilot timeline',
    sector: 'World',
    sub: null,
    when: 'week',
    hoursFromCutoff: -18,
    p: 0.54,
  },
  {
    id: 'q_wld_4',
    text: 'UN ocean treaty reaches its next ratification milestone before Sunday',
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
    sector: 'Science',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.75,
    p: 0.66,
  },
  {
    id: 'q_sci_2',
    text: 'NOAA issues a G3 or stronger geomagnetic storm watch today',
    sector: 'Science',
    sub: null,
    when: 'today',
    hoursFromCutoff: -0.5,
    p: 0.05, // 1 in 20 Today True Prophet eligible!
  },
  {
    id: 'q_sci_3',
    text: 'James Webb Space Telescope team releases a new exoplanet atmosphere study',
    sector: 'Science',
    sub: null,
    when: 'week',
    hoursFromCutoff: -20,
    p: 0.39,
  },
  {
    id: 'q_sci_4',
    text: 'A US city breaks a daily high-temperature record by more than 4°F this week',
    sector: 'Science',
    sub: null,
    when: 'week',
    hoursFromCutoff: -8,
    p: 0.61,
  },
  {
    id: 'q_sci_5',
    text: 'Fusion startup publishes a peer-reviewed net-gain plasma confinement milestone',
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
  // Ensure "today" sample questions are always open (> 2 hours from now) in preview even after 4pm Central
  const minOpenMs = now.getTime() + 3 * 60 * 60 * 1000;
  if (todayCutoffMs < minOpenMs) {
    todayCutoffMs = now.getTime() + 6 * 60 * 60 * 1000;
  }

  let sundayCutoffMs = getSundayCutoffUtc(now).getTime();
  if (sundayCutoffMs < now.getTime() + 24 * 60 * 60 * 1000) {
    sundayCutoffMs = now.getTime() + 72 * 60 * 60 * 1000;
  }

  return SAMPLE_SEEDS.map((seed) => {
    const baseMs = seed.when === 'today' ? todayCutoffMs : sundayCutoffMs;
    const rawEnd = baseMs + seed.hoursFromCutoff * 60 * 60 * 1000;
    const safeEnd = Math.max(rawEnd, now.getTime() + 90 * 60 * 1000);
    return {
      id: seed.id,
      text: seed.text,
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
    };
  });
}

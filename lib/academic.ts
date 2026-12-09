export const STATUSES = [
  'remaining',
  'current',
  'completed',
  'failed',
  'dropped',
] as const;
export type Status = (typeof STATUSES)[number];
export type Subject = {
  code: string;
  name: string;
  units: number;
  year: number;
  semester: number;
  prerequisites: string[];
  corequisites: string[];
  offered: number[];
  standing?: { year: number; text: string };
  electiveOptions?: string[];
};
export type Curriculum = {
  name: string;
  source: 'imported' | 'sample';
  program?: string;
  curriculumYear?: number;
  prospectus?: { filename: string; method: 'pdf-text' | 'ocr' | 'mixed' };
  subjects: Subject[];
};
export type Settings = {
  startYear: number;
  startSemester: number;
  maxUnits: number | null;
  startLevel?: number;
  assumeCurrentPass: boolean;
  includeSummer?: boolean;
};
export type Plan = { term: number; codes: string[] }[];
export type RecordData = {
  setupComplete?: boolean;
  profile?: { name: string };
  curriculum: Curriculum;
  statuses: Record<string, Status>;
  plan: Plan;
  settings: Settings;
  standingChecks?: Record<
    string,
    { state: 'confirmed' | 'unmet'; evidence: string }
  >;
  electiveCredits?: Record<
    string,
    { code: string; verified: boolean; evidence: string }
  >;
};
export function standingYear(text: string): number | null {
  const match = text
    .trim()
    .match(
      /^(first|second|third|fourth|fifth|sixth|seventh|eighth|[1-8](?:st|nd|rd|th)?)\s+year\s+standing$/i,
    );
  if (!match) return null;
  const words = [
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'sixth',
    'seventh',
    'eighth',
  ];
  return words.includes(match[1].toLowerCase())
    ? words.indexOf(match[1].toLowerCase()) + 1
    : Number(match[1][0]);
}
export function isSetupComplete(data: RecordData | null): boolean {
  return !!data && data.setupComplete !== false;
}
export const defaultSettings = (curriculum?: Curriculum): Settings => ({
  startYear: new Date().getFullYear(),
  startSemester: curriculum
    ? ([...curriculum.subjects].sort(
        (a, b) => a.year - b.year || a.semester - b.semester,
      )[0]?.semester ?? 1)
    : 1,
  maxUnits: null,
  assumeCurrentPass: true,
  ...(curriculum?.subjects.some(
    (s) => s.semester === 3 || s.offered.includes(3),
  )
    ? { includeSummer: true }
    : {}),
});
export function statusOf(
  statuses: Record<string, Status>,
  code: string,
): Status {
  return statuses[code] ?? 'remaining';
}
export function eligibility(
  subject: Subject,
  completed: Set<string>,
  concurrent = new Set<string>(),
  standingChecks: RecordData['standingChecks'] = {},
) {
  const prerequisites = subject.prerequisites.filter(
    (code) => !completed.has(code),
  );
  const corequisites = subject.corequisites.filter(
    (code) => !completed.has(code) && !concurrent.has(code),
  );
  const standing = !subject.standing
    ? 'confirmed'
    : Object.hasOwn(standingChecks, subject.code)
      ? standingChecks[subject.code].state
      : 'unverified';
  const blocked =
    prerequisites.length > 0 || corequisites.length > 0 || standing === 'unmet';
  return {
    eligible: !blocked && standing === 'confirmed',
    state: blocked
      ? ('blocked' as const)
      : standing === 'unverified'
        ? ('conditional' as const)
        : ('eligible' as const),
    standing,
    prerequisites,
    corequisites,
  };
}
export function completedCodes(statuses: Record<string, Status>) {
  return new Set(
    Object.keys(statuses).filter((code) => statuses[code] === 'completed'),
  );
}
export function academicState(
  subject: Subject,
  statuses: Record<string, Status>,
  standingChecks: RecordData['standingChecks'] = {},
) {
  const status = statusOf(statuses, subject.code);
  if (status === 'completed' || status === 'current') return status;
  return eligibility(
    subject,
    completedCodes(statuses),
    new Set(),
    standingChecks,
  ).state;
}
export function summary(data: RecordData) {
  const subjects = data.curriculum.subjects;
  const completed = subjects.filter(
    (s) => statusOf(data.statuses, s.code) === 'completed',
  );
  const current = subjects.filter(
    (s) => statusOf(data.statuses, s.code) === 'current',
  );
  const eligible = subjects.filter(
    (s) => academicState(s, data.statuses, data.standingChecks) === 'eligible',
  );
  const blocked = subjects.filter(
    (s) => academicState(s, data.statuses, data.standingChecks) === 'blocked',
  );
  const totalUnits = subjects.reduce((n, s) => n + s.units, 0);
  const completedUnits = completed.reduce((n, s) => n + s.units, 0);
  return {
    completed,
    current,
    eligible,
    blocked,
    conditional: subjects.filter(
      (s) =>
        academicState(s, data.statuses, data.standingChecks) === 'conditional',
    ),
    totalUnits,
    completedUnits,
    remaining: subjects.length - completed.length,
    remainingUnits: totalUnits - completedUnits,
    progress: totalUnits
      ? Math.round((completedUnits / totalUnits) * 100)
      : subjects.length
        ? Math.round((completed.length / subjects.length) * 100)
        : 0,
  };
}
export function descendants(subjects: Subject[], code: string): string[] {
  const found = new Set<string>();
  const visit = (parent: string) => {
    for (const s of subjects)
      if (s.prerequisites.includes(parent) && !found.has(s.code)) {
        found.add(s.code);
        visit(s.code);
      }
  };
  visit(code);
  return [...found].filter((c) => c !== code);
}
export function prerequisiteChain(subjects: Subject[], code: string): string[] {
  const found = new Set<string>();
  const visit = (c: string) => {
    for (const p of subjects.find((s) => s.code === c)?.prerequisites ?? [])
      if (!found.has(p)) {
        found.add(p);
        visit(p);
      }
  };
  visit(code);
  return [...found];
}
export function termInfo(settings: Settings, offset: number) {
  const index = settings.startSemester - 1 + offset;
  const periods = settings.includeSummer ? 3 : 2;
  return {
    year: settings.startYear + Math.floor(index / periods),
    semester: (index % periods) + 1,
  };
}
export function termLabel(settings: Settings, offset: number) {
  const t = termInfo(settings, offset);
  if (t.semester === 3) return `Summer ${t.year}-${t.year + 1}`;
  return `${t.semester === 1 ? '1st' : '2nd'} Semester ${t.year}–${t.year + 1}`;
}
export const periodLabel = (semester: number) =>
  semester === 3 ? 'Summer' : 'Semester ' + semester;
// Curriculum position is a planning anchor, never an official standing decision.
export function planningStartLevel(data: RecordData): number {
  if (data.settings.startLevel !== undefined) return data.settings.startLevel;
  const current = data.curriculum.subjects.filter(
    (s) => data.statuses[s.code] === 'current',
  );
  if (current.length) {
    const latest = [...current].sort(
      (a, b) => b.year - a.year || b.semester - a.semester,
    )[0];
    return (
      latest.year + (data.settings.startSemester <= latest.semester ? 1 : 0)
    );
  }
  const pending = data.curriculum.subjects.filter(
    (s) => !futureCompleted(data).has(s.code),
  );
  const regular = pending.filter(
    (s) => !['failed', 'dropped'].includes(statusOf(data.statuses, s.code)),
  );
  return Math.min(
    ...(regular.length ? regular : pending).map((s) => s.year),
    Math.max(...data.curriculum.subjects.map((s) => s.year)),
  );
}
export function prescribedPosition(data: RecordData, offset: number) {
  const periods = data.settings.includeSummer ? 3 : 2;
  const index = data.settings.startSemester - 1 + offset;
  return {
    year: planningStartLevel(data) + Math.floor(index / periods),
    semester: (index % periods) + 1,
  };
}
export function planningLoad(data: RecordData, offset: number): number {
  if (data.settings.maxUnits !== null) return data.settings.maxUnits;
  const position = prescribedPosition(data, offset);
  const matching = data.curriculum.subjects.filter(
    (s) => s.semester === position.semester,
  );
  const exact = matching.filter((s) => s.year === position.year);
  // Retakes reuse the most recent preceding prescribed load for that term type.
  const lastYear = Math.max(
    ...matching.filter((s) => s.year < position.year).map((s) => s.year),
  );
  return (
    exact.length ? exact : matching.filter((s) => s.year === lastYear)
  ).reduce((units, s) => units + s.units, 0);
}
function beforePrescribedTerm(
  data: RecordData,
  subject: Subject,
  offset: number,
) {
  const position = prescribedPosition(data, offset);
  return (
    subject.year > position.year ||
    (subject.year === position.year && subject.semester > position.semester)
  );
}
function isBacklogSubject(
  data: RecordData,
  subject: Subject,
  completed: Set<string>,
  term: number,
): boolean {
  const position = prescribedPosition(data, term);
  return (
    !completed.has(subject.code) &&
    (['failed', 'dropped'].includes(statusOf(data.statuses, subject.code)) ||
      subject.year < position.year ||
      (subject.year === position.year && subject.semester < position.semester))
  );
}
function hasBacklog(
  data: RecordData,
  completed: Set<string>,
  term: number,
): boolean {
  return data.curriculum.subjects.some((s) =>
    isBacklogSubject(data, s, completed, term),
  );
}
export function prescribedGraduation(data: RecordData): number {
  const periods = data.settings.includeSummer ? 3 : 2;
  const start =
    (planningStartLevel(data) - 1) * periods + data.settings.startSemester - 1;
  return Math.max(
    -1,
    ...data.curriculum.subjects.map(
      (s) => (s.year - 1) * periods + s.semester - 1 - start,
    ),
  );
}
export type PlanEntry = {
  code: string;
  reasons: string[];
  eligible: boolean;
  conditions?: string[];
  availabilityWarnings?: string[];
};
export type TermEvaluation = {
  term: number;
  units: number;
  entries: PlanEntry[];
  completedCodes: string[];
  completedUnits: number;
  remainingUnits: number;
  progress: number;
  actualCompletedUnits: number;
  projectedCompletedUnits: number;
  capacity: number;
  explanations: string[];
};
export function futureCompleted(data: RecordData) {
  const completed = completedCodes(data.statuses);
  if (data.settings.assumeCurrentPass)
    for (const [code, status] of Object.entries(data.statuses))
      if (status === 'current') completed.add(code);
  return completed;
}
export function subjectLabel(subjects: Subject[], code: string) {
  const subject = subjects.find((s) => s.code === code);
  return subject ? `${code} – ${subject.name}` : code;
}
export function evaluatePlan(data: RecordData, plan = data.plan) {
  const completed = futureCompleted(data),
    used = new Set<string>();
  const subjects = data.curriculum.subjects,
    byCode = new Map(subjects.map((s) => [s.code, s]));
  const totalUnits = subjects.reduce((n, s) => n + s.units, 0);
  const terms: TermEvaluation[] = [];
  const warnings: string[] = [];
  const availabilityWarnings: string[] = [];
  const actualCompletedUnits = summary(data).completedUnits;
  const conditionalCodes = new Set<string>(
    subjects
      .filter(
        (s) =>
          data.settings.assumeCurrentPass &&
          data.statuses[s.code] === 'current' &&
          s.standing &&
          !data.standingChecks?.[s.code],
      )
      .map((s) => s.code),
  );
  for (const term of [...plan].sort((a, b) => a.term - b.term)) {
    const priorCompleted = new Set(completed);
    const irregular = hasBacklog(data, priorCompleted, term.term);
    const units = term.codes.reduce(
      (n, c) => n + (byCode.get(c)?.units ?? 0),
      0,
    );
    const limit = planningLoad(data, term.term);
    const overLimit = units > limit;
    const entries: PlanEntry[] = term.codes.map((code) => {
      const s = byCode.get(code),
        reasons: string[] = [];
      if (!s) reasons.push('Unknown subject.');
      else {
        if (used.has(code)) reasons.push('Subject is planned more than once.');
        if (completed.has(code) && !used.has(code))
          reasons.push('Subject is already completed or assumed passed.');
        if (
          statusOf(data.statuses, code) === 'current' &&
          !data.settings.assumeCurrentPass
        )
          reasons.push(
            'Resolve the current subject outcome before planning a retake.',
          );
        const missing = s.prerequisites.filter((p) => !completed.has(p));
        if (missing.length)
          reasons.push(`Missing prerequisite: ${missing.join(', ')}`);
        if (s.standing && data.standingChecks?.[code]?.state === 'unmet')
          reasons.push('Standing requirement unmet: ' + s.standing.text);

        if (overLimit)
          reasons.push(
            `Term ${term.term + 1} exceeds the ${data.settings.maxUnits === null ? 'prescribed' : 'personal'} load of ${limit} units (${units}).`,
          );
      }
      used.add(code);
      const availability =
        s && s.semester !== termInfo(data.settings, term.term).semester
          ? ['Alternative-term placement: verify actual availability with USC.']
          : [];
      for (const warning of availability)
        availabilityWarnings.push(code + ': ' + warning);
      return {
        code,
        reasons,
        eligible: reasons.length === 0,
        availabilityWarnings: availability,
      };
    });
    // Eliminate invalid concurrent subjects to a fixed point: an unavailable
    // corequisite must never unlock its partner or later prerequisite chains.
    let changed = true;
    while (changed) {
      changed = false;
      const concurrent = new Set(
        entries.filter((e) => e.eligible).map((e) => e.code),
      );
      for (const entry of entries)
        if (entry.eligible) {
          const missing = byCode
            .get(entry.code)!
            .corequisites.filter(
              (c) => !completed.has(c) && !concurrent.has(c),
            );
          if (missing.length) {
            entry.reasons.push(`Corequisite needed: ${missing.join(', ')}`);
            entry.eligible = false;
            changed = true;
          }
        }
    }
    // Conditional passes may support a draft pathway, never verified eligibility.
    const conditions = new Map<string, string[]>();
    for (const entry of entries) {
      const subject = byCode.get(entry.code);
      if (
        entry.eligible &&
        subject?.standing &&
        !data.standingChecks?.[entry.code]
      )
        conditions.set(entry.code, ['Verify ' + subject.standing.text]);
    }
    let conditionalChanged = true;
    while (conditionalChanged) {
      conditionalChanged = false;
      for (const entry of entries) {
        const subject = byCode.get(entry.code);
        if (
          entry.eligible &&
          subject &&
          !conditions.has(entry.code) &&
          [...subject.prerequisites, ...subject.corequisites].some(
            (c) => conditionalCodes.has(c) || conditions.has(c),
          )
        ) {
          conditions.set(entry.code, [
            'Depends on a subject with unverified standing',
          ]);
          conditionalChanged = true;
        }
      }
    }
    for (const entry of entries) {
      const pending = conditions.get(entry.code);
      if (pending) {
        (entry as PlanEntry).conditions = pending;
        conditionalCodes.add(entry.code);
      }
      if (entry.eligible) completed.add(entry.code);
      for (const reason of entry.reasons)
        warnings.push(`${entry.code}: ${reason}`);
    }
    const completedUnits = subjects
      .filter((s) => completed.has(s.code))
      .reduce((n, s) => n + s.units, 0);
    const explanations: string[] = [];
    if (units < limit || !term.codes.length) {
      const remaining = subjects.filter((s) => !completed.has(s.code));
      if (!remaining.length)
        explanations.push(
          'All remaining subjects are projected complete; no additional units are needed.',
        );
      else if (!limit)
        explanations.push(
          'No prescribed capacity for this period. Configure a personal limit only if appropriate.',
        );
      else {
        const blocked = remaining.filter(
          (s) => !s.prerequisites.every((c) => priorCompleted.has(c)),
        );
        if (blocked.length)
          explanations.push(
            'Earlier prerequisite passes are still needed: ' +
              blocked.map((s) => s.code).join(', ') +
              '.',
          );
        if (
          remaining.some(
            (s) =>
              s.standing && data.standingChecks?.[s.code]?.state === 'unmet',
          )
        )
          explanations.push(
            'Confirmed-unmet standing requirements block some remaining subjects.',
          );
        if (
          remaining.some(
            (s) =>
              data.statuses[s.code] === 'current' &&
              !data.settings.assumeCurrentPass,
          )
        )
          explanations.push(
            'Resolve current subject outcomes before planning their completion or retakes.',
          );
        const fitting = remaining
          .filter((s) => !beforePrescribedTerm(data, s, term.term) || irregular)
          .filter(
            (s) =>
              s.prerequisites.every((c) => priorCompleted.has(c)) &&
              !(
                s.standing && data.standingChecks?.[s.code]?.state === 'unmet'
              ) &&
              data.statuses[s.code] !== 'current',
          );
        if (
          fitting.some((s) => {
            const bundle = new Set<string>();
            const collect = (code: string) => {
              if (completed.has(code) || bundle.has(code)) return;
              bundle.add(code);
              for (const co of byCode.get(code)?.corequisites ?? [])
                collect(co);
            };
            collect(s.code);
            return (
              [...bundle].reduce(
                (sum, code) => sum + (byCode.get(code)?.units ?? 0),
                0,
              ) >
              limit - units
            );
          })
        )
          explanations.push(
            'Remaining subjects or corequisite bundles do not fit the unused ' +
              Math.max(0, limit - units) +
              ' units.',
          );
        if (
          !irregular &&
          remaining.some((s) => beforePrescribedTerm(data, s, term.term))
        )
          explanations.push(
            'Later prescribed subjects remain in their curriculum sequence.',
          );
        if (
          fitting.some(
            (s) =>
              s.units <= limit - units &&
              eligibility(s, priorCompleted, new Set(), data.standingChecks)
                .state !== 'blocked',
          )
        )
          explanations.push(
            'Eligible subjects remain unplanned or placed in later terms; review their saved placements.',
          );
        if (!explanations.length)
          explanations.push(
            'Review concurrent corequisite bundles and later saved placements for the remaining subjects.',
          );
      }
    }
    terms.push({
      actualCompletedUnits,
      projectedCompletedUnits: completedUnits,
      capacity: limit,
      explanations,
      term: term.term,
      units,
      entries,
      completedCodes: [...completed],
      completedUnits,
      remainingUnits: totalUnits - completedUnits,
      progress: totalUnits
        ? Math.round((completedUnits / totalUnits) * 100)
        : Math.round((completed.size / subjects.length) * 100),
    });
  }
  const unresolved = subjects
    .filter((s) => !completed.has(s.code))
    .map((s) => s.code);
  return {
    terms,
    warnings,
    availabilityWarnings,
    conditional: [...conditionalCodes],
    unresolved,
    graduation:
      warnings.length || unresolved.length
        ? null
        : terms.length
          ? terms.at(-1)!.term
          : -1,
  };
}
export function planWarnings(data: RecordData, plan = data.plan) {
  return evaluatePlan(data, plan).warnings;
}
export function movePlannedSubject(
  plan: Plan,
  code: string,
  term: number | null,
): Plan {
  const result = plan.map((t) => ({
    ...t,
    codes: t.codes.filter((c) => c !== code),
  }));
  if (term !== null) {
    const target = result.find((t) => t.term === term);
    if (target) target.codes.push(code);
    else result.push({ term, codes: [code] });
  }
  return result.filter((t) => t.codes.length).sort((a, b) => a.term - b.term);
}
export function candidateEligibility(
  data: RecordData,
  code: string,
  term: number,
) {
  const trial = movePlannedSubject(data.plan, code, term);
  return (
    evaluatePlan(data, trial)
      .terms.find((t) => t.term === term)
      ?.entries.find((e) => e.code === code) ?? {
      code,
      eligible: false,
      reasons: ['Choose a valid subject and term.'],
      conditions: [],
      availabilityWarnings: [],
    }
  );
}
export function matchesSubject(
  subject: Subject,
  statuses: Record<string, Status>,
  search: string,
  filter: string,
  standingChecks: RecordData['standingChecks'] = {},
) {
  return (
    (subject.code + ' ' + subject.name)
      .toLowerCase()
      .includes(search.trim().toLowerCase()) &&
    (filter === 'all' ||
      (filter === 'remaining'
        ? statusOf(statuses, subject.code) !== 'completed'
        : academicState(subject, statuses, standingChecks) === filter))
  );
}
export function prerequisiteEdges(subjects: Subject[], root: string) {
  const chain = new Set([root, ...descendants(subjects, root)]);
  return subjects.flatMap((s) =>
    s.prerequisites
      .filter((p) => chain.has(p) && chain.has(s.code))
      .map((p) => ({ from: p, to: s.code })),
  );
}
export function forecast(
  data: RecordData,
  notBefore: Record<string, number> = {},
  pinned: Record<string, number> = {},
) {
  const subjects = data.curriculum.subjects;
  const completed = completedCodes(data.statuses);
  if (data.settings.assumeCurrentPass)
    for (const [c, s] of Object.entries(data.statuses))
      if (s === 'current') completed.add(c);
  const plan: Plan = [];
  const byCode = new Map(subjects.map((s) => [s.code, s]));
  const impact = new Map(
    subjects.map((s) => [s.code, descendants(subjects, s.code).length]),
  );
  const ordered = [...subjects].sort(
    (a, b) =>
      a.year - b.year ||
      a.semester - b.semester ||
      impact.get(b.code)! - impact.get(a.code)! ||
      a.code.localeCompare(b.code),
  );
  for (let term = 0; term < 24 && completed.size < subjects.length; term++) {
    const chosen = new Set<string>();
    let units = 0;
    const irregular = hasBacklog(data, completed, term);
    const candidates = [...ordered].sort(
      (a, b) =>
        Number(pinned[b.code] === term) - Number(pinned[a.code] === term) ||
        (irregular
          ? Number(isBacklogSubject(data, b, completed, term)) -
              Number(isBacklogSubject(data, a, completed, term)) ||
            impact.get(b.code)! - impact.get(a.code)!
          : 0),
    );
    for (const s of candidates) {
      if (completed.has(s.code) || chosen.has(s.code)) continue;
      const bundle = new Set<string>();
      let invalid = false;
      const collect = (c: string) => {
        if (completed.has(c) || chosen.has(c) || bundle.has(c)) return;
        const sub = byCode.get(c);
        if (!sub) {
          invalid = true;
          return;
        }
        bundle.add(c);
        for (const co of sub.corequisites) collect(co);
      };
      collect(s.code);
      const bundleSubjects = [...bundle].map((c) => byCode.get(c)!);
      const cost = bundleSubjects.reduce((n, s) => n + s.units, 0);
      if (invalid || units + cost > planningLoad(data, term)) continue;
      if (
        bundleSubjects.some(
          (s) =>
            statusOf(data.statuses, s.code) === 'current' ||
            (!irregular &&
              pinned[s.code] === undefined &&
              beforePrescribedTerm(data, s, term)) ||
            (notBefore[s.code] ?? 0) > term ||
            (pinned[s.code] !== undefined && pinned[s.code] !== term) ||
            (s.standing && data.standingChecks?.[s.code]?.state === 'unmet') ||
            !s.prerequisites.every((p) => completed.has(p)),
        )
      )
        continue;
      for (const c of bundle) chosen.add(c);
      units += cost;
    }
    plan.push({ term, codes: [...chosen] });
    for (const c of chosen) completed.add(c);
  }
  while (plan.length && !plan.at(-1)!.codes.length) plan.pop();
  const unresolved = subjects
    .filter((s) => !completed.has(s.code))
    .map((s) => s.code);
  const evaluation = evaluatePlan(data, plan);
  return {
    plan,
    prescribedGraduation: prescribedGraduation(data),
    availabilityWarnings: evaluation.availabilityWarnings,
    termDetails: evaluation.terms,
    conditional: evaluation.conditional,
    unresolved,
    graduation: unresolved.length ? null : plan.length ? plan.at(-1)!.term : -1,
  };
}
function projectionRecord(data: RecordData): RecordData {
  return {
    ...data,
    standingChecks: Object.fromEntries(
      Object.entries(data.standingChecks ?? {}).filter(
        ([, check]) => check.state === 'confirmed',
      ),
    ),
  };
}
export function projectPath(data: RecordData) {
  const pinned = Object.fromEntries(
    data.plan.flatMap((t) => t.codes.map((c) => [c, t.term])),
  );
  const projected = projectionRecord(data);
  const result = forecast(projected, {}, pinned);
  const warnings = planWarnings(data);
  const projectionWarnings = planWarnings(projected);
  return {
    ...result,
    warnings,
    graduation: projectionWarnings.length ? null : result.graduation,
  };
}
export function graduationLabel(data: RecordData, graduation: number | null) {
  if (graduation === null) return 'Unresolved';
  if (graduation === -1)
    return summary(data).remaining === 0
      ? 'Curriculum complete'
      : 'After current subjects pass';
  return termLabel(data.settings, graduation);
}
export type Scenario = {
  code: string;
  action: 'fail' | 'pass' | 'delay' | 'move' | 'add' | 'remove';
  term: number;
};
export function simulate(data: RecordData, scenario: Scenario) {
  if (
    !Number.isInteger(scenario.term) ||
    scenario.term < 0 ||
    scenario.term > 23
  )
    throw new Error('Choose a future term from 1 to 24.');
  const copy: RecordData = structuredClone(data);
  // A hypothetical grade change must not move the student's planning anchor.
  copy.settings.startLevel = planningStartLevel(data);
  const subject = copy.curriculum.subjects.find(
    (s) => s.code === scenario.code,
  );
  if (!subject) throw new Error('Choose a subject.');
  if (
    !['fail', 'pass', 'delay', 'move', 'add', 'remove'].includes(
      scenario.action,
    )
  )
    throw new Error('Choose a supported scenario.');
  if (statusOf(copy.statuses, scenario.code) === 'completed')
    throw new Error('Choose an unfinished subject.');
  if (
    scenario.action === 'pass' &&
    statusOf(copy.statuses, scenario.code) !== 'current'
  )
    throw new Error(
      'Only a current subject can be marked passed in this scenario.',
    );
  if (
    scenario.action === 'add' &&
    (statusOf(copy.statuses, scenario.code) === 'current' ||
      copy.plan.some((t) => t.codes.includes(scenario.code)))
  )
    throw new Error('Choose an unplanned subject.');
  const affected = descendants(copy.curriculum.subjects, scenario.code);
  if (scenario.action === 'pass') copy.statuses[scenario.code] = 'completed';
  else if (scenario.action === 'fail') copy.statuses[scenario.code] = 'failed';
  else if (scenario.action === 'delay' || scenario.action === 'move')
    copy.statuses[scenario.code] = 'remaining';
  const delays: Record<string, number> = {},
    pinned: Record<string, number> = {};
  if (
    scenario.action === 'fail' &&
    statusOf(data.statuses, scenario.code) !== 'current'
  ) {
    const attempt = projectPath(data).plan.find((t) =>
      t.codes.includes(scenario.code),
    )?.term;
    if (attempt !== undefined) delays[scenario.code] = attempt + 1;
  }
  // Keep unaffected saved placements. Recompute the changed chain rather than
  // retaining impossible downstream dates after a failed/delayed prerequisite.
  for (const t of copy.plan)
    for (const c of t.codes)
      if (
        c !== scenario.code &&
        !affected.includes(c) &&
        !futureCompleted(copy).has(c)
      )
        pinned[c] = t.term;
  if (scenario.action === 'delay') delays[scenario.code] = scenario.term;
  if (scenario.action === 'move' || scenario.action === 'add')
    pinned[scenario.code] = scenario.term;
  if (scenario.action === 'remove') {
    const original =
      data.plan.find((t) => t.codes.includes(scenario.code))?.term ??
      projectPath(data).plan.find((t) => t.codes.includes(scenario.code))?.term;
    if (original === undefined)
      throw new Error('Choose a subject in the current path.');
    // Removing a requirement from a semester does not waive it. Find its next
    // feasible offering strictly after the removed placement.
    delays[scenario.code] = original + 1;
  }
  const result = forecast(projectionRecord(copy), delays, pinned);
  copy.plan = result.plan;
  return { data: copy, summary: summary(copy), forecast: result, affected };
}

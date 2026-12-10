'use client';
import { memo, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  BookOpen,
  ListChecks,
  Search,
  ArrowUpRight,
  LockKeyhole,
  Play,
  WandSparkles,
  Plus,
  Trash2,
  Save,
  FlaskConical,
  ArrowRight,
  TriangleAlert,
  ArrowLeft,
  RefreshCw,
  Sun,
  Check,
  Layers,
  Pencil,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableCaption,
} from '@/components/ui/table';
import {
  forecast,
  planningLoad,
  planningStartLevel,
  projectPath,
  graduationLabel,
  evaluatePlan,
  candidateEligibility,
  movePlannedSubject,
  termLabel,
  termInfo,
  simulate,
  summary,
  statusOf,
  prerequisiteEdges,
  subjectLabel,
  type RecordData,
  type Plan,
  type Scenario,
} from '@/lib/academic';
import { validateRecord } from '@/lib/import';
import { Artwork, ProgramSummary } from './overview';
import {
  Choice,
  Notice,
  AvailabilityNotice,
  TermNavigation,
  Blank,
  Pill,
  CourseCode,
  useUnsavedChanges,
} from './shared';

export function Planner({
  data,
  stats,
  save,
  busy,
  openSimulator,
}: {
  data: RecordData;
  stats: ReturnType<typeof summary>;
  save: (d: RecordData) => Promise<boolean>;
  busy: boolean;
  openSimulator: () => void;
}) {
  const [tab, setTab] = useState<'plan' | 'build' | 'schedule'>('plan');
  const termRail = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<RecordData>(() => structuredClone(data)),
    [error, setError] = useState(''),
    [termCount, setTermCount] = useState(
      Math.max(1, ...data.plan.map((t) => t.term + 1)),
    ),
    [activeTerm, setActiveTerm] = useState(0),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all');
  useUnsavedChanges(JSON.stringify(draft) !== JSON.stringify(data));
  const evaluation = useMemo(() => evaluatePlan(draft), [draft]);
  const projection = useMemo(() => projectPath(draft), [draft]);
  const used = useMemo(
    () => new Set(draft.plan.flatMap((t) => t.codes)),
    [draft.plan],
  );
  const eligibilityResults = useMemo(
    () =>
      draft.curriculum.subjects
        .filter(
          (s) =>
            !['completed', 'current'].includes(
              statusOf(draft.statuses, s.code),
            ) && !used.has(s.code),
        )
        .map((s) => ({
          s,
          result: candidateEligibility(draft, s.code, activeTerm),
        })),
    [draft, used, activeTerm],
  );
  const query = search.trim().toLowerCase();
  const candidates = eligibilityResults.filter(
    ({ s, result }) =>
      (
        filter === 'all' ||
        (filter === 'eligible' &&
          result.eligible &&
          !result.conditions?.length) ||
        (filter === 'conditional' &&
          ((result.eligible && !!result.conditions?.length) ||
            (result.reasons.length > 0 &&
              result.reasons.every((r) => r.startsWith('Corequisite')))))
      ) &&
      (s.code + ' ' + s.name).toLowerCase().includes(query),
  );
  const activeProgress = useMemo(
    () =>
      evaluation.terms.find((t) => t.term === activeTerm) ??
      evaluatePlan(draft, [
        ...draft.plan.filter((t) => t.term < activeTerm),
        { term: activeTerm, codes: [] },
      ]).terms.at(-1)!,
    [activeTerm, draft, evaluation.terms],
  );
  function changePlan(plan: Plan) {
    setDraft((d) => ({ ...d, plan }));
  }
  function generate() {
    const suggested = forecast(draft);
    changePlan(suggested.plan);
    setTermCount(Math.max(1, ...suggested.plan.map((term) => term.term + 1)));
    setActiveTerm(0);
    setError('');
  }
  async function commit() {
    setError('');
    try {
      const valid = validateRecord(draft);
      if (evaluatePlan(valid).warnings.length)
        throw new Error('Resolve plan conflicts before saving.');
      await save(valid);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid planning settings.');
    }
  }
  const planned =
    draft.plan.find((term) => term.term === activeTerm)?.codes ?? [];
  const terms = Array.from({ length: termCount }, (_, term) => {
    const termPlan = evaluation.terms.find((item) => item.term === term);
    return {
      term,
      label: termLabel(draft.settings, term),
      units: termPlan?.units ?? 0,
      subjectCount: termPlan?.entries.length ?? 0,
    };
  });
  const selectTerm = (term: number) => {
    setActiveTerm(term);
    termRail.current
      ?.querySelectorAll('button')
      [term]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return (
    <div className="reference-stack planner-workspace">
      {tab !== 'schedule' && (
        <div className="planner-actions">
          <Button variant="outline" onClick={generate} disabled={busy}>
            <WandSparkles /> Suggest Plan
          </Button>
          <Button
            onClick={() => void commit()}
            disabled={busy || evaluation.warnings.length > 0}
          >
            <Save /> {busy ? 'Saving…' : 'Save Plan'}
          </Button>
        </div>
      )}
      {error && <Notice tone="warning">{error}</Notice>}
      <ProgramSummary data={data} stats={stats} completed />
      <div className="planner-tabs">
        <fieldset className="view-switch" aria-label="Planner view">
          <button aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
            <ListChecks aria-hidden="true" /> Academic Plan
          </button>
          <button
            aria-pressed={tab === 'build'}
            onClick={() => setTab('build')}
          >
            <Play aria-hidden="true" /> Plan &amp; Simulate
          </button>
          <button
            aria-pressed={tab === 'schedule'}
            onClick={() => setTab('schedule')}
          >
            <CalendarDays aria-hidden="true" /> My Schedule
          </button>
        </fieldset>
        <Button variant="outline" onClick={openSimulator}>
          <FlaskConical /> Prospectus Simulator <ArrowUpRight />
        </Button>
      </div>
      {tab === 'schedule' ? (
        <section className="reference-panel">
          <Blank title="No class schedule available">
            Class days and times aren’t available in AcadPath. Confirm your
            sections in USC ISMIS.
          </Blank>
        </section>
      ) : (
        <>
          <div className="planner-term-strip">
            {termCount > 1 && (
              <Button
                variant="outline"
                size="icon"
                disabled={activeTerm === 0}
                aria-label="Previous semester"
                onClick={() => selectTerm(activeTerm - 1)}
              >
                <ChevronLeft />
              </Button>
            )}
            <div ref={termRail} className="planner-term-rail">
              <TermNavigation
                label="Planned semesters"
                activeTerm={activeTerm}
                onSelect={selectTerm}
                terms={terms}
              />
            </div>
            {termCount > 1 && (
              <Button
                variant="outline"
                size="icon"
                disabled={activeTerm === termCount - 1}
                aria-label="Next semester"
                onClick={() => selectTerm(activeTerm + 1)}
              >
                <ChevronRight />
              </Button>
            )}
            {termCount < 24 && (
              <Button
                variant="outline"
                className="planner-add-term"
                onClick={() => {
                  setActiveTerm(termCount);
                  setTermCount((count) => count + 1);
                }}
              >
                <Plus /> Add future semester
              </Button>
            )}
          </div>
          <div
            className={
              tab === 'build'
                ? 'planning-layout planner-builder'
                : 'planner-plan-layout'
            }
          >
            <section className="reference-panel planner-term-table-panel">
              <header className="section-heading">
                <div className="planner-selected-title">
                  <span className="planner-term-icon">
                    <CalendarDays aria-hidden="true" />
                  </span>
                  <div>
                    <h2>{termLabel(draft.settings, activeTerm)}</h2>
                    <p className="muted">
                      Your planned subjects for this semester.
                    </p>
                  </div>
                </div>
                <div className="planner-term-counts">
                  <span className="pill eligible">
                    {planned.length} subjects
                  </span>
                  <span className="pill eligible">
                    {activeProgress.units} units
                  </span>
                </div>
              </header>
              {planned.length ? (
                <Table className="reference-table planner-subject-table">
                  <TableHeader>
                    <TableRow>
                      {[
                        'Code',
                        'Subject',
                        'Units',
                        'Prerequisites',
                        'Status',
                        'Manage',
                      ].map((label) => (
                        <TableHead key={label}>{label}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {planned.map((code) => {
                      const subject = draft.curriculum.subjects.find(
                        (item) => item.code === code,
                      )!;
                      const entry = activeProgress.entries.find(
                        (item) => item.code === code,
                      );
                      return (
                        <TableRow key={code}>
                          <TableCell>
                            <CourseCode code={code} />
                          </TableCell>
                          <TableCell>{subject.name}</TableCell>
                          <TableCell>{subject.units}</TableCell>
                          <TableCell>
                            {subject.prerequisites.join(', ') || 'None'}
                            {subject.corequisites.length > 0 && (
                              <small className="muted block">
                                Corequisites · {subject.corequisites.join(', ')}
                              </small>
                            )}
                          </TableCell>
                          <TableCell>
                            <Pill
                              status={
                                entry?.reasons.length
                                  ? 'blocked'
                                  : entry?.conditions?.length
                                    ? 'conditional'
                                    : 'Planned'
                              }
                            />
                            {[
                              ...(entry?.conditions ?? []),
                              ...(entry?.availabilityWarnings ?? []),
                              ...(entry?.reasons ?? []),
                            ].map((reason) => (
                              <small
                                className="candidate-reason block"
                                key={reason}
                              >
                                {reason}
                              </small>
                            ))}
                          </TableCell>
                          <TableCell>
                            <div className="subject-actions">
                              {termCount > 1 && (
                                <Choice
                                  label={'Move ' + code + ' to term'}
                                  value={String(activeTerm)}
                                  onChange={(value) =>
                                    changePlan(
                                      movePlannedSubject(
                                        draft.plan,
                                        code,
                                        Number(value),
                                      ),
                                    )
                                  }
                                  options={terms.map((term) => ({
                                    value: String(term.term),
                                    label: 'Term ' + (term.term + 1),
                                  }))}
                                />
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={'Remove ' + code}
                                onClick={() =>
                                  changePlan(
                                    movePlannedSubject(draft.plan, code, null),
                                  )
                                }
                              >
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="plan-empty tint-green">
                  <BookOpen aria-hidden="true" />
                  <div>
                    <strong>Ready to build this semester</strong>
                    <p className="muted">
                      Add subjects to this term or generate a suggested plan.
                    </p>
                  </div>
                </div>
              )}
              <footer className="term-footer planner-table-footer">
                <div className="row">
                  <span>
                    {activeProgress.units} / {activeProgress.capacity} planned
                    units
                  </span>
                  <span>{activeProgress.progress}% projected completion</span>
                </div>
                <Progress
                  value={activeProgress.progress}
                  aria-label={
                    'Projected progress after term ' + (activeTerm + 1)
                  }
                />
                {activeProgress.explanations.length > 0 && (
                  <details>
                    <summary className="text-button">
                      Term planning details
                    </summary>
                    {activeProgress.explanations.map((reason) => (
                      <p className="muted" key={reason}>
                        {reason}
                      </p>
                    ))}
                  </details>
                )}
                {tab === 'plan' && (
                  <Button
                    className="self-start"
                    variant="outline"
                    onClick={() => setTab('build')}
                  >
                    <Plus /> Add subjects
                  </Button>
                )}
              </footer>
            </section>
            {tab === 'build' && (
              <aside className="reference-panel candidate-panel">
                <h2>Available Subjects</h2>
                <div>
                  <h3>Add to Term {activeTerm + 1}</h3>
                  <p className="muted">
                    {termLabel(draft.settings, activeTerm)}
                  </p>
                </div>
                <div className="reference-search">
                  <Search aria-hidden="true" />
                  <Input
                    aria-label="Search candidate subjects"
                    placeholder="Search code or title"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div
                  className="candidate-filter-tabs"
                  role="group"
                  aria-label="Candidate eligibility filter"
                >
                  {[
                    {
                      value: 'all',
                      label: 'All',
                      count: eligibilityResults.length,
                    },
                    {
                      value: 'eligible',
                      label: 'Eligible',
                      count: eligibilityResults.filter(
                        ({ result }) =>
                          result.eligible && !result.conditions?.length,
                      ).length,
                    },
                    {
                      value: 'conditional',
                      label: 'Conditional',
                      count: eligibilityResults.filter(
                        ({ result }) =>
                          (result.eligible && !!result.conditions?.length) ||
                          (result.reasons.length > 0 &&
                            result.reasons.every(
                              (r) => r.startsWith('Corequisite'),
                            )),
                      ).length,
                    },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={filter === option.value}
                      onClick={() => setFilter(option.value)}
                    >
                      {option.label} ({option.count})
                    </button>
                  ))}
                </div>
                <div className="candidate-list">
                  {candidates.map(({ s, result }) => {
                    const coreqOnly =
                      result.reasons.length > 0 &&
                      result.reasons.every((r) => r.startsWith('Corequisite'));
                    return (
                      <article className="candidate candidate-refined" key={s.code}>
                        <div className="candidate-refined-row">
                          <div className="candidate-refined-info">
                            <CourseCode code={s.code} />
                            <p className="candidate-subject-title">
                              {s.name}
                            </p>
                            <div className="candidate-subject-meta">
                              <span>{s.units} units</span>
                              {(!result.eligible ||
                                !!result.conditions?.length) && (
                                <span
                                  className={
                                    result.eligible || coreqOnly
                                      ? 'candidate-status-conditional'
                                      : 'candidate-status-blocked'
                                  }
                                >
                                  {result.eligible || coreqOnly
                                    ? 'Conditional'
                                    : 'Unavailable'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="candidate-refined-actions">
                            {(result.eligible || coreqOnly) && (
                              <Button
                                size="sm"
                                className="candidate-add-button"
                                disabled={busy}
                                onClick={() =>
                                  changePlan(
                                    movePlannedSubject(
                                      draft.plan,
                                      s.code,
                                      activeTerm,
                                    ),
                                  )
                                }
                              >
                                <Plus size={14} /> Add
                              </Button>
                            )}
                          </div>
                        </div>

                        {(!!result.conditions?.length ||
                          !!result.availabilityWarnings?.length ||
                          result.reasons.length > 0) && (
                          <details className="candidate-requirements">
                            <summary>Requirements</summary>
                            <div className="candidate-requirements-content">
                              <strong>
                                {coreqOnly
                                  ? 'Corequisite requirement'
                                  : 'Planning requirements'}
                              </strong>

                              {[
                                ...(result.conditions ?? []),
                                ...(result.availabilityWarnings ?? []),
                                ...result.reasons,
                              ].map((reason, index) => (
                                <p key={index}>{reason}</p>
                              ))}

                              {coreqOnly && (
                                <p>
                                  Add the required corequisite subjects
                                  together before saving your semester.
                                </p>
                              )}
                            </div>
                          </details>
                        )}
                      </article>
                    );
                  })}
                </div>
                {!candidates.length && (
                  <Blank title="No matching candidates">
                    Try another filter or term.
                  </Blank>
                )}

              </aside>
            )}
          </div>
          {evaluation.conditional.length > 0 && (
            <Notice tone="warning">
              Conditional plan: {evaluation.conditional.join(', ')}. Standing or
              an earlier conditional pass must be verified before enrollment.
              Projected progress is conditional.
            </Notice>
          )}
          <AvailabilityNotice
            entries={evaluation.terms.flatMap((term) => term.entries)}
            subjects={draft.curriculum.subjects}
          />
          {evaluation.warnings.length > 0 && (
            <Notice tone="warning">
              <strong>Plan needs attention</strong>
              <ul className="help-list">
                {evaluation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Notice>
          )}
          <Notice>
            Projected graduation:{' '}
            <strong>{graduationLabel(draft, projection.graduation)}</strong>.{' '}
            Prescribed endpoint:{' '}
            {projection.prescribedGraduation < 0
              ? 'before this planning period'
              : termLabel(draft.settings, projection.prescribedGraduation)}
            .{' '}
            {projection.graduation !== null &&
              projection.graduation !== projection.prescribedGraduation && (
                <span>
                  The personalized projection is{' '}
                  {Math.abs(
                    projection.graduation - projection.prescribedGraduation,
                  )}{' '}
                  terms{' '}
                  {projection.graduation > projection.prescribedGraduation
                    ? 'later'
                    : 'earlier'}
                  , reflecting progress, capacity, prerequisite constraints, and
                  saved placements.{' '}
                </span>
              )}
            {projection.unresolved.length > 0 && (
              <span>
                Unresolved within 24 terms: {projection.unresolved.join(', ')}.
              </span>
            )}
          </Notice>
          <details className="reference-panel settings-panel">
            <summary>Planning assumptions</summary>
            <p className="muted">
              Forecasts follow your curriculum calendar, including Summer when
              present. Listed terms are planning assumptions, not confirmed
              enrollment availability. Check actual offerings and any special
              approvals with USC.
            </p>
            <div className="settings-grid">
              <label htmlFor="start-year">
                Academic year starts
                <Input
                  id="start-year"
                  type="number"
                  min="2000"
                  max="2100"
                  value={draft.settings.startYear}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      settings: {
                        ...d.settings,
                        startYear: Number(e.target.value),
                      },
                    }))
                  }
                />
              </label>
              <div>
                <p className="field-label">First future semester</p>
                <Choice
                  label="First future semester"
                  value={String(draft.settings.startSemester)}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      settings: { ...d.settings, startSemester: Number(v) },
                    }))
                  }
                  options={[
                    { value: '1', label: 'Semester 1' },
                    { value: '2', label: 'Semester 2' },
                    ...(draft.settings.includeSummer
                      ? [{ value: '3', label: 'Summer' }]
                      : []),
                  ]}
                />
              </div>
              <div>
                <p className="field-label">Planning load</p>
                <Choice
                  label="Planning load mode"
                  value={
                    draft.settings.maxUnits === null ? 'prescribed' : 'personal'
                  }
                  options={[
                    { value: 'prescribed', label: 'Use prospectus term loads' },
                    { value: 'personal', label: 'Set a personal unit limit' },
                  ]}
                  onChange={(mode) =>
                    setDraft((d) => ({
                      ...d,
                      settings: {
                        ...d.settings,
                        maxUnits:
                          mode === 'prescribed'
                            ? null
                            : planningLoad(
                                {
                                  ...d,
                                  settings: { ...d.settings, maxUnits: null },
                                },
                                activeTerm,
                              ),
                      },
                    }))
                  }
                />
              </div>
              <label htmlFor="start-level">
                Curriculum year at first future term
                <Input
                  id="start-level"
                  type="number"
                  min="1"
                  max="8"
                  value={planningStartLevel(draft)}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      settings: {
                        ...d.settings,
                        startLevel: Number(e.target.value),
                      },
                    }))
                  }
                />
              </label>
              {draft.settings.maxUnits !== null && (
                <label htmlFor="max-units">
                  Personal unit cap per term (not a USC limit)
                  <Input
                    id="max-units"
                    type="number"
                    min="1"
                    max="9000"
                    step=".5"
                    value={draft.settings.maxUnits}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        settings: {
                          ...d.settings,
                          maxUnits: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </label>
              )}
            </div>
            <p className="muted">
              Prescribed loads come from each curriculum year and term,
              including Summer. They are not official maximum enrollment limits.
              The starting curriculum year is a planning position, not a
              standing confirmation. Graduation projections assume future passes
              and fulfillment of standing requirements; eligibility warnings
              remain separate.
            </p>
            <label htmlFor="assume-pass" className="checkbox-label">
              <Checkbox
                id="assume-pass"
                checked={draft.settings.assumeCurrentPass}
                onCheckedChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    settings: { ...d.settings, assumeCurrentPass: !!v },
                  }))
                }
              />
              Assume current subjects pass before this future semester
            </label>
          </details>
        </>
      )}
    </div>
  );
}
const scenarioOptions = [
  {
    id: 'fail',
    title: 'Fail a subject',
    description: 'See how a failed attempt affects your path.',
  },
  {
    id: 'retake',
    title: 'Retake a subject',
    description: 'Place a failed subject in a future term.',
  },
  {
    id: 'move',
    title: 'Move a subject to another semester',
    description: 'Check a different placement in your plan.',
  },
  {
    id: 'summer',
    title: 'Take a subject during Summer',
    description: 'Test a placement in a Summer term.',
  },
  {
    id: 'pass',
    title: 'Pass a current subject',
    description: 'See what passing a current subject unlocks.',
  },
  {
    id: 'delay',
    title: 'Delay a subject',
    description: 'Find a feasible term on or after your chosen date.',
  },
  {
    id: 'add',
    title: 'Add an unplanned subject',
    description: 'Check whether it fits your proposed term.',
  },
  {
    id: 'remove',
    title: 'Remove a planned subject from its term',
    description: 'Find a later placement for that requirement.',
  },
] as const;

type ScenarioOption = (typeof scenarioOptions)[number]['id'];

export const Simulator = memo(function Simulator({
  data,
  baseline,
  baselineStats,
}: {
  data: RecordData;
  baseline: ReturnType<typeof projectPath>;
  baselineStats: ReturnType<typeof summary>;
}) {
  const [action, setAction] = useState<ScenarioOption>('fail');
  const [code, setCode] = useState('');
  const [target, setTarget] = useState(0);
  const [error, setError] = useState('');
  const [resultTab, setResultTab] = useState<
    'plan' | 'affected' | 'eligibility'
  >('plan');
  const [run, setRun] = useState<{
    code: string;
    title: string;
    result: ReturnType<typeof simulate>;
  } | null>(null);

  const subjects = useMemo(() => {
    const planned = new Set(
      (action === 'add'
        ? data.plan
        : data.plan.length
          ? data.plan
          : baseline.plan
      ).flatMap((t) => t.codes),
    );
    return data.curriculum.subjects.filter((s) => {
      const status = statusOf(data.statuses, s.code);
      if (action === 'pass') return status === 'current';
      if (action === 'retake') return status === 'failed';
      if (action === 'remove') return planned.has(s.code);
      if (action === 'add')
        return (
          !planned.has(s.code) && status !== 'completed' && status !== 'current'
        );
      if (action === 'summer')
        return (
          s.offered.includes(3) &&
          status !== 'completed' &&
          status !== 'current'
        );
      return status !== 'completed';
    });
  }, [data, action, baseline.plan]);
  const chosen = subjects.some((s) => s.code === code)
    ? code
    : (subjects[0]?.code ?? '');
  const needsTarget = ['move', 'retake', 'delay', 'add', 'summer'].includes(
    action,
  );
  const targetTerms = Array.from({ length: 24 }, (_, i) => i).filter(
    (i) => action !== 'summer' || termInfo(data.settings, i).semester === 3,
  );
  const term = targetTerms.includes(target) ? target : (targetTerms[0] ?? 0);
  function configure(next: ScenarioOption) {
    setAction(next);
    setRun(null);
    setError('');
  }
  function runSimulation() {
    if (!chosen) return;
    setError('');
    try {
      const engineAction: Scenario['action'] =
        action === 'retake' || action === 'summer' ? 'move' : action;
      setRun({
        code: chosen,
        title: scenarioOptions.find((option) => option.id === action)!.title,
        result: simulate(data, { code: chosen, action: engineAction, term }),
      });
      setResultTab('plan');
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) {
      setRun(null);
      setError(
        e instanceof Error ? e.message : 'Unable to run the simulation.',
      );
    }
  }
  const scenario = run?.result;
  const runCode = run?.code ?? '';
  const runKey = action + ':' + chosen + ':' + term;
  const evaluation = useMemo(
    () => (scenario ? evaluatePlan(scenario.data) : null),
    [scenario],
  );
  const delay =
    scenario &&
    baseline.graduation !== null &&
    scenario.forecast.graduation !== null
      ? scenario.forecast.graduation - baseline.graduation
      : null;
  const eligibilityChanges = scenario
    ? data.curriculum.subjects.filter(
        (s) =>
          baselineStats.eligible.some((b) => b.code === s.code) !==
          scenario.summary.eligible.some((b) => b.code === s.code),
      )
    : [];
  if (scenario && run) {
    const unresolved = scenario.forecast.graduation === null;
    const conditional = scenario.forecast.conditional.length;
    const delta =
      scenario.summary.eligible.length - baselineStats.eligible.length;
    const impact = unresolved
      ? 'No feasible graduation projection'
      : delay === null
        ? 'Graduation comparison unresolved'
        : delay === 0
          ? 'No projected graduation delay'
          : Math.abs(delay) +
            (Math.abs(delay) === 1 ? ' academic term ' : ' academic terms ') +
            (delay > 0 ? 'later' : 'earlier');
    const edit = () => {
      setRun(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    return (
      <div className="reference-stack simulation-result-page">
        <header className="result-heading">
          <button type="button" className="result-back" onClick={edit}>
            <ArrowLeft aria-hidden="true" /> Prospectus Simulator
          </button>
          <h1
            tabIndex={-1}
            ref={(heading) => {
              heading?.focus({ preventScroll: true });
            }}
          >
            Simulation Result
          </h1>
          <p className="muted">
            {run.title} · {subjectLabel(data.curriculum.subjects, run.code)}
          </p>
        </header>
        <section
          className={
            'simulation-hero ' +
            (unresolved || (delay !== null && delay > 0)
              ? 'tint-yellow'
              : 'tint-green')
          }
          aria-label="Graduation impact"
        >
          <Artwork name="map-program" />
          <div>
            <p className="eyebrow">GRADUATION IMPACT</p>
            <h2>{impact}</h2>
            <p>
              {unresolved
                ? 'Some requirements could not be scheduled within the forecast. Review the unresolved subjects below.'
                : delay === null
                  ? 'A simulated term is available. The saved path has no comparable graduation term.'
                  : delay === 0
                    ? 'This scenario projects graduation in the same term as your current path.'
                    : 'This scenario changes the graduation term compared with your current path.'}
            </p>
            {!!conditional && (
              <p className="muted">
                Conditional projection · {conditional} subjects require
                verification.
              </p>
            )}
          </div>
        </section>
        <div className="simulation-metrics">
          <section className="reference-panel">
            <CalendarDays aria-hidden="true" />
            <div>
              <p>Projected graduation</p>
              <h3>
                {graduationLabel(scenario.data, scenario.forecast.graduation)}
              </h3>
              <small className="muted">
                Current path · {graduationLabel(data, baseline.graduation)}
              </small>
            </div>
          </section>
          <section className="reference-panel">
            <Layers aria-hidden="true" />
            <div>
              <p>Simulated completion</p>
              <h3>
                {scenario.summary.completedUnits} /{' '}
                {scenario.summary.totalUnits} units
              </h3>
              <small className="muted">
                Saved · {baselineStats.completedUnits} units
              </small>
            </div>
          </section>
          <section className="reference-panel">
            <BookOpen aria-hidden="true" />
            <div>
              <p>Subjects that can be taken next</p>
              <h3>
                {scenario.summary.eligible.length}{' '}
                {delta !== 0 && (
                  <small
                    className={'pill ' + (delta > 0 ? 'eligible' : 'failed')}
                  >
                    {delta > 0 ? '+' : ''}
                    {delta}
                  </small>
                )}
              </h3>
              <small className="muted">
                Current path · {baselineStats.eligible.length}
              </small>
            </div>
          </section>
        </div>
        <fieldset
          className="view-switch simulation-result-tabs"
          aria-label="Simulation result sections"
        >
          <button
            aria-pressed={resultTab === 'plan'}
            onClick={() => setResultTab('plan')}
          >
            <ListChecks aria-hidden="true" /> Simulated Plan
          </button>
          <button
            aria-pressed={resultTab === 'affected'}
            onClick={() => setResultTab('affected')}
          >
            <Layers aria-hidden="true" /> Affected Subjects (
            {scenario.affected.length})
          </button>
          <button
            aria-pressed={resultTab === 'eligibility'}
            onClick={() => setResultTab('eligibility')}
          >
            <TriangleAlert aria-hidden="true" /> Eligibility Changes (
            {eligibilityChanges.length})
          </button>
        </fieldset>
        {resultTab === 'plan' && (
          <SimulatedPlanView
            key={runKey}
            data={data}
            scenario={scenario}
            evaluation={evaluation}
            baselineStats={baselineStats}
            baselinePlan={baseline.plan}
          />
        )}
        {resultTab === 'affected' && (
          <section className="reference-panel simulation-detail-tab">
            <h2>Affected Subjects</h2>
            {scenario.affected.length ? (
              <>
                <AffectedSubjectGroups
                  subjects={data.curriculum.subjects}
                  affected={scenario.affected}
                />
                <details>
                  <summary>Prerequisite relationships</summary>
                  <div className="edge-list">
                    {prerequisiteEdges(data.curriculum.subjects, runCode).map(
                      (edge) => (
                        <p key={edge.from + '/' + edge.to}>
                          <CourseCode code={edge.from} />
                          <ArrowRight size={14} aria-hidden="true" />{' '}
                          {subjectLabel(data.curriculum.subjects, edge.to)}
                        </p>
                      ),
                    )}
                  </div>
                </details>
              </>
            ) : (
              <p className="muted">
                This subject has no recorded downstream prerequisites.
              </p>
            )}
          </section>
        )}
        {resultTab === 'eligibility' && (
          <section className="reference-panel simulation-detail-tab">
            <h2>Eligibility Changes</h2>
            {eligibilityChanges.length ? (
              eligibilityChanges.map((subject) => (
                <div className="record-line" key={subject.code}>
                  <span>
                    <CourseCode code={subject.code} /> {subject.name}
                  </span>
                  <span>
                    {scenario.summary.eligible.some(
                      (s) => s.code === subject.code,
                    )
                      ? 'Newly eligible'
                      : 'No longer eligible'}
                  </span>
                </div>
              ))
            ) : (
              <p className="muted">No immediate eligibility changes.</p>
            )}
          </section>
        )}
        {(conditional > 0 ||
          scenario.forecast.unresolved.length > 0 ||
          scenario.forecast.availabilityWarnings.length > 0) && (
          <details className="reference-panel simulation-checks">
            <summary>Planning checks and assumptions</summary>
            {!!conditional && (
              <Notice tone="warning">
                {conditional} subjects have conditional eligibility. Verify
                their standing and prerequisites before enrollment.
                <details>
                  <summary className="text-button">
                    View conditional subjects
                  </summary>
                  <ul className="help-list">
                    {scenario.forecast.conditional.map((code) => (
                      <li key={code}>
                        {subjectLabel(data.curriculum.subjects, code)}
                      </li>
                    ))}
                  </ul>
                </details>
              </Notice>
            )}
            <AvailabilityNotice
              entries={scenario.forecast.termDetails.flatMap(
                (term) => term.entries,
              )}
              subjects={data.curriculum.subjects}
            />
            {!!scenario.forecast.unresolved.length && (
              <Notice tone="warning">
                Unresolved subjects · {scenario.forecast.unresolved.join(', ')}
              </Notice>
            )}
            <p className="muted">
              Projections assume future passes and fulfillment of standing
              requirements.
            </p>
          </details>
        )}
        <div className="result-actions">
          <Button variant="outline" onClick={edit}>
            <Pencil /> Edit Scenario
          </Button>
          <span className="muted">
            <LockKeyhole aria-hidden="true" /> Your academic record is
            protected.
          </span>
          <Button
            onClick={() => {
              setCode('');
              setTarget(0);
              configure('fail');
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}
          >
            <RefreshCw /> Start New Simulation
          </Button>
        </div>
      </div>
    );
  }
  const optionIcons = {
    fail: Check,
    retake: RefreshCw,
    move: CalendarDays,
    summer: Sun,
  };
  return (
    <div className="reference-stack simulation-builder-page">
      <ProgramSummary data={data} stats={baselineStats} />
      <section className="reference-panel simulation-step">
        <div className="simulation-step-label">
          <span>1</span>
          <div>
            <h2>Build a Scenario</h2>
            <p className="muted">Choose the change you want to simulate.</p>
          </div>
        </div>
        <div>
          <fieldset className="scenario-tiles" aria-label="Primary scenarios">
            {scenarioOptions
              .slice(0, 4)
              .filter(
                (option) =>
                  option.id !== 'summer' || data.settings.includeSummer,
              )
              .map((option) => {
                const Icon = optionIcons[option.id as keyof typeof optionIcons];
                return (
                  <label
                    key={option.id}
                    className="scenario-tile"
                    aria-label={option.title}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      name="scenario"
                      value={option.id}
                      checked={action === option.id}
                      onChange={() => configure(option.id)}
                    />
                    <Icon aria-hidden="true" />
                    <span>{option.title}</span>
                  </label>
                );
              })}
          </fieldset>
          <details
            className="scenario-more"
            open={
              scenarioOptions.slice(4).some((option) => option.id === action) ||
              undefined
            }
          >
            <summary>More scenarios</summary>
            <div className="scenario-alternatives">
              {scenarioOptions.slice(4).map((option) => (
                <label
                  key={option.id}
                  className="scenario-option"
                  aria-label={option.title}
                >
                  <input
                    type="radio"
                    name="scenario"
                    value={option.id}
                    checked={action === option.id}
                    onChange={() => configure(option.id)}
                  />
                  <span>
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                  </span>
                </label>
              ))}
            </div>
          </details>
        </div>
      </section>
      <section className="reference-panel simulation-step">
        <div className="simulation-step-label">
          <span>2</span>
          <div>
            <h2>Set Subjects</h2>
            <p className="muted">Select the subject and any required term.</p>
          </div>
        </div>
        <div className="scenario-fields">
          <div>
            <p className="field-label">Subject</p>
            <Choice
              label="Scenario subject"
              value={chosen}
              onChange={(value) => {
                setCode(value);
                setError('');
              }}
              options={
                subjects.length
                  ? subjects.map((s) => ({
                      value: s.code,
                      label: s.code + ' — ' + s.name,
                    }))
                  : [{ value: '', label: 'No subjects available' }]
              }
            />
          </div>
          {needsTarget && (
            <div>
              <p className="field-label">Target semester</p>
              <Choice
                label="Scenario target term"
                value={String(term)}
                onChange={(value) => {
                  setTarget(Number(value));
                  setError('');
                }}
                options={targetTerms.map((i) => ({
                  value: String(i),
                  label: termLabel(data.settings, i),
                }))}
              />
            </div>
          )}
          {!subjects.length && (
            <p className="muted">
              {action === 'retake'
                ? 'Record a failed subject in Curriculum to simulate a retake.'
                : 'Choose another scenario to select a subject.'}
            </p>
          )}
        </div>
      </section>
      <section className="reference-panel simulation-step">
        <div className="simulation-step-label">
          <span>3</span>
          <div>
            <h2>View Simulation</h2>
            <p className="muted">Compare the outcome with your current path.</p>
          </div>
        </div>
        <div className="scenario-instructions tint-green">
          <FlaskConical aria-hidden="true" />
          <div>
            <strong>Ready to explore your scenario</strong>
            <p className="muted">
              Run the simulation to see its effect on graduation, eligibility,
              and future terms.
            </p>
          </div>
        </div>
      </section>
      {error && <Notice tone="warning">{error}</Notice>}
      <div className="result-actions">
        <Button
          disabled={!chosen || (needsTarget && !targetTerms.length)}
          onClick={runSimulation}
        >
          <Play /> Run Simulation
        </Button>
        <span className="muted">
          <LockKeyhole aria-hidden="true" /> Your academic record is protected.
        </span>
      </div>
    </div>
  );
});

const SimulatedPlanView = memo(function SimulatedPlanView({
  data,
  scenario,
  evaluation,
  baselineStats,
  baselinePlan,
}: {
  data: RecordData;
  scenario: ReturnType<typeof simulate>;
  evaluation: ReturnType<typeof evaluatePlan> | null;
  baselineStats: ReturnType<typeof summary>;
  baselinePlan: Plan;
}) {
  const [selectedTerm, setSelectedTerm] = useState(0);
  const selectedPlan =
    scenario.forecast.plan.find((t) => t.term === selectedTerm) ??
    scenario.forecast.plan[0];
  const selectedProgress = evaluation?.terms.find(
    (t) => t.term === selectedPlan?.term,
  );
  const subjectsByCode = useMemo(
    () => new Map(data.curriculum.subjects.map((s) => [s.code, s])),
    [data.curriculum.subjects],
  );
  return (
    <section className="reference-panel simulated-plan-view">
      <header className="section-heading simulated-plan-heading">
        <div>
          <h2>Simulated Plan</h2>
          <p className="muted">
            Your revised course plan for the selected term.
          </p>
        </div>
        {selectedPlan && (
          <Choice
            label="Simulated academic term"
            value={String(selectedPlan.term)}
            onChange={(value) => setSelectedTerm(Number(value))}
            options={scenario.forecast.plan.map((item) => ({
              value: String(item.term),
              label: termLabel(data.settings, item.term),
            }))}
          />
        )}
      </header>
      {selectedPlan && (
        <article
          id="simulated-term-panel"
          className="simulated-subjects"
          key={selectedPlan.term}
        >
          <Table>
            <TableCaption className="sr-only">
              Subjects in the selected simulated term
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Units</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {selectedPlan.codes.length ? (
                selectedPlan.codes.map((code) => {
                  const subject = subjectsByCode.get(code)!;
                  const entry = selectedProgress?.entries.find(
                    (e) => e.code === code,
                  );
                  return (
                    <TableRow key={code}>
                      <TableCell>
                        <CourseCode code={code} />
                      </TableCell>
                      <TableCell>{subject.name}</TableCell>
                      <TableCell>{subject.units}</TableCell>
                      <TableCell>
                        <Pill
                          status={
                            entry?.reasons.length
                              ? 'blocked'
                              : entry?.conditions?.length
                                ? 'conditional'
                                : 'Planned'
                          }
                        />
                        {!!entry?.availabilityWarnings?.length && (
                          <small className="candidate-reason block">
                            Verify availability
                          </small>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={4}>
                    No subjects planned for this term.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <footer className="term-footer">
            <p className="muted">
              {selectedProgress?.units ?? 0} / {selectedProgress?.capacity ?? 0}{' '}
              planned units · {selectedProgress?.progress ?? 0}% projected after
              this term · {baselineStats.completedUnits} units earned in your
              saved record
            </p>
            <Progress
              value={selectedProgress?.progress ?? 0}
              aria-label={
                'Simulated completion after term ' + (selectedPlan.term + 1)
              }
            />
          </footer>
          <details>
            <summary className="text-button">
              Prerequisite and scheduling details
            </summary>
            <ul className="help-list break-words">
              {selectedPlan.codes.map((code) => {
                const subject = subjectsByCode.get(code)!;
                const entry = selectedProgress?.entries.find(
                  (e) => e.code === code,
                );
                return (
                  <li key={code}>
                    <CourseCode code={code} />
                    <p>
                      Prerequisites:{' '}
                      {subject.prerequisites.join(', ') || 'None'}.
                      Corequisites: {subject.corequisites.join(', ') || 'None'}.
                    </p>
                    {subject.standing && (
                      <p>Standing: {subject.standing.text}.</p>
                    )}
                    {entry?.reasons.map((reason) => (
                      <p className="failed-text" key={reason}>
                        {reason}
                      </p>
                    ))}
                    {entry?.conditions?.map((condition) => (
                      <p className="candidate-reason" key={condition}>
                        {condition}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ul>
            {selectedProgress?.explanations.map((reason) => (
              <p className="muted" key={reason}>
                {reason}
              </p>
            ))}
          </details>
        </article>
      )}
      {scenario.forecast.plan.length > 0 &&
        scenario.forecast.plan.every((t) => {
          const previous = baselinePlan.find((b) => b.term === t.term);
          return (
            previous &&
            t.codes.length === previous.codes.length &&
            t.codes.every((code) => previous.codes.includes(code))
          );
        }) && (
          <p className="muted">Your semester subjects stay on the same path.</p>
        )}
      {!scenario.forecast.plan.length && (
        <Blank
          title={
            scenario.forecast.unresolved.length
              ? 'No feasible future subjects'
              : 'No future semesters needed'
          }
        >
          Review the comparison and unresolved subjects above.
        </Blank>
      )}
    </section>
  );
});


function AffectedSubjectGroups({
  subjects,
  affected,
}: {
  subjects: {
    code: string;
    name: string;
    year: number;
    semester: number;
  }[];
  affected: readonly string[];
}) {
  const [query, setQuery] = useState('');

  const normalized = query.trim().toLowerCase();

  const groups = new Map<
    string,
    {
      year: number;
      semester: number;
      items: { code: string; name: string }[];
    }
  >();

  const unknown: { code: string; name: string }[] = [];

  for (const code of affected) {
    const subject = subjects.find((item) => item.code === code);
    const name = subject?.name ?? 'Unlisted subject';

    if (
      normalized &&
      !`${code} ${name}`.toLowerCase().includes(normalized)
    ) continue;

    if (!subject) {
      unknown.push({ code, name });
      continue;
    }

    const key = `${subject.year}-${subject.semester}`;

    if (!groups.has(key)) {
      groups.set(key, {
        year: subject.year,
        semester: subject.semester,
        items: [],
      });
    }

    groups.get(key)!.items.push({ code, name });
  }

  const ordered = [...groups.entries()].sort(
    ([, a], [, b]) =>
      a.year - b.year || a.semester - b.semester,
  );

  const yearNames = [
    '', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth',
  ];

  function renderRows(items: { code: string; name: string }[]) {
    return (
      <div className="affected-subject-rows">
        {items.map((item) => (
          <div className="affected-subject-row" key={item.code}>
            <span className="affected-course-code">{item.code}</span>
            <span className="affected-course-name">{item.name}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="affected-subject-groups">
      <div className="affected-subject-toolbar">
        <p className="muted">
          Subjects affected by the selected scenario.
        </p>
        <input
          type="search"
          aria-label="Search affected subjects"
          placeholder="Search subject..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="affected-subject-search"
        />
      </div>

      {ordered.map(([key, group], index) => (
        <details
          className="affected-semester-group"
          key={`${key}-${normalized}`}
          open={index === 0 || !!normalized}
        >
          <summary>
            <span>
              {yearNames[group.year] || `Year ${group.year}`}
              {yearNames[group.year] ? ' Year' : ''}
              {' – '}
              {group.semester === 1
                ? '1st Semester'
                : group.semester === 2
                  ? '2nd Semester'
                  : group.semester === 3
                    ? 'Summer'
                    : `Semester ${group.semester}`}
            </span>
            <span className="affected-subject-count">
              {group.items.length}{' '}
              {group.items.length === 1 ? 'subject' : 'subjects'}
            </span>
          </summary>
          {renderRows(group.items)}
        </details>
      ))}

      {!!unknown.length && (
        <details className="affected-semester-group" open>
          <summary>
            <span>Other subjects</span>
            <span className="affected-subject-count">
              {unknown.length}
            </span>
          </summary>
          {renderRows(unknown)}
        </details>
      )}

      {!ordered.length && !unknown.length && (
        <p className="muted affected-empty">
          No matching subjects found.
        </p>
      )}
    </div>
  );
}

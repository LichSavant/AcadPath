'use client';
import { memo, useMemo, useState } from 'react';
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
import { Artwork } from './overview';
import {
  Choice,
  Notice,
  AvailabilityNotice,
  TermNavigation,
  Blank,
  Pill,
  CourseCode,
  ComparisonMetric,
  useUnsavedChanges,
} from './shared';

export function Planner({
  data,
  save,
  busy,
  openSimulator,
}: {
  data: RecordData;
  save: (d: RecordData) => Promise<boolean>;
  busy: boolean;
  openSimulator: () => void;
}) {
  const [tab, setTab] = useState<'plan' | 'schedule'>('plan');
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
      (filter === 'all' || result.eligible) &&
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
  const totalUnits = evaluation.terms.reduce(
    (total, term) => total + term.units,
    0,
  );
  return (
    <div className="reference-stack">
      <div className="planner-tabs">
        <fieldset className="view-switch" aria-label="Planner view">
          <button aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
            <ListChecks aria-hidden="true" /> Academic Plan
          </button>
          <button
            aria-pressed={tab === 'schedule'}
            onClick={() => setTab('schedule')}
          >
            <CalendarDays aria-hidden="true" /> My Schedule
          </button>
        </fieldset>
        <Button onClick={openSimulator}>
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
          <div className="planning-layout">
            <div className="reference-panel planner-timeline">
              <h2>My Planned Semester</h2>
              {termCount > 1 && (
                <TermNavigation
                  label="Planned semesters"
                  activeTerm={activeTerm}
                  onSelect={setActiveTerm}
                  terms={Array.from({ length: termCount }, (_, term) => {
                    const termPlan = evaluation.terms.find(
                      (t) => t.term === term,
                    );
                    return {
                      term,
                      label: termLabel(draft.settings, term),
                      units: termPlan?.units ?? 0,
                      subjectCount: termPlan?.entries.length ?? 0,
                    };
                  })}
                />
              )}

              <section className="soft-panel planned-term" key={activeTerm}>
                <header className="section-heading">
                  <div>
                    <p className="eyebrow">FUTURE TERM {activeTerm + 1}</p>
                    <h2>{termLabel(draft.settings, activeTerm)}</h2>
                  </div>
                  <span className="pill eligible">Adding Subjects</span>
                </header>
                {planned.length ? (
                  <div className="stack">
                    {planned.map((code) => {
                      const s = draft.curriculum.subjects.find(
                        (s) => s.code === code,
                      )!;
                      const entry = activeProgress.entries.find(
                        (e) => e.code === code,
                      );
                      return (
                        <div className="planned-subject" key={code}>
                          <div className="planned-subject-info">
                            <CourseCode code={s.code} />
                            <p>{s.name}</p>
                            <span className="muted">{s.units} units</span>{' '}
                            <Pill
                              status={
                                entry?.eligible
                                  ? entry.conditions?.length
                                    ? 'conditional'
                                    : 'eligible'
                                  : 'blocked'
                              }
                            />
                            {entry?.conditions?.map((r) => (
                              <p className="candidate-reason" key={r}>
                                {r}
                              </p>
                            ))}
                            {entry?.availabilityWarnings?.map((r) => (
                              <p className="candidate-reason" key={r}>
                                {r}
                              </p>
                            ))}
                            {entry?.reasons.map((r) => (
                              <p className="failed-text" key={r}>
                                {r}
                              </p>
                            ))}
                          </div>
                          <div className="subject-actions">
                            <Choice
                              label={'Move ' + code + ' to term'}
                              value={String(activeTerm)}
                              onChange={(v) =>
                                changePlan(
                                  movePlannedSubject(
                                    draft.plan,
                                    code,
                                    Number(v),
                                  ),
                                )
                              }
                              options={Array.from(
                                { length: termCount },
                                (_, i) => ({
                                  value: String(i),
                                  label: 'Term ' + (i + 1),
                                }),
                              )}
                            />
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
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="plan-empty tint-green">
                    <BookOpen aria-hidden="true" />
                    <div>
                      <strong>Ready to build this semester</strong>
                      <p className="muted">
                        Add subjects from the available list.
                      </p>
                    </div>
                  </div>
                )}
                <footer className="term-footer">
                  <div className="row">
                    <strong className="unit-total">
                      {activeProgress.units}{' '}
                      <span>/ {activeProgress.capacity} units</span>
                    </strong>
                    <span>{activeProgress.progress}% projected completion</span>
                  </div>
                  <Progress
                    value={activeProgress.progress}
                    aria-label={
                      'Projected progress after term ' + (activeTerm + 1)
                    }
                  />
                  <small>
                    {activeProgress.completedUnits} completed units ·{' '}
                    {activeProgress.remainingUnits} remaining
                  </small>
                  {activeProgress.explanations.map((reason) => (
                    <p className="muted" key={reason}>
                      {reason}
                    </p>
                  ))}
                </footer>
              </section>
              {termCount < 24 && (
                <Button
                  variant="outline"
                  className="add-future"
                  onClick={() => {
                    setActiveTerm(termCount);
                    setTermCount((n) => n + 1);
                  }}
                >
                  <Plus />
                  Add future semester
                </Button>
              )}
              <div className="row planner-save-row">
                <p className="muted">
                  {totalUnits} units planned · {used.size} subjects
                </p>
                <div className="row">
                  <Button variant="outline" onClick={generate} disabled={busy}>
                    <WandSparkles />
                    Suggest Plan
                  </Button>
                  <Button
                    onClick={() => void commit()}
                    disabled={busy || evaluation.warnings.length > 0}
                  >
                    <Save />
                    {busy ? 'Saving…' : 'Save Plan'}
                  </Button>
                </div>
              </div>
            </div>
            <aside className="reference-panel candidate-panel">
              <h2>Available Subjects</h2>
              <div>
                <h3>Add to Term {activeTerm + 1}</h3>
                <p className="muted">{termLabel(draft.settings, activeTerm)}</p>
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
              <Choice
                label="Candidate eligibility filter"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All unplanned subjects' },
                  {
                    value: 'eligible',
                    label: 'Eligible or conditional this term',
                  },
                ]}
              />
              <div className="candidate-list">
                {candidates.map(({ s, result }) => {
                  const coreqOnly =
                    result.reasons.length > 0 &&
                    result.reasons.every((r) => r.startsWith('Corequisite'));
                  return (
                    <article className="candidate" key={s.code}>
                      <div className="row">
                        <CourseCode code={s.code} />
                        <span>{s.units} units</span>
                      </div>
                      <p>{s.name}</p>
                      <Pill
                        status={
                          result.eligible
                            ? result.conditions?.length
                              ? 'conditional'
                              : 'eligible'
                            : 'blocked'
                        }
                      />
                      {result.conditions?.map((r) => (
                        <p className="candidate-reason" key={r}>
                          {r}
                        </p>
                      ))}
                      {result.availabilityWarnings?.map((r) => (
                        <p className="candidate-reason" key={r}>
                          {r}
                        </p>
                      ))}
                      {result.reasons.map((r) => (
                        <p className="candidate-reason" key={r}>
                          {r}
                        </p>
                      ))}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || (!result.eligible && !coreqOnly)}
                        onClick={() =>
                          changePlan(
                            movePlannedSubject(draft.plan, s.code, activeTerm),
                          )
                        }
                      >
                        {coreqOnly
                          ? 'Add; corequisite still needed'
                          : 'Add to semester'}{' '}
                        <Plus size={14} />
                      </Button>
                    </article>
                  );
                })}
              </div>
              {!candidates.length && (
                <Blank title="No matching candidates">
                  Try another filter or term.
                </Blank>
              )}
              <p className="muted">Add corequisites together before saving.</p>
            </aside>
          </div>
          {error && <Notice tone="warning">{error}</Notice>}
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
  return (
    <div className="simulator-layout">
      <section
        className="reference-panel scenario-builder"
        aria-labelledby="scenario-title"
      >
        <h2 id="scenario-title">Build a Scenario</h2>
        <fieldset className="scenario-options">
          <legend>What if I…</legend>
          {scenarioOptions
            .slice(0, 4)
            .filter(
              (option) => option.id !== 'summer' || data.settings.includeSummer,
            )
            .map((option) => (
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
          <details className="scenario-more">
            <summary>More scenarios</summary>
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
          </details>
        </fieldset>
        <div className="scenario-fields">
          <div>
            <p className="field-label">Select subject</p>
            <Choice
              label="Scenario subject"
              value={chosen}
              onChange={(value) => {
                setCode(value);
                setRun(null);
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
                  setRun(null);
                  setError('');
                }}
                options={targetTerms.map((i) => ({
                  value: String(i),
                  label: termLabel(data.settings, i),
                }))}
              />
            </div>
          )}
        </div>
        {!subjects.length && (
          <p className="muted">
            {action === 'retake'
              ? 'Mark a failed subject in Curriculum to simulate a retake.'
              : 'Choose another scenario to select a subject.'}
          </p>
        )}
        {error && <Notice tone="warning">{error}</Notice>}
        <Button
          disabled={!chosen || (needsTarget && !targetTerms.length)}
          onClick={runSimulation}
        >
          <Play /> Run Simulation
        </Button>
      </section>
      <div className="simulator-results reference-stack">
        <section className="scenario-banner tint-green">
          <Artwork name="simulator-scenario" />
          <div>
            <h2>
              {run ? (
                <>
                  Scenario <em>{run.title}</em>
                </>
              ) : (
                'Simulated Result'
              )}
            </h2>
            {run && (
              <p className="muted">
                {subjectLabel(data.curriculum.subjects, run.code)}
              </p>
            )}
          </div>
          <p className="simulation-lock">
            <LockKeyhole aria-hidden="true" />
            Your saved academic record remains unchanged.
          </p>
        </section>
        {scenario ? (
          <>
            <div className="comparison-grid">
              {[
                {
                  title: 'CURRENT PATH',
                  record: data,
                  stats: baselineStats,
                  result: baseline,
                },
                {
                  title: 'SIMULATED PATH',
                  record: scenario.data,
                  stats: scenario.summary,
                  result: scenario.forecast,
                },
              ].map((view, i) => (
                <section
                  className={
                    'soft-panel ' + (i ? 'scenario-result' : 'baseline-result')
                  }
                  key={view.title}
                >
                  <p className="eyebrow">{view.title}</p>
                  <span className="muted">Projected graduation</span>
                  <h2
                    className={
                      i && delay !== null && delay !== 0 ? 'changed-value' : ''
                    }
                  >
                    {graduationLabel(view.record, view.result.graduation)}
                  </h2>
                  <p className="muted">
                    {i ? 'Simulated' : 'Actual'} completed units:{' '}
                    <strong>{view.stats.completedUnits}</strong> /{' '}
                    {view.stats.totalUnits}
                  </p>
                  <div className="comparison-stats">
                    {scenario.summary.eligible.length !==
                      baselineStats.eligible.length && (
                      <ComparisonMetric
                        value={view.stats.eligible.length}
                        label="can take next"
                        baseline={i ? baselineStats.eligible.length : undefined}
                      />
                    )}
                    {scenario.summary.blocked.length !==
                      baselineStats.blocked.length && (
                      <ComparisonMetric
                        value={view.stats.blocked.length}
                        label="blocked now"
                        baseline={i ? baselineStats.blocked.length : undefined}
                      />
                    )}
                    {scenario.summary.remainingUnits !==
                      baselineStats.remainingUnits && (
                      <ComparisonMetric
                        value={view.stats.remainingUnits}
                        label="remaining units"
                        baseline={i ? baselineStats.remainingUnits : undefined}
                      />
                    )}
                  </div>
                </section>
              ))}
            </div>
            <section
              className="graduation-impact tint-green"
              aria-label="Graduation impact"
              aria-live="polite"
            >
              <Artwork name="simulator-impact" />
              <p className="eyebrow">GRADUATION IMPACT</p>
              <p className="unit-total">
                {delay === null
                  ? 'Estimate unresolved'
                  : delay === 0
                    ? 'No graduation delay'
                    : Math.abs(delay) +
                      (Math.abs(delay) === 1
                        ? ' academic term '
                        : ' academic terms ') +
                      (delay > 0 ? 'later' : 'earlier')}
              </p>
              <p className="muted">
                {delay === null
                  ? 'Resolve the scheduling constraints below to compare graduation dates.'
                  : 'Compared with your current projection above. Estimates assume future passes and fulfillment of standing requirements.'}
              </p>
            </section>
            {scenario.forecast.conditional.length > 0 && (
              <Notice tone="warning">
                {scenario.forecast.conditional.length} subjects have conditional
                eligibility. Verify standing and prerequisite assumptions before
                enrollment.
                <details>
                  <summary className="text-button">
                    View conditional subjects
                  </summary>
                  <ul className="help-list max-h-48 overflow-y-auto break-words">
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
            {scenario.forecast.unresolved.length > 0 && (
              <Notice tone="warning">
                Unresolved: {scenario.forecast.unresolved.join(', ')}. Check
                requirements and offerings.
              </Notice>
            )}
            <div className="simulator-details">
              <details className="section-block" key={runKey}>
                <summary className="text-button">
                  Affected Subjects ({scenario.affected.length})
                </summary>
                <ul className="help-list break-words">
                  {scenario.affected.map((code) => (
                    <li key={code}>
                      {subjectLabel(data.curriculum.subjects, code)}
                    </li>
                  ))}
                </ul>
                <div className="edge-list">
                  {prerequisiteEdges(data.curriculum.subjects, runCode).map(
                    (e) => (
                      <p key={e.from + ':' + e.to}>
                        <CourseCode code={e.from} />
                        <ArrowRight size={14} aria-hidden="true" />
                        {subjectLabel(data.curriculum.subjects, e.to)}
                      </p>
                    ),
                  )}
                </div>
                {!scenario.affected.length && (
                  <p className="muted">No dependent subjects.</p>
                )}
              </details>
              {eligibilityChanges.length > 0 && (
                <details className="section-block">
                  <summary>
                    Eligibility changes ({eligibilityChanges.length})
                  </summary>
                  {eligibilityChanges.map((s) => (
                    <div className="record-line" key={s.code}>
                      <div>
                        <CourseCode code={s.code} />
                        <p>{s.name}</p>
                      </div>
                      <span>
                        {scenario.summary.eligible.some(
                          (e) => e.code === s.code,
                        )
                          ? 'Newly eligible'
                          : 'No longer eligible'}
                      </span>
                    </div>
                  ))}
                </details>
              )}
            </div>
            <SimulatedPlanView
              key={runKey}
              data={data}
              scenario={scenario}
              evaluation={evaluation}
              baselineStats={baselineStats}
              baselinePlan={baseline.plan}
            />
          </>
        ) : (
          <section className="reference-panel">
            <h2>Current Path</h2>
            <p className="muted">Projected graduation</p>
            <h3>{graduationLabel(data, baseline.graduation)}</h3>
            <p className="muted">
              Choose a scenario and run it to compare projected terms and
              graduation.
            </p>
          </section>
        )}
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
    <section className="section-block simulated-plan-view">
      <h2>Simulated Plan</h2>
      <p className="muted">
        Saved progress: {baselineStats.completedUnits}/
        {baselineStats.totalUnits} units ({baselineStats.progress}%). Term
        progress below is simulated, not earned credit.
      </p>
      {selectedPlan && (
        <div className="simulated-plan-layout">
          <nav
            className="simulated-plan-nav"
            aria-label="Simulated academic terms"
          >
            {scenario.forecast.plan.map((t) => (
              <button
                type="button"
                className="term-selector"
                key={t.term}
                aria-pressed={selectedPlan.term === t.term}
                aria-controls="simulated-term-panel"
                onClick={() => setSelectedTerm(t.term)}
              >
                <strong>{termLabel(data.settings, t.term)}</strong>
                <small>
                  {evaluation?.terms.find((e) => e.term === t.term)?.units ?? 0}{' '}
                  units - {t.codes.length} subjects
                </small>
              </button>
            ))}
          </nav>
          <article
            id="simulated-term-panel"
            className="simulated-subjects"
            key={selectedPlan.term}
          >
            <header className="simulated-subjects-header">
              <h3>{termLabel(data.settings, selectedPlan.term)}</h3>
              <span>
                {selectedProgress?.units ?? 0}/{selectedProgress?.capacity ?? 0}{' '}
                units
              </span>
            </header>
            <Table>
              <TableCaption className="sr-only">
                Subjects in the selected simulated term
              </TableCaption>
              <colgroup>
                <col style={{ width: '22%' }} />
                <col style={{ width: '55%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '14%' }} />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Units</TableHead>
                  <TableHead>Checks</TableHead>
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
                          {!!entry?.availabilityWarnings?.length && (
                            <span
                              className="candidate-reason"
                              title="Verify alternative-term availability with USC"
                            >
                              <TriangleAlert size={14} aria-hidden="true" />
                              <span className="sr-only">
                                Verify availability
                              </span>
                            </span>
                          )}
                          {!!entry?.conditions?.length && (
                            <span
                              className="pill conditional"
                              title="Eligibility requires verification"
                            >
                              <span aria-hidden="true">C</span>
                              <span className="sr-only">
                                Conditional eligibility
                              </span>
                            </span>
                          )}
                          {!!entry?.reasons.length && (
                            <span
                              className="failed-text"
                              title="See prerequisite and scheduling details"
                            >
                              <span aria-hidden="true">!</span>
                              <span className="sr-only">
                                Scheduling conflict
                              </span>
                            </span>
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
                {selectedProgress?.projectedCompletedUnits ?? 0} projected
                completed; {selectedProgress?.remainingUnits ?? 0} remaining -{' '}
                {selectedProgress?.progress ?? 0}%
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
                        Corequisites:{' '}
                        {subject.corequisites.join(', ') || 'None'}.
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
        </div>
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

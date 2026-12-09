'use client';
import { memo, useMemo, useState } from 'react';
import {
  CalendarDays,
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
}: {
  data: RecordData;
  save: (d: RecordData) => Promise<boolean>;
  busy: boolean;
}) {
  const [draft, setDraft] = useState<RecordData>(() => structuredClone(data)),
    [error, setError] = useState(''),
    [termCount, setTermCount] = useState(
      Math.max(2, ...data.plan.map((t) => t.term + 1)),
    ),
    [activeTerm, setActiveTerm] = useState(0),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all');
  useUnsavedChanges(JSON.stringify(draft) !== JSON.stringify(data));
  const evaluation = useMemo(() => evaluatePlan(draft), [draft]);
  const projection = useMemo(() => projectPath(draft), [draft]);
  const used = new Set(draft.plan.flatMap((t) => t.codes));
  const candidates = draft.curriculum.subjects
    .filter(
      (s) =>
        !['completed', 'current'].includes(statusOf(draft.statuses, s.code)) &&
        !used.has(s.code) &&
        (s.code + ' ' + s.name).toLowerCase().includes(search.toLowerCase()),
    )
    .map((s) => ({
      s,
      result: candidateEligibility(draft, s.code, activeTerm),
    }))
    .filter((c) => filter === 'all' || c.result.eligible);
  function changePlan(plan: Plan) {
    setDraft((d) => ({ ...d, plan }));
  }
  function generate() {
    const suggested = forecast(draft);
    changePlan(suggested.plan);
    setTermCount(Math.max(2, suggested.plan.length));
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
  const totalUnits = draft.plan
    .flatMap((t) => t.codes)
    .reduce(
      (n, c) =>
        n + (draft.curriculum.subjects.find((s) => s.code === c)?.units ?? 0),
      0,
    );
  return (
    <div className="stack">
      <section className="section-block settings-panel">
        <div className="section-heading">
          <h2>Planning assumptions</h2>
          <CalendarDays size={20} />
        </div>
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
          Prescribed loads come from each curriculum year and term, including
          Summer. They are not official maximum enrollment limits. The starting
          curriculum year is a planning position, not a standing confirmation.
          Graduation projections assume future passes and fulfillment of
          standing requirements; eligibility warnings remain separate.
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
      </section>
      <div className="action-bar soft-panel planning-summary">
        <div>
          <p className="eyebrow">PLANNING</p>
          <strong className="unit-total">
            {totalUnits} <span>units planned</span>
          </strong>
          <p className="muted">
            {used.size} subjects ·{' '}
            {draft.plan.filter((t) => t.codes.length).length} semesters
          </p>
        </div>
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
      {error && <Notice tone="warning">{error}</Notice>}
      {evaluation.conditional.length > 0 && (
        <Notice tone="warning">
          Conditional plan: {evaluation.conditional.join(', ')}. Standing or an
          earlier conditional pass must be verified before enrollment. Projected
          progress is conditional.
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
      <TermNavigation
        label="Planned semesters"
        activeTerm={activeTerm}
        onSelect={setActiveTerm}
        terms={Array.from({ length: termCount }, (_, term) => {
          const termPlan = evaluation.terms.find((t) => t.term === term);
          return {
            term,
            label: termLabel(draft.settings, term),
            units: termPlan?.units ?? 0,
            subjectCount: termPlan?.entries.length ?? 0,
          };
        })}
      />
      <div className="planning-layout">
        <div className="planner-timeline">
          <p className="eyebrow">MY PLANNED SEMESTER</p>
          {Array.from({ length: termCount }, (_, term) => term)
            .filter((term) => term === activeTerm)
            .map((term) => {
              const planned =
                draft.plan.find((t) => t.term === term)?.codes ?? [];
              const termEvaluation = evaluation.terms.find(
                (t) => t.term === term,
              );
              const progress =
                termEvaluation ??
                evaluatePlan(draft, [
                  ...draft.plan.filter((t) => t.term < term),
                  { term, codes: [] },
                ]).terms.at(-1)!;
              return (
                <section
                  className={
                    'soft-panel planned-term' +
                    (activeTerm === term ? ' active-term' : '')
                  }
                  key={term}
                >
                  <header className="section-heading">
                    <div>
                      <p className="eyebrow">FUTURE TERM {term + 1}</p>
                      <h2>{termLabel(draft.settings, term)}</h2>
                    </div>
                    <Button
                      variant={activeTerm === term ? 'secondary' : 'outline'}
                      onClick={() => setActiveTerm(term)}
                      aria-pressed={activeTerm === term}
                    >
                      {activeTerm === term ? 'Adding Subjects' : 'Add Subject'}
                    </Button>
                  </header>
                  {planned.length ? (
                    <div className="stack">
                      {planned.map((code) => {
                        const s = draft.curriculum.subjects.find(
                          (s) => s.code === code,
                        )!;
                        const entry = termEvaluation?.entries.find(
                          (e) => e.code === code,
                        );
                        return (
                          <div className="planned-subject" key={code}>
                            <div className="planned-subject-info">
                              <CourseCode code={s.code} />
                              <p>{s.name}</p>
                              <span className="muted">
                                {s.units} units
                              </span>{' '}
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
                                value={String(term)}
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
                    <Blank title="Ready to build this semester">
                      {activeTerm === term
                        ? 'Add subjects from the available list.'
                        : 'Select Add Subject to plan this semester.'}
                    </Blank>
                  )}
                  <footer className="term-footer">
                    <div className="row">
                      <strong className="unit-total">
                        {termEvaluation?.units ?? 0}{' '}
                        <span>/ {planningLoad(draft, term)} units</span>
                      </strong>
                      <span>{progress.progress}% projected completion</span>
                    </div>
                    <Progress
                      value={progress.progress}
                      aria-label={'Projected progress after term ' + (term + 1)}
                    />
                    <small>
                      {progress.completedUnits} completed units ·{' '}
                      {progress.remainingUnits} remaining
                    </small>
                    {progress.explanations.map((reason) => (
                      <p className="muted" key={reason}>
                        {reason}
                      </p>
                    ))}
                  </footer>
                </section>
              );
            })}
          {termCount < 24 && (
            <Button
              variant="outline"
              onClick={() => {
                setActiveTerm(termCount);
                setTermCount((n) => n + 1);
              }}
            >
              <Plus />
              Add future semester
            </Button>
          )}
        </div>
        <aside className="soft-panel candidate-panel">
          <p className="eyebrow">AVAILABLE SUBJECTS</p>
          <h2>Add to Term {activeTerm + 1}</h2>
          <p className="muted">{termLabel(draft.settings, activeTerm)}</p>
          <Input
            aria-label="Search candidate subjects"
            placeholder="Search code or title"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Choice
            label="Candidate eligibility filter"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All unplanned subjects' },
              { value: 'eligible', label: 'Eligible or conditional this term' },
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
    </div>
  );
}
export const Simulator = memo(function Simulator({
  data,
}: {
  data: RecordData;
}) {
  const [action, setAction] = useState<Scenario['action']>('fail'),
    [code, setCode] = useState(''),
    [term, setTerm] = useState(1),
    [resetKey, setResetKey] = useState(0);
  const baseline = useMemo(() => projectPath(data), [data]);
  const baselineStats = useMemo(() => summary(data), [data]);
  const subjects = useMemo(() => {
    const planned = new Set(
      (action === 'add'
        ? data.plan
        : data.plan.length
          ? data.plan
          : baseline.plan
      ).flatMap((t) => t.codes),
    );
    return data.curriculum.subjects.filter((s) =>
      action === 'pass'
        ? statusOf(data.statuses, s.code) === 'current'
        : action === 'remove'
          ? planned.has(s.code)
          : action === 'add'
            ? !planned.has(s.code) &&
              !['completed', 'current'].includes(
                statusOf(data.statuses, s.code),
              )
            : statusOf(data.statuses, s.code) !== 'completed',
    );
  }, [data, action, baseline.plan]);
  const chosen = subjects.some((s) => s.code === code)
    ? code
    : (subjects[0]?.code ?? '');
  const scenario = useMemo(
    () => (chosen ? simulate(data, { code: chosen, action, term }) : null),
    [data, chosen, action, term],
  );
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
    <div className="stack">
      <div className="simulation-banner">
        <FlaskConical />
        <div>
          <strong>Simulation Mode</strong>
          <p>Explore a change without changing your record.</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setAction('fail');
            setCode('');
            setTerm(1);
            setResetKey((key) => key + 1);
          }}
        >
          Reset scenario
        </Button>
      </div>
      <section className="simulator-controls">
        <div>
          <p className="field-label">What if I…</p>
          <Choice
            label="Scenario action"
            value={action}
            onChange={(v) => setAction(v as Scenario['action'])}
            options={[
              { value: 'fail', label: 'Fail a subject' },
              { value: 'delay', label: 'Delay a subject' },
              { value: 'move', label: 'Move a subject to a term' },
              { value: 'pass', label: 'Pass a current subject' },
              { value: 'add', label: 'Add an unplanned subject' },
              { value: 'remove', label: 'Remove a planned subject' },
            ]}
          />
        </div>
        <div>
          <p className="field-label">Subject</p>
          <Choice
            label="Scenario subject"
            value={chosen}
            onChange={setCode}
            options={subjects.map((s) => ({
              value: s.code,
              label: s.code + ' · ' + s.name,
            }))}
          />
        </div>
        {['delay', 'move', 'add'].includes(action) && (
          <div>
            <p className="field-label">Target semester</p>
            <Choice
              label="Scenario target term"
              value={String(term)}
              onChange={(v) => setTerm(Number(v))}
              options={Array.from({ length: 24 }, (_, i) => ({
                value: String(i),
                label: 'Term ' + (i + 1) + ' · ' + termLabel(data.settings, i),
              }))}
            />
          </div>
        )}
      </section>
      {action === 'remove' && (
        <Notice>
          The simulation looks for a later semester that fits your plan.
        </Notice>
      )}
      {!scenario ? (
        <Blank title="No subjects available for this scenario">
          Choose another action.
        </Blank>
      ) : (
        <>
          <p className="comparison-label">
            Current Path <ArrowRight size={16} /> Simulated Path
          </p>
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
            className="accent-panel stack"
            aria-label="Graduation impact"
            aria-live="polite"
          >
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
                : 'Compared with your current projection above. Estimates assume future passes and fulfillment of standing requirements.'}{' '}
              Your saved academic record is unchanged.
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
          <div className="two-columns">
            <details
              className="section-block"
              key={action + ':' + chosen + ':' + term}
            >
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
                {prerequisiteEdges(data.curriculum.subjects, chosen).map(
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
            <section className="section-block">
              {eligibilityChanges.length > 0 && (
                <h2>Eligibility changes ({eligibilityChanges.length})</h2>
              )}
              {eligibilityChanges.map((s) => (
                <div className="record-line" key={s.code}>
                  <div>
                    <CourseCode code={s.code} />
                    <p>{s.name}</p>
                  </div>
                  <span>
                    {scenario.summary.eligible.some((e) => e.code === s.code)
                      ? 'Newly eligible'
                      : 'No longer eligible'}
                  </span>
                </div>
              ))}
              {!eligibilityChanges.length && (
                <p className="muted">No eligibility changes today.</p>
              )}
            </section>
          </div>
          <SimulatedPlanView
            key={action + ':' + chosen + ':' + term + ':' + resetKey}
            data={data}
            scenario={scenario}
            evaluation={evaluation}
            baselineStats={baselineStats}
            baselinePlan={baseline.plan}
          />
        </>
      )}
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

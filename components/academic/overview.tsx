'use client';

import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  Download,
  Info,
  LockKeyhole,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  descendants,
  graduationLabel,
  matchesSubject,
  prerequisiteChain,
  statusOf,
  termLabel,
  type RecordData,
  type Subject,
  type summary,
  type projectPath,
} from '@/lib/academic';
import {
  Blank,
  Choice,
  CourseCode,
  CourseRow,
  Notice,
  Pill,
  filterOptions,
  statusLabels,
} from './shared';

type Stats = ReturnType<typeof summary>;
type Path = ReturnType<typeof projectPath>;
type SelectSubject = (subject: Subject) => void;
type TermGroup = {
  id: string;
  year: number;
  semester: number;
  subjects: Subject[];
};

export function Artwork({
  name,
  className = '',
}: {
  name: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line next/no-img-element -- These small WebP assets are already optimized locally.
    <img
      className={'acad-art ' + className}
      src={'/assets/acadpath/' + name + '.webp'}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function ProgramSummary({
  data,
  stats,
  completed = false,
}: {
  data: RecordData;
  stats: Stats;
  completed?: boolean;
}) {
  return (
    <dl className="academic-program-summary tint-green">
      <div className="program-summary-title">
        <Artwork name="map-program" />
        <div>
          <dt>Program</dt>
          <dd>
            {(data.curriculum.program ?? data.curriculum.name).replace(
              /^Bachelor of Science in\s+/i,
              'BS in ',
            )}
          </dd>
        </div>
      </div>
      <div>
        <dt>Total units</dt>
        <dd>{stats.totalUnits}</dd>
      </div>
      <div>
        <dt>Total subjects</dt>
        <dd>{data.curriculum.subjects.length}</dd>
      </div>
      {completed && (
        <div>
          <dt>Completed</dt>
          <dd>{stats.completed.length}</dd>
        </div>
      )}
      <div className="program-summary-progress">
        <dt>Progress</dt>
        <dd>{stats.progress}%</dd>
        <Progress
          value={stats.progress}
          aria-label="Earned academic progress"
        />
      </div>
    </dl>
  );
}

function groupTerms(subjects: Subject[]) {
  const terms = new Map<string, TermGroup>();
  for (const subject of subjects) {
    const id = subject.year + ':' + subject.semester;
    const term = terms.get(id) ?? {
      id,
      year: subject.year,
      semester: subject.semester,
      subjects: [],
    };
    term.subjects.push(subject);
    terms.set(id, term);
  }
  return [...terms.values()].sort(
    (a, b) => a.year - b.year || a.semester - b.semester,
  );
}

function termName(semester: number) {
  return semester === 3
    ? 'Summer'
    : semester === 1
      ? '1st Semester'
      : '2nd Semester';
}

const quickActions = [
  {
    target: 'planner',
    title: 'Plan Semester',
    description: 'Build your next semester',
    artwork: 'home-planner',
    tone: 'green',
  },
  {
    target: 'simulator',
    title: 'Simulate What If',
    description: 'Explore different scenarios',
    artwork: 'home-simulator',
    tone: 'pink',
  },
  {
    target: 'map',
    title: 'View Course Map',
    description: 'Trace your prerequisites',
    artwork: 'home-map',
    tone: 'yellow',
  },
  {
    target: 'review',
    title: 'View Curriculum',
    description: 'Browse program requirements',
    artwork: 'home-curriculum',
    tone: 'green',
  },
] as const;

export function Dashboard({
  data,
  stats,
  path,
  editStatuses,
  select,
  navigate,
}: {
  data: RecordData;
  stats: Stats;
  path: Path;
  editStatuses: () => void;
  select: SelectSubject;
  navigate: (page: 'review' | 'planner' | 'map' | 'simulator') => void;
}) {
  const next = data.plan.reduce<RecordData['plan'][number] | undefined>(
    (first, term) =>
      term.codes.length && (!first || term.term < first.term) ? term : first,
    undefined,
  );
  const current = groupTerms(stats.current);
  const blockers = useMemo(() => {
    const unfinished = new Set(
      data.curriculum.subjects
        .filter((s) => statusOf(data.statuses, s.code) !== 'completed')
        .map((s) => s.code),
    );
    return data.curriculum.subjects
      .filter((s) => unfinished.has(s.code))
      .map((subject) => ({
        subject,
        count: descendants(data.curriculum.subjects, subject.code).filter(
          (code) => unfinished.has(code),
        ).length,
      }))
      .filter(({ count }) => count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 2);
  }, [data]);
  return (
    <div className="reference-stack">
      <section className="home-actions" aria-label="Quick actions">
        {quickActions.map(({ target, title, description, artwork, tone }) => (
          <button
            type="button"
            className={'quick-action tint-' + tone}
            key={target}
            onClick={() => navigate(target)}
          >
            <Artwork name={artwork} />
            <span className="quick-title">{title}</span>
            <span className="quick-description">{description}</span>
            <ArrowRight className="tile-arrow" aria-hidden="true" />
          </button>
        ))}
      </section>
      <div className="home-overview">
        <section className="reference-panel home-status">
          <h2>My Academic Status</h2>
          <p className="muted">
            {data.curriculum.program ?? data.curriculum.name}
          </p>
          <div className="home-progress">
            <div className="row">
              <span>Progress</span>
              <strong>
                {stats.completedUnits} / {stats.totalUnits} units
              </strong>
            </div>
            <Progress value={stats.progress} aria-label="Academic completion" />
          </div>
          <dl className="home-metrics">
            <div>
              <dd>{stats.progress}%</dd>
              <dt>Completion</dt>
            </div>
            <div>
              <dd>
                {current.length === 1
                  ? termName(current[0].semester)
                  : current.length
                    ? 'Multiple terms'
                    : 'Unmarked'}
              </dd>
              <dt>Current term</dt>
            </div>
            <div>
              <dd>{graduationLabel(data, path.graduation)}</dd>
              <dt>Projected graduation</dt>
            </div>
          </dl>
          {current.length > 0 && (
            <details className="home-current">
              <summary>
                Currently taking · {stats.current.length} subjects
              </summary>
              {stats.current.map((subject) => (
                <CourseRow
                  key={subject.code}
                  subject={subject}
                  onSelect={select}
                />
              ))}
            </details>
          )}
          <Button variant="outline" onClick={editStatuses}>
            Update subject statuses <ArrowRight />
          </Button>
        </section>
        <section className="reference-panel home-schedule">
          <h2>
            <CalendarDays aria-hidden="true" /> My Schedule
          </h2>
          <p className="muted">Class times aren’t available in AcadPath.</p>
          <div className="home-plan tint-green">
            <div className="row">
              <div>
                <p className="eyebrow">MY PLANNED SEMESTER</p>
                <h3>{termLabel(data.settings, next?.term ?? 0)}</h3>
              </div>
              <BookOpen aria-hidden="true" />
            </div>
            <p className="muted">{next?.codes.length ?? 0} subjects added</p>
            {next?.codes.slice(0, 3).map((code) => {
              const subject = data.curriculum.subjects.find(
                (item) => item.code === code,
              );
              return (
                subject && (
                  <CourseRow key={code} subject={subject} onSelect={select} />
                )
              );
            })}
          </div>
          <Button onClick={() => navigate('planner')}>
            Go to Semester Planner <ArrowRight />
          </Button>
        </section>
      </div>
      {stats.conditional.length > 0 && (
        <Notice tone="warning">
          {stats.conditional.length} subjects have conditional eligibility.
          Verify their standing requirements in Curriculum before enrollment.
        </Notice>
      )}
      {path.warnings.length > 0 && (
        <Notice tone="warning">
          Saved plan has conflicts.{' '}
          <button className="text-button" onClick={() => navigate('planner')}>
            Review plan
          </button>
        </Notice>
      )}
      <details className="reference-panel home-path">
        <summary>
          <strong>Next steps</strong>
          <span>
            {stats.eligible.length} eligible · {stats.remainingUnits} units
            remaining
          </span>
        </summary>
        <div className="two-columns">
          <section>
            <h3>Can Take Next</h3>
            {stats.eligible.slice(0, 5).map((subject) => (
              <CourseRow
                key={subject.code}
                subject={subject}
                onSelect={select}
              />
            ))}
            {!stats.eligible.length && (
              <p className="muted">
                {stats.remaining
                  ? 'No subjects eligible yet.'
                  : 'Curriculum complete.'}
              </p>
            )}
            {stats.eligible.length > 5 && (
              <Button variant="ghost" onClick={() => navigate('map')}>
                See all in Course Map <ArrowRight />
              </Button>
            )}
          </section>
          <section>
            <h3>Blocking Your Path</h3>
            {blockers.map(({ subject, count }) => (
              <CourseRow
                key={subject.code}
                subject={subject}
                onSelect={select}
                detail={count + ' downstream subjects'}
              />
            ))}
            {!blockers.length && (
              <p className="muted">No remaining prerequisite chains.</p>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}

export function CurriculumOverview({
  data,
  stats,
  source,
  select,
  edit,
  replace,
}: {
  data: RecordData;
  stats: Stats;
  source: { url: string; filename: string } | null;
  select: SelectSubject;
  edit: () => void;
  replace: () => void;
}) {
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'terms' | 'all'>('terms');
  const terms = useMemo(
    () => groupTerms(data.curriculum.subjects),
    [data.curriculum.subjects],
  );
  const query = search.trim().toLocaleLowerCase();
  const matches = (s: Subject) =>
    (s.code + ' ' + s.name).toLocaleLowerCase().includes(query);
  const browseId = useId();
  const sourceId = useId();
  const scrollTo = (id: string) => {
    const target = document.getElementById(id);
    target?.scrollIntoView({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  };
  return (
    <div className="reference-stack">
      <dl className="program-strip tint-green">
        <div>
          <dt>Program</dt>
          <dd>{data.curriculum.program ?? data.curriculum.name}</dd>
        </div>
        <div>
          <dt>Catalog year</dt>
          <dd>{data.curriculum.curriculumYear ?? 'Unspecified'}</dd>
        </div>
        <div>
          <dt>Total units</dt>
          <dd>
            <span className="pill current">{stats.totalUnits}</span>
          </dd>
        </div>
      </dl>
      <div className="curriculum-shortcuts">
        {[
          {
            title: 'Browse Curriculum',
            copy: 'Review your subjects by semester.',
            art: 'curriculum-browse',
            tone: 'green',
            run: () => scrollTo(browseId),
          },
          {
            title: 'View Prospectus',
            copy: 'See the source for your curriculum.',
            art: 'curriculum-document',
            tone: 'yellow',
            run: () => scrollTo(sourceId),
          },
          {
            title: 'Verify Curriculum',
            copy: 'Review subject status and requirements.',
            art: 'curriculum-verify',
            tone: 'pink',
            run: edit,
          },
        ].map((tile) => (
          <button
            className={'curriculum-tile tint-' + tile.tone}
            key={tile.title}
            onClick={tile.run}
          >
            <Artwork name={tile.art} />
            <span>
              <strong>{tile.title}</strong>
              <small>{tile.copy}</small>
            </span>
            <ArrowRight className="tile-arrow" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="curriculum-layout">
        <section
          className="reference-panel curriculum-browse"
          id={browseId}
          tabIndex={-1}
        >
          <div className="section-heading">
            <h2>Program Curriculum</h2>
          </div>
          <div className="browse-controls">
            <fieldset className="view-switch" aria-label="Curriculum view">
              <button
                onClick={() => setMode('terms')}
                aria-pressed={mode === 'terms'}
              >
                By Semester
              </button>
              <button
                onClick={() => setMode('all')}
                aria-pressed={mode === 'all'}
              >
                All Subjects
              </button>
            </fieldset>
            <div className="reference-search">
              <Search aria-hidden="true" />
              <Input
                aria-label="Search curriculum subjects"
                placeholder="Search subjects"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          {mode === 'all' ? (
            <SubjectTable
              subjects={data.curriculum.subjects.filter(matches)}
              data={data}
              select={select}
            />
          ) : (
            <div className="curriculum-terms">
              {terms.map((term, index) => {
                const subjects = term.subjects.filter(matches);
                if (!subjects.length) return null;
                return (
                  <details
                    key={term.id + (query ? ':search' : '')}
                    open={!!query || index === 0}
                    className="curriculum-term"
                  >
                    <summary>
                      <ChevronRight aria-hidden="true" />
                      <strong>
                        {termName(term.semester)}{' '}
                        <small>· Year {term.year}</small>
                      </strong>
                      <span>
                        {subjects.length} subjects ·{' '}
                        {subjects.reduce((n, s) => n + s.units, 0)} units
                      </span>
                    </summary>
                    <SubjectTable
                      subjects={subjects}
                      data={data}
                      select={select}
                    />
                  </details>
                );
              })}
            </div>
          )}
          {query &&
            !data.curriculum.subjects.some(matches) &&
            mode === 'terms' && (
              <p className="table-empty">No matching subjects.</p>
            )}
        </section>
        <div className="reference-stack">
          <section className="reference-panel curriculum-summary">
            <h2>Curriculum Summary</h2>
            <div className="completion-figure">
              <div
                className="completion-ring"
                style={
                  {
                    '--completion': stats.progress + '%',
                  } as React.CSSProperties
                }
              >
                <strong>{stats.progress}%</strong>
              </div>
              <dl>
                <div>
                  <dt>
                    <i className="green-dot" /> Completed
                  </dt>
                  <dd>{stats.completedUnits} units</dd>
                </div>
                <div>
                  <dt>
                    <i className="yellow-dot" /> In progress
                  </dt>
                  <dd>
                    {stats.current.reduce((n, s) => n + s.units, 0)} units
                  </dd>
                </div>
                <div>
                  <dt>
                    <i className="pink-dot" /> Remaining
                  </dt>
                  <dd>
                    {stats.remainingUnits -
                      stats.current.reduce((n, s) => n + s.units, 0)}{' '}
                    units
                  </dd>
                </div>
              </dl>
            </div>
            <div className="curriculum-counts">
              <span className="tint-green">
                <strong>{stats.completed.length}</strong> Completed
              </span>
              <span className="tint-yellow">
                <strong>{stats.current.length}</strong> In progress
              </span>
              <span className="tint-pink">
                <strong>{stats.remaining - stats.current.length}</strong>{' '}
                Remaining
              </span>
            </div>
          </section>
          <section
            className="reference-panel curriculum-source"
            id={sourceId}
            tabIndex={-1}
          >
            <Artwork name="prospectus-document" />
            <div>
              <h2>Prospectus</h2>
              <p className="muted">
                {data.curriculum.prospectus?.filename ??
                  'No source file on record'}
              </p>
              {source ? (
                <a
                  className="asset-download"
                  href={source.url}
                  download={source.filename}
                >
                  <Download size={16} /> Download Prospectus
                </a>
              ) : (
                <p className="muted">
                  Original file unavailable. Upload and confirm the prospectus
                  to enable downloading.
                </p>
              )}
              <Button variant="outline" size="sm" onClick={replace}>
                Replace Prospectus
              </Button>
            </div>
          </section>
          <section className="reference-panel curriculum-source">
            <Artwork name="verification-shield" />
            <div>
              <h2>Curriculum Verification</h2>
              <p className="muted">
                Update your subject statuses, standing confirmations and
                elective credits.
              </p>
              <Button size="sm" onClick={edit}>
                Review and verify
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function SubjectTable({
  subjects,
  data,
  select,
  state,
  map,
}: {
  subjects: Subject[];
  data: RecordData;
  select: SelectSubject;
  state?: Map<string, string>;
  map?: boolean;
}) {
  return (
    <Table className={'reference-table' + (map ? ' map-table' : '')}>
      <TableHeader>
        <TableRow>
          <TableHead>Code</TableHead>
          <TableHead>Subject title</TableHead>
          <TableHead>Units</TableHead>
          {map && <TableHead>Prerequisites</TableHead>}
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {subjects.map((s) => (
          <TableRow key={s.code}>
            <TableCell>
              <button
                className="course-open"
                onClick={() => select(s)}
                aria-label={'View ' + s.code}
              >
                <CourseCode code={s.code} />
              </button>
            </TableCell>
            <TableCell>{s.name}</TableCell>
            <TableCell>{s.units}</TableCell>
            {map && (
              <TableCell>
                <span className="prereq-codes">
                  {s.prerequisites.length
                    ? s.prerequisites.map((code) => (
                        <CourseCode key={code} code={code} />
                      ))
                    : '—'}
                </span>
              </TableCell>
            )}
            <TableCell>
              <Pill
                status={state?.get(s.code) ?? statusOf(data.statuses, s.code)}
              />
            </TableCell>
          </TableRow>
        ))}
        {!subjects.length && (
          <TableRow>
            <TableCell colSpan={map ? 5 : 4}>No matching subjects.</TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

export function CurriculumMap({
  data,
  stats,
  select,
}: {
  data: RecordData;
  stats: Stats;
  select: SelectSubject;
}) {
  const [simplified, setSimplified] = useState(true);
  const simplifyHelp = useId();
  const [view, setView] = useState<'flow' | 'list'>('flow');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [focus, setFocus] = useState('');
  const [termId, setTermId] = useState('all');
  const [listTermId, setListTermId] = useState('');
  const terms = useMemo(
    () => groupTerms(data.curriculum.subjects),
    [data.curriculum.subjects],
  );
  const current = groupTerms(stats.current);
  const activeTerm =
    terms.find((term) => term.id === listTermId) ??
    terms.find((term) => term.id === current[0]?.id) ??
    terms[0];
  const states = useMemo(() => {
    const map = new Map<string, string>();
    const planned = new Set(data.plan.flatMap((term) => term.codes));
    for (const [group, status] of [
      [stats.eligible, 'eligible'],
      [stats.conditional, 'conditional'],
      [stats.blocked, 'blocked'],
    ] as const) {
      for (const s of group) {
        const recorded = statusOf(data.statuses, s.code);
        map.set(
          s.code,
          recorded !== 'remaining'
            ? recorded
            : planned.has(s.code)
              ? 'Planned'
              : status,
        );
      }
    }
    return map;
  }, [data.plan, data.statuses, stats]);
  const trace = useMemo(
    () =>
      focus
        ? {
            upstream: new Set(
              prerequisiteChain(data.curriculum.subjects, focus),
            ),
            downstream: new Set(descendants(data.curriculum.subjects, focus)),
          }
        : null,
    [data.curriculum.subjects, focus],
  );
  const shown = useMemo(
    () =>
      new Set(
        data.curriculum.subjects
          .filter((s) =>
            matchesSubject(
              s,
              data.statuses,
              search,
              filter,
              data.standingChecks,
            ),
          )
          .map((s) => s.code),
      ),
    [
      data.curriculum.subjects,
      data.statuses,
      data.standingChecks,
      search,
      filter,
    ],
  );
  const visibleCodes = useMemo(() => {
    if (termId === 'all') return shown;
    return new Set(
      terms
        .find((term) => term.id === termId)
        ?.subjects.filter((subject) => shown.has(subject.code))
        .map((subject) => subject.code),
    );
  }, [shown, termId, terms]);
  const hiddenTrace =
    trace &&
    [focus, ...trace.upstream, ...trace.downstream].some(
      (code) => !visibleCodes.has(code),
    );
  const listTerms = terms.filter((term) =>
    term.subjects.some((s) => shown.has(s.code)),
  );
  const listTerm =
    listTerms.find((term) => term.id === activeTerm?.id) ?? listTerms[0];
  const displayTerm = (term: TermGroup) =>
    termName(term.semester) + ' · Year ' + term.year;
  return (
    <div className="reference-stack course-map-view">
      <div className="map-metrics">
        <div className="tint-green">
          <Artwork name="map-program" />
          <span>
            Program
            <strong>
              {(data.curriculum.program ?? data.curriculum.name).replace(
                /^Bachelor of Science in\s+/i,
                'BS in ',
              )}
            </strong>
          </span>
        </div>
        <div className="tint-yellow">
          <Artwork name="map-units" />
          <span>
            Total Units<strong>{stats.totalUnits}</strong>
          </span>
        </div>
        <div className="tint-pink">
          <Artwork name="map-completed" />
          <span>
            Completed<strong>{stats.completedUnits} units</strong>
          </span>
        </div>
        <div className="tint-green">
          <span>
            Progress<strong>{stats.progress}%</strong>
            <Progress value={stats.progress} aria-label="Curriculum progress" />
          </span>
        </div>
      </div>
      <div className="map-controls">
        <fieldset className="view-switch" aria-label="Course map view">
          <button
            aria-pressed={view === 'flow'}
            onClick={() => setView('flow')}
          >
            Flowchart
          </button>
          <button
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            List
          </button>
        </fieldset>
        <div className="reference-search">
          <Search aria-hidden="true" />
          <Input
            aria-label="Search course map"
            placeholder="Search code or title"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Choice
          label="Filter map status"
          value={filter}
          onChange={setFilter}
          options={filterOptions}
        />
        {view === 'flow' && (
          <Choice
            label="Term view"
            value={termId}
            onChange={setTermId}
            options={[
              { value: 'all', label: 'All terms' },
              ...terms.map((t) => ({ value: t.id, label: displayTerm(t) })),
            ]}
          />
        )}
        {view === 'flow' && (
          <div
            className="map-simplified"
            title="Show nearby prerequisite connections. Tracing reveals the full relationship chain."
          >
            <Switch
              checked={simplified}
              onCheckedChange={setSimplified}
              aria-label="Simplified View"
              aria-describedby={simplifyHelp}
            />
            <span aria-hidden="true">Simplified View</span>
            <Info size={16} aria-hidden="true" />
            <span className="sr-only" id={simplifyHelp}>
              Show nearby prerequisite connections. Tracing reveals the full
              relationship chain.
            </span>
          </div>
        )}
      </div>
      {view === 'list' ? (
        <div className="map-list-layout">
          <nav
            className="reference-panel map-term-list"
            aria-label="Curriculum structure"
          >
            <h2>Curriculum Structure</h2>
            {listTerms.map((term) => (
              <button
                key={term.id}
                aria-pressed={listTerm?.id === term.id}
                onClick={() => setListTermId(term.id)}
              >
                <span>
                  <strong>{termName(term.semester)}</strong>
                  <small>Curriculum year {term.year}</small>
                </span>
                <ChevronRight aria-hidden="true" />
              </button>
            ))}
          </nav>
          <section className="reference-panel map-list-table">
            {listTerm ? (
              <>
                <div className="section-heading">
                  <div>
                    <h2>{displayTerm(listTerm)}</h2>
                    <p className="muted">
                      {listTerm.subjects.reduce((n, s) => n + s.units, 0)} units
                      · {listTerm.subjects.length} subjects
                    </p>
                  </div>
                  {current.some((term) => term.id === listTerm.id) && (
                    <span className="pill current">Currently taking</span>
                  )}
                </div>
                <SubjectTable
                  subjects={listTerm.subjects.filter((s) => shown.has(s.code))}
                  data={data}
                  select={select}
                  state={states}
                  map
                />
              </>
            ) : (
              <Blank title="No matching subjects">
                Try another status or search term.
              </Blank>
            )}
          </section>
        </div>
      ) : (
        <>
          <div className="map-graph-tools">
            <div className="map-legend" aria-label="Course map statuses">
              {(
                [
                  ['completed', 'Completed'],
                  ['current', 'Currently taking'],
                  ['planned', 'Planned'],
                  ['blocked', 'Locked'],
                ] as const
              ).map(([status, label]) => (
                <span key={status} data-status={status}>
                  <i aria-hidden="true" />
                  {label}
                </span>
              ))}
            </div>
            <Choice
              label="Highlight prerequisite chain"
              value={focus}
              onChange={setFocus}
              options={[
                { value: '', label: 'Trace a prerequisite' },
                ...data.curriculum.subjects.map((s) => ({
                  value: s.code,
                  label: s.code + ' · ' + s.name,
                })),
              ]}
            />
          </div>
          {trace && (
            <Notice>
              <strong>{focus}</strong> · {trace.upstream.size} prerequisites ·{' '}
              {trace.downstream.size} downstream subjects.
              {hiddenTrace && (
                <button
                  className="text-button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                    setTermId('all');
                  }}
                >
                  Show full trace
                </button>
              )}
              <button className="text-button" onClick={() => setFocus('')}>
                Clear trace
              </button>
            </Notice>
          )}
          <PrerequisiteFlow
            terms={terms}
            shown={visibleCodes}
            trace={trace}
            focus={focus}
            simplified={simplified}
            data={data}
            states={states}
            select={select}
          />
        </>
      )}
    </div>
  );
}

type FlowNode = {
  x: number;
  y: number;
  width: number;
  bottom: number;
  row: number;
  term: number;
  termTop: number;
  termBottom: number;
};

type FlowEdge = {
  source: string;
  target: string;
  from: FlowNode;
  to: FlowNode;
  highlighted: boolean;
  nearby: boolean;
};

function roundedPath(points: [number, number][]) {
  const vertices = points.filter(
    ([x, y], i) => i === 0 || x !== points[i - 1][0] || y !== points[i - 1][1],
  );
  const toward = (
    [x, y]: [number, number],
    [a, b]: [number, number],
    radius: number,
  ) => [x + Math.sign(a - x) * radius, y + Math.sign(b - y) * radius].join(' ');
  let path = 'M ' + vertices[0].join(' ');
  for (let i = 1; i < vertices.length - 1; i++) {
    const previous = vertices[i - 1];
    const corner = vertices[i];
    const next = vertices[i + 1];
    const radius = Math.min(
      7,
      Math.hypot(corner[0] - previous[0], corner[1] - previous[1]) / 2,
      Math.hypot(next[0] - corner[0], next[1] - corner[1]) / 2,
    );
    path +=
      ' L ' +
      toward(corner, previous, radius) +
      ' Q ' +
      corner.join(' ') +
      ' ' +
      toward(corner, next, radius);
  }
  return path + ' L ' + vertices.at(-1)!.join(' ');
}

function selectNearbyEdges(edges: FlowEdge[]) {
  const selected: FlowEdge[] = [];
  const targets = new Set<string>();
  const candidates = edges
    .filter((edge) => edge.nearby)
    .sort((a, b) => Math.abs(a.from.x - a.to.x) - Math.abs(b.from.x - b.to.x));
  for (const edge of candidates) {
    if (targets.has(edge.target)) continue;
    const crosses = selected.some(
      (other) =>
        other.from.term === edge.from.term &&
        other.to.term === edge.to.term &&
        (other.from.x - edge.from.x) * (other.to.x - edge.to.x) < 0,
    );
    if (!crosses) {
      selected.push(edge);
      targets.add(edge.target);
    }
  }
  return selected;
}

function routeEdges(edges: FlowEdge[], width: number) {
  const outgoing = new Map<string, FlowEdge[]>();
  const incoming = new Map<string, FlowEdge[]>();
  const nearby = new Map<number, FlowEdge[]>();
  const laneFor = (edge: FlowEdge) =>
    edge.from.term === edge.to.term ? edge.from.bottom : edge.from.termBottom;
  const distant = edges.filter((edge) => !edge.nearby);
  const distantExits = new Map<number, FlowEdge[]>();
  const distantEntries = new Map<number, FlowEdge[]>();

  for (const edge of edges) {
    const exits = outgoing.get(edge.source) ?? [];
    const entries = incoming.get(edge.target) ?? [];
    exits.push(edge);
    entries.push(edge);
    outgoing.set(edge.source, exits);
    incoming.set(edge.target, entries);
    if (edge.nearby) {
      const lane = nearby.get(laneFor(edge)) ?? [];
      lane.push(edge);
      nearby.set(laneFor(edge), lane);
    } else {
      const exitLane = distantExits.get(edge.from.row) ?? [];
      const entryLane = distantEntries.get(edge.to.row) ?? [];
      exitLane.push(edge);
      entryLane.push(edge);
      distantExits.set(edge.from.row, exitLane);
      distantEntries.set(edge.to.row, entryLane);
    }
  }

  for (const exits of outgoing.values()) exits.sort((a, b) => a.to.x - b.to.x);
  for (const entries of incoming.values())
    entries.sort((a, b) => a.from.x - b.from.x);
  for (const lane of nearby.values()) {
    lane.sort((a, b) => {
      const rightA = a.from.x < a.to.x;
      const rightB = b.from.x < b.to.x;
      const order = a.from.x - b.from.x || a.to.x - b.to.x;
      return Number(rightA) - Number(rightB) || (rightA ? -order : order);
    });
  }

  for (const lane of distantExits.values())
    lane.sort((a, b) => b.from.x - a.from.x);
  for (const lane of distantEntries.values())
    lane.sort((a, b) => b.to.x - a.to.x);

  return edges.map((edge) => {
    const { from, to } = edge;
    const exits = outgoing.get(edge.source)!;
    const entries = incoming.get(edge.target)!;
    const exitIndex = exits.indexOf(edge);
    const entryIndex = entries.indexOf(edge);
    const exitX =
      from.x +
      from.width * (0.24 + (0.52 * (exitIndex + 1)) / (exits.length + 1));
    const entryX =
      to.x +
      to.width * (0.24 + (0.52 * (entryIndex + 1)) / (entries.length + 1));
    const end = to.y - 5;
    if (edge.nearby) {
      const bottom = laneFor(edge);
      const top = from.term === to.term ? to.y : to.termTop;
      const lane = nearby.get(bottom)!;
      const y =
        bottom +
        (top - bottom) *
          (0.3 + (0.37 * (lane.indexOf(edge) + 1)) / (lane.length + 1));
      const exit: [number, number][] = [[exitX, from.bottom]];
      const entry: [number, number][] = [[entryX, end]];
      let startX = exitX;
      let endX = entryX;
      // Wrapped rows leave a continuous gutter beside each column.
      if (from.bottom < bottom) {
        startX =
          from.x + from.width + 2 + (3 * (exitIndex + 1)) / (exits.length + 1);
        const elbow =
          from.bottom + 6 + (5 * (exitIndex + 1)) / (exits.length + 1);
        exit.push([exitX, elbow], [startX, elbow]);
      }
      if (to.y > top) {
        endX =
          to.x + to.width + 2 + (3 * (entryIndex + 1)) / (entries.length + 1);
        const elbow = to.y - 7 - (5 * (entryIndex + 1)) / (entries.length + 1);
        entry.unshift([endX, elbow], [entryX, elbow]);
      }
      return roundedPath([...exit, [startX, y], [endX, y], ...entry]);
    }
    const sourceLane = distantExits.get(from.row)!;
    const targetLane = distantEntries.get(to.row)!;
    const rail =
      width - 4 - (26 * (distant.indexOf(edge) + 1)) / (distant.length + 1);
    const exitY =
      from.bottom +
      5 +
      (10 * (sourceLane.indexOf(edge) + 1)) / (sourceLane.length + 1);
    const entryY =
      to.y -
      6 -
      (10 * (targetLane.indexOf(edge) + 1)) / (targetLane.length + 1);
    return roundedPath([
      [exitX, from.bottom],
      [exitX, exitY],
      [rail, exitY],
      [rail, entryY],
      [entryX, entryY],
      [entryX, end],
    ]);
  });
}

function PrerequisiteFlow({
  terms,
  shown,
  trace,
  focus,
  simplified,
  data,
  states,
  select,
}: {
  terms: TermGroup[];
  shown: Set<string>;
  trace: { upstream: Set<string>; downstream: Set<string> } | null;
  focus: string;
  simplified: boolean;
  data: RecordData;
  states: Map<string, string>;
  select: SelectSubject;
}) {
  const marker = useId();
  const canvas = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<{
    nodes: Map<string, FlowNode>;
    width: number;
  }>({
    nodes: new Map(),
    width: 0,
  });
  const rows = useMemo(
    () =>
      terms
        .map((term, index) => ({
          term,
          index,
          subjects: term.subjects.filter((subject) => shown.has(subject.code)),
        }))
        .filter((row) => row.subjects.length),
    [terms, shown],
  );

  useLayoutEffect(() => {
    const board = canvas.current;
    if (!board) return;
    const cards = Array.from(
      board.querySelectorAll<HTMLButtonElement>('.flow-node'),
    );
    const observer = new ResizeObserver(() => {
      const origin = board.getBoundingClientRect();
      const boxes = cards.map((card) => {
        const rect = card.getBoundingClientRect();
        return {
          code: card.dataset.code!,
          x: rect.left - origin.left,
          y: rect.top - origin.top,
          bottom: rect.bottom - origin.top,
          width: rect.width,
          term: Number(card.dataset.term),
        };
      });
      const rowPositions = [...new Set(boxes.map((box) => box.y))].sort(
        (a, b) => a - b,
      );
      const terms = new Map<number, { top: number; bottom: number }>();
      for (const box of boxes) {
        const range = terms.get(box.term);
        terms.set(box.term, {
          top: Math.min(box.y, range?.top ?? box.y),
          bottom: Math.max(box.bottom, range?.bottom ?? box.bottom),
        });
      }
      setGeometry({
        nodes: new Map(
          boxes.map(({ code, ...box }) => [
            code,
            {
              ...box,
              row: rowPositions.indexOf(box.y),
              termTop: terms.get(box.term)!.top,
              termBottom: terms.get(box.term)!.bottom,
            },
          ]),
        ),
        width: origin.width,
      });
    });
    observer.observe(board);
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [rows]);

  const connections = useMemo(() => {
    const edges: FlowEdge[] = [];
    for (const { subjects } of rows) {
      for (const subject of subjects) {
        const to = geometry.nodes.get(subject.code);
        if (!to) continue;
        for (const source of subject.prerequisites) {
          const from = geometry.nodes.get(source);
          if (!from) continue;
          edges.push({
            source,
            target: subject.code,
            from,
            to,
            highlighted:
              !!trace &&
              ((trace.upstream.has(source) &&
                (subject.code === focus || trace.upstream.has(subject.code))) ||
                ((source === focus || trace.downstream.has(source)) &&
                  trace.downstream.has(subject.code))),
            nearby:
              (to.term === from.term && to.row === from.row + 1) ||
              (to.term === from.term + 1 &&
                Math.abs(from.x - to.x) <=
                  2.5 * Math.max(from.width, to.width)),
          });
        }
      }
    }
    const nearby = simplified ? new Set(selectNearbyEdges(edges)) : null;
    const visible = edges
      .filter((edge) => !nearby || nearby.has(edge) || edge.highlighted)
      .sort((a, b) => Number(a.highlighted) - Number(b.highlighted));
    const paths = routeEdges(visible, geometry.width);
    return visible.map((edge, index) => ({ ...edge, path: paths[index] }));
  }, [rows, geometry, trace, focus, simplified]);

  if (!rows.length)
    return (
      <section
        className="reference-panel flow-board"
        aria-label="Prerequisite flowchart"
      >
        <Blank title="No matching subjects">
          Try another status, term or search.
        </Blank>
      </section>
    );

  return (
    <section
      className="reference-panel flow-board"
      aria-label="Prerequisite flowchart"
    >
      <div className="flow-canvas" ref={canvas}>
        <svg className="flow-lines" aria-hidden="true">
          <defs>
            <marker
              id={marker}
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M 1 1 L 6 4 L 1 7" stroke="context-stroke" fill="none" />
            </marker>
          </defs>
          {connections.map(({ source, target, path, highlighted, nearby }) => (
            <path
              key={source + '/' + target}
              d={path}
              data-from={source}
              data-to={target}
              data-nearby={nearby}
              className={
                highlighted ? 'highlight-edge' : trace ? 'muted-edge' : ''
              }
              markerEnd={'url(#' + marker + ')'}
            />
          ))}
        </svg>
        {rows.map(({ term, index, subjects }) => (
          <section
            key={term.id}
            className="flow-semester"
            aria-label={
              termName(term.semester) + ', curriculum year ' + term.year
            }
          >
            <div className="flow-term">
              <strong>{termName(term.semester)}</strong>
              <small>Curriculum year {term.year}</small>
            </div>
            <div className="flow-courses">
              {subjects.map((subject) => {
                const status =
                  states.get(subject.code) ??
                  statusOf(data.statuses, subject.code);
                const highlighted =
                  subject.code === focus ||
                  !!trace?.upstream.has(subject.code) ||
                  !!trace?.downstream.has(subject.code);
                const Icon =
                  status === 'completed'
                    ? Check
                    : status === 'blocked'
                      ? LockKeyhole
                      : status === 'current' || status === 'conditional'
                        ? Clock3
                        : Circle;
                return (
                  <button
                    key={subject.code}
                    type="button"
                    className="flow-node"
                    data-code={subject.code}
                    data-term={index}
                    data-state={status.toLowerCase()}
                    data-dim={!!trace && !highlighted}
                    data-focus={subject.code === focus}
                    aria-label={
                      subject.code +
                      ' · ' +
                      subject.name +
                      ' · ' +
                      (statusLabels[status] ?? status)
                    }
                    onClick={() => select(subject)}
                  >
                    <span className="flow-node-heading">
                      <strong>{subject.code}</strong>
                      <Icon aria-hidden="true" />
                    </span>
                    <span className="flow-node-title">{subject.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

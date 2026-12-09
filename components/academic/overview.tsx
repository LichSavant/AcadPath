'use client';

import { useCallback, useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  Download,
  LockKeyhole,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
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
                  <Download size={16} /> Download
                </a>
              ) : (
                <p className="muted">
                  Download is available after uploading and confirming a source
                  file in this session.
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
  const related = useMemo(
    () =>
      focus
        ? new Set([
            focus,
            ...prerequisiteChain(data.curriculum.subjects, focus),
            ...descendants(data.curriculum.subjects, focus),
          ])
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
  const visibleTerms = terms.filter(
    (term) => termId === 'all' || term.id === termId,
  );
  const listTerms = terms.filter((term) =>
    term.subjects.some((s) => shown.has(s.code)),
  );
  const listTerm =
    listTerms.find((term) => term.id === activeTerm?.id) ?? listTerms[0];
  const displayTerm = (term: TermGroup) =>
    termName(term.semester) + ' · Year ' + term.year;
  return (
    <div className="reference-stack">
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
      <div className="reference-panel map-controls">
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
          <div className="legend" aria-label="Course map statuses">
            {[
              'completed',
              'current',
              'Planned',
              'eligible',
              'blocked',
              'conditional',
            ].map((status) => (
              <Pill key={status} status={status} />
            ))}
          </div>
          {focus && (
            <Notice>
              <strong>{focus}</strong> ·{' '}
              {prerequisiteChain(data.curriculum.subjects, focus).length}{' '}
              prerequisites ·{' '}
              {descendants(data.curriculum.subjects, focus).length} downstream
              subjects.{' '}
              <button className="text-button" onClick={() => setFocus('')}>
                Clear trace
              </button>
            </Notice>
          )}
          <PrerequisiteFlow
            terms={visibleTerms}
            shown={shown}
            related={related}
            focus={focus}
            data={data}
            states={states}
            select={select}
          />
        </>
      )}
    </div>
  );
}

const nodeWidth = 116;
const nodeHeight = 42;
const columnGap = 23;
const rowGap = 17;
const railWidth = 125;
const inset = 30;

function PrerequisiteFlow({
  terms,
  shown,
  related,
  focus,
  data,
  states,
  select,
}: {
  terms: TermGroup[];
  shown: Set<string>;
  related: Set<string> | null;
  focus: string;
  data: RecordData;
  states: Map<string, string>;
  select: SelectSubject;
}) {
  const marker = useId();
  const [columns, setColumns] = useState(6);
  const measure = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setColumns(
        Math.max(
          3,
          Math.floor(
            (entry.contentRect.width - railWidth - inset * 2 + columnGap) /
              (nodeWidth + columnGap),
          ),
        ),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const layout = useMemo(() => {
    const nodes = new Map<
      string,
      { x: number; y: number; bottom: number; rowTop: number; subject: Subject }
    >();
    let top = inset;
    const rows = [];
    for (const term of terms) {
      const subjects = term.subjects.filter((s) => shown.has(s.code));
      if (!subjects.length) continue;
      const lines = Math.ceil(subjects.length / columns);
      const height = nodeHeight * lines + rowGap * (lines - 1);
      for (const [index, subject] of subjects.entries()) {
        nodes.set(subject.code, {
          x: railWidth + inset + (index % columns) * (nodeWidth + columnGap),
          y: top + Math.floor(index / columns) * (nodeHeight + rowGap),
          bottom: top + height,
          rowTop: top,
          subject,
        });
      }
      rows.push({
        term,
        top,
        height,
        columns: Math.min(columns, subjects.length),
      });
      top += height + 55;
    }
    const edges = [...nodes.values()]
      .flatMap((to) =>
        to.subject.prerequisites.flatMap((code) => {
          const from = nodes.get(code);
          if (!from) return [];
          const highlighted =
            !!related?.has(code) && related.has(to.subject.code);
          return [{ code, from, to, highlighted }];
        }),
      )
      .sort((a, b) => Number(a.highlighted) - Number(b.highlighted));
    return { nodes, rows, edges, height: top - 18 };
  }, [columns, terms, shown, related]);
  const maxColumns = Math.max(1, ...layout.rows.map((row) => row.columns));
  const width =
    railWidth + inset * 2 + maxColumns * (nodeWidth + columnGap) - columnGap;
  return (
    <section
      className="reference-panel flow-scroll"
      ref={measure}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The scroll region must be keyboard-scrollable.
      tabIndex={0}
      aria-label="Prerequisite flowchart"
    >
      {layout.nodes.size === 0 ? (
        <Blank title="No matching subjects">
          Try another status, term or search.
        </Blank>
      ) : (
        <div className="flow-canvas" style={{ width, height: layout.height }}>
          {layout.rows.map(({ term, top, height }) => (
            <div className="flow-term" key={term.id} style={{ top, height }}>
              <strong>{termName(term.semester)}</strong>
              <small>Curriculum year {term.year}</small>
            </div>
          ))}
          <svg
            className="flow-lines"
            width={width}
            height={layout.height}
            aria-hidden="true"
          >
            <defs>
              <marker
                id={marker}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path d="M1 1l4 2.5L1 6" stroke="context-stroke" fill="none" />
              </marker>
            </defs>
            {layout.edges.map(({ code, from, to, highlighted }, index) => {
              const start = from.x + nodeWidth / 2;
              const end = to.x + nodeWidth / 2;
              const stagger = index % 7;
              const exit = from.y + nodeHeight + 5 + stagger;
              const entry = to.y - 5 - stagger;
              const fromGap = from.x + nodeWidth + 6 + stagger;
              const toGap = to.x - 6 - stagger;
              const rail = railWidth + 6 + (index % 18);
              const gutter = to.rowTop - 16 - stagger * 2;
              const adjacent =
                to.rowTop > from.bottom && to.rowTop - from.bottom < 60;
              const path = adjacent
                ? `M${start} ${from.y + nodeHeight} V${exit} H${fromGap} V${gutter} H${toGap} V${entry} H${end} V${to.y - 2}`
                : `M${start} ${from.y + nodeHeight} V${exit} H${rail} V${entry} H${end} V${to.y - 2}`;
              return (
                <path
                  key={code + '/' + to.subject.code}
                  d={path}
                  className={
                    highlighted ? 'highlight-edge' : related ? 'muted-edge' : ''
                  }
                  markerEnd={'url(#' + marker + ')'}
                />
              );
            })}
          </svg>
          {[...layout.nodes.values()].map(({ subject, x, y }) => {
            const status =
              states.get(subject.code) ?? statusOf(data.statuses, subject.code);
            const Icon =
              status === 'completed'
                ? Check
                : status === 'blocked'
                  ? LockKeyhole
                  : status === 'current'
                    ? Clock3
                    : Circle;
            return (
              <button
                key={subject.code}
                className="flow-node"
                data-state={status.toLowerCase()}
                data-dim={!!related && !related.has(subject.code)}
                data-focus={focus === subject.code}
                style={{
                  left: x,
                  top: y,
                  width: nodeWidth,
                  height: nodeHeight,
                }}
                title={subject.name + ' · ' + status}
                aria-label={
                  subject.code + ' · ' + subject.name + ' · ' + status
                }
                onClick={() => select(subject)}
              >
                <span>{subject.code}</span>
                <Icon aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

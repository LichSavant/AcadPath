'use client';
/* eslint-disable next/no-html-link-for-pages -- Sites sign-out must be a top-level navigation. */
import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  type FocusEvent,
} from 'react';
import {
  GraduationCap,
  House,
  Bell,
  ChevronDown,
  Search,
  ListChecks,
  GitBranch,
  CalendarDays,
  FlaskConical,
  LogOut,
  Settings,
  FileText,
  ArrowRight,
} from 'lucide-react';
import {
  SidebarProvider,
  SidebarTrigger,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  type RecordData,
  type Subject,
  academicState,
  eligibility,
  completedCodes,
  summary,
  projectPath,
  descendants,
  isSetupComplete,
  periodLabel,
} from '@/lib/academic';
import type { ProspectusDraft } from '@/lib/prospectus';
import {
  readProspectus,
  storeProspectus,
  deleteProspectus,
} from '@/lib/prospectus-storage';
import {
  Artwork,
  Dashboard,
  CurriculumMap,
  CurriculumOverview,
} from './overview';
import {
  UploadView,
  ReviewView,
  ProfileSettings,
  DevelopmentSettings,
} from './import-review';
import { Planner, Simulator } from './planning';
import {
  Pill,
  Notice,
  Blank,
  CourseCode,
  DependencyTree,
  RequirementIndicator,
} from './shared';

const pages = [
  ['dashboard', 'Home', House],
  ['review', 'Curriculum', ListChecks],
  ['map', 'Course Map', GitBranch],
  ['planner', 'Semester Planner', CalendarDays],
  ['simulator', 'Prospectus Simulator', FlaskConical],
  ['settings', 'Settings', Settings],
] as const;
type Page = (typeof pages)[number][0] | 'upload';
const subtitles: Record<Page, string> = {
  dashboard: 'Plan, explore, and stay on track with your academic journey.',
  review: 'Browse your program’s curriculum and track your progress.',
  map: 'Explore subject sequences and prerequisite relationships.',
  planner: 'Build your next academic semester.',
  simulator:
    'Explore how academic scenarios could affect your path to graduation.',
  settings: 'Manage your profile and academic preferences.',
  upload: 'Import your program’s prospectus.',
};
const headingArt: Partial<Record<Page, string>> = {
  map: 'map-network',
  planner: 'planner-calendar',
  simulator: 'simulator-flask',
};
const setupSteps = [
  {
    icon: FileText,
    title: 'Curriculum',
    description: 'Start with your subjects',
  },
  { icon: CalendarDays, title: 'Plan', description: 'Choose your next steps' },
  {
    icon: GraduationCap,
    title: 'Graduation',
    description: 'See where your path leads',
  },
];
export default function AcadPath(props: { name: string; local: boolean }) {
  return (
    <SidebarProvider
      className="academic-shell"
      style={
        {
          '--sidebar-width': 'clamp(175px, 16.25vw, 290px)',
        } as React.CSSProperties
      }
    >
      <AcademicWorkspace {...props} />
    </SidebarProvider>
  );
}
function AcademicWorkspace({ name, local }: { name: string; local: boolean }) {
  const { setOpenMobile } = useSidebar();
  const [data, setData] = useState<RecordData | null>(null),
    [revision, setRevision] = useState(0),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const [page, setPage] = useState<Page>('dashboard'),
    [pending, setPending] = useState<
      (ProspectusDraft & { url: string; file: File }) | null
    >(null),
    [source, setSource] = useState<{ url: string; filename: string } | null>(
      null,
    ),
    [editingCurriculum, setEditingCurriculum] = useState(false),
    [selected, setSelected] = useState<Subject | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/record', { signal });
      const result = (await res.json()) as {
        data: RecordData | null;
        revision: number;
        error?: string;
      };
      if (!res.ok) throw new Error(result.error);
      setError('');
      setData(result.data);
      setRevision(result.revision);
      if (local) {
        try {
          const file = await readProspectus();
          if (!signal?.aborted) {
            setSource(
              file && file.name === result.data?.curriculum.prospectus?.filename
                ? {
                    url: URL.createObjectURL(file),
                    filename: file.name,
                  }
                : null,
            );
          }
        } catch (error) {
          console.warn('Could not restore prospectus:', error);
        }
      }
      const hash = location.hash.slice(1);
      setPage(
        result.data?.setupComplete === false
          ? 'review'
          : !result.data
            ? 'dashboard'
            : hash === 'upload' || pages.some((p) => p[0] === hash)
              ? (hash as Page)
              : 'dashboard',
      );
    } catch (e) {
      if (!signal?.aborted)
        setError(e instanceof Error ? e.message : 'Could not load record.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [local]);
  // eslint-disable-next-line react/react-compiler -- Synchronize the record from the remote API; state updates follow the awaited response.
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react/react-compiler -- Fetch external state; completion updates the UI.
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  const navigate = (next: Page, saved = false) => {
    if (busy && !saved) return false;
    if (next !== page && !saved) {
      const event = new Event('acadpath:before-navigate', { cancelable: true });
      if (
        !window.dispatchEvent(event) &&
        !window.confirm(
          'You have unsaved changes. Leave this page and discard them?',
        )
      )
        return false;
    }
    if (next !== 'review') {
      setPending(null);
      setEditingCurriculum(false);
    }
    setOpenMobile(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    setPage(next);
    setMessage('');
    history.replaceState(null, '', '#' + next);
    return true;
  };
  function openCurriculumEditor() {
    if (navigate('review')) setEditingCurriculum(true);
  }
  async function save(next: RecordData) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/record', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: next, revision }),
      });
      const result = (await response.json()) as {
        data: RecordData;
        revision: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error);
      setError('');
      setData(result.data);
      setRevision(result.revision);
      setPending(null);
      setMessage('Saved.');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function resetRecord() {
    if (busy) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/record', { method: 'DELETE' });
      const result = (await response.json()) as {
        success?: boolean;
        error?: string;
      };
      if (!response.ok || !result.success)
        throw new Error(result.error ?? 'Your record could not be reset.');
      setData(null);
      setRevision(0);
      setPending(null);
      setSelected(null);
      setSource(null);
      if (local) {
        await deleteProspectus().catch(console.warn);
      }
      navigate('dashboard', true);
      setMessage('Academic record reset. You can upload a curriculum again.');
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Your record could not be reset.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const stage = (draft: ProspectusDraft, file: File) => {
    if (navigate('review')) {
      setPending({ ...draft, url: URL.createObjectURL(file), file });
    }
  };
  useEffect(
    () => () => {
      if (pending) URL.revokeObjectURL(pending.url);
    },
    [pending],
  );
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  const ready = isSetupComplete(data);
  const stats = useMemo(
    () => (data && isSetupComplete(data) ? summary(data) : null),
    [data],
  );
  const savedPath = useMemo(
    () => (data && isSetupComplete(data) ? projectPath(data) : null),
    [data],
  );
  const unlocks =
    selected && data
      ? data.curriculum.subjects.filter((s) =>
          s.prerequisites.includes(selected.code),
        )
      : [];
  const studentName = data?.profile?.name ?? name;
  const firstName = studentName.trim().split(/[\s@]/)[0];
  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 12
      ? 'Good morning'
      : currentHour < 18
        ? 'Good afternoon'
        : 'Good evening';
  const downstreamCount =
    selected && data
      ? descendants(data.curriculum.subjects, selected.code).length
      : 0;
  const pageLabel =
    page === 'upload'
      ? 'Upload Prospectus'
      : pages.find((p) => p[0] === page)?.[1];
  useEffect(() => {
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: unknown,
            options: { signal: AbortSignal },
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    Promise.resolve(
      context.registerTool(
        {
          name: 'read_academic_progress',
          description:
            'Read saved academic progress and prerequisite eligibility. Does not change records.',
          inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
          },
          annotations: { readOnlyHint: true, untrustedContentHint: true },
          execute: (input: unknown) => {
            if (
              !input ||
              typeof input !== 'object' ||
              Array.isArray(input) ||
              Object.keys(input).length
            )
              throw new Error('Expected an empty object.');
            return data && isSetupComplete(data)
              ? {
                  curriculum: data.curriculum.name,
                  source: data.curriculum.source,
                  ...stats,
                }
              : {
                  curriculum: data?.curriculum.name ?? null,
                  setupRequired: true,
                };
          },
        },
        { signal: lifecycle.signal },
      ),
    ).catch(() => {});
    return () => lifecycle.abort();
  }, [data, stats]);
  return (
    <>
      <Sidebar collapsible="offcanvas" className="desktop-sidebar">
        <SidebarHeader className="nav-brand">
          <div className="brand">
            <Artwork name="brand-leaf" />
            <div>
              <strong>AcadPath</strong>
              <span>University of San Carlos</span>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent className="nav-content">
          <SidebarMenu>
            {pages
              .filter((p) => p[0] !== 'settings')
              .map(([id, label, Icon]) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    isActive={
                      page === id || (id === 'review' && page === 'upload')
                    }
                    aria-current={
                      page === id || (id === 'review' && page === 'upload')
                        ? 'page'
                        : undefined
                    }
                    onClick={() => navigate(id)}
                    disabled={
                      busy ||
                      (!ready && !['dashboard', 'review'].includes(id)) ||
                      (!data && id === 'review')
                    }
                    className="nav-button"
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="nav-footer">
          <SidebarMenuButton
            className="nav-button"
            isActive={page === 'settings'}
            aria-current={page === 'settings' ? 'page' : undefined}
            onClick={() => navigate('settings')}
            disabled={busy || !data}
          >
            <Settings />
            <span>Settings</span>
          </SidebarMenuButton>
          <a
            className="nav-button"
            href="/signout-with-chatgpt?return_to=/"
            target="_top"
          >
            <LogOut size={16} />
            Logout
          </a>
        </SidebarFooter>
      </Sidebar>
      <main className="workspace" data-page={page}>
        <div className="page-content">
          <header className="workspace-header">
            <SidebarTrigger
              className="mobile-nav-trigger"
              aria-label="Open navigation"
            />
            <div className="page-title">
              <div>
                <h1>
                  {page === 'dashboard' ? (
                    ready && firstName ? (
                      <>
                        {greeting}, <span>{firstName}!</span>
                      </>
                    ) : (
                      'Welcome to AcadPath'
                    )
                  ) : (
                    pageLabel
                  )}
                </h1>
                <p>{subtitles[page]}</p>
              </div>
              {headingArt[page] && (
                <Artwork name={headingArt[page]} className="heading-art" />
              )}
            </div>
            <HeaderControls
              data={ready ? data : null}
              name={studentName}
              saveState={busy ? 'Saving…' : message === 'Saved.' ? 'Saved' : ''}
              busy={busy}
              hasRecord={!!data}
              onSelect={setSelected}
              onSettings={() => navigate('settings')}
            />
          </header>
          {error && (
            <Notice tone="warning">
              {error}
              {!data && !pending && (
                <Button variant="outline" onClick={() => void load()}>
                  Retry loading
                </Button>
              )}
            </Notice>
          )}
          {message && message !== 'Saved.' && (
            <Notice tone="success">{message}</Notice>
          )}
          {loading ? (
            <div
              className="stack"
              aria-busy="true"
              aria-label="Loading academic record"
            >
              <Skeleton className="h-56" />
              <Skeleton className="h-64" />
            </div>
          ) : error && !data && !pending ? (
            <Blank title="Your workspace is unavailable">
              Retry loading before importing or editing records.
            </Blank>
          ) : (
            <fieldset
              className="workspace-fields"
              disabled={busy}
              aria-label="Academic workspace"
            >
              {page === 'review' &&
                ready &&
                data &&
                stats &&
                !pending &&
                !editingCurriculum && (
                  <CurriculumOverview
                    data={data}
                    stats={stats}
                    source={source}
                    select={setSelected}
                    edit={openCurriculumEditor}
                    replace={() => navigate('upload')}
                  />
                )}
              {page === 'upload' && (
                <UploadView hasRecord={!!data} stage={stage} />
              )}
              {page === 'review' &&
              (pending || data) &&
              (!ready || pending || editingCurriculum) ? (
                <ReviewView
                  key={pending?.name ?? revision}
                  data={data}
                  pending={pending}
                  save={save}
                  busy={busy}
                  onDone={(confirmed) => {
                    if (confirmed && pending) {
                      if (local) {
                        void storeProspectus(pending.file).catch((error) => {
                          console.warn('Could not store prospectus:', error);
                          setError('Prospectus available for this session only. Local storage failed.');
                        });
                      }
                      setSource({
                        url: URL.createObjectURL(pending.file),
                        filename: pending.file.name,
                      });
                    }
                    if (!confirmed) setEditingCurriculum(false);
                    navigate(confirmed ? 'review' : 'dashboard', true);
                    if (!confirmed) setMessage('Academic record saved.');
                  }}
                  cancel={() => {
                    if (navigate(data ? 'dashboard' : 'upload'))
                      setPending(null);
                  }}
                  backToCurriculum={
                    editingCurriculum
                      ? () => {
                          const event = new Event('acadpath:before-navigate', {
                            cancelable: true,
                          });
                          if (
                            window.dispatchEvent(event) ||
                            window.confirm('Discard unsaved changes?')
                          )
                            setEditingCurriculum(false);
                        }
                      : undefined
                  }
                />
              ) : page === 'review' && !data ? (
                <Blank title="No curriculum to review">
                  Upload your prospectus to get started.
                </Blank>
              ) : null}
              {ready && data && stats && savedPath && page === 'dashboard' && (
                <Dashboard
                  data={data}
                  stats={stats}
                  path={savedPath}
                  editStatuses={openCurriculumEditor}
                  select={setSelected}
                  navigate={navigate}
                />
              )}
              {ready && data && stats && page === 'map' && (
                <CurriculumMap data={data} stats={stats} select={setSelected} />
              )}
              {ready && data && stats && page === 'planner' && (
                <Planner
                  key={revision}
                  data={data}
                  stats={stats}
                  save={save}
                  busy={busy}
                  openSimulator={() => navigate('simulator')}
                />
              )}
              {ready && data && stats && savedPath && page === 'simulator' && (
                <Simulator
                  data={data}
                  baseline={savedPath}
                  baselineStats={stats}
                />
              )}
              {page === 'settings' && (
                <div className="stack">
                  {data && (
                    <ProfileSettings
                      key={revision}
                      data={data}
                      name={name}
                      save={save}
                      busy={busy}
                    />
                  )}
                  {local && (
                    <DevelopmentSettings
                      reset={resetRecord}
                      busy={busy || !data}
                    />
                  )}
                </div>
              )}
              {!ready && !['upload', 'review', 'settings'].includes(page) && (
                <section className="onboarding-surface">
                  <div className="setup-intro">
                    <p className="eyebrow">YOUR JOURNEY STARTS HERE</p>
                    <h2>
                      {data
                        ? 'Find your current position'
                        : 'Build your academic path'}
                    </h2>
                    <p className="muted">
                      {data
                        ? 'Save your subject statuses to open your pathway.'
                        : 'Upload your curriculum to see what you can take, what blocks you, and when you can graduate.'}
                    </p>
                    <Button
                      onClick={() => navigate(data ? 'review' : 'upload')}
                    >
                      {data ? 'Mark Subject Status' : 'Upload Curriculum'}
                      <ArrowRight aria-hidden="true" />
                    </Button>
                    {!data && (
                      <small className="muted">
                        PDF or image · reviewed before saving
                      </small>
                    )}
                  </div>
                  <ol
                    className="setup-journey"
                    aria-label="Your academic journey"
                  >
                    {setupSteps.map(({ icon: Icon, title, description }) => (
                      <li key={title}>
                        <span className="setup-node">
                          <Icon aria-hidden="true" />
                        </span>
                        <div>
                          <strong>{title}</strong>
                          <small>{description}</small>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </fieldset>
          )}
        </div>
      </main>
      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent className="subject-sheet">
          {selected && data && (
            <>
              <SheetHeader>
                <p className="eyebrow">
                  {selected.code} · {selected.units} UNITS
                </p>
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription>
                  Year {selected.year} · Semester {selected.semester}
                </SheetDescription>
              </SheetHeader>
              <div className="sheet-body">
                <div className="row drawer-status">
                  <Pill
                    status={academicState(
                      selected,
                      data.statuses,
                      data.standingChecks,
                    )}
                  />
                  {downstreamCount > 0 && (
                    <span className="muted">
                      {downstreamCount} downstream subjects
                    </span>
                  )}
                </div>
                <h3>Can I take this?</h3>
                <p>
                  {academicState(
                    selected,
                    data.statuses,
                    data.standingChecks,
                  ) === 'completed'
                    ? 'This subject is completed.'
                    : academicState(
                          selected,
                          data.statuses,
                          data.standingChecks,
                        ) === 'current'
                      ? unlocks.length
                        ? `Pass to unlock ${unlocks.length} ${unlocks.length === 1 ? 'course' : 'courses'}.`
                        : 'Currently taking.'
                      : eligibility(
                            selected,
                            completedCodes(data.statuses),
                            new Set(),
                            data.standingChecks,
                          ).state === 'conditional'
                        ? 'Conditional. Verify the standing requirement before enrollment.'
                        : eligibility(
                              selected,
                              completedCodes(data.statuses),
                              new Set(),
                              data.standingChecks,
                            ).eligible
                          ? 'Yes. Check semester offerings.'
                          : 'Complete the requirements below. Corequisites may be taken together.'}
                </p>
                <h3>Prerequisites</h3>
                <RequirementList codes={selected.prerequisites} data={data} />
                {selected.standing && (
                  <>
                    <h3>Standing requirement</h3>
                    <p>
                      {selected.standing.text} -{' '}
                      {data.standingChecks?.[selected.code]?.state ??
                        'unverified'}
                    </p>
                    <p className="muted">
                      {data.standingChecks?.[selected.code]?.evidence ??
                        'Verify in Curriculum using your academic record or adviser guidance.'}
                    </p>
                  </>
                )}
                {selected.electiveOptions?.length ? (
                  <>
                    <h3>Elective requirement</h3>
                    <p>
                      {data.electiveCredits?.[selected.code]?.code ??
                        'No option selected'}{' '}
                      -{' '}
                      {data.electiveCredits?.[selected.code]?.verified
                        ? 'Credit verified by student'
                        : 'Credit unverified'}
                    </p>
                    <details>
                      <summary>
                        Listed equivalent options (
                        {selected.electiveOptions.length})
                      </summary>
                      <p>{selected.electiveOptions.join(', ')}</p>
                    </details>
                  </>
                ) : null}
                <h3>Corequisites</h3>
                <RequirementList codes={selected.corequisites} data={data} />
                <h3>Unlocks</h3>
                <DependencyTree subjects={unlocks} onSelect={setSelected} />
                {!unlocks.length && <p className="muted">No courses.</p>}
                <h3>Selected planning terms</h3>
                <p className="muted">
                  Recommended term and planning availability are not confirmed
                  section offerings.
                </p>
                <p>{selected.offered.map(periodLabel).join(' and ')}</p>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
function HeaderControls({
  data,
  name,
  saveState,
  busy,
  hasRecord,
  onSelect,
  onSettings,
}: {
  data: RecordData | null;
  name: string;
  saveState: string;
  busy: boolean;
  hasRecord: boolean;
  onSelect: (subject: Subject) => void;
  onSettings: () => void;
}) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const matches =
    query.trim() && data
      ? data.curriculum.subjects
          .filter((s) =>
            (s.code + ' ' + s.name)
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )
          .slice(0, 7)
      : [];
  const closeOnBlur = (
    event: FocusEvent<HTMLInputElement | HTMLButtonElement>,
  ) => {
    if (!event.currentTarget.form?.contains(event.relatedTarget))
      setSearching(false);
  };
  const choose = (subject: Subject) => {
    setQuery('');
    setSearching(false);
    onSelect(subject);
  };
  return (
    <div className="header-controls">
      {saveState && <output className="save-state">{saveState}</output>}
      {data && (
        <search>
          <form
            className="global-search reference-search"
            aria-label="Subject search"
            onSubmit={(e) => {
              e.preventDefault();
              if (matches[0]) choose(matches[0]);
            }}
          >
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search subjects across AcadPath"
              placeholder="Search subjects or codes…"
              value={query}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearching(false);
              }}
              onFocus={() => setSearching(true)}
              onBlur={closeOnBlur}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearching(true);
              }}
            />
            {searching && query.trim() && (
              <div className="global-search-results reference-panel">
                {matches.length ? (
                  matches.map((subject) => (
                    <button
                      key={subject.code}
                      type="button"
                      onClick={() => choose(subject)}
                      onBlur={closeOnBlur}
                    >
                      <CourseCode code={subject.code} />
                      <span>{subject.name}</span>
                    </button>
                  ))
                ) : (
                  <output>No matching subjects.</output>
                )}
              </div>
            )}
          </form>
        </search>
      )}
      <Popover>
        <PopoverTrigger className="header-icon" aria-label="Notifications">
          <Bell aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="end">
          <PopoverTitle>Notifications</PopoverTitle>
          <p className="muted">
            Notifications are unavailable in this workspace.
          </p>
        </PopoverContent>
      </Popover>
      <Popover open={profileOpen} onOpenChange={setProfileOpen}>
        <PopoverTrigger className="header-profile" aria-label="Student profile">
          <Artwork name="profile-avatar" />
          <ChevronDown aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="end">
          <PopoverTitle>{name}</PopoverTitle>
          {hasRecord ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setProfileOpen(false);
                onSettings();
              }}
            >
              Profile settings
            </Button>
          ) : (
            <p className="muted">
              Profile settings open after importing a curriculum.
            </p>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
function RequirementList({
  codes,
  data,
}: {
  codes: string[];
  data: RecordData;
}) {
  return codes.length ? (
    <ul className="requirements">
      {codes.map((c) => (
        <li key={c}>
          <RequirementIndicator satisfied={data.statuses[c] === 'completed'} />
          <CourseCode code={c} />
          <Pill status={data.statuses[c] ?? 'remaining'} />
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">None.</p>
  );
}

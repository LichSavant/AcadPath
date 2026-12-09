'use client';
/* eslint-disable next/no-html-link-for-pages -- Sites sign-out must be a top-level navigation. */
import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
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
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  type RecordData,
  type Subject,
  academicState,
  eligibility,
  completedCodes,
  summary,
  descendants,
  isSetupComplete,
  periodLabel,
} from '@/lib/academic';
import type { ProspectusDraft } from '@/lib/prospectus';
import { Dashboard, CurriculumMap } from './overview';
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
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['review', 'Curriculum', ListChecks],
  ['map', 'Course Map', GitBranch],
  ['planner', 'Semester Planner', CalendarDays],
  ['simulator', 'What If', FlaskConical],
  ['settings', 'Settings', Settings],
] as const;
type Page = (typeof pages)[number][0] | 'upload';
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
      style={{ '--sidebar-width': '15rem' } as React.CSSProperties}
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
      (ProspectusDraft & { url: string }) | null
    >(null),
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
  }, []);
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
    if (next !== 'review') setPending(null);
    setOpenMobile(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    setPage(next);
    setMessage('');
    history.replaceState(null, '', '#' + next);
    return true;
  };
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
    setPending({ ...draft, url: URL.createObjectURL(file) });
    navigate('review');
  };
  useEffect(
    () => () => {
      if (pending) URL.revokeObjectURL(pending.url);
    },
    [pending],
  );
  const ready = isSetupComplete(data);
  const stats = useMemo(
    () => (data && isSetupComplete(data) ? summary(data) : null),
    [data],
  );
  const unlocks =
    data?.curriculum.subjects.filter(
      (s) => selected && s.prerequisites.includes(selected.code),
    ) ?? [];
  const studentName = data?.profile?.name ?? name;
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
                  ...summary(data),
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
  }, [data]);
  return (
    <>
      <Sidebar collapsible="offcanvas" className="desktop-sidebar">
        <SidebarHeader className="nav-brand">
          <div className="brand">
            <GraduationCap />
            AcadPath<span>University of San Carlos</span>
          </div>
        </SidebarHeader>
        <SidebarContent className="nav-content">
          <p className="nav-label">WORKSPACE</p>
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
          <div className="row profile-summary">
            <span className="avatar">
              {studentName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{studentName}</strong>
              <small>
                {local ? 'Local development profile' : 'Student workspace'}
              </small>
            </div>
          </div>
          <a href="/signout-with-chatgpt?return_to=/" target="_top">
            <LogOut size={16} />
            Logout
          </a>
        </SidebarFooter>
      </Sidebar>
      <main className="workspace">
        <header className="topbar">
          <SidebarTrigger className="mobile-nav-trigger" />
          <span className="topbar-context">
            {data?.curriculum.program ?? 'USC Cebu · Student workspace'}
            {data?.curriculum.curriculumYear
              ? ` · Curriculum ${data.curriculum.curriculumYear}`
              : ''}
          </span>
          {(busy || message === 'Saved.') && (
            <output className="save-state">{busy ? 'Saving…' : 'Saved'}</output>
          )}
        </header>
        <div className="page-content">
          <div className="page-title">
            <div>
              <h1>
                {page === 'dashboard'
                  ? ready
                    ? `Good day, ${studentName}`
                    : 'Welcome to AcadPath'
                  : pageLabel}
              </h1>
            </div>
            {ready && data && (
              <span className="source-badge imported">IMPORTED CURRICULUM</span>
            )}
          </div>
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
              {page === 'review' && data && !pending && (
                <div className="curriculum-actions">
                  <span className="muted">{data.curriculum.name}</span>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => navigate('upload')}
                  >
                    Replace Prospectus
                  </Button>
                </div>
              )}
              {page === 'upload' && (
                <UploadView hasRecord={!!data} stage={stage} />
              )}
              {page === 'review' && (pending || data) ? (
                <ReviewView
                  key={pending?.name ?? revision}
                  data={data}
                  pending={pending}
                  save={save}
                  busy={busy}
                  onDone={(confirmed) => {
                    navigate(confirmed ? 'review' : 'dashboard', true);
                    setMessage(
                      confirmed
                        ? 'Curriculum confirmed. Mark your subjects next.'
                        : 'Academic record saved.',
                    );
                  }}
                  cancel={() => {
                    if (navigate(data ? 'dashboard' : 'upload'))
                      setPending(null);
                  }}
                />
              ) : page === 'review' ? (
                <Blank title="No curriculum to review">
                  Upload your prospectus to get started.
                </Blank>
              ) : null}
              {ready && data && page === 'dashboard' && (
                <Dashboard
                  data={data}
                  stats={stats!}
                  select={setSelected}
                  navigate={navigate}
                />
              )}
              {ready && data && page === 'map' && (
                <CurriculumMap data={data} select={setSelected} />
              )}
              {ready && data && page === 'planner' && (
                <Planner key={revision} data={data} save={save} busy={busy} />
              )}
              {ready && data && page === 'simulator' && (
                <Simulator data={data} />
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
          <footer className="page-footer">
            AcadPath <span>Confirm enrollment with your adviser.</span>
          </footer>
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

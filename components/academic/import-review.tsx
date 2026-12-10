'use client';
import { useState, useEffect, useMemo, useRef, type ChangeEvent } from 'react';
import {
  Upload,
  FileText,
  X,
  Plus,
  Trash2,
  Save,
  ArrowRight,
  ChevronRight,
  CalendarDays,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { validateRecord } from '@/lib/import';
import { extractProspectus } from '@/lib/extract-prospectus';
import {
  confirmProspectus,
  validateProspectusFile,
  reviewIssues,
  totalDiscrepancies,
  type ProspectusDraft,
  type DraftRow,
} from '@/lib/prospectus';
import {
  defaultSettings,
  matchesSubject,
  STATUSES,
  statusOf,
  eligibility,
  completedCodes,
  summary,
  type RecordData,
  type Status,
} from '@/lib/academic';
import {
  Choice,
  Notice,
  statusLabels,
  filterOptions,
  CourseCode,
  useUnsavedChanges,
} from './shared';
import { ProgramSummary } from './overview';

export function UploadView({
  hasRecord,
  stage,
}: {
  hasRecord: boolean;
  stage: (draft: ProspectusDraft, file: File) => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [error, setError] = useState(''),
    [reading, setReading] = useState(false),
    [status, setStatus] = useState(''),
    [progress, setProgress] = useState(0);
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function remove() {
    controller.current?.abort();
    controller.current = null;
    setFile(null);
    setReading(false);
    setError('');
    setStatus('');
    setProgress(0);
    if (input.current) input.current.value = '';
  }
  function choose(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0];
    remove();
    if (!next) return;
    try {
      validateProspectusFile(next);
      setFile(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Choose a PDF or image.');
    }
  }
  async function read() {
    if (!file) return;
    const job = new AbortController();
    controller.current = job;
    setReading(true);
    setError('');
    try {
      const draft = await extractProspectus(
        file,
        (message, value) => {
          setStatus(message);
          setProgress(value);
        },
        job.signal,
      );
      if (!job.signal.aborted) stage(draft, file);
    } catch (err) {
      if (!job.signal.aborted)
        setError(
          err instanceof Error ? err.message : 'Could not read the file.',
        );
    } finally {
      if (controller.current === job) setReading(false);
    }
  }
  return (
    <section className="panel upload-panel">
      <h2>Upload Prospectus</h2>
      <p className="muted">Upload your USC curriculum to get started.</p>
      {hasRecord && (
        <Notice tone="warning">
          Your current record stays unchanged until you confirm a replacement.
        </Notice>
      )}
      <input
        ref={input}
        className="sr-only"
        id="prospectus-file"
        aria-label="Choose prospectus file"
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        onChange={choose}
      />
      {!file ? (
        <div className="upload-zone">
          <FileText size={24} />
          <Button variant="outline" onClick={() => input.current?.click()}>
            Choose File
          </Button>
          <span>PDF or image &middot; up to 20 MB</span>
        </div>
      ) : (
        <div className="file-selection">
          <FileText size={22} />
          <div>
            <strong>{file.name}</strong>
            <small>{(file.size / 1024 / 1024).toFixed(2)} MB</small>
          </div>
          <Button variant="outline" onClick={() => input.current?.click()}>
            Replace
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remove prospectus"
            onClick={remove}
          >
            <X />
          </Button>
        </div>
      )}
      {reading && (
        <output className="extraction-progress">
          <p>{status}</p>
          <Progress
            value={progress}
            aria-label="Prospectus extraction progress"
          />
          <Button variant="ghost" onClick={remove}>
            Cancel
          </Button>
        </output>
      )}
      {error && <Notice tone="warning">{error}</Notice>}
      {file && !reading && (
        <Button onClick={() => void read()}>
          <Upload size={16} />
          Read Prospectus
        </Button>
      )}
      <p className="muted">
        Read locally in your browser. Review before saving.
      </p>
    </section>
  );
}
function ordinal(value: number) {
  return (
    value +
    (value === 1 ? 'st' : value === 2 ? 'nd' : value === 3 ? 'rd' : 'th')
  );
}

function semesterName(value: number) {
  return value === 3 ? 'Summer' : ordinal(value) + ' Semester';
}

function draftTerm(row: DraftRow) {
  return /^[1-8]$/.test(row.year) && /^[123]$/.test(row.semester)
    ? Number(row.year) * 10 + Number(row.semester)
    : Infinity;
}

export function ReviewView({
  data,
  pending,
  save,
  busy,
  onDone,
  cancel,
  backToCurriculum,
}: {
  data: RecordData | null;
  pending: (ProspectusDraft & { url: string; file: File }) | null;
  save: (d: RecordData) => Promise<boolean>;
  busy: boolean;
  onDone: (confirmed: boolean) => void;
  cancel: () => void;
  backToCurriculum?: () => void;
}) {
  const [draft, setDraft] = useState<ProspectusDraft | null>(() =>
    pending
      ? (() => {
          const { url: _url, file: _file, ...review } = pending;
          return structuredClone(review);
        })()
      : null,
  );
  const [statuses, setStatuses] = useState<Record<string, Status>>(() => ({
      ...data?.statuses,
    })),
    [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all'),
    [reviewed, setReviewed] = useState(false),
    [replaceOpen, setReplaceOpen] = useState(false);
  const [standingChecks, setStandingChecks] = useState<
    NonNullable<RecordData['standingChecks']>
  >(() => structuredClone(data?.standingChecks ?? {}));
  const [electiveCredits, setElectiveCredits] = useState<
    NonNullable<RecordData['electiveCredits']>
  >(() => structuredClone(data?.electiveCredits ?? {}));
  const [recordTab, setRecordTab] = useState<
    'status' | 'verification' | 'summary'
  >('status');
  const [yearFilter, setYearFilter] = useState('all');
  const [termFilter, setTermFilter] = useState('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingYear, setEditingYear] = useState<{
    id: string;
    term: number;
  } | null>(null);
  const recordStats = useMemo(
    () => (data ? summary({ ...data, statuses, standingChecks }) : null),
    [data, statuses, standingChecks],
  );
  const assessment = useMemo(() => {
    if (!draft) return null;
    const issues = new Map(
      draft.rows.map((row) => [row.id, reviewIssues(row, draft.rows)]),
    );
    const totals = totalDiscrepancies(draft);
    let blocking = '';
    if (draft.rows.length && !totals.length) {
      try {
        confirmProspectus(draft);
      } catch (e) {
        blocking =
          e instanceof Error ? e.message : 'Review the curriculum details.';
      }
    }
    if (blocking) {
      const rowIndex = blocking.match(/^Row (\d+)/i);
      const cycleCode = blocking.match(
        /^Prerequisite cycle detected at (.+)\.$/i,
      )?.[1];
      const row = rowIndex
        ? draft.rows[Number(rowIndex[1]) - 1]
        : cycleCode
          ? draft.rows.find(
              (item) =>
                item.code.trim().toUpperCase().replace(/\s+/g, ' ') ===
                cycleCode,
            )
          : undefined;
      if (row) issues.get(row.id)?.push(blocking);
    }
    return { issues, totals, blocking };
  }, [draft]);
  function toggleGroup(id: string, open: boolean) {
    setExpanded((old) => ({ ...old, [id]: open }));
  }
  function revealDraftTerm(term: number) {
    setExpanded((old) => ({
      ...old,
      ['draft:' + term]: true,
      ['issues:' + term]: true,
    }));
  }
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [activeReviewRow, setActiveReviewRow] = useState<string | null>(null);
  const [dirty, setDirty] = useState(!!pending);
  useUnsavedChanges(dirty);
  function update(id: string, key: keyof DraftRow, value: string) {
    setDirty(true);
    setReviewed(false);
    setDraft((old) =>
      old
        ? {
            ...old,
            rows: old.rows.map((r) =>
              r.id === id ? { ...r, [key]: value } : r,
            ),
          }
        : old,
    );
  }
  async function confirm() {
    if (!draft) return;
    setError('');
    try {
      const curriculum = confirmProspectus(draft);
      if (
        await save({
          ...(data?.profile ? { profile: data.profile } : {}),
          curriculum,
          statuses: {},
          plan: [],
          settings: defaultSettings(curriculum),
          setupComplete: false,
        })
      ) {
        setDirty(false);
        onDone(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Review the highlighted fields.',
      );
    } finally {
      setReplaceOpen(false);
    }
  }
  async function mark() {
    if (!data) return;
    setError('');
    try {
      const completeStatuses = Object.fromEntries(
        data.curriculum.subjects.map((s) => [
          s.code,
          statusOf(statuses, s.code),
        ]),
      );
      if (
        await save(
          validateRecord({
            ...data,
            statuses: completeStatuses,
            standingChecks,
            electiveCredits,
            setupComplete: true,
          }),
        )
      ) {
        setDirty(false);
        onDone(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save statuses.');
    }
  }
  if (draft && pending && assessment) {
    const groups = new Map<number, { row: DraftRow; index: number }[]>();
    const termCounts = new Map<number, number>();
    let problemRows = 0;
    for (const [index, row] of draft.rows.entries()) {
      const needsCorrection = !!assessment.issues.get(row.id)?.length;
      if (needsCorrection) problemRows++;
      const term =
        editingYear?.id === row.id ? editingYear.term : draftTerm(row);
      termCounts.set(term, (termCounts.get(term) ?? 0) + 1);
      if (issuesOnly && !needsCorrection && activeReviewRow !== row.id)
        continue;
      const group = groups.get(term) ?? [];
      group.push({ row, index });
      groups.set(term, group);
    }
    const canConfirm =
      reviewed &&
      !!draft.rows.length &&
      !problemRows &&
      !assessment.totals.length &&
      !assessment.blocking;
    return (
      <div className="reference-stack curriculum-review-stage">
        <div className="action-bar">
          <div>
            <h2>Review Curriculum</h2>
            <p className="muted">Check every row against your prospectus.</p>
          </div>
          <div className="row">
            <a
              className="text-link"
              href={pending.url}
              target="_blank"
              rel="noreferrer"
            >
              Open prospectus
            </a>
            <Button variant="outline" onClick={cancel} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
        {error && <Notice tone="warning">{error}</Notice>}
        {assessment.blocking && !assessment.totals.length && (
          <Notice tone="warning">{assessment.blocking}</Notice>
        )}
        {assessment.totals.map((issue, i) => (
          <Notice key={i} tone="warning">
            {issue}
          </Notice>
        ))}
        {!draft.rows.length && (
          <Notice tone="warning">
            No subject rows were recognized. Add rows from the prospectus or
            upload a clearer copy.
          </Notice>
        )}
        <div className="review-controls">
          <label htmlFor="curriculum-name">
            Curriculum name
            <Input
              id="curriculum-name"
              value={draft.name}
              maxLength={180}
              onChange={(e) => {
                setDirty(true);
                setDraft({ ...draft, name: e.target.value });
              }}
            />
          </label>
          <span className="muted">
            {draft.rows.length} subjects &middot;{' '}
            {draft.rows.reduce(
              (sum, row) =>
                sum +
                (Number.isFinite(Number(row.units)) ? Number(row.units) : 0),
              0,
            )}{' '}
            entered units &middot; {draft.filename}
          </span>
        </div>
        <div className="row review-correction">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={issuesOnly}
              onChange={(e) => setIssuesOnly(e.target.checked)}
            />
            Show rows needing correction
          </label>
          {problemRows > 0 && (
            <span className="muted">
              {problemRows} {problemRows === 1 ? 'row needs' : 'rows need'}{' '}
              correction
            </span>
          )}
        </div>
        <div className="curriculum-accordions">
          {[...groups.entries()]
            .sort(([a], [b]) => a - b)
            .map(([term, rows], position) => {
              const key = (issuesOnly ? 'issues:' : 'draft:') + term;
              const open = expanded[key] ?? (issuesOnly || position === 0);
              const problems = rows.filter(
                ({ row }) => assessment.issues.get(row.id)?.length,
              ).length;
              const subjectCount = termCounts.get(term)!;
              const title = Number.isFinite(term)
                ? ordinal(Math.floor(term / 10)) +
                  ' Year — ' +
                  semesterName(term % 10)
                : 'Unassigned semester';
              return (
                <section
                  key={term}
                  className="reference-panel curriculum-group"
                >
                  <button
                    type="button"
                    className="curriculum-group-toggle"
                    aria-expanded={open}
                    aria-controls={'review-group-' + term}
                    onClick={() => toggleGroup(key, !open)}
                  >
                    <ChevronRight aria-hidden="true" />
                    <strong>{title}</strong>
                    <span>
                      {issuesOnly ? rows.length + ' of ' : ''}
                      {subjectCount}{' '}
                      {subjectCount === 1 ? 'subject' : 'subjects'}
                    </span>
                    {!!problems && (
                      <span className="review-issue-count">
                        {problems} to review
                      </span>
                    )}
                  </button>
                  <div
                    id={'review-group-' + term}
                    hidden={!open}
                    className="extraction-table"
                  >
                    {open && (
                      <Table aria-label={title}>
                        <TableHeader>
                          <TableRow>
                            {[
                              'Code',
                              'Subject',
                              'Units',
                              'Prerequisite',
                              'Year',
                              'Semester',
                              '',
                            ].map((h, i) => (
                              <TableHead key={i}>{h}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {rows.map(({ row: r, index }) => {
                            const issues = assessment.issues.get(r.id) ?? [];
                            return (
                              <TableRow
                                key={r.id}
                                onFocusCapture={() => setActiveReviewRow(r.id)}
                                onBlurCapture={(event) => {
                                  if (
                                    !event.currentTarget.contains(
                                      event.relatedTarget,
                                    )
                                  ) {
                                    setActiveReviewRow((previous) =>
                                      previous === r.id ? null : previous,
                                    );
                                  }
                                }}
                              >
                                <TableCell data-label="Code">
                                  <Input
                                    aria-label={'Row ' + (index + 1) + ' code'}
                                    value={r.code}
                                    onChange={(e) =>
                                      update(r.id, 'code', e.target.value)
                                    }
                                  />
                                </TableCell>
                                <TableCell data-label="Subject">
                                  <Input
                                    aria-label={
                                      'Row ' + (index + 1) + ' subject'
                                    }
                                    value={r.name}
                                    onChange={(e) =>
                                      update(r.id, 'name', e.target.value)
                                    }
                                  />
                                  {issues.map((message, i) => (
                                    <small key={i} className="block">
                                      {message}
                                    </small>
                                  ))}
                                  <details className="row-evidence">
                                    <summary>
                                      Source and course details
                                      {r.page ? ', page ' + r.page : ''}
                                    </summary>
                                    <label htmlFor={'offered-' + r.id}>
                                      Planning terms (1, 2, 3 = Summer; separate
                                      with semicolons)
                                      <Input
                                        id={'offered-' + r.id}
                                        value={r.offered ?? r.semester}
                                        onChange={(e) =>
                                          update(
                                            r.id,
                                            'offered',
                                            e.target.value,
                                          )
                                        }
                                      />
                                    </label>
                                    <label htmlFor={'standing-' + r.id}>
                                      Year-standing requirement (source wording)
                                      <Input
                                        id={'standing-' + r.id}
                                        value={r.standing ?? ''}
                                        onChange={(e) =>
                                          update(
                                            r.id,
                                            'standing',
                                            e.target.value,
                                          )
                                        }
                                      />
                                    </label>
                                    {r.electiveOptions?.length ? (
                                      <details>
                                        <summary>
                                          Listed elective options (
                                          {r.electiveOptions.length})
                                        </summary>
                                        <p>{r.electiveOptions.join(', ')}</p>
                                        <p className="muted">
                                          A listed option still needs verified
                                          credit for this slot. Options are not
                                          additional required subjects.
                                        </p>
                                      </details>
                                    ) : null}
                                    <p>
                                      {r.evidence ||
                                        'Manually entered from prospectus'}
                                    </p>
                                    <label htmlFor={'coreq-' + r.id}>
                                      Corequisite
                                      <Input
                                        id={'coreq-' + r.id}
                                        value={r.corequisites}
                                        onChange={(e) =>
                                          update(
                                            r.id,
                                            'corequisites',
                                            e.target.value,
                                          )
                                        }
                                        aria-label={
                                          'Row ' + (index + 1) + ' corequisite'
                                        }
                                      />
                                    </label>
                                  </details>
                                </TableCell>
                                <TableCell data-label="Units">
                                  <Input
                                    type="number"
                                    min="0"
                                    max="30"
                                    step=".5"
                                    aria-label={'Row ' + (index + 1) + ' units'}
                                    value={r.units}
                                    onChange={(e) =>
                                      update(r.id, 'units', e.target.value)
                                    }
                                  />
                                </TableCell>
                                <TableCell data-label="Prerequisite">
                                  <Input
                                    aria-label={
                                      'Row ' + (index + 1) + ' prerequisite'
                                    }
                                    value={r.prerequisites}
                                    placeholder="None"
                                    onChange={(e) =>
                                      update(
                                        r.id,
                                        'prerequisites',
                                        e.target.value,
                                      )
                                    }
                                  />
                                </TableCell>
                                <TableCell data-label="Year">
                                  <Input
                                    type="number"
                                    min="1"
                                    max="8"
                                    aria-label={'Row ' + (index + 1) + ' year'}
                                    value={r.year}
                                    onFocus={() =>
                                      setEditingYear({
                                        id: r.id,
                                        term: draftTerm(r),
                                      })
                                    }
                                    onChange={(e) =>
                                      update(r.id, 'year', e.target.value)
                                    }
                                    onBlur={(e) => {
                                      setEditingYear(null);
                                      if (
                                        editingYear?.id === r.id &&
                                        editingYear.term !==
                                          draftTerm({
                                            ...r,
                                            year: e.currentTarget.value,
                                          })
                                      ) {
                                        revealDraftTerm(
                                          draftTerm({
                                            ...r,
                                            year: e.currentTarget.value,
                                          }),
                                        );
                                      }
                                    }}
                                  />
                                </TableCell>
                                <TableCell data-label="Semester">
                                  <Choice
                                    label={'Row ' + (index + 1) + ' semester'}
                                    value={r.semester}
                                    onChange={(v) => {
                                      update(r.id, 'semester', v);
                                      revealDraftTerm(
                                        draftTerm({ ...r, semester: v }),
                                      );
                                    }}
                                    options={[
                                      { value: '', label: 'Select' },
                                      { value: '1', label: '1st' },
                                      { value: '2', label: '2nd' },
                                      { value: '3', label: 'Summer' },
                                    ]}
                                  />
                                </TableCell>
                                <TableCell>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={'Remove row ' + (index + 1)}
                                    onClick={() => {
                                      setDirty(true);
                                      setReviewed(false);
                                      setDraft({
                                        ...draft,
                                        rows: draft.rows.filter(
                                          (row) => row.id !== r.id,
                                        ),
                                      });
                                    }}
                                  >
                                    <Trash2 size={16} />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                </section>
              );
            })}
          {issuesOnly && !groups.size && (
            <p className="muted">No individual rows need correction.</p>
          )}
        </div>
        <div className="action-bar review-bottom-actions">
          <Button
            variant="outline"
            disabled={draft.rows.length >= 300}
            onClick={() => {
              setDirty(true);
              setReviewed(false);
              revealDraftTerm(Infinity);
              setDraft({
                ...draft,
                rows: [
                  ...draft.rows,
                  {
                    id: crypto.randomUUID(),
                    code: '',
                    name: '',
                    units: '',
                    prerequisites: '',
                    corequisites: '',
                    year: '',
                    semester: '',
                    evidence: '',
                  },
                ],
              });
            }}
          >
            <Plus />
            Add Row
          </Button>
          <p className="muted">
            Separate course prerequisites with semicolons. Standing is a
            separate requirement in course details. Planning terms default to
            the recommended term; verify actual availability with USC.
          </p>
        </div>
        <details className="section-block extracted-text">
          <summary>Extracted text</summary>
          <pre>{draft.text || 'No readable text found.'}</pre>
        </details>
        <div className="confirmation-bar">
          <label className="checkbox-label" htmlFor="review-checked">
            <Checkbox
              id="review-checked"
              checked={reviewed}
              onCheckedChange={(v) => setReviewed(!!v)}
            />
            I checked all subjects and requirements against my prospectus.
          </label>
          <Button
            disabled={busy || !canConfirm}
            onClick={() => (data ? setReplaceOpen(true) : void confirm())}
          >
            {busy ? 'Saving...' : 'Confirm Curriculum'}
            <ArrowRight />
          </Button>
        </div>
        <AlertDialog open={replaceOpen} onOpenChange={setReplaceOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace curriculum?</AlertDialogTitle>
              <AlertDialogDescription>
                This replaces your saved curriculum, subject statuses, and
                semester plan.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={busy} onClick={() => void confirm()}>
                Confirm replacement
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }
  if (!data || !recordStats) return null;
  const yearOptions = [
    ...new Set(data.curriculum.subjects.map((subject) => subject.year)),
  ].sort((a, b) => a - b);
  const termOptions = [
    ...new Set(data.curriculum.subjects.map((subject) => subject.semester)),
  ].sort((a, b) => a - b);
  const shown = data.curriculum.subjects.filter(
    (s) =>
      (yearFilter === 'all' || String(s.year) === yearFilter) &&
      (termFilter === 'all' || String(s.semester) === termFilter) &&
      matchesSubject(
        s,
        statuses,
        search,
        STATUSES.includes(filter as Status) ? 'all' : filter,
        standingChecks,
      ) &&
      (!STATUSES.includes(filter as Status) ||
        statusOf(statuses, s.code) === filter),
  );
  const visibleYears = yearOptions.filter((year) =>
    shown.some((s) => s.year === year),
  );
  const isFiltered =
    !!search.trim() ||
    yearFilter !== 'all' ||
    termFilter !== 'all' ||
    filter !== 'all';
  const sumUnits = (subjects: typeof shown) =>
    subjects.reduce((units, subject) => units + subject.units, 0);
  const standingSubjects = data.curriculum.subjects.filter((s) => s.standing);
  const electiveSubjects = data.curriculum.subjects.filter(
    (s) => s.electiveOptions?.length,
  );
  const concurrent = new Set(
    Object.keys(statuses).filter((c) => statuses[c] === 'current'),
  );
  const conflicts = data.curriculum.subjects.filter(
    (s) =>
      statuses[s.code] === 'current' &&
      eligibility(s, completedCodes(statuses), concurrent, standingChecks)
        .state === 'blocked',
  );
  return (
    <div className="reference-stack subject-status-stage">
      {backToCurriculum && (
        <Button
          variant="outline"
          className="self-start"
          onClick={backToCurriculum}
        >
          Back to Program Curriculum
        </Button>
      )}
      <div className="action-bar">
        <div>
          <h2>Mark Subject Status</h2>
          <p className="muted">
            {data.setupComplete === false
              ? 'Curriculum confirmed. Record your subject statuses, then save your academic record.'
              : 'Update subject statuses and verification for your saved record.'}
          </p>
        </div>
        <Button onClick={() => void mark()} disabled={busy}>
          <Save />
          {busy
            ? 'Saving...'
            : data.setupComplete === false
              ? 'Save & Open Dashboard'
              : 'Save Statuses'}
        </Button>
      </div>
      {error && <Notice tone="warning">{error}</Notice>}
      {conflicts.length > 0 && (
        <Notice tone="warning">
          Unmet requirements for current subjects:{' '}
          {conflicts.map((s) => s.code).join(', ')}.
        </Notice>
      )}
      <fieldset
        className="view-switch curriculum-stage-tabs"
        aria-label="Curriculum record sections"
      >
        <button
          aria-pressed={recordTab === 'status'}
          onClick={() => setRecordTab('status')}
        >
          Mark Subject Status
        </button>
        <button
          aria-pressed={recordTab === 'verification'}
          onClick={() => setRecordTab('verification')}
        >
          Verification
        </button>
        <button
          aria-pressed={recordTab === 'summary'}
          onClick={() => setRecordTab('summary')}
        >
          Summary
        </button>
      </fieldset>
      <ProgramSummary data={data} stats={recordStats} completed />
      {recordTab === 'status' && (
        <>
          <div className="record-toolbar status-filters">
            <div className="reference-search">
              <Search aria-hidden="true" />
              <Input
                aria-label="Search review subjects"
                placeholder="Search subject code or title…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Choice
              label="Academic year"
              value={yearFilter}
              onChange={setYearFilter}
              options={[
                { value: 'all', label: 'All years' },
                ...yearOptions.map((year) => ({
                  value: String(year),
                  label: ordinal(year) + ' Year',
                })),
              ]}
            />
            <Choice
              label="Academic term"
              value={termFilter}
              onChange={setTermFilter}
              options={[
                { value: 'all', label: 'All terms' },
                ...termOptions.map((term) => ({
                  value: String(term),
                  label: semesterName(term),
                })),
              ]}
            />
            <Choice
              label="Filter academic record"
              value={filter}
              onChange={setFilter}
              options={[
                ...filterOptions.filter(
                  (option) =>
                    ![
                      'remaining',
                      'eligible',
                      'conditional',
                      'blocked',
                    ].includes(option.value),
                ),
                ...['remaining', 'failed', 'dropped'].map((status) => ({
                  value: status,
                  label: statusLabels[status],
                })),
                ...(data.setupComplete === false
                  ? []
                  : filterOptions.filter((item) =>
                      ['eligible', 'conditional', 'blocked'].includes(
                        item.value,
                      ),
                    )),
              ]}
            />
          </div>
          <div className="curriculum-accordions">
            {visibleYears.map((year, index) => {
              const yearSubjects = shown.filter((s) => s.year === year);
              const key = (isFiltered ? 'filtered-year:' : 'year:') + year;
              const open = expanded[key] ?? (isFiltered || index === 0);
              return (
                <section
                  className="reference-panel curriculum-group status-year"
                  key={year}
                >
                  <button
                    type="button"
                    className="curriculum-group-toggle"
                    aria-expanded={open}
                    aria-controls={'status-year-' + year}
                    onClick={() => toggleGroup(key, !open)}
                  >
                    <ChevronRight aria-hidden="true" />
                    <strong>{ordinal(year)} Year</strong>
                    <span>
                      {yearSubjects.length} subjects · {sumUnits(yearSubjects)}{' '}
                      units
                    </span>
                  </button>
                  <div
                    className="status-year-terms"
                    id={'status-year-' + year}
                    hidden={!open}
                  >
                    {open &&
                      termOptions.map((semester) => {
                        const termSubjects = yearSubjects.filter(
                          (s) => s.semester === semester,
                        );
                        if (!termSubjects.length) return null;
                        const moreKey = 'semester:' + year + ':' + semester;
                        const canExpand =
                          !isFiltered && termSubjects.length > 4;
                        const showAll = !canExpand || !!expanded[moreKey];
                        return (
                          <section className="status-semester" key={semester}>
                            <header className="row">
                              <h3>
                                <CalendarDays aria-hidden="true" />{' '}
                                {semesterName(semester)}
                              </h3>
                              <span className="muted">
                                {termSubjects.length} subjects ·{' '}
                                {sumUnits(termSubjects)} units
                              </span>
                            </header>
                            <Table
                              aria-label={
                                ordinal(year) +
                                ' Year ' +
                                semesterName(semester)
                              }
                              className="reference-table subject-status-table"
                            >
                              <TableHeader>
                                <TableRow>
                                  {[
                                    'Code',
                                    'Subject',
                                    'Units',
                                    'Prerequisite',
                                    'Status',
                                  ].map((h) => (
                                    <TableHead key={h}>{h}</TableHead>
                                  ))}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(showAll
                                  ? termSubjects
                                  : termSubjects.slice(0, 4)
                                ).map((s) => (
                                  <TableRow key={s.code}>
                                    <TableCell>
                                      <CourseCode code={s.code} />
                                    </TableCell>
                                    <TableCell>{s.name}</TableCell>
                                    <TableCell>{s.units}</TableCell>
                                    <TableCell>
                                      {s.prerequisites.join(', ') || 'None'}
                                      {s.standing && (
                                        <small className="block">
                                          {s.standing.text} -{' '}
                                          {standingChecks[s.code]?.state ??
                                            'unverified'}
                                        </small>
                                      )}
                                      {s.electiveOptions?.length ? (
                                        <small className="block">
                                          Elective slot -{' '}
                                          {electiveCredits[s.code]?.code ??
                                            'No verified selection'}
                                        </small>
                                      ) : null}
                                      {s.corequisites.length > 0 && (
                                        <small className="muted">
                                          Co: {s.corequisites.join(', ')}
                                        </small>
                                      )}
                                    </TableCell>
                                    <TableCell
                                      data-subject-status={statusOf(
                                        statuses,
                                        s.code,
                                      )}
                                    >
                                      <Choice
                                        label={s.code + ' status'}
                                        value={statusOf(statuses, s.code)}
                                        onChange={(v) => {
                                          setDirty(true);
                                          setStatuses((old) => ({
                                            ...old,
                                            [s.code]: v as Status,
                                          }));
                                        }}
                                        options={STATUSES.map((value) => ({
                                          value,
                                          label: statusLabels[value],
                                        }))}
                                      />
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                            {canExpand && (
                              <button
                                className="text-button status-more"
                                type="button"
                                aria-expanded={showAll}
                                onClick={() => toggleGroup(moreKey, !showAll)}
                              >
                                {showAll
                                  ? 'Show fewer subjects'
                                  : 'View ' +
                                    (termSubjects.length - 4) +
                                    ' more subjects'}
                              </button>
                            )}
                          </section>
                        );
                      })}
                  </div>
                </section>
              );
            })}
            {!shown.length && (
              <p className="reference-panel">No matching subjects.</p>
            )}
          </div>
        </>
      )}
      {recordTab === 'summary' && (
        <section className="reference-panel status-summary">
          <h2>Status Summary</h2>
          <dl>
            {STATUSES.map((status) => (
              <div key={status}>
                <dt>{statusLabels[status]}</dt>
                <dd>
                  {
                    data.curriculum.subjects.filter(
                      (s) => statusOf(statuses, s.code) === status,
                    ).length
                  }
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {recordTab === 'verification' && (
        <section className="reference-panel verification-stage">
          <h2>Standing and elective verification</h2>
          <p className="muted">
            These are your recorded confirmations, not an automated USC
            eligibility decision. Use your academic record or adviser guidance.
            Unverified standing permits a clearly conditional plan; unmet
            standing blocks enrollment eligibility.
          </p>
          <h3>Standing requirements</h3>
          {!standingSubjects.length && (
            <p className="muted">No standing requirements were recorded.</p>
          )}
          {standingSubjects.map((s) => (
            <article className="verification-row" key={s.code}>
              <h3>
                {s.code} - {s.standing!.text}
              </h3>
              <Choice
                label={s.code + ' standing confirmation'}
                value={standingChecks[s.code]?.state ?? 'unverified'}
                options={[
                  {
                    value: 'unverified',
                    label: 'Unverified - conditional eligibility',
                  },
                  { value: 'confirmed', label: 'Confirmed requirement met' },
                  { value: 'unmet', label: 'Confirmed requirement unmet' },
                ]}
                onChange={(value) => {
                  setDirty(true);
                  setStandingChecks((old) => {
                    const next = { ...old };
                    if (value === 'unverified') delete next[s.code];
                    else
                      next[s.code] = {
                        state: value as 'confirmed' | 'unmet',
                        evidence: old[s.code]?.evidence ?? '',
                      };
                    return next;
                  });
                }}
              />
              {standingChecks[s.code] && (
                <label htmlFor={'standing-note-' + encodeURIComponent(s.code)}>
                  Verification source / note (required)
                  <Input
                    id={'standing-note-' + encodeURIComponent(s.code)}
                    aria-label={s.code + ' standing verification note'}
                    maxLength={500}
                    value={standingChecks[s.code].evidence}
                    onChange={(e) => {
                      setDirty(true);
                      setStandingChecks((old) => ({
                        ...old,
                        [s.code]: {
                          ...old[s.code],
                          evidence: e.target.value,
                        },
                      }));
                    }}
                  />
                </label>
              )}
            </article>
          ))}
          <h3>Elective credit</h3>
          {!electiveSubjects.length && (
            <p className="muted">
              No listed elective equivalents were recorded.
            </p>
          )}
          {electiveSubjects.map((s) => (
            <article className="verification-row" key={s.code}>
              <h3>
                {s.code} - {s.name}
              </h3>
              <p className="muted">
                Credit applies to this original {s.units}-unit slot once.
                Unlisted substitutions require adviser verification and are not
                accepted automatically.
              </p>
              <Choice
                label={s.code + ' elective option'}
                value={electiveCredits[s.code]?.code ?? ''}
                options={[
                  { value: '', label: 'Choose a listed equivalent' },
                  ...s.electiveOptions!.map((code) => ({
                    value: code,
                    label: code,
                  })),
                ]}
                onChange={(value) => {
                  setDirty(true);
                  setElectiveCredits((old) => {
                    const next = { ...old };
                    if (!value) delete next[s.code];
                    else
                      next[s.code] = {
                        code: value,
                        verified: false,
                        evidence: '',
                      };
                    return next;
                  });
                }}
              />
              {electiveCredits[s.code] && (
                <>
                  <label
                    className="checkbox-label"
                    htmlFor={'elective-confirm-' + encodeURIComponent(s.code)}
                  >
                    <Checkbox
                      id={'elective-confirm-' + encodeURIComponent(s.code)}
                      checked={electiveCredits[s.code].verified}
                      onCheckedChange={(value) => {
                        setDirty(true);
                        setElectiveCredits((old) => ({
                          ...old,
                          [s.code]: { ...old[s.code], verified: !!value },
                        }));
                      }}
                    />
                    I verified that this course earns credit for this slot.
                  </label>
                  <label
                    htmlFor={'elective-note-' + encodeURIComponent(s.code)}
                  >
                    Credit verification source / note
                    <Input
                      id={'elective-note-' + encodeURIComponent(s.code)}
                      aria-label={s.code + ' elective verification note'}
                      maxLength={500}
                      value={electiveCredits[s.code].evidence}
                      onChange={(e) => {
                        setDirty(true);
                        setElectiveCredits((old) => ({
                          ...old,
                          [s.code]: {
                            ...old[s.code],
                            evidence: e.target.value,
                          },
                        }));
                      }}
                    />
                  </label>
                </>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

export function ProfileSettings({
  data,
  name,
  save,
  busy,
}: {
  data: RecordData;
  name: string;
  save: (d: RecordData) => Promise<boolean>;
  busy: boolean;
}) {
  const [studentName, setStudentName] = useState(data.profile?.name ?? name),
    [program, setProgram] = useState(data.curriculum.program ?? ''),
    [year, setYear] = useState(
      data.curriculum.curriculumYear?.toString() ?? '',
    ),
    [error, setError] = useState('');
  useUnsavedChanges(
    studentName !== (data.profile?.name ?? name) ||
      program !== (data.curriculum.program ?? '') ||
      year !== (data.curriculum.curriculumYear?.toString() ?? ''),
  );
  async function commit() {
    setError('');
    try {
      const next = validateRecord({
        ...data,
        profile: { name: studentName },
        curriculum: {
          ...data.curriculum,
          program: program.trim() || undefined,
          curriculumYear: year === '' ? undefined : Number(year),
        },
      });
      await save(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your profile fields.');
    }
  }
  return (
    <section className="section-block profile-settings">
      <h2>Student profile</h2>
      <p className="muted">Your name and academic program.</p>
      {error && <Notice tone="warning">{error}</Notice>}
      <label htmlFor="student-name">
        Student name
        <Input
          id="student-name"
          value={studentName}
          maxLength={100}
          onChange={(e) => setStudentName(e.target.value)}
        />
      </label>
      <label htmlFor="profile-program">
        Academic program
        <Input
          id="profile-program"
          value={program}
          maxLength={120}
          placeholder="Enter the program on your prospectus"
          onChange={(e) => setProgram(e.target.value)}
        />
      </label>
      <label htmlFor="profile-year">
        Curriculum year
        <Input
          id="profile-year"
          type="number"
          min="1950"
          max="2100"
          value={year}
          placeholder="Year of your curriculum edition"
          onChange={(e) => setYear(e.target.value)}
        />
      </label>
      <p className="muted">Planning assumptions are in Semester Planner.</p>
      <Button disabled={busy} onClick={() => void commit()}>
        <Save />
        {busy ? 'Saving…' : 'Save profile'}
      </Button>
    </section>
  );
}

export function DevelopmentSettings({
  reset,
  busy,
}: {
  reset: () => Promise<boolean>;
  busy: boolean;
}) {
  const [confirming, setConfirming] = useState(false),
    [failed, setFailed] = useState(false);
  return (
    <section
      className="development-settings"
      aria-labelledby="development-heading"
    >
      <p className="eyebrow">LOCAL DEVELOPMENT</p>
      <h2 id="development-heading">Development / Testing</h2>
      <p className="muted">
        Clears your saved curriculum and progress so you can test onboarding and
        curriculum import again.
      </p>
      <Button
        variant="outline"
        className="destructive-outline"
        disabled={busy}
        onClick={() => {
          setFailed(false);
          setConfirming(true);
        }}
      >
        <Trash2 aria-hidden="true" />
        Reset Academic Record
      </Button>
      <AlertDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!busy) setConfirming(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset your academic record?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove your saved curriculum, subject statuses, planner
              data, and settings for this account. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failed && (
            <Notice tone="warning">
              Reset failed. Your record is still available. Close this dialog to
              review the error and retry.
            </Notice>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              Keep my record
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (await reset()) setConfirming(false);
                else setFailed(true);
              }}
            >
              {busy ? 'Resetting…' : 'Reset Academic Record'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

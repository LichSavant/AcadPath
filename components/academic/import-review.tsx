'use client';
import { useState, useEffect, useRef, type ChangeEvent } from 'react';
import {
  Upload,
  FileText,
  X,
  Plus,
  Trash2,
  Save,
  ArrowRight,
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
  periodLabel,
  type RecordData,
  type Status,
} from '@/lib/academic';
import {
  Choice,
  Notice,
  statusLabels,
  filterOptions,
  useUnsavedChanges,
} from './shared';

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
  const [issuesOnly, setIssuesOnly] = useState(false);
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
  if (draft && pending)
    return (
      <div className="stack">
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
        {totalDiscrepancies(draft).map((issue, i) => (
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
        <label>
          <input
            type="checkbox"
            checked={issuesOnly}
            onChange={(e) => setIssuesOnly(e.target.checked)}
          />{' '}
          Show rows needing correction
        </label>
        <section className="panel table-panel extraction-table">
          <Table>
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
              {draft.rows.map((r, index) => {
                const issues = reviewIssues(r, draft.rows);
                if (issuesOnly && !issues.length) return null;
                return (
                  <TableRow key={r.id}>
                    <TableCell data-label="Code">
                      <Input
                        aria-label={'Row ' + (index + 1) + ' code'}
                        value={r.code}
                        onChange={(e) => update(r.id, 'code', e.target.value)}
                      />
                    </TableCell>
                    <TableCell data-label="Subject">
                      <Input
                        aria-label={'Row ' + (index + 1) + ' subject'}
                        value={r.name}
                        onChange={(e) => update(r.id, 'name', e.target.value)}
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
                          Planning terms (1, 2, 3 = Summer; separate with
                          semicolons)
                          <Input
                            id={'offered-' + r.id}
                            value={r.offered ?? r.semester}
                            onChange={(e) =>
                              update(r.id, 'offered', e.target.value)
                            }
                          />
                        </label>
                        <label htmlFor={'standing-' + r.id}>
                          Year-standing requirement (source wording)
                          <Input
                            id={'standing-' + r.id}
                            value={r.standing ?? ''}
                            onChange={(e) =>
                              update(r.id, 'standing', e.target.value)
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
                              A listed option still needs verified credit for
                              this slot. Options are not additional required
                              subjects.
                            </p>
                          </details>
                        ) : null}
                        <p>
                          {r.evidence || 'Manually entered from prospectus'}
                        </p>
                        <label htmlFor={'coreq-' + r.id}>
                          Corequisite
                          <Input
                            id={'coreq-' + r.id}
                            value={r.corequisites}
                            onChange={(e) =>
                              update(r.id, 'corequisites', e.target.value)
                            }
                            aria-label={'Row ' + (index + 1) + ' corequisite'}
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
                        onChange={(e) => update(r.id, 'units', e.target.value)}
                      />
                    </TableCell>
                    <TableCell data-label="Prerequisite">
                      <Input
                        aria-label={'Row ' + (index + 1) + ' prerequisite'}
                        value={r.prerequisites}
                        placeholder="None"
                        onChange={(e) =>
                          update(r.id, 'prerequisites', e.target.value)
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
                        onChange={(e) => update(r.id, 'year', e.target.value)}
                      />
                    </TableCell>
                    <TableCell data-label="Semester">
                      <Choice
                        label={'Row ' + (index + 1) + ' semester'}
                        value={r.semester}
                        onChange={(v) => update(r.id, 'semester', v)}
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
                            rows: draft.rows.filter((row) => row.id !== r.id),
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
        </section>
        <div className="action-bar">
          <Button
            variant="outline"
            disabled={draft.rows.length >= 300}
            onClick={() => {
              setDirty(true);
              setReviewed(false);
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
            disabled={busy || !reviewed || !draft.rows.length}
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
  if (!data) return null;
  const shown = data.curriculum.subjects.filter((s) =>
    matchesSubject(s, statuses, search, filter, standingChecks),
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
    <div className="stack">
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
            Update each subject, then save your academic record.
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
      <div className="record-toolbar">
        <Input
          aria-label="Search review subjects"
          placeholder="Search code or subject"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Choice
          label="Filter academic record"
          value={filter}
          onChange={setFilter}
          options={
            data.setupComplete === false
              ? filterOptions.filter(
                  (o) =>
                    !['eligible', 'conditional', 'blocked'].includes(o.value),
                )
              : filterOptions
          }
        />
        <span className="muted">{shown.length} subjects</span>
      </div>
      <section className="panel table-panel status-table">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                'Code',
                'Subject',
                'Units',
                'Prerequisite',
                'Year / Semester',
                'Status',
              ].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((s) => (
              <TableRow key={s.code}>
                <TableCell>
                  <strong>{s.code}</strong>
                </TableCell>
                <TableCell>{s.name}</TableCell>
                <TableCell>{s.units}</TableCell>
                <TableCell>
                  {s.prerequisites.join(', ') || 'None'}
                  {s.standing && (
                    <small className="block">
                      {s.standing.text} -{' '}
                      {standingChecks[s.code]?.state ?? 'unverified'}
                    </small>
                  )}
                  {s.electiveOptions?.length ? (
                    <small className="block">
                      Elective slot -{' '}
                      {electiveCredits[s.code]?.code ?? 'No verified selection'}
                    </small>
                  ) : null}
                  {s.corequisites.length > 0 && (
                    <small className="muted">
                      Co: {s.corequisites.join(', ')}
                    </small>
                  )}
                </TableCell>
                <TableCell>
                  {s.year} / {periodLabel(s.semester)}
                </TableCell>
                <TableCell>
                  <Choice
                    label={s.code + ' status'}
                    value={statusOf(statuses, s.code)}
                    onChange={(v) => {
                      setDirty(true);
                      setStatuses((old) => ({ ...old, [s.code]: v as Status }));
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
        {!shown.length && <p className="table-empty">No matching subjects.</p>}
      </section>
      {data.curriculum.subjects.some(
        (s) => s.standing || s.electiveOptions?.length,
      ) && (
        <section className="section-block stack">
          <h2>Standing and elective verification</h2>
          <p className="muted">
            These are your recorded confirmations, not an automated USC
            eligibility decision. Use your academic record or adviser guidance.
            Unverified standing permits a clearly conditional plan; unmet
            standing blocks enrollment eligibility.
          </p>
          {data.curriculum.subjects
            .filter((s) => s.standing)
            .map((s) => (
              <article className="soft-panel stack" key={s.code}>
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
                  <label
                    htmlFor={'standing-note-' + encodeURIComponent(s.code)}
                  >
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
          {data.curriculum.subjects
            .filter((s) => s.electiveOptions?.length)
            .map((s) => (
              <article className="soft-panel stack" key={s.code}>
                <h3>
                  {s.code} - {s.name}
                </h3>
                <p className="muted">
                  Credit applies to this original {s.units}-unit slot once.
                  Unlisted substitutions require adviser verification and are
                  not accepted automatically.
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

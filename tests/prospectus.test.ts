import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseProspectusText,
  confirmProspectus,
  layoutText,
  reviewIssues,
  totalDiscrepancies,
  validateProspectusFile,
} from '../lib/prospectus.ts';
import { validateRecord } from '../lib/import.ts';
import { isSetupComplete } from '../lib/academic.ts';
const source =
  'FIRST YEAR\nFIRST SEMESTER\nCode\tSubject\tUnits\tPrerequisite\nTEST 101\tFoundation\t3\tNone\nTEST 102\tCommunication\t2\tNone\nSECOND SEMESTER\nTEST 201\tApplications\t4\tTEST 101 and TEST 102';
const draft = () =>
  parseProspectusText(source, 'Test curriculum.pdf', 'pdf-text');
void test('extracts only source rows with year, semester and multiple prerequisites', () => {
  const d = draft();
  assert.equal(d.rows.length, 3);
  const c = confirmProspectus(d);
  assert.deepEqual(c.subjects[2].prerequisites, ['TEST 101', 'TEST 102']);
  assert.equal(c.subjects[2].semester, 2);
  assert.equal(c.subjects[2].units, 4);
  assert.equal(c.prospectus?.filename, 'Test curriculum.pdf');
});
void test('unrecognized text creates no invented curriculum', () => {
  const d = parseProspectusText(
    'University heading\nPlease contact the registrar',
    'scan.jpg',
    'ocr',
  );
  assert.deepEqual(d.rows, []);
  assert.throws(() => confirmProspectus(d));
});
void test('missing year, semester or ambiguous units require correction', () => {
  const d = parseProspectusText('TEST 101 Foundation 3 1 4', 'scan.png', 'ocr');
  assert.equal(d.rows[0].units, '');
  assert.equal(d.rows[0].year, '');
  assert.throws(() => confirmProspectus(d));
  Object.assign(d.rows[0], { year: '1', semester: '1', units: '4' });
  assert.equal(confirmProspectus(d).subjects[0].units, 4);
});
void test('subject titles containing year headings remain subjects', () => {
  const d = parseProspectusText(
    'FIRST YEAR\nFIRST SEMESTER\nTEST 101 First Year Experience 3 None',
    'file.pdf',
    'pdf-text',
  );
  assert.equal(d.rows[0].name, 'First Year Experience');
});
void test('geometric text groups rows and preserves table columns', () => {
  assert.equal(
    layoutText([
      { text: 'TEST', x: 0, y: 10, width: 25, height: 10 },
      { text: '101', x: 30, y: 10, width: 20, height: 10 },
      { text: 'Foundation', x: 120, y: 11, width: 60, height: 10 },
      { text: 'Next', x: 0, y: 30, width: 20, height: 10 },
    ]),
    'TEST 101\tFoundation\nNext',
  );
});
void test('rejects duplicate rows, absent prerequisite references and cycles at confirmation', () => {
  const d = draft();
  d.rows.push({ ...d.rows[0], id: '4' });
  assert.throws(() => confirmProspectus(d), /unique/i);
  const missing = draft();
  missing.rows[0].prerequisites = 'TEST 999';
  assert.throws(() => confirmProspectus(missing));
  const cycle = draft();
  cycle.rows[0].prerequisites = 'TEST 201';
  assert.throws(() => confirmProspectus(cycle), /cycle/i);
});
void test('file constraints accept PDF PNG JPG JPEG and reject misleading files', () => {
  for (const [name, type] of [
    ['a.PDF', 'application/pdf'],
    ['a.png', 'image/png'],
    ['a.jpg', 'image/jpeg'],
    ['a.jpeg', ''],
  ])
    assert.doesNotThrow(() =>
      validateProspectusFile({ name, type, size: 100 }),
    );
  for (const f of [
    { name: 'a.csv', type: '', size: 10 },
    { name: 'a.pdf', type: 'image/png', size: 10 },
    { name: 'a.pdf', type: '', size: 0 },
    { name: 'a.jpg', type: '', size: 21 * 1024 * 1024 },
  ])
    assert.throws(() => validateProspectusFile(f));
});
void test('confirmed curriculum persists as incomplete until every status is reviewed', () => {
  const record = {
    curriculum: confirmProspectus(draft()),
    statuses: {},
    plan: [],
    settings: {
      startYear: 2027,
      startSemester: 1,
      maxUnits: 18,
      assumeCurrentPass: false,
    },
    setupComplete: false,
  };
  const confirmed = validateRecord(record);
  assert.equal(isSetupComplete(confirmed), false);
  assert.equal(isSetupComplete(null), false);
  assert.throws(
    () => validateRecord({ ...record, setupComplete: true }),
    /every subject/,
  );
  assert.throws(
    () => validateRecord({ ...record, statuses: { 'TEST 101': 'completed' } }),
    /Finish curriculum setup/,
  );
  const complete = validateRecord({
    ...record,
    setupComplete: true,
    statuses: {
      'TEST 101': 'completed',
      'TEST 102': 'current',
      'TEST 201': 'remaining',
    },
  });
  assert.equal(isSetupComplete(complete), true);
  assert.deepEqual(
    validateRecord(JSON.parse(JSON.stringify(complete))),
    complete,
  );
  const { setupComplete: _setupComplete, ...legacy } = complete;
  assert.equal(isSetupComplete(validateRecord(legacy)), true);
});

void test('explicit total credits take priority and blank requirements retain their columns', () => {
  const d = parseProspectusText(
    'First Year First Semester\nCode\tTitle\tTotal Units\tLab Units\tPrerequisite\tCorequisite\nREL-ED\tFaith 2\t3\t1\t\tTEST 101',
    'table.pdf',
    'pdf-text',
  );
  assert.deepEqual(
    d.rows.map((r) => [
      r.code,
      r.name,
      r.units,
      r.prerequisites,
      r.corequisites,
    ]),
    [['REL-ED', 'Faith 2', '3', '', 'TEST 101']],
  );
});
void test('aligned parallel tables retain separate semesters and wrapped descriptions', () => {
  const tokens = [
    ['First Year', 0, 0],
    ['First Semester', 0, 20],
    ['Second Semester', 350, 20],
    ['Code', 0, 40],
    ['Title', 100, 40],
    ['Units', 240, 40],
    ['Code', 350, 40],
    ['Title', 450, 40],
    ['Units', 590, 40],
    ['CS 101', 0, 60],
    ['Design', 100, 60],
    ['3', 240, 60],
    ['CS 102', 350, 60],
    ['Design 2', 450, 60],
    ['4', 590, 60],
    ['Principles', 100, 80],
  ] as const;
  const text = layoutText(
    tokens.map(([text, x, y]) => ({ text, x, y, height: 10, width: 40 })),
  );
  const curriculum = confirmProspectus(
    parseProspectusText(text, 'parallel.pdf', 'pdf-text'),
  );
  assert.deepEqual(
    curriculum.subjects.map((s) => [
      s.code,
      s.name,
      s.year,
      s.semester,
      s.units,
    ]),
    [
      ['CS 101', 'Design Principles', 1, 1, 3],
      ['CS 102', 'Design 2', 1, 2, 4],
    ],
  );
});
void test('explicit semester totals expose missing course credit', () => {
  const d = parseProspectusText(
    source + '\nSemester Total Units: 5',
    'test.pdf',
    'pdf-text',
  );
  assert.throws(() => confirmProspectus(d), /printed total of 5/);
  d.rows[2].units = '5';
  assert.equal(confirmProspectus(d).subjects[2].units, 5);
});
void test('unsupported alternatives block confirmation while structured standing remains valid and unverified', () => {
  const alternative = parseProspectusText(
    source.replace('TEST 101 and TEST 102', 'TEST 101 or TEST 102'),
    'test.pdf',
    'pdf-text',
  );
  assert.throws(() => confirmProspectus(alternative));
  const standing = parseProspectusText(
    source.replace('TEST 101 and TEST 102', 'Third year standing'),
    'test.pdf',
    'pdf-text',
  );
  assert.deepEqual(confirmProspectus(standing).subjects[2].standing, {
    year: 3,
    text: 'Third year standing',
  });
  assert.deepEqual(confirmProspectus(standing).subjects[2].prerequisites, []);
});
void test('page evidence, explicit offerings and program metadata survive confirmation', () => {
  const d = parseProspectusText(
    'Program: Example Studies\nCurriculum year: 2024\nFirst Year First Semester\nCode\tTitle\tUnits\tOffered\nTEST 101\tFoundation\t3\t1 and 2\n\f\nSecond Semester\nCode\tTitle\tUnits\tOffered\nTEST 102\tProject\t4\t2',
    'metadata.pdf',
    'pdf-text',
  );
  const c = confirmProspectus(d);
  assert.deepEqual(
    d.rows.map((r) => r.page),
    [1, 2],
  );
  assert.equal(c.program, 'Example Studies');
  assert.equal(c.curriculumYear, 2024);
  assert.deepEqual(
    c.subjects.map((s) => s.offered),
    [[1, 2], [2]],
  );
});
void test('four-year PDF preserves all fields and supports an irregular student forecast', async () => {
  const { readFile } = await import('node:fs/promises');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { summary, forecast, planWarnings, simulate, descendants } =
    await import('../lib/academic.ts');
  const fixture = (suffix: string) =>
    new URL('./fixtures/synthetic-four-year' + suffix, import.meta.url);
  const expected = JSON.parse(
    await readFile(fixture('.expected.json'), 'utf8'),
  );
  const task = getDocument({
    data: new Uint8Array(await readFile(fixture('.pdf'))),
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      pages.push(
        layoutText(
          content.items.flatMap((t) =>
            'str' in t
              ? [
                  {
                    text: t.str,
                    x: t.transform[4],
                    y: -t.transform[5],
                    width: t.width,
                    height: t.height,
                  },
                ]
              : [],
          ),
        ),
      );
    }
    const curriculum = confirmProspectus(
      parseProspectusText(
        pages.join('\n\f\n'),
        'synthetic-four-year.pdf',
        'pdf-text',
      ),
    );
    assert.deepEqual(curriculum.subjects, expected);
    const record = validateRecord({
      curriculum,
      statuses: { CS101: 'failed', MA101: 'completed' },
      plan: [],
      settings: {
        startYear: 2026,
        startSemester: 2,
        maxUnits: 14,
        assumeCurrentPass: false,
      },
    });
    assert.equal(summary(record).completedUnits, 3);
    assert.equal(summary(record).remainingUnits, 109);
    assert.ok(descendants(curriculum.subjects, 'CS101').includes('CS801'));
    const result = forecast(record);
    assert.deepEqual(result.unresolved, []);
    assert.deepEqual(planWarnings(record, result.plan), []);
    // A backlog can use the first available planning term, with an advisory
    // warning when the placement differs from the prescribed semester.
    assert.ok(result.plan[0].codes.includes('CS101'));
    assert.ok(
      result.availabilityWarnings.some((warning) =>
        warning.startsWith('CS101: Alternative-term placement'),
      ),
    );
    assert.ok(result.plan.find((t) => t.codes.includes('CS801'))!.term > 0);
    const before = structuredClone(record);
    simulate(record, { code: 'CS101', action: 'delay', term: 3 });
    assert.deepEqual(record, before);
  } finally {
    await task.destroy();
  }
});

void test('centered grade-sheet columns retain wrapped titles, elective codes and semester totals', () => {
  const token = (text: string, x: number, y: number, width = 12) => ({
    text,
    x,
    y,
    width,
    height: 8,
  });
  const tokens = [token('First Year', 135, 20)];
  for (const offset of [0, 220]) {
    const side = (s: string, x: number, y: number, w = 12) =>
      token(s, x + offset, y, w);
    tokens.push(
      side('Grade', 0, 5),
      side('Code', 30, 8),
      side('Course Title', 75, 5),
      side('Unit/s', 150, 5),
      side(offset ? 'Second Semester' : 'First Semester', 55, 32),
      side(offset ? 'GE-EL: B' : 'GE-EL: A', 26, 50),
      side('Studio', 70, 47),
      side('Practice', 70, 54),
      side('3', 151, 50),
      side('Total', 80, 67),
      side('3', 151, 67),
    );
  }
  tokens.push(token('Year 1', 175, 50), token('st', 191, 47, 5));
  const d = parseProspectusText(
    layoutText(tokens),
    'grade-sheet.pdf',
    'pdf-text',
  );
  assert.equal(d.rows[0].prerequisites, 'Year 1st');
  assert.throws(() => confirmProspectus(d));
  d.rows[0].prerequisites = '';
  assert.deepEqual(
    confirmProspectus(d).subjects.map((s) => [
      s.code,
      s.name,
      s.semester,
      s.units,
    ]),
    [
      ['GE-EL: A', 'Studio Practice', 1, 3],
      ['GE-EL: B', 'Studio Practice', 2, 3],
    ],
  );
  assert.equal(d.printedTotals?.length, 2);
});
void test('split hours header preserves credit and flags combined requirements and summer terms', () => {
  const h =
    'No. of Hrs./Wk\tPre-Requisite(s)/Co-\nGrade\tCOURSE NO.\tDESCRIPTIVE TITLE\tUnits\nLec\tLab\tRequisite\n';
  const d = parseProspectusText(
    'First Year First Semester\n' +
      h +
      'IT 113\tComputing\t2\t3\t3\tnone\nLAB 123\tTraining\t3\t0\t(3)\tnone\nTOTAL\t5\t3\t3\nSUMMER OR THIRD TERM\n' +
      h +
      'IT 303\tCapstone\t2\t3\t3\t4th Year Standing',
    'checklist.pdf',
    'pdf-text',
  );
  assert.equal(d.rows[0].units, '3');
  assert.equal(d.rows[1].units, '(3)');
  assert.equal(d.rows[2].semester, '3');
  assert.equal(d.rows[2].standing, '4th Year Standing');
  assert.equal(d.rows[2].prerequisites, '');
  assert.throws(() => confirmProspectus(d), /unresolved credit values/);
});

void test('USC Course/Requisite tables preserve letter codes, wrapped cells, labelled requirements and printed totals', () => {
  const tokens: {
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[] = [];
  const line = (y: number, cells: string[]) => {
    for (const [i, text] of cells.entries()) {
      if (text)
        tokens.push({
          text,
          x: [10, 100, 300, 350][i],
          y,
          width: 30,
          height: 8,
        });
    }
  };
  line(0, ['BACHELOR OF SCIENCE']);
  line(12, ['IN COMPUTER SCIENCE']);
  line(24, ['Effective Year: 2023 | Year Level 1']);
  line(36, ['1ST Semester']);
  const header = ['Course', 'Course Description', 'Units', 'Requisite'];
  line(48, header);
  line(60, ['CIS 1101', 'PROGRAMMING I', '3.0', '']);
  line(72, ['GE-MMW', 'MATHEMATICS IN THE MODERN WORLD', '3.0', '']);
  line(84, [
    'CIS 1202',
    'WEB DEVELOPMENT',
    '3.0',
    'PREREQUISITE CIS 1101; COREQUISITE LAB',
  ]);
  line(96, ['', 'I', '', '1202']);
  line(108, ['LAB 1202', 'LABORATORY', '1.0', '']);
  line(120, ['Total Units: 10.0']);
  line(132, ['2ND Semester']);
  line(144, header);
  line(156, ['CS ELEC', 'CS ELECTIVE', '3.0', '2ND YEAR STANDING']);
  line(168, ['Total Units: 3.0']);
  line(180, ['Summer']);
  line(192, header);
  line(204, [
    'CIS 2104',
    'INFORMATION MANAGEMENT II',
    '3.0',
    'PREREQUISITE CIS 1101',
  ]);
  line(216, ['Total Units: 3.0']);
  const draft = parseProspectusText(
    layoutText(tokens) +
      '\n\f\nBS Computer Science | Effective Year 2023 | Reformatted from supplied prospectus\t2',
    'usc-check.pdf',
    'pdf-text',
  );
  assert.equal(draft.program, 'BACHELOR OF SCIENCE IN COMPUTER SCIENCE');
  assert.equal(draft.curriculumYear, 2023);
  assert.equal(draft.rows.length, 6);
  assert.equal(
    draft.rows.reduce((sum, row) => sum + Number(row.units), 0),
    16,
  );
  assert.ok(draft.rows.every((row) => row.year === '1'));
  assert.equal(draft.rows[2].name, 'WEB DEVELOPMENT I');
  assert.equal(draft.rows[2].prerequisites, 'CIS 1101');
  assert.equal(draft.rows[2].corequisites, 'LAB 1202');
  assert.equal(draft.rows[4].code, 'CS ELEC');
  assert.equal(draft.rows[4].standing, '2ND YEAR STANDING');
  assert.deepEqual(reviewIssues(draft.rows[4], draft.rows), []);
  assert.equal(draft.rows[5].semester, '3');
  assert.equal(draft.rows[5].summer, true);
  assert.equal(draft.printedTotals?.length, 3);
  assert.deepEqual(totalDiscrepancies(draft), []);
  assert.equal(confirmProspectus(draft).subjects.length, 6);
  for (const label of ['Course Code', 'Subject Code']) {
    const alternate = parseProspectusText(
      'First Year First Semester\n' +
        label +
        '\tCourse Description\tUnits\tRequisite\nGE-MMW\tMathematics\t3\t',
      'header.pdf',
      'pdf-text',
    );
    assert.equal(alternate.rows[0].code, 'GE-MMW');
    assert.equal(alternate.rows[0].name, 'Mathematics');
  }
});

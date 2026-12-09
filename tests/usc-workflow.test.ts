import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  layoutText,
  parseProspectusText,
  confirmProspectus,
  totalDiscrepancies,
} from '../lib/prospectus.ts';
import { validateRecord } from '../lib/import.ts';
import {
  defaultSettings,
  summary,
  forecast,
  evaluatePlan,
  projectPath,
  simulate,
  termInfo,
  type RecordData,
} from '../lib/academic.ts';

void test('supplied USC BSCS prospectus: confirm, progress, conditional summer plan, simulation, save and reload', async () => {
  const path = process.env.ACADPATH_PROSPECTUS_PATH;
  assert.ok(path, 'Set ACADPATH_PROSPECTUS_PATH to the supplied real PDF');
  const base = process.env.ACADPATH_TEST_URL ?? 'http://localhost:3000';
  const login = await fetch(
    base + '/signin-with-chatgpt?return_to=/workspace',
    { redirect: 'manual' },
  );
  assert.equal(login.status, 302);
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const headers = {
    Cookie: cookie,
    'Content-Type': 'application/json',
    Origin: base,
  };
  const request = async (method: string, body?: unknown) => {
    const res = await fetch(base + '/api/record', {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      status: res.status,
      value: (await res.json()) as {
        data: RecordData | null;
        revision: number;
        success?: boolean;
      },
    };
  };
  const original = await request('GET');
  assert.deepEqual(
    original.value,
    { data: null, revision: 0 },
    'Run against an empty isolated local database',
  );
  const task = getDocument({
    data: new Uint8Array(await readFile(path)),
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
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
    const draft = parseProspectusText(
      pages.join('\n\f\n'),
      'BSCS_Prospectus_2023.pdf',
      'pdf-text',
    );
    assert.deepEqual(totalDiscrepancies(draft), []);
    const curriculum = confirmProspectus(draft);
    assert.equal(curriculum.subjects.length, 61);
    assert.equal(
      curriculum.subjects.reduce((n, s) => n + s.units, 0),
      175,
    );
    assert.equal(
      new Set(curriculum.subjects.map((s) => s.year + ':' + s.semester)).size,
      8,
    );
    assert.equal(curriculum.subjects.filter((s) => s.semester === 3).length, 6);
    assert.deepEqual(
      curriculum.subjects
        .filter((s) => s.standing)
        .map((s) => [s.code, s.standing?.text]),
      [
        ['CIS 2205', '2ND YEAR STANDING'],
        ['CS 3206', '2ND YEAR STANDING'],
        ['CS FREE EL', '3RD YEAR STANDING'],
      ],
    );
    const electives = curriculum.subjects.filter(
      (s) => s.electiveOptions?.length,
    );
    assert.deepEqual(
      electives.map((s) => s.code),
      ['GE-FREELEC 1', 'GE-FREELEC 2', 'GE-FREELEC 3', 'CS ELEC', 'CS FREE EL'],
    );
    assert.equal(
      electives.find((s) => s.code === 'CS ELEC')!.electiveOptions!.length,
      18,
    );
    assert.ok(electives[0].electiveOptions!.includes('GE-FEL OTC'));
    let data = validateRecord({
      curriculum,
      statuses: {},
      plan: [],
      settings: defaultSettings(curriculum),
      setupComplete: false,
    });
    const confirmed = await request('PUT', { data, revision: 0 });
    assert.equal(confirmed.status, 200);
    let revision = confirmed.value.revision;
    assert.deepEqual((await request('GET')).value.data, data);
    // Disposable acceptance-test statuses; these are not a real student's grades.
    data = validateRecord({
      ...data,
      setupComplete: true,
      statuses: Object.fromEntries(
        curriculum.subjects.map((s) => [
          s.code,
          s.code === 'CIS 1101'
            ? 'completed'
            : s.code === 'CIS 1102N'
              ? 'current'
              : 'remaining',
        ]),
      ),
    });
    assert.equal(summary(data).completedUnits, 3);
    assert.equal(summary(data).totalUnits, 175);
    assert.equal(summary(data).current.length, 1);
    const progress = await request('PUT', { data, revision });
    assert.equal(progress.status, 200);
    revision = progress.value.revision;
    const pathResult = forecast(data);
    assert.deepEqual(pathResult.unresolved, []);
    assert.ok(pathResult.conditional.includes('CIS 2205'));
    data = { ...data, plan: pathResult.plan };
    assert.deepEqual(evaluatePlan(data).warnings, []);
    assert.equal(data.settings.includeSummer, true);
    assert.deepEqual(
      [0, 1, 2].map((offset) => termInfo(data.settings, offset).semester),
      [1, 2, 3],
    );
    for (const subject of curriculum.subjects.filter((s) => s.semester === 3)) {
      const term = data.plan.find((t) => t.codes.includes(subject.code));
      assert.ok(term);
      if (termInfo(data.settings, term.term).semester !== 3) {
        // A backlog may be forecast outside its prescribed semester.
        assert.ok(
          pathResult.availabilityWarnings.some((warning) =>
            warning.startsWith(subject.code + ': Alternative-term placement'),
          ),
        );
      }
    }
    const saved = await request('PUT', { data, revision });
    assert.equal(saved.status, 200);
    revision = saved.value.revision;
    assert.deepEqual((await request('GET')).value.data, data);
    const before = JSON.stringify(data);
    const whatIf = simulate(data, {
      code: 'CIS 1102N',
      action: 'fail',
      term: 0,
    });
    assert.deepEqual(evaluatePlan(whatIf.data).warnings, []);
    assert.equal(JSON.stringify(data), before);
    assert.ok(projectPath(data).conditional.length > 0);
    const workspace = await fetch(base + '/workspace', { headers });
    assert.equal(workspace.status, 200);
    assert.ok((await workspace.text()).includes('Course Map'));
    console.log(
      JSON.stringify({
        subjects: 61,
        units: 175,
        prescribedTerms: 8,
        summerSubjects: 6,
        standingRequirements: 3,
        electiveSlots: 5,
        electiveOptionCounts: electives.map((s) => [
          s.code,
          s.electiveOptions!.length,
        ]),
        plannedTerms: data.plan.length,
        conditionalSubjects: evaluatePlan(data).conditional.length,
        revision,
        persisted: true,
        simulationIsolated: true,
      }),
    );
  } finally {
    await task.destroy();
    assert.equal((await request('DELETE')).status, 200);
    assert.deepEqual((await request('GET')).value, { data: null, revision: 0 });
  }
});

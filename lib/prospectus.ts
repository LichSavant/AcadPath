import { validateCurriculum } from './import.ts';
import { standingYear, type Curriculum } from './academic.ts';

export type DraftRow = {
  id: string;
  code: string;
  name: string;
  units: string;
  prerequisites: string;
  corequisites: string;
  year: string;
  semester: string;
  page?: number;
  summer?: boolean;
  offered?: string;
  standing?: string;
  electiveOptions?: string[];
  evidence: string;
};
export type ProspectusDraft = {
  name: string;
  filename: string;
  program?: string;
  curriculumYear?: number;
  method: 'pdf-text' | 'ocr' | 'mixed';
  text: string;
  printedTotals?: {
    label: string;
    units: number;
    year: string;
    semester: string;
  }[];
  rows: DraftRow[];
};
export type TextToken = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

// Geometric line reconstruction preserves wide table gaps instead of flattening
// columns into a sentence. Unknown fields are deliberately left blank for review.
export function layoutText(tokens: TextToken[]): string {
  const lines: { y: number; height: number; tokens: TextToken[] }[] = [];
  for (const token of [...tokens]
    .filter((t) => t.text.trim())
    .sort((a, b) => a.y - b.y || a.x - b.x)) {
    let line = lines.find(
      (l) =>
        Math.abs(l.y - token.y) <=
        Math.max(2, Math.min(l.height, token.height) * 0.45),
    );
    if (!line) {
      line = { y: token.y, height: token.height, tokens: [] };
      lines.push(line);
    }
    line.tokens.push(token);
  }
  // Some forms center a single credit value beside several lines of course text.
  // Use that value as the row baseline when both panels have the same printed schema.
  const header = lines.find(
    (l) =>
      l.tokens.filter((t) => /^unit\/s$/i.test(t.text.trim())).length === 2,
  );
  if (header) {
    const titles = header.tokens
      .filter((t) => /^course title$/i.test(t.text.trim()))
      .sort((a, b) => a.x - b.x);
    const credits = header.tokens
      .filter((t) => /^unit\/s$/i.test(t.text.trim()))
      .sort((a, b) => a.x - b.x);
    const codes = tokens
      .filter(
        (t) =>
          /^code$/i.test(t.text.trim()) &&
          Math.abs(t.y - header.y) < header.height * 1.5,
      )
      .sort((a, b) => a.x - b.x);
    const grades = header.tokens
      .filter((t) => /^grade$/i.test(t.text.trim()))
      .sort((a, b) => a.x - b.x);
    if (titles.length === 2 && codes.length === 2 && grades.length === 2) {
      const result = [];
      let complete = true;
      const years = tokens
        .filter((t) =>
          /^(first|second|third|fourth|fifth|sixth) year$/i.test(t.text.trim()),
        )
        .sort((a, b) => a.y - b.y);
      for (const [index, year] of years.entries()) {
        for (const side of [0, 1]) {
          const left = grades[side].x - 3;
          const right = side === 0 ? grades[1].x - 3 : Infinity;
          const region = tokens.filter(
            (t) =>
              t.text.trim() &&
              t.x >= left &&
              t.x < right &&
              t.y > year.y + 1 &&
              t.y < (years[index + 1]?.y ?? Infinity) - 1,
          );
          const semester = region.find((t) =>
            /^(first|second) semester$/i.test(t.text.trim()),
          );
          const total = region.find((t) => /^total$/i.test(t.text.trim()));
          if (!semester || !total) {
            complete = false;
            continue;
          }
          const credit = credits[side];
          const inCredit = (t: TextToken) =>
            t.x >= credit.x - 3 && t.x < credit.x + credit.width + 3;
          const body = region.filter(
            (t) => t.y > semester.y + 2 && t.y < total.y - 2,
          );
          const rows = body
            .filter((t) => inCredit(t) && /^\d+(?:\.\d+)?$/.test(t.text.trim()))
            .sort((a, b) => a.y - b.y);
          if (!rows.length) complete = false;
          result.push(
            year.text,
            semester.text,
            'Code\tTitle\tUnits\tPrerequisite',
          );
          for (const [i, row] of rows.entries()) {
            const top = i ? (rows[i - 1].y + row.y) / 2 : -Infinity;
            const bottom = rows[i + 1] ? (rows[i + 1].y + row.y) / 2 : Infinity;
            const cols = ['', '', '', ''];
            for (const t of body
              .filter((t) => t.y >= top && t.y < bottom)
              .sort((a, b) =>
                Math.abs(a.y - b.y) <= Math.max(a.height, b.height) * 0.45
                  ? a.x - b.x
                  : a.y - b.y,
              )) {
              const column = inCredit(t)
                ? 2
                : t.x > credit.x
                  ? 3
                  : t.x < codes[side].x + codes[side].width + 3
                    ? 0
                    : 1;
              cols[column] = (
                cols[column] +
                ((column === 0 && cols[column].endsWith('-')) ||
                (/\d$/.test(cols[column]) &&
                  /^(st|nd|rd|th)$/i.test(t.text.trim()))
                  ? ''
                  : ' ') +
                t.text.trim()
              ).trim();
            }
            result.push(cols.join('\t'));
          }
          const printed = region.find(
            (t) =>
              inCredit(t) &&
              Math.abs(t.y - total.y) < credit.height &&
              /^\d+$/.test(t.text.trim()),
          );
          if (printed)
            result.push('Semester Total Units: ' + printed.text.trim());
        }
      }
      const grand = tokens
        .map((t) => t.text.trim())
        .join(' ')
        .match(/total no\. of units:\s*(\d+)/i);
      if (grand && result.length)
        result.push('Curriculum Total Units: ' + grand[1]);
      if (complete && result.length) return result.join('\n');
    }
  }
  // Repeated code headers on one baseline identify independent semester tables.
  for (const line of lines) {
    const starts = line.tokens
      .filter((t) => /^(?:(?:course|subject)\s+)?code$/i.test(t.text.trim()))
      .sort((a, b) => a.x - b.x);
    if (starts.length !== 2) continue;
    const boundary = starts[1].x - 3;
    const above = lines.filter((l) => l.y < line.y);
    const shared = above
      .filter(
        (l) =>
          l.tokens.every((t) => t.x < boundary) &&
          /year/i.test(l.tokens.map((t) => t.text).join(' ')),
      )
      .flatMap((l) => l.tokens);
    return (
      layoutText(tokens.filter((t) => t.x < boundary)) +
      '\n' +
      layoutText([...shared, ...tokens.filter((t) => t.x >= boundary)])
    );
  }
  let anchors: number[] = [];
  return lines
    .sort((a, b) => a.y - b.y)
    .map((line) => {
      const sorted = line.tokens.sort((a, b) => a.x - b.x);
      if (
        sorted.some((t) =>
          /^(?:(?:course |subject )?code|course)$/i.test(t.text),
        ) &&
        sorted.some((t) => /units?|credits?/i.test(t.text)) &&
        sorted.some((t) =>
          /^(?:(?:course|subject) )?(description|subject|title)$/i.test(t.text),
        )
      ) {
        anchors = sorted.map((t) => t.x);
      }
      if (anchors.length && sorted.some((t) => t.x >= anchors[1] - 3)) {
        const cells = anchors.map(() => '');
        for (const token of sorted) {
          let index = anchors.length - 1;
          while (index > 0 && token.x < anchors[index] - 3) index--;
          cells[index] = (cells[index] + ' ' + token.text.trim()).trim();
        }
        return cells.join('\t');
      }
      let previous: TextToken | undefined;
      return line.tokens
        .sort((a, b) => a.x - b.x)
        .map((t) => {
          const gap = previous ? t.x - (previous.x + previous.width) : 0;
          const separator = !previous
            ? ''
            : gap > Math.max(12, t.height * 1.1)
              ? '\t'
              : ' ';
          previous = t;
          return separator + t.text.trim();
        })
        .join('');
    })
    .join('\n');
}
const ordinal: Record<string, string> = {
  first: '1',
  second: '2',
  third: '3',
  fourth: '4',
  fifth: '5',
  sixth: '6',
  seventh: '7',
  eighth: '8',
  '1st': '1',
  '2nd': '2',
  '3rd': '3',
  '4th': '4',
  '5th': '5',
  '6th': '6',
  '7th': '7',
  '8th': '8',
};
const valueOf = (s: string) => ordinal[s.toLowerCase()] ?? s;
const emptyRequirement = (s: string) =>
  /^(?:none|n\/?a|nil|[-\u2013\u2014]+)$/i.test(s.trim())
    ? ''
    : s.trim().replace(/\s*(?:,|\+|&|\band\b)\s*/gi, ';');
const courseCode =
  /^([A-Z]{2,12}(?:\s*[.-]?\s*\d{1,4}[A-Z]*)(?:\s+[A-Z])?)\s+(.+)$/i;
export function parseProspectusText(
  text: string,
  filename: string,
  method: ProspectusDraft['method'],
): ProspectusDraft {
  let summer = false;
  let year = '',
    semester = '';
  let headers: string[] = [];
  const printedTotals: NonNullable<ProspectusDraft['printedTotals']> = [];
  let continuationAllowed = false;
  const rows: DraftRow[] = [];
  const labelledRequisites = new Set<string>();
  let page = 1;
  let hoursHeader = false;
  let hoursTable = false;
  for (const original of text.split(/\r?\n/)) {
    if (original === '\f') {
      page++;
      headers = [];
      hoursHeader = false;
      hoursTable = false;
      continuationAllowed = false;
      continue;
    }
    const line = original.trim();
    const adjacent = continuationAllowed;
    continuationAllowed = false;
    if (!line) continue;
    const cells = original.split(/\t|\s*\|\s*| {2,}/).map((c) => c.trim());
    const heading =
      !courseCode.test(line) &&
      !original.startsWith('\t') &&
      !(
        headers.includes('code') &&
        cells.length === headers.length &&
        cells.length > 2
      );
    if (/no\. of hrs\.\/wk/i.test(line) && /pre-requisite/i.test(line)) {
      hoursHeader = true;
      continue;
    }
    if (
      hoursHeader &&
      /course no/i.test(line) &&
      /title/i.test(line) &&
      /units/i.test(line)
    ) {
      hoursTable = true;
      hoursHeader = false;
      headers = ['code', 'name', '', '', 'units', 'requirements'];
      continue;
    }
    if (hoursTable && /^lec\b/i.test(line)) continue;
    if (hoursTable && /^total\b/i.test(line)) {
      const units = cells.at(-1);
      if (units && /^\d+$/.test(units) && year && semester)
        printedTotals.push({
          label: line,
          units: Number(units),
          year,
          semester,
        });
      hoursTable = false;
      headers = [];
      continue;
    }
    const yearMatch = line.match(
      /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|[1-8](?:st|nd|rd|th)?)\s+year\b|\byear\s+(?:level\s+)?([1-8])\b/i,
    );
    const semMatch = line.match(
      /\b(first|second|1st|2nd|[12])\s+sem(?:ester)?\b|\bsem(?:ester)?\s+([12])\b/i,
    );
    if (yearMatch && heading) {
      year = valueOf(yearMatch[1] ?? yearMatch[2]);
      semester = '';
      summer = false;
    }
    if (
      heading &&
      /^(?:(?:first|second|third|fourth|fifth|sixth) year[, :\u2013-]+)?(?:summer|mid-?year)(?: term| semester| or third term)?(?:$|[, :])/i.test(
        line,
      ) &&
      !cells.slice(1).some((c) => /^\d+(?:\.\d+)?$/.test(c))
    ) {
      semester = '3';
      summer = true;
      continue;
    }
    if (semMatch && heading) {
      semester = valueOf(semMatch[1] ?? semMatch[2]);
      summer = false;
    }
    if ((yearMatch || semMatch) && heading) continue;

    if (
      /\b(code|course(?: no\.?)?|subject no\.?)\b/i.test(line) &&
      /\b(subject|description|title)\b/i.test(line) &&
      /units?|credits?/i.test(line)
    ) {
      headers = cells.map((c) =>
        /pre.?req/i.test(c)
          ? 'prerequisites'
          : /co.?req/i.test(c)
            ? 'corequisites'
            : /^requisites?$/i.test(c)
              ? 'requisite'
              : /^(?:(?:course|subject) code|code|course(?: no\.?)?|subject no\.?)$/i.test(
                    c,
                  )
                ? 'code'
                : /offered|availability/i.test(c)
                  ? 'offered'
                  : /^(?:(?:academic|credit) )?(?:units?|credits?)$/i.test(c)
                    ? 'units'
                    : /semester|^sem$/i.test(c)
                      ? 'semester'
                      : /year/i.test(c)
                        ? 'year'
                        : /subject|description|title/i.test(c)
                          ? 'name'
                          : '',
      );
      const total = cells.findIndex((c) =>
        /total.*(?:units?|credits?)|(?:units?|credits?).*total/i.test(c),
      );
      if (total >= 0)
        headers = headers.map((key, i) =>
          i === total ? 'units' : key === 'units' ? '' : key,
        );
      continue;
    }
    const printed = line.match(
      /^(?:(semester|curriculum|grand)\s+)?total\s+(?:academic\s+)?units?\s*[:|]?\s*(\d+(?:\.\d+)?)$/i,
    );
    if (
      printed &&
      ((year && (semester || summer)) ||
        /curriculum|grand/i.test(printed[1] ?? ''))
    ) {
      const entire = /curriculum|grand/i.test(printed[1] ?? '');
      printedTotals.push({
        label: line,
        units: Number(printed[2]),
        year: entire ? '' : year,
        semester: entire ? '' : semester,
      });
      continue;
    }
    if (/^(?:total|subtotal|page|academic year)\b/i.test(line)) continue;
    const previous = rows.at(-1);
    if (
      adjacent &&
      previous &&
      previous.year === year &&
      previous.semester === semester &&
      original.startsWith('\t') &&
      headers.length === cells.length &&
      cells.some(Boolean) &&
      cells.every(
        (cell, i) =>
          !cell ||
          ['name', 'prerequisites', 'corequisites', 'requisite'].includes(
            headers[i],
          ),
      )
    ) {
      for (const [i, cell] of cells.entries()) {
        if (!cell) continue;
        const key = (
          headers[i] === 'requisite' ? 'prerequisites' : headers[i]
        ) as 'name' | 'prerequisites' | 'corequisites';
        const combined = (previous[key] + ' ' + cell).trim();
        previous[key] = key === 'name' ? combined : emptyRequirement(combined);
      }
      continuationAllowed = true;
      previous.evidence += '\n' + original;
      continue;
    }
    const match = line.match(courseCode);
    if (hoursTable && cells.length >= 4 && cells.length < 6) {
      // Some PDF text items contain both the code and title. Keep the unit and
      // requirement columns anchored to the right when both hours are present.
      if (cells.length === 5 && /^\d+$/.test(cells[1])) {
        const combined = cells[0].match(/^(.+?\d+[A-Z]?)\s+(.+)$/i);
        if (combined) cells.splice(0, 1, combined[1], combined[2]);
      } else if (cells.length === 4 && /^\(?\d+\)?$/.test(cells[2])) {
        cells.splice(2, 0, '', '');
      }
    }
    const codeCell = headers.indexOf('code');
    const structured =
      headers.includes('name') && cells.length === headers.length;
    if (
      !match &&
      !(structured && /^[A-Z][A-Z0-9 .:_-]{0,29}$/i.test(cells[codeCell] ?? ''))
    )
      continue;
    let row: DraftRow = {
      id: String(rows.length + 1),
      code: (match?.[1] ?? cells[codeCell]).toUpperCase().replace(/\s+/g, ' '),
      name: '',
      units: '',
      prerequisites: '',
      corequisites: '',
      year,
      semester,
      evidence: line,
      ...(summer ? { summer: true } : {}),
      page,
    };
    if (
      headers.includes('name') &&
      headers.length === cells.length &&
      cells.length > 2
    ) {
      for (let i = 0; i < headers.length; i++) {
        const key = headers[i] as keyof Omit<
          DraftRow,
          'id' | 'evidence' | 'page' | 'summer' | 'electiveOptions'
        >;
        if (headers[i] === 'requisite') {
          row.prerequisites = cells[i];
          labelledRequisites.add(row.id);
        } else if (headers[i] === 'requirements') {
          const raw = cells[i];
          row.prerequisites = emptyRequirement(raw)
            ? 'Verify prerequisite or corequisite: ' + raw
            : '';
        } else if (key) row[key] = cells[i];
      }
    } else if (
      headers.includes('name') &&
      headers.length > 2 &&
      cells.length > 1
    ) {
      // A mismatched table cannot establish which numeric cell contains credit.
      row.name = cells[headers.indexOf('name')] ?? '';
      if (headers.includes('prerequisites') || headers.includes('corequisites'))
        row.prerequisites = 'Check requirement columns against source';
    } else {
      const rest = match?.[2] ?? line;
      const unit = rest.match(
        /^(.*?)\s+(\d+(?:\.\d+)?)\s*(?:units?|u\.)?(?:\s+(.*))?$/i,
      );
      if (unit) {
        row.name = unit[1].trim();
        // Multiple numeric columns (lecture/lab/total) are ambiguous without a header.
        if (!/^\d+(?:\.\d+)?(?:\s|$)/.test(unit[3] ?? '')) {
          row.units = unit[2];
          row.prerequisites = unit[3] ?? '';
        }
      } else row.name = rest.trim();
    }
    row = {
      ...row,
      code: row.code.toUpperCase().replace(/\s+/g, ' '),
      prerequisites: emptyRequirement(row.prerequisites),
      corequisites: emptyRequirement(row.corequisites),
    };
    if (row.offered)
      row.offered = row.offered.replace(/\s*(?:,|&|\band\b)\s*/gi, ';');
    rows.push(row);
    continuationAllowed = true;
    if (rows.length > 300)
      throw new Error(
        'This prospectus exceeds 300 subjects. Split it into one curriculum.',
      );
  }
  // Resolve explicitly labelled requirements only after wrapped cells have been
  // joined. A generic Requisite column alone cannot establish requirement type.
  for (const row of rows) {
    row.prerequisites = row.prerequisites
      .split(';')
      .filter((part) => {
        const value = part
          .trim()
          .replace(/^Verify prerequisite or corequisite:\s*/i, '');
        if (standingYear(value) !== null && !row.standing) {
          row.standing = value;
          return false;
        }
        return true;
      })
      .join(';');
    if (!labelledRequisites.has(row.id) || !row.prerequisites) continue;
    const parts = row.prerequisites.split(
      /\b(pre-?requisite|co-?requisite)\s*:?\s*/i,
    );
    if (standingYear(row.prerequisites) !== null) {
      row.standing = row.prerequisites;
      row.prerequisites = '';
      continue;
    }
    if (parts.length < 3 || parts[0].trim()) {
      row.prerequisites =
        'Verify prerequisite or corequisite: ' + row.prerequisites;
      continue;
    }
    const prerequisites: string[] = [],
      corequisites: string[] = [];
    for (let i = 1; i < parts.length; i += 2) {
      const value = parts[i + 1].replace(/^[;\s]+|[;\s]+$/g, '');
      if (standingYear(value) !== null) {
        row.standing = value;
        continue;
      }
      (parts[i].toLowerCase().startsWith('co')
        ? corequisites
        : prerequisites
      ).push(value || 'Verify missing requirement against source');
    }
    row.prerequisites = prerequisites.join(';');
    row.corequisites = corequisites.join(';');
  }
  // Appendix references describe choices for a slot, never extra subjects.
  const options = new Map<string, string>();
  let slot = '';
  for (const line of text.split(/\r?\n/)) {
    const heading = line
      .trim()
      .match(/^\[[A-Z]\d+\]\s+([A-Z][A-Z0-9 _.:-]{0,29})$/i);
    if (heading) {
      slot = heading[1].toUpperCase();
      options.set(slot, '');
      continue;
    }
    if (/effective year|reformatted from|^\f/i.test(line)) {
      slot = '';
      continue;
    }
    if (slot) options.set(slot, (options.get(slot) ?? '') + ' ' + line.trim());
  }
  for (const row of rows) {
    const listed = options
      .get(row.code)
      ?.trim()
      .split(',')
      .map((v) => v.trim().replace(/\s+/g, ' ').toUpperCase());
    if (
      listed?.length &&
      listed.every((v) => /^[A-Z][A-Z0-9 _.:-]{0,29}$/.test(v))
    )
      row.electiveOptions = [...new Set(listed)];
  }
  return {
    name: filename.replace(/\.[^.]+$/, ''),
    filename,
    program:
      text
        .match(/^\s*(?:academic )?program\s*:\s*([^\r\n\t]{1,120})$/im)?.[1]
        ?.trim() ??
      text
        .match(/^\s*(BACHELOR OF [^\r\n]+(?:\r?\nIN [^\r\n]+)?)/im)?.[1]
        ?.replace(/\s+/g, ' ')
        .trim(),
    curriculumYear:
      Number(
        text.match(
          /^\s*(?:curriculum|effective) year\s*:\s*((?:19|20)\d{2})(?:\s*\||\s*$)/im,
        )?.[1],
      ) || undefined,
    method,
    text,
    printedTotals,
    rows,
  };
}
export function totalDiscrepancies(draft: ProspectusDraft) {
  return (draft.printedTotals ?? []).flatMap((total) => {
    const rows = draft.rows.filter(
      (r) =>
        !total.year || (r.year === total.year && r.semester === total.semester),
    );
    const units = rows.reduce((sum, r) => sum + Number(r.units), 0);

    const scope = total.year
      ? 'Year ' +
        total.year +
        ', ' +
        (total.semester ? 'semester ' + total.semester : 'summer')
      : 'Curriculum';
    if (rows.some((r) => !r.units.trim() || !Number.isFinite(Number(r.units))))
      return [
        scope +
          ' has unresolved credit values. Compare them with the printed total of ' +
          total.units +
          '.',
      ];
    if (units === total.units) return [];
    return [
      scope +
        ' has ' +
        units +
        ' entered units. Check the printed total of ' +
        total.units +
        '.',
    ];
  });
}
export function reviewIssues(row: DraftRow, rows: DraftRow[]): string[] {
  const issues: string[] = [];
  const normalize = (code: string) =>
    code.trim().toUpperCase().replace(/\s+/g, ' ');
  const code = normalize(row.code);
  const codes = rows.map((r) => normalize(r.code));
  if (!code || !/^[A-Z0-9][A-Z0-9 _:.-]{0,29}$/.test(code))
    issues.push('Enter a valid subject code.');
  if (codes.filter((c) => c === code).length > 1)
    issues.push('Duplicate code. Compare the source rows.');
  if (!row.name.trim()) issues.push('Enter the subject title.');
  if (
    !row.units.trim() ||
    !Number.isFinite(Number(row.units)) ||
    Number(row.units) < 0 ||
    Number(row.units) > 30
  )
    issues.push('Check academic units (0 to 30).');
  if (!/^[1-8]$/.test(row.year)) issues.push('Select year 1 to 8.');
  if (!/^[123]$/.test(row.semester))
    issues.push('Select semester 1, semester 2, or Summer.');
  if (row.standing && standingYear(row.standing) === null)
    issues.push('Verify the year-standing requirement against source.');
  for (const requirement of [row.prerequisites, row.corequisites]
    .flatMap((s) => s.split(';'))
    .map(normalize)
    .filter(Boolean)) {
    if (requirement === code || !codes.includes(requirement))
      issues.push('Verify requirement against source: ' + requirement);
  }
  return issues;
}
export function confirmProspectus(draft: ProspectusDraft): Curriculum {
  const discrepancy = totalDiscrepancies(draft)[0];
  if (discrepancy) throw new Error(discrepancy);
  return validateCurriculum({
    name: draft.name,
    program: draft.program,
    curriculumYear: draft.curriculumYear,
    source: 'imported',
    prospectus: { filename: draft.filename, method: draft.method },
    subjects: draft.rows.map((r) => ({
      code: r.code.replace(/\s+/g, ' '),
      name: r.name,
      units: r.units,
      year: r.year,
      semester: r.semester,
      offered: r.offered,
      prerequisites: r.prerequisites.replace(/\s+/g, ' '),
      corequisites: r.corequisites.replace(/\s+/g, ' '),
      ...(r.standing
        ? {
            standing: {
              year: standingYear(r.standing),
              text: r.standing.trim(),
            },
          }
        : {}),
      ...(r.electiveOptions ? { electiveOptions: r.electiveOptions } : {}),
    })),
  });
}
export function validateProspectusFile(file: {
  name: string;
  size: number;
  type: string;
}) {
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  if (!['pdf', 'png', 'jpg', 'jpeg'].includes(extension ?? ''))
    throw new Error('Choose a PDF, PNG, or JPG file.');
  if (file.size === 0 || file.size > 20 * 1024 * 1024)
    throw new Error('Choose a file between 1 byte and 20 MB.');
  const expected =
    extension === 'pdf'
      ? 'application/pdf'
      : extension === 'png'
        ? 'image/png'
        : 'image/jpeg';
  if (file.type && file.type !== expected)
    throw new Error('The file type does not match its extension.');
  return expected;
}

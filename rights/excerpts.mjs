import { stableOrder } from '../intake/fields.mjs';
import { mergeRanges } from '../graph/reach.mjs';

// Provenance record for one distinct excerpt of an original text material.
// Ranges are half-open [from, to) code point offsets into the decoded text.
export function excerptLedger(decisions) {
  const rows = decisions
    .filter(decision => decision.uses.includes('embed'))
    .map(decision => {
      const appearances = decision.appearances
        .filter(appearance => appearance.use === 'embed')
        .map(appearance => ({
          file: appearance.file,
          from: appearance.from,
          to: appearance.to
        }))
        .sort((a, b) =>
          stableOrder(a.file, b.file) ||
          stableOrder(a.from, b.from) ||
          stableOrder(a.to, b.to));
      const ranges = mergeRanges(appearances);
      return {
        material: decision.material,
        source: decision.appearances[0]?.source ?? null,
        sourceDigest: decision.appearances[0]?.sourceDigest ?? null,
        ranges,
        excerptLength: ranges.reduce((total, range) => total + range.to - range.from, 0),
        appearances
      };
    });
  return rows.sort((a, b) => stableOrder(a.material, b.material));
}

export function totalExcerptLength(ledger) {
  return ledger.reduce((total, row) => total + row.excerptLength, 0);
}

// Verify that every declared range actually points at the current original
// text. The receipt side calls the same check against the bytes that were
// packed, so provenance cannot drift from what the page presents.
export function rangeFindings(catalog, decisions) {
  const findings = [];
  for (const decision of decisions) {
    const material = catalog.materials.get(decision.material);
    if (!material || material.problem === 'source-missing' || material.body === null) continue;
    const points = [...material.body];
    for (const appearance of decision.appearances) {
      if (appearance.use !== 'embed') continue;
      if (appearance.from < 0 || appearance.to <= appearance.from || appearance.to > points.length) {
        findings.push({
          code: 'excerpt-range',
          material: decision.material,
          files: [appearance.file],
          detail: { from: appearance.from, to: appearance.to, length: points.length }
        });
      }
    }
  }
  return findings;
}

export function assessExcerpts(catalog, decisions) {
  const ledger = excerptLedger(decisions);
  const findings = rangeFindings(catalog, decisions);
  const used = totalExcerptLength(ledger);
  const limit = catalog.quota;
  const quota = {
    limit,
    used,
    // A package without a declared quota has no word-count ceiling.
    over: limit !== null && used > limit
  };
  if (quota.over) {
    findings.push({
      code: 'excerpt-excess',
      material: null,
      files: [],
      detail: { limit, used, excess: used - limit }
    });
  }
  return { ledger, quota, findings };
}

// Pull the exact paragraph text out of a compiled card module. The compiler
// emits one JSON literal per paragraph, so a receipt can confirm what the
// page actually presents without executing the module.
export function cardParagraphs(source) {
  const paragraphs = [];
  // JSON.stringify emits the compact form {"id":"x",...}, so tolerate zero
  // whitespace between every token as well.
  const pattern = /\{\s*"id"\s*:\s*("(?:[^"\\]|\\.)*")\s*,\s*"from"\s*:\s*(\d+)\s*,\s*"to"\s*:\s*(\d+)\s*,\s*"excerpt"\s*:\s*(?:true|false)\s*,\s*"text"\s*:\s*("(?:[^"\\]|\\.)*")\s*\}/g;
  for (const match of source.matchAll(pattern)) {
    paragraphs.push({
      id: JSON.parse(match[1]),
      from: Number(match[2]),
      to: Number(match[3]),
      text: JSON.parse(match[4])
    });
  }
  return paragraphs;
}

// What a recipient should see when opening each card member of the packet.
export function presentedExcerpts(members, cardFiles) {
  const presented = [];
  for (const file of cardFiles) {
    const bytes = members.get('site/' + file);
    if (!bytes) continue;
    for (const paragraph of cardParagraphs(bytes.toString('utf8'))) {
      presented.push({ file, ...paragraph });
    }
  }
  return presented;
}

// Cross-check the provenance slip against the text physically present in the
// archive and against the current originals in the collection.
export function verifyExcerptProvenance(slipExcerpts, presented, catalog, problems, addProblem) {
  const byKey = new Map();
  for (const row of slipExcerpts) {
    for (const appearance of row.appearances) {
      byKey.set(row.material + '|' + appearance.file + '|' + appearance.from + '|' + appearance.to, {
        row,
        appearance
      });
    }
  }
  const seen = new Set();
  for (const item of presented) {
    const key = item.id + '|' + item.file + '|' + item.from + '|' + item.to;
    const declared = byKey.get(key);
    if (!declared) {
      addProblem(problems, 'excerpt-undeclared', item.file,
        item.id + ' [' + item.from + ',' + item.to + ') is presented without provenance');
      continue;
    }
    seen.add(key);
    if ([...item.text].length !== item.to - item.from) {
      addProblem(problems, 'excerpt-range', item.file,
        item.id + ' presents ' + [...item.text].length + ' characters but declares ' +
        (item.to - item.from));
    }
    const material = catalog.materials.get(item.id);
    if (!material || material.body === null) {
      addProblem(problems, 'excerpt-source', item.file, 'original ' + item.id + ' is unavailable');
      continue;
    }
    const original = [...material.body].slice(item.from, item.to).join('');
    if (original !== item.text) {
      addProblem(problems, 'excerpt-differs', item.file,
        item.id + ' [' + item.from + ',' + item.to + ') does not match the original text');
    }
  }
  for (const [key, { row, appearance }] of byKey) {
    if (!seen.has(key)) {
      addProblem(problems, 'excerpt-missing', appearance.file,
        'Declared excerpt of ' + row.material + ' [' + appearance.from + ',' + appearance.to +
        ') is not presented');
    }
  }
}

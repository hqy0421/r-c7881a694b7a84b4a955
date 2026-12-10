import {
  day, id, indexed, InputError, list, lookup, oneOf, readJson,
  record, string, unique
} from './fields.mjs';

export const CHANNELS = ['proof', 'gallery', 'public'];
export const USES = ['embed', 'copy'];

function references(values, field) {
  return unique(list(values, field).map(v => id(v, field)), field);
}

function rangeInteger(value, field) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new InputError(field, 'expected a nonnegative integer character offset');
  }
  return value;
}

// A paragraph is either a bare material id (the full text) or an excerpt
// declaration naming the material and a half-open [from, to) code point range.
function paragraphRecord(raw, field, catalog) {
  if (typeof raw === 'string') {
    const material = id(raw, field);
    const item = catalog.getMaterial(material, field);
    if (item.type === 'illustration') {
      throw new InputError(field, 'a paragraph must refer to text');
    }
    return { material, from: 0, to: item.textLength, full: true };
  }
  record(raw, field);
  const material = id(raw.material, field + '.material');
  const item = catalog.getMaterial(material, field);
  if (item.type === 'illustration') {
    throw new InputError(field, 'a paragraph must refer to text');
  }
  const from = rangeInteger(raw.from, field + '.from');
  const to = rangeInteger(raw.to, field + '.to');
  if (to <= from) throw new InputError(field, 'excerpt range must contain at least one character');
  if (item.textLength !== null && to > item.textLength) {
    throw new InputError(field, 'excerpt range reaches past the original text');
  }
  return { material, from, to, full: from === 0 && to === item.textLength };
}

function cardRecord(raw, catalog) {
  record(raw, 'cards');
  const key = id(raw.id, 'card.id');
  const paragraphs = list(raw.paragraphs, key + '.paragraphs').map(
    (entry, index) => paragraphRecord(entry, key + '.paragraphs[' + index + ']', catalog)
  );
  const plates = references(raw.plates, key + '.plates');
  for (const ref of plates) {
    const material = catalog.getMaterial(ref, key);
    if (material.type !== 'illustration') {
      throw new InputError(key, 'a plate must refer to an illustration');
    }
  }
  const inline = references(raw.inline, key + '.inline');
  const details = references(raw.details, key + '.details');
  unique([...inline, ...details], key + '.links');
  return {
    id: key,
    title: string(raw.title, key + '.title'),
    paragraphs,
    plates,
    inline,
    details
  };
}

function ensureInlineTerminates(cards) {
  const complete = new Set();
  const checking = new Set();
  function visit(key) {
    if (complete.has(key)) return;
    if (checking.has(key)) {
      throw new InputError(key, 'recursive inline rendering');
    }
    checking.add(key);
    for (const child of cards.get(key).inline) visit(child);
    checking.delete(key);
    complete.add(key);
  }
  for (const key of cards.keys()) visit(key);
}

export function parseRecipe(data, catalog) {
  record(data, 'recipe');
  const cards = indexed(
    list(data.cards, 'cards', 1).map(row => cardRecord(row, catalog)), 'cards'
  );
  for (const card of cards.values()) {
    for (const ref of [...card.inline, ...card.details]) lookup(cards, ref, card.id);
  }
  ensureInlineTerminates(cards);
  const entries = indexed(list(data.entries, 'entries', 1).map(row => {
    record(row, 'entry');
    lookup(cards, row.card, 'entry.card');
    return {
      id: id(row.id, 'entry.id'),
      title: string(row.title, 'entry.title'),
      card: row.card
    };
  }), 'entries');
  return { title: string(data.title, 'recipe.title'), cards, entries };
}

export function selection(data, entries) {
  record(data, 'request');
  const entry = lookup(entries, data.entry, 'entry');
  return {
    entry: entry.id,
    channel: oneOf(data.channel, 'channel', CHANNELS),
    date: day(data.date, 'date')
  };
}

export async function loadRecipe(root, catalog) {
  return parseRecipe(await readJson(root, 'exhibit.json'), catalog);
}

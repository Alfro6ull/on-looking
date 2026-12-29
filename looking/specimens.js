'use strict';
// One record per holding, including both illustrated specimens already in the catalogue.
const specimenKeys = new Map();
// Same centre and width as tools/index-special.py. The viewer needs this
// frame even when the user never loads the large similarity index.
const specimenFrame = [.5, .5, .84];
const originalKeys = Object.keys(DB);
function registerSpecimens(records) {
  const extra = [];
  for (const k of originalKeys) {
    if (DB[k].hall) specimenKeys.set(DB[k].hall, k);
  }
  for (const r of records) {
    r.category = '动物';
    r.keywords = [r.keywords, '蝴蝶标本 butterfly'].filter(Boolean).join(' ');
    const existing = specimenKeys.get(r.id);
    if (existing) {
      r.name ||= DB[existing].title;
      DB[existing].archive = r;
      continue;
    }
    const p = r.photos[0],
      image = p.hasImage;
    DB[r.id] = {
      id: r.id,
      hall: r.id,
      archive: r,
      cat: '动物',
      title: r.name || r.binomial || r.latin,
      sub: r.latin,
      material: '蝴蝶标本',
      year: '',
      origin: r.museum,
      number: r.accession,
      observe: r.observation || '',
      sourceTitle: p.title,
      credit: p.credit,
      url: r.museumURL || r.source,
      original: p.originalURL || '',
      proof: p.evidence,
      license: p.license,
      licenseURL: p.licenseURL,
      check: p.conditions,
      // Wall images can be cropped. Use the uncropped photograph for coordinates,
      // magnification, colour samples and notebook previews.
      src: image ? p.src : null,
      thumb: image ? p.src : null,
      cover: image ? p.wallSrc : null,
      width: p.displayWidth,
      height: p.displayHeight,
      fr: specimenFrame,
    };
    specimenKeys.set(r.id, r.id);
    extra.push(r.id);
  }
  return [...originalKeys, ...extra];
}
const ids = registerSpecimens(window.MUSEUM_DATA.records);

// Shuffle once per document. Filtering, returning to a card and moving between
// layouts all reuse this order. Reference lists and source data stay stable.
function shuffledCatalogue(keys) {
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const groups = new Map();
  for (const key of keys) {
    const category = DB[key].cat;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(key);
  }
  const first = [], rest = [];
  for (const group of groups.values()) {
    shuffle(group);
    const index = group.findIndex(k => DB[k].src);
    if (index >= 0) first.push(...group.splice(index, 1));
    group.forEach((key, i) => rest.push({key, position:(i + Math.random()) / group.length}));
  }
  return shuffle(first).concat(rest.sort((a,b)=>a.position-b.position).map(item=>item.key));
}
const catalogueKeys = shuffledCatalogue(ids);
const newestBatch = window.MUSEUM_DATA.records.reduce(
  (latest, r) => (r.batch > latest ? r.batch : latest),
  ''
);
function specimenTerms(r) {
  return [
    '蝴蝶',
    '蝴蝶标本',
    'butterfly',
    r.id,
    r.name,
    r.latin,
    r.binomial,
    r.originalName,
    r.accession,
    r.family,
    r.familyZh,
    r.genus,
    r.museum,
    r.institution,
    r.locality,
    r.country,
    r.sex,
    r.observation,
    r.keywords,
    r.batch,
    newestBatch && r.batch === newestBatch ? '新入藏' : '',
  ];
}

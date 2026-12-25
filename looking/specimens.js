'use strict';
// A catalogue entry is a holding, not a photograph or species. Preserve existing
// keys for the two illustrated entries so old URLs and notebooks keep working.
const specimenKeys = new Map();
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
      fr: typeof specimenColors === 'undefined' ? undefined : specimenColors.frame,
    };
    specimenKeys.set(r.id, r.id);
    extra.push(r.id);
  }
  // Keep the opening selection, then space each subject throughout the catalogue.
  // A new acquisition changes the proportions without leaving a single-subject tail.
  const opening = [
    'wave', 'morpho', 'si11230924', 'cma165186',
    'cma153753', 'si1105408', 'cma125249', 'si11039524',
    'cma128056', 'cma137298', 'si10009373', 'cma141639',
    'cma164667', 'eye', 'cma313228', 'si1154106',
  ].filter((k) => DB[k]);
  const groups = new Map();
  for (const k of [...originalKeys, ...extra]) {
    if (opening.includes(k)) continue;
    const group = DB[k].cat;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(k);
  }
  // Interleave acquisition batches within each subject as well. This stable
  // permutation keeps later pages mixed without a separate species queue.
  for (const keys of groups.values()) {
    let seed = 91;
    for (let i = keys.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
  }
  const rest = [...groups.values()].flatMap((keys) =>
    keys.map((k, index) => ({ k, position: (index + 0.5) / keys.length }))
  );
  return opening.concat(rest.sort((a, b) => a.position - b.position).map((item) => item.k));
}
const ids = registerSpecimens(window.MUSEUM_DATA.records);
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

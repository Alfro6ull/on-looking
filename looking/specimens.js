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
    const existing = specimenKeys.get(r.id);
    if (existing) {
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
      fr: specimenColors.frame,
    };
    specimenKeys.set(r.id, r.id);
    extra.push(r.id);
  }
  // Keep the first two rows of the original catalogue, then mix in specimens.
  const all = [];
  let next = 0;
  for (const k of originalKeys) {
    if (all.length >= 8 && all.length % 4 === 0 && next < extra.length) all.push(extra[next++]);
    all.push(k);
  }
  return all.concat(extra.slice(next));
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

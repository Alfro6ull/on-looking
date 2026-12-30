// A single holding ID, photo key and licence per view across the catalogue,
// both gallery modes, the palette folder and the pattern workshop.
(() => {
  'use strict';
  const colors = { ...window.VERIFIED_WING_COLORS };
  const { hueName } = window.MuseumInspiration;
  const { oklch } = window.MuseumColors;
  const hues = { 红:'red', 橘红:'orange', 橙:'orange', 黄:'yellow', 绿:'green', 青:'cyan',
    蓝:'blue', 紫:'violet', 粉:'pink', 褐:'brown', 黑:'black', 白:'white', 灰:'gray' };
  const records = ids.map((k) => {
    const d = DB[k];
    if (d.archive) return d.archive;
    const key = d.sha256.slice(0, 20);
    const sample = window.FIELD_SWATCHES[key];
    if (!sample || d.license !== 'CC0 1.0' || d.licenseURL !== 'https://creativecommons.org/publicdomain/zero/1.0/') {
      throw new Error('Missing registered photo or licence for ' + k);
    }
    colors[key] = [...new Set(sample.points.map(([hex]) => hues[hueName(oklch(hex))]))];
    const science = ['植物', '动物'].includes(d.cat);
    const fields = [
      ['类别', d.cat], [science ? '学名' : d.cat === '矿物' ? '馆方名称' : '作者或产地', d.sub],
      ['年代', d.year], ['尺寸', d.size], ['采集地', d.collectedAt], ['采集时间', d.collectedOn], ['地质年代', d.age], ['科名', d.family], ['产地', d.locality],
      [science || d.cat === '矿物' ? '藏品类型' : '材料与技法', d.material],
      ['馆藏机构', d.origin], ['馆藏编号', d.number], ['原题', d.sourceTitle],
    ].filter(([, value]) => value);
    return {
      id:k, name:d.title, subtitle:d.sub, latin:science ? d.sub : '', category:d.cat,
      originalName:d.sourceTitle, accession:d.number, museum:d.origin, source:d.url,
      museumURL:d.url, datasetURL:d.sourceData, fields, family:d.family, locality:d.locality,
      observation:d.observe, keywords:[d.cat, d.sub, d.year, d.material, d.technique,
        d.culture, d.collectedAt, d.collectedOn, d.credit, d.added, d.added ? '新收录' : ''].filter(Boolean).join(' '),
      photos:[{
        key, title:d.sourceTitle, view:d.cat, hasImage:true,
        src:d.src, wallSrc:d.thumb, displayWidth:d.width, displayHeight:d.height,
        originalURL:d.original, credit:d.credit, license:d.license, licenseURL:d.licenseURL,
        source:d.url, evidence:d.proof, conditions:d.check, displayTreatment:'等比缩放并转为 WebP',
      }],
    };
  });
  const byId = new Map(records.map(r => [r.id, r]));
  const galleryOrder = catalogueKeys.map(k => DB[k].hall || k);
  window.MuseumImageColors = colors;
  const categories = ['全部', '绘画', '工艺', '织物', '摄影', '动物', '植物', '矿物'];
  // Cards and detail use the same immutable photo data, never the editable palette.
  const tones = new Map();
  function plateTone(key) {
    if (!key) return 'lilac';
    if (tones.has(key)) return tones.get(key);
    const primary = colors[key]?.[0];
    let weight = 0;
    for (const swatch of window.MuseumPicker.trio(key)) {
      const lch = oklch(swatch.hex);
      const hue = hueName(lch);
      // Deep magentas such as spinel fall just inside the search index's red bin.
      const degrees = (lch[2] * 180 / Math.PI + 360) % 360;
      if (hue === '紫' || hue === '粉' || (hue === '红' && degrees > 335 && degrees <= 355)) {
        weight += swatch.weight;
      }
    }
    const tone = primary === 'violet' || primary === 'pink' || weight >= 30 ? 'lemon' : 'lilac';
    tones.set(key, tone);
    return tone;
  }
  window.MuseumCollection = {records, galleryOrder, byId, categories, plateTone};
})();

'use strict';
// Note crops are rendered from the selected photograph at its original aspect ratio.
const BW = 1200, BH = 825;
function paintNote(ctx, {asset, rect}, preview = false) {
  const aspect = (ratio(asset) * rect[2]) / rect[3];
  const width = Math.min(BW, BH * aspect), height = width / aspect;
  ctx.fillStyle = '#efece6';
  ctx.fillRect(0, 0, BW, BH);
  paint(ctx, asset, rect, (BW - width) / 2, (BH - height) / 2, width, height,
    preview ? previews[asset] : getImage(asset));
}
function emitFile(blob, name) {
  let url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 45000);
}
function downloadSources(keys, credits = [], title = '') {
  let lines = keys.map((k) => {
    let r = DB[k];
    return [
      r.title + ' · ' + r.sub,
      r.sourceTitle,
      r.origin + ' · ' + r.number,
      r.credit,
      r.url,
      r.original || '仅提供馆方看图链接',
      r.license + ' · ' + r.licenseURL,
      r.check,
      r.proof,
      ...(r.archive?.photos
        .slice(1)
        .map((p) =>
          [
            p.title,
            p.credit,
            p.source,
            p.originalURL,
            p.license + ' · ' + p.licenseURL,
            p.conditions,
            p.evidence,
          ]
            .filter(Boolean)
            .join('\n')
        ) || []),
    ]
      .filter(Boolean)
      .join('\n');
  });
  emitFile(
    new Blob(
      [
        '观物  /  On Looking\n' +
          title +
          '\n' +
          credits.join('\n') +
          '\n\n' +
          lines.join('\n\n') +
          '\n\n图像在观物中按原比例编码。署名及许可仅对应各自来源的图像。',
      ],
      { type: 'text/plain;charset=utf-8' }
    ),
    '观物-来源.txt'
  );
}
let lastExport;
async function exportNoteImage(doc) {
  if (!doc) return;
  try {
    await loadDoc(doc);
  } catch (e) {
    return failedExport(doc, e);
  }
  let c = document.createElement('canvas');
  c.width = BW * 2;
  c.height = BH * 2;
  let g = c.getContext('2d');
  g.scale(2, 2);
  g.imageSmoothingQuality = 'high';
  paintNote(g, doc);
  c.toBlob((b) => {
    if (b) {
      lastExport = doc;
      emitFile(b, '观物-' + doc.title.replace(/[^\u3400-\u9fff\w .-]/g, '-') + '.png');
      if (!popup.open && !viewer.open) {
        const bar = $('#live');
        clearTimeout(toastId);
        bar.innerHTML = 'PNG 已导出　' + btn('exportCredits', '另存同版来源', 'save', '', 'plain');
        toastId = setTimeout(() => (bar.textContent = ''), 9000);
      }
    } else toast('无法生成 PNG，请重试');
  }, 'image/png');
}

actions.exportCredits = () => {
  downloadSources([lastExport.k], [], lastExport.title);
  $('#live').textContent = '';
};

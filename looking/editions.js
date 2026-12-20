'use strict';
// The issue number is part of old public links. New methods use a stable slug.
const methods = {
  frame: {
    issue: 2,
    k: 'lotus',
    title: '花间',
    name: '双取景',
    question: '哪一处让你多停留了一会儿？',
    hint: '把手遮在画面正中，看看边上还有什么动静。',
    lead: '从同一件藏品中，找两处不同的主角。',
    read: '左页让花朵占满视线。右页切掉大半红色，留出鸟喙与莲蓬之间的一点距离。两页只用了同一幅画。',
    alt: '用同一处取景对照',
    compare: '两页都保留了整幅画的中心。再让第二幅偏向一侧，会发生什么？',
    borrow: '双框构图',
    ideas: [
      [
        '摄影',
        '让杯子站到前面',
        '从门口拍一次早餐，再把手机放到桌面，让杯沿挡住半个房间。两张照片里，谁像是刚刚离开？',
      ],
      [
        '绘本',
        '翻一页，再见面',
        '先画赶路的人，在页角留一只钻进草里的鞋。翻页后把鞋放大，让路人只剩倒影。试试在哪里翻页最有趣。',
      ],
      [
        '写作',
        '从窗台看出去',
        '用两句话写一个人推开窗。保留那阵风，改用窗台上一封信的口吻再写一次。什么细节第一次出现了？',
      ],
    ],
  },
  weight: {
    issue: 0,
    k: 'pin',
    title: '青屿',
    name: '用色比例',
    question: '哪块颜色最先有了分量？',
    hint: '用指尖遮去几段深色边线，再看看它们之间的颜色。',
    lead: '保留三种颜色，改变它们在新画面里的分量。',
    read: '两册书用同样的字、纸和一小块点翠。左封的蓝占一成，右封占六成。挡住书名，还像同一套书吗？',
    alt: '比较等分',
    compare: '把三色放到一样多。蓝色从哪里开始有了重量？',
    borrow: '用色比例',
    ideas: [
      [
        '服装',
        '一线蓝与一片蓝',
        '在白衬衣袖口搭一根蓝带，再换一条同色的大围巾。退后两步，看看目光先停在衣服还是脸上。',
      ],
      [
        '空间',
        '从杯子到门',
        '在同一张室内照片上，先给一只杯子涂蓝，再用同一种蓝涂一扇门。试着找出房间看起来最安静的用量。',
      ],
      [
        '摄影',
        '把天多留一点',
        '站在街角，第一张只留一线天，第二张让天空铺到画面的六成。楼没有动，哪一张里的楼更高？',
      ],
    ],
  },
  rhythm: {
    issue: 1,
    k: 'shell',
    title: '潮汐',
    name: '留白间距',
    question: '你的目光在哪里变慢了？',
    hint: '顺着一条细线往前走，留意两次停顿之间空了多远。',
    lead: '重复一处局部，试着让眼睛走得忽快忽慢。',
    read: '四格取自同一段螺室，宽度和总跨度固定。三处间隔依次加倍，最后一格像是迟了一拍。',
    alt: '比较等距',
    compare: '现在三段留白等宽。回到渐宽的版本，注意最后一格出现的时机。',
    borrow: '间距',
    ideas: [
      [
        '诗歌',
        '等一声浪',
        '写四次「潮来」。在行间依次空一行、两行、四行，再把空行改成一样多。顺着纸上的空白朗读两遍。',
      ],
      [
        '摄影',
        '在同一扇窗前',
        '固定机位拍一张，再分别等一秒、两秒、四秒各拍一张。换成相同间隔重拍，看看哪一组更像阵风。',
      ],
      [
        '空间',
        '走廊里的四盏灯',
        '用四个发光的小点代替走廊灯，首尾固定。把两盏中间的灯向入口移，哪一段路看起来更长？',
      ],
    ],
  },
};
const methodsList = Object.keys(methods);
function methodFor(k) {
  return methodsList.find((id) => {
    const m = methods[id];
    return issues[m.issue].trail[1] === k || issues[m.issue].ids.includes(k);
  });
}
function firstRect(k, aspect = 1) {
  if (k === 'shell') return box(k, [0.245, 0.332, 0.162], aspect);
  return box(k, DB[k].fr, aspect);
}
function initialFrames(k) {
  return (
    k === 'lotus'
      ? [
          [0.308, 0.561, 0.454],
          [0.638, 0.389, 0.254],
        ]
      : [
          [0.3, 0.49, 0.61],
          [0.68, 0.46, 0.405],
        ]
  ).map((p) => box(k, p, 0.78));
}
function refit(k, rect, aspect) {
  const [x, y, w, h] = rect;
  return box(k, [x + w / 2, y + h / 2, Math.min(w, (h * aspect) / ratio(k))], aspect);
}
function motif(k, rect, x, y, w, h) {
  return { ...photo(k, refit(k, rect, w / h)), x: x + w / 2, y: y + h / 2, w, deg: 0 };
}
function typeLine(s, x, y, size, color, italic = false, heavy = false) {
  const len = Math.ceil([...s].reduce((a, c) => a + (c.charCodeAt(0) < 128 ? 0.59 : 1), 0));
  return {
    ...makeText(s, [], len),
    x: x + (size * len) / 2,
    y: y + 0.71 * size,
    w: size * len,
    deg: 0,
    color,
    italic,
    heavy,
  };
}
// Fit the words into their own box, preserving real lines on the editable layer.
function inscription(text, x, y, maxWidth, maxHeight, size, color) {
  const units = [...text].reduce((s, c) => s + (c.charCodeAt(0) < 128 ? 0.56 : 1), 0);
  let best = null,
    biggest = 0;
  for (let n = 1; n <= Math.max(1, Math.ceil(units)); n++) {
    const t = makeText(text, [], n);
    const font = Math.min(size, maxWidth / n, maxHeight / (textLayout(t).rows.length * 1.42));
    if (font <= biggest) continue;
    biggest = font;
    t.w = font * n;
    best = { ...t, color, x: x + t.w / 2, y: y + ph(t) / 2, deg: 0 };
  }
  return best;
}
function trialTitle(s, k) {
  const phrase =
    s
      .trim()
      .split(/[。！？，、：；…,.!?:\n]/)
      .find((v) => v.trim().length > 0)
      ?.trim() || DB[k].title;
  return [...phrase].length > 24 ? [...phrase].slice(0, 23).join('') + '…' : phrase;
}
function band(x, y, w, h, colors, extra = {}) {
  return { type: 'palette', deg: 0, x: x + w / 2, y: y + h / 2, w, hRatio: h / w, colors, ...extra };
}
const demoVersion = 1;
function attribution(id, borrow = false) {
  const m = methods[id];
  return `${borrow ? '借用' + m.borrow : '观物示范'} · 《${m.title}》 v${demoVersion}`;
}
function template(id, data = null, alternate = false) {
  const m = methods[id],
    k = data?.k || m.k,
    editing = !!data;
  const layers = [],
    doc = {
      layers,
      title: m.title,
      paper: '#f2ede3',
      credits: editing ? (data.borrowed ? [attribution(id, true)] : []) : [attribution(id)],
      lesson: id,
    };
  const title = editing ? data.text : m.title;
  const ink = data?.ink || (id === 'rhythm' ? '#faecd9' : '#24201d');
  const label = (x, y, size) => {
    if (!title) return;
    layers.push(
      editing
        ? inscription(title, x, y, 1056, id === 'frame' ? 112 : 154, size, ink)
        : typeLine(title, x, y, size, ink, false, true)
    );
  };
  if (id === 'frame') {
    const rs = data?.frames || initialFrames(k),
      classic = !editing || data.borrowed;
    const slots = classic
      ? [
          [64, 161, 524, 573],
          [634, 251, 471, 400],
        ]
      : [
          [60, 172, 521, 556],
          [619, 172, 521, 556],
        ];
    slots.forEach(([x, y, w, h], i) =>
      layers.push(motif(k, alternate ? firstRect(k, 1) : rs[i], x, y, w, h))
    );
    label(64, 41, 64);
    if (!editing) {
      layers.push(
        typeLine('Between the leaves', 769, 68, 37, '#7d3e36', true),
        band(65, 140, 1070, 2, ['#a55b45'], { label: '朱色细线' }),
        typeLine('I     /     盛开', 65, 750, 27, '#77362c'),
        typeLine('II     /     轻落', 635, 669, 27, '#77362c')
      );
    }
  } else if (id === 'rhythm') {
    doc.paper = '#2b241f';
    const r = data?.rect || firstRect(k);
    const steps = alternate ? [1, 1, 1] : data?.steps || [1, 2, 4];
    const space = 232 / steps.reduce((a, b) => a + b);
    let x = 68;
    for (let i = 0; i < 4; i++) {
      layers.push(motif(k, r, x, 297, 208, 208));
      if (i < 3) x += 208 + steps[i] * space;
    }
    label(68, 116, 72);
    if (!editing)
      layers.push(
        typeLine('After the tide', 854, 171, 38, ink, true),
        typeLine('O N   L O O K I N G', 68, 605, 28, ink),
        typeLine('Étude  02', 953, 596, 36, ink, true)
      );
  } else {
    doc.paper = '#dad5ca';
    const colors = data?.colors || ['#189dc0', '#e5ddcb', '#fffdf4'];
    const samples = data?.samples || [{ x: 0.3, y: 0.56, hex: '#189DC0' }, null, null];
    const r = data?.rect || box(k, [0.33, 0.46, 0.342], 3);
    [78, 632].forEach((x, i) => {
      const weights = alternate ? [1, 1, 1] : i ? data?.weights || [6, 3, 1] : [1, 3, 6];
      layers.push(
        band(x, 62, 490, 701, colors.slice(), {
          k,
          label: '封面 ' + (i + 1) + ' · 三色',
          vertical: true,
          weights: weights.slice(),
          samples: copyState(samples),
        })
      );
      layers.push(motif(k, r, x + 50, 571, 170, 91));
      const s = editing ? title : '青　屿';
      if (s) {
        layers.push(
          editing
            ? inscription(s, x + 46, 154, 392, 282, 65, ink)
            : typeLine(s, x + 46, 153, 65, ink, false, true)
        );
      }
      if (!editing)
        layers.push(
          typeLine('Blue Island', x + 52, 267, 31, ink, true),
          typeLine('O N    L O O K I N G', x + 51, 710, 22, ink)
        );
    });
  }
  return doc;
}
// Keep each subject's centre and angle. The four visible bounds include rotation.
function spread(items, steps) {
  const width = (t) =>
    Math.abs(Math.cos((t.deg * Math.PI) / 180)) * t.w + Math.abs(Math.sin((t.deg * Math.PI) / 180)) * ph(t);
  const order = items.slice().sort((a, b) => a.x - b.x),
    l = order[0],
    r = order[3];
  let x = l.x - width(l) / 2;
  const room = r.x + width(r) / 2 - x - order.reduce((s, t) => s + width(t), 0);
  if (room < 7 || x < -0.1 || r.x + width(r) / 2 > BW + 0.1) return false;
  const unit = room / steps.reduce((a, b) => a + b);
  order.forEach((t, i) => {
    t.x = x + width(t) / 2;
    x += width(t) + (steps[i] || 0) * unit;
  });
  return true;
}

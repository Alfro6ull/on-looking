'use strict';
// Each study has one visible variable. Demo, alternate, trial and export use
// the same geometry and the same native image, paint and type layers.
const newStudies = {
  scale: {
    issue: 5,
    k: 'fuji',
    title: '寸山',
    name: '相对尺度',
    borrow: '尺度',
    question: '这里有多大？你用什么作参照？',
    hint: '先遮住数字和尺子，沿着最高的一道边走一遍。',
    lead: '让一边缩小，另一边放大。哪一座更像远山？',
    read: '左边是富士山，右边的“山”是一块自然铜。两页中线固定，远近感跟着图像的大小走。',
    alt: '比较等大',
    compare: '两幅图现在一样宽。少了大小的暗示，你从哪处细节辨认尺度？',
    breakdown:
      '版心不动，两幅图以中心为准反向缩放。试着把右页换成自然银，避开照片里的刻度。图宽只表示版面尺寸。',
    variable: '右图大小',
    unit: '',
    min: -60,
    max: 60,
    initial: 0,
    preset: 48,
    other: 0,
    stops: [
      ['左大', -48],
      ['等大', 0],
      ['右大', 48],
    ],
    slots: ['左页', '右页'],
    pair: true,
    ideas: [
      ['摄影', '一块石头的海拔'],
      ['写作', '给一粒盐更多篇幅'],
      ['装帧', '把远景装进口袋'],
    ],
  },
  turn: {
    issue: 7,
    k: 'maple',
    title: '回枝',
    name: '旋转与重复',
    borrow: '转角',
    question: '哪一笔会把你的视线带回来？',
    hint: '沿着一根枝条看过去。试着把中间那一小段转过去。',
    lead: '重复三次同一处枝叶，只转中间一枚。',
    read: '三枚圆形书饰都来自同一张鸡爪槭标本。中间一枝转了半圈，原来向上生长的线条折了回来。',
    alt: '比较同向',
    compare: '三枚叶片都朝向同一边。来回切换，留意视线会不会在中间停顿。',
    breakdown:
      '用同一张图剪出三个等大的圆窗，固定圆心和间隔。每枚书饰都是独立图层，只把中间一枚转过 180°。',
    variable: '中间转角',
    unit: '°',
    min: -180,
    max: 180,
    initial: 0,
    preset: 180,
    other: 0,
    stops: [
      ['同向', 0],
      ['转身', 90],
      ['倒转', 180],
    ],
    ideas: [
      ['织物', '一条折返的滚边'],
      ['编舞', '三次抬手'],
      ['字体', '被风吹动的字'],
    ],
  },
  space: {
    issue: 4,
    k: 'lilies',
    title: '游白',
    name: '留白与位置',
    borrow: '位置',
    question: '视线可以在什么地方停得最久？',
    hint: '遮住最先看见的那一处，再看两边的空隙有没有连起来。',
    lead: '把小图移向页边，给水面腾出一整片空处。',
    read: '底图取自莫奈《睡莲》，游鱼来自《群鱼戏水图》。一方绢色退到右侧，原先分开的两段水面连在了一起。',
    alt: '移回中央',
    compare: '鱼群回到正中，水面被分成两段。试试用手盖住鱼，看看哪一处先有了深度。',
    breakdown:
      '先截取一段几乎看不见浮叶的水，再叠上一小方游鱼。底图、前景尺寸和高度都不动，只改变左右位置。',
    variable: '前景位置',
    unit: '%',
    min: 0,
    max: 100,
    initial: 50,
    preset: 92,
    other: 50,
    stops: [
      ['靠左', 8],
      ['居中', 50],
      ['靠右', 92],
    ],
    slots: ['底图', '前景'],
    pair: true,
    ideas: [
      ['摄影', '让人走出中央'],
      ['戏剧', '空椅子在等谁'],
      ['书页', '让半页纸安静下来'],
    ],
  },
  light: {
    issue: 6,
    k: 'lamp',
    title: '入夜',
    name: '亮部面积',
    borrow: '亮部面积',
    question: '如果只留一处光，你会选哪里？',
    hint: '先眯起眼睛，再看最亮的地方和最暗的地方相隔多远。',
    lead: '两封夜间邀请函，试着让一扇小窗慢慢亮起来。',
    read: '灯罩上同一簇水仙，在左页只占卡面的 2%，右页占 18%。颜色和中心都不动，微小的灯火变成了一扇亮窗。',
    alt: '比较两点光',
    compare: '两张卡的光窗现在都占 2%。把屏幕放远，看看它们还照亮了多大一片暗处。',
    breakdown:
      '把一处发光的玻璃取成正方形，两次使用同一取景。数值是这扇方窗占单张卡面的比例，不代表照片的实测亮度。',
    variable: '右窗面积',
    unit: '%',
    min: 1,
    max: 24,
    initial: 6,
    preset: 18,
    other: 2,
    stops: [
      ['烛光', 2],
      ['台灯', 8],
      ['亮窗', 18],
    ],
    dark: true,
    ideas: [
      ['室内', '一盏纸灯'],
      ['电影', '夜车经过'],
      ['服装', '一道会走的光'],
    ],
  },
  gaze: {
    issue: 3,
    k: 'bird',
    title: '相望',
    name: '视线与偏心',
    borrow: '视线方向',
    question: '你觉得画里的视线落在哪里？',
    hint: '遮住颜色最深的部分，只看几个圆斑里的亮点。',
    lead: '让两个细节在固定的画框里靠近或远离。',
    read: '左边是孔雀羽毛，右边是蝶翼眼斑。两个“瞳孔”向书脊靠拢，像在隔页相望。画框始终没有移动。',
    alt: '比较背向',
    compare: '现在两个眼斑都移到了外侧。只改变框里的位置，谁还在看谁？',
    breakdown:
      '从两张原图各选一处圆斑，固定两框大小与间距，向相反方向平移取景。原图边缘会限制偏移量，可以缩小取景再试。',
    variable: '向内偏移',
    unit: '%',
    min: -26,
    max: 26,
    initial: 0,
    preset: 19,
    other: -19,
    stops: [
      ['背向', -19],
      ['居中', 0],
      ['相望', 19],
    ],
    slots: ['左窗', '右窗'],
    pair: true,
    dark: true,
    ideas: [
      ['绘本', '隔页对话'],
      ['摄影', '拍两次转身'],
      ['舞台', '沉默的两端'],
    ],
  },
};
const trialInk = (id) => (newStudies[id]?.dark || id === 'rhythm' ? '#faecd9' : '#25201b');
const fieldAmount = (id, d) => d?.levels?.[id] ?? newStudies[id].initial;
function artValue(id, v) {
  if (id === 'scale') return `${100 - v} ∶ ${100 + v}`;
  if (id === 'gaze') return v === 0 ? '居中' : (v > 0 ? '向内 ' : '向外 ') + Math.abs(v) + '%';
  return v + newStudies[id].unit;
}
const paperColors = {
  scale: '#f3efe6',
  turn: '#eef0df',
  space: '#f3f1e9',
  light: '#302e2a',
  gaze: '#192831',
};
const pairRatios = { scale: [1.06, 1.06], space: [1090 / 567, 1], gaze: [1.05, 1] };
const curatedCrops = {
  scale: {
    fuji: [
      [0.596, 0.414, 0.737],
      [0.751, 0.28, 0.36],
    ],
    copper: [
      [0.508, 0.398, 0.611],
      [0.53, 0.383, 0.631],
    ],
    silver: [
      [0.466, 0.439, 0.452],
      [0.531, 0.398, 0.342],
    ],
  },
  turn: { maple: [[0.706, 0.604, 0.247]], thief: [[0.396, 0.504, 0.226]], wind: [[0.623, 0.19, 0.364]] },
  space: {
    lilies: [
      [0.466, 0.54, 0.634],
      [0.528, 0.132, 0.136],
    ],
    pond: [
      [0.56, 0.59, 0.718],
      [0.476, 0.423, 0.457],
    ],
    egrets: [
      [0.572, 0.261, 0.754],
      [0.803, 0.864, 0.35],
    ],
  },
  light: { lamp: [[0.57, 0.367, 0.231]], glass: [[0.679, 0.409, 0.304]], pitcher: [[0.406, 0.412, 0.243]] },
  gaze: {
    bird: [
      [0.161, 0.204, 0.141],
      [0.304, 0.202, 0.141],
    ],
    eye: [
      [0.35, 0.249, 0.191],
      [0.648, 0.235, 0.189],
    ],
    ink: [
      [0.645, 0.235, 0.237],
      [0.577, 0.351, 0.21],
    ],
  },
};
function designCrop(id, k, i = 0) {
  const fr = curatedCrops[id]?.[k]?.[i] || curatedCrops[id]?.[k]?.[0];
  const a = pairRatios[id]?.[i] || 1;
  if (fr) return box(k, fr, a);
  let [x, y, w, h] = firstRect(k, a);
  const shrink = id === 'gaze' ? 0.48 : i ? 0.56 : id === 'turn' || id === 'light' ? 0.58 : 0.95;
  return box(k, [x + w * (i ? 0.63 : 0.39), y + h * (i ? 0.46 : 0.54), w * shrink], a);
}
function studyAssets(id, d) {
  const k = d?.k || newStudies[id].k;
  const second = d ? k : { scale: 'copper', space: 'pond', gaze: 'eye' }[id] || k;
  return (newStudies[id].pair ? [k, second] : [k]).map((key, i) => {
    const chosen = d?.pictures?.[id]?.[i];
    if (chosen && ids.includes(chosen.k)) return chosen;
    if (!i && d?.picked) return { k: key, rect: refit(key, d.picked, pairRatios[id]?.[i] || 1) };
    return { k: key, rect: designCrop(id, key, i) };
  });
}
function shiftedSpot(t, fraction) {
  const [x, y, w, h] = t.rect;
  return [cut(x - fraction * w, 0, 1 - w), y, w, h];
}
function studyDesign(id, d, alternate) {
  const m = newStudies[id],
    paper = paperColors[id],
    layers = [];
  const [left, right] = studyAssets(id, d);
  const v = d ? fieldAmount(id, d) : alternate ? m.other : m.preset;
  const ink = d?.ink || trialInk(id);
  const add = (...items) => layers.push(...items);
  const title = (x, y, w, h, s) => {
    const words = d ? d.text : m.title;
    if (words) add({ ...inscription(words, x, y, w, h, s, ink), heavy: !d });
  };
  const tile = (a, x, y, w, h, extra = {}) => ({ ...motif(a.k, a.rect, x, y, w, h), ...extra });
  const line = (x, y, w, h, color, label = '装帧线') => band(x, y, w, h, [color], { label });
  if (id === 'scale') {
    add(line(599, 0, 2, BH, '#d5cbbb', '中缝'), line(44, 95, 1112, 2, '#a0907d'));
    title(46, 21, 482, 70, 47);
    if (!d) add(typeLine('A mountain in the hand', 770, 39, 28, '#724333', true));
    [left, right].forEach((t, i) => {
      const w = 338 * (1 + (i ? v : -v) / 100);
      add(tile(t, (i ? 892 : 308) - w / 2, 413 - w / 2.12, w, w / 1.06, { label: i ? '右页' : '左页' }));
    });
    add(line(44, 728, 1112, 2, '#a0907d'));
    if (!d)
      add(
        typeLine('I      /      凯风快晴', 48, 746, 27, ink),
        typeLine('II      /      自然铜', 650, 746, 27, ink)
      );
  } else if (id === 'turn') {
    title(68, 62, 694, 105, 65);
    if (!d) add(typeLine('The turning leaf', 771, 95, 36, '#435236', true));
    add(
      line(0, 225, 1200, 392, '#243e36', '松绿书边'),
      line(0, 243, 1200, 2, '#c2a466'),
      line(0, 597, 1200, 2, '#c2a466')
    );
    for (let i = 0; i < 3; i++) {
      add(
        tile(left, 112 + 348 * i, 281, 280, 280, {
          deg: i === 1 ? v : 0,
          mask: 'disc',
          label: ['左叶', '中叶', '右叶'][i],
        })
      );
    }
    if (!d)
      add(
        typeLine('A C E R     /     08', 68, 691, 29, '#394931'),
        typeLine('鸡爪槭', 991, 685, 35, '#394931')
      );
  } else if (id === 'space') {
    add(tile(left, 55, 51, 1090, 567, { label: '水面' }));
    const x = 96 + v * 7.21;
    add(tile(right, x, 191, 287, 287, { keyline: '#f6f1e3', label: '水上的小景' }));
    title(60, 663, 695, 105, 65);
    if (!d) add(typeLine('Still waters', 866, 693, 39, '#495a52', true));
  } else if (id === 'light') {
    [0, 1].forEach((i) => {
      const x = 91 + i * 540,
        side = Math.sqrt((478 * 699 * (i ? v : 2)) / 100);
      add(line(x, 63, 478, 699, '#101c1b', '夜色卡面 ' + (i + 1)), line(x + 38, 559, 402, 2, '#ad9566'));
      add(
        tile(left, x + 239 - side / 2, 366 - side / 2, side, side, {
          label: '光窗 ' + (i + 1),
          areaBasis: 478 * 699,
        })
      );
      title(x + 40, 94, 392, 105, 56);
      if (!d)
        add(
          typeLine('Nocturne', x + 42, 588, 38, '#e2cfa7', true),
          typeLine('19   /   30       夜间入场', x + 42, 675, 24, ink)
        );
    });
  } else if (id === 'gaze') {
    add(line(600, 0, 600, 825, '#6e3224', '右封底色'));
    [left, right].forEach((t, i) => {
      const x = i ? 653 : 53,
        a = pairRatios.gaze[i],
        w = 494,
        h = w / a;
      const img = tile(t, x, 387 - h / 2, w, h, { label: i ? '右眼' : '左眼' });
      img.gazeStart = img.rect.slice();
      img.rect = shiftedSpot(img, ((i ? -1 : 1) * v) / 100);
      add(img);
    });
    title(55, 673, 512, 104, 64);
    if (!d)
      add(
        typeLine('I     /     Pavo', 55, 47, 30, ink, true),
        typeLine('II     /     Junonia', 650, 47, 30, ink, true),
        typeLine('Across the fold', 660, 702, 36, ink, true)
      );
  }
  return {
    paper,
    layers,
    lesson: id,
    title: m.title,
    credits: d
      ? d.borrowed
        ? [attribution(id, true) + (d.borrowed === 'alternate' ? ' · 对照版' : '')]
        : []
      : [attribution(id)],
  };
}

const issues = [
  {
    title: '蓝色放在哪里，显得更亮？',
    ids: ['wave', 'morpho'],
    question: '看一眼白浪旁边的蓝，再看暗色翅脉旁边的蓝。',
    clues: [
      [
        [0.342, 0.33, 0.41],
        '浪尖把蓝撕开了',
        '我先看见深蓝压下来。凑近才发现，白沫在浪尖挖出了许多小孔。用手指盖住最细的白点，浪看起来还会飞起来吗？',
      ],
      [
        [0.679, 0.392, 0.204],
        '翅脉把光分开了',
        '从左下那根深线出发，往右上走。相邻的两片蓝，一片发亮，一片略暗。如果只留下最亮的一小块，你还会觉得它轻吗？',
      ],
    ],
    task: '各截一块蓝，尽量让它们一样大。在拼贴画板上给其中一块添一道从浪尖取来的白。再看一次，你改主意了吗？',
    trail: ['morpho', 'pin', '再看一件清代头饰，蓝色被金线围住后会怎样？'],
  },
  {
    title: '旋涡从哪里开始？',
    ids: ['wheat', 'shell'],
    question: '先顺着云走一圈，再从螺壳最小的格子往外看。',
    clues: [
      [
        [0.379, 0.29, 0.41],
        '云拐了一个弯',
        '从浅蓝的凹口向右追，笔触刚卷成半圈，旁边的白色就把视线带开了。我总觉得下一阵风还在画外。',
      ],
      [
        [0.345, 0.337, 0.4],
        '每个小室都留了一道弧',
        '先从最窄的小室往外数。每过一道隔壁，弧线之间便多出一点空隙。你的手指会跟着越走越快吗？',
      ],
    ],
    task: '从画里取一条云，复制两次。让三条云之间的距离一点点增大，用间距把风画出来。',
    trail: ['wheat', 'fern', '把螺壳换成铁线蕨，在叶片的疏密里找风。'],
  },
  {
    title: '同样的白鹭，怎么藏进衣服里？',
    ids: ['heron', 'silk'],
    question: '留意鸟背周围的芦苇和衣摆上大片的黑。',
    clues: [
      [
        [0.439, 0.478, 0.55],
        '先看那片没有线的白',
        '一根根蓝绿的苇叶向上挤，忽然在鸟背旁停住。把画缩小，最先浮起来的还是这块空出来的形状。',
      ],
      [
        [0.49, 0.663, 0.251],
        '让白鹭藏回衣摆',
        '短短几笔浅色夹在芦苇之间。点开这幅图，按「看全图」。衣服肩头大片的黑，也参与了这只小鸟的位置安排。',
      ],
    ],
    task: '在板上放两张同样的白鹭局部。一张铺满一边，另一张缩到很小，挪去纸角。哪张让你多停了一会儿？',
    trail: ['heron', 'lotus', '换成苏州木版画，找一只比荷花小得多的鸟。'],
  },
  {
    title: '谁的身上还有一双眼睛？',
    ids: ['bird', 'eye'],
    question: '在两张图里各找一个深色的圆心。',
    clues: [
      [
        [0.241, 0.248, 0.421],
        '先别看鸟的脸',
        '从左上角的蓝点沿弧线往下数，几个小圈有疏有密。再看鸟头，那只真正的眼睛反倒很小。',
      ],
      [
        [0.646, 0.248, 0.177],
        '一个圆也会偏心',
        '蝴蝶后翅的大眼斑里，亮点没有落在正中间。转动这块局部，看看它的视线有没有跟着转。',
      ],
    ],
    task: '截一枚眼斑，在板上复制两次。让其中一枚转个方向，或者移得远一点。三个圆什么时候开始像一张脸？',
    trail: ['bird', 'ink', '林良用水墨画孔雀，拿走蓝绿之后还剩什么？'],
  },
  {
    title: '水面在哪里？',
    ids: ['lilies', 'pond'],
    question: '一边找浮叶的倒影，一边跟着鱼尾走。',
    clues: [
      [
        [0.307, 0.535, 0.314],
        '看叶子之间的缝',
        '莫奈让蓝紫色从浮叶的缝里露出来。你可以把它看成映着云的天空，也可以让目光往下沉到水里。',
      ],
      [
        [0.46, 0.416, 0.572],
        '鱼游过的地方',
        '用手挡住鱼，剩下一片绢的颜色。再让鱼游回来，整片浅褐色像是突然有了深度。',
      ],
    ],
    task: '从每件作品中各截一片没有主体的水。把两块空处并排放好，再补回一片叶子。哪一块先有了远近？',
    trail: ['lilies', 'egrets', '再到荷梗和白鹭之间找一片水。'],
  },
  {
    title: '哪一边更像一座山？',
    ids: ['fuji', 'copper'],
    question: '先只看上缘，等看完轮廓再辨认材质。',
    clues: [
      [
        [0.7, 0.307, 0.429],
        '一笔雪线给山定了尺度',
        '红色斜坡上只有几道细白线。试着用指尖遮住它们，山顶离你近了一点吗？',
      ],
      [
        [0.479, 0.367, 0.45],
        '这块铜也有山脊',
        '先沿着铜块的外缘走，再回到那些最小的亮点。亮点越密，表面看起来越粗糙，还是越辽阔？',
      ],
    ],
    task: '在板上把铜矿放大，把富士山缩小。截取铜块的一个转折，让它接住山坡的一边。',
    trail: ['fuji', 'silver', '把铜换成银，再看一次山顶的边缘。'],
  },
  {
    title: '光从哪边来？',
    ids: ['pitcher', 'lamp'],
    question: '头巾上的高光和灯罩里的花瓣，哪一处更亮？',
    clues: [
      [
        [0.352, 0.38, 0.348],
        '光落在头巾上',
        '沿着窗框看向女子的脸，白头巾的亮面旁边接着一小片冷色。把两处白分别取下来试试。',
      ],
      [
        [0.491, 0.365, 0.438],
        '光被分成一小片一小片',
        '细暗线把一片绿分成许多格。选一块亮黄和它旁边的一块绿，再看看格子交会处的颜色。',
      ],
    ],
    task: '给一张夜晚的邀请函挑三个颜色。只留一个很小的亮点，其余两色决定房间有多暗。',
    trail: ['lamp', 'glass', '把桌上的光换回窗户里的光。'],
  },
  {
    title: '叶尖把你带向哪里？',
    ids: ['maple', 'thief'],
    question: '一片叶子把视线送出去，另一片又把它带回来。',
    clues: [
      [
        [0.461, 0.45, 0.458],
        '一根叶柄分出好几个方向',
        '看叶柄在哪个地方停住，再把目光分给不同的叶尖。你会先跟着最长的那一条走吗？',
      ],
      [
        [0.52, 0.429, 0.57],
        '一只鸟把视线带向另一只',
        '沿着果子、鸟喙和卷起的叶片走，找一个刚才已经来过的转弯。拉远后再看这些转弯在布上出现几次。',
      ],
    ],
    task: '截一片叶，复制两次。先排成一行，再转动中间那片，让目光在三片叶子之间打转。',
    trail: ['maple', 'wind', '让直直的竹叶来接这根枝条。'],
  },
];
const observations = {
  wave: '顺着浪尖朝右看，远处富士山的轮廓也在近处的白浪里出现了一次。',
  morpho: '找出一根从翅根伸向边缘的暗线，看看它两边的蓝有没有变化。',
  wheat: '让视线沿着麦田的上沿走。走到右边时，柏树把这条横线截在了哪里？',
  shell: '从最小的螺室向外数，看看哪一处的间隔开始明显变大。',
  lotus: '用手遮住大片的红，再放开。小鸟的分量跟着变了吗？',
  ginkgo: '一张标本纸上放了好几枚扇形。先看它们指向哪里，再看叶柄之间的空隙。',
  fern: '顺着细长的叶轴往上走，试着数一数，叶片在哪儿突然变稀了？',
  bird: '从孔雀头顶的小羽毛看向左上角，试着找一处和它方向相同的细线。',
  eye: '找出大圆斑的中心。再看一次，圆心和里面最亮的点重合吗？',
  pin: '沿着金色的边缘走一圈。在哪些地方，蓝色像是从边缘溢了出来？',
  ink: '沿着尾羽向上看，试着分清哪一笔是羽毛，哪一笔是竹叶。',
  heron: '先看横向伸出的喙，再看向上长的芦苇。把其中一种方向遮住，画面会怎样？',
  silk: '找到白鹭之后拉远，看看它上面留了多少没有图案的黑。',
};
function active() {
  if (!custom) return issues[issue];
  let [a, b] = custom;
  return {
    title: matchPair ? '以色寻物' : '自由对照',
    ids: custom,
    question: matchPair
      ? '同样一抹颜色，在哪里是主角，在哪里只是点缀？'
      : '这两件东西之间，你发现了哪一处意外的相似？',
    clues: custom.map((k, i) => {
      if (matchPair) {
        const { hex, fr } = matchPair[k];
        return [
          fr,
          DB[k].title + ' · ' + hex,
          i
            ? '这处近色的边缘是清晰的，还是慢慢融到周围？'
            : '从你取的这一点颜色往外看，周围哪种颜色让它更显眼？',
        ];
      }
      let [x, y, w] = DB[k].fr;
      return [[x, y, w * 0.68], DB[k].title, observations[k] || DB[k].observe];
    }),
    task: '从每张图里各取一小块，拼到一起。试着让一条线从第一件作品走进第二件，给这组相遇起个名字。',
    trail: [a, '', '保留第一件，另选一件对照。'],
  };
}
function showPair() {
  const x = active();
  markSeen(...x.ids);
  main.innerHTML = `${custom ? customBar() : exhibitionBar(true)}
 <div class="readingPair">${x.ids.map((k) => itemImage(k)).join('')}</div>
 <div class="followPrompt"><div><h1>${x.title}</h1><p>${x.question}</p></div>
 <div class="journey">${btn('notes', '<span>看局部讲解</span>' + icon('down'), '', '', 'disclose', `aria-controls="notes" aria-expanded="${notesOpen}"`)}${custom ? '' : btn('continueLook', '看第三件', '', '', 'plain')}${btn('pairBoard', '用两张图拼贴', 'plus', '', 'action line')}</div></div>
 <section id="notes" ${notesOpen ? '' : 'hidden'}></section>${returnInvitation()}`;
  if (notesOpen) renderNotes();
  frames();
}
function renderNotes() {
  const x = active(),
    key = x.ids.join('-');
  $('#notes').innerHTML =
    `<div class="spread">${x.clues.map(([fr, title, desc], i) => `<article class="detail">${frame(x.ids[i], fr)}<h2>${title}</h2><p>${desc}</p></article>`).join('')}</div>
 <div class="exercise"><div><h2>换你试试</h2><p>${x.task}</p>${btn('pairBoard', '用这两个局部拼贴', 'right', 'detail', 'plain')}${custom ? btn('trail', '保留第一件，换一件对照', 'right', '', 'plain') : btn('inspire', '用《' + DB[x.trail[1]].title + '》练习' + methods[methodFor(x.trail[1])].name, 'right', '', 'plain')}</div>
 <div><textarea rows="3" maxlength="150" id="thought" aria-label="我的观察" placeholder="第一眼我看到……再看时，我发现……">${esc(saved.drafts[key] || '')}</textarea><div class="formrow">${btn('pairBoard', '用两张图拼贴', 'plus')}${btn('writeThought', '把字放进拼贴', 'note')}${btn('logPair', '保存到手帐', '', '', 'action')}</div></div></div>`;
  $('#thought').oninput = (e) => {
    saved.drafts[key] = e.target.value;
    save();
  };
}
function reveal() {
  notesOpen = !notesOpen;
  $('.disclose').setAttribute('aria-expanded', String(notesOpen));
  $('#notes').hidden = !notesOpen;
  if (notesOpen) {
    renderNotes();
    frames();
    $('.followPrompt').scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
    });
  } else window.scrollTo(0, 0);
}
Object.assign(actions, {
  notes: reveal,
  trail: () => {
    let [a, b] = active().trail;
    if (b) compareTwo(a, b);
    else {
      manual = [a];
      query = '';
      filter = '全部';
      showPage('catalog');
    }
  },
  writeThought: () => {
    let v = $('#thought').value.trim();
    if (!v) {
      $('#thought').focus();
      return toast('先写下一个发现吧');
    }
    return startPairWork(v);
  },
  pairBoard: (id) => startPairWork('', id === 'detail'),
});
function currentPairRects(detail = false) {
  return $$(detail ? '#notes .detail .frame' : '.readingPair .frame').map(
    (el) => el._rect || box(el.dataset.id, DB[el.dataset.id].fr, 1.46)
  );
}
async function startPairWork(text = '', detail = false) {
  const keys = active().ids,
    rects = currentPairRects(detail),
    target = workId;
  const origin = $('.readingPair');
  await Promise.all(keys.map(ready));
  if (!origin.isConnected || target !== workId || popup.open) return;
  const title = keys.map((k) => DB[k].title).join(' × ');
  const create = () => {
    const sheet = pairedSheet(keys, rects);
    if (text) {
      const t = makeText(text, keys);
      positionCaption(t, sheet.layers);
      sheet.layers.push(t);
    }
    makeWork(title, sheet);
  };
  if (!saved.board.length) return create();
  modal(
    '放到哪份拼贴？',
    `<p>新建一份「${esc(title)}」，或把${text ? '这段话' : '两张图'}添加到正在编辑的「${esc(work().title)}」。</p>
 <div class="formrow"><button class="action" id="newPair" autofocus>新建拼贴</button><button class="action line" id="appendPair">加入当前作品</button></div>`
  );
  $('#newPair').onclick = () => {
    popup.close();
    create();
  };
  $('#appendPair').onclick = () => {
    popup.close();
    if (target !== workId) return toast('当前作品已切换，请重新选择');
    if (text) addText(text, keys);
    else {
      historyStep();
      keys.forEach((k, i) => place(photo(k, rects[i])));
      commit();
    }
    showPage('board');
  };
}
const categories = ['全部', '绘画', '工艺', '织物', '摄影', '动物', '植物', '矿物'];
const indexText = Object.fromEntries(
  ids.map((k) => {
    const r = DB[k];
    return [
      k,
      [
        r.title,
        r.sub,
        r.cat,
        r.sourceTitle,
        r.material,
        r.year,
        r.origin,
        r.credit,
        r.number,
        r.observe,
        observations[k],
      ]
        .join(' ')
        .toLowerCase(),
    ];
  })
);
function matches() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ids.filter(
    (k) => (filter === '全部' || DB[k].cat === filter) && words.every((word) => indexText[k].includes(word))
  );
}
actions.resetCatalog = () => {
  filter = '全部';
  query = '';
  showCatalog();
  storeRoute(true);
};

function shelf() {
  $$('[data-act="pick"]').forEach((el) => {
    let on = manual.includes(el.dataset.id);
    el.setAttribute('aria-pressed', String(on));
    el.innerHTML = icon(on ? 'check' : 'plus') + (on ? '已选' : '对照');
  });
  const s = $('#shelf');
  s.hidden = !manual.length;
  if (!manual.length) return;
  s.innerHTML = `<div class="chosen">${manual.map((k) => btn('pick', DB[k].title + icon('close'), '', k, 'plain')).join('')}${manual.length === 1 ? '<span class="muted">再选一件</span>' : ''}</div><div class="inline">${btn('cancelPair', '清空', '', '', 'plain')}${btn('assemble', '并排看', 'right', '', 'action', manual.length !== 2 ? 'disabled' : '')}</div>`;
}
function showRights() {
  modal(
    '图像来源与许可',
    `<p class="muted">本册的 ${ids.length} 张图像均按 CC0 开放，逐张核对影像标记或馆方开放政策。更多蝴蝶档案的图像许可请逐件查看。可在这里裁切、取色与拼贴。题名有中文简译，图像按原比例缩放，展页会取景，色值来自本站图像。点击藏品百科中的图像可以查看全图、馆藏编号和核验依据。</p><div class="sourceList">${ids.map((k) => sourceLine(k)).join('')}</div><div class="formrow">${link(DB.wave.licenseURL, 'CC0 1.0 说明')}${btn('allSources', '下载来源清单', 'save')}</div>`
  );
}
function sourceLine(k) {
  let d = DB[k];
  return `<p>${link(d.url, d.title + ' ↗')}　${d.sub}<br><small>${d.origin} · ${d.number} · CC0</small></p>`;
}
Object.assign(actions, {
  filter: (t) => {
    filter = t;
    showCatalog();
    storeRoute(true);
  },
  rights: showRights,
  pick: (k) => {
    if (manual.includes(k)) manual = manual.filter((x) => x !== k);
    else if (manual.length < 2) manual.push(k);
    else return toast('已选两件，先点名称移除一件');
    shelf();
    rememberPage();
  },
  cancelPair: () => {
    manual = [];
    shelf();
    rememberPage();
  },
  assemble: () => {
    if (manual.length === 2) compareTwo(...manual);
  },
  allSources: () => downloadSources(ids),
});

const issues = [
  {
    title: '沿着蓝色的边缘看',
    ids: ['wave', 'morpho'],
    question: '浪花把蓝分成许多小块，蝶翼上的蓝被细线分开。沿一块蓝色走一圈，哪种边缘更曲折？',
    clues: [
      [
        [0.342, 0.33, 0.41],
        '浪尖的白沫',
        '白沫在蓝底上留下细小的缺口。用手指挡住这些碎白点，看看还剩几块连成片的深蓝。',
      ],
      [
        [0.679, 0.392, 0.204],
        '翅脉两边的蓝',
        '找一条斜着延伸的翅脉，沿它走到分叉处。每一条分支又把一块蓝分成了更小的区域。',
      ],
    ],
    task: '拿一张蓝纸。用白笔从一角点进来，再从另一角画几根分叉的细线。退后几步，哪边的蓝还连成整块？',
    trail: ['morpho', 'pin', '再看一件清代头饰，蓝色被金线围住后会怎样？'],
  },
  {
    title: '弧线怎样排出节奏？',
    ids: ['wheat', 'shell'],
    question: '螺壳里的弧线越往外越疏。画里的云也在转弯，找到相邻两笔离得最近的地方。',
    clues: [
      [
        [0.379, 0.29, 0.41],
        '云里的短线',
        '从浅蓝的凹口向右看，几排笔触贴着弧线转弯。留意哪一排先换了方向。',
      ],
      [
        [0.345, 0.337, 0.4],
        '壳里的隔壁',
        '沿螺旋从中间向外走，先看最小的几个隔间，再看外圈的三个。隔间的形状相似，宽度在变化。',
      ],
    ],
    task: '在纸上画两排弧线。一排间隔相等，另一排从密到疏。按间距敲桌面，听听两段节奏差在哪里。',
    trail: ['wheat', 'fern', '把螺壳换成铁线蕨，在叶片的疏密里找风。'],
  },
  {
    title: '白鹭占了多大一块？',
    ids: ['heron', 'silk'],
    question: '看版画里白鹭的背，再找衣摆上的白鹭。手掌遮住衣摆上方的黑色，白鹭看起来有多大？',
    clues: [
      [
        [0.439, 0.478, 0.55],
        '鸟背几乎抵到画边',
        '喙伸到左边，白色的身体贴近右边。背景的苇叶在鸟背处中断，勾出了背部的弧线。',
      ],
      [
        [0.49, 0.663, 0.251],
        '衣料上空出的黑色',
        '在下摆找出白鹭的轮廓。再回到整件衣服，看看从肩到腰有多少地方保留了底色。',
      ],
    ],
    task: '给同一本书画两张封面草图。一张让白鹭只占一个角，一张让它的喙伸出画外。各给书名找个位置。',
    trail: ['heron', 'lotus', '换成苏州木版画，找一只比荷花小得多的鸟。'],
  },
  {
    title: '眼斑的圆心在哪里？',
    ids: ['bird', 'eye'],
    question: '找出孔雀尾屏上的一枚眼斑，再看蝶翅的大圆斑。内层的深色和外圈共用一个中心吗？',
    clues: [
      [
        [0.241, 0.248, 0.421],
        '成排的眼斑',
        '从孔雀头顶向左看。近处的眼斑像椭圆，离得远一些再看，它们就变成了几排间隔不一的色点。',
      ],
      [
        [0.646, 0.248, 0.177],
        '一枚偏心的眼斑',
        '用指尖盖住翅上的小白点，再找最深的那一块。白点和深色落在圆圈的不同位置。',
      ],
    ],
    task: '画三个同样的圆，在里面各点一个小黑点。一个居中，一个靠左，一个靠右。试着用两个圆画出不同朝向的表情。',
    trail: ['bird', 'ink', '林良用水墨画孔雀，拿走蓝绿之后还剩什么？'],
  },
  {
    title: '不画水波，怎么让人看见水？',
    ids: ['lilies', 'pond'],
    question: '在《睡莲》里找两片浮叶之间的颜色，再看游鱼之间的空处。把鱼和叶子挡住，哪里还像水面？',
    clues: [
      [
        [0.307, 0.535, 0.314],
        '浮叶之间',
        '绿叶边缘有一块块蓝紫色。继续向下看，蓝紫里慢慢混入一排排方向不同的绿色笔触。',
      ],
      [
        [0.46, 0.416, 0.572],
        '鱼身周围',
        '选一条鱼，沿鱼鳍往外看，周围大半是绢的底色。鱼身的弯曲和鱼尾的方向给了我们辨认水的线索。',
      ],
    ],
    task: '给“雨后”拍一张照片。画面里只放倒影和一片浮叶。再把叶子裁出去，看看还能否看出水面。',
    trail: ['lilies', 'egrets', '再到荷梗和白鹭之间找一片水。'],
  },
  {
    title: '哪些细节透露了大小？',
    ids: ['fuji', 'copper'],
    question: '山脚的树和铜块上的颗粒都很小。哪一种能帮你估计主体有多大？',
    clues: [
      [
        [0.34, 0.72, 0.46],
        '山脚的树梢',
        '在斜坡较低的地方找出一片树梢。树和山同在一个画面里，树的大小就给了山一个参照。',
      ],
      [
        [0.479, 0.367, 0.45],
        '铜块上的颗粒',
        '放大看，亮面与暗面勾出了一颗颗突起。只看到这处局部，你能判断一粒有指甲大还是米粒大吗？',
      ],
    ],
    task: '给小石头拍两张近照，保持相机位置不变，只在第二张旁边加一支铅笔。把两张照片给朋友看，请对方估一估石头的长度。',
    trail: ['fuji', 'silver', '把铜换成银，再看一次山顶的边缘。'],
  },
  {
    title: '亮面怎样分成小块？',
    ids: ['pitcher', 'lamp'],
    question: '从头巾的亮面走到阴影，再沿着水仙花瓣看一圈。哪里有渐变，哪里被一根暗线隔开？',
    clues: [
      [
        [0.352, 0.38, 0.348],
        '头巾上的明暗过渡',
        '从靠窗的亮处看向她的耳边。有些地方亮色慢慢变暗，有些地方，布折出一条清楚的边。',
      ],
      [
        [0.491, 0.365, 0.438],
        '灯罩的深色分隔线',
        '在浅黄色的花瓣外缘找一条细暗线。沿线走到交叉点，数一数旁边接着几块玻璃。',
      ],
    ],
    task: '用两种方法画窗边的杯子。先把阴影轻轻揉开，再试着把每一块明暗的边缘用黑线勾出来。',
    trail: ['lamp', 'glass', '把桌上的光换回窗户里的光。'],
  },
  {
    title: '一片叶子怎样变成花边？',
    ids: ['maple', 'thief'],
    question: '在标本上找两片朝向不同的叶子，再在花布上找两片方向、间距都相同的叶子。',
    clues: [
      [
        [0.461, 0.45, 0.458],
        '叶片的生长方向',
        '沿枝条找两处叶柄，试着从叶柄画一条线到最长的叶尖。这两条线向同一边倾斜吗？',
      ],
      [
        [0.52, 0.429, 0.57],
        '重复出现的叶尖',
        '从一只鸟的喙找到最近的叶尖，再沿着一排花鸟移动到下一只同向的鸟。留意叶尖和鸟喙的距离。',
      ],
    ],
    task: '画三片一模一样的叶子，排成一条花边。先让叶尖都朝右，再把中间一片翻转。哪种更适合绕着盘子画一整圈？',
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
  const [a, b] = custom;
  const pair = allLinks.find(([left, right]) => custom.includes(left) && custom.includes(right));
  return {
    title: matchPair ? '以色寻物' : pair?.[2] || '并排看',
    ids: custom,
    question: matchPair
      ? '两处取样的屏幕色值接近。可以切换取色局部和展览取景，看看周围的颜色。'
      : pair?.[3] || '',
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
    task: '',
    trail: [a, '', '保留第一件，另选一件对照。'],
  };
}
function showPair() {
  const x = active();
  markSeen(...x.ids);
  main.innerHTML = `${custom ? customBar() : exhibitionBar(true)}
 <div class="readingPair">${x.ids.map((k) => itemImage(k)).join('')}</div>
 <div class="followPrompt"><div><h1>${x.title}</h1>${x.question ? `<p>${x.question}</p>` : ''}</div>
 <div class="journey">${btn('notes', '<span>看局部</span>' + icon('down'), '', '', 'disclose', `aria-controls="notes" aria-expanded="${notesOpen}"`)}${custom ? '' : btn('continueLook', '看第三件', '', '', 'plain')}${btn('logPair', '记一笔', 'note', '', 'plain')}${btn('pairBoard', '放入画板', 'plus', '', 'plain')}</div></div>
 <section id="notes" ${notesOpen ? '' : 'hidden'}></section>${returnInvitation()}`;
  if (notesOpen) renderNotes();
  frames();
}
function renderNotes() {
  const x = active(),
    key = x.ids.join('-');
  $('#notes').innerHTML =
    `<div class="spread">${x.clues.map(([fr, title, desc], i) => `<article class="detail">${frame(x.ids[i], fr)}<h2>${title}</h2><p>${desc}</p></article>`).join('')}</div>
 <p class="pairCredit">文字由观物用 AI 辅助编写。点藏品名可查馆藏记录。${custom && !matchPair && !x.question ? '两张图分别解读。' : ''}</p><div class="exercise"><div>${x.task ? `<h2>换你试试</h2><p>${x.task}</p>` : '<h2>这次的取景</h2>'}${btn('pairBoard', '用这两个局部拼贴', 'right', 'detail', 'plain')}${custom ? btn('trail', '保留第一件，换一件对照', 'right', '', 'plain') : btn('inspire', '用《' + DB[x.trail[1]].title + '》练习' + methods[methodFor(x.trail[1])].name, 'right', '', 'plain')}</div>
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

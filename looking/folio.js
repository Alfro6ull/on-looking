'use strict';
const dRatio = (values) => values.join(' ∶ ');
function demoMaterials(doc) {
  const host = $('#demoMaterials'),
    keys = docImages(doc);
  const blocks = keys.map((k) => {
    const r = DB[k],
      images = doc.layers.filter((t) => t.type === 'image' && t.k === k);
    const unique = images.filter((t, i) => images.findIndex((a) => same(a.rect, t.rect)) === i);
    const marks = unique
      .map(
        ({ rect: [x, y, w, h] }) =>
          `<i style="left:${100 * x}%;top:${100 * y}%;width:${100 * w}%;height:${100 * h}%"></i>`
      )
      .join('');
    return `<div class="fromOriginal"><button class="subject" data-act="seeSource" data-id="${k}" aria-label="近看${r.title}"><span><img src="${r.src}" alt="${r.title}">${marks}</span></button>
    <div class="studioCaption"><div><strong>${r.title}</strong><small>${r.sub}</small></div>${ib('seeSource', '近看示范原图', 'zoom', k)}</div></div>`;
  });
  host.innerHTML = `<p class="sourceHead">示范取材 <i>${u2(keys.length)}</i></p><div class="sourceGroup">${blocks.join('')}</div>`;
}
function revealTrial() {
  const bar = $('.modeSwitch');
  if (!bar || innerWidth >= 740) return;
  requestAnimationFrame(() => {
    if (bar.isConnected && draft.mode === 'try') scrollBy(0, bar.getBoundingClientRect().top - 8);
  });
}
function trialLead(id, d) {
  const m = methods[id],
    topic = methodFor(d.k) === id;
  const generic = {
    scale: '让一边缩小，另一边放大。哪一处细节显得更远？',
    turn: '重复同一处细节，只让中间一枚改变方向。',
    space: '固定底图，把小图移向页边，看看哪里空了出来。',
    gaze: '固定两个画框，让框里的细节靠近或远离。',
  };
  const lead = topic ? m.lead : generic[id] || m.lead;
  return (studyId ? `<span class="independent">独立试做 · ${DB[d.k].title}</span>` : '') + lead;
}
function largeEdition() {
  const m = methods[methodId];
  modal(
    '《' + m.title + '》 · ' + (draft.alt ? '对照' : '原版'),
    `<div class="editionWindow"><button aria-label="切换缩放" aria-pressed="false">${previewCanvas(m.title)}</button></div>`
  );
  const b = $('.editionWindow button');
  renderProof($('canvas', b), template(methodId, null, draft.alt));
  b.onclick = () => {
    const zoom = b.getAttribute('aria-pressed') === 'false';
    b.setAttribute('aria-pressed', zoom);
    const el = b.parentElement;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  };
}
function studyIndex() {
  modal(
    '八组创作示范',
    `<div class="folioList">${methodsList
      .map((id) => {
        const m = methods[id];
        return `<button data-act="openStudy" data-id="${id}">${previewCanvas(m.title, 'proof')}<strong><i>${u2(m.issue + 1)}</i>${m.title}</strong><small>${m.name}</small></button>`;
      })
      .join('')}</div>`
  );
  $$('.folioList canvas').forEach((c, i) => renderProof(c, template(methodsList[i]), true));
}
function pairMenu(id, d, tab) {
  const m = methods[id],
    [a, b] = studyAssets(id, d);
  $('#cropMenu').innerHTML =
    tab(0, m.slots[0]) +
    tab(1, m.slots[1]) +
    btn('studioCrop', '调整取景', 'crop', '', 'plain') +
    btn('studioZoom', '近看取色', 'eyedrop', '', 'plain');
  const second = $('#companion');
  const label = m.slots[1];
  second.innerHTML = `<img src="${DB[b.k].thumb}" alt=""><span>${label} · ${DB[b.k].title}</span>${btn('swapPhoto', id === 'space' ? '换前景' : '更换右图', 'shuffle', '', 'plain')}`;
  if (b.k !== a.k) second.insertAdjacentHTML('beforeend', btn('seeSource', '来源', 'zoom', b.k, 'plain'));
}
function editStudyPhoto(id, d, slot) {
  const m = methods[id],
    i = slot ?? (m.pair ? d.focus : 0),
    t = studyAssets(id, d)[i];
  chooseCrop(
    t.k,
    t.rect,
    pairRatios[id]?.[i] || 1,
    (k, rect) => {
      if (view !== 'studio' || d !== draft || methodId !== id) return;
      d.focus = i;
      if (!i) {
        d.rect = rect;
        d.lens = null;
      }
      d.pictures[id] ||= {};
      d.pictures[id][i] = { k, rect };
      switchMode('try');
    },
    !!i,
    i ? '更换' + m.slots[i] + '图与取景' : '调整取景',
    (k) => designCrop(id, k, i)
  );
}
function studyControls(id, d) {
  const m = methods[id],
    v = fieldAmount(id, d);
  return `<div class="studyBar"><div class="inline">${m.stops.map(([label, n]) => btn('studyStop', label, '', n, 'plain', `aria-pressed="${v === n}"`)).join('')}</div><output id="studyValue" for="fieldLevel">${artValue(id, v)}</output></div>
 ${cropControl(id === 'scale' ? '左右图宽' : m.variable, 'fieldLevel', m.min, m.max, v, 1)}${id === 'gaze' ? '<small id="gazeHint" role="status"></small>' : ''}`;
}
function bindStudyLevel(id, d) {
  const el = $('#fieldLevel');
  function change() {
    const v = +el.value;
    if (id === 'frame') {
      d.frameShift = v;
      d.classic = false;
    } else {
      d.levels[id] = v;
      $('#studyValue').textContent = artValue(id, v);
      $$('[data-act=studyStop]').forEach((b) => b.setAttribute('aria-pressed', v === +b.dataset.id));
    }
    d.borrowed = false;
    updateTrial();
  }
  el.oninput = change;
}
function gazeBound(d) {
  const v = fieldAmount('gaze', d);
  return studyAssets('gaze', d).some(({ rect: [x, y, w] }, i) => {
    const left = x + ((i ? 1 : -1) * w * v) / 100;
    return left < -0.0001 || left + w > 1.0001;
  });
}
function ideaHeader(id, d) {
  const display = recipeLabel(id, captureRecipe(id, d));
  return `<div class="ideaKey"><span>我的试做 · ${methods[id].borrow}　<b>${display}</b></span>${btn('switchMode', '调一调', 'left', 'try', 'plain')}</div>`;
}
// Each prompt responds to an actual property of this trial.
function ideaEntries(id, d) {
  const m = methods[id],
    v = newStudies[id] ? fieldAmount(id, d) : 0;
  let texts = [];
  if (id === 'rhythm') {
    const waits = (u) => d.steps.map((n) => n + u).join('、'),
      alt = new Set(d.steps).size === 1 ? '改成逐次加倍' : '改成等距';
    texts = [
      `写四次「潮来」。在行间依次空 ${waits(' 行')}，再${alt}。顺着纸上的空白朗读两遍，哪一次像是听见了回声？`,
      `固定机位拍一张，再分别等 ${waits(' 秒')} 各拍一张。把等待顺序倒过来，或者${alt}重拍。哪一组更像阵风？`,
      `在走廊的平面图上先定下首尾两盏灯。按 ${dRatio(d.steps)} 分配三段距离，补上中间两盏。想象自己从两头各走一次。`,
    ];
  } else if (id === 'weight') {
    const [a, b, c] = d.weights,
      total = a + b + c;
    texts = [
      `剪三条等宽的布，长度分别是 ${a}、${b}、${c} 厘米。按书封的颜色排成一道袖口。退后两步，哪一色先退到了背面？`,
      `在一张房间草图上给三种颜色分配 ${dRatio(d.weights)} 份面积。试着把第二种颜色从门上挪到几把椅子上，看房间哪里变重了。`,
      `站在街角，第一张只留一线天，第二张让天空占画面约 ${Number(((100 * a) / total).toFixed(1))}%。楼没有动，哪一张里的楼更高？`,
    ];
  } else if (id === 'frame') {
    const [[, y, w], [, y2, w2]] = frameSlots(d);
    const left = Math.round((w * 100) / (w + w2)),
      page = y === y2 ? '并排放齐' : '让右图低一些';
    texts = [
      `在门口拍一次早餐，再让杯沿挡住半个房间。按 ${left} ∶ ${100 - left} 的宽度${page}。两张照片里，谁像是刚刚离开？`,
      `在纸上画两个宽度比为 ${left} ∶ ${100 - left} 的框。第一框画赶路的人，第二框只画鞋尖和草叶。哪里适合翻页？`,
      `写一个人推开窗，再改用窗台上一封信的口吻写。两段分别只用 ${left} 字和 ${100 - left} 字，哪一处细节第一次出现了？`,
    ];
  } else if (id === 'scale') {
    const w = (100 - v) / 10;
    texts = [
      `贴地拍石头，再站起来拍远山。把远山印成 ${w} 厘米宽，石头印成 ${(100 + v) / 10} 厘米宽，放在同一条水平线上。谁更远？`,
      `用 ${100 - v} 字写海，再用 ${100 + v} 字写留在手指上的那粒盐。交换篇幅，读给自己听。`,
      `剪两扇宽度比为 ${artValue(id, v)} 的纸窗，让城市天际线和掌纹各占一扇。只交换窗口，哪张像地图？`,
    ];
  } else if (id === 'turn') {
    const direction =
      v === 0 ? '保持原来的朝向' : (v < 0 ? '逆时针' : '顺时针') + '转 ' + Math.abs(v) + '°';
    texts = [
      `在长纸条上印三次相同的叶子，中间那次${direction}。把两端接起来，看看接缝处的方向。`,
      `面向窗户重复抬手三遍，只在第二遍${direction}。让旁观的人说说目光在哪里停下来了。`,
      `把同一个字竖排三次，中间的字${direction}。退到门口，看看它像字还是方向标。`,
    ];
  } else if (id === 'space') {
    texts = [
      `沿河岸取一个长镜头。等行人走过画幅宽度的 ${v}% 时拍下照片，再等他离开。哪一张里的河水流得快？`,
      `将一把椅子摆在从舞台左端向右数 ${v}% 的位置。灯光不动，让人从左右两侧分别入场，等待的感觉有什么不同？`,
      `把一行短诗剪下来贴在空白的书页上。让左右余白之比为 ${v} ∶ ${100 - v}，再翻到下一页。哪里还听得到那首诗？`,
    ];
  } else if (id === 'light') {
    texts = [
      `在一张深色方纸上开一扇占纸面 ${v}% 的小窗，举到窗前。看看光落在哪一处，什么时候桌面比窗本身更吸引眼睛？`,
      `画两格相同的夜景，车窗分别占画面 2% 和 ${v}%。哪一格里你更容易想象车内的人？`,
      `在深色外套的草图上，留出约 ${v}% 的浅色布片。换几个位置，看看它改变了哪一处轮廓。`,
    ];
  } else {
    const offset = v === 0 ? '保持居中' : (v > 0 ? '各向内移' : '各向外移') + Math.abs(v) + '% 的画幅宽度';
    texts = [
      `在两张纸的正中各画一只眼睛，剪两扇纸窗。让窗后的眼睛${offset}，它们在交谈，还是告别？`,
      `拍两张侧脸，让主角从正中${offset}。并排放好，再对调顺序。哪种排列让你想知道他们的关系？`,
      `画出并排的两扇舞台侧幕。让幕后的两束追光${offset}。请人指一指，故事发生在两束光之间还是舞台之外。`,
    ];
  }
  return m.ideas.map(([area, title], i) => [area, title, texts[i]]);
}
Object.assign(actions, {
  largeEdition,
  studyIndex,
  openStudy: (id) => {
    popup.close();
    const m = methods[id];
    launchStudio(m.k, id, m.issue, null, 'demo');
  },
  swapPhoto: () => editStudyPhoto(methodId, draft, 1),
  studyStop: (n) => {
    const el = $('#fieldLevel');
    el.value = n;
    el.oninput();
  },
});

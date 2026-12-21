'use strict';
let readingKey = 'wave';
function favoriteKeys() {
  return ids.filter((k) => saved.favorites[k]).sort((a, b) => saved.favorites[b] - saved.favorites[a]);
}
function refreshFavorites() {
  if (view === 'favorites') return showFavorites();
  for (const el of $$('[data-act="pinItem"]', main)) paintFavorite(el, el.dataset.id);
}
function paintFavorite(el, k) {
  const on = !!saved.favorites[k];
  el.setAttribute('aria-pressed', String(on));
  el.setAttribute('aria-label', (on ? '取消收藏' : '收藏') + DB[k].title);
  el.title = on ? '取消收藏' : '收藏';
  el.innerHTML =
    icon(on ? 'check' : 'book') + (el.classList.contains('icon') ? '' : on ? '已收藏' : '收藏');
}
const museumHref = 'butterflies.html#book';
const visitNote = (k) => observations[k] || DB[k].observe;
const allLinks = [
  ['wave', 'morpho', '蓝色的深浅', '从浪花旁的一线深蓝，看到蝶翅上突然亮起来的蓝。'],
  ['wheat', 'shell', '风的形状', '画家用笔触卷起云，螺壳用一间间小室卷出螺旋。'],
  ['heron', 'silk', '白鹭的藏身处', '同一种鸟，到了衣摆上，和芦苇的距离变了。'],
  ['bird', 'eye', '羽毛与眼斑', '两种动物身上，都能找到一圈圈像瞳孔的纹路。'],
  ['lilies', 'pond', '水的深度', '遮住浮叶和鱼，看看还剩下哪些水的线索。'],
  ['fuji', 'copper', '大山和小山', '让一座山和一块铜占一样大的画幅，观察自己如何判断大小。'],
  ['pitcher', 'lamp', '窗光与灯光', '一束光照亮头巾，另一束光从玻璃花瓣间透出来。'],
  ['maple', 'thief', '叶子的方向', '标本纸上的叶片和布面上的卷枝，都能让视线拐个弯。'],
  ['fern', 'scallop', '越走越宽的间隙', '从蕨叶的中轴走到扇贝的壳缘，两侧的线怎样散开？'],
  ['ginkgo', 'melon', '从叶脉到瓜棱', '试着顺着叶面与器身的起伏，用几根线勾出体积。'],
  ['pin', 'paua', '会变色的表面', '羽毛的蓝与贝壳的蓝，哪一处更接近绿色？'],
  ['ink', 'dragon', '两只孔雀', '看看鸟尾如何从一段墨迹变成织物上循环出现的形状。'],
  ['lotus', 'egrets', '鸟留在花间', '一幅有小鸟，一幅有白鹭。用手遮住花，重新找一次主角。'],
  ['irisPlate', 'blueIris', '同一朵鸢尾', '从手工着色的版画换到油画，看花瓣的边缘如何改变。'],
  ['lion', 'monstera', '叶子的空隙', '把林间的透光处和叶片上的孔放在一起看。'],
  ['atlas', 'phoenix', '轮廓会说话', '沿着角和壶口的转折走一遍，哪一段光看剪影就记得住？'],
  ['dance', 'bridge', '一条斜线', '从舞蹈教室的地板到雪中的桥，比较两幅画的纵深。'],
  ['glass', 'grove', '框里的风景', '玻璃的边框和摄影中的圆形边界各留下了什么？'],
  ['sand', 'bowl', '从中心向外', '看五瓣浅纹和层层花饰怎样把视线从中心推向边缘。'],
  ['cloud', 'spring', '远处的空气', '一边用灰阶，一边用淡墨。看山和云在哪一处连在一起。'],
  ['murex', 'fishGold', '小物的棱角', '看壳上的刺与小鱼身上的亮点如何改变外轮廓。'],
  ['moonBamboo', 'wind', '竹叶与风', '同样是墨竹，月亮的出现让哪些叶子变得格外清楚？'],
  ['moon', 'calcite', '白色里有什么', '从瓷器的圆肩看到晶体的平面，比较白色里的冷暖变化。'],
  ['chinaRose', 'roses', '画家与标本纸', '沿着枝条找一次叶片，再看一遍画中的玫瑰。'],
  ['screen', 'carpet', '金色的作用', '看看花丛和织纹之间的金色怎样改变图案的疏密。'],
  ['hat', 'sunflowers', '画笔的方向', '对照同一位画家笔下的帽檐和花瓣，看看短笔触往哪走。'],
  ['turquoise', 'glaze', '两只青碗', '把相近的青色放在一起，看器形和纹路如何分配深浅。'],
  ['smithsonite', 'grape', '一簇圆形', '一块矿物和葡萄灯罩，都把许多小圆聚成一片。'],
  ['blueVase', 'porcelain', '枝条怎样转弯', '把方瓶与圆壶并排，比较枝条在转角处的走向。'],
  ['insects', 'bamboo', '虫子的尺度', '一种画法把小虫摊开给你看，另一种把它们藏在叶间。'],
  ['ginger', 'pine', '叶子排成的线', '顺着叶子的生长方向，看看宽叶和细针怎样占据纸面。'],
  ['cup', 'seaJar', '贝壳与器物', '一件保留了壳的弧度，另一件把贝壳画上了器身。'],
  ['fishScroll', 'horse', '一尾鱼的曲线', '拿眼睛描一遍墨线，再描海马卷起的尾巴。'],
  ['flying', 'beetle', '身体的两侧', '遮住一边，看你能不能凭另一半猜出完整的轮廓。'],
  ['sulfur', 'ruby', '透明与浓色', '看最深的阴影和最亮的边缘，颜色在哪里变得最浓？'],
  ['valley', 'geese', '水边的距离', '从河岸向远方看，找出让视线停下来的第一件东西。'],
  ['sax', 'honey', '把花叶连起来', '标本的细茎和织物的卷枝，都串起了一连串小形状。'],
  ['silver', 'galena', '银灰色的轮廓', '同样是银灰，一边更像树梢，一边更像建筑。'],
  ['ikat', 'deer', '横线与分段', '看布面的条带和印笼的分隔线如何切开图形。'],
  ['butterflyBox', 'beauty', '图案和表面', '一边是硬质的盒面，一边是衣料的褶皱。边缘怎样改变图案？'],
];
const featured = [
  [
    'wave',
    '浪尖下面，还有一座山',
    '先看卷起来的巨浪。沿着它的弧线往下走，几条船之间，露出一个白色的三角。那是远处的富士山。',
    '看看蝶翼上的蓝',
  ],
  [
    'wheat',
    '麦田里，风往哪儿吹？',
    '从金黄色的麦田向上看。山脊、云团和柏树都在转弯，画家用一笔笔短线，把看不见的风留在了画里。',
    '看看螺壳里的旋涡',
  ],
  [
    'heron',
    '白鹭是怎么显出来的？',
    '先看鸟背和芦苇交接的地方。芦叶在这里停住了，鸟背的白就显出来了。',
    '找找衣摆上的白鹭',
  ],
  [
    'bird',
    '你看见了几只眼睛？',
    '先找到孔雀真正的眼睛，再去数尾羽上的圆斑。那些圆斑里也有明暗不同的几层颜色。',
    '看看蝶翅上的眼斑',
  ],
  [
    'lilies',
    '没有岸，怎么看出是水？',
    '这片水占满了画面。沿着几片浮叶之间的蓝紫色走一趟，看看哪里像水面，哪里又像倒影。',
    '去看画鱼的人怎样画水',
  ],
  [
    'fuji',
    '富士山占了多少天空？',
    '把视线从山顶放到左下方。那道缓坡走得很远。周围的短云纹，让山的轮廓显得更完整。',
    '把山和一块铜放在一起',
  ],
  [
    'pitcher',
    '窗户里的光落在哪里？',
    '左侧的窗户只开了一点。看头巾上的白，顺着它往下走，到了肩头就变成了蓝灰。',
    '和亮着的台灯对照',
  ],
  [
    'maple',
    '一片叶有几个尖角？',
    '先沿着叶缘数一圈，再看几片叶子之间漏出的白。你能在空白里找到相似的尖角吗？',
    '看看织物上的枝叶',
  ],
];

const shorts = {
  wave: '葛饰北斋把富士山放在船与浪之间。这张木版画出自《富岳三十六景》。近处白浪翻起的形状，和远处的雪顶相互呼应。',
  fuji: '同样画富士山，北斋这次让山体占据大片画面。山顶的细线、斜坡上的色块与横向的云，给了这幅木版画不同的方向。',
  morpho:
    '这是欢乐女神闪蝶的一件馆藏标本。蓝色翅面上有一束束从翅根向外散开的暗线。放大看，蓝色被它们分成了许多小块。',
  bird: '这是蓝孔雀的馆藏影像。头顶短短的冠羽和长尾上的眼状斑纹，分别把视线带向了两个方向。',
  fern: '这张标本纸上保存的是铁线蕨。沿细轴展开的小叶，外缘像一把把小扇子。看叶片之间留下的空隙，也能读出分枝的走向。',
  copper: '这是一件自然铜标本。照片里可以同时看到整块起伏的外轮廓，以及表面被光照亮的许多小平面。',
  lilies:
    '莫奈把睡莲、水与倒影画在同一片画布上。画面没有清楚的地平线，几片靠近的浮叶成了判断水面位置的线索。',
  shell: '这是鹦鹉螺的壳体剖面。从中心向外，一格格螺室围着同一个中心展开，越往外越宽。',
  lamp: '这盏水仙花台灯出自蒂芙尼工作室。铅条既连接了玻璃，也勾出了花瓣和叶片的轮廓。',
  thief:
    '威廉·莫里斯设计的《草莓小偷》把鸟、果实与藤蔓排成一片连续的图案。这件藏品是约 1936 年印制的棉布，标注的年代指这块布的印制时间。',
  flying: '这是飞鱼的馆藏翻模。展开的鳍保留了身体两侧的轮廓，可以从模型上比较它们与躯干的比例。',
  ruby: '馆藏记录把这件红宝石归入刚玉。光照在晶体的不同部位，同一块红色里能看到很不一样的深浅。',
  maple: '这张鸡爪槭标本留下了叶片、叶柄和枝条。沿叶柄走到叶片中央，就能看见向外分开的几道叶脉。',
  wheat: '梵高把这片麦田画成一层层弯曲的色带。高高的柏树横跨麦田、远山和云层，给起伏的横线添了一道竖线。',
  blueIris:
    '这件布面油画里，花朵集中在画面上方，花瓶和桌面稳住了下面的重量。梵高让一朵朵鸢尾沿不同的方向展开。',
  silk: '深色的夏衣上，芦苇与白鹭组成一幅小景。衣料的透薄、染出的轮廓和绣线的起伏，给这片景物添了好几层质感。',
  pond: '这件明代绢画用墨和浅色画出鱼群。鱼的大小与游向各不相同，前后遮挡让人感觉到水中的距离。',
  ink: '林良在绢上用墨画孔雀和竹石。抽掉了鲜明的羽色，尾羽仍能靠墨色浓淡和细长的线条被认出来。',
  pin: '这件清代头饰的材料里有翠羽、金属和玻璃珠。最醒目的蓝色被一道道细小的金色边线分开。',
  eye: '这件雄性美眼蛱蝶标本来自菲律宾。橙色翅面上有两组大小不同的圆斑，后翅上的一对尤其显眼。',
  irisPlate: '这幅鸢尾图版采用蚀刻和手工着色。清晰的外轮廓划分出每一片花瓣，颜色在轮廓里慢慢变化。',
  lion: '亨利·卢梭把高高低低的叶片排在画面前方。大片天空显得很亮，藏在草木间的动物需要多看一会儿才能发现。',
  atlas: '这是一件干制甲虫标本。头部突出的角构成了最有辨识度的剪影，角之间的空白也勾出了一组线条。',
  dance: '德加画的是舞蹈课上的一刻。教室里各处都有白裙，地板线和人物之间的空隙让目光在房间里移动。',
  glass: '这扇彩窗用铅条拼接不同形状的玻璃。铅条构成中间的风景，也围出一层层边框。',
  sand: '沙钱海胆是棘皮动物。这件扁平的标本上，有一组从中心向外伸展、看起来像五瓣花的浅纹。',
  cloud: '这张罗杰·芬顿的风景照片采用盐纸印相。浓云与地面之间有一道远景，画面用深浅不同的灰来区分距离。',
  murex: '骨螺的壳缘有成排突起。顺着螺旋生长的弧面和向外伸出的尖刺，形成两种很不一样的轮廓。',
  dragon: '威廉·莫里斯把孔雀和龙编排进一块羊毛织物。相向的动物轮廓与周围的枝叶一起构成连续图案。',
  ginkgo: '这张植物标本纸保留了几枚扇形的银杏叶。从狭长的叶柄到展开的叶缘，线条向不同方向散开。',
  moonBamboo: '这是朝鲜王朝时期的绢本水墨画。竹叶的深色和月亮的浅色相遇，几笔细线就足以把远近区分开。',
  lotus: '这张苏州木版画用套色和拱花表现花鸟。大面积的花瓣之间，藏着一只小得多的鸟。',
  moon: '这件白瓷罐来自朝鲜王朝。饱满的器身接近一轮满月，轮廓两侧细小的差别也很容易看出来。',
  screen: '渡边始兴把花丛画在金地屏风上。花和叶聚成几组，中间露出的金色把它们隔开。',
  chinaRose: '这件月季标本保存了枝条和叶片。主枝的走向很清楚，从侧枝到小叶还可以看到更细的分叉。',
  heron: '歌川广重在这幅木版画中把白鹭放进密集的芦苇。线条在鸟背旁突然停下，显出一段干净的白。',
  hat: '这是梵高 1887 年画的自画像。画帽檐、脸部和背景时，短笔触沿着不同的方向铺开。',
  turquoise: '这件伊朗青釉碗采用石英质胎和釉下绘饰。碗口和碗壁的弧度让同一种青色显出不同深浅。',
  pitcher: '维米尔把提水壶的女子画在窗边。光从左侧照进来，头巾、衣袖和水壶各接住了一部分。',
  bridge: '歌川广重画下了雪中的太鼓桥。桥的弧线将雪地和水面隔开，几处留白连成了积雪。',
  smithsonite: '这件菱锌矿标本有许多挨在一起的浅绿色圆形突起。它们之间的缝隙勾出了表面的高低。',
  monstera: '这张龟背竹标本展示了叶片上的孔洞和裂口。深浅不同的叶面被标本纸的白色切分开来。',
  blueVase: '这件青花方瓶以釉下钴蓝装饰瓷胎。棱线把瓶身分成几面，树石和枝条也随器形转折。',
  grove: '卡尔顿·沃特金斯用玻璃底片和蛋白印相留下这处水岸。圆形取景里，深色的树干又围出一重边界。',
  insects: '这页昆虫习作用水彩和不透明水彩绘成。每只昆虫都保留了清楚的轮廓，彼此之间留有空隙。',
  ginger: '这张姜的标本保存的是地上枝叶。狭长的叶片沿着茎展开，叶尖在纸面上标出了不同方向。',
  cup: '这件 1607 年的荷兰杯把天然鹦鹉螺壳和鎏金银装在一起。贝壳本身的弧度成了杯身的一部分。',
  roses: '梵高把成团的玫瑰画在绿色枝叶之间。花瓣边缘的深浅变化，让许多相近的浅色分出了前后。',
  fishScroll: '八大山人的《鱼石图》是一件纸本水墨手卷。长长的画面里，鱼与石之间留下的空处比墨迹更广。',
  calcite: '这件方解石标本有几组朝向不同的平面。光落在相邻的面上，原本相似的白色就显出了层次。',
  melon: '这件高丽青瓷注子把瓜的形状变成壶身。纵向的起伏从上到下延续，壶嘴与把手分别从两侧伸出。',
  beetle: '这是一件针插保存的绿虎甲标本。两侧鞘翅的绿色之间分布着细小的浅色斑点。',
  grape: '蒂芙尼工作室把葡萄和叶子做成了玻璃灯罩。一颗颗圆形果实被不规则的叶缘围在一起。',
  bamboo: '吴炳把竹叶和小虫画在团扇的绢面上。细长的枝叶穿过圆形画幅，虫子的轮廓藏在线条交会处。',
  sunflowers:
    '这幅 1887 年的《向日葵》里，梵高用方向各异的短笔触画出翻卷的花瓣。花瓣外的蓝色也跟着轮廓转弯。',
  sulfur: '这块自然硫标本以明亮的黄绿色为主。细小的暗点和表面的起伏，让亮色有了深浅变化。',
  valley: '这张罗杰·芬顿的照片摄于 1859 年。河谷里的水面和远山用一层层灰色拉开了距离。',
  spring: '髡残在这幅纸本水墨设色画里描绘春景。近处的树木和远处的山脊，墨色一层比一层淡。',
  paua: '这件虹鲍贝壳上能看到蓝绿相间的色带。弧形的生长线和表面的光泽叠在一起。',
  seaJar: '这件日本瓷水指用釉下青花和蓝釉表现贝壳与水藻。器身的白底也成了水景的一部分。',
  egrets: '这件朝鲜王朝的绢画把白鹭安排在荷花之间。鸟颈和荷梗都很细长，又有各自的弯曲方向。',
  sax: '这张虎耳草标本同时保存了花序和叶片。细长的花茎在标本纸上拉开了花和叶的距离。',
  bowl: '这件日本江户时代的瓷碗兼用青花、釉上彩和描金。花枝与龙蝶纹样沿器壁展开。',
  porcelain: '这件朝鲜王朝白瓷壶用釉下青花画出花鸟。壶肩向里收，枝条也随着器壁转了过去。',
  scallop: '这枚冰岛扇贝壳有一组自壳顶向外放射的线条。壳面越宽，相邻线条之间的空隙也越大。',
  silver: '这件自然银标本的边缘向外分出许多小枝。亮面和阴影连成了一道不规则的剪影。',
  wind: '普明把风中的竹子画在绢本立轴上。许多叶尖朝着相近的方向，风便有了可见的痕迹。',
  geese: '钱选的这件纸本设色画描绘王羲之观鹅。亭中的人望向水面，人的目光把相隔的两处景物连了起来。',
  horse: '这是一件干制海马标本。背脊弯曲的线条一路延伸，到了尾端卷成了更小的弧。',
  fishGold: '法贝热用黄玉、钻石和黄金做出一尾小鱼。通透的鱼身上，眼睛成了格外醒目的一点。',
  carpet: '这块来自伊斯法罕的地毯使用了棉、丝和金属线。中央纹样与边饰各有一套重复的次序。',
  glaze: '这只伊朗陶碗在黑色化妆土上刻出纹饰，再覆以绿松石色釉。碗内的分格从中心向外展开。',
  ikat: '这件来自菲律宾棉兰老岛的织物以麻线平纹织成。宽窄不同的色带在布面上反复出现。',
  pine: '这张意大利伞松标本保存了成束的针叶。靠近枝条的地方聚得很紧，到了末端逐渐散开。',
  phoenix: '这件北宋青白釉瓷壶把凤首融入器形。沿着壶颈向上看，器物的线条逐渐勾出鸟的形象。',
  honey: '这件亚麻印花织物采用莫里斯设计的忍冬花纹样。弯曲的茎在花与花之间穿行，接起了下一组图案。',
  butterflyBox:
    '这件日本瓷盒以釉下青花装饰。盒面的棱角把可见的图案分成几部分，在一个角度里只能看到其中几面。',
  galena: '方铅矿标本呈银灰色。相邻的平面相遇时，留下了许多近乎笔直的棱线。',
  deer: '这件日本印笼采用金漆和螺钿装饰。几条横向的缝把器物分成数段，鹿的轮廓穿过分界线。',
  beauty: '这件日本江户时代的纸本立轴以水墨、设色和金彩画出人物。衣摆的长弧线牵着画面的重心。',
};
const related = (k) => allLinks.find(([l, r]) => l === k || r === k);
function favorite(k, small = false) {
  const on = !!saved.favorites[k];
  return btn(
    'pinItem',
    small ? '' : on ? '已收藏' : '收藏',
    on ? 'check' : 'book',
    k,
    small ? 'icon saveOne' : 'plain saveOne',
    `title="${on ? '取消收藏' : '收藏'}" aria-pressed="${on}" aria-label="${on ? '取消收藏' : '收藏'}${DB[k].title}"`
  );
}
function exhibitionBar(pair = false, start = '') {
  const modes = [
    ['solo', '看一件'],
    ['duet', '对照看'],
    ['depart', '自由探索'],
  ];
  const activeTab = start ? 2 : pair ? 1 : 0;
  const number = start ? departureIds.indexOf(start) : issue;
  const total = start ? departureIds.length : issues.length;
  const prev = pair ? 'prev' : start ? 'stepDeparture' : 'soloPrev';
  const next = pair ? 'next' : start ? 'stepDeparture' : 'soloNext';
  return `<div class="visitBar"><div class="modesExplore">${modes.map(([act, label], i) => btn(act, label, '', i === 2 ? start || 'shell' : '', 'editionTab', `aria-pressed="${activeTab === i}"`)).join('')}</div>
 <div class="cycle"><i>${u2(number + 1)} / ${u2(total)}</i>${ib(prev, pair ? '上一组' : '上一件', 'left', start ? '-1' : '', 'round') + ib(next, pair ? '下一组' : '下一件', 'right', start ? '1' : '', 'round')}</div></div>`;
}
function customBar() {
  return `<div class="visitBar"><div>${btn('go', '返回百科', 'left', 'catalog', 'plain')}</div><div class="inline">${matchPair ? btn('moreContext', matchPair.local ? '看展览取景' : '看取色局部', 'fit', '', 'plain') : ''}${btn('duet', '回到主题展', 'right', '', 'plain')}</div></div>`;
}
function itemImage(k) {
  const d = DB[k],
    hit = custom && matchPair?.[k],
    close = hit && matchPair.local ? hit.fr : k === 'silk' && !custom ? [0.5, 0.5, 1] : d.fr;
  const color = hit
    ? `<div class="selectedHex"><span style="background:${hit.hex}"></span><code>${hit.hex}</code>　${matchPair.local ? '取色局部' : '展览取景'}</div>`
    : '';
  return `<figure>${frame(k, close, 'read')}<figcaption>${btn('read', d.title, '', k, 'objectName')}<span>${d.sub}</span>${ib('zoom', '放大与取色 · ' + d.title, 'zoom', k)}${favorite(k, true)}</figcaption>${color}</figure>`;
}
function showOne() {
  const [k, h, t, invite] = featured[issue],
    d = DB[k],
    other = DB[issues[issue].ids[1]];
  markSeen(k);
  document.title = h + ' · 观物';
  main.innerHTML =
    exhibitionBar() +
    `<div class="oneLook">
 <figure><button class="whole" data-act="read" data-id="${k}" aria-label="读《${d.title}》的藏品百科"><img src="${d.src}" alt="${d.title}"></button>
 <figcaption>${btn('read', d.title, '', k, 'objectName')}<span>${d.sub}</span>${btn('zoom', '放大', 'zoom', k, 'plain')}</figcaption></figure>
 <section><h1>${h}</h1><p>${t}</p>
 <div class="shortActions">${btn('read', '读藏品百科', 'right', k, 'action') + favorite(k)}</div>
 <button class="sideLook" data-act="duet"><img alt="" src="${other.thumb}"><div><small>对照看　·　${other.title}</small><strong>${invite}</strong></div>${icon('right')}</button></section></div>${returnInvitation()}${departureStrip()}`;
}
function singleStep(n) {
  issue = (issue + n + issues.length) % issues.length;
  showPage('discover');
}
function favoriteMemo(k) {
  const note = allNotes().find((n) => n.pin === k && n.text);
  return note
    ? btn('seeNote', esc(note.text), '', note.id, 'memoLine')
    : btn('writeEntry', '记一笔', 'note', k, 'plain');
}
function entryCard(k, mode = 'catalog') {
  const d = DB[k];
  return `<article class="entryCard">
 <button class="cardThumb" data-act="${mode === 'picker' ? 'placeEntry' : 'read'}" data-id="${k}" aria-label="${mode === 'picker' ? '放入拼贴' : '阅读'}${d.title}"><img loading="lazy" alt="${d.title}" src="${d.thumb}"></button>
 <div class="cardFoot"><div>${btn(mode === 'picker' ? 'placeEntry' : 'read', d.title, '', k, 'objectName')}<small>${d.sub}</small></div>
 ${mode === 'picker' ? '' : favorite(k, true)}</div>
 ${mode === 'catalog' ? btn('pick', '对照', 'plus', k, 'plain') : mode === 'favorites' ? favoriteMemo(k) : ''}</article>`;
}
function specialistResults(more) {
  return `<div class="specialRecords">${more.map(([id, name, latin, num, fam, museum]) => `<a target="_blank" rel="noopener" href="${museumHref}?id=${encodeURIComponent(id)}"><strong>${esc(name)}</strong><i>${esc(latin)}</i><span>${esc(fam)} · ${esc(museum)} · ${esc(num)} ↗</span></a>`).join('')}</div>`;
}
function drawCatalog() {
  const keys = matches(),
    words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const more =
    words.length && ['全部', '动物'].includes(filter)
      ? specialistFiles.filter((row) =>
          words.every((v) => [...row, '蝴蝶'].join(' ').toLowerCase().includes(v))
        )
      : [];
  const found = keys.length || more.length;
  $('#total').textContent =
    keys.length + ' 件' + (more.length ? '，另有 ' + more.length + ' 份蝴蝶档案' : '');
  $('#grid').innerHTML = found
    ? keys.map((k) => entryCard(k)).join('')
    : `<div class="emptySearch"><h2>没有找到这件藏品</h2>${btn('resetCatalog', '查看全部', 'left', '', 'plain')}</div>`;
  $('#extra').innerHTML = more.length
    ? '<h2>相关蝴蝶标本</h2><p class="muted">点开标本可查阅采集记录、原图和使用许可。</p>' +
      specialistResults(more)
    : '';
  shelf();
}
function showCatalog() {
  document.title = '藏品百科 · 观物';
  main.innerHTML = `<div class="catalogHead"><h1>藏品百科</h1><label class="search">${icon('zoom')}<input id="query" type="search" placeholder="名称、作者、学名或馆藏号" value="${esc(query)}" aria-label="搜索藏品百科"></label></div>
 <div class="catRow"><div class="catList">${categories.map((c) => btn('filter', c, '', c, 'catButton', `aria-pressed="${filter === c}"`)).join('')}</div><div id="total" aria-live="polite"></div></div>
 <div class="catalogTips"><span>点图读百科，也可以选两件对照。 ${btn('shuffle', '随机对照', 'shuffle', '', 'plain')}</span>${filter === '动物' ? link(museumHref, '蝴蝶标本档案 ↗') : ''}</div>
 <div class="entryGrid" id="grid"></div><div id="extra"></div><div class="inline">${btn('rights', '图像来源与许可', 'arrow', '', 'plain')}</div><div id="shelf" hidden></div>`;
  $('#query').oninput = (e) => {
    query = e.target.value;
    storeRoute(true);
    drawCatalog();
  };
  drawCatalog();
}
function readEntry() {
  const k = readingKey,
    d = DB[k],
    s = d.archive || {},
    natural = ['植物', '动物'].includes(d.cat);
  const who = natural
    ? '学名'
    : d.cat === '矿物'
      ? '馆方名称'
      : d.cat === '工艺'
        ? '制作信息'
        : d.cat === '织物'
          ? '设计或产地'
          : '创作信息';
  const lines = [
    [who, d.sub],
    ['科 · 属', [s.familyZh, s.genus].filter(Boolean).join(' · ')],
    ['采集地', s.locality],
    ['性别', s.sex],
    ['年代', d.year],
    [d.cat === '矿物' || natural ? '藏品类型' : '材料与技法', d.material],
    ['收藏机构', d.origin],
    ['馆藏号', d.number],
  ];
  const [u, v, label, reason] = related(k),
    other = k === u ? v : u;
  markSeen(k);
  document.title = d.title + ' · 藏品百科 · 观物';
  main.innerHTML = `<div class="entryNav"><div>${btn('go', '藏品百科', 'left', 'catalog', 'plain')}<span>/</span>${btn('entryCategory', d.cat, '', d.cat, 'plain')}</div><div>${btn('stepRead', '上一篇', 'left', '-1', 'plain') + btn('stepRead', '下一篇', 'right', '1', 'plain')}</div></div>
 <div class="reader"><figure><button class="whole" data-act="zoom" data-id="${k}" aria-label="放大《${d.title}》与取色"><img src="${d.src}" alt="${d.title}"></button><figcaption>${btn('zoom', '放大与取色', 'zoom', k, 'plain')}${btn('createFrom', '用它创作', 'arrow', k, 'plain')}</figcaption></figure>
 <article><h1>${d.title}</h1>
 ${shorts[k] ? `<p class="entryIntro">${shorts[k]}</p>` : ''}
 <dl>${lines
   .filter((x) => x[1])
   .map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`)
   .join('')}</dl>
 <details class="recordSource"><summary>原题、来源与图像许可 · CC0</summary><p>${esc(d.sourceTitle)}</p><p>${esc(d.credit)}</p><div class="inline">${link(d.url, '馆方记录 ↗') + link(d.original, '原始图像 ↗') + link(d.proof, '影像标识 ↗') + link(d.policy, '开放说明 ↗') + link(d.licenseURL, d.license + ' ↗')}</div></details>
 <section class="closeRead"><h2>看哪里</h2><p>${visitNote(k)}</p></section>
 <div class="shortActions">${favorite(k)}${btn('writeEntry', '记一笔', 'note', k, 'plain')}${d.hall ? `<a href="${museumHref}?id=${d.hall}" target="_blank" rel="noopener">标本档案 ↗</a><a href="butterflies.html#gallery?id=${d.hall}" target="_blank" rel="noopener">看标本展厅 ↗</a>` : ''}</div>${entryDeparture(k)}</article></div>
 <section class="cross"><button data-act="read" data-id="${other}"><img src="${DB[other].thumb}" alt="${DB[other].title}"></button><div><small>关联藏品　/　${DB[other].title}</small><h2>${label}</h2><p>${reason}</p></div><div class="crossActions">${btn('entryDuet', '并排看', 'right', other, 'action line') + btn('read', '读它的百科', '', other, 'plain')}</div></section>`;
}
const basketKey = 'butterfly-museum-specimen-basket-v1';
function basketSize() {
  const records = readCache(basketKey);
  return Array.isArray(records) ? records.length : 0;
}
function notebookInfo() {
  const count = basketSize();
  return `<div class="personalHint"><span>仅存于本机浏览器。JSON 可归档，暂不能导入。</span>
 ${count ? `<a href="${museumHref}?basket=1" target="_blank" rel="noopener">管理标本收藏<span id="basketSize"> · ${count}</span> ↗</a>` : ''}</div>`;
}
addEventListener('storage', (event) => {
  if (!saved || !$('.personalHint') || (event.key !== basketKey && event.key !== null)) return;
  if (view === 'favorites') showFavorites();
  else if (view === 'records' || view === 'works') renderShelfPage();
});
function galleryFavorites() {
  const list = readCache(basketKey);
  if (!Array.isArray(list) || !list.length) return '';
  const entries = new Map(specialistFiles.map((row) => [row[0], row]));
  for (const d of Object.values(DB)) {
    if (d.hall) entries.set(d.hall, [d.hall, d.title, d.sub, d.number, d.archive.familyZh, d.origin]);
  }
  const rows = list.map((r) => entries.get(r?.id)).filter(Boolean);
  return rows.length
    ? `<section class="basketLinks"><h2>收藏的蝴蝶标本</h2>${specialistResults(rows)}</section>`
    : '';
}
function showFavorites() {
  const pinned = favoriteKeys(),
    gallery = galleryFavorites();
  document.title = '我的手帐 · 观物';
  const shelf = pinned.length
    ? `<div class="entryGrid">${pinned.map((k) => entryCard(k, 'favorites')).join('')}</div>`
    : '';
  main.innerHTML =
    libraryNav('favorites') +
    notebookInfo() +
    (shelf || gallery
      ? shelf + gallery
      : `<div class="emptyPocket"><h2>把想再看的藏品留在这里</h2><p>在百科里点收藏，就能从这里找回它。</p>${btn('go', '逛藏品百科', 'right', 'catalog', 'action')}</div>`);
}
function showCreate() {
  document.title = '创作室 · 观物';
  main.innerHTML = `<div class="catalogHead"><h1>创作室</h1><div class="inline">${btn('go', '我的作品', 'book', 'works', 'plain')}${work().layers.length ? btn('go', '继续拼贴', 'right', 'board', 'plain') : ''}${btn('blankDesk', '新建拼贴', 'plus', '', 'action')}</div></div>
 <div class="introCreate">点开一件示范，换成自己的素材，或复制整件再改。</div>
 <div class="studioIndex">${methodsList
   .map((id) => {
     const m = methods[id];
     return `<button data-act="openStudy" data-id="${id}">${previewCanvas(m.title)}<span><strong>${m.title}</strong>　${m.name} ${icon('right')}</span></button>`;
   })
   .join('')}</div>${studioExercises()}`;
  $$('.studioIndex canvas').forEach((c, i) => renderProof(c, template(methodsList[i]), true));
}
Object.assign(actions, {
  visit: (view) => {
    if (view === 'favorites') view = recentShelf();
    if (view === 'catalog') {
      filter = '全部';
      query = '';
    }
    if (view === 'discover') custom = null;
    showPage(view);
  },
  solo: () => {
    custom = null;
    notesOpen = false;
    showPage('discover');
  },
  duet: () => {
    custom = null;
    matchPair = null;
    notesOpen = false;
    showPage('show');
  },
  soloNext: () => singleStep(1),
  soloPrev: () => singleStep(-1),
  read: (k) => {
    readingKey = k;
    showPage('entry');
  },
  stepRead: (n) => {
    let group = matches();
    if (!group.includes(readingKey) || group.length < 2) group = ids;
    actions.read(group[(group.indexOf(readingKey) + Number(n) + group.length) % group.length]);
  },
  entryCategory: (cat) => {
    filter = cat;
    query = '';
    showPage('catalog');
  },
  entryDuet: (k) => {
    const pair = issues.findIndex((s) => s.ids.includes(k) && s.ids.includes(readingKey));
    if (pair >= 0) {
      issue = pair;
      actions.duet();
    } else compareTwo(readingKey, k);
  },
  writeEntry: (k) =>
    noteDialog(
      {
        k,
        title: DB[k].title,
        question: visitNote(k),
        rect: full,
        ...(saved.favorites[k] ? { pin: k } : {}),
      },
      () => {
        if (view === 'favorites') showFavorites();
      }
    ),
  pinReason: (k) => {
    $('#live').textContent = '';
    if (view === 'explore' && exploration.detail) recordDetail(k);
    else actions.writeEntry(k);
  },
  createFrom: (k) => launchStudio(k, methodFor(k) || 'frame', null),
  pinItem: (k, el) => {
    const on = !saved.favorites[k];
    saved.favorites[k] = on ? Date.now() : 0;
    save();
    if (view === 'favorites') showFavorites();
    else paintFavorite(el, k);
    if (!persistOK || !on) return toast(!persistOK ? '当前只能临时保存' : '已取消收藏');
    clearTimeout(toastId);
    const live = $('#live');
    live.innerHTML = '已收藏到手帐　' + btn('pinReason', '写下原因', 'note', k, 'plain');
    toastId = setTimeout(() => {
      live.textContent = '';
    }, 5000);
  },
  blankDesk: () => {
    if (!work().layers.length && workId === 'first') showPage('board');
    else actions.workNew();
  },
  chooseBoardItem: () => {
    modal(
      '添加图片',
      `<label class="search">${icon('zoom')}<input type="search" id="deskQuery" placeholder="搜索藏品"></label><div class="entryGrid" id="itemPicker"></div>`
    );
    const draw = () => {
      $('#itemPicker').innerHTML =
        ids
          .filter((k) => indexText[k].includes($('#deskQuery').value.toLowerCase().trim()))
          .map((k) => entryCard(k, 'picker'))
          .join('') || '暂时没有找到';
    };
    $('#deskQuery').oninput = draw;
    draw();
  },
  placeEntry: async (k, el) => {
    await ready(k);
    if (el.isConnected && popup.open) {
      popup.close();
      addPiece(photo(k, full));
      loadPieces();
    }
  },
});

for (const [k, r] of Object.entries(DB))
  indexText[k] +=
    ' ' +
    [shorts[k], r.hall ? ['蝴蝶', r.hall, ...Object.values(r.archive)].join(' ') : '']
      .join(' ')
      .toLowerCase();

# 观物 · On Looking

[打开观物](https://alfro6ull.github.io/on-looking/) · [调色板](https://alfro6ull.github.io/on-looking/#palettes) · [我的收藏](https://alfro6ull.github.io/on-looking/#favorites)

首页把 900 件藏品排在一起。第一排有《神奈川冲浪里》、欢乐女神闪蝶、月季标本和玻璃花瓶。点图或名称先看资料，点色条直接看配色。

网格、复古展厅和自然手账共用类别筛选和搜索结果。蝴蝶与其他动物一起收在「动物」里。比如选[动物](https://alfro6ull.github.io/on-looking/#catalog?type=动物)，再搜「蛱蝶科」，就可以只在这批藏品里翻看。可以搜题名、作者、中文名、学名、科名、馆藏号或类别，多个词用空格隔开。搜「蝴蝶」也能找到《蝶纹方盒》，搜「蝴蝶标本」能找到 377 件标本。清空搜索会保留当前类别。选「全部」可取消类别限制。

馆藏包括动物 445 件、绘画 100 件、工艺 85 件、织物 78 件、摄影 72 件、植物与矿物各 60 件。同一件藏品的多张照片合在一条记录里，取色和笔记保留各自的照片来源。

[新收录的 445 件](https://alfro6ull.github.io/on-looking/#catalog?q=新收录)均按图像的 CC0 标记收录。克利夫兰艺术博物馆提供绘画 73 件、工艺 67 件、织物 73 件、摄影 69 件。史密森学会国家自然历史博物馆提供植物 52 件、矿物 53 件、动物 58 件。

### 藏品详情

- [资料](https://alfro6ull.github.io/on-looking/#study?id=cma165186)里能查馆藏信息、图像出处和逐张许可。
- [笔记](https://alfro6ull.github.io/on-looking/#study?id=cma165186&tab=notes)里可以直接写下发现，也能回看这件藏品的历史笔记。无需先收藏。草稿会在本次页面内按照片暂存，刷新或离开网站前请点「保存笔记」。
- [配色](https://alfro6ull.github.io/on-looking/#study?id=cma165186&tab=colors)默认从原图自动取色，也可以指定 1 到 8 色。点色块查看位置和比例，点色值复制。点「锁定此色」保留喜欢的颜色，也可在照片上直接点取。其余颜色由算法补齐。右上角的「三色搭配」可以比较原图和各类风格，切回来仍保留选色。898 件有站内图像的藏品都支持取色，另外两件只显示资料和笔记。
- 「找配色」会带入正在浏览的类别和搜索词，还能叠加颜色和灵感条件。例如，先看[海蓝宝石](https://alfro6ull.github.io/on-looking/#study?id=si1105408)的蓝，再选一幅画或一件织物的配色。点调色板里的藏品名，可以回到取色的照片和位置。
- [搭配颜色](https://alfro6ull.github.io/on-looking/#palettes)用于组合已选颜色。可以从其他藏品加入单色或整套颜色，调整比例与顺序，点来源回看取样位置。
- [我的](https://alfro6ull.github.io/on-looking/#favorites)展示保存的配色、藏品书签和笔记。点原图取色的配色名回看这组取色。点「用这套配色」把已保存的颜色载入搭配页面，调整后可以另存一份或更新原配色。
- 每条标本记录都保留原始编号和出处。只对已核实的名称显示中文名。点[柑橘凤蝶](https://alfro6ull.github.io/on-looking/#study?id=papilio-xuthus-eo401045)可看首张照片，用图下的按钮切换照片。
- 打开[《神奈川冲浪里》](https://alfro6ull.github.io/on-looking/#study?id=wave)，点击「放大与取色」，框选局部或采集最多六个颜色。点「用最后一色找藏品」可以按近似颜色继续浏览。
- 个人记录仅保存在当前浏览器。在收藏页底部点「下载备份」可将笔记、书签和配色另存为 JSON，暂不支持导入。

### 颜色从哪里来

985 张图像都有可调整的原图色卡和 7 或 8 套三色搭配。

- **原图取色**先在选定的取色区按 OKLab 色差聚类，再从展示图中选取真实像素。算法综合样本数量、局部对比和已有颜色的覆盖范围，每次补一种颜色。自动模式在新增颜色带来的变化很小时停下。分享链接保留色数设置、锁定位置和当前查看的颜色。
- **取色区占比**把取色区内各组样本归给最接近的色块，估算每种颜色的占比。它只反映筛选后的取色区，受背景过滤和聚类精度影响。改变色数或取样点后会重新计算。
- **建议用量**将估算占比取 0.78 次幂，给每种颜色保留少量基础份额，再折算成合计 100% 的整数比例，让小面积点缀色也能在创作中显现。收藏和「复制含比例」使用这组建议。
- **三色搭配**沿用各方案自己的建议用量。「取自原图」包括手账三色和主体取色。另有 557 张图像在局部能找到差别足够大的配色，提供局部取色。手账页的原图五色仍采用固定取样点，其中 23 张蝴蝶照片采用指定取样点。
- **衍生方案**包括柔光、夜光、撞色、低饱和和浓郁复古。4,910 套用 OKLCH 规则调整明度、彩度或色相，部分会加入新色。另有 5 张照片的 15 套手调配色在 [inspiration.js](inspiration.js) 中逐套指定色值和比例。
- 混合多件藏品时，搭配页面将不同来源的份数折算为合计 100% 的比例。

### 图像来源与许可

[525 件 CC0 藏品的来源清单](looking/credits.csv)和[蝴蝶标本照片清单](credits.csv)独立维护。欢乐女神闪蝶与美眼蛱蝶已按档案标识合并。

- 清单保留馆藏号、原图、影像许可依据及原始下载文件的 SHA-256。清单中的 525 件展示图按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 收录。
- 蝴蝶档案有 465 张照片，其中 187 张 CC0、191 张 CC BY 4.0、84 张 CC BY-SA 4.0。另有 3 张受限图像分属 2 件标本，仅保留馆方链接。两件标本也可收藏和写文字笔记。
- 单件详情中展开「原题、来源与图像许可」即可查看相应记录和许可。取色搜索覆盖有站内图片的 898 件藏品。导出笔记画面时可另存署名和来源，请按每张图片的许可使用。部分中文短题、简介和观察提示由观物用 AI 辅助编写。
- [大都会艺术博物馆](https://www.metmuseum.org/policies/image-resources)依据开放政策和作品记录的 `isPublicDomain` 核对图像。[克利夫兰艺术博物馆](https://www.clevelandart.org/open-access)核对 `share_license_status`。
- [史密森学会](https://www.si.edu/openaccess/faq)核对具体影像的 `usage.access`。新收录的每件标本均保留影像标识与开放数据分卷链接。[通过 GBIF 找到的照片](https://www.gbif.org/faq?question=can-i-use-the-images-i-find-via-gbif-org)逐张核对 `media[].license`。

### 本地使用和校验

根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，访问 [本地首页](http://127.0.0.1:8000/)。取色与导出需要同源图像。也可运行 `python3 tools/pack-looking.py offline.html` 生成内嵌展厅、自然手账、全部藏品和色卡的单文件版。请在仓库外生成单文件。外部来源与页角图版出处需要联网访问。

更换图像前应复核影像许可并更新 `looking/catalog.js` 与 `looking/credits.csv`。在装有 Pillow 的环境中运行 `python3 tools/index-looking.py` 重建索引，加 `--check` 则只核对清单、图像及索引。离线核验以已存的授权信息为准。展厅直接读取 `data/catalog.js` 中的全套标本记录。更新标本后运行 `python3 tools/index-special.py` 核对照片清单和逐图许可、重建标本取色索引，加 `--check` 可只校验。

运行 `python3 tools/build-collection.py` 为已核准的非蝴蝶图像提取色卡和纹样特征。需要 Pillow、NumPy 和 OpenCV。加 `--check` 可以重新生成并比对数据，再逐个核对全馆原色取样点的展示图像素。蝴蝶仍由 `tools/build-palettes.py` 和 `tools/build-motifs.py` 维护。

图像更新后依次运行 `python3 tools/build-color-studies.py` 和 `python3 tools/build-picker.py`，生成主体与局部三色方案及原图取色样本。两者都支持 `--check`。运行 `node tools/check-picker.cjs` 可检查全馆 1 到 8 色的选取、锁色和比例。

安装 Python Playwright、Chromium 和 WebKit 后，可以在独立浏览器里检查展厅、收藏、取色、笔记和搭配。使用上面的本地服务运行以下命令。加 `--quick` 可以快速检查主要浏览流程。

```sh
python3 tools/check-looking.py --base http://127.0.0.1:8000/
python3 tools/check-looking.py --base http://127.0.0.1:8000/ --engine webkit --size 390x844
python3 tools/check-collection.py --base http://127.0.0.1:8000/
python3 tools/check-collection.py --base http://127.0.0.1:8000/ --engine webkit --width 390
```

## 早期入藏记录

[从枯叶蝶这面展墙开始](https://alfro6ull.github.io/on-looking/#gallery?id=kallima-inachus-ypm-ent-412777&hall=cabinet) · [在手账里看 88 蝶](https://alfro6ull.github.io/on-looking/#gallery?id=diaethria-anna-ypm-ent-818599&hall=journal) · [近观透明蝶](https://alfro6ull.github.io/on-looking/#study?id=greta-oto-ypm-ent-815301&photo=1&hall=cabinet)

2026 年 12 月 20 日新增 70 件标本，来自耶鲁大学皮博迪博物馆和 Naturalis 生物多样性中心。105 张馆方照片均逐图核对为 CC0。35 件各有两张照片，可在手账或近观中切换。25 张双面合图按一张计算，展墙和配色取其中一面，近观可查看完整照片并在两面自由取色。

在「全部藏品」或纹样工坊里搜「新入藏」可查看这一批，也可以搜「88蝶」「透明蝶」「枯叶蝶 雄性」或馆藏号。没有核实中文名的标本沿用学名。

## 找配色与试色

打开[绿鸟翼凤蝶的「薄雾」](https://alfro6ull.github.io/on-looking/#study?id=ornithoptera-priamus-nhmuk013603364&photo=1&hall=cabinet&palette=mist)，试着把实拍的「夜林」和艺术衍生的「薄雾」放到同一张书封上。前者让近黑色铺底，后者换成浅绿，还添了一点橘红。

1. 在顶部导航点「找配色」。自然意境、情绪与气质、艺术与设计风格、色彩特征可任意组合。试试「雨后苔林＋清冷＋新艺术运动＋低饱和」。同类选项满足一项即可，跨类条件须在同一张照片的同一套方案上同时满足。找不到时会列出相近方案，并标明差异。
2. 「配色用色」看成品中的颜色，包含创作加色。「按原色找」按图像色样的色系筛选，蝴蝶沿用已核对过的翅色。两种筛选可以叠加。结果按藏品整理，点卡片上的套数切换方案或照片，点图打开对应配色。也可以在结果里随机抽一套，或按颜色、明暗与建议用量找相似方案。
3. 在[蓝铜矿的配色方案](https://alfro6ull.github.io/on-looking/#study?id=si1154106&tab=colors&colors=schemes)中点不同的色条，可以比较原色和衍生色。点主色、辅色或点缀追溯来源，点 HEX 复制色值。近观时点照片自由取色，也可以聚焦照片后用方向键移动、按 Enter 取色。
4. 试色时可以切换植物插画、织物纹样和书籍封面，交换底色、图案和点缀。超过三色时默认试前三色，可下拉换色。色条按参与试色的颜色重新折算建议用量，示意图的图案面积固定，另存仍会保留全部色样。
5. 收藏按钮上的数字表示整张色卡的色数。想自己搭配时，可以加入单色或整套颜色。也可以先选两色，再从其他藏品借第三色。点「我的」里自选配色的名字可以重新打开保存的顺序与比例。

收藏保存在当前浏览器。换设备、换站点或清除网站数据后无法自动找回。在「更多」里点「复制分享链接」可以分享该照片和配色。在作品试色里复制的链接还包含场景、色值、来源、顺序和权重，不包含个人收藏或自定名称。跨设备分享请从公开网站复制链接。

## 纹样工坊

[自由组合](https://alfro6ull.github.io/on-looking/#loom) · [试试等高线](https://alfro6ull.github.io/on-looking/#loom?style=field)

在藏品详情点「制纹样」，会带入当前图像的颜色、轮廓和纹理。也可以从「作品试色」带入前三色，在工坊保留原来的形与纹。打开工坊后，试试把纤粉蝶的夜光配色、欢乐女神闪蝶背面的形和腹面七个眼斑放在一起。

- **取色**可用照片的八套配色、已收藏的一组颜色，或逐色调整。取前三色作为底色、图案和点缀，少于三色时自动补齐。
- **取形**控制轮廓、线段方向和斑块。**取纹**按另一张照片上的斑点大小、位置、间距组织节奏。三处都可以锁定，点「换一组」只更换未上锁的素材。
- 切换等高线、弧扇、曲带、剪影、纹章或边饰。试试旋转、变奏和重复密度。纹章单独成图，边饰沿长度方向循环，另外四种可以二维平铺。
- 「作品集」只保存在当前浏览器，支持更新、另存和撤销。从公开网站分享的链接可以在其他设备还原组合和锁定状态，不含作品名或其他收藏。
- 导出可编辑的 SVG 或长边 1200、2400、3600 像素的 PNG，可选透明底和循环单元。SVG 的 desc 与 PNG 的 iTXt Description 嵌有出处、许可及改动说明。部分发布平台会清除文件元数据，发布时可复制署名或下载 TXT 随附。

### 素材许可与处理

工坊按**每张照片**的许可筛选。默认只选 710 张 CC0 图像。允许需署名的 CC BY 4.0 后共 901 张，再允许 CC BY-SA 4.0 后共 985 张。目录中仅限浏览或非商业使用的 3 张外链图不参与生成。混合来源时，点「看出处」可查看每张照片的用途与署名。使用 BY-SA 素材时，工坊按 CC BY-SA 4.0 标记改编图案。调色仍保留原图来源，缩小范围时会先列出将替换的色位、形与纹。

轮廓由照片前景分割、局部人工描边与简化得到。绘画等平面作品提取明暗色块的边界。线条来自显著边缘和霍夫线段，斑纹来自局部颜色对比。低对比照片会标为「色样」，按取色点推算节奏。欢乐女神闪蝶腹面的眼斑为人工标注。线段、轮廓和斑纹仅供设计参考，不能当作精确的翅脉或生物学测量。等高线以周期距离场和行进方格法生成矢量路径，弧扇和曲带分别使用错位扇面与可旋转的四分之一圆弧。

## 取色方法

每张可用的展示图都有五个可定位的 sRGB 原色，全馆共 4,925 个。系统尽量避开标本底纸、标尺和阴影，通过 OKLab 聚类寻找代表性颜色，再选取实际像素。部分照片另行指定取样范围或点位，以保留小面积斑纹。绘画与织物会保留画面内的背景色。颜色受拍摄光线、处理方式和图像压缩影响，只作为创作参考。

985 张图各有 8 套方案，共 7,880 套。实拍组包括原生色、换主色、放大点缀，直接重排实采颜色和建议用量。艺术组保留低饱和、浓郁复古两种调色，另有柔光、夜光和撞色。新三种方案参考两处实拍色，第三色标为「创作加色」，没有照片取样点。四只蝶的五张照片有手调示例，其余由 OKLCH 色彩规则生成并映射至 sRGB。

配色用色和色彩特征由实际色值、明暗关系与建议用量计算。意境、情绪与风格由示例和规则归类，供创作联想。百分比是用色建议，不能用来推算翅面或预览图中的实际面积。完整署名和许可见各藏品记录。

## 馆藏与来源

展厅收录 898 件藏品的 985 张展示图，包括 375 件蝴蝶标本的 462 张照片与其他 523 件藏品的图像。以下按照片去重计数。[蝴蝶逐图清单](credits.csv) · [其他藏品及两件重叠标本的逐图清单](looking/credits.csv)

| 照片数 | 许可 |
| ---: | --- |
| 710 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 191 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 84 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

国立台湾博物馆的枯叶蝶与大白斑蝶仍为外链记录，保留原有使用限制。展厅中的同种标本来自耶鲁大学和 Naturalis，馆藏号与图像许可各自独立。复古画框的卷叶纹改编自 Martin Schongauer 的《Leaf Ornament》，约 1480–1490 年，美国国家美术馆 Rosenwald Collection 藏，馆藏号 1943.3.92。[框饰原作](https://www.nga.gov/artworks/3304-leaf-ornament) · [馆方图像政策](https://www.nga.gov/terms-and-notices)

可以切换到[复古展厅](https://alfro6ull.github.io/on-looking/#gallery?hall=cabinet)。电脑上每面展墙最多陈列三件藏品，手机上可逐件翻看。切换到[自然手账](https://alfro6ull.github.io/on-looking/#gallery?hall=journal)后，可继续查看同一件藏品。打开根网址时默认显示网格。

自然手账为每张藏品图像附上五枚从该图读取的 sRGB 色样。七种蝴蝶配有注明地区和来源的观察笔记，野外照片与历史图谱可逐图查看作者和许可。[页角植物图版出处](journal/botanical/index.html)

下载仓库后可直接用浏览器打开 `index.html` 进入藏品展厅。允许联网时可访问外部馆藏记录和许可原文。

## 维护色样

浏览不需要安装依赖。重新生成色样时，在装有 NumPy、Pillow 和 opencv-python-headless 的 Python 3 环境中运行 `python3 tools/build-palettes.py`，再用 `node tools/check-palettes.cjs` 检查旧版色样、取样坐标、衍生来源、色值、比例、标签与组合筛选。

- `tools/regions.json` 保存展示图上的归一化取景框，部分取景框也用于映射手账上的裁切图。
- `tools/wing-zones.json` 记录相对取景框的翅面选区，单位为百分比。两种框的坐标顺序都是左、上、右、下。
- `inspiration.js` 保存配色规则、手调示例和筛选词表。`prints.js` 提供三种试色图案。
- `journal/swatches.js` 存放构建结果，坐标原点为完整展示图的左上角。修改照片或裁切时需重新复核选区和手选点位。

## 维护纹样

新增照片须逐图核对来源与许可，使用 `credits.csv` 的 SHA-256 前 20 位作为照片键，按许可列入 `tools/approved-photos.json`。更换原图或许可后需重新审核。构建时会比对目录、许可依据、原图地址及署名资料，未列入清单的照片不能成为素材。

- `tools/motif-regions.json` 保存裁切、前景修正和手工轮廓。在同一 Python 环境中运行 `python3 tools/build-motifs.py` 生成 `data/motifs.js`。其中每条提取记录沿用对应原图许可，数字 0、1、2 依次代表 CC0 1.0、CC BY 4.0、CC BY-SA 4.0。完整来源见 [credits.csv](credits.csv)。
- `node tools/check-motifs.cjs` 核对逐图许可、限制图排除、色样来源、坐标、分享数据和六种构图。更新素材后还应在浏览器复核新轮廓、组合、平铺与导出。
- `motif-library.js` 负责素材与许可，`motif-patterns.js` 负责矢量图案，`motif-export.js` 写入署名，`atelier.js` 和 `atelier.css` 提供工坊界面。

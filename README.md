# 蝴蝶标本馆

从真实馆藏照片里找配色灵感。点画框放大照片，点展签查看标本资料、摄影署名、原始记录和图片许可。[进入展厅](https://alfro6ull.github.io/butterfly-specimen-museum/) · [看欢乐女神闪蝶的配色](https://alfro6ull.github.io/butterfly-specimen-museum/#study?id=morpho-didius-eo400046-dsp&photo=1&hall=cabinet) · [打开标本目录](https://alfro6ull.github.io/butterfly-specimen-museum/#book)

## 从一只蝴蝶开始

1. 在复古展厅或自然手账点「按翅色找」。筛选依据是照片中可见的翅色，一小块斑纹也可能命中。点照片看整套方案，点「＋」把单个颜色加入拼色。
2. 在「灵感配色」中切换原生色、低饱和、浓郁复古。点色条或主色、辅色、点缀可查看照片取样位置，点 HEX 复制色值。近观时还能直接点照片自由取色，或聚焦照片后用方向键移动、按 Enter 取色。
3. 「收藏整套」把当前配色存入配色夹。「自由拼色」可混用不同标本的色样，调整顺序和权重、命名、保存或带比例复制。点标本名回看颜色来自哪张照片。收藏篮单独保存标本。

配色夹和收藏篮保存在当前浏览器。换设备、换站点或清除网站数据后无法自动找回。近观地址可分享照片、配色风格与取样点，个人收藏不会随链接分享。

## 取色方法

每张展示图有五个可定位的 sRGB 原生色样。前三个组成配色，另两个可在「照片色样」展开。系统在标本区域内排除底纸、标尺和阴影等干扰，通过 OKLab 聚类寻找有代表性的颜色，再选取实际像素。部分照片另行指定翅面选区或点位，以保留面积较小的斑纹。颜色会受拍摄光线、处理方式和展示图压缩影响，不能作为活体翅色的标准测量值。

「低饱和」与「浓郁复古」由原生色在 OKLCH 空间调整后映射至 sRGB。百分比是设计时建议的用色比例，不能用来推算实际翅面面积。完整署名和许可见各标本记录。

## 馆藏与来源

展厅收录 305 件标本、357 张实拍照片。每张照片沿用来源记录标明的许可，展墙裁切和图像处理记录在对应展签中。[逐图出处与许可清单](credits.csv)

| 照片数 | 许可 |
| ---: | --- |
| 82 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 191 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 84 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

国立台湾博物馆的枯叶蝶与大白斑蝶另列在百科中，条目提供馆方链接和使用限制。复古画框的卷叶纹改编自 Martin Schongauer 的《Leaf Ornament》，约 1480–1490 年，美国国家美术馆 Rosenwald Collection 藏，馆藏号 1943.3.92。[框饰原作](https://www.nga.gov/artworks/3304-leaf-ornament) · [馆方图像政策](https://www.nga.gov/terms-and-notices)

首次打开时进入[复古展厅](https://alfro6ull.github.io/butterfly-specimen-museum/#gallery?hall=cabinet)。电脑上每面展墙最多陈列三件标本，手机上可逐件翻看。切换到[自然手账](https://alfro6ull.github.io/butterfly-specimen-museum/#gallery?hall=journal)后，可继续查看同一件标本。浏览器会记住上次选择的样式。

自然手账为每张标本照片附上五枚从该图读取的 sRGB 色样。七种蝴蝶配有注明地区和来源的观察笔记，野外照片与历史图谱可逐图查看作者和许可。[页角植物图版出处](journal/botanical/index.html)

下载仓库后可直接用浏览器打开 `index.html`。允许联网时可访问外部馆藏记录和许可原文。

## 维护色样

浏览不需要安装依赖。重新生成色样时，在装有 NumPy、Pillow 和 opencv-python-headless 的 Python 3 环境中运行 `python3 tools/build-palettes.py`，再用 `node tools/check-palettes.cjs` 检查取样坐标、色值、风格与比例。

- `tools/regions.json` 保存展示图上的归一化取景框，部分取景框也用于映射手账上的裁切图。
- `tools/wing-zones.json` 记录相对取景框的翅面选区，单位为百分比。两种框的坐标顺序都是左、上、右、下。
- `journal/swatches.js` 存放构建结果，坐标原点为完整展示图的左上角。修改照片或裁切时需重新复核选区和手选点位。

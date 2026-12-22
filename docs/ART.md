# 美术资源

简体中文 · [English](ART.en.md) · [返回游戏主页](../README.md)

## V1.2.8 正式版 · 破碎空间

路旁、楼群之间和山脊上空的裂痕能看到其他赛道的景色。只有横跨路面的裂痕能让车穿越。入弯前可以透过裂痕观察下一段路的方向。在「游戏设置 → 显示与画面」开启「减少动态效果」，可让裂纹与碎片静止，并关闭穿越时的折射动效。

| 路旁和远景裂痕 | 从赤霞湾穿越到霓虹中环 |
| --- | --- |
| ![透过路旁裂痕看到其他赛道的地标](screens/shattered-roadside.jpg) | ![穿越时碎片从视野边缘掠过](screens/shattered-burst.jpg) |

[选赛界面](screens/shattered-setup.jpg) · [穿越前的赛道预览](screens/shattered-space.jpg)

运行 `node scripts/covers.mjs --rift`，可在 `.qa/covers/` 查看五张[裂痕地标](../public/art/)的预览。用 `npm run smoke:rift -- --docs` 更新中文截图，加 `--en` 更新英文截图。

## V1.2.7 正式版 · 联机改装和车顶昵称

图中的流火 XR 和脉冲 H1 都使用幻夜紫涂装。看前车上方的「02 Alo」就能认出好友。小地图按车漆颜色标记对手，排名栏用座位颜色区分车手。

![霓虹中环，Lin 驾驶流火 XR 追赶 Alo 的脉冲 H1](screens/driver-tag.png)

[查看路书语音音量和试听按钮](screens/co-driver.png)

## V1.2.6 正式版 · 极光山口与危险模式

下面是赛事选择和氮气加速时的游戏画面。运行 `npm run smoke:storm -- --shots`，可在 `.qa/storm/` 查看从发车到回放的截图。

| 赛前查看海拔变化 | 加速时收到冰面预警 |
| --- | --- |
| ![极光山口坡度图与危险模式开关](screens/aurora-setup.png) | ![车身气流、喷焰和冰面避让方向](screens/aurora-ice.png) |

## 好友房选车

好友房的「我的座驾」使用游戏渲染器，按所选车型和车库改装生成缩略图。打开「选择座驾」后，可拖动旋转实时渲染的模型，确认涂装和性能差异。

![好友房里，流火 XR 使用幻夜紫涂装，房主和队友均已准备](screens/room-ready.png)

在仓库根目录运行 `node scripts/room-cars.mjs`，可在 `.qa/room-cars/covers/` 对比九款车的原厂和改装缩略图，例如 `car-XR-stock.webp` 与 `car-XR-custom.webp`。脚本会检查车身边缘是否被裁切，以及退出预览后能否恢复单机展厅。

## V1.2.4 · 六款新车

逐影 RS、焰星 S9 和极光 LM 各有独立的车身和仪表。下图依次展示车头、车尾和驾驶舱。

![逐影 RS、焰星 S9 和极光 LM](screens/new-cars.webp)

### 开放式座舱

晴岚 SP 和流火 XR 使用不同的敞篷座舱。脉冲 H1 悬浮摩托配有车把、双侧后视镜和电子仪表。横屏比赛时按 C 或点「镜头」切换至驾驶舱。

![晴岚 SP、流火 XR 与脉冲 H1](screens/open-air.webp)

运行 `node scripts/open-air.mjs`，在 `.qa/open-air/` 中对照车库、赛道和驾驶视角。脚本使用实际模型和游戏内着色器，按固定机位与车速取景，同时检查漂移轮迹、悬浮倾角和推进器亮度。加 `--docs` 可刷新上图。

## 赛道封面与梦境赛车

极光山口的普通和危险模式各有一张封面。原四条赛道各模式共用封面，切换车型时封面不变。单机和联机比赛共用每款车的车库涂装。[四条赛道的实跑画面](DREAM-RACE.md)展示了上墙、倒挂和末圈断口。

| 命令 | 输出到 `.qa/covers/` 的预览 | 使用位置 |
| --- | --- | --- |
| `node scripts/covers.mjs` | `track-0.webp` 至 `track-4.webp` | `public/covers/` 的赛道背景和缩略图 |
| `node scripts/covers.mjs --danger` | `track-4-danger.webp` | 危险模式的极光山口封面 |
| `node scripts/covers.mjs --dream-guide` | `dream-guide-1.webp` 至 `dream-guide-3.webp` | `docs/screens/` 的末圈路标 |

## V1.2.0 赛道实景

下图取自游戏的驾驶舱视角。霓虹中环、赤霞湾和零号禁区使用 1280 × 720 高画质，天穹之巅展示 844 × 390 低画质下的触控布局。

| 霓虹中环 · 雨夜跟车 | 赤霞湾 · 跨海大桥 |
| --- | --- |
| ![苍隼 R7 的后视镜与湿路反光](screens/cockpit.jpg) | ![赤刃 VX 驶向落日下的桥塔](screens/v12-bay.jpg) |
| **零号禁区 · 工业隧道** | **天穹之巅 · 黎明高架** |
| ![雷鸣 GT 驶入隧道](screens/v12-tunnel.jpg) | ![雷鸣 GT 的横屏触控布局](screens/v12-sky.jpg) |

用 `node scripts/roadtest.mjs --docs` 重新截取上述画面。加 `--en` 可另存英文版。Windows 主菜单、车库和回放由[桌面截图脚本](DESKTOP.md#更新文档截图)采集。Android 的[安装版截图](ANDROID.md)来自运行正式 APK 的模拟器。

## 场景与赛道封面

五张[赛道封面](../public/covers/)来自游戏渲染器。运行 `node scripts/covers.mjs` 会启动本地 Chrome，用固定的车辆编队和机位生成 `1920 × 1080` 的 WebP 预览。照片保存在 `.qa/covers/`，不会改动游戏资源。需要使用 Edge 时，可先在 PowerShell 中设置 `$env:BROWSER_CHANNEL = 'msedge'`。

确认赛事页的背景和缩略图都能看清主车后，按同名文件更新 `public/covers/`。保留 `track-0` 至 `track-4` 与[赛道目录](../src/game/catalog.ts)的对应关系。为避免画面上出现镜头雨滴，拍封面时关闭了雨滴特效，霓虹中环仍保留湿地反射。

| 场景 | 主要入口 | 检查重点 |
| --- | --- | --- |
| 雨夜街区与车库 | [街区地块](../src/graphics/streetLots.ts)、[店面](../src/graphics/storefronts.ts)、[人行道](../src/graphics/streetlife.ts) | 检查内弯、首尾地块和招牌净距。橱窗、店招、树叶和站牌纹理由本地代码绘制。 |
| 海湾与高架 | [海港](../src/graphics/harbour.ts)、[岸线](../src/graphics/coastline.ts)、[水面](../src/graphics/shaders/water.frag) | 岸线与码头入口共用坐标。浪花沿静态几何体与水面的交线分布。「高」和「极致」画质用单独的海面反射，其他档位使用天空和波面光照。 |
| 隧道与厂区 | [隧道](../src/graphics/tunnel.ts)、[工业设施](../src/graphics/districts.ts)、[雾光与蒸汽](../src/graphics/airLight.ts) | 检查洞口明暗过渡、排风机和灯架净高，以及暂停和回放跳转时的蒸汽位置。 |
| 路面与反射 | [路面](../src/graphics/roadSurface.ts)、[沿线灯光](../src/graphics/routeLighting.ts)、[日照](../src/graphics/sunlight.ts) | 日照阴影和车辆周围的环境反射在加载时生成。低画质跳过日照阴影、减少环境采样点，保留车灯与隧道内外的光色变化。 |

## 广告灯箱

[广告灯箱图集](../public/art/billboards.png) 由内置 image_gen 生成。四个画面按横向 UV 分区，作为城市里独立发光的广告灯箱纹理使用。没有调用 CLI。

### 最终提示词

Use case: stylized-concept. Asset type: flat emissive texture atlas for an original cyberpunk street racing game's building advertisements. Create ONE wide 2:1 landscape rectangle, divided into FOUR equal-width full-height portrait print panels side by side in ONE ROW (each panel 1:2 vertical). Hard vertical changes at exactly 25%, 50%, 75%. NO borders, gutters or margins. A different beautiful bold illustrated advertising design fills each entire quarter. Pure flat digital graphics head on, no scene, no perspective, no photographic setting, no billboard frames or room mockup. Art directed futuristic high-fashion Japanese graphic design, meticulous mature late-1990s sci-fi anime film cel shading, strong ink contours, restrained halftone textures, spectacular saturated luminous colors and black negative space. Legibility from a moving car: one strong iconic motif per design, very few words.
LEFT quarter: a captivating, stylish adult woman cybernetic DJ with short windswept magenta hair, chrome high tech over-ear headphones and a high black racing collar, side profile looking LEFT over her shoulder, electric cyan rim light on her face. Beautiful close up portrait against hot fuchsia red background with a pink-white disk, vivid exquisite eyes. A small very bold white condensed italic word "ECHO" near the bottom.
SECOND quarter: black and turquoise technical sports drink ad. One large shiny tilted black and pale cyan soda can with a big angular lightning mark bursting with crystalline ice against a bright cyan field, giant black condensed "VOLT" at the top.
THIRD quarter: near-black and vermilion graphic ukiyo-e of a ferocious, elegant luminous RED eastern dragon coiling vertically against a deep midnight purple field, a brilliant creamy peach sun and stylized white clouds. No text.
RIGHT quarter: premium monochrome blue, electric violet and lavender futuristic motorcycle ad, one sleek adult rider in dark racing suit with an incredible full face reflective chrome racing helmet with pearly violet visor, upper body close-up facing 3/4 RIGHT. Intense ultraviolet backlight behind them, thin orange accent, one big italic white word "APEX" at bottom.
All four designs independent. Full bleed. No real brands. No extraneous lettering or signatures. No decorative outer frame.

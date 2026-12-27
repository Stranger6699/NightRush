# 美术资源

简体中文 · [English](ART.en.md) · [返回游戏主页](../README.md)

## V1.2.9 正式版 · 联机语音与驾驶舱

在「我的车库 → 查看内饰」选择驾驶位，可从车内查看苍隼 R7 的仪表和中控。切到脉冲 H1，可分别放大仪表、手套和鞍座。右图是霓虹中环发车时的队友榜。亮起的声波显示谁在说话。

| 苍隼 R7 驾驶位 | 霓虹中环联机发车 |
| --- | --- |
| ![方向盘、仪表与中控地图](screens/interior.jpg) | ![右上角的麦克风和扬声器可分别开关](screens/voice-race.png) |

[房间语音面板](screens/voice-panel.png) · [霓虹中环](../public/covers/track-0.webp) · [赤霞湾](../public/covers/track-1.webp) · [零号禁区](../public/covers/track-2.webp) · [天穹之巅](../public/covers/track-3.webp) · [极光山口](../public/covers/track-4.webp)

## 赛道材质与天空

下表列出的环境素材来自 [Poly Haven 的 CC0 资源库](https://polyhaven.com/license)。游戏随包提供处理过的纹理，进入比赛和切换赛道均可离线使用。

| 游戏纹理 | 素材与作者 | 用途 |
| --- | --- | --- |
| [asphalt.jpg](../public/art/asphalt.jpg) | [Asphalt 01](https://polyhaven.com/a/asphalt_01)，Charlotte Baglioni 与 Dario Barresi | 红、蓝通道保留路面法线的切向分量，绿通道记录石粒和凹坑。 |
| [clouds.webp](../public/art/clouds.webp) | [Industrial Sunset](https://polyhaven.com/a/industrial_sunset_puresky)，Sergej Majboroda 与 Jarod Guest，以及 [Citrus Orchard](https://polyhaven.com/a/citrus_orchard_puresky)，Dimitrios Savva 与 Jarod Guest | 两层云的亮度和冷暖变化合用一张全景图。赤霞湾和天穹之巅分别调整色调，太阳方向与场景阴影一致。 |
| [weathering.jpg](../public/art/weathering.jpg) | Rob Tuytel 的 [Concrete](https://polyhaven.com/a/concrete)、[Metal Plate 02](https://polyhaven.com/a/metal_plate_02) 和 [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02)，Charlotte Baglioni 的 [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009) | 红、绿、蓝三个通道分别记录混凝土气孔和模板痕迹、钢板磨损、锈蚀。 |
| [offices.webp](../public/art/offices.webp) | Greg Zaal 的 [Poly Haven Studio](https://polyhaven.com/a/poly_haven_studio)，Sergej Majboroda 的 [Cinema Lobby](https://polyhaven.com/a/cinema_lobby) 和 [Comfy Cafe](https://polyhaven.com/a/comfy_cafe)，Savva Zakharov 的 [Newman Lobby](https://polyhaven.com/a/newman_lobby) | 从室内全景投影出八个视角，校正曝光后用于楼宇幕墙内的房间。 |
| [alpine.webp](../public/art/alpine.webp) | [Cliff Side](https://polyhaven.com/a/cliff_side) 由 Dario Barresi 和 James Ray Cock 拍摄，Jenelle van Heerden 处理。[Snow 03](https://polyhaven.com/a/snow_03) 由 Rob Tuytel 制作。 | 顶部并排放置四张 256 × 512 的云杉投影，枝叶、积雪和阴影由三维程序生成。下方 1024 × 1024 区域的 R、G 通道分别保存岩层和雪面细节，由颜色、高度、环境遮蔽和法线合成，四周各留 16 像素平铺边缘。加载时将它们移入 B、A 通道，腾出的 R、G 通道记录接触阴影和暖光。图集底部另加 512 行绘制路牌。 |

霓虹中环另有八间虚构商铺。[商铺内景](../public/art/shops.webp) 由内置 ImageGen 生成，详见[原始提示词与合图说明](SHOP-ART.md)。运行时按视角计算橱窗内的透视，货架、灯具和门面单独建模。

普通构建直接使用仓库中的文件。若需重新打包沥青、天空和风化三张纹理，把以下原件放在同一目录，在仓库根目录运行 `node scripts/track-textures.mjs <素材目录>`。

- 沥青需要 `asphalt_01_diff_1k.jpg`、`asphalt_01_disp_1k.jpg` 和 `asphalt_01_nor_gl_1k.jpg`。
- 天空需要 `industrial_sunset_puresky_4k.hdr` 和 `citrus_orchard_puresky_4k.hdr`。
- 风化需要 `concrete_diff_1k.jpg`、`concrete_wall_009_diff_1k.jpg`、`metal_plate_02_diff_1k.jpg`、`metal_plate_02_rough_1k.jpg` 和 `rusty_metal_02_diff_1k.jpg`。

单独生成办公室图集时，将 `poly_haven_studio_2k.hdr`、`cinema_lobby_2k.hdr`、`comfy_cafe_2k.hdr` 和 `newman_lobby_2k.hdr` 放在同一目录，运行 `node scripts/track-textures.mjs <素材目录> --offices`。

重建山口图集时，分别准备 `cliff_side` 和 `snow_03` 的 1K JPG，命名为 `<素材名>-Diffuse.jpg`、`<素材名>-AO.jpg`、`<素材名>-Displacement.jpg`、`<素材名>-nor_gl.jpg`。运行 `node --import tsx scripts/alpine-atlas.mjs <素材目录>`。脚本从同一棵三维云杉生成侧面和俯视投影。最下方 256 行储存俯视图，加载时将树冠轮廓和亮度分别放在上下两排路牌区的透明通道中，路牌颜色保留在 RGB 通道中。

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

确认赛事页的背景和缩略图都能看清主车后，按同名文件更新 `public/covers/`。保留 `track-0` 至 `track-4` 与[赛道目录](../src/game/catalog.ts)的对应关系。霓虹中环的封面开启雨滴特效，车队在拍摄点前先行驶 18 帧，让轮胎扬起水雾。裂痕地标图使用空赛道，关闭镜头雨滴，保留湿路反射。

比赛、车库和测试展台共用[九款车的建模代码](../src/showroom/model.ts)。展台为近距离检查增加曲面细分。比赛中的[车身和车轮](../src/graphics/body.ts)使用[两套三角形索引](../src/graphics/vehicleBatch.ts)共用顶点，按投影尺寸切换细节。车轮转动后再按路面位置压平接地处，刹车卡钳固定在轮毂座上。

[城市材质](../src/graphics/architecture.ts)按赛道编号选择专用着色器，车库与霓虹中环共用一套。添加新表面时，请将赛道专用的材质编号放在 [city.frag](../src/graphics/shaders/city.frag) 对应的 `CITY_DISTRICT` 分支，通用护栏、隧道和路牌留在 [trackside.glsl](../src/graphics/shaders/trackside.glsl)。[渲染管线](../src/graphics/pipeline.ts)在生成场景几何体时并行编译材质，随后拍摄车漆反射所用的环境贴图。用 `node scripts/scenes.mjs --shots` 检查五条赛道，再用 `npm run smoke:rift -- --shots` 检查跨赛道时的显示。

| 场景 | 主要入口 | 检查重点 |
| --- | --- | --- |
| 霓虹中环 | [高架列车](../src/graphics/metro.ts)、[店面](../src/graphics/storefronts.ts)、[橱窗](../src/graphics/shaders/shopfront.glsl) | 检查列车与桥面、雨棚与招牌的间距。沿弯道观察橱窗深度和积水中的车灯倒影。 |
| 赤霞湾 | [海港](../src/graphics/harbour.ts)、[岸线](../src/graphics/coastline.ts)、[水面](../src/graphics/shaders/water.frag) | 岸线与码头入口共用坐标。浪花沿静态几何体与水面的交线分布。「高」和「极致」画质用单独的海面反射，其他档位使用天空和波面光照。 |
| 零号禁区 | [隧道](../src/graphics/tunnel.ts)、[工业设施](../src/graphics/refinery.ts)、[雾光与蒸汽](../src/graphics/airLight.ts) | 检查洞口明暗过渡、排风机和灯架净高，以及暂停和回放跳转时的蒸汽位置。 |
| 天穹之巅 | [塔楼与连廊](../src/graphics/skyline.ts)、[高架桥墩](../src/graphics/skyPier.ts)、[幕墙](../src/graphics/shaders/skyway.glsl) | 经过灯环时查看玻璃反射和室内视差。回放俯拍时检查高架桥、塔楼与低雾的层次。 |
| 极光山口 | [山体](../src/graphics/auroraTerrain.ts)、[积雪路肩](../src/graphics/alpineShoulder.ts)、[山间设施](../src/graphics/auroraStations.ts) | 对比追车和俯拍画面中的云杉，检查洞口岩层、缆车和观测站。危险模式断电时检查窗灯和路肩反光。 |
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

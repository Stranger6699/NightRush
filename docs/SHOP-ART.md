# 霓虹中环商铺图集

[商铺内景原图集](../public/art/shops.webp) 由内置 ImageGen 按下方提示词一次生成。画面采用虚构店铺，未输入照片。用项目自带的 sharp 按质量 91、压缩级别 6 转为 1774 × 887 像素的 WebP，保留原尺寸和构图。游戏离线读取该文件。

[storeAtlas.ts](../src/graphics/storeAtlas.ts) 从每格四边各略去 3 个源像素，避免相邻店铺的颜色渗入。游戏将这些内景与店铺招牌、[陈列物](../src/graphics/shopProps.ts) 和办公室合入一张贴图。[shopfront.glsl](../src/graphics/shaders/shopfront.glsl) 根据观测方向计算店内后墙、侧壁、地面和天花板的位置。橱窗前的陈列架、书刊、植物和灯具由场景单独摆放。

| 图集行 | 左列         | 右列     |
| ------ | ------------ | -------- |
| 1      | 极夜电装     | 雾港大楼 |
| 2      | 霓虹中环服饰 | 拉面食堂 |
| 3      | 中环车坊     | 夜行专线 |
| 4      | 中环书店     | 空中庭园 |

## ImageGen 原始提示词

```text
Use case: photorealistic-natural
Asset type: one seamless interior texture atlas for the illuminated ground-floor windows of a contemporary East Asian city in the rain at midnight.
Primary request: A SINGLE WIDE landscape contact sheet, aspect ratio 2:1. EXACTLY eight edge-to-edge photographic interior panoramas in a perfectly regular grid of TWO columns and FOUR rows. One vertical cut precisely halfway across the sheet. Three horizontal cuts at 25%, 50% and 75% of its height. Every cell has the identical extra-wide 4:1 shape. No borders, margins, captions or gaps.
Camera: each cell is a full-width straight-on photograph looking horizontally into the BACK of a different real occupied commercial interior, about 16 metres wide and 4 metres tall, parallel verticals, standard lens. The shop's inner wall, furniture, displays, recessed aisles and pools of light fill the whole cell. The camera is already INSIDE, looking across several metres of depth. Minimal floor and ceiling. Exclude the outer shopfront, glazing, vertical window frames, entrance doors, street, reflections, sky and cars.
Strict cell order:
Row 1 LEFT: dark hi-fi electronics boutique, shelves of speakers, amplifiers, a few blue displays and a modern illuminated counter. RIGHT: upscale hotel reception, amber lamps over a limestone desk, brass wall sculpture, fern planters, timber doorways.
Row 2 LEFT: independent fashion store with ivory, rust and charcoal coats on garment rails, folded sweaters on low tables, warm pools of track lighting. RIGHT: late-night ramen restaurant, bar stools, busy open kitchen, copper pots, white bowls, subdued vermilion hanging lanterns and worn wooden counters.
Row 3 LEFT: urban tire and automotive parts workshop, metal tool chests and racks of loose alloy wheels under cool industrial fluorescent strips. RIGHT: tidy late-night bus ticket office, upholstered waiting chairs, ticket windows, steel trim, dim cyan and soft pink information screens.
Row 4 LEFT: inviting well-stocked old independent BOOKSTORE, warm amber library light, high dark oak shelves with hundreds of distinct narrow multicoloured book spines, deep openings leading into the shop, pendants and a reading table. RIGHT: lush indoor garden cafe, varied potted leafy plants against dark wood, stools, ceramic cups and cozy brass lamps.
Lighting and style: live-action architectural interior photography using practical light at night. Natural chiaroscuro, bright lamps against deep shadows, highly detailed and textured, slightly untidy and lived in. Keep crisp local contrast in every panel, neutral color rendition, restrained saturation. No people, no legible text, lettering, branding, logos, watermarks, collage frames or blank areas.
```

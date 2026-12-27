# Art assets

[简体中文](ART.md) · English · [Back to NightRush](../README.en.md)

## V1.2.9 · Voice Chat and Cockpits

Open **Garage → Interior → Driver** to inspect the Hayate R7’s instruments and center console. Switch to the Pulse H1 for close-ups of the gauges, gloves and saddle. The second screenshot shows the grid at Neon Central. Sound waves in the standings identify the driver speaking.

| Hayate R7 driver’s seat | Multiplayer grid at Neon Central |
| --- | --- |
| ![Steering wheel, gauges and track map](screens/interior-en.jpg) | ![Separate mic and speaker controls at the top right](screens/voice-race-en.png) |

[Voice panel](screens/voice-panel-en.png) · [Neon Central](../public/covers/track-0.webp) · [Ember Bay](../public/covers/track-1.webp) · [Sector Zero](../public/covers/track-2.webp) · [Skyline](../public/covers/track-3.webp) · [Aurora Pass](../public/covers/track-4.webp)

## Track materials and skies

The game ships these textures for offline play. [Poly Haven released the environmental source material under CC0](https://polyhaven.com/license).

| Game texture | Source and credits | Channels |
| --- | --- | --- |
| [asphalt.jpg](../public/art/asphalt.jpg) | [Asphalt 01](https://polyhaven.com/a/asphalt_01) by Charlotte Baglioni and Dario Barresi | Red and blue hold the two tangent slopes. Green carries the detail of stones and pores. |
| [clouds.webp](../public/art/clouds.webp) | [Industrial Sunset](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest, and [Citrus Orchard](https://polyhaven.com/a/citrus_orchard_puresky) by Dimitrios Savva and Jarod Guest | Two cloud layers and their warmth share one panorama. The harbour and skyline use separate palettes and align the sun with the scene shadows. |
| [weathering.jpg](../public/art/weathering.jpg) | [Concrete](https://polyhaven.com/a/concrete), [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) and [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) by Rob Tuytel, and [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009) by Charlotte Baglioni | Red holds pores and formwork marks, green holds scuffed steel, and blue holds corrosion. |
| [offices.webp](../public/art/offices.webp) | [Poly Haven Studio](https://polyhaven.com/a/poly_haven_studio) by Greg Zaal, [Cinema Lobby](https://polyhaven.com/a/cinema_lobby) and [Comfy Cafe](https://polyhaven.com/a/comfy_cafe) by Sergej Majboroda, and [Newman Lobby](https://polyhaven.com/a/newman_lobby) by Savva Zakharov | Eight interior views projected from panoramas with exposure adjusted for the glass towers. |
| [alpine.webp](../public/art/alpine.webp) | [Cliff Side](https://polyhaven.com/a/cliff_side) photographed by Dario Barresi and James Ray Cock, processed by Jenelle van Heerden, and [Snow 03](https://polyhaven.com/a/snow_03) by Rob Tuytel | The top row holds four 256 × 512 spruce views rendered from procedural 3D branches, snow and shadows. In the 1024 × 1024 square below, R and G store rock and snow relief derived from colour, height, ambient occlusion and normals. A 16-pixel border wraps each edge. At load time the game moves these channels to B and A, uses R and G for contact shadows and warm light, and adds 512 rows for road signs. |

The eight fictional [shop interiors](../public/art/shops.webp) in Neon Central were generated with the built-in ImageGen tool. See the [original prompt and atlas layout](SHOP-ART.md). Window parallax follows the camera. Shelves, fixtures and shopfronts use separate geometry.

Ordinary builds use the packed files directly. To rebuild the asphalt, sky and weathering maps, place the following sources in one folder. Run `node scripts/track-textures.mjs <folder>` from the repository root.

- Asphalt uses `asphalt_01_diff_1k.jpg`, `asphalt_01_disp_1k.jpg` and `asphalt_01_nor_gl_1k.jpg`.
- The sky uses `industrial_sunset_puresky_4k.hdr` and `citrus_orchard_puresky_4k.hdr`.
- Weathering uses `concrete_diff_1k.jpg`, `concrete_wall_009_diff_1k.jpg`, `metal_plate_02_diff_1k.jpg`, `metal_plate_02_rough_1k.jpg` and `rusty_metal_02_diff_1k.jpg`.

To regenerate just the office atlas, place `poly_haven_studio_2k.hdr`, `cinema_lobby_2k.hdr`, `comfy_cafe_2k.hdr` and `newman_lobby_2k.hdr` in one folder and run `node scripts/track-textures.mjs <folder> --offices`.

To rebuild the mountain atlas, collect the 1K JPGs for `cliff_side` and `snow_03`, named `<asset>-Diffuse.jpg`, `<asset>-AO.jpg`, `<asset>-Displacement.jpg` and `<asset>-nor_gl.jpg`. Run `node --import tsx scripts/alpine-atlas.mjs <folder>`. The script renders side and overhead views of the same 3D trees. The final 256 rows hold the top views. When loading the pass, the game moves each crown's mask and luminance to the alpha channel of the two halves of the sign area, leaving RGB for the signs.

## V1.2.8 · Shattered Space

Rifts along the roadside and skyline show glimpses of other tracks. The rifts that span the road lead to the next track. Look through the opening to plan your line. **Settings → Display → Reduce motion** freezes the cracks and shards and disables refraction during crossings.

| Roadside view | Crossing from Ember Bay to Neon Central |
| --- | --- |
| ![A distant rift reveals another track](screens/shattered-roadside-en.jpg) | ![Shards at the edges of the view during a crossing](screens/shattered-burst-en.jpg) |

[Race Setup](screens/shattered-setup-en.jpg) · [Approaching the rift](screens/shattered-space-en.jpg)

Run `node scripts/covers.mjs --rift` to preview the five [track landmarks](../public/art/) under `.qa/covers/`. Run `npm run smoke:rift -- --docs --en` to update the English screenshots. Omit `--en` for Chinese.

## V1.2.7 · Garage sync and driver names

The Cinder XR and Pulse H1 below share the Midnight Violet finish. The number and name above the H1 identify the driver as **02 Alo**. The minimap uses the car’s paint color, while the standings use seat colors.

![Lin following Alo on Neon Central](screens/driver-tag.png)

[Co-driver volume and preview in Settings](screens/co-driver-en.png)

## V1.2.6 · Aurora Pass and Danger Mode

These in-game frames show the elevation profile in Race Setup and the warning during a nitro boost. Run `npm run smoke:storm -- --shots --en` to capture the English sequence under `.qa/storm/en/`.

| Race setup | Ice warning |
| --- | --- |
| ![Elevation and Danger Mode switch](screens/aurora-setup-en.png) | ![Airflow and exhaust over an icy road](screens/aurora-ice-en.png) |

## Private room vehicles

The game renders the **My car** thumbnail with your selected vehicle and its garage customizations. Open **Select car** to rotate the live model and compare it with your current ride.

![A Midnight Violet Pulse H1 in the private room car selector](screens/room-car-en.png)

Run `node scripts/room-cars.mjs` from the repository root to compare stock and customized thumbnails for all nine vehicles in `.qa/room-cars/covers/`, such as `car-H1-stock.webp` and `car-H1-custom.webp`. The script checks for clipped edges and verifies that the solo showroom returns after previewing a car.

## V1.2.4 · Six new vehicles

The Kaze RS, Astra S9 and Lumen LM each have distinct bodywork and instruments. The image below shows their front, rear and cockpit views.

![Kaze RS, Astra S9 and Lumen LM](screens/new-cars.webp)

### Open cockpits

The Mira SP and Cinder XR have different open cockpits. The Pulse H1 hoverbike has handlebars, twin mirrors and a digital dash. In landscape, press C or tap **View** to cycle to Cockpit.

![Mira SP, Cinder XR and Pulse H1](screens/open-air.webp)

Run `node scripts/open-air.mjs` to compare garage, track and cockpit views in `.qa/open-air/`. It renders the game models and shaders at fixed camera angles and speeds, then checks skid marks, bank angle and thruster intensity. Add `--docs` to refresh this image.

## Track covers and Dream Race

Aurora Pass has separate covers for clear weather and Danger Mode. Each original track shares one cover across modes. Changing cars leaves the cover in place. Solo and multiplayer races use each vehicle’s saved garage paint. The [four-track guide](DREAM-RACE.en.md) shows wall rides, inverted sections and final-lap gaps.

| Command | Previews in `.qa/covers/` | Destination |
| --- | --- | --- |
| `node scripts/covers.mjs` | `track-0.webp` through `track-4.webp` | Track backgrounds and thumbnails in `public/covers/` |
| `node scripts/covers.mjs --danger` | `track-4-danger.webp` | Aurora Pass in Danger Mode |
| `node scripts/covers.mjs --dream-guide` | `dream-guide-1.webp` through `dream-guide-3.webp` | Final-lap landmarks in `docs/screens/` |

## In-game tracks in V1.2.1

These screenshots show the cockpit view. Neon Central, Ember Bay and Sector Zero use High quality at 1280 × 720. Skyline shows the touch layout at 844 × 390 on Low.

| Neon Central · Drafting in the rain at night | Ember Bay · Sea bridge |
| --- | --- |
| ![Hayate R7 mirrors and reflections on the wet road](screens/cockpit-en.jpg) | ![Velora VX approaching the bridge towers at sunset](screens/v12-bay-en.jpg) |
| **Sector Zero · Industrial tunnel** | **Skyline · Elevated highway at dawn** |
| ![Raiden GT entering the tunnel](screens/v12-tunnel-en.jpg) | ![Landscape touch controls in the Raiden GT](screens/v12-sky-en.jpg) |

Run `node scripts/roadtest.mjs --docs` for Chinese screenshots or `node scripts/roadtest.mjs --docs --en` for English. The English run also captures a replay in Chase view. The [desktop screenshot script](DESKTOP.en.md#updating-documentation-screenshots) captures the Windows main menu, garage and other menus in both languages. The [Android screenshots](ANDROID.en.md) come from an emulator running the release APK.

## Scenery and track covers

The game renderer produces all five [track covers](../public/covers/). Run `node scripts/covers.mjs` to start local Chrome and generate `1920 × 1080` WebP previews with fixed car formations and camera positions. The script writes images to `.qa/covers/`, leaving the game assets untouched. To use Edge, first set `$env:BROWSER_CHANNEL = 'msedge'` in PowerShell.

Check that the player's car is easy to see in both the race setup background and thumbnails. Then replace the same-named files in `public/covers/`. Keep `track-0` through `track-4` in sync with the [track catalog](../src/game/catalog.ts). The Neon Central cover runs 18 frames in the rain before the shot so the tires can throw up spray. Rift views show empty roads with a clear lens and wet-road reflections.

Races, the garage and the test showroom share the [same nine vehicle designs](../src/showroom/model.ts). The showroom subdivides curved panels for close inspection. In races, the [bodies and wheels](../src/graphics/body.ts) use [two sets of triangle indices](../src/graphics/vehicleBatch.ts) that share vertices and switch with projected size. The tire contact patch flattens against the road after wheel rotation. Brake calipers stay fixed to the hub carrier.

The [city material](../src/graphics/architecture.ts) selects a shader by course index. The garage shares Neon Central’s program. Put course-specific surface IDs in the matching `CITY_DISTRICT` branch of [city.frag](../src/graphics/shaders/city.frag). Keep shared barriers, tunnels and signs in [trackside.glsl](../src/graphics/shaders/trackside.glsl). The [pipeline](../src/graphics/pipeline.ts) compiles materials while the CPU builds the course, then captures the environment maps for paint reflections. Use `node scripts/scenes.mjs --shots` to check the five courses and `npm run smoke:rift -- --shots` to check crossings.

| Scene | Main files | What to check |
| --- | --- | --- |
| Neon Central | [Elevated trains](../src/graphics/metro.ts), [storefronts](../src/graphics/storefronts.ts), [windows](../src/graphics/shaders/shopfront.glsl) | Check train and bridge clearance, canopies and signs. Watch window parallax and headlight reflections in puddles through the bends. |
| Ember Bay | [Harbor](../src/graphics/harbour.ts), [coastline](../src/graphics/coastline.ts), [water](../src/graphics/shaders/water.frag) | Shorelines and dock entrances share coordinates. Foam follows the intersection of static geometry with the water surface. High and Ultra use a separate sea reflection pass. Other levels use sky and wave lighting. |
| Sector Zero | [Tunnel](../src/graphics/tunnel.ts), [industrial facilities](../src/graphics/refinery.ts), [fog lighting and steam](../src/graphics/airLight.ts) | Check exposure transitions at tunnel entrances, overhead clearance for fans and light supports, and the position of steam when pausing or seeking in a replay. |
| Skyline | [Towers and walkways](../src/graphics/skyline.ts), [bridge piers](../src/graphics/skyPier.ts), [glass facades](../src/graphics/shaders/skyway.glsl) | Watch the glass reflections and interiors through the rings. Check the viaduct, towers and fog in an aerial replay. |
| Aurora Pass | [Terrain](../src/graphics/auroraTerrain.ts), [snowbanks](../src/graphics/alpineShoulder.ts), [mountain stations](../src/graphics/auroraStations.ts) | Compare the spruce silhouettes from above and at road level. Inspect tunnel cuts, gondolas and the observatory. Check windows and snowbank reflections during a blackout. |
| Road surfaces and reflections | [Road surface](../src/graphics/roadSurface.ts), [roadside lighting](../src/graphics/routeLighting.ts), [sunlight](../src/graphics/sunlight.ts) | Sun shadows and environmental reflections around cars are generated at load time. Low skips sun shadows and uses fewer environment samples while retaining headlights and the change in light color at tunnel entrances and exits. |

## Billboards

The built-in `image_gen` tool generated the [billboard texture atlas](../public/art/billboards.png). Four horizontal UV regions supply separate emissive textures for light boxes around the city. The artwork was generated without the CLI.

### Final prompt

Use case: stylized-concept. Asset type: flat emissive texture atlas for an original cyberpunk street racing game's building advertisements. Create ONE wide 2:1 landscape rectangle, divided into FOUR equal-width full-height portrait print panels side by side in ONE ROW (each panel 1:2 vertical). Hard vertical changes at exactly 25%, 50%, 75%. NO borders, gutters or margins. A different beautiful bold illustrated advertising design fills each entire quarter. Pure flat digital graphics head on, no scene, no perspective, no photographic setting, no billboard frames or room mockup. Art directed futuristic high-fashion Japanese graphic design, meticulous mature late-1990s sci-fi anime film cel shading, strong ink contours, restrained halftone textures, spectacular saturated luminous colors and black negative space. Legibility from a moving car: one strong iconic motif per design, very few words.
LEFT quarter: a captivating, stylish adult woman cybernetic DJ with short windswept magenta hair, chrome high tech over-ear headphones and a high black racing collar, side profile looking LEFT over her shoulder, electric cyan rim light on her face. Beautiful close up portrait against hot fuchsia red background with a pink-white disk, vivid exquisite eyes. A small very bold white condensed italic word "ECHO" near the bottom.
SECOND quarter: black and turquoise technical sports drink ad. One large shiny tilted black and pale cyan soda can with a big angular lightning mark bursting with crystalline ice against a bright cyan field, giant black condensed "VOLT" at the top.
THIRD quarter: near-black and vermilion graphic ukiyo-e of a ferocious, elegant luminous RED eastern dragon coiling vertically against a deep midnight purple field, a brilliant creamy peach sun and stylized white clouds. No text.
RIGHT quarter: premium monochrome blue, electric violet and lavender futuristic motorcycle ad, one sleek adult rider in dark racing suit with an incredible full face reflective chrome racing helmet with pearly violet visor, upper body close-up facing 3/4 RIGHT. Intense ultraviolet backlight behind them, thin orange accent, one big italic white word "APEX" at bottom.
All four designs independent. Full bleed. No real brands. No extraneous lettering or signatures. No decorative outer frame.

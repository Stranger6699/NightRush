# Art assets

[简体中文](ART.md) · English · [Back to NightRush](../README.en.md)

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

Check that the player's car is easy to see in both the race setup background and thumbnails. Then replace the same-named files in `public/covers/`. Keep `track-0` through `track-4` in sync with the [track catalog](../src/game/catalog.ts). Cover shots disable raindrops to keep the lens clear while retaining wet-road reflections in Neon Central.

| Scene | Main files | What to check |
| --- | --- | --- |
| Rainy city and garage | [City lots](../src/graphics/streetLots.ts), [storefronts](../src/graphics/storefronts.ts), [sidewalks](../src/graphics/streetlife.ts) | Check inside bends, the first and last lots and clearance around signs. Local code draws display windows, shop signs, leaves and bus stop textures. |
| Bay and elevated highway | [Harbor](../src/graphics/harbour.ts), [coastline](../src/graphics/coastline.ts), [water](../src/graphics/shaders/water.frag) | Shorelines and dock entrances share coordinates. Foam follows the intersection of static geometry with the water surface. High and Ultra use a separate sea reflection pass. Other levels use sky and wave lighting. |
| Tunnel and industrial district | [Tunnel](../src/graphics/tunnel.ts), [industrial facilities](../src/graphics/districts.ts), [fog lighting and steam](../src/graphics/airLight.ts) | Check exposure transitions at tunnel entrances, overhead clearance for fans and light supports, and the position of steam when pausing or seeking in a replay. |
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

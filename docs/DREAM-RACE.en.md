# NightRush V1.2.9 · Dream Race · Before You Wake

[简体中文](DREAM-RACE.md) · English · [NightRush](../README.en.md) · [Original design in Chinese](roadmap/concepts/06-dream-race.md) · [Roadmap](roadmap/README.en.md)

**Solo.** Choose a car on the main menu, then open **Race → Arcade → Dream Race**. Pick a track and difficulty and select **Start Race**. Your car uses its garage paint.

**[Multiplayer](MULTIPLAYER.en.md).** Once 2–5 drivers are in a room, the host chooses **Race settings → Dream Race** and a track. Stable releases V1.2.4 through V1.2.9 can share a room with all nine vehicles. To see each other’s garage customizations, both drivers and the LAN host or standalone server need V1.2.7 or later. For voice chat, update everyone using chat and the host or server to V1.2.9. For different rules versions, connect to the same V1.2.9 standalone server and choose vehicles everyone supports.

Multiplayer has no AI drivers, collisions between vehicles or slipstream charging. Opening the menu leaves the clock running. The sections below on AI rivals, results posters, replays and retries apply to solo races.

Both modes run for three laps on all four tracks. Learn the route on lap one, ride the wall on lap two and tackle an inverted section and two gaps on lap three.

For a race that switches tracks, choose **Race → Arcade → Shattered Space**. Each lap has two rifts. Drive through a rift across the road to continue at the same lap percentage on another track. In multiplayer, all drivers and the LAN host or standalone server need V1.2.8 or later for Shattered Space.

**For your first run, take the right lane at both gaps.** Move the white marker under the arrow into the teal strip on the right. When you see **Stay in lane**, hold your line until the road rejoins. Left and right always mean the driver's left and right, even upside down.

## From sixth to first

You start behind the five drivers from Circuit. Try Easy while you learn the track, then move up to Normal or Expert. Draft behind a rival on a straight to recharge your nitro. Pull into a clear lane on the way out of a bend and boost past. The top left of the screen shows your position and lap. Red dots on the map mark the other drivers.

![The Hayate R7 starts sixth at Neon Central. The upper left shows position and lap.](screens/dream-pursuit-en.jpg)

Everyone merges right before the first gap on lap three. Leave room early so a rival can't push you off the road. At the second gap, rivals choose a side based on traffic and driving style. When a car falls, everyone else keeps racing. Only your own rescues count toward your result.

![The automatic replay camera keeps the skyline level as the car rides the wall on lap two.](screens/dream-replay-wall-en.jpg)

## Listen for the third chime

**Co-driver voice.** Alongside the chimes, the co-driver calls out wall rides, inverted sections and gaps in English or Mandarin. Move to the right when you hear “Gap, keep right!” At “Gap, use either side!” choose one side and stay there until the road rejoins. Adjust **Co-driver voice** separately under **Settings → Audio**.

**Lap 1 · Reality** — Look for the boost pad on the left under the blue 06 sign. You'll hear three chimes as you approach. Drive over the pad to refill nitro.

**Lap 2 · Weightless** — The third chime comes from the left as you climb the wall. The pad still works. In Chase view, the road and car roll 90° together until the underside of the car faces the right edge of the screen.

**Lap 3 · Collapse** — This time you hear only two chimes. When you see **Keep right**, follow the solid line on the right. The blue glow on the left now hangs over a gap. If you fall, you lose control for 0.6 seconds and rejoin the approach at 60 km/h. The clock keeps running and you keep your nitro.

![On lap three, the buildings show through the missing left lane under the sign. The solid line leads right.](screens/dream-broken.jpg)

The road rolls overhead and your wheels point up. Watch for **Use either side** as you come out of this section. The narrow left lane has a boost pad. The wider right lane gives you more room. Choose early and stick to that side. Crossing the center gap triggers a rescue.

If the rotation feels uncomfortable, turn on **Settings → Display → Reduce motion** before racing. The road, background and camera stay steady. Fixed icons, wall panels, overhead lights and arrows still mark each section. If you play without sound, use the solid lines and arrows to pick a lane.

## Gaps on all four tracks

Distances in meters start at the beginning of lap three. Each gap has a solid line and a direction prompt at least 340 m in advance. A rescue normally puts you 4 m to the right of the centerline. In solo races, if another car is there, you'll rejoin farther right or a little farther back. Continue on the right.

| Track | Three laps | Gap 1, keep right | Gap 2, either side | Rescue points for gaps 1 / 2 |
| --- | ---: | ---: | ---: | ---: |
| Neon Central | 8.27 km | 675–740 m | 2,320–2,390 m | 570 / 2,220 m |
| Ember Bay | 11.25 km | 760–840 m | 2,970–3,050 m | 650 / 2,860 m |
| Sector Zero | 9.58 km | 745–815 m | 2,335–2,400 m | 635 / 2,225 m |
| Skyline | 13.96 km | 810–875 m | 3,350–3,435 m | 705 / 3,240 m |

- **Neon Central** — When rain starts streaking across the side window, keep right past the sign. Take the center boost pad in the inverted tunnel and choose a lane as you exit.
- **Ember Bay** — Clear the first gap along the waterfront, then cross the bridge upside down under the light arches. Pick a side as you approach the S-bend on the way back. The second gap lies just beyond it.
- **Sector Zero** — The first warning comes inside tunnel one. The gap itself sits between tunnels one and two. Take the third tunnel upside down and choose a side before the fourth.
- **Skyline** — The first gap comes after the ridge bend, before the rings. The second sits high on the viaduct. A series of downhill bends follows the left boost pad. Take the right lane for more room to set up the turn.

The two boost pads at the gaps have track-specific positions in Dream Race. Other events keep their usual pad locations. See the [track settings](../src/game/dream.ts) for the exact distances of each roll, warning and rescue point.

### Final-lap landmarks

| Neon Central · Inverted tunnel | Ember Bay · Bridge |
| --- | --- |
| ![An upside-down skyline through the tunnel skylight in replay.](screens/dream-replay-ceiling.jpg) | ![A Velora VX approaches the bridge tower upside down under gold and cyan lights.](screens/dream-guide-1.webp) |
| **Sector Zero · First gap** | **Skyline · Second gap** |
| ![A Raiden GT keeps right of the solid line. The left pad has broken away under the sign.](screens/dream-guide-2.webp) | ![A Hayate R7 lines up with the boost pad on the narrow left lane. The right lane is wider.](screens/dream-guide-3.webp) |

## Finish, replay and retry

The road levels out before the finish, but the skyline stays upside down. The missing third chime sounds when the center of your car crosses the line. The 06 sign stays upside down in the mirror. Finish without a reset to turn it upright on the results poster. Both rescues and manual resets count as resets.

The standings freeze as you finish. Drivers across the line show a time, and those still racing show the distance left. Check your overtakes, lap times, routes and rescue count. **Retry** keeps your track, car and difficulty. **Race Setup** lets you switch tracks. Dream Race grants no XP or medals and leaves regular records, Time Attack ghosts, championship progress and garage paint intact.

![The Hayate R7 takes both gaps on the right and finishes without a reset. Only the sign in the mirror remains upside down.](screens/dream-clean.jpg)

Under **Highlights**, select **First wall ride**, **Choosing a line** or **Wake up** to jump to that moment. The replay keeps the last eight minutes. Earlier highlights show **Not recorded**.

## Reproducing the checks

Use Node.js 22.14 or later in the repository root. Run `npm ci` on a fresh checkout. Browser checks use Chrome by default. Set `$env:BROWSER_CHANNEL = 'msedge'` in PowerShell to use Edge.

| Command | Coverage |
| --- | --- |
| `npm test` | 120 Hz simulation, fixed lap count, AI traffic and lane choice, independent rescues, close finishes, replay positions, warnings, orientation, save isolation and existing events |
| `npm run smoke:dream` | Enter a six-car race from the main menu. Finish with two falls, retry without resets, then repeat the first run on Low with Reduce motion. Check camera angles, standings, replays, photos, audio, saved data and the settings restored on return to Circuit. |
| `npm run smoke:dream -- --course=1 --car=2` | Select a Raiden GT on the main menu and race at Ember Bay. Track indices run from 0 to 3 and vehicle indices from 0 to 8. Use 6 for SP, 7 for XR and 8 for H1. Both default to 0. Supports `--shots` and `--en`. |
| `npm run smoke:dream -- --shots --en` | Check the English UI and save screenshots to `.qa/dream/en/`. Omit `--en` to check Simplified Chinese. |
| `npm run smoke -- --lap` | Production build, existing events, gamepad and touch input, ghosts, saves and reloads |
| `npm run balance` | Compare regular events across cars, difficulty levels and input methods. |
| `npm run balance -- --dream --details` | Run 324 races across four tracks, nine vehicles, three difficulties and three driving patterns. Take the right lane, fall twice or aim for the left pad with expert gamepad input. Report position, overtakes and rescues for each race. |

Run `npm run smoke:dream -- --docs` and `npm run smoke:dream -- --docs --en` to refresh the Neon Central screenshots in both languages. The browser checks use a dedicated test page and a fixed simulation clock. The test driver stays out of the release builds.

Dream Race shares each track's cover and thumbnail with the other modes. Switching cars keeps the same cover. Solo and multiplayer races use each vehicle’s saved garage paint. Run `node scripts/covers.mjs` for the four track covers or add `--dream-guide` for final-lap landmarks. The script writes previews to `.qa/covers/`.

## V1.2.4 simulations with all nine vehicles

The Mira SP, Cinder XR and Pulse H1 can race on all four tracks. The H1 follows the road surface through wall rides and inverted sections. Gaps still trigger rescues. Follow the solid line on the final lap.

The automated drivers completed 324 races across nine vehicles, four tracks and three difficulties. The gamepad script taking the left boost pad won 35 of 36 Expert races, including all 12 runs with the three new vehicles. All 108 deliberate two-fall runs triggered exactly two rescues.

## V1.2.2 release checks

| Area | Result |
| --- | --- |
| Automated tests | 211 frontend and game tests and 8 Rust tests passed. Simulations completed for the regular events, Duel and Knockout. |
| Dream Race | All 108 runs across four tracks, three cars and three difficulty levels finished. All 36 right-lane runs and 36 left-pad runs were clean. Each of the 36 deliberate double falls triggered two rescues. |
| Browser | Chrome covered Neon Central in Chinese and Ember Bay in English. Edge covered Sector Zero in Chinese and Skyline in English. Each track passed checks for rescues, clean finishes, Reduce motion, replay and isolation from regular event saves. |
| Windows x64 release | Checks covered offline launch, photo export, a full Time Attack, replay seeking and restoring the profile and ghost after restarting. The browser and desktop runs both took 52.424 seconds with the same assists. |
| Android release | Installing over GitHub's V1.2.1 APK on an Android 16 emulator preserved the Chinese interface and Raiden GT selection. The Ember Bay Dream Race checks covered launch, touch acceleration, changing views, pausing and resuming with Back, and automatic pause after switching apps. |

These checks used automation or emulator input. Physical phones, hardware gamepads and player comfort during rolls still need testing.

## Development test records

These results come from development builds before release. All recorded finishes used simulated input. On Windows and Android, scripts read the map and speed on screen and drove with a virtual gamepad. Sustained performance on physical phones, physical controller feel and player comfort during rolls still need hands-on testing.

### Four tracks and six cars on the grid

| Area | Observations |
| --- | --- |
| Laps and cars | All three cars carried over from the main menu through setup, driving, replay and retry. All four tracks enforced three laps, including when loading older saves. |
| Simulated races | All 108 combinations of four tracks, three cars, three difficulties and three input patterns finished. The 36 right-lane runs and 36 left-pad runs needed no rescues. Each of the 36 deliberate double falls triggered two rescues. |
| Traffic and finishes | Cases included crossing side by side, falls after contact, simultaneous rescues, blocked rescue points, cars on different laps and two cars finishing in one simulation step. |
| Chrome and Edge | Both languages on every track, keyboard, simulated gamepad, touch, portrait and landscape layouts, Reduce motion, post-race replay and retry |
| Windows x64 | Offline WebView2 test build. A Raiden GT fell once, took the first gap on the right and the second on the left and finished in 2:20.737. All three highlights and retry were checked. Regular event progress stayed intact. |
| Android | Android 16 emulator. Checks covered touch launch, camera changes and pause. A Velora VX took both gaps on the right and finished in 2:10.412 with no rescues. Driver names and distances were also checked at 800 × 360. |

### Earlier Neon Central prototype

These checks covered the single-car version before the extra tracks and AI grid.

| Area | Observations |
| --- | --- |
| Three cars | Each car took both routes at the second gap with a clean run and a two-fall run on each route. All 12 finishes recorded nine splits in order. |
| Hayate R7 comparison | Starting from the same car state at 320 m, identical inputs through 800 m produced matching trajectories on laps one and two. The left pad added 24 nitro units each time. It was disabled on lap three. |
| Gaps and resets | The car center was safe on the boundary. Moving 1 cm into the gap triggered a rescue. Tests covered reverse entry, cutting across the gap, hitting a pad in the same frame, pausing mid-rescue, repeated resets and seeking in replay. |
| Chrome and Edge | Complete races in both languages. The two-rescue runs matched in lap times, routes and rescue counts on High and on Low with Reduce motion. Checks included keyboard events, simulated gamepad, multitouch, all four driving cameras and both screen orientations. |
| Windows x64 | Offline WebView2 test build. A Raiden GT fell once, then went right and left. Checks covered the three highlights, retry, a regular Time Attack and reloading a save after restart. |
| Android | Android 16 emulator, debug build with a separate package name. Checks covered touch launch, throttle, camera switching and the system Back button to pause and resume. A Velora VX took both gaps on the right without a reset, replayed the wall ride and retried. |

## First-time player study

No human playtest results are available yet. Invite five players who have seen no guide or video to try independently. Give no hints about the safe side. After each player's first encounter with gap one on the final lap and before their second attempt, ask which side is safe and what helped them decide. The target is at least four correct answers. For any confusion or discomfort, record the lap, nearest landmark and camera. Review the timing of the warning, the amount of rotation and the view of the road.

| Player | Device and controls | Camera and Reduce motion | First choice and reason | Identified safe side before retry? | Where confusion or discomfort occurred |
| --- | --- | --- | --- | --- | --- |
| 01 | | | | | |
| 02 | | | | | |
| 03 | | | | | |
| 04 | | | | | |
| 05 | | | | | |

# NightRush · Release roadmap

[简体中文](README.md) · English · [Back to NightRush](../../README.en.md) · [V1.2 acceptance checklist](v1.2.en.md)

The current stable release is **[V1.2.9 · Voice Chat and Cockpits](https://github.com/Stranger6699/NightRush/releases/tag/v1.2.9)**. Downloads include a portable Windows x64 build, an Android APK and an optional standalone Windows server. Two to five players can race over LAN or on a self-hosted server.

V1.2.9 adds [room voice chat](../MULTIPLAYER.en.md) with separate mic, speaker and per-driver controls. Inspect the [interiors](../screens/interior-en.jpg) of all nine vehicles and race on five tracks with updated lighting and materials. Set a race frame rate limit, save separate online and solo layouts and play in landscape on mobile.

V1.2.8 adds [Shattered Space](../../README.en.md#how-to-race-in-shattered-space). Each lap has two rifts connecting a random selection of five tracks. Race five AI drivers or share the route with friends. Race Setup now groups the seven modes under Arcade and Training. [Multiplayer guide](../MULTIPLAYER.en.md) · [Screenshots](../ART.en.md)

V1.2.7 adds [offline co-driver calls](../../src/audio/README.en.md) in English and Mandarin. In multiplayer, drivers can see each other’s garage customizations and identify rivals by name and seat number. New profiles start with Auto throttle and Virtual stick. Upgrading preserves saved choices. [Multiplayer test report in Chinese](../MULTIPLAYER-TESTS.md)

V1.2.6 adds a fifth Circuit track, [Aurora Pass](../../public/covers/track-4.webp). Race the 12 km route solo or with friends. Optional [Danger Mode](../../public/covers/track-4-danger.webp) adds blackouts, ice, rockfalls and avalanches. Nitro now lights up the car and road, with airflow and exhaust colors that follow the car’s paint.

In V1.2.5, drivers can rotate a car in the room, suggest a track to the host and review the last race after returning. Touch steering offers Arrows, Virtual stick and Swipe. [Multiplayer guide](../MULTIPLAYER.en.md) · [Touch controls](../ANDROID.en.md#two-thumb-controls) · [V1.2.5 multiplayer test report in Chinese](../MULTIPLAYER-TESTS.md)

Since V1.2.2, the garage has gained the Kaze RS, Astra S9, Lumen LM, Mira SP, Cinder XR and Pulse H1. All nine vehicles are available from the start. [In-game views of the new vehicles](../ART.en.md) · [V1.2.0 test report](../V1.2-TESTS.en.md)

V1.3 through V2.0 are planned releases. The numbers indicate the order of delivery. The tuning values are starting points for playtesting. Release dates and development times are still open. Each plan ends with an acceptance checklist.

## Five releases

| Release plan | What players get | First playable scenario |
| --- | --- | --- |
| [V1.2 Driving Update](v1.2.en.md) | Five driving and interface improvements, eight audiovisual upgrades, five distinct rivals, Knockout and Duel | Chase the pack for two laps in the rain at Neon Central. Switch to Cockpit and pass the leader on the final lap. |
| [V1.3 NightRush Career](v1.3.en.md) | Four chapters with 20 events from sunset to dawn, boss races, achievements, level rewards, daily challenges and replay highlights | Use the slipstream to pass at Ember Bay, beat SORA and apply a sunset gradient paint job. |
| [V1.4 Performance Tuning](v1.4.en.md) | New cars, six categories of performance parts, appearance kits, car mastery, test drives and separate record groups | Try two setups on the same Hayate R7, one for straights and one for linked turns. |
| [V1.5 City Crisis](v1.5.en.md) | Weaving through traffic, police pursuits, timed checkpoints, reversed tracks and weather that affects handling | Break through a roadblock in the rain at Neon Central, pull away and cross the line. |
| [V2.0 Open City](v2.0.en.md) | Free driving across four districts, hidden garages and events, cross-district pursuits, friends' ghosts and multiplayer rooms | Drive from Neon Central to Ember Bay and try different routes to the same bridge. |

## Standalone events

- [Real-time racing for 2–5 friends](concepts/friends-multiplayer.md) shipped in V1.2.4. The host sets the track, mode (Circuit, Dream Race or Shattered Space) and lap count, and can see each player's preferences. The design notes are in Chinese.
- [02 · Shifted City](concepts/02-shifted-city.md) is a proposal with no scheduled release. Change lanes to line up two half-moons and reveal a shortcut. The design notes are in Chinese.
- [06 · Dream Race](../DREAM-RACE.en.md) shipped in V1.2.2 as **Before You Wake**. Race five rivals on four tracks at three difficulty levels. Ride the wall, drive upside down and follow the solid lines past the gaps on the final lap.

## V1.2 delivery sequence

1. **Handling.** Record the original version with the same car, route and inputs. Tune steering, turn cues, slipstream charging, Perfect Start and Perfect Exit.
2. **Competition.** Give the five rivals distinct strategies. Compare Circuit, Knockout and one-on-one Duels on the same route.
3. **Sound and visuals.** Deliver lens droplets, spray from puddles, tunnel exposure, tire smoke and skid marks, collision damage, street activity, final-lap music and a first-person cockpit.
4. **Acceptance.** Check all three cars and four tracks, quality settings and input devices, save upgrades, replays and offline builds. All four steps belong to V1.2.

## How the releases fit together

| Foundation | How the next release builds on it |
| --- | --- |
| V1.2 introduces driving techniques, rival behavior and race event timestamps. | V1.3 uses these to evaluate objectives, pick replay highlights and schedule appearances by the five rivals. |
| V1.3 adds career progress, levels and cosmetic rewards. | V1.4 keeps earned rewards in the garage and tracks driver level separately from mastery of each car. |
| V1.4 locks in a setup at the start and records stock and tuned results separately. | V1.5 reproduces wet braking, collisions and pursuit outcomes with the same setup. |
| V1.5 introduces traffic, weather, pursuits and route gates. | V2.0 extends driving conditions and events to intersections and routes across districts. |

## Checks for every release

- [ ] **Player progress.** Start with a new profile and with a test profile matching the previous version's save format. Verify the garage, earned rewards, records, ghosts and unfinished seasons. Restart and confirm rewards are only granted once.
- [ ] **Comparable results.** Version the rules whenever a change affects lap times or scores. Keep historical records available. Compare results directly only when the track and mode match and the rules are compatible.
- [ ] **Controls and readability.** Complete the main flow using a keyboard, a standard gamepad and a touchscreen. Check essential cues with audio muted, on Low quality and with Reduce motion enabled.
- [ ] **Offline play and performance.** Compare versions on the same device with the same settings. Record frame times, locations of stutters and memory trends. Launch single-player content with the network unavailable.

### Development checks

From the repository root, run `npm test` and `npm run balance`. Use `npm run balance -- --formats` for Duel and Knockout, then `npm run smoke -- --lap` for the browser flow. For Dream Race, run `npm run balance -- --dream` and `npm run smoke:dream`.

Build the new desktop package and run `npm run smoke:desktop -- --lap`. See the [Windows packaging guide](../DESKTOP.en.md) for builds, save upgrades and screenshot updates. Follow the [Android guide](../ANDROID.en.md) to check the APK signature, landscape display, system Back button and pause state after switching apps in solo play. Run `npm run smoke:online` for a multiplayer race with two browser clients and `npm run smoke:voice -- --lap` for voice chat and reconnection. Cover new gameplay with automated tests and human playtests.

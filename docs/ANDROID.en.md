# NightRush V1.2.9 · Android installation and touch controls

[简体中文](ANDROID.md) · English · [Back to NightRush](../README.en.md)

**[Download the V1.2.9 Android release](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-1.2.9-android.apk)** · [SHA-256 checksum](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-1.2.9-android.apk.sha256)

You'll need Android 10 or later, Android System WebView 105 or later and graphics hardware that supports WebGL 2. You can race solo offline. All nine vehicles are available immediately, including [two convertibles and the Pulse H1 hoverbike](ART.en.md).

The app name on your home screen and the Android dialogs for WebView updates and graphics interruptions follow your device language. The language you choose in NightRush controls both the interface and the co-driver voice.

**Landscape throughout.** Menus and races stay in landscape. If Android keeps a portrait window on a large screen or in split-screen mode, the game rotates the picture and touch targets together and accounts for display cutouts and window title bars. You can hold the phone sideways in either direction.

The audio settings and virtual stick screenshots show V1.2.7. The main menu and Quick Race screenshots show V1.2.9. Dream Race setup shows V1.2.2. All screenshots were captured on an Android 16 emulator at 1600 × 720. Control positions may vary with screen shape and system navigation settings.

## Installation and your first race

1. Open the APK on your phone and follow the installation prompts. If the previous version was signed with the same key, select **Update** to keep your progress. **Uninstalling the app or clearing its data deletes your local save.**
2. Launch NightRush and turn your phone to landscape in either direction. Choose English or 简体中文 on the main menu or under **Settings → Display** (游戏设置 → 显示与画面). The game remembers your choice. Tap the arrows on either side of the car name to switch cars. Tap **Quick Race** at the bottom left to start immediately or **Race** to choose a track and mode.
3. For a **Perfect Start**, press **Throttle** at the bottom right when the last countdown light turns yellow and hold until green. This works even with **Auto throttle** on.

![V1.2.9 Android main menu with the Velora VX selected and Quick Race at the bottom left](screens/android-menu-v129-en.png)

**Upgrading from V1.2.8.** We installed V1.2.9 over the GitHub release of V1.2.8 on an Android 16 emulator. The Chinese interface and selected Velora VX persisted across a restart. We started a [Quick Race on Neon Central](screens/android-quick-v129.png) without microphone permission and paused it with the system Back button.

**Inspect the interior.** Open **Garage → Interior**, drag to look around and pinch to zoom. Tap the arrows beside the vehicle name to switch cars. Try the Driver, Console, Door and Seats views. On the Pulse H1 you can inspect the gauges, gloves and saddle.

**Offline co-driver.** Under **Settings → Audio**, tap **Preview call** to hear a turn call in English or Mandarin. **Co-driver voice** defaults to 85%. Set it to 0% to silence the voice while keeping the regular alert tones.

![V1.2.7 on Android 16 with co-driver volume at 85% and Preview call available](screens/android-voice-en.png)

**Upgrading from V1.2.6.** On an Android 16 emulator, installing V1.2.7 over V1.2.6 preserved the selected language, Velora VX, manual throttle and Swipe steering. The new voice volume setting persisted after a restart. Returning from the home screen paused the solo race. The emulator ran without audio output, so the test covered the controls and saved settings only.

## Race setup and Shattered Space

Tap **Race**. **Arcade** includes Circuit, Dream Race and Shattered Space. **Training** includes Time Attack, Drift, Knockout and Duel. Each category remembers its last setup for the current session.

Under **Arcade → Shattered Space**, choose a difficulty and 1–3 laps, then tap **Start Race**. You and five AI rivals start on one of five tracks at random. Each lap has two rifts. Each one independently picks one of the other four tracks, so the second may lead back to the first track.

Watch for the destination and distance. Drive through the rift across the road to switch tracks automatically. No extra tap is needed. You keep your speed, steering, nitro and lap percentage. Roadside and distant rifts only show scenery. **Settings → Display → Reduce motion** freezes the shards and turns off refraction.

In solo play, press Back and tap **Restart** to retry the same route. At the finish, tap a crossing to replay it or **New Route** for another draw. Shattered Space awards no XP or medals and leaves personal records and Grand Prix standings unchanged.

## Dream Race

To try **Before You Wake**, pick a car and tap **Race → Arcade → Dream Race**. All four tracks run for three laps. Steer relative to your car, even on the wall or upside down. On the last lap, stay right at the first gap. Pick a side before the second gap and follow the solid lines. To keep the horizon level, enable **Reduce motion** under **Settings → Display**. [See the route for each track](DREAM-RACE.en.md).

![V1.2.2 Dream Race setup with the Raiden GT at Ember Bay on Normal. Start Race is at the bottom right.](screens/android-dream-en.png)

## Aurora Pass

Open **Race → Arcade → Circuit** and choose **05 · Aurora Pass**. Try a lap in clear weather first, then enable **Danger Mode**. Watch for ice, falling rocks and a possible avalanche near the summit. Enable **Settings → Display → Reduce motion** to suppress flickering lights, electrical arcs and blowing snow. Road hazards stay active.

![Velora VX cockpit and touch controls on the Aurora Pass starting grid in Danger Mode, Android 16 emulator](screens/android-aurora.png)

On an Android 16 emulator, we installed V1.2.6 over the V1.2.5 GitHub release, selected Aurora Pass, enabled Danger Mode and accelerated from the cockpit using touch controls. Frame rates and heat on physical phones remain untested.

## Racing with friends

Two to five drivers on Windows and Android can race together in Circuit, Dream Race or Shattered Space. If everyone uses the same multiplayer rules, join the same trusted network and open **Multiplayer → LAN**. One player taps **Create room**. Friends enter the six-digit code and tap **Join room**. The host should keep the game in the foreground.

Stable releases V1.2.4 through V1.2.9 can share a room with all nine vehicles. For **Shattered Space**, every driver and the LAN host or standalone server need V1.2.8 or later. The host chooses **Race settings → Shattered Space** and a lap count. Everyone follows the same route and crosses each rift on arrival. Before inviting a friend on an older version, switch to a mode and track everyone supports and choose **Apply settings**.

**Aurora Pass** in Circuit requires V1.2.6 or later for every driver and the server. To see each other’s garage customizations, both drivers and the server need V1.2.7 or later. Names and seat numbers above nearby cars help you tell matching vehicles apart.

For remote play, connect to the same standalone server. If friends use different rules, use the V1.2.9 standalone server and choose vehicles supported by everyone in the room. See the [multiplayer guide](MULTIPLAYER.en.md) for supported rules and hosting instructions.

### Voice chat

To talk with a friend, update both games and the LAN host or standalone server to V1.2.9. Drivers on older versions can still join compatible races.

- **Listen only.** Your mic starts off when you join. Listening requires no microphone permission. Tap the speaker to toggle team audio. Open **Voice settings** to adjust **Voice volume** (85% by default) or mute individual drivers.
- **Speak.** Tap the microphone in the room or during a race and allow recording when Android asks. If you denied access earlier, enable the microphone in Android's app permissions for NightRush, then tap the mic again in the game. You can still speak with the team speaker off.
- **Return to the game.** Switching apps, muting the game or losing the connection turns off your mic. Tap it again to speak after you return, unmute or reconnect.

## Two-thumb controls

New profiles start with **Auto throttle** on and **Virtual stick** for touch steering. Upgrading keeps your saved choices.

![V1.2.7 on Android 16 with the virtual stick on the left and Auto throttle on the right](screens/android-stick-en.png)

| Action | Touch controls |
| --- | --- |
| Steer (default) | Use your left thumb to move the virtual stick at the bottom left. Lift to recenter. |
| Accelerate and brake | With **Auto throttle** on, the car accelerates at green. Braking takes priority. Press **Brake** before a turn or hold it past a full stop to reverse. |
| Drift and use nitro | Press **Drift** as you steer, then hold **Nitro** on the way out of the corner. The blue bar below Nitro shows the amount left. |
| Look around and reset | Tap **View** to change cameras. Hold **Rear** to check behind you and release to return. Tap **Reset** if you're stuck. |
| Pause and take photos in solo play | Tap the pause button on the right or press the system Back button. Choose **Photo Mode → Save Photo**. Look for the PNG under `Pictures/NightRush` in your gallery. |

Open **Settings → Controls → Touch steering** from the main menu or pause menu. The game remembers your choice.

- **Arrows** let you hold an arrow to steer and slide across to change direction.
- **Virtual stick** uses the center of the stick at the bottom left. Press farther from the center to turn more sharply.
- **Swipe** uses the spot where your thumb lands as the center. Start on a clear area of the left half of the screen or on the swipe pad. Drag farther left or right to turn more sharply.

Both the stick and swipe pad recenter when you lift your thumb. Under **Settings → Driving**, use **Stick sensitivity** to fine-tune small turns in either mode. **Button sensitivity** controls how quickly you reach full steering lock when you hold an arrow.

The map sits near the upper left beside the standings, above your steering thumb. Open **Settings → Controls → Touch layout** to move the map, gauges, timer and driving controls. Adjust each item's size (70% to 160%) and opacity (20% to 100%). Tap the item name in the toolbar to select the countdown and other items. Tap the four-way arrow to fine-tune the position, then tap **Save layout**. Leaving the editor with the system Back button discards unsaved edits.

**Online touch layout.** Multiplayer follows your solo layout by default. Open **Controls → Online touch layout** to position the team list, microphone and speaker separately. During an online race you can also choose **Edit layout** in the race menu. The race clock keeps running. To follow your solo layout again, tap the item name in the toolbar, choose **Use solo layout** and save.

The stick and swipe pad share their position, size and opacity. Switching back to arrows restores your previous arrow layout. In Cockpit view, the built-in map and gauges stay on the vehicle's dashboard.

To accelerate manually, turn off **Auto throttle** under **Settings → Driving** and hold **Throttle** during the race.

## Frame rate and the Back button

Under **Settings → Display → Race FPS limit**, choose 30, 60 (default), 90, 120 or **Uncapped**. The setting applies to races, replays, Photo Mode and results. Actual performance depends on your screen's refresh rate and device. If the game stutters, try 30 FPS, set quality to **Low** and turn off **Neon bloom**. The default **Auto** setting starts at up to roughly 920,000 pixels and adjusts the resolution based on frame rate.

Pressing Back on the pause menu resumes a solo race. In other menus it takes you back one level, and on the main menu it opens an exit confirmation. Switching apps pauses solo races. The multiplayer clock keeps running in the background. If you quit or Android stops the process, unfinished solo races are lost.

## Building the APK

Install Node.js 22.14 or later, JDK 17, Android SDK Platform 36, Build-Tools 35.0.0 and Platform-Tools. Point `JAVA_HOME` to the JDK and `ANDROID_HOME` to the SDK. The default Windows SDK location is `%LOCALAPPDATA%\Android\Sdk`.

Run these commands from the NightRush repository root. The first build downloads dependencies.

```powershell
npm ci
npm run apk
```

The script builds the Vue and Three.js frontend, then runs the Gradle Wrapper to generate a signed release APK and matching `.sha256` file in `release/android/`. The package name is `com.nightrush.game`. AndroidX WebKit loads the game assets from the APK. The version name comes from `package.json`. The Android `versionCode` for V1.2.9 is `10211`. Increment it in [android/build.gradle](../android/build.gradle) before each release.

**Back up the signing key.** The first build creates `release.p12` and `password.txt` in `.android/nightrush/` under your home directory. Keep an encrypted backup of both files together. Never upload them, commit them or include them with the APK. When changing build machines, restore that directory before building. An APK signed with a new key cannot update an installation signed with the old one.

## Verifying the APK

Run these commands on a Windows development machine with `ANDROID_HOME` set and one test device connected. Before publishing an update, also run `apksigner verify --print-certs` on the previous APK and compare the SHA-256 fingerprints of the signing certificates. They should match.

```powershell
$apk = 'release/android/NightRush-1.2.9-android.apk'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne ((Get-Content -LiteralPath "$apk.sha256") -split '\s+')[0]) {
    throw 'APK checksum mismatch'
}
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --verbose --print-certs $apk
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk
```

After installing, start the app from a cold launch with the phone upright. Check both landscape orientations, then hold the phone upright again. Confirm the game stays in landscape and touch targets align with the icons. Adjust and save the touch layout, start a Dream Race, accelerate and steer at the same time, then switch to Cockpit. Press Home and reopen the game from the launcher. It should return to the pause menu for the same race. Check that you can save a photo and that the game remembers your selected car, FPS limit and touch layout after a restart.

Join the same room on two devices. Check that listening alone needs no permission, then test denying and granting microphone access, muting one driver during a race and automatic mic shutdown when switching apps. Save an online layout and check that the solo layout stays unchanged.

For Shattered Space, run one lap and check both crossings. Verify that you can steer continuously, that lap progress carries over and that both crossing cards open replays at the finish.

# NightRush V1.2.6 · Android installation and touch controls

[简体中文](ANDROID.md) · English · [Back to NightRush](../README.en.md)

**[Download the Android APK](https://github.com/Stranger6699/NightRush/releases/download/v1.2.6/NightRush-1.2.6-android.apk)** · [SHA-256 checksum](https://github.com/Stranger6699/NightRush/releases/download/v1.2.6/NightRush-1.2.6-android.apk.sha256)

You'll need Android 10 or later, Android System WebView 105 or later and graphics hardware that supports WebGL 2. You can race solo offline. All nine vehicles are available immediately, including [two convertibles and the Pulse H1 hoverbike](ART.en.md).

The app name on your home screen and the Android dialogs for WebView updates and graphics interruptions follow your device language. The language you choose in NightRush applies to the in-game interface.

The main menu is from V1.2.4, the Dream Race setup screen from V1.2.2 and the cockpit from V1.2.1. All three screenshots were captured on an Android 16 emulator at 1600 × 720. The controls may sit in slightly different positions depending on your screen shape and system navigation settings.

## Installation and your first race

1. Open `NightRush-1.2.6-android.apk` on your phone and follow the installation prompts. If the previous version was signed with the same key, select **Update** to keep your progress. **Uninstalling the app or clearing its data deletes your local save.**
2. Launch NightRush and turn your phone to landscape in either direction. Choose English or 简体中文 on the main menu or under **Settings → Display** (游戏设置 → 显示与画面). The game remembers your choice. Tap the arrows on either side of the car name to switch cars. Tap **Quick Race** at the bottom left to start immediately or **Race** to choose a track and mode.
3. When the last countdown light turns yellow, press and hold **Throttle** at the bottom right. Time it right for a **Perfect Start** and a free boost.

![V1.2.4 Android main menu with Multiplayer on the left and vehicle selection arrows on either side of PULSE H1](screens/android-h1-en.png)

To try **Before You Wake**, pick a car and tap **Race → Dream Race**. All four tracks run for three laps. The steering arrows follow the driver's left and right, even on the wall or upside down. On the last lap, stay right at the first gap. Pick a side before the second gap and follow the solid lines. To keep the horizon level, enable **Reduce motion** under **Settings → Display**. [See the route for each track](DREAM-RACE.en.md).

![V1.2.2 Dream Race setup with the Raiden GT at Ember Bay on Normal. Start Race is at the bottom right.](screens/android-dream-en.png)

## Aurora Pass

Open **Race → Circuit** and choose **05 · Aurora Pass**. Try a lap in clear weather first, then enable **Danger Mode**. Watch for ice, falling rocks and a possible avalanche near the summit. Enable **Settings → Display → Reduce motion** to suppress flickering lights, electrical arcs and blowing snow. Road hazards stay active.

![Velora VX cockpit and touch controls on the Aurora Pass starting grid in Danger Mode, Android 16 emulator](screens/android-aurora.png)

On an Android 16 emulator, we installed V1.2.6 over the V1.2.5 GitHub release, selected Aurora Pass, enabled Danger Mode and accelerated from the cockpit using touch controls. Frame rates and heat on physical phones remain untested.

## Racing with friends

For Aurora Pass, use V1.2.6 for the host, all drivers and any standalone server. Switch to an original track before inviting a V1.2.4 or V1.2.5 driver.

Two to five drivers on Windows and Android can race together in Circuit or Dream Race. If everyone uses the same multiplayer rules, join the same trusted network and open **Multiplayer → LAN**. One player taps **Create room**. Friends enter the six-digit code and tap **Join room**. The host should keep the game in the foreground.

For remote play, connect to the same standalone server. If friends use different rules, use the V1.2.6 standalone server and choose vehicles supported by everyone in the room. See the [multiplayer guide](MULTIPLAYER.en.md) for supported rules and hosting instructions.

## Two-thumb controls

![Charging nitro in the slipstream after passing VEX at Neon Central with Throttle held at bottom right](screens/android-race-en.png)

| Action | Touch controls |
| --- | --- |
| Steer (default) | Hold an arrow at the bottom left with your left thumb. Slide straight across to the other arrow to change direction. |
| Accelerate and brake | Hold **Throttle** with your right thumb. Lift off and press **Brake** before a turn. Keep holding Brake after stopping to reverse. |
| Drift and use nitro | Press **Drift** as you steer, then hold **Nitro** on the way out of the corner. The blue bar below Nitro shows the amount left. |
| Look around and reset | Tap **View** to change cameras. Hold **Rear** to check behind you and release to return. Tap **Reset** if you're stuck. |
| Pause and take photos in solo play | Tap the pause button on the right or press the system Back button. Choose **Photo Mode → Save Photo**. Look for the PNG under `Pictures/NightRush` in your gallery. |

Open **Settings → Controls → Touch steering** from the main menu or pause menu. The game remembers your choice.

- **Arrows** work as described above.
- **Virtual stick** uses the center of the stick at the bottom left. Press farther from the center to turn more sharply.
- **Swipe** uses the spot where your thumb lands as the center. Start on a clear area of the left half of the screen or on the swipe pad. Drag farther left or right to turn more sharply.

Both the stick and swipe pad recenter when you lift your thumb. Under **Settings → Driving**, use **Stick sensitivity** to fine-tune small turns in either mode. **Button sensitivity** controls how quickly you reach full steering lock when you hold an arrow.

Open **Settings → Controls → Touch layout**. Drag the throttle and steering controls within easy reach of your thumbs. Select a control to adjust its size (70% to 160%) and opacity (20% to 100%). The stick and swipe pad share these settings and their position. Switching back to arrows restores your previous arrow layout. Tap the four-way arrow to fine-tune the position, then tap **Save layout**. Pressing the system Back button discards unsaved edits.

To free up your right thumb for braking and nitro, enable **Auto throttle** under **Settings → Driving**. If the game stutters, go to **Settings → Display**, set quality to **Low** and turn off **Neon bloom**. The default **Auto** setting starts at up to roughly 920,000 pixels and adjusts the resolution based on frame rate.

Pressing Back on the pause menu resumes a solo race. In other menus it takes you back one level, and on the main menu it opens an exit confirmation. Switching apps pauses solo races. The multiplayer clock keeps running in the background. If you quit or Android stops the process, unfinished solo races are lost.

## Building the APK

Install Node.js 22.14 or later, JDK 17, Android SDK Platform 36, Build-Tools 35.0.0 and Platform-Tools. Point `JAVA_HOME` to the JDK and `ANDROID_HOME` to the SDK. The default Windows SDK location is `%LOCALAPPDATA%\Android\Sdk`.

Run these commands from the NightRush repository root. The first build downloads dependencies.

```powershell
npm ci
npm run apk
```

The script builds the Vue and Three.js frontend, then runs the Gradle Wrapper to generate a signed release APK and matching `.sha256` file in `release/android/`. The package name is `com.nightrush.game`. AndroidX WebKit loads the game assets from the APK. The version name comes from `package.json`. Increment `versionCode` in [android/build.gradle](../android/build.gradle) before each release.

**Back up the signing key.** The first build creates `release.p12` and `password.txt` in `.android/nightrush/` under your home directory. Keep an encrypted backup of both files together. Never upload them, commit them or include them with the APK. When changing build machines, restore that directory before building. An APK signed with a new key cannot update an installation signed with the old one.

## Verifying the APK

Run these commands on a Windows development machine with `ANDROID_HOME` set and one test device connected.

```powershell
$apk = 'release/android/NightRush-1.2.6-android.apk'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne ((Get-Content -LiteralPath "$apk.sha256") -split '\s+')[0]) {
    throw 'APK checksum mismatch'
}
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --verbose $apk
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk
```

After installing, start the app from a cold launch with the phone upright. Check both landscape orientations, then hold the phone upright again. Adjust and save the touch layout, start a Dream Race, accelerate and steer at the same time, then switch to Cockpit. Press Home and reopen the game from the launcher. It should return to the pause menu for the same race. Check that you can save a photo and that the game remembers your selected car and touch layout after a restart.

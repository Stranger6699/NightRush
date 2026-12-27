# NightRush V1.2.9 · Windows desktop

[简体中文](DESKTOP.md) · English · [Back to NightRush](../README.en.md)

## Running and upgrading

Download the [V1.2.9 Windows x64 portable ZIP](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-Windows-x64.zip), extract it completely into a new folder and double-click `NightRush-win32-x64/NightRush.exe`. The unsigned executable runs with your current account's permissions. It includes the interface, fonts, artwork, English and Mandarin co-driver calls, three original songs and their final-lap arrangements.

Choose English or 简体中文 on the main menu or under **Settings → Display** (游戏设置 → 显示与画面). The game remembers your choice on this device. To keep your save from an earlier stable V1.2 release, close the old game and launch the new version under the same Windows account.

![Main menu in the Windows V1.2.1 release](screens/title-en.jpg)

- Your PC needs WebGL 2 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download). If an offline PC needs the runtime, download Microsoft's x64 Evergreen Standalone Installer separately in advance. The ZIP excludes the runtime. Solo play works without a network connection, Node.js or a local server.
- Press **F**, **F11** or **Alt + Enter** to toggle fullscreen. Press **Alt + F4**, click the close button or choose **Quit** on the main menu to exit. Launching a second instance brings the existing window to the front.
- Stable releases save to `%LOCALAPPDATA%\com.nightrush.game` for the current account. The V1.2 release candidate saves to `%LOCALAPPDATA%\com.nightrush.game.rc12`. Both locations are separate from the release folder. Quit the game before replacing a release. The Vite development server and desktop game have separate saves.
- Press **V** during a solo race or replay to enter Photo Mode. Press **X** to save a PNG without the interface in the `NightRush` folder under Pictures.

### Inspect the interior and set a frame rate

Open **Garage → Interior**. Drag to look around and use the mouse wheel to zoom. Press **C** to cycle through five views and **R** to reset. On a gamepad, use the right stick to look around, **LT / RT** to zoom and **Y** to change views. Click the arrows beside the vehicle name to switch cars. Inspect each car's console, doors and seats, or the Pulse H1's gauges, gloves and saddle.

Under **Settings → Display → Race FPS limit**, choose 30, 60 (default), 90, 120 or **Uncapped**. The setting applies to races, replays, Photo Mode and results. Other 3D scenes have a 60 FPS limit. Actual frame rate depends on your display and PC. Physics and timing still run at 120 steps per second.

### Race setup and Shattered Space

Open **Race**. **Arcade** offers Circuit, Dream Race and Shattered Space. **Training** offers Time Attack, Drift, Knockout and Duel. Use Left or Right on the category row, confirm with **Enter** or gamepad **A**, then press Down to choose a mode. Each category remembers its last setup for the current session.

Open [**Race → Arcade → Shattered Space**](screens/shattered-setup-en.jpg), select a difficulty and 1–3 laps, then choose **Start Race**. You and five AI drivers start on one of five tracks at random. Each lap has two rifts. Each one independently picks one of the other four tracks, so the second may lead back to the first track.

Watch for the destination and distance, then [drive through the rift across the road](screens/shattered-space-en.jpg). You keep your speed, steering and nitro. Enter at 30% of a lap and arrive at 30% on the new track. Roadside and distant rifts only show scenery. Under **Settings → Display**, turn on **Reduce motion** to freeze the shards and disable refraction.

In solo play, press **Esc** and choose **Restart** to retry the same route. At the finish, select a crossing card to replay it or **New Route** for another draw. Shattered Space awards no XP or medals and leaves personal records and Grand Prix standings unchanged.

### Offline co-driver

The co-driver speaks English or Mandarin to match your interface language. Open **Settings → Audio → Preview call** to hear “One fifty, sharp left.” The distance is 150 meters from the start of the call. **Co-driver voice** defaults to 85%. Set it to 0% to silence the voice while keeping the regular alert tones. Calls stop during replays and in Photo Mode.

### Aurora Pass

Open **Race → Arcade → Circuit** and choose **05 · Aurora Pass**. Try a lap in clear weather first, then enable **Danger Mode**. Watch for ice, falling rocks and a possible avalanche near the summit. Enable **Settings → Display → Reduce motion** to suppress flickering lights, electrical arcs and blowing snow. Road hazards stay active.

### Racing with friends

On Windows and Android, check that everyone uses the same multiplayer rules. Join the same trusted network and open **Multiplayer → LAN**. One player selects **Create room**. Everyone else enters the six-digit code and selects **Join room**. Two to five drivers can race in Circuit, Dream Race or Shattered Space. Pressing Esc opens the menu while the race clock keeps running. The temporary room closes when the host leaves.

Stable releases V1.2.4 through V1.2.9 can share a room with all nine vehicles. For **Shattered Space**, every driver and the LAN host or standalone server need V1.2.8 or later. The host chooses **Race settings → Shattered Space** and a lap count. Everyone follows the same route and crosses each rift on arrival. Before inviting a friend on an older version, switch to a mode and track everyone supports and choose **Apply settings**.

**Aurora Pass** in Circuit requires V1.2.6 or later for every driver and the server. To see each other’s garage customizations, both drivers and the server need V1.2.7 or later. Names and seat numbers above nearby cars help you tell matching vehicles apart.

For remote play, connect to the same self-hosted server. If friends use different rules, use the V1.2.9 standalone server and choose vehicles supported by everyone in the room. See the [multiplayer guide](MULTIPLAYER.en.md).

### Voice chat

To talk with a friend, update both games and the LAN host or standalone server to V1.2.9. Drivers on older versions can still join compatible races.

- **Listen only.** Your mic starts off when you join. Listening requires no microphone permission. Click the speaker to toggle team audio. Open **Voice settings** to adjust **Voice volume** (85% by default) or mute individual drivers.
- **Speak.** Click the microphone in the room or during a race and allow access if prompted. If your mic won't turn on, unmute the game and check that Windows microphone privacy settings allow desktop apps to use it. You can still speak with the team speaker off.
- **Return to the game.** Switching windows, muting the game or losing the connection turns off your mic. Click it again to speak after you return, unmute or reconnect.

### Try Before You Wake

Pick a car on the main menu, then choose **Race → Arcade → Dream Race**. Race five opponents over three laps on any of the four tracks. Steer relative to your car, even on the wall on lap two and upside down on lap three. To keep the horizon level, enable **Reduce motion** under **Settings → Display**. [See how to clear the gaps on each track](DREAM-RACE.en.md).

### Customize driving controls and the HUD

New profiles start with **Auto throttle** on. Braking takes priority. For manual control, turn off **Auto throttle** under **Settings → Driving**. Upgrading keeps your saved throttle and steering settings.

Open **Settings → Controls** from the main menu or the pause menu.

- **Keyboard controls** — Select an action and press a new key, or press **Esc** to cancel. If another driving action uses that key, the two actions swap keys. Arrow keys still work, and menu and replay shortcuts stay the same.
- **Desktop layout** — Drag the on-screen buttons, map, gauges and timer. Adjust each item's size (70% to 160%) and opacity (20% to 100%). Click the item name in the toolbar to select the countdown or other items. Use the four-way arrow to fine-tune the position, then click **Save layout**. The game saves desktop and touch layouts separately on this device.
- **Online desktop layout** — Multiplayer follows your solo layout by default. You can adjust the team list, microphone and speaker separately. During an online race, press **Esc** and choose **Edit layout**. The race clock keeps running. To follow your solo layout again, click the item name in the toolbar, choose **Use solo layout** and save.
- **Touch steering** — New profiles use **Virtual stick** with a fixed center. You can also choose **Arrows** or **Swipe**. **Swipe** uses the spot where your thumb lands on the swipe pad or a clear area on the left half of the screen. Use **Stick sensitivity** under **Driving** to fine-tune both stick and swipe steering.

### Upgrading from V1.1

Close the old version and start the new version under the same Windows account. The stable release uses the V1.1 WebView2 save directory. On first launch, check your livery in **Garage**, unfinished season in **Grand Prix** and earlier results in **Driver Profile → Archive**. V1.2.0-rc.1 uses a separate preview profile. Its progress stays separate from the stable release.

The new save uses `nightrush.v1.r12` with `rules: "1.2"`. Ghosts use `nightrush.v1.r12.ghost.0` through `.3`. The original `nightrush.v1` save and old ghost keys remain intact. Open **Race → Training → Time Attack**. Finish one run, then start another to compare against your best ghost under the new rules.

### Migrating from Electron

Quit the old game before the first launch. Start the new version under the same Windows account. If WebView2 has no driver profile, the game attempts to import your profile, garage, settings, season, event records and ghosts matching your personal bests from `%APPDATA%\NightRush\Local Storage\leveldb`. Your existing photos remain available.

Rust opens the necessary database files read-only, copies them into memory and reads five game save keys from that copy. The frontend applies the existing save validation and preserves any newer profile. The two versions save independently from then on. The game skips migration for corrupt, unreadable or unusually large databases, or if the read times out. The original files stay in place. Check your new profile and records before deciding whether to keep the previous version.

## Building from source

On Windows x64, install Node.js 22.14 or later, stable Rust for `x86_64-pc-windows-msvc`, Visual Studio's **Desktop development with C++** workload and the Windows SDK. The first installation of npm and Cargo dependencies needs internet access. Run these commands in the folder containing `package.json`.

```powershell
npm ci
npm run dist
node scripts/archive.mjs --verify
```

`npm run build` checks frontend types and generates `dist/`. Then `npm run build:rust` runs Cargo under `src-tauri/`, embedding the frontend assets in `target/release/nightrush.exe`. The project uses Tauri's local asset protocol and statically links the C runtime for Windows x64. The icon comes from `public/icon.svg`. After editing it, run `npm run icon` to refresh the ICO and PNG files in source control.

Desktop commands look in the project's `.cache/rust/bin` first. If that directory is missing, they use the Rust toolchain on PATH. The source ZIP excludes local toolchains and build caches. Use Cargo's default target directory for builds.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start browser development with hot reload |
| `npm run desktop` | Rebuild the frontend, compile the Tauri debug build and launch it |
| `npm start` | Compile and launch the Tauri debug build with the existing `dist/` |
| `npm run package` | Build the Windows x64 release with instructions and licenses |
| `npm run package:server` | Build the standalone Windows x64 server ZIP and its SHA-256 checksum file separately |
| `npm run dist` | Repackage the game and generate the game ZIP, source ZIP and SHA-256 manifest |
| `node scripts/archive.mjs --verify` | Compare each file in the source, release folder and archives |

## Distribution and verification

Packaging and verification read the version from `package.json`. Stable builds go to `release/` and release candidates to separate versioned subfolders. The Vite development server, Tauri debug build and packaged game use the same race rules.

- `release/NightRush-Windows-x64.zip` contains `NightRush.exe`, the [English](How%20to%20Play.txt) and [Chinese](游玩说明.txt) player guides, `build.sha256`, the project's MIT License and third-party licenses. Keep the bundled license files with the game.
- `release/NightRush-Source.zip` contains the frontend, Windows, Android and multiplayer server sources, npm and Cargo lockfiles, the Gradle Wrapper, icons, audio, art, scripts, tests and documentation. Find the third-party license index at `third-party/licenses/INDEX.txt`.
- `release/SHA256SUMS.txt` lists checksums for both ZIP files. Run `Get-FileHash -Algorithm SHA256 -LiteralPath .\NightRush-Windows-x64.zip` in PowerShell and compare the hash.
- The optional [standalone Windows server](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-Server-win32-x64.zip) has a [separate checksum file](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-Server-win32-x64.zip.sha256). You can host a LAN room in the game without this download.

Quit the running game before repackaging. The packaging script prepares and checks the new build inside `release` before switching the release directory. If the old folder has extra files or modified content, it stays in a sibling folder named `.nightrush-old-*`. The archive script only replaces a complete set of verified archives marked as belonging to this project.

## Desktop bridge and testing

`src/desktop.ts` connects fullscreen, quitting and photo export to the existing `window.nightDesktop` interface. Tauri allows the game home page to reload and rejects external navigation and new windows. Window permissions cover reading and setting fullscreen, updating the title when the language changes and closing the main window. The Rust photo command accepts only PNG data. It checks file size, dimensions and image content, then creates a new file exclusively in Pictures using a timestamp and random identifier.

```powershell
npm test
npm run test:rust
npm run balance
npm run smoke -- --lap
npm run smoke:voice -- --lap
npm run smoke:desktop -- --lap
```

Run `npm run package` before desktop testing. The test launches the release EXE with a temporary WebView2 user directory and a separate legacy test folder. It checks desktop shortcuts, single-instance behavior, all three songs, driving, photos, quitting and reopening a save. The `--lap` option adds a full time trial, replay and ghost verification in the next race. Keep the game window in the foreground throughout the test. Screenshots stay in `.qa/desktop-*/`. The photo test moves only the specific photo it just created and verified.

Run `npm run smoke:desktop -- --rift` to check the five possible starting tracks in Race Setup, the first rift’s destination and the track after crossing. Use `npm run smoke:rift -- --shots` for a three-lap browser run with replay and restart checks.

`npm run smoke:voice -- --lap` uses multiple browser clients and simulated microphones to check two-way audio, individual mutes, reconnection, the finish and the return to the room. Separately, use the release EXE and a second device to check microphone permissions, call quality and automatic mic shutdown when switching windows.

To test a V1.1 upgrade, save a copy of the V1.1 EXE at `.qa/v1.1.0/NightRush.exe` before packaging. The test uses the old program to write a synthetic driver profile and ghost. It then opens the stable release with the same test directory and checks the garage, season, settings and legacy records. After restarting, it compares the old profile and ghost byte for byte and checks that the new save and ghost are still readable. The test folders are isolated from player saves.

```powershell
npm run smoke:desktop -- --lap --previous-exe .\.qa\v1.1.0\NightRush.exe
```

### Updating documentation screenshots

Run `npm run smoke:desktop -- --lap --docs` with a fresh test profile. It captures the main menu, garage, Grand Prix and race setup in both languages, plus nitro and the front tracking camera in Chinese.

Run `node scripts/roadtest.mjs --docs` for browser screenshots of the original four tracks, rival selection, the elimination countdown and Time Attack sectors. Add `--en` to capture the English versions and the Chase replay camera. Both scripts write to [screens](screens/) and use the suffix `-en.jpg` for English images. Regenerate the source archive after updating the images.

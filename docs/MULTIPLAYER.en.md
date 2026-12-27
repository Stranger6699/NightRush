# NightRush · Race with friends

[简体中文](MULTIPLAYER.md) · English · [Home](../README.en.md)

Race with **2–5 drivers** in **Circuit** on five tracks (1–3 laps), **Dream Race** on the original four (3 laps), or **Shattered Space** across randomly selected tracks (1–3 laps). The current version offers nine vehicles (R7, VX, GT, RS, S9, LM, SP, XR and H1). Each vehicle uses the paint, underglow, rims and decals saved in your solo garage. Friends can choose the same model and color. There are no AI drivers, collisions between vehicles or slipstream boosts. Watch out for guardrails on every track and gaps in Dream Race.

## V1.2.9 voice chat and online layouts

Voice chat requires **V1.2.9** on the LAN host or standalone server and on each driver’s device that sends or receives audio. You can still race on compatible older servers. If the game reports **Voice chat unavailable in this room**, check the server version first.

- **Listen.** You join with the microphone off by default. Listening requires no microphone permission. Tap the speaker to mute or restore team audio without changing your mic. Open **Voice settings → Voice volume** to adjust teammates’ voices separately from co-driver calls. The default is 85%. If you hear nothing, check the game's mute switch and master volume too.
- **Talk.** Tap your mic and allow access to talk hands-free. Tap again to stop. If you deny access, you can still listen. To speak, use the Windows or Android app, or open the game in a supported browser over HTTPS or on localhost. Opening the HTTP preview through another device’s LAN IP allows listening only.
- **Mute one driver.** Tap the mic beside a teammate in the lobby, race rankings or standings. Tap again to unmute. Sound waves indicate speech. Your choice affects only what you hear and survives reconnection to the same room. Leaving the room clears it.
- **Resume talking.** The microphone switches off when you mute the game, lose the connection or switch to another window or app. Tap the mic again to resume after you return, reconnect or unmute.

Voice chat uses the race connection, so you don't need to open another port. The LAN host or standalone server relays audio to listeners in the same room. The operator has access to that audio, so only open your mic in rooms you trust. The game saves voice volume locally under `nightrush.chat.volume`.

**Online layout** · Open **Settings → Controls** and choose **Online touch layout** or **Online desktop layout**. Multiplayer follows your solo layout until you save separate changes. The **Team list** and each driver's mic move and scale together and share one opacity setting. Adjust **My mic** and **Team speaker** independently. You can also select **Race menu → Edit layout** during a race. The clock keeps running. To follow your solo layout again, select the item name in the toolbar, choose **Use solo layout** and save.

## Modes and compatibility

**Shattered Space.** The host chooses the lap count under **Race settings → Shattered Space**. Guests can use **My suggestion**. The room shows **Random tracks** until the game draws a starting track from all five. Each lap has two randomly placed rifts. Each rift leads to a random pick from the other four tracks. You can revisit a track, and a race can finish without visiting all five.

Everyone follows the same route. Each driver crosses at their own pace. Enter a rift 30% into a lap and you'll emerge 30% into that lap on the next track, keeping your speed, nitro and angle to the road. Roadside rifts offer glimpses of other tracks. Drive through the rifts on the road to switch tracks. Reversing through a rift won't trigger it again.

**Version support.** Shattered Space requires V1.2.8 or later for every driver and the LAN host or standalone server. When an older driver joins, the room locks this mode and clears suggestions for it. If the host has already applied Shattered Space, switch to a mode everyone supports and apply the change before inviting older clients.

**New in V1.2.7.** Friends can see your garage paint, underglow, rims and decals. A name and seat number above each nearby rival help you tell identical cars apart. To share customizations, both drivers and the LAN host or standalone server need V1.2.7 or later.

**New in V1.2.6.** Aurora Pass adds a 12.00 km lap to Circuit. You can select the track when the server and every driver in the room support it. Shattered Space can also take you to Aurora Pass in normal weather.

In Circuit, the host can enable **Danger Mode** on Aurora Pass in the race settings. Everyone must ready up again after a change. The room shares the same electrical faults, ice, rockfalls and avalanche timing. Each driver can enable **Reduce motion** without changing traction or collisions. The switch stays locked if the server or any driver only supports regular Aurora Pass. To invite a driver on such a build, switch off Danger Mode and apply the settings first.

**Choosing a server.** Temporary LAN rooms require matching rules. Releases V1.2.4 through V1.2.9 share `1.2.4-online.1`. Aurora Pass requires V1.2.6 or later for every driver and the server. Switch to an original track before inviting a V1.2.4 or V1.2.5 driver. For friends on earlier test builds, use the V1.2.9 standalone server and choose vehicles everyone supports.

## Play on the same network

1. Check that everyone uses the same multiplayer rules. Connect your Windows or Android devices to the same trusted Wi-Fi or wired network. Open **Multiplayer → LAN** in the installed game. You can play without installing a separate server or entering an address.
2. One player selects **Create room** and shares the six-digit code. The host's device runs the race. Keep the game in the foreground. The room closes when the host leaves or closes the game.
3. Friends enter the **Room code**, including any leading zeros, and select **Join room**. You can also paste a full invite into the code field. The game searches only when you join and connects automatically when it finds a match. It keeps the temporary address and certificate fingerprint out of **Saved servers**.

**Can't find the room?** Check the room code and multiplayer rules ID. Make sure the devices share an IPv4 subnet and can communicate with each other. Guest Wi-Fi, client isolation or a firewall can block discovery broadcasts on UDP 8789. The host uses TCP 8787 by default and picks a free port if necessary.

If only broadcasts are blocked, ask the host to select **Copy invite**. Choose **Connect manually**, paste the invite into **Server address** and select **Save & select**. Verify the fingerprint with the host before joining.

Use room codes only on a trusted LAN. The game checks the room code and a random query ID in each reply, then checks the secure WebSocket (WSS) certificate against the temporary fingerprint. A six-digit code alone cannot prove the host's identity. If two rooms share a code, ask one host to create a new room.

## Play over the internet or use a standalone LAN server

1. Ask one person to run a [public server](#host-a-public-server) for remote friends or a [standalone LAN server](#run-the-windows-lan-server) for local play. The operator can race on the same PC. Whoever creates the room becomes its host.
2. Under **Settings → Multiplayer**, enter the operator's address and an optional local alias. The game expands `host:port` to `wss://host:port/ws`. Choose **Test connection** to check compatibility and latency, then **Save & select**. A check mark identifies the selected server for each mode. Leave your room before switching servers.
3. For remote play, open **Multiplayer → Online**. If you have no server selected, the game opens **Server settings** first. For a standalone LAN server, choose **Multiplayer → LAN → Connect manually** in the installed game. On the first manual LAN connection, compare the SHA-256 fingerprint with the operator over a trusted channel. Select **Cancel** if it differs.
4. Select **Create room** and share the six-digit code. Friends select the same server, enter the code with any leading zeros and choose **Join room**. Alternatively, paste the invite into **Room code**, check the address and join. There is no public room list.

## Start and finish a race

1. **Select car** lets you inspect one 3D model at a time with its garage customizations. Use the left and right arrows or **Previous** and **Next**. Drag to rotate, expand the preview, or press C to turn and R to reset. Compare performance, then select **Use car**. Browsing and cancelling preserve your ready status. Confirming a change clears only yours.
2. Under **Race settings**, the host picks a mode or loads a suggestion from the group. Fixed tracks show the route, distance and difficulty. In Shattered Space the host chooses only the lap count. **Apply settings** publishes the selection. A change clears everyone's ready status. Other drivers can use **My suggestion → Send to host** and can change or withdraw their suggestion even after selecting **Ready**.
3. With at least two drivers and everyone ready, the host selects **Start race**. The loading screen shows the track, mode, laps, progress and number of drivers loaded. Circuit and Dream Race allow 45 seconds for loading. Shattered Space reveals the starting track here and allows up to 90 seconds to preload tracks so drivers can cross rifts without a loading screen. The race uses each driver's confirmed car.

- **Driver names** appear above nearby opponents’ cars alongside their seat numbers. Your own name stays in the rankings and is hidden above your car.
- **During the race**, press Esc or Back to open your local menu. The clock keeps running. After a dropped connection, the game tries to reconnect automatically and holds your seat for 15 seconds. Leaving voluntarily releases it immediately. Leaving before the finish counts as a DNF.
- **On a standalone server**, if the host leaves, the driver who has been in the room longest and is still online takes over. Restarting the server closes every room.
- **At the finish**, you see your position, total time and best lap first. Select **View standings** for live or final results. On a small screen, select **Lap times** for individual splits. Other drivers have up to 90 seconds after the winner crosses the line. Dream Race and Circuit on the original four tracks have a 10-minute race limit. For Circuit on Aurora Pass and all Shattered Space races, the limit is 10 minutes for one lap, 20 minutes for two laps and 30 minutes for three laps. When the race ends, the host can choose **Return to room** immediately. Everyone returns automatically after 30 seconds. **Last race** keeps the latest final standings available until you leave the room.

## Privacy and progress

The game connects when you test a connection, create or join a room, or reconnect. It stores manually selected addresses and confirmed fingerprints on this device under `nightrush.servers.v1`. Other drivers see your seat, name, selected vehicle and its customizations, latency, ready status and results. Only you and the host see your suggestion. The operator can see IP addresses and race data, so choose a server you trust.

Multiplayer results stay in memory. They award no solo rewards and leave your garage, personal records, ghosts and season progress unchanged.

## Run the Windows LAN server

Use the [optional Windows x64 server ZIP](https://github.com/Stranger6699/NightRush/releases/download/v1.2.9/NightRush-Server-win32-x64.zip) to include browser players or keep the room open when the host leaves. The launcher uses Chinese labels.

1. Extract the entire ZIP into a writable folder and run `NightRush-Server.exe`.
2. Choose the network adapter your friends can reach. The default race port is TCP 8787. If it is busy, pick a free port. Allow access only on trusted private networks.
3. For a browser session on a trusted LAN, check **启用网页试玩** (enable browser play) before starting. Otherwise leave it off.
4. Click **局域网开服** (start LAN server). Share the displayed address and fingerprint over a trusted channel. Click **停止服务** (stop server) or close the window when finished.

The server listens on the selected private IPv4 address and creates a certificate for that address. Keep `.nightrush-certs/` private. Share the original ZIP with friends and keep the working directory on your PC. Verify the fingerprint again after changing adapters or renewing or replacing the certificate. If someone cannot connect, check the adapter, address, port, firewall and Wi-Fi client isolation. Friends outside your network need a public server.

**Browser play** uses the HTTP page shown by the launcher because browsers generally reject the self-signed LAN certificate. Open that page and select **Multiplayer → LAN**. The browser uses the page's own server and shares rooms with installed clients, which still use WSS. Browser players cannot host or discover temporary rooms created in the installed game. HTTP traffic is unencrypted and others can read or alter it. **Never expose the HTTP preview to the internet.** See the [OWASP WebSocket guide](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).

## Run from source on Windows or Linux

Use Node.js 22.14 or later and npm from the project root. Replace the example IP with your network adapter's private address. Once dependencies are installed, LAN hosting needs no account, database, GPU or additional asset downloads.

```sh
npm ci
npm run server -- --lan 192.168.1.23 --port 8787
```

For browser play, build the game and launch the server with a web port. The Windows server ZIP already includes the built game.

```sh
npm run build
npm run server -- --lan 192.168.1.23 --web-port 8788
```

## Host a public server

Set up an HTTPS reverse proxy with a trusted certificate on a publicly reachable host. Bind Node to loopback and give players the proxy's WSS address. By default the server accepts HTTPS pages from the public address's own origin and native clients without an Origin header. For a separately hosted game page, add `--origin https://game.example.org` once per allowed origin.

```sh
npm ci
npm run server -- --listen 127.0.0.1:8787 --public-url wss://race.example.org/ws --name NightRush
```

Add this location to the existing Nginx HTTPS site. Overwrite the incoming IP header so the backend can apply rate limits, and expose only the proxy port. To serve the browser game from the same site, place the built `dist/` contents at the site root. See [Nginx WebSocket proxying](https://nginx.org/en/docs/http/websocket.html).

```nginx
location = /ws {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 60s;
}
```

## Protocol and verification

The V1.2.9 standalone server accepts three rules versions on one port. All use protocol **1**. The game sends its rules ID when connecting. The two IDs starting with `1.2.2-online` come from early multiplayer test builds. The stable V1.2.2 release supports solo play only.

| Rules ID | Supported vehicles |
| --- | --- |
| `1.2.2-online.1` | R7, VX and GT |
| `1.2.2-online.2` | The first three plus RS, S9 and LM |
| `1.2.4-online.1` | All six above plus SP, XR and H1 |

**Older servers.** Your garage customizations still appear on your own car. When the server or another driver cannot share a paint job, you see that driver’s car in its stock finish.

The `voice` and `voiceListen` handshake fields advertise voice support. Clients report microphone and listening states separately with `voiceState`. Each audio frame carries 40 ms of mono IMA ADPCM at 16 kHz. The server limits relay rates, and congested connections drop voice frames to prioritize driving inputs. Muting an individual driver affects only local playback.

Each room has its own selection. Everyone in a room must use vehicles that every seated driver supports. If your selected car prevents you from joining, the current client offers a compatible car for your approval. If someone already in the room has an incompatible car, ask them to switch before you try again. R7, VX and GT work across all three versions. A reserved seat keeps its restrictions during a disconnect. Reconnect with the same rules version. The server rejects unverified versions at the handshake.

See `src/net/protocol.ts` for message validation and `server/versions.ts` for supported versions. Update the rules version when changing physics, vehicles, tracks or Dream Race layouts. Run `node scripts/check-online-compatibility.mjs` in a checkout with full Git history to compare simulations with historical clients before adding verified combinations.

The server simulates each driver independently at 120 Hz, buffers inputs for 100 ms and sends snapshots at 20 Hz. Clients send driving inputs. The server calculates lap times, total times and positions. Clients predict their own movement and replay unacknowledged inputs against the latest server state.

The optional `rift` field negotiates Shattered Space support. The server and clients use the first four hexadecimal digits of the race UUID as a seed to generate the same route. Snapshots include `riftStage`, the number of rifts each driver has crossed, so reconnecting drivers return to the correct track. Clients interpolate opponents’ movement separately on each side of a rift. The server ranks drivers and measures gaps using the actual distance covered along the shared route.

- `npm test` checks the protocol, rooms, timeouts, reconnections and races across all tracks.
- `npm run smoke:online` builds the game and runs a two-client race in local Chrome. Use `npm run smoke:online -- --aurora` to test Aurora Pass selection and finishes on both clients. Replace `--aurora` with `--danger` to test Danger Mode.
- `npm run smoke:voice -- --lap` uses virtual microphones to test permissions, lobby chat, individual mutes, online layouts, reconnection, the finish and the return to the lobby. Add `--capture` to save `voice-*.png` screenshots in `.qa/online/`.
- `npm run smoke:online -- --rift --capture` checks mixed-version restrictions and runs a race with one Chinese and one English client. It checks the starting track, both rift destinations, lap progress, finishes and standings. Screenshots go to `.qa/online/`. Omit `--capture` to skip screenshots.
- `npm run package:server` on Windows x64 packages the Node runtime, WinForms launcher, web game and licenses. It requires the .NET Framework 4.x compiler and the LICENSE file distributed with Node. Set `$env:NIGHTRUSH_EDITION = 'online'` in PowerShell to put separate builds in `release/online/`.

NightRush's original code uses the MIT license. See `licenses/` in the package for dependency licenses.

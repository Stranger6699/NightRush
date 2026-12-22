# 极夜狂飙 V1.2.8 · Windows 桌面版

简体中文 · [English](DESKTOP.en.md) · [返回游戏主页](../README.md)

## 运行与升级

下载 [V1.2.8 Windows x64 免安装包](https://github.com/Stranger6699/NightRush/releases/download/v1.2.8/NightRush-Windows-x64.zip)，完整解压到新文件夹，双击 `NightRush-win32-x64/NightRush.exe`。程序使用当前账户权限，未经代码签名。游戏界面、字体、美术、中英文路书语音和三首原声及各自的末圈加强段均已嵌入 EXE。

主菜单和「游戏设置 → 显示与画面」（Settings → Display）均可切换简体中文和 English。选择会保存在本机。从此前的 V1.2 正式版升级时，先关闭旧版，再用原 Windows 账户启动新版即可沿用存档。

![Windows V1.2.1 主菜单](screens/title.jpg)

- 电脑需要支持 WebGL 2，并已安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download)。若准备在缺少该组件的离线电脑上使用，可提前另行下载微软的 x64 Evergreen 独立安装程序。游戏包不含该组件。单机赛事不需要网络、Node.js 或本地服务器。
- 按 **F**、**F11** 或 **Alt + Enter** 切换全屏。按 **Alt + F4**、单击关闭按钮或在主菜单选择「退出游戏」可退出。再次运行程序会唤回原窗口。
- 稳定版进度保存在当前账户的 `%LOCALAPPDATA%\com.nightrush.game` 下。V1.2 试玩版保存在 `%LOCALAPPDATA%\com.nightrush.game.rc12`，均独立于发行文件夹。更换发行包前先关闭游戏。Vite 开发服务器和桌面版各有独立的存档。
- 在单机比赛或回放中按 **V** 拍照，按 **X** 保存无界面的 PNG，位置为系统「图片」目录下的 `NightRush` 文件夹。

### 赛事选择与破碎空间

在「开始竞速」中，「娱乐模式」包括街头竞速、梦境赛车和破碎空间，「训练模式」包括计时挑战、漂移挑战、末位淘汰赛和宿敌对决。用方向键或手柄十字键在分类栏左右移动，按 **Enter** 或手柄 **A** 确认，再按 ↓ 选择比赛模式。切换分类时会保留本次游戏中各组最近的设置。

进入[「开始竞速 → 娱乐模式 → 破碎空间」](screens/shattered-setup.jpg)，选好难度和圈数（1～3 圈），点「开始比赛」。系统从五条赛道中随机抽取起点，你和五名 AI 车手一起发车。每圈有两道裂痕，每道都从其他四条赛道中独立抽取目的地，第二次可能回到起点所在的赛道。

留意屏幕上的目的地和距离，沿路[穿过横跨赛道的裂痕](screens/shattered-space.jpg)即可换图。车速、转向和氮气都会保留。本圈跑到 30% 时穿越，就从新赛道的 30% 处继续。路旁和远处的裂痕只展示风景。开启「游戏设置 → 显示与画面 → 减少动态效果」可让碎片静止并关闭折射动效。

单机时按 **Esc**，选「重新开始」可重跑同一路线。完赛后点穿越卡片回看，或点「随机新路线」重抽。破碎空间不发经验和奖牌，不影响个人纪录或锦标赛积分。

### 离线路书

路书语音随界面语言切换普通话或英语。在「游戏设置 → 声音与电台」点「试听路书」，听到“一百五十米，左急弯”时，距离以播报开始时为准。「路书语音」默认音量为 85%，调到 0% 可关闭语音，保留原有提示音。回放和拍照时不播报。

### 极光山口

在「开始竞速 → 娱乐模式 → 街头竞速」选择「05 · 极光山口」。先在晴夜熟悉山路，再开启「危险模式」，留意冰面、落石和山顶可能发生的雪崩。可在「游戏设置 → 显示与画面」开启「减少动态效果」，关闭故障闪烁、电弧和迎面飞雪。路面危险仍然生效。

### 与好友联机

Windows 和 Android 玩家使用相同的联机规则时，可在同一可信网络上打开「多人联机 → 局域网联机」。一人点「创建房间」，其余车手输入六位房间号并点「加入房间」。2～5 人可一起跑街头竞速、梦境赛车或破碎空间。联机时按 Esc 打开菜单，比赛继续计时。房主退出会关闭临时房间。

V1.2.4 至 V1.2.8 正式版可同房，九款车均可选。联机跑**破碎空间**时，全员及局域网房主端或独立服务器均需 V1.2.8。房主在「本场设置 → 破碎空间」选择圈数。全员共用同一路线，各车抵达裂痕时分别穿越。邀请旧版车手前，请先切到大家都支持的模式和赛道，点「应用设置」。

街头竞速的**极光山口**需要全员及服务器使用 V1.2.6 或更高版本。互相查看车库改装需要双方游戏及服务器使用 V1.2.7 或更高版本。同款同色的车可通过车顶昵称和座位号辨认。

异地玩家请连接同一台自建服务器。若联机规则不同，请使用 V1.2.8 独立服务器，选择所有车手都支持的车型。详见[联机指南](MULTIPLAYER.md)。

### 体验「醒来之前」

在主菜单选好车，进入「开始竞速 → 娱乐模式 → 梦境赛车」。四条赛道都跑三圈，与五名对手同场竞速。第二圈上墙、末圈倒挂时，左右仍以车手为准。若对画面翻转敏感，可在「游戏设置 → 显示与画面」开启「减少动态效果」。[查看四条赛道的断口走法](DREAM-RACE.md)

### 自定义驾驶按键

新档默认开启自动油门，刹车优先。想手动加速，可在「游戏设置 → 驾驶辅助」中关闭「自动油门」。升级后保留已保存的油门和转向设置。

从主菜单或暂停页进入「游戏设置 → 按键设置」。

- **键盘驾驶**　选中动作后按新键，按 **Esc** 取消。若新键已分配给另一项驾驶动作，两项会互换按键。方向键仍可驾驶，菜单和回放快捷键保持不变。
- **桌面布局**　用鼠标拖动屏幕按键，调整大小和不透明度，点击「保存布局」应用。触屏布局和桌面布局分别保存在本机。
- **触屏转向**　新档默认使用中心固定的「虚拟摇杆」。也可选「方向按键」或「滑动转向」。滑动转向以左半屏空白处或滑动区的落指位置为中心。在「驾驶辅助」中调整「摇杆灵敏度」可微调摇杆和滑动转向。

### 从 V1.1 升级

关闭旧版，用原 Windows 账户启动新版。正式版沿用 V1.1 的 WebView2 存档目录。首次启动后可在「我的车库」确认涂装，在「巡回锦标赛」确认未完成的赛季，在「车手档案 → 旧版纪录」查阅历史成绩。V1.2.0-rc.1 使用独立的试玩档案，正式版不会自动合并试玩进度。

新档写在 `nightrush.v1.r12`，使用 `rules: "1.2"` 规则，幽灵车写在 `nightrush.v1.r12.ghost.0` 至 `.3`。原档 `nightrush.v1` 和旧幽灵键保留。选择「开始竞速 → 训练模式 → 计时挑战」，完成一场后再跑即可与新规则下的最佳幽灵对照。

### 从 Electron 版迁移

首次运行前请退出旧版。在同一个 Windows 账户下启动新版，如果 WebView2 中还没有车手档案，游戏会尝试从 `%APPDATA%\NightRush\Local Storage\leveldb` 导入档案、车库、设置、赛季、赛事纪录和与个人最佳成绩匹配的幽灵车。旧版照片可以继续使用。

Rust 只读复制必要的数据库文件到内存，再从副本中读出游戏的五个存档键。前端采用原有的存档校验，不会覆盖已有的新版档案。两版后续各自保存。遇到损坏、不可读、异常大的数据库或读取超时时会跳过导入，原文件仍在旧目录。请先核对新版的车手档案和纪录，再决定是否保留旧版。

## 从源码构建

在 Windows x64 准备 Node.js 22.14 或更高版本、Rust 稳定版 `x86_64-pc-windows-msvc`、Visual Studio 的「使用 C++ 的桌面开发」工作负载及 Windows SDK。首次安装 npm 和 Cargo 依赖需要联网。进入含有 `package.json` 的目录执行以下命令。

```powershell
npm ci
npm run dist
node scripts/archive.mjs --verify
```

`npm run build` 先检查前端类型并生成 `dist/`。`npm run build:rust` 在 `src-tauri/` 下调用 Cargo，将前端资源编入 `target/release/nightrush.exe`。工程启用 Tauri 的本地资源协议，Windows x64 目标静态链接 C 运行库。图标来自 `public/icon.svg`，修改后用 `npm run icon` 更新已纳入源码的 ICO 和 PNG。

桌面命令优先使用工程内的 `.cache/rust/bin`，该目录不存在时使用 PATH 中的 Rust 工具链。源码包不含本地工具链和编译缓存。构建时请使用默认的 Cargo 目标目录。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 浏览器热更新开发 |
| `npm run desktop` | 重新构建前端，编译并启动 Tauri 调试版 |
| `npm start` | 使用现有 `dist/` 编译并启动 Tauri 调试版 |
| `npm run package` | 生成 Windows x64 正式版和配套说明、许可 |
| `npm run package:server` | 单独生成 Windows x64 服务器 ZIP 和对应的 SHA-256 校验文件 |
| `npm run dist` | 重新打包并生成游戏 ZIP、源码 ZIP 和 SHA-256 清单 |
| `node scripts/archive.mjs --verify` | 逐文件核对源码、发行目录和归档 |

## 分发与校验

打包和验证从 `package.json` 读取版本。正式版输出到 `release/`，候选版输出到独立的版本子目录。开发版 Vite、Tauri 调试版和发行包使用相同的赛事规则。

- `release/NightRush-Windows-x64.zip` 包含 `NightRush.exe`、[中文游玩说明](游玩说明.txt)、[英文游玩说明](How%20to%20Play.txt)、`build.sha256`、项目的 MIT 许可证和第三方许可。请保留随附的许可文件。
- `release/NightRush-Source.zip` 包含前端、Windows、Android 和联机服务器源码、npm 和 Cargo 锁文件、Gradle Wrapper、图标、音频、美术、脚本、测试和文档。第三方许可索引位于 `third-party/licenses/INDEX.txt`。
- `release/SHA256SUMS.txt` 记录两份 ZIP 的校验值。可在 PowerShell 中运行 `Get-FileHash -Algorithm SHA256 -LiteralPath .\NightRush-Windows-x64.zip` 对照检查。
- 可选的 [Windows 独立服务器](https://github.com/Stranger6699/NightRush/releases/download/v1.2.8/NightRush-Server-win32-x64.zip)使用[单独的校验文件](https://github.com/Stranger6699/NightRush/releases/download/v1.2.8/NightRush-Server-win32-x64.zip.sha256)。在游戏内直接创建局域网房间无需下载此包。

重新打包前请退出正在运行的游戏。打包脚本先在 `release` 内准备并校验新包，再切换发行目录。旧目录若含额外文件或内容已改动，会保留在同级的 `.nightrush-old-*` 目录。归档脚本仅替换带有本项目标记且校验通过的一整套旧归档。

## 桌面接口与验证

`src/desktop.ts` 将全屏、退出、照片导出接到原有的 `window.nightDesktop` 接口。Tauri 只允许游戏主页重新加载，拒绝外部页面导航和新窗口。窗口权限限于主窗口的全屏读取、全屏切换、标题更新与关闭。切换界面语言时，窗口标题随之更新。Rust 照片命令只接收 PNG 数据，检查体积、尺寸和图像内容，在系统图片目录中独占创建带时间戳和随机标识的文件。

```powershell
npm test
npm run test:rust
npm run balance
npm run smoke -- --lap
npm run smoke:desktop -- --lap
```

先完成 `npm run package`，再做桌面测试。测试启动正式 EXE，使用临时 WebView2 用户目录和独立的旧版测试目录。它会检查桌面快捷键、单实例、三首原声、驾驶、拍照、退出和重开存档。`--lap` 会额外跑完整计时赛，检查回放和下一场的幽灵车。测试期间请保持游戏窗口在前台。测试截图留在 `.qa/desktop-*/`，拍照测试只会移走自己刚刚创建并核对过的那张照片。

运行 `npm run smoke:desktop -- --rift` 可检查破碎空间选赛页的五条候选赛道、首道裂痕的目的地提示和穿越后的赛道。运行 `npm run smoke:rift -- --shots` 可在浏览器中跑三圈，检查回放和重开。

如需检查从 V1.1 升级的情况，请在打包前把 V1.1 的 EXE 另存到 `.qa/v1.1.0/NightRush.exe`。测试先让旧程序写入合成车手档案与旧幽灵，再让正式版使用同一测试目录，核对车库、赛季、设置和旧纪录。重启后逐字比对旧主档与旧幽灵，并确认新档和新幽灵仍可读取。测试目录与玩家存档隔离。

```powershell
npm run smoke:desktop -- --lap --previous-exe .\.qa\v1.1.0\NightRush.exe
```

### 更新文档截图

用 `npm run smoke:desktop -- --lap --docs` 在全新测试档案中截取中英文版的主菜单、车库、锦标赛和赛事选择，以及中文版的氮气加速和前方跟拍。

另用 `node scripts/roadtest.mjs --docs` 从浏览器截取原四条赛道、宿敌选择、淘汰倒计时和计时分段。加 `--en` 可截取对应的英文界面及英文版的跟车回放。两组图片都写入 [screens](screens/)，英文版文件名以 `-en.jpg` 结尾。更新后重新生成源码归档。

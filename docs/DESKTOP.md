# Windows 桌面版

## 运行与升级

在 Windows x64 上解压 `NightRush-Windows-x64.zip`，双击 `NightRush-win32-x64/NightRush.exe`。程序使用当前账户权限，未经代码签名。游戏的前端、字体、美术和三首原声及各自的末圈加强段均已嵌入 EXE。

- 电脑需要支持 WebGL 2，并已安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download)。若准备在缺少该组件的离线电脑上使用，可提前另行下载微软的 x64 Evergreen 独立安装程序。游戏包不含该组件。游戏运行时不需要网络、Node.js 或本地服务器。
- 按 **F**、**F11** 或 **Alt + Enter** 切换全屏。按 **Alt + F4**、单击关闭按钮或在主菜单选择「退出游戏」可退出。再次运行程序会唤回原窗口。
- 稳定版进度保存在当前账户的 `%LOCALAPPDATA%\com.nightrush.game` 下。V1.2 试玩版保存在 `%LOCALAPPDATA%\com.nightrush.game.rc12`，均独立于发行文件夹。更换发行包前先关闭游戏。Vite 开发服务器和桌面版各有独立的存档。
- 在比赛或回放中按 **V** 拍照，按 **X** 保存无界面的 PNG，位置为系统「图片」目录下的 `NightRush` 文件夹。

### 驾驶强化试玩版

V1.2 发行候选版使用独立的 `com.nightrush.game.rc12` 目录和单实例标识。各次 V1.2 候选版构建共享试玩档案。首次运行前请关闭稳定版。试玩档为空时，先在 `%LOCALAPPDATA%\com.nightrush.game\EBWebView\Default\Local Storage\leveldb` 查找 V1.1 的游戏数据。只在内存副本中恢复数据库、读取游戏来源的档案与四个旧幽灵键。稳定版保持原样。没有可用的 WebView2 档案时尝试旧 Electron 目录。

同一存储位置升级时，V1.2 从原档读取一次进度，把原有纪录归入「旧版纪录」。新档写在 `nightrush.v1.r12`，使用 `rules: "1.2"` 规则，幽灵车写在 `nightrush.v1.r12.ghost.0` 至 `.3`。原档 `nightrush.v1` 和旧幽灵键保留，即使同一浏览器地址下的旧版标签页再次保存，也不会覆盖新档。试玩进度不会合并回正式档。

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
| `npm run dist` | 重新打包并生成游戏 ZIP、源码 ZIP 和 SHA-256 清单 |
| `node scripts/archive.mjs --verify` | 逐文件核对源码、发行目录和归档 |

## 分发与校验

下列路径适用于稳定版。候选版脚本把输出根目录切换为 `release/v1.2.0-rc.1/`，包括 EXE 目录、两份 ZIP 和校验清单。打包和验证均从 `package.json` 读取版本。开发版 Vite、Tauri 调试版和发行包使用相同的赛事规则。

- `release/NightRush-Windows-x64.zip` 包含 `NightRush.exe`、中文游玩说明、`build.sha256`、项目的 MIT 许可证和第三方许可。请保留随附的许可文件。
- `release/NightRush-Source.zip` 包含双端源码、npm 和 Cargo 锁文件、图标、音频、美术、脚本、测试和文档。第三方许可索引位于 `third-party/licenses/INDEX.txt`。
- `release/SHA256SUMS.txt` 记录两份 ZIP 的校验值。可在 PowerShell 中运行 `Get-FileHash -Algorithm SHA256 -LiteralPath .\NightRush-Windows-x64.zip` 对照检查。

重新打包前请退出正在运行的游戏。打包脚本先在 `release` 内准备并校验新包，再切换发行目录。旧目录若含额外文件或内容已改动，会保留在同级的 `.nightrush-old-*` 目录。归档脚本仅替换带有本项目标记且校验通过的一整套旧归档。

## 桌面接口与验证

`src/desktop.ts` 将全屏、退出、照片导出接到原有的 `window.nightDesktop` 接口。Tauri 只允许游戏主页重新加载，拒绝外部页面导航和新窗口。窗口权限限于主窗口的全屏读取、全屏设置与关闭。Rust 照片命令只接收 PNG 数据，检查体积、尺寸和图像内容，在系统图片目录中独占创建带时间戳和随机标识的文件。

```powershell
npm test
npm run test:rust
npm run balance
npm run smoke -- --lap
npm run smoke:desktop -- --lap
```

先完成 `npm run package`，再做桌面测试。测试启动正式 EXE，使用临时 WebView2 用户目录和独立的旧版测试目录。它会检查桌面快捷键、单实例、三首原声、驾驶、拍照、退出和重开存档。`--lap` 会额外跑完整计时赛，检查回放和下一场的幽灵车。测试期间请保持游戏窗口在前台。测试截图留在 `.qa/desktop-*/`，拍照测试只会移走自己刚刚创建并核对过的那张照片。

若保留了 V1.1 二进制，可对 V1.2 候选包运行下列跨版本检查。旧程序和新程序都在独立用户目录中启动。脚本先在旧程序中建立合成存档，再验证赛季、车库、设置、旧成绩与幽灵车，逐字节比对测试数据库，确认新纪录与旧幽灵可同时跨重启保留。

```powershell
npm run smoke:desktop -- --lap --previous-exe .\release\NightRush-win32-x64\NightRush.exe
```

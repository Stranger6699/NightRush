# 极夜狂飙 · NIGHTRUSH

一款可离线游玩的单人 3D 街头赛车游戏。开着苍隼穿过霓虹中环的雨幕，在赤霞湾贴着前车吃尾流，到零号禁区练连续漂移，最后驶上天穹之巅的黎明高架。

![Windows 桌面版主菜单](docs/screens/title.jpg)

## 启动游戏

**[下载 Windows x64 免安装版](https://github.com/Stranger6699/NightRush/releases/latest/download/NightRush-Windows-x64.zip)**　将 ZIP 完整解压，进入 `NightRush-win32-x64`，双击 `NightRush.exe`。程序未经代码签名。[发行页面](https://github.com/Stranger6699/NightRush/releases/latest) 提供源码包和 SHA-256 校验文件。

桌面版采用 Rust 和 Tauri 2。界面、3D 场景、音轨和字体都在 EXE 内。游戏使用系统的 Microsoft Edge WebView2 运行时，运行时已安装时可以全程离线游玩。若电脑缺少该组件，请先安装 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/#download)。玩家无需安装 Rust 或 Node.js。

**第一次上路**　在主菜单按空格可以立即开跑。想先熟悉路线，可以选「开始竞速 → 霓虹中环 → 街头竞速 → 轻松 → 1 圈」。倒计时期间按住 W，出弯后按 Shift。发现车头推向外侧，就松油门、回正方向，再重新加速。

**画面与操控**　需要可用的 WebGL 2 图形设备。默认画质会根据帧率调整分辨率。画面卡顿时可先切换到「低」并关闭霓虹泛光。画面晃动不适时可开启「减少动态效果」。在「驾驶辅助」里可以打开自动油门、增强转向辅助或调整转向灵敏度。

![霓虹中环的氮气加速](docs/screens/sprint.jpg)

## 驾驶

| 动作 | 键盘 | 标准布局手柄 |
| --- | --- | --- |
| 加速 | W 或 ↑ | RT 或 A |
| 刹车，停下后继续按住可倒车 | S 或 ↓ | LT |
| 转向 | A、D 或 ←、→ | 左摇杆 |
| 手刹漂移 | 空格 | X |
| 氮气加速 | Shift | LB |
| 向后看 | 按住 Q | 按住 RB |
| 切换跟车、远景、引擎盖视角 | C | Y |
| 复位车辆 | R | View |
| 暂停、继续 | Esc 或 P | Menu |

- 菜单中用方向键或 WASD 移动，Enter 确认，Esc 返回。主菜单左右换车，按 H 查看指南。手柄用方向键、A 确认和 B 返回。
- F、F11 或 Alt + Enter 切换桌面全屏。M 静音，N 切歌。首次输入后启动音频。
- 触屏提供转向、油门、刹车、漂移、氮气、后视、复位和镜头按钮。可同时按住多个按钮，建议横向使用。
- 压过青色加速带能立即补充 24 点氮气。贴近前车正后方可以借尾流补能，甩尾也能充能。漂移时反向转向可以延续连击，平稳行驶一段时间会结算得分。重撞时连击只保留三成分数。

## 选择赛事

| 赛道 | 环境 | 单圈长度 | 计时金牌 | 漂移金牌 |
| --- | --- | ---: | ---: | ---: |
| 霓虹中环 | 雨夜都市 | 2.76 km | 40 秒 | 23,000 分 |
| 赤霞湾 | 落日跨海大桥 | 3.75 km | 53 秒 | 23,000 分 |
| 零号禁区 | 午夜工业隧道 | 3.19 km | 50 秒 | 34,000 分 |
| 天穹之巅 | 黎明高架 | 4.65 km | 74 秒 | 40,000 分 |

**街头竞速**　六车同场，五位对手由本地 AI 驾驶。可选轻松、标准和专家三档，比赛长度为一到三圈。名次相同时，用时更短者刷新纪录。各难度和圈数的纪录分开保存。

**计时挑战**　单圈计时，追赶自己的最佳幽灵车。刷新纪录后可在下一场看到对比时间。绿字表示领先。单圈超过约六分钟时仍记录成绩，无法生成完整幽灵。

**漂移挑战**　单圈按分数结算。在不同弯道间衔接漂移能把倍率提升到五倍。倒车后重复跑同一段路无法重复得分。

**巡回锦标赛**　四站各跑一圈，沿用首站车型和难度。每站按玩家冲线时的排名依次获得 10、7、5、3、2、1 分。同分先比较冠军次数，再依次比较其他名次的次数，仍相同则看最近一站。每站结束自动存档。中途退出可以重跑未完成的一站。重置赛季会清空当前积分表，保留个人纪录、历史冠军和经验。

| 赛事选择 | 四站积分榜 |
| --- | --- |
| ![四条赛道](docs/screens/events.jpg) | ![巡回锦标赛](docs/screens/cup.jpg) |

## 车库和回放

三款车有独立的动力、抓地、漂移特性和发动机声。苍隼 R7 适合熟悉赛道，赤刃 VX 擅长长直道，雷鸣 GT 容易甩尾。车漆、底盘灯、轮圈和拉花按车型保存。改装外观不会改变性能。

完成比赛后选择「赛事回放」，可在 0.25 到 2 倍速之间切换。按空格暂停或播放，左右键跳转五秒，R 回到开头，C 切换自动运镜、跟车、前方跟拍、高位俯拍和自由环绕。拖动进度条可精确选取时刻。回放保存在当前比赛内存中，最长约八分钟。离开结算页或开始下一场后释放。

比赛和回放中均可按 V 进入拍照模式。拖动旋转，滚轮、加减键或双指缩放，R 重置。U 隐藏界面，再按 U 或轻点画面恢复。按 X 保存无界面的 PNG。回放中也可直接按 X 保存当前镜头。

| 车库 | 赛事回放 |
| --- | --- |
| ![苍隼 R7](docs/screens/garage.jpg) | ![前方跟拍](docs/screens/replay.jpg) |

## 本地数据

- 车手名、赛事纪录、设置、车库、赛季和幽灵车保存在当前账户的 `%LOCALAPPDATA%\com.nightrush.game` 下。桌面版与开发服务器的存档相互独立。照片在系统「图片」目录下的 `NightRush` 文件夹中。
- **从旧版升级**　先关闭旧版，再用同一 Windows 账户启动新版。新版没有存档时，会尝试从旧版 Electron 存档的内存副本导入车手和有效的个人最佳幽灵车。导入不会改写旧文件。两版此后各自保存进度。
- 在车手档案里可以改名，点选赛道纪录可进入相应赛事。切换窗口时比赛自动暂停。关闭程序会丢弃未跑完的这一场。
- 点击「重新加载」可以在图形设备断开后重新初始化。若存储空间不足，请先释放磁盘空间，再重试存档。

## 从源码运行

**浏览器开发版**　安装 Node.js 22.14 或更高版本，在仓库根目录执行以下命令，然后在浏览器打开终端显示的本地地址。

```sh
npm ci
npm run dev
```

**Windows x64 桌面版**　除 Node.js 外，还需准备 Rust 稳定版 MSVC 工具链、Visual Studio C++ 生成工具、Windows SDK 和 WebView2。首次构建会下载 npm 与 Cargo 依赖。在仓库根目录执行以下命令。

```powershell
npm ci
npm run desktop
```

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 用 Vite 启动本地开发服务器，便于热更新 |
| `npm run build` | 运行 Vue 和 TypeScript 类型检查，生成渲染进程资源 |
| `npm start` | 将上一次构建的前端资源嵌入 Tauri 调试版并启动 |
| `npm test` | 检查物理、判定、存档、迁移、赛季、回放和音轨 |
| `npm run test:rust` | 在前端构建后检查窗口、导航、照片写入和旧版数据库读取 |
| `npm run balance` | 对三款车和四条赛道执行 216 场模拟驾驶 |
| `npm run smoke` | 在私有浏览器上下文内检查正式构建、触摸与模拟手柄 |
| `npm run smoke -- --lap` | 额外跑完一场计时赛，检查回放、奖励、重载和幽灵 |
| `npm run smoke:desktop -- --lap` | 在独立的 WebView2 数据目录内用正式 EXE 检查桌面功能、计时、回放和存档重启 |
| `npm run format:check` | 检查源码格式，`npm run format` 可统一格式 |
| `npm run package` | 在 Windows 上生成可直接运行的桌面目录 |
| `npm run dist` | 生成桌面目录、免安装 ZIP、源码 ZIP 和 SHA-256 清单 |
| `node scripts/archive.mjs --verify` | 逐项核对已生成的 ZIP、源码和发行目录 |

浏览器测试默认使用本机 Chrome，已安装 Edge 时可在 PowerShell 中设置 `$env:BROWSER_CHANNEL = 'msedge'`。构建桌面包前请退出正在运行的游戏。详细步骤见 [Windows 打包说明](docs/DESKTOP.md)。

## 代码导览

- [会话与菜单](src/session.ts) 将 Vue 3 界面、输入、存档和声音连接到渲染循环。界面组件位于 `src/ui/`。
- [车与赛道参数](src/game/catalog.ts) 集中定义车型、涂装、路线、对手和奖牌目标。[赛道采样](src/game/track.ts) 将三维闭合曲线转换为沿路距离、坡度和曲率。
- [车辆动力学](src/game/vehicle.ts) 和 [竞赛判定](src/game/race.ts) 采用 120 Hz 固定步长。独立于绘制帧率计算碰撞、尾流、漂移、超车和冲线。计时精度通过冲线前后位置插值得到。
- [回放](src/game/replay.ts) 分页记录车辆姿态和控制状态，使用独立场景数据读帧。[锦标赛](src/game/championship.ts) 负责积分排序和赛季恢复。
- [渲染器](src/graphics/renderer.ts) 使用 Three.js 与 WebGL 2。[车体](src/graphics/body.ts)、街区、桥梁和隧道由几何代码生成。[渲染管线](src/graphics/pipeline.ts) 负责画质调节、反射、抗锯齿和泛光。
- [音频说明](src/audio/README.md) 包括引擎声、电台与三首配乐的制作方法。[美术说明](docs/ART.md) 包含广告纹理的生成提示词。
- [Rust 桌面入口](src-tauri/src/main.rs) 负责窗口、单实例和本地导航。[桌面接口](src/desktop.ts) 连接全屏、退出和[照片保存](src-tauri/src/photo.rs)。[旧版存档读取](src-tauri/src/legacy.rs) 和[导入逻辑](src/legacy.ts) 在 Vue 挂载前执行。

## 许可证

NightRush 的原创代码采用 [MIT 许可证](LICENSE)。第三方依赖沿用各自的许可证。桌面发行包的第三方许可索引位于 `licenses/INDEX.txt`，发行页提供的 `NightRush-Source.zip` 中对应文件位于 `third-party/licenses/INDEX.txt`。

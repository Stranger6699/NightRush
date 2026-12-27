# 极夜狂飙 · NightRush 开发指南

NightRush 是支持离线单机和 [2～5 人好友联机](docs/MULTIPLAYER.md)的 3D 赛车游戏。浏览器、Windows 和 Android 共用 Vue 3、TypeScript 和 Three.js 前端，桌面端使用 Tauri 2 和 Rust。以下路径和命令均以本文件所在的仓库根目录为准。

## 开始工作

- 先用 `git status --short` 查看已有改动，保留用户正在编辑的文件和未跟踪内容。只修改任务涉及的部分。
- 当前玩法和操作见 [README.md](README.md)。按版本开发时先看[路线图](docs/roadmap/README.md)和对应版本的验收清单。路线图记录待开发内容，逐项验证后再勾选。
- 使用 Node.js ≥ 22.14。首次安装或锁文件更新后运行 `npm ci`，再用 `npm run dev` 启动 Vite。浏览器需要支持 WebGL 2。
- Windows 桌面环境见 [docs/DESKTOP.md](docs/DESKTOP.md)。改过前端后用 `npm run desktop` 重新构建并启动，`npm start` 会复用已有的 `dist/`。

## 从哪里改

| 任务 | 入口与职责 |
| --- | --- |
| 页面与输入 | `src/App.vue` 按 `state.screen` 切换页面，`src/ui/` 放组件。通过 `useSession()` 访问会话，输入映射和焦点导航在 `src/game/controls.ts`。 |
| 比赛流程 | `src/session.ts` 协调输入、模拟、渲染、声音和结算。赛事规则放在 `src/game/`，避免在界面或渲染代码中重复判定。 |
| 车辆与赛道 | `src/game/catalog.ts` 定义车型和赛道，`track.ts` 采样路线，`vehicle.ts` 处理驾驶，`race.ts` 负责竞赛判定。 |
| 进度与回放 | `src/game/profile.ts` 管理档案、纪录和幽灵车，`championship.ts` 管理赛季，`replay.ts` 负责录制与回放。 |
| 画面与声音 | `src/graphics/renderer.ts` 管理场景，`pipeline.ts` 管理画质与后处理，着色器在 `src/graphics/shaders/`。音频制作见 [src/audio/README.md](src/audio/README.md)。 |
| 桌面功能 | `src/main.ts` 在挂载 Vue 前调用 `src/desktop.ts` 的 `initDesktop()`。原生窗口、照片和旧档读取在 `src-tauri/src/`。 |

## 容易引入回归的地方

- **计时与回放**　沿用 `race.ts` 的 `STEP = 1 / 120`。物理、计分和比赛事件按固定步长推进，避免依赖绘制帧率。回放跳转只更新 `RaceTape.view`，不能推进原比赛或重复发奖。
- **存档兼容**　车库、纪录、幽灵和赛道封面依赖车型或赛道的数组下标。新增时优先追加，重排前先设计旧档迁移。修改 `nightrush.v1` 或幽灵键时同步检查 `src/legacy.ts` 和 `src-tauri/src/legacy.rs`，用测试档验证新档、旧档、损坏数据和重启，保留已有玩家进度。
- **界面与控制**　移动端全程强制横屏，后续功能统一按横屏设计与验收，保留 PC 正常窗口和全屏操作。沿用中文界面文案和现有菜单的 `data-page`、`data-default` 焦点约定。改菜单或 HUD 后检查键盘、手柄、触屏、横屏遮挡和「减少动态效果」设置。
- **离线与性能**　字体、音轨和纹理随包提供。沿用 Vite 的相对资源路径。避免在每帧循环里重复创建几何体、材质或纹理，切换场景和卸载时释放对应资源。

## 按改动范围选择检查

| 改动范围 | 验证方法 |
| --- | --- |
| 纯文档 | 核对相对链接、命令和实际文件，检查改动范围。无需构建游戏。 |
| TypeScript 或 Vue | 运行 `npm test` 和 `npm run build`。构建已包含类型检查。规则变更或修复缺陷时，在 `tests/*.test.ts` 补充回归用例。 |
| 车辆、赛道、AI 或计分 | 加跑 `npm run balance`。用相同车型、赛道和输入对照改动前后的结果，可复用 `tests/driver.ts`。 |
| 界面、输入、渲染 | 运行 `npm run smoke`，会自动构建。默认使用本机 Chrome，PowerShell 下可先设 `$env:BROWSER_CHANNEL = 'msedge'` 改用 Edge。 |
| 完赛、回放、奖励、存档 | 运行 `npm run smoke -- --lap` 覆盖完整计时赛、回放、重载和幽灵车。新增玩法另补对应测试和试玩。 |
| Rust 或桌面接口 | 先运行 `npm run build`，再运行 `npm run test:rust`。验证正式版时先退出游戏，执行 `npm run package` 后再执行 `npm run smoke:desktop -- --lap`，测试期间保持游戏窗口在前台。 |
| 发布归档 | 按打包说明运行 `npm run dist`，然后用 `node scripts/archive.mjs --verify` 核对发行目录、源码和 ZIP。 |

代码格式遵循 `package.json` 的 Prettier 配置和 Rust 的 rustfmt。`npm run format:check` 会检查两端。不要手改 `dist/`、`release/`、`.qa/`、`.cache/` 或 `src-tauri/target/` 中的生成物。

交付时简述行为变化、实际运行的检查和结果。若有未验证的设备或场景，说明原因和影响。

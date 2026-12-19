# 极夜狂飙 V1.2.1 · Android 安装与触控指南

简体中文 · [English](ANDROID.en.md) · [返回游戏主页](../README.md)

**[下载 Android 安装包](https://github.com/Stranger6699/NightRush/releases/download/v1.2.1/NightRush-1.2.1-android.apk)** · [SHA-256 校验文件](https://github.com/Stranger6699/NightRush/releases/download/v1.2.1/NightRush-1.2.1-android.apk.sha256)

需要 Android 10 或更新版本、Android 系统 WebView 105 或更新版本，以及支持 WebGL 2 的图形硬件。安装后可以离线游玩。

手机桌面上的应用名称、WebView 更新提示和画面中断弹窗跟随系统语言。游戏内的语言选项只影响游戏界面。

下方主菜单和比赛截图分别取自 V1.2.1 和 V1.2.0 正式包，均在 Android 16 模拟器上以 1600 × 720 分辨率截取。手机的屏幕比例与系统导航设置会影响触控区域的位置。

## 安装和第一场比赛

1. 在手机上打开下载好的 `NightRush-1.2.1-android.apk`，按系统提示安装。已有同签名的旧版时，选择更新即可保留进度。**卸载或清除应用数据会删除本机存档。**
2. 打开「极夜狂飙」，将手机向左或向右转到横屏。在主菜单或「游戏设置 → 显示与画面」（Settings → Display）切换简体中文和 English，下次启动会沿用选择。点车名两侧的箭头换车，点左下角「快速比赛」直接发车。想自选赛道和模式，点「开始竞速」。
3. 等倒计时最后一盏黄灯亮起时按住右下角「油门」。时机合适就能触发「完美起步」，获得一次免费加速。

![Android 主菜单，左下角是快速比赛，车名 VELORA VX 两侧可切换车辆](screens/android-home.png)

## 双手触控

![霓虹中环驾驶舱视角，完美起步后超越 VEX，右下角的油门正在按下](screens/android-race.png)

| 动作 | 触屏操作 |
| --- | --- |
| 转向 | 左拇指按住左下角方向箭头，直接滑到另一侧箭头即可换向。 |
| 加速和制动 | 右拇指按住「油门」加速，入弯前松开油门并按「刹车」。停稳后继续按住刹车可倒车。 |
| 漂移和氮气 | 转向时按「漂移」，出弯后按住「氮气」加速。氮气按钮下方的蓝条显示余量。 |
| 观察和复位 | 点「镜头」切换视角。按住「后视」查看追兵，松开恢复。卡住时点「复位」。 |
| 暂停和拍照 | 点右侧暂停键或按系统返回键。选择「拍照模式 → 保存照片」，即可在系统相册的 `Pictures/NightRush` 找到 PNG。 |

想让右手专注于刹车和氮气，可在「游戏设置 → 驾驶辅助」开启「自动油门」。如果画面卡顿，在「游戏设置 → 显示与画面」里把「画面质量」调到「低」，并关闭「霓虹泛光」。默认「自动」画质从最多约 92 万像素开始，随后按帧率调整分辨率。

在暂停菜单中按系统返回键可继续比赛，其他菜单中按返回键可回到上一级，在主菜单按返回键会弹出退出确认。切到后台会自动暂停。若系统回收进程或玩家退出游戏，未完赛的场次不会保留。

## 重新打包

准备 Node.js 22.14+、JDK 17、Android SDK Platform 36、Build-Tools 35.0.0 和 Platform-Tools。将 `JAVA_HOME` 指向 JDK，`ANDROID_HOME` 指向 SDK。Windows 默认查找 `%LOCALAPPDATA%\Android\Sdk`。

在 NightRush 仓库根目录执行以下命令，首次构建需要联网下载依赖。

```powershell
npm ci
npm run apk
```

脚本先构建 Vue 和 Three.js 前端，随后用 Gradle Wrapper 在 `release/android/` 生成签名的 Release APK 和同名 `.sha256` 校验文件。应用包名为 `com.nightrush.game`，通过 AndroidX WebKit 从 APK 加载游戏资源。版本名来自 `package.json`，新版本发行前递增 [android/build.gradle](../android/build.gradle) 中的 `versionCode`。

**签名备份**　首次打包在用户主目录的 `.android/nightrush/` 下创建 `release.p12` 和 `password.txt`。请将两者一起加密备份，勿上传、提交或随 APK 分发。换电脑构建时先恢复该目录，再执行打包命令。新生成的密钥无法覆盖安装旧签名的应用。

## 检查安装包

以下命令用于已配置 `ANDROID_HOME` 的 Windows 开发机，安装命令假定只连接了一台测试设备。

```powershell
$apk = 'release/android/NightRush-1.2.1-android.apk'
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne ((Get-Content -LiteralPath "$apk.sha256") -split '\s+')[0]) {
    throw 'APK 校验未通过'
}
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --verbose $apk
if ($LASTEXITCODE -ne 0) { throw 'APK 签名验证未通过' }
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r $apk
```

安装后竖拿手机冷启动，分别验证左右横屏和返回竖向握持时的画面。进入比赛后试踩油门、同时转向、切换驾驶舱，按 Home 后从桌面重新进入，应回到同一场比赛的暂停页。再测试拍照保存和重启后车型选择是否保留。

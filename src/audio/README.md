# 极夜狂飙的声音

游戏直接使用 `music/` 里的三首原创 Ogg Vorbis 配乐。启动、构建和离线游玩都不需要 Python，也不会向外部服务请求音频。

| 曲目 | 速度 | 调性 | 小节 | 时长 |
| --- | ---: | --- | ---: | ---: |
| Chrome Horizon | 126 BPM | E 小调 | 64 | 2 分 02 秒 |
| Redline District | 147 BPM | F♯ 小调 | 64 | 1 分 44 秒 |
| Afterimage | 114 BPM | A 小调 | 56 | 1 分 58 秒 |

三首音乐均为四四拍，按完整小节循环，采用 44.1 kHz 双声道，响度目标为 −13.8 LUFS。切歌时原曲持续播放，直到新曲解码完成再交叉淡化。`music.ts` 串行解码，快速切换时只保留最后一次选择。暂停时音乐减弱，起跑时恢复高频。撞击、氮气和冲线会短暂压低背景音乐。

## 车辆与环境

`index.ts` 中的 `GameAudio` 在第一次用户操作时创建 Web Audio 上下文。若设备无法播放，比赛仍可继续。`graph.ts` 管理总音量、配乐与音效，合成雨声和路面噪声，并处理隧道回声与峰值限制。

`powertrain.ts` 根据车型生成不同的点火波形。转速控制音高，油门影响排气和涡轮，路面与风声跟随车速，轮胎声跟随侧滑。对手的方位、相对速度和距离分别影响声像、多普勒频移和音量。菜单、倒计时、换挡、碰撞与冲线的提示由 `cues.ts` 合成。

## 重新制作配乐

`score/arrangement.py` 定义旋律、和弦、分段与节奏。`score/synth.py` 合成乐器和鼓组。`score/render.py` 完成编排、空间效果、混音、母带与编码。所有声部均在本地生成，没有外部采样。

以下命令从项目根目录执行。建议在独立的 Python 3.12 环境中安装制作工具。先将第一首的 16 小节试听版输出到单独的目录。

```sh
python -m pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 pyloudnorm==0.2.0
python src/audio/score/render.py --song 0 --bars 16 --output .qa/audio-preview
```

确认效果后，可运行 `python src/audio/score/render.py` 重新生成并覆盖全部三首成品。加上 `--song 0`、`--song 1` 或 `--song 2` 可以只更新指定曲目。脚本会逐首解码检查时长、采样率和数值，并输出响度与峰值。`npm test` 还会检查循环长度是否仍与小节数及速度一致。

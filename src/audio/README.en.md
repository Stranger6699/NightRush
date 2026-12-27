# The sound of NightRush

[简体中文](README.md) · English · [Back to NightRush](../../README.en.md)

The game plays three original Ogg Vorbis tracks and matching `-finale.ogg` final-lap arrangements directly from `music/`. Launching, building and offline play work without Python or requests to external audio services.

| Song | Tempo | Key | Bars | Duration |
| --- | ---: | --- | ---: | ---: |
| Chrome Horizon | 126 BPM | E minor | 64 | 2 min 02 s |
| Redline District | 147 BPM | F♯ minor | 64 | 1 min 44 s |
| Afterimage | 114 BPM | A minor | 56 | 1 min 58 s |

All three songs are in 4/4 and loop on full bars. They use 44.1 kHz stereo with a loudness target of −13.8 LUFS. When you change songs, the current song keeps playing until the next one has decoded, then the two crossfade. `music.ts` decodes one song at a time and keeps only the latest selection if you switch rapidly. Pausing softens the music. The start restores the high frequencies. Impacts, nitro and the finish briefly lower the music volume.

Each finale uses 24 bars in the original song's tempo and key. In the order shown above, the finales last about 45.71, 39.18 and 50.53 seconds. The game requests the finale on the last lap of a multi-lap race, at sector 3 of a one-lap race or when two drivers remain in Knockout. Once decoded, it crossfades on the next beat of the main song. Rewinding a replay to an earlier stage restores the regular arrangement. Changing songs or restarting cancels any pending transition.

## Cars and surroundings

`GameAudio` in `index.ts` creates a Web Audio context on the first user input. The race continues even if audio playback is unavailable. `graph.ts` manages master, music and effects levels, synthesizes rain and road noise, and handles tunnel echoes and peak limiting.

`powertrain.ts` gives each car a distinct ignition pattern. The Kaze RS has a turbocharged five-cylinder sound, the Astra S9 emphasizes one bank of a cross-plane V8 and the Lumen LM has a high-revving V12. The Mira SP uses a high-revving four-cylinder sound and the Cinder XR a turbo V8. RPM determines pitch, throttle shapes exhaust and turbo sounds, and lateral slip controls tire sounds.

The Pulse H1 uses two sets of harmonics for its low magnetic hum and rotor sound. Sliding and boosting change the difference in frequency between them. There are no gear shifts, combustion sounds or tire squeals on the H1. Wind noise rises with speed in all three open cockpits.

An opponent's direction, relative speed and distance determine stereo position, Doppler shift and volume respectively. `cues.ts` synthesizes sounds for menus, countdowns, turn warnings, slipstreams, driving techniques, knockout warnings, shifts, collisions and the finish.

On Aurora Pass in Danger Mode, `storm.ts` uses race time and vehicle position to synthesize gusts, tires on ice, electrical arcs, bouncing rocks and avalanches. The wind fades inside tunnels. Electrical crackles come from the side of the failing lamp. **Reduce motion** disables both the arcs and the crackles. A short descending pair of notes in `cues.ts` warns of hazards in the centre of the stereo field, leaving the direction of corner calls clear.

In Shattered Space, `rift.ts` uses speed and distance to sweep filtered air past both sides of the car. It fades when the car stops. A short chord in `cues.ts` marks the crossing. The engine runs continuously as rain fades in or out. The co-driver skips bends beyond the next rift.

## Room voice chat

[Multiplayer](../../docs/MULTIPLAYER.en.md) starts with the speaker on and the microphone off. The [room voice controller](../net/roomVoice.ts) requests microphone access only when a player turns the mic on. Muting the game, losing focus or disconnecting stops capture. The player must turn the microphone on again to resume speaking.

The [capture worklet](chatCapture.ts) resamples the input to 16 kHz mono. The [codec](chatCodec.ts) encodes each 40 ms frame of 640 samples as an independent IMA ADPCM block. The host relays voice over the race connection. The [playback module](chatAudio.ts) schedules each driver separately and lowers background audio during speech. Voice volume defaults to 85% and is saved separately from co-driver volume.

## Co-driver voice

Use **Settings → Audio → Preview call** to check the mix. Voice defaults to 85% and has its own slider. Master volume and mute apply to speech. Calls play in the centre while the music and effects dip, preserving the stereo turn cues. Pausing, switching away or leaving the race stops the call. Replay and Photo Mode stay free of live calls.

`paceNotes.ts` reads the local driver's HUD turn. Speed and clip duration determine whether there is time for a distance rounded to the nearest ten metres. An “into” call links close turns. Danger Mode adds avoidance instructions for ice, rocks and avalanches. Dream Race adds surface transitions and gaps. Hazards take priority, and calls that would arrive too late are skipped. `voice.ts` loads the selected language and schedules each phrase on the Web Audio clock.

### Rebuilding the voice banks

Regular builds use the two 24 kHz mono Ogg files and their millisecond indexes in `voice/`. To edit the lines, extract the sherpa-onnx models for [Kokoro v1.1 Chinese](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2) and [Kokoro v1.0 multilingual](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2) in the same directory, keeping the two subdirectories. The script uses zf_047 for Mandarin and af_heart for English. Run it in a separate Python 3.12 environment.

To regenerate only the Mandarin bank, add `--language zh` to the command below. Three-syllable calls use a spoken lead-in during synthesis to give directions a natural cadence. The script removes the lead-in and includes a 50 ms pause after each distance in the timing index.

`render.py` separates 中间 from 断路 so the synthesizer cannot interpret 间断 as a word. During production, `mandarin.py` uses Praat to adjust the tones without changing clip duration. After changing the speaker, script or speed, check the syllable boundaries and listen for dào guà, qián fāng zhōng diǎn, zhōng jiān and both occurrences of duàn lù. Check that wān stays high and level in both single and linked turns.

```sh
python -m pip install sherpa-onnx==2.0.4 numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 pyloudnorm==0.2.0 praat-parselmouth==0.4.7
python src/audio/voice/render.py /path/to/models --output .qa/voice
```

Listen for trailing sounds on short numbers and check left and right calls. Omit `--output .qa/voice` to rebuild the bundled audio and indexes together.

## Rebuilding the soundtrack

`score/arrangement.py` defines melodies, chords, sections and rhythms. `score/synth.py` synthesizes instruments and drums. `score/render.py` handles arrangement, spatial effects, mixing, mastering and encoding. All parts are generated locally without external samples.

Run these commands from the project root. A separate Python 3.12 environment is recommended for the production tools. Start by rendering a 16-bar preview of the first song into a separate directory.

```sh
python -m pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 pyloudnorm==0.2.0
python src/audio/score/render.py --song 0 --bars 16 --output .qa/audio-preview
```

Once you're happy with the preview, run `python src/audio/score/render.py` to regenerate and overwrite all three finished tracks. Add `--song 0`, `--song 1` or `--song 2` to update a single song. Run `python src/audio/score/render.py --finale` to rebuild the three final-lap arrangements separately. Combine it with `--song` to choose one. The script decodes each result, checks duration, sample rate and sample values, then reports loudness and peak level. The `npm test` suite also verifies that loop lengths still match the bar counts and tempos.

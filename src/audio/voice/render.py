"""Render the two mono pace-note banks offline. See ../README.md for the model paths."""
import argparse
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import sherpa_onnx as so
import soundfile as sf
from scipy.signal import butter, sosfilt

import mandarin

RATE = 24000
METER = pyln.Meter(RATE, block_size=0.2)


def script():
    # Separate distances from directions so the driver hears the current
    # distance, or just the bend when there isn't time for a long call.
    for n, zh, en in [
        (60, "六十", "Sixty"), (70, "七十", "Seventy"), (80, "八十", "Eighty"),
        (90, "九十", "Ninety"), (100, "一百", "One hundred"), (110, "一百一十", "One ten"),
        (120, "一百二十", "One twenty"), (130, "一百三十", "One thirty"),
        (140, "一百四十", "One forty"), (150, "一百五十", "One fifty"),
        (160, "一百六十", "One sixty"), (170, "一百七十", "One seventy"),
        (180, "一百八十", "One eighty"), (190, "一百九十", "One ninety"),
    ]:
        yield f"m{n}", zh + "米，", en + ","
    for side, direction in [("left", "左"), ("right", "右")]:
        for grade, (zh, en) in enumerate([("缓弯", "easy"), ("中弯", "medium"), ("急弯", "sharp")], 1):
            cue = f"{side}{grade}"
            yield cue, direction + zh + "。", f"{en.capitalize()} {side}!"
            yield "into_" + cue, "接" + direction + zh + "。", f"Into {en} {side}!"
    yield "iceLeft", "结冰，靠左。", "Ice, keep left!"
    yield "iceRight", "结冰，靠右。", "Ice, keep right!"
    yield "ice", "结冰，减速。", "Ice, slow down!"
    yield "rockLeft", "落石，靠左。", "Rocks, keep left!"
    yield "rockRight", "落石，靠右。", "Rocks, keep right!"
    yield "avalanche", "雪崩，靠右。", "Avalanche, keep right!"
    yield "gapRight", "左侧断路，靠右。", "Gap, keep right!"
    yield "gapCenter", "中间断路，走两侧。", "Gap, use either side!"
    yield "wall", "上墙。", "Wall ride!"
    yield "invert", "准备倒挂。", "Inverted!"
    yield "side", "贴墙。", "Back to the wall!"
    yield "level", "回正。", "Level out!"
    yield "finish", "前方终点。", "Finish ahead!"
    yield "wrong", "方向反了。", "Wrong way!"


def master(samples, mandarin_key, lead_in):
    x = np.asarray(samples, dtype=np.float64)
    active = np.flatnonzero(np.abs(x) > 0.004)
    x = x[max(0, active[0] - 720):active[-1] + 1080]
    if lead_in:
        # Locate the pause after 前方. Cut at the quietest 15 ms in the
        # expected window so small timing variations don't clip 左 or 右.
        ms = RATE // 1000
        cut = min(range(410, 521, 5), key=lambda t: np.std(x[t * ms:(t + 15) * ms]))
        x = x[(cut + 8) * ms:]
    if mandarin_key:
        x = mandarin.correct(mandarin_key, x, RATE)
    x = sosfilt(butter(2, [115, 9600], "bandpass", fs=RATE, output="sos"), x)
    if mandarin_key:
        x += 0.14 * sosfilt(butter(1, [230, 930], "bandpass", fs=RATE, output="sos"), x)
        x -= 0.11 * sosfilt(butter(1, 4800, "highpass", fs=RATE, output="sos"), x)
    x += 0.22 * sosfilt(butter(1, [1600, 4300], "bandpass", fs=RATE, output="sos"), x)
    x = np.tanh(x * 10 ** ((-15 - METER.integrated_loudness(x)) / 20))
    x[:120] *= np.linspace(0, 1, 120)
    x[-720:] *= np.linspace(1, 0, 720)
    return x * 0.9


def render(model, output, language, speaker, speed):
    config = so.OfflineTtsKokoroModelConfig(
        model=str(model / "model.onnx"), voices=str(model / "voices.bin"),
        tokens=str(model / "tokens.txt"), data_dir=str(model / "espeak-ng-data"),
        lexicon=",".join(str(model / file) for file in ("lexicon-zh.txt", "lexicon-us-en.txt")),
    )
    engine = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=config, num_threads=4)))
    bank = []
    index = {}
    offset = 0
    for key, zh, en in script():
        text = zh if language == "zh" else en
        # Give three-syllable calls the intonation of a navigation phrase.
        # Only the final instruction is included in the bank.
        lead_in = language == "zh" and len(zh) == 4 and key.startswith(("left", "right", "m"))
        pace = speed
        if lead_in:
            text = "前方，" + zh.rstrip("，。") + "。"
            pace = 1.36
        elif language == "zh" and key in mandarin.CALLS:
            # In particular, prevent 中间断路 from matching 间断 (jiàn duàn).
            text = zh[:2] + " " + zh[2:]
            pace = 1.35
        elif language == "zh" and key.startswith("m"):
            pace = 1.40
        elif language == "zh" and key.startswith("into_"):
            pace = 1.39
        audio = engine.generate(text, sid=speaker, speed=pace)
        assert audio.sample_rate == RATE
        x = master(audio.samples, key if language == "zh" else None, lead_in)
        if language == "zh" and key.startswith("m"):
            # Include this breath in the index so the scheduler budgets for it.
            x = np.pad(x, (0, RATE // 20))
        assert np.isfinite(x).all() and 0.25 < len(x) / RATE < 2
        index[key] = [round(offset * 1000 / RATE), round(len(x) * 1000 / RATE)]
        silence = np.zeros(RATE // 10)
        bank.extend([x, silence])
        offset += len(x) + len(silence)
    path = output / f"voice-{language}.ogg"
    # Keep libsndfile's Vorbis encoder within the Windows thread stack.
    with sf.SoundFile(path, "w", RATE, 1, subtype="VORBIS", compression_level=0.45) as output_file:
        samples = np.concatenate(bank)
        for i in range(0, offset, 8192):
            output_file.write(samples[i:i + 8192])
    decoded, rate = sf.read(path)
    assert rate == RATE and len(decoded) == offset and np.max(np.abs(decoded)) < 1
    (output / f"{language}.json").write_text(
        "{\n" + ",\n".join(f'  "{k}": {v}' for k, v in index.items()) + "\n}\n", encoding="utf-8"
    )
    print(path, round(offset / RATE, 2), "s", len(index), "clips")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("models", type=Path)
    parser.add_argument("--language", choices=("zh", "en"))
    parser.add_argument("--output", type=Path, default=Path(__file__).parent)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if args.language != "en":
        render(args.models / "kokoro-multi-lang-v1_1", args.output, "zh", 30, 1.42)
    if args.language != "zh":
        render(args.models / "kokoro-multi-lang-v1_0", args.output, "en", 3, 1.21)

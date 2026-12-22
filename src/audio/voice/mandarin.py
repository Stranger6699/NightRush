"""Pitch edits for zf_047, in milliseconds and Hz after trimming the lead-in."""

import numpy as np


# These four calls use speed 1.35 and a word boundary after the first two
# syllables. Keep their full pitch contours independent of sentence stress.
CALLS = {
    # zhǔn bèi dào guà. Reset pitch for each of the three falling tones.
    "invert": [
        (223, 271), (250, 293), (275, 280), (321, 218), (339, 204),
        (364, 274), (385, 269), (431, 229), (484, 186), (519, 177),
        (556, 258), (594, 265), (620, 252), (674, 207), (724, 167), (780, 159), (814, 163),
    ],
    # qián fāng zhōng diǎn
    "finish": [
        (90, 212), (128, 210), (153, 206), (190, 221), (245, 272),
        (330, 268), (375, 271), (438, 264), (475, 253), (536, 256), (602, 253),
        (635, 243), (696, 181), (756, 146), (797, 166), (850, 209), (889, 214),
    ],
    # zuǒ cè duàn lù, kào yòu
    "gapRight": [
        (415, 268), (456, 284), (502, 273), (566, 222), (588, 205),
        (625, 251), (653, 263), (684, 252), (734, 198), (775, 167), (811, 165),
        (909, 247), (967, 256), (1000, 229), (1050, 174), (1080, 168),
        (1116, 216), (1138, 229), (1175, 205), (1220, 171), (1275, 158),
    ],
    # zhōng jiān duàn lù. Leave the following 走两侧 untouched.
    "gapCenter": [
        (38, 264), (96, 268), (178, 265), (231, 260), (275, 265), (365, 260),
        (405, 283), (438, 272), (510, 201), (554, 230), (590, 249), (614, 237),
        (684, 170), (742, 163),
    ],
}

# Settle on a high level wān after huǎn (low), zhōng (level) or jí (rising).
# The linked versions have an extra 200 ms for 接.
BENDS = {
    "1": [(325, 155), (380, 166), (414, 212), (455, 234), (510, 231), (618, 226)],
    "2": [(184, 191), (226, 222), (298, 228), (365, 225), (430, 230), (499, 229), (589, 223)],
    "3": [(229, 172), (265, 171), (301, 182), (356, 228), (403, 231), (500, 228), (579, 223)],
}


def correct(key, x, rate):
    points = CALLS.get(key)
    if key.removeprefix("into_").startswith(("left", "right")):
        offset = 200 if key.startswith("into_") else 0
        points = [(ms + offset, hz) for ms, hz in BENDS[key[-1]]]
    if not points:
        return x

    # Only Mandarin production requires Praat.
    import parselmouth as pm
    from parselmouth.praat import call

    # Praat's pitch-synchronous overlap-add preserves duration and formants.
    # Crossfade the edits over 20 ms to retain the unedited consonants.
    start, end = points[0][0], points[-1][0]
    if len(x) * 1000 / rate < end:
        raise ValueError(f"Check {key} syllable timing before applying pitch edits")
    sound = pm.Sound(x, sampling_frequency=rate)
    edit = call(sound, "To Manipulation", 0.005, 110, 450)
    tier = call(edit, "Extract pitch tier")
    call(tier, "Remove points between", start / 1000, end / 1000)
    for ms, hz in points:
        call(tier, "Add point", ms / 1000, hz)
    call([tier, edit], "Replace pitch tier")
    tuned = call(edit, "Get resynthesis (overlap-add)").values[0]
    time = np.arange(len(x)) * 1000 / rate
    blend = np.clip(np.minimum(time - start, end - time) / 20, 0, 1)
    return x + blend * (tuned - x)

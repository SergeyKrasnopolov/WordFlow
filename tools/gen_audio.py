#!/usr/bin/env python3
"""Generate natural-sounding example audio with Piper (offline neural TTS).

Needs the Piper binary + an English voice (both from github.com/rhasspy/piper
releases) unpacked in PIPER_DIR, and `pip install lameenc`.
Usage: python3 tools/gen_audio.py
"""
import array, os, subprocess, wave, lameenc

PIPER_DIR = os.environ.get("PIPER_DIR", "/tmp/tts")
MODEL = os.path.join(PIPER_DIR, "en-us-lessac-medium.onnx")
OUT = os.path.join(os.path.dirname(__file__), "..", "audio")

CLIPS = {  # file name -> sentence (must match the example text in data.js)
    "attempt-ex0": "They're attempting to contact her.",
    "maintain-ex0": "He can't maintain a conversation.",
}

os.makedirs(OUT, exist_ok=True)
for name, text in CLIPS.items():
    wav = f"/tmp/{name}.wav"
    subprocess.run([os.path.join(PIPER_DIR, "piper", "piper"), "--model", MODEL,
                    "--config", MODEL + ".json", "--output_file", wav,
                    "--length_scale", "1.08", "--sentence_silence", "0.2"],
                   input=text.encode(), check=True, capture_output=True)
    w = wave.open(wav)
    enc = lameenc.Encoder()
    enc.set_bit_rate(48); enc.set_in_sample_rate(w.getframerate())
    enc.set_channels(1); enc.set_quality(2)
    pcm = array.array("h", w.readframes(w.getnframes()))
    pcm = array.array("h", (int(x * 0.8) for x in pcm))  # headroom: the voice peaks at full scale and MP3 encoding would clip
    mp3 = enc.encode(pcm.tobytes()) + enc.flush()
    with open(os.path.join(OUT, name + ".mp3"), "wb") as f:
        f.write(mp3)
    print(name, len(mp3), "bytes")

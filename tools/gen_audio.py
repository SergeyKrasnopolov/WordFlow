#!/usr/bin/env python3
"""Generate the entire built-in English audio library with one neural voice.

pip install piper-tts==1.8.0 lameenc==1.8.4
PIPER_MODEL=/path/to/en_US-ljspeech-high.onnx python tools/gen_audio.py
Needs Node.js and a downloaded Piper model + matching .onnx.json.
Generation runs locally; neither scripts nor runtime send text to a cloud TTS API.
User-created/edited text uses browser TTS; personal recordings are never uploaded.
"""
import hashlib, json, pathlib, subprocess, os, array
# Disable telemetry before importing ONNX Runtime or Piper (full process opt-out).
os.environ['ORT_DISABLE_TELEMETRY']='1'
import onnxruntime
onnxruntime.disable_telemetry_events()
from piper import PiperVoice, SynthesisConfig
import lameenc

ROOT = pathlib.Path(__file__).resolve().parents[1]
VOICE = os.environ.get('PIPER_VOICE', 'en_US-ljspeech-high')
MALE = VOICE == 'en_US-john-medium'

def main():
    model = os.environ.get('PIPER_MODEL', VOICE+'.onnx')
    voice = PiperVoice.load(model)
    config = SynthesisConfig(length_scale=1.0, noise_scale=0.667, noise_w_scale=0.8, volume=0.85)
    script = "const fs=require('fs'),vm=require('vm');const c={};vm.createContext(c);vm.runInContext(fs.readFileSync('data.js','utf8'),c);console.log(vm.runInContext('JSON.stringify({words:W,stories:STORIES})',c));"
    data = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))
    texts = []
    for w in data['words']:
        texts += [w['en'], w['en'].removeprefix('to '), w['def'], 'The word is '+w['en']+'. Next one.', w['en'].removeprefix('to ')+'. '+w['def']]
        texts += [''.join(x[:3]) for x in w['ex']]
    import re
    texts += [re.sub(r'\{[^|]+\|([^}]+)\}', r'\1', s['en']) for s in data['stories']]
    texts += ['For example.', 'Correct!', 'Not quite. Try again.', 'Close. That is a synonym. Try another word.']
    texts = list(dict.fromkeys(texts))
    folder = 'male' if MALE else 'neural'
    out = ROOT/'audio'/folder;out.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for text in texts:
        name = hashlib.sha256((VOICE+'\n'+text).encode()).hexdigest()[:20]+'.mp3'
        target = out/name
        manifest[text] = 'audio/'+folder+'/'+name
        if target.exists():
            continue  # Preserve existing recordings byte for byte.
        enc = lameenc.Encoder();enc.set_bit_rate(96);enc.set_in_sample_rate(voice.config.sample_rate);enc.set_channels(1);enc.set_quality(2)
        chunks = list(voice.synthesize(text, config))
        pcm = b''.join(c.audio_int16_bytes + bytes(int(c.sample_rate*0.16)*2) for c in chunks)
        target.write_bytes(enc.encode(pcm)+enc.flush())
        manifest[text] = 'audio/'+folder+'/'+name
        print(name, len(pcm), flush=True)
    (ROOT/('audio-male-clips.js' if MALE else 'audio-clips.js')).write_text('// Generated locally with Piper '+VOICE+'. Exact text matching prevents stale audio after edits.\nconst '+('AUDIO_MALE_CLIPS' if MALE else 'AUDIO_CLIPS')+'='+json.dumps(manifest, ensure_ascii=False, indent=2)+';\n')
    (out/'manifest.json').write_text(json.dumps({'voice':VOICE,'length_scale':1.0,'clips':manifest}, ensure_ascii=False, indent=2)+'\n')

if __name__ == '__main__':
    main()

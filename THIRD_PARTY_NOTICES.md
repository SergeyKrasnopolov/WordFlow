# Third-party notices and licensing scope

The root [LICENSE](LICENSE) applies only to WordSkill material in which its
copyright holder has rights. It does not replace, narrow or supersede any
third-party license. The following is an inventory of known components, not
a certification that every dependency, model or dataset is cleared for
commercial redistribution.

## Bundled software

- ts-fsrs 5.4.2 (MIT): [license](vendor/ts-fsrs.LICENSE).
- JSZip 3.10.1 (MIT): [license](vendor/jszip.LICENSE).
- sql.js 1.13.0 (MIT): [license](vendor/sql.js.LICENSE).
  Its SQLite component is public domain. See [vendor documentation](vendor/README.md).

## Downloaded runtime and models

Optional engines download third-party runtime packages and model files.
The applicable upstream licenses and notices govern those materials.
Consult the precise release, model card, dependencies and training-data
terms before commercial distribution.

- [Kokoro JS](https://www.npmjs.com/package/kokoro-js) and
  [Kokoro ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX).
- [Transformers.js](https://github.com/huggingface/transformers.js),
  [Whisper Tiny EN](https://huggingface.co/onnx-community/whisper-tiny.en),
  [Whisper Base EN](https://huggingface.co/onnx-community/whisper-base.en),
  [FLAN-T5 Small](https://huggingface.co/Xenova/flan-t5-small),
  and [GEC model](https://huggingface.co/Alfre9s/ourfamilybook-grammar).
- [webm-muxer](https://www.npmjs.com/package/webm-muxer).
- Android builds use [Capacitor](https://github.com/ionic-team/capacitor)
  and its plugins; their own license terms and notices apply.

## Audio and learning content

The README documents the Piper voice models used to generate bundled audio.
Upstream model, dataset and output-related terms must be respected.
Imported dictionaries, decks, images and recordings retain their existing
rights. This notice does not grant any rights to third-party vocabulary,
definitions, examples, illustrations or audio. User-provided content is
outside the scope of the proprietary software license.

Before a commercial release, verify the provenance and distribution rights
of all bundled content and dependencies, including optional models, and
provide all applicable required license texts and attribution notices.

## Online translation and browser speech

- [MyMemory API documentation](https://mymemory.translated.net/doc/spec.php) and [service terms](https://mymemory.translated.net/terms-and-conditions).
- [Web Speech API documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API). Browser speech processing depends on the browser and platform provider.

The Audio and Language engine settings include links to the upstream model authors and the exact ONNX repositories used by the app. These links supplement, but do not replace, applicable license texts and attribution obligations.

## Image search and model demo
- [Openverse](https://openverse.org/), [API documentation](https://api.openverse.org/v1/). Image license and creator are saved when an image is selected; individual sources must be respected. The search filters CC BY, CC BY-SA, CC0 and public-domain-marked results, but users should verify the source metadata before commercial redistribution.
- The optional onboarding preview streams the am_michael sample from the [Kokoro ONNX model card](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). No model is downloaded merely to preview a voice.

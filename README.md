# Pin 收藏册 · Pin Book

A phone-friendly web app for Disney pin traders: photograph pins to catalog them, search by tag or photo, and track sets in a collection room.

- AI: DeepSeek API (`deepseek-flash`, image input + web search), key entered in the app's Settings.
- Storage: a private GitHub repository (`pin-book-data` by default) through a fine-grained token entered in Settings. Keys and tokens stay in the device's browser only.
- Live site: https://xiangzongyou.github.io/pin-book/

Photo lookup (识别 tab): `lookup.js` finds the most similar pins on the device with the MediaPipe image embedder in `vendor/mediapipe/` (Apache 2.0, see LICENSE there), then the AI confirms. Vectors for saved pins come from `vec.bin` in the data repository; pins missing from it are computed on the device.

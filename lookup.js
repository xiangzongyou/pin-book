// Finds the most similar pins by picture, on the device itself (no AI calls).
// Model: MediaPipe image embedder (MobileNet V3 small). Vectors are 1024 numbers per photo.
const V = './vendor/mediapipe/', SIZE = 224, DIM = 1024;
export const ANGLES = Array.from({length: 18}, (_, i) => i * 20);   // people photograph pins at any angle
let engine = null;
export const ready = () => engine ||= (async () => {
  const {ImageEmbedder} = await import(V + 'vision_bundle.mjs');
  return ImageEmbedder.createFromOptions({wasmLoaderPath: V + 'vision_wasm_internal.js', wasmBinaryPath: V + 'vision_wasm_internal.wasm'},
    {baseOptions: {modelAssetPath: V + 'mobilenet_v3_small.tflite', delegate: 'CPU'}, l2Normalize: true, runningMode: 'IMAGE'});
})().catch(e => { engine = null; throw e; });

const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
const small = document.createElement('canvas'); small.width = small.height = 40;
// Median colour of the top and bottom edge: fills the corners when the photo is squared and rotated.
function edgeColour(src) {
  const x = small.getContext('2d', {willReadFrequently: true}); x.drawImage(src, 0, 0, 40, 40);
  const a = x.getImageData(0, 0, 40, 1).data, b = x.getImageData(0, 39, 40, 1).data;
  return 'rgb(' + [0, 1, 2].map(c => { const v = []; for (let i = 0; i < 40; i++) v.push(a[i * 4 + c], b[i * 4 + c]); return v.sort((p, q) => p - q)[40]; }).join(',') + ')';
}
// src: image bitmap or canvas. zoom < 1 looks only at the middle part. Returns one unit vector per angle.
export async function embed(src, angles = [0], zoom = 1) {
  const E = await ready(), x = cv.getContext('2d'), k = SIZE / Math.max(src.width, src.height) / zoom, bg = edgeColour(src);
  x.imageSmoothingQuality = 'high';
  return angles.map(a => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = bg; x.fillRect(0, 0, SIZE, SIZE);
    x.translate(SIZE / 2, SIZE / 2); x.rotate(-a * Math.PI / 180);
    x.drawImage(src, -src.width * k / 2, -src.height * k / 2, src.width * k, src.height * k);
    return Float32Array.from(E.embed(cv).embeddings[0].floatEmbedding);
  });
}

// ---- vector file: 4-byte header length, JSON {v, ids}, then DIM signed bytes per id ----
export const pack = v => { let m = 1e-9; for (const n of v) m = Math.max(m, Math.abs(n)); return Int8Array.from(v, n => Math.round(n / m * 127)); };
export function encode(map) {
  const ids = [...map.keys()], h = new TextEncoder().encode(JSON.stringify({v: 1, ids})), out = new Uint8Array(4 + h.length + ids.length * DIM);
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4);
  ids.forEach((id, i) => out.set(new Uint8Array(map.get(id).buffer, map.get(id).byteOffset, DIM), 4 + h.length + i * DIM));
  return out;
}
export function decode(buf) {
  const map = new Map(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  if (h.v !== 1 || buf.byteLength !== 4 + n + h.ids.length * DIM) throw new Error('bad vector file');
  h.ids.forEach((id, i) => map.set(id, new Int8Array(buf, 4 + n + i * DIM, DIM)));
  return map;
}

// Ranks ids by similarity to the query vectors. Subtracting the average pin makes "looks like any pin" count for nothing.
export function rank(query, map, ids) {
  ids = ids.filter(id => map.has(id)); if (!ids.length) return [];
  const mean = new Float32Array(DIM), unit = ids.map(id => { const p = map.get(id), v = new Float32Array(DIM); let s = 0; for (let i = 0; i < DIM; i++) s += p[i] * p[i]; s = Math.sqrt(s) || 1; for (let i = 0; i < DIM; i++) mean[i] += v[i] = p[i] / s; return v; });
  if (ids.length > 20) for (let i = 0; i < DIM; i++) mean[i] /= ids.length; else mean.fill(0);
  const centre = v => { const o = new Float32Array(DIM); let s = 0; for (let i = 0; i < DIM; i++) { o[i] = v[i] - mean[i]; s += o[i] * o[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < DIM; i++) o[i] /= s; return o; };
  const q = query.map(centre);
  return unit.map((v, j) => { const c = centre(v); let best = -1; for (const a of q) { let s = 0; for (let i = 0; i < DIM; i++) s += a[i] * c[i]; if (s > best) best = s; } return {id: ids[j], score: best}; }).sort((a, b) => b.score - a.score);
}

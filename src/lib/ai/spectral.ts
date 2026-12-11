/**
 * Réduction de bruit spectrale (souffle / grésillement de fond, y compris PENDANT la parole).
 *
 * Principe : l'audio est découpé en fenêtres de ~21 ms (FFT), le niveau du bruit de fond est mesuré
 * fréquence par fréquence sur les passages les plus calmes, puis chaque fréquence est atténuée selon
 * la part de bruit qu'elle contient. Les gains sont lissés (temps et fréquence) pour éviter les
 * « gazouillis » typiques des débruiteurs simples. La voix, bien au-dessus du bruit, est conservée.
 */

function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

export function spectralDenoise(input: Int16Array, rate: number, opts: { floorDb?: number; overSub?: number } = {}): Int16Array {
  const N = rate > 32000 ? 1024 : 512; // ≈ 21 ms
  const hop = N / 4;
  const bins = N / 2 + 1;
  const len = input.length;
  if (len < N * 8) return input; // trop court pour estimer le bruit
  const floor = Math.pow(10, (opts.floorDb ?? -24) / 20); // atténuation maximale du bruit
  const over = opts.overSub ?? 2.0; // sur-estimation du bruit : retire aussi ses variations

  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); // Hann
  const frames = Math.ceil((len + N) / hop);
  const pad = N;
  const x = new Float64Array(len + 2 * pad + N);
  for (let i = 0; i < len; i++) x[i + pad] = input[i];

  // 1. Spectres de puissance de toutes les fenêtres
  const specRe: Float64Array[] = [], specIm: Float64Array[] = [], pow: Float64Array[] = [];
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; }
    fft(re, im, false);
    const r = new Float64Array(bins), m = new Float64Array(bins), p = new Float64Array(bins);
    for (let k = 0; k < bins; k++) { r[k] = re[k]; m[k] = im[k]; p[k] = re[k] * re[k] + im[k] * im[k]; }
    specRe.push(r); specIm.push(m); pow.push(p);
  }

  // 2. Bruit de fond par fréquence : niveau des 15 % de fenêtres les plus calmes (pauses, fins de mots)
  const energy = pow.map((p) => p.reduce((s, v) => s + v, 0));
  const order = energy.map((e, i) => [e, i] as const).sort((a, b) => a[0] - b[0]); // silences parfaits compris
  const quiet = order.slice(0, Math.max(4, Math.floor(order.length * 0.15))).map(([, i]) => i);
  // Sécurité : sans vraies pauses (passages calmes à moins de −10 dB du niveau médian), on ne touche à rien.
  const median = order[Math.floor(order.length / 2)][0];
  const quietMean = quiet.reduce((sum, i) => sum + energy[i], 0) / quiet.length;
  if (median <= 0 || quietMean > median * 0.1) return input;
  const noise = new Float64Array(bins);
  for (const i of quiet) for (let k = 0; k < bins; k++) noise[k] += pow[i][k];
  for (let k = 0; k < bins; k++) noise[k] /= quiet.length || 1;

  // 3. Gains (soustraction spectrale de type Wiener), lissés en fréquence puis en temps
  const out = new Float64Array(x.length);
  const norm = new Float64Array(x.length);
  let prev = new Float64Array(bins).fill(1);
  const g = new Float64Array(bins), gs = new Float64Array(bins);
  for (let f = 0; f < frames; f++) {
    const p = pow[f];
    for (let k = 0; k < bins; k++) {
      const snr = p[k] > 0 ? Math.max(0, 1 - (over * noise[k]) / p[k]) : 0;
      g[k] = Math.max(floor, snr);
    }
    for (let k = 0; k < bins; k++) gs[k] = (g[Math.max(0, k - 1)] + 2 * g[k] + g[Math.min(bins - 1, k + 1)]) / 4;
    // montée immédiate (attaque des mots), descente douce (pas de gazouillis)
    for (let k = 0; k < bins; k++) gs[k] = gs[k] >= prev[k] ? gs[k] : Math.max(gs[k], prev[k] * 0.6);
    prev = Float64Array.from(gs);

    for (let k = 0; k < bins; k++) { re[k] = specRe[f][k] * gs[k]; im[k] = specIm[f][k] * gs[k]; }
    for (let k = 1; k < N / 2; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; } // spectre symétrique (signal réel)
    fft(re, im, true);
    const o = f * hop;
    for (let i = 0; i < N; i++) { out[o + i] += re[i] * win[i]; norm[o + i] += win[i] * win[i]; }
  }

  const res = new Int16Array(len);
  for (let i = 0; i < len; i++) {
    const n = norm[i + pad];
    const v = n > 1e-6 ? out[i + pad] / n : 0;
    res[i] = Math.max(-32768, Math.min(32767, Math.round(v)));
  }
  return res;
}

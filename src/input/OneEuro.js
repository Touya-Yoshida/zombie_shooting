// One Euro Filter (Casiez, Roussel, Vogel 2012)。止まっている時は強く均し、速く動く時は遅れを減らす。
const alpha = (cut, dt) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
export class OneEuro {
  constructor(n, { min = 1.2, beta = 0.02, d = 1.2 } = {}) { this.n = n; this.min = min; this.beta = beta; this.dc = d; this.x = null; this.v = new Float64Array(n); }
  reset() { this.x = null; this.v.fill(0); }
  // すべての成分を同じ速さで追わせるので、手の形が崩れない
  push(raw, dt) {
    if (!this.x) { this.x = Float64Array.from(raw); return this.x; }
    dt = Math.min(0.2, Math.max(1e-3, dt)); const ad = alpha(this.dc, dt); let s = 0;
    for (let i = 0; i < this.n; i++) { this.v[i] += ((raw[i] - this.x[i]) / dt - this.v[i]) * ad; s += this.v[i] * this.v[i]; }
    const a = alpha(this.min + this.beta * Math.sqrt(s), dt);
    for (let i = 0; i < this.n; i++) this.x[i] += (raw[i] - this.x[i]) * a;
    return this.x;
  }
}

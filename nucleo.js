// Núcleo vivo de V.I.E.R.N.E.S — port a canvas de la esfera neuronal de
// ARGOS (ui/overlay.py: Nodo, Particula, _dibujar) con la piel Cian
// Holográfico. Diferencia: aquí cada neurona es una novedad real; las
// importantes sin ver están encendidas y las urgentes laten en rojo.
"use strict";

const PIEL = {
  fondo: [3, 11, 18], nucleo: [0, 229, 255], nucleoInt: [179, 250, 255],
  neuronaDim: [13, 58, 68], alerta: [255, 85, 102],
};
const mezcla = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const BLANCO_NUCLEO = mezcla(PIEL.nucleo, [255, 255, 255], 0.55);
const FLARE = mezcla(PIEL.nucleo, [255, 255, 255], 0.85);
const aleat = (a, b) => a + Math.random() * (b - a);

const R = 110;           // RADIO_ESFERA de ARGOS
const LIENZO = 332;      // ARGOS usa 240 y recorta los anillos; aquí caben enteros
const C = LIENZO / 2;
// La esfera es aplanada (anillos a 0.30, aura a 0.6): se recorta el alto
// del lienzo para no dejar una franja vacía debajo.
export const PROPORCION = 0.78;

class Nodo {
  constructor(dato) {
    const ang = aleat(0, 2 * Math.PI), elev = aleat(-Math.PI / 2, Math.PI / 2), r = aleat(0.2, 0.95) * R;
    this.x = r * Math.cos(elev) * Math.cos(ang);
    this.y = r * Math.cos(elev) * Math.sin(ang);
    this.z = r * Math.sin(elev);
    this.vx = aleat(-0.3, 0.3); this.vy = aleat(-0.3, 0.3); this.vz = aleat(-0.2, 0.2);
    this.pulso = aleat(0, 2 * Math.PI);
    this.velPulso = aleat(0.04, 0.12);
    this.radioBase = aleat(2, 5);
    this.dato = dato || null;
    this.activo = Math.random() > 0.3;
    this.vida = Math.floor(aleat(40, 120));
  }
  get fijo() { return !!(this.dato && this.dato.encendido); }
  get alerta() { return !!(this.dato && this.dato.urgente); }
  mover() {
    this.x += this.vx; this.y += this.vy; this.z += this.vz;
    const d = Math.hypot(this.x, this.y, this.z);
    if (d > R * 0.98) {
      this.vx *= -0.8; this.vy *= -0.8; this.vz *= -0.8;
      const f = (R * 0.95) / d; this.x *= f; this.y *= f; this.z *= f;
    }
    this.pulso += this.velPulso * (this.alerta ? 1.8 : 1);
    if (this.fijo) { this.activo = true; return; }
    if (--this.vida <= 0) {
      this.activo = this.activo ? false : Math.random() > 0.4;
      this.vida = Math.floor(this.activo ? aleat(40, 120) : aleat(60, 180));
    }
  }
  proyectar(ry, rx) {
    const x1 = this.x * Math.cos(ry) - this.z * Math.sin(ry);
    const z1 = this.x * Math.sin(ry) + this.z * Math.cos(ry);
    const y2 = this.y * Math.cos(rx) - z1 * Math.sin(rx);
    const z2 = this.y * Math.sin(rx) + z1 * Math.cos(rx);
    const s = 350 / (350 + z2 + R);
    return { px: C + x1 * s, py: C + y2 * s, s, z: z2 };
  }
}

class Particula {
  constructor() {
    this.ang = aleat(0, 2 * Math.PI);
    this.elev = aleat(-Math.PI / 2.5, Math.PI / 2.5);
    this.radio = aleat(R * 0.6, R * 1.05);
    this.vel = aleat(0.008, 0.025) * (Math.random() < 0.5 ? -1 : 1);
    this.velElev = aleat(-0.004, 0.004);
    this.brillo = aleat(0.3, 1);
    this.velBrillo = aleat(0.02, 0.06);
    this.tam = aleat(1, 3);
  }
  mover() {
    this.ang += this.vel; this.elev += this.velElev;
    if (Math.abs(this.elev) > Math.PI / 2.2) this.velElev *= -1;
    this.brillo += this.velBrillo;
    if (this.brillo > 1 || this.brillo < 0.2) this.velBrillo *= -1;
  }
  pos(ry, off = 0) {
    const a = this.ang + off + ry * 0.3;
    const x = this.radio * Math.cos(this.elev) * Math.cos(a);
    const y = this.radio * Math.sin(this.elev);
    const z = this.radio * Math.cos(this.elev) * Math.sin(a);
    const s = 350 / (350 + z + R);
    return { px: C + x * s, py: C + y * s, s, z };
  }
}

export class Nucleo {
  constructor(lienzo) {
    this.cv = lienzo;
    this.cx = lienzo.getContext("2d");
    this.rotY = 0; this.rotX = 0.08; this.pulsoGlobal = 0; this.tick = 0;
    this.nucleoR = 28; this.senales = new Map();
    this.particulas = Array.from({ length: 55 }, () => new Particula());
    this.alertaGlobal = false;
    this.agitacion = 0;
    this.mapear([]);
    this._redimensionar();
    addEventListener("resize", () => this._redimensionar());
    this._bucle = this._bucle.bind(this);
    requestAnimationFrame(this._bucle);
  }

  /** Cada dato -> una neurona. {encendido, urgente}. Mínimo 14 para que la red se lea. */
  mapear(datos) {
    const lista = datos.slice(0, 30);
    while (lista.length < 14) lista.push(null);
    this.nodos = lista.map((d) => new Nodo(d));
    this.alertaGlobal = datos.some((d) => d && d.urgente);
  }

  /** Ráfaga de señales (al sincronizar o tocar el núcleo). */
  agitar() { this.agitacion = 40; }

  _redimensionar() {
    const lado = this.cv.clientWidth || LIENZO;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.cv.width = lado * dpr; this.cv.height = Math.round(lado * PROPORCION * dpr);
    this.escala = (lado * dpr) / LIENZO;
  }

  // ARGOS mezcla con el color de fondo (Tk no tiene transparencia); aquí se
  // pinta con alfa sobre un lienzo transparente: mismo aspecto sobre fondo
  // oscuro, pero sin tapar lo que hay detrás ni dejar un cuadrado opaco.
  _col(b, base = PIEL.nucleo) { return rgba(base, b / 255); }

  _bucle(t) {
    // ~30 fps como ARGOS, y sin gastar batería en segundo plano.
    if (!document.hidden && (!this._ult || t - this._ult > 32)) {
      this._ult = t;
      this._avanzar();
      this._dibujar();
    }
    requestAnimationFrame(this._bucle);
  }

  _avanzar() {
    this.tick++;
    this.rotY += 0.008;
    this.pulsoGlobal += 0.05;
    this.nucleoR = 26 + Math.sin(this.pulsoGlobal * 1.3) * (this.agitacion > 0 ? 8 : 4);
    this.nodos.forEach((n) => n.mover());
    this.particulas.forEach((p) => p.mover());
    for (const [k, v] of this.senales) v <= 1 ? this.senales.delete(k) : this.senales.set(k, v - 1);
    const cada = this.agitacion > 0 ? 2 : 8;
    if (this.agitacion > 0) this.agitacion--;
    if (this.tick % cada === 0) {
      const act = this.nodos.map((n, i) => (n.activo ? i : -1)).filter((i) => i >= 0);
      if (act.length >= 2) {
        const i = act[Math.floor(Math.random() * act.length)];
        let j = i;
        while (j === i) j = act[Math.floor(Math.random() * act.length)];
        this.senales.set(`${Math.min(i, j)}-${Math.max(i, j)}`, Math.floor(aleat(12, 30)));
      }
    }
  }

  _dibujar() {
    const c = this.cx, k = this.escala;
    c.setTransform(k, 0, 0, k, 0, -(LIENZO * (1 - PROPORCION) / 2) * k);
    c.clearRect(0, 0, LIENZO, LIENZO);
    c.lineCap = "round";
    const elipse = (r, ry, relleno) => { c.beginPath(); c.ellipse(C, C, r, ry, 0, 0, 2 * Math.PI); c.fillStyle = relleno; c.fill(); };
    const linea = (x1, y1, x2, y2, col, w = 1) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
    const tinte = this.alertaGlobal ? mezcla(PIEL.nucleo, PIEL.alerta, 0.25 + 0.25 * Math.sin(this.pulsoGlobal)) : PIEL.nucleo;

    // Aura
    for (const [rg, a] of [[R + 55, 0.04], [R + 38, 0.07], [R + 22, 0.12]]) {
      elipse(rg, rg * 0.6, this._col(255 * a * (0.7 + 0.3 * Math.sin(this.pulsoGlobal * 0.8)), tinte));
    }

    // Anillos HUD aplanados + ticks
    [[R + 16, 0.7, 1.1, 16], [R + 26, 0.45, -0.6, 24], [R + 36, 0.25, 0.4, 8]].forEach(([r, al, vel, segs], idx) => {
      const ang = this.rotY * vel;
      for (let s = 0; s < segs; s++) {
        const a1 = (2 * Math.PI * s) / segs + ang, a2 = (2 * Math.PI * (s + 0.72)) / segs + ang;
        const b = 255 * al * (0.5 + 0.5 * Math.sin(a1 * 2 + this.pulsoGlobal));
        linea(C + r * Math.cos(a1), C + r * Math.sin(a1) * 0.3, C + r * Math.cos(a2), C + r * Math.sin(a2) * 0.3, this._col(b, tinte));
      }
      if (idx === 0) {
        for (let t = 0; t < 32; t++) {
          const a = (2 * Math.PI * t) / 32 + ang, largo = t % 4 === 0 ? 5 : 2;
          linea(C + (r - largo) * Math.cos(a), C + (r - largo) * Math.sin(a) * 0.3, C + r * Math.cos(a), C + r * Math.sin(a) * 0.3,
            this._col(t % 4 === 0 ? 180 : 80, tinte));
        }
      }
    });

    // Datos HUD girando
    c.font = "5px ui-monospace, Menlo, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    for (let d = 0; d < 6; d++) {
      const a = (2 * Math.PI * d) / 6 + this.rotY * 0.5, rd = R + 48;
      const val = Math.floor((Math.sin(this.pulsoGlobal + d * 1.3) * 0.5 + 0.5) * 99);
      c.fillStyle = this._col(120 * (0.5 + 0.5 * Math.sin(this.pulsoGlobal + d)), tinte);
      c.fillText(String(val).padStart(2, "0"), C + rd * Math.cos(a), C + rd * Math.sin(a) * 0.3);
    }

    // Malla de sinapsis (núcleo vivo)
    const P = this.nodos.map((n) => n.proyectar(this.rotY, this.rotX));
    const umbral = R * 1.25;
    for (let i = 0; i < this.nodos.length; i++) {
      for (let j = i + 1; j < this.nodos.length; j++) {
        const a = this.nodos[i], b = this.nodos[j];
        const d3 = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d3 > umbral) continue;
        const p1 = P[i], p2 = P[j], prof = (p1.z + p2.z) / 2 / R;
        let al = Math.max(0.22, 0.55 - d3 / (umbral * 2.2));
        if (this.senales.has(`${i}-${j}`)) {
          al = Math.min(1, al * 4);
          const mx = (p1.px + p2.px) / 2, my = (p1.py + p2.py) / 2;
          const bExt = this._col(255 * al * 0.5 * (0.7 + 0.3 * prof), tinte);
          linea(p1.px, p1.py, mx, my, bExt); linea(mx, my, p2.px, p2.py, bExt);
          linea(p1.px * 0.3 + mx * 0.7, p1.py * 0.3 + my * 0.7, p2.px * 0.3 + mx * 0.7, p2.py * 0.3 + my * 0.7,
            this._col(255 * Math.min(1, al * 1.3) * (0.7 + 0.3 * prof), tinte), 2);
        } else {
          linea(p1.px, p1.py, p2.px, p2.py, this._col(255 * al * (0.65 + 0.3 * prof), tinte));
        }
      }
    }

    // Partículas con estela
    for (const p of this.particulas) {
      const q = p.pos(this.rotY);
      if (q.z < -R * 0.5) continue;
      for (const [off, af, sf] of [[-0.04, 0.5, 0.6], [-0.08, 0.25, 0.4]]) {
        const e = p.pos(this.rotY, off), re = Math.max(0.5, p.tam * q.s * sf);
        c.beginPath(); c.arc(e.px, C + p.radio * Math.sin(p.elev), re, 0, 2 * Math.PI);
        c.fillStyle = this._col(200 * p.brillo * q.s * af, tinte); c.fill();
      }
      c.beginPath(); c.arc(q.px, q.py, Math.max(0.5, p.tam * q.s), 0, 2 * Math.PI);
      c.fillStyle = this._col(200 * p.brillo * q.s, tinte); c.fill();
    }

    // Neuronas (de atrás hacia delante)
    P.map((p, i) => [p, this.nodos[i]]).sort((a, b) => a[0].z - b[0].z).forEach(([p, n]) => {
      const pul = Math.sin(n.pulso) * 0.5 + 0.5, r = n.radioBase * p.s * (1 + pul * 0.45);
      const base = n.alerta ? PIEL.alerta : tinte;
      if (n.activo) {
        for (const [hf, ha] of [[3.5, 0.15], [2.0, 0.35]]) {
          c.beginPath(); c.arc(p.px, p.py, r * hf, 0, 2 * Math.PI);
          c.strokeStyle = this._col(255 * ha * pul * p.s * (n.fijo ? 1.6 : 1), base); c.lineWidth = 1; c.stroke();
        }
        c.beginPath(); c.arc(p.px, p.py, r, 0, 2 * Math.PI);
        c.fillStyle = this._col(230 * (0.6 + 0.4 * pul) * p.s, base); c.fill();
      } else {
        c.beginPath(); c.arc(p.px, p.py, r, 0, 2 * Math.PI);
        c.fillStyle = rgba(mezcla(PIEL.neuronaDim, PIEL.nucleo, 0.25), Math.min(1, (70 * p.s) / 255 * 3)); c.fill();
      }
    });

    // Núcleo central: corona, 4 capas y destello
    const nr = this.nucleoR * 0.85;
    for (const [rc, ac] of [[nr * 3.2, 0.06], [nr * 2.4, 0.12], [nr * 1.8, 0.22]]) {
      c.beginPath(); c.arc(C, C, rc, 0, 2 * Math.PI);
      c.fillStyle = this._col(255 * ac * (0.8 + 0.2 * Math.sin(this.pulsoGlobal * 1.5)), mezcla(PIEL.nucleoInt, tinte, 0.3)); c.fill();
    }
    [[1.6, 0.25], [1.25, 0.5], [1.0, 0.85], [0.7, 1.0]].forEach(([f, a], capa) => {
      c.beginPath(); c.arc(C, C, nr * f, 0, 2 * Math.PI);
      c.fillStyle = rgba(mezcla(PIEL.nucleoInt, BLANCO_NUCLEO, Math.min(capa, 3) / 3), a); c.fill();
    });
    for (const [rd, col] of [[6, rgb(FLARE)], [3, "#fff"]]) {
      c.beginPath(); c.arc(C, C, rd, 0, 2 * Math.PI); c.fillStyle = col; c.fill();
    }
  }
}

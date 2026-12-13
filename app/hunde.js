// DesktopDogs – Bühne: Hunde als Plüschfiguren.
// Der Körper jedes Hundes ist EINE verschmolzene Form: Ellipsoide (Rumpf, Kopf, Beine, Ohren, Rute), die im
// Fragment-Shader per Abstandsfeld weich ineinander übergehen (Strahlverfolgung). Augen, Nase, Zunge und Halsband
// sind gewöhnliche Netze; die Tiefe der verschmolzenen Form wird mitgeschrieben, damit beides zusammenpasst.
import { HUELLE } from './ton/huelle.js';
import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, LinearFilter, Matrix3, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, Plane, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, Vector4, WebGLRenderer,
} from './three.module.js';

const SYMBOL = new URLSearchParams(location.search).has('symbol'); // nur für das Programmsymbol
const NEIGUNG = 0.2;
// Tiefenabstand zwischen zwei Hunden: größer als ein quer stehender Hund lang ist, damit nie Körperteile zweier Hunde ineinander stecken und der vordere immer ganz vorn ist
const ABSTAND = 1.9;
// Uniformen. Ärmelstreifen von unten nach oben: 1 = schmal, 2 = mittelbreit, 7 = breit (Admirale).
// Deutsche Marine nach der Anordnung des Bundespräsidenten über die Dienstgradbezeichnungen und die Uniform der Soldaten (Anlage 2), US Navy nach den Uniform Regulations (Kapitel 4).
const STREIFEN_DE = [[2], [2, 2], [2, 1, 2], [2, 1, 1, 2], [2, 2, 2], [2, 2, 1, 2], [2, 2, 2, 2], [7, 1], [7, 2], [7, 2, 2], [7, 2, 2, 2]];
const STREIFEN_US = [[2], [2, 1], [2, 2], [2, 1, 2], [2, 2, 2], [2, 2, 2, 2], [7], [7, 2], [7, 2, 2], [7, 2, 2, 2], [7, 2, 2, 2, 2]];
const UNIFORMEN = {
  marineDE: { stoff: '#161c33', hemd: '#f7f7f7', krawatte: '#101014', metall: '#e6b93a', knopf: 2, raenge: STREIFEN_DE, stab: 4, admiral: 7, kappe: { art: 'teller', deckel: '#f7f7f7', band: '#101014' } },
  navyUS: { stoff: '#0f121d', hemd: '#f7f7f7', krawatte: '#101014', metall: '#e6b93a', knopf: 2, raenge: STREIFEN_US, stab: 4, admiral: 6, kappe: { art: 'teller', deckel: '#f7f7f7', band: '#101014' } },
  polizeiDE: { stoff: '#1b2a55', hemd: '#bcd0ee', krawatte: '#14204a', metall: '#d9dde3', knopf: 1, emblem: 3, kappe: { art: 'teller', deckel: '#f7f7f7', band: '#1b2a55' } },
  polizeiUS: { stoff: '#18203a', metall: '#e6b93a', knopf: 1, emblem: 3, kappe: { art: 'acht', deckel: '#18203a', band: '#101014' } },
  polizeiGB: { stoff: '#0e0e13', hemd: '#f7f7f7', krawatte: '#101014', metall: '#d9dde3', knopf: 1, kappe: { art: 'helm', deckel: '#0e0e13' } },
  polizeiFR: { stoff: '#16204a', hemd: '#bcd0ee', krawatte: '#14204a', metall: '#d9dde3', knopf: 1, kappe: { art: 'kepi', deckel: '#16204a', band: '#101014' } },
  polizeiIT: { stoff: '#0c0c11', hemd: '#f7f7f7', krawatte: '#101014', metall: '#d9dde3', knopf: 1, schaerpe: true, bund: '#c62828', kappe: { art: 'teller', deckel: '#0c0c11', band: '#0c0c11', paspel: '#c62828' } },
};
const uniformVon = c => UNIFORMEN[c.uniform] || UNIFORMEN.marineDE;
const rangVon = c => { const U = uniformVon(c); return U.raenge ? U.raenge[Math.max(0, Math.min(U.raenge.length - 1, Math.round(Number(c.rang) || 0)))] : null; };
// Schulterklappe: dunkler Grund, goldene Streifen wie am Ärmel, darüber der Stern
function klappenBild(streifen, U) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = U.stoff; g.fillRect(0, 0, 64, 128); g.fillStyle = U.metall;
  let y = 122; for (const b of streifen) { const h = b === 7 ? 34 : b === 2 ? 11 : 6; y -= h; g.fillRect(0, y, 64, h); y -= 5; }
  const sx = 32, sy = Math.max(12, y - 12); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.5 : 10, w = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(sx + Math.cos(w) * r, sy + Math.sin(w) * r); } g.closePath(); g.fill();
  const t = new CanvasTexture(cv); t.colorSpace = SRGBColorSpace; return t;
}
const MAXB = 42;       // höchstens so viele Ellipsoide je Hund
const SCHLAF_NACH = 120; // Sekunden ohne Eingabe
const BILDER_JE_SEKUNDE = 30;

// ---------- Verschmolzener Körper ----------
const vsK = `
varying vec3 vP;
void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fsK = `
#define MAXB ${MAXB}
uniform int uN;
uniform mat3 uM[MAXB]; uniform vec3 uC[MAXB]; uniform vec3 uRad[MAXB]; uniform vec3 uCol[MAXB]; uniform float uK[MAXB];
uniform vec4 uSA[MAXB]; uniform vec3 uSACol[MAXB]; uniform vec4 uSB[MAXB]; uniform vec3 uSBCol[MAXB];
uniform vec3 uDir; uniform vec3 uLicht; uniform float uFuzz; uniform float uGlanz; uniform float uDeck;
uniform vec4 uBand; uniform vec3 uBandCol; uniform float uKleid; uniform vec3 uKleidCol; uniform float uBandT[MAXB]; uniform vec3 uKleid2; uniform vec3 uKleidBund; uniform vec3 uKleidP; uniform float uKleidT[MAXB]; uniform vec4 uKleidS; uniform vec3 uKleidE; uniform vec4 uKleidA; uniform vec4 uUni; uniform vec3 uUniHemd; uniform vec3 uUniKraw; uniform vec3 uUniMetall; uniform float uRang[6]; uniform sampler2D uMal; uniform float uMalAn; uniform float uMalT[MAXB];
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
varying vec3 vP;
float gKleid = 0.0, gAermel = 0.0, gBund = 0.0, gBandF = 0.0, gVornY = 0.0, gVornW = 0.0, gBeinW = 0.0, gBeinY = 0.0; vec3 gBandC = vec3(0.0); // was die Kleidung bedeckt (Rumpf, Ärmel, Bündchen) und wo das Halsband liegt

// Abstand zu Ellipsoid i; q ist der Punkt im Einheitsraum des Ellipsoids.
float sd(int i, vec3 p, out vec3 q){
  q = uM[i] * (p - uC[i]);
  float k0 = length(q);
  float k1 = length(q / uRad[i]);
  return k0 < 0.001 ? -uRad[i].x : k0 * (k0 - 1.0) / k1;
}
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float feld(vec3 p){
  float d = 1e5; vec3 q;
  for (int i = 0; i < MAXB; i++) { if (i >= uN) break; d = smin(d, sd(i, p, q), uK[i]); }
  return d;
}
vec3 fleck(vec3 c, vec3 q, vec4 s, vec3 sc){
  float r = abs(s.w);
  if (r <= 0.0) return c;
  vec3 qq = s.w < 0.0 ? vec3(abs(q.x), q.y, q.z) : q; // negativer Radius: links und rechts gespiegelt
  return mix(c, sc, 1.0 - smoothstep(r * 0.7, r, distance(qq, s.xyz)));
}
vec3 farbe(vec3 p){
  vec3 summe = vec3(0.0); float gewicht = 0.0; vec3 q;
  vec4 m0 = vec4(0.0), m1 = vec4(0.0); // selbst gemaltes Muster: Rumpf von der Seite, Kopf von vorn
  if (uMalAn > 0.5) {
    vec3 a = uM[0] * (p - uC[0]), b = uM[1] * (p - uC[1]);
    m0 = texture2D(uMal, vec2(0.25 + clamp(a.z, -1.0, 1.0) * 0.235, 0.5 + clamp(a.y, -1.0, 1.0) * 0.47));
    m1 = texture2D(uMal, vec2(0.75 + clamp(b.x, -1.0, 1.0) * 0.235, 0.5 + clamp(b.y, -1.0, 1.0) * 0.47));
    m0.rgb = pow(m0.rgb / max(m0.a, 0.001), vec3(2.2)); m1.rgb = pow(m1.rgb / max(m1.a, 0.001), vec3(2.2));
  }
  float kr = 0.0, ka = 0.0, kb = 0.0, kv = 0.0, kvw = 0.0, kl = 0.0, kly = 0.0;
  for (int i = 0; i < MAXB; i++) {
    if (i >= uN) break;
    float d = sd(i, p, q);
    float w = exp(-max(d, -0.06) * 34.0);
    if (uKleidT[i] > 1.5) { // Bein: der Ärmel reicht von oben bis zur gewählten Länge, unten ein Bündchen
      float g = 0.3 - 1.3 * uKleidS.y, da = uKleidS.y < 0.02 ? 0.0 : smoothstep(g - 0.06, g + 0.06, q.y);
      ka += w * da; kb += w * da * (1.0 - smoothstep(g + 0.1, g + 0.17, q.y));
      kl += w; kly += w * q.y / uRad[i].y; // Bein: Anteil und Höhe (−1 Pfote … 1 Ansatz) für die Strümpfe
      if (uKleidT[i] < 2.5) { kv += w * da * q.y; kvw += w * da; } // Vorderbein: Höhe am Ärmel für die Rangstreifen
    } else if (uKleidT[i] > 0.5) kr += w;
    vec3 c = fleck(fleck(uCol[i], q, uSA[i], uSACol[i]), q, uSB[i], uSBCol[i]);
    if (uMalT[i] > 1.5) c = mix(c, m1.rgb, m1.a); else if (uMalT[i] > 0.5) c = mix(c, m0.rgb, m0.a);
    summe += c * w; gewicht += w;
  }
  vec3 erg = summe / max(gewicht, 1e-6);
  gKleid = kr / max(gewicht, 1e-6); gAermel = ka / max(gewicht, 1e-6); gBund = kb / max(gewicht, 1e-6);
  gVornW = kvw / max(gewicht, 1e-6); gVornY = kv / max(kvw, 1e-6);
  gBeinW = kl / max(gewicht, 1e-6); gBeinY = kly / max(kl, 1e-6);
  if (uBand.w > 0.0) { // Halsband: schmaler Ring auf dem Rumpf, der dem Kopfumriss folgt
    float d0 = sd(0, p, q), d1 = sd(1, p, q);
    for (int i = 2; i < MAXB; i++) { if (i >= uN) break; if (uBandT[i] > 0.5) d0 = min(d0, sd(i, p, q)); } // Brust, Hals und Fellkragen tragen das Halsband mit
    float band = smoothstep(0.012, 0.024, d1) * (1.0 - smoothstep(0.082, 0.094, d1)) * (1.0 - smoothstep(0.05, 0.075, d0));
    erg = mix(erg, uBandCol * (d1 > 0.07 ? 0.82 : 1.0), band);
    gBandF = band; gBandC = uBandCol * (d1 > 0.07 ? 0.82 : 1.0);
  }
  return erg;
}
void main(){
  vec3 ro = vP, rd = uDir;
  float t = 0.0, minD = 1e5, tMin = 0.0; bool treffer = false;
  for (int s = 0; s < 64; s++) {
    float d = feld(ro + rd * t);
    if (d < minD) { minD = d; tMin = t; }
    if (d < 0.003) { treffer = true; break; }
    t += max(d * 0.85, 0.004);
    if (t > 4.6) break;
  }
  float a = 1.0;
  if (!treffer) { // knapp vorbei: weicher Plüschrand statt harter Kante
    a = 1.0 - smoothstep(0.0, uFuzz, minD);
    if (a < 0.02) discard;
    t = tMin;
  }
  vec3 p = ro + rd * t;
  vec2 e = vec2(1.0, -1.0) * 0.006;
  vec3 n = normalize(e.xyy * feld(p + e.xyy) + e.yyx * feld(p + e.yyx) + e.yxy * feld(p + e.yxy) + e.xxx * feld(p + e.xxx));
  vec3 c = farbe(p);
  if (uKleid > 0.5) {
    vec3 q0 = uM[0] * (p - uC[0]); float k0 = length(q0), dk = k0 * (k0 - 1.0) / length(q0 / uRad[0]);
    float zn = q0.z / uRad[0].z, ang = atan(q0.x / uRad[0].x, q0.y / uRad[0].y), rund = ang / 6.2832;
    float an = (1.0 - smoothstep(0.035, 0.07, dk)) * smoothstep(-0.8, -0.72, zn) * (1.0 - smoothstep(0.74, 0.82, zn));
    float buend = max(smoothstep(0.58, 0.62, zn), 1.0 - smoothstep(-0.64, -0.6, zn));
    float aermel = smoothstep(0.35, 0.6, gAermel);
    if (uKleidS.x > 0.5) { an = smoothstep(0.35, 0.6, gKleid + gAermel); buend = 0.0; } // Anzug: der ganze Rumpf samt Po, nur die Rute schaut heraus
    else an = max(an, aermel);
    buend = max(buend * (1.0 - aermel), smoothstep(0.3, 0.55, gBund));
    vec3 kc = uKleidCol;
    if (uKleid < 1.5) {
      kc *= 0.93 + 0.07 * sin(zn * 90.0);
      float zack = abs(fract(rund * 8.0) - 0.5) * 2.0 - 0.5;
      float linie = max(1.0 - smoothstep(0.03, 0.05, abs(zn - 0.27 - zack * 0.14)), 1.0 - smoothstep(0.03, 0.05, abs(zn + 0.27 + zack * 0.14)));
      kc = mix(kc, vec3(0.97), linie);
      kc = mix(kc, vec3(0.16, 0.5, 0.26), 1.0 - smoothstep(0.1, 0.15, length(vec2(fract(rund * 8.0 + 0.5) - 0.5, zn * 2.6))));
      kc = mix(kc, vec3(0.97), buend);
    } else if (uKleid < 2.5) {
      kc *= 0.95 + 0.05 * sin(ang * 60.0);
      kc = mix(kc, vec3(0.36, 0.24, 0.14), buend);
      kc = mix(kc, kc * 0.78, 1.0 - smoothstep(0.1, 0.13, abs(ang)));
      kc = mix(kc, vec3(0.93, 0.76, 0.5), 1.0 - smoothstep(0.035, 0.05, length(vec2(ang * 0.45, (fract(zn * 3.0 + 0.5) - 0.5) / 3.0))));
    } else if (uKleid < 3.5) {
      kc = mix(kc, kc * 0.6, buend);
      kc = mix(kc, vec3(0.96), 1.0 - smoothstep(0.05, 0.07, abs(abs(ang) - 1.5)));
    } else if (uKleid < 4.5) { // Ringelpullover
      kc = mix(kc, vec3(0.97), smoothstep(0.44, 0.56, abs(fract(zn * 3.5) - 0.5) * 2.0));
      kc *= 0.94 + 0.06 * sin(ang * 50.0);
      kc = mix(kc, uKleidCol * 0.7, buend);
    } else if (uKleid < 5.5) { // Regenmantel
      kc = mix(kc, kc * 0.8, buend);
      kc = mix(kc, kc * 0.82, 1.0 - smoothstep(0.015, 0.03, abs(ang)));
      kc = mix(kc, vec3(0.2, 0.22, 0.28), 1.0 - smoothstep(0.035, 0.05, length(vec2(ang * 0.45 - 0.05, (fract(zn * 3.0 + 0.5) - 0.5) / 3.0))));
    } else if (uKleid < 6.5) { // Bienenkostüm
      kc = mix(kc, vec3(0.1, 0.09, 0.08), smoothstep(0.4, 0.52, abs(fract(zn * 2.6 + 0.2) - 0.5) * 2.0));
    } else if (uKleid < 7.5) { // Karohemd
      float a1 = smoothstep(0.45, 0.55, abs(fract(zn * 4.0) - 0.5) * 2.0), a2 = smoothstep(0.45, 0.55, abs(fract(rund * 10.0) - 0.5) * 2.0);
      kc = kc * (1.0 - 0.3 * a1) * (1.0 - 0.3 * a2);
      kc = mix(kc, vec3(0.96, 0.9, 0.72), 0.7 * max(1.0 - smoothstep(0.03, 0.06, abs(fract(zn * 4.0 + 0.25) - 0.5)), 1.0 - smoothstep(0.03, 0.06, abs(fract(rund * 10.0 + 0.25) - 0.5))));
      kc = mix(kc, uKleidCol * 0.55, buend);
    } else if (uKleid < 8.5) { // Matrosenhemd
      kc = mix(vec3(0.97), uKleidCol, 1.0 - smoothstep(0.2, 0.3, abs(fract(zn * 4.5) - 0.5) * 2.0));
      kc = mix(kc, uKleidCol, buend);
    } else if (uKleid < 9.5) { // Pünktchenkleid
      float sp = floor(rund * 10.0 + 10.0);
      vec2 g = vec2(fract(rund * 10.0) - 0.5, fract(zn * 2.3 + sp * 0.5) - 0.5);
      kc = mix(kc, vec3(0.98), 1.0 - smoothstep(0.2, 0.25, length(g)));
      kc = mix(kc, vec3(0.98), buend);
    } else if (uKleid < 10.5) { // Hawaiihemd
      float sp = floor(rund * 8.0 + 8.0);
      vec2 g = vec2(fract(rund * 8.0) - 0.5, fract(zn * 1.9 + sp * 0.5) - 0.5);
      float rr = length(g), aa = atan(g.y, g.x);
      kc = mix(kc, vec3(0.99, 0.97, 0.92), 1.0 - smoothstep(0.0, 0.04, rr - 0.24 - 0.11 * cos(aa * 5.0 + sp)));
      kc = mix(kc, vec3(0.98, 0.78, 0.2), 1.0 - smoothstep(0.07, 0.1, rr));
      vec2 g2 = vec2(fract(rund * 8.0 + 0.5) - 0.5, fract(zn * 1.9 + sp * 0.5 + 0.5) - 0.5);
      kc = mix(kc, vec3(0.2, 0.62, 0.42), 1.0 - smoothstep(0.1, 0.13, length(g2 * vec2(1.0, 2.4))));
      kc = mix(kc, uKleidCol * 0.75, buend);
    } else if (uKleid < 11.5) { // Trikot mit Längsstreifen
      kc = mix(kc, vec3(0.97), smoothstep(0.42, 0.5, abs(fract(rund * 7.0 + 0.5) - 0.5) * 2.0) * (1.0 - aermel));
      kc = mix(kc, uKleidCol * 0.6, buend);
    } else if (uKleid < 12.5) { // Smoking: weiße Hemdbrust am Bauch, Knöpfe
      float bx = abs(q0.x) / uRad[0].x, by = q0.y / uRad[0].y, v0 = -0.05, vAuf = smoothstep(v0, 1.0, zn), bw = (v0 < -0.1 ? 0.7 : 0.5) * vAuf;
      float bOben = 1.0 - smoothstep(-0.03, 0.03, by - mix(-0.6, 0.72, smoothstep(v0, 0.9, zn)));
      float brust = (1.0 - smoothstep(bw - 0.012, bw + 0.012, bx)) * smoothstep(v0, v0 + 0.04, zn) * bOben * (1.0 - aermel);
      float revers = (1.0 - smoothstep(0.0, 0.016, abs(bx - bw - 0.075) - 0.06)) * smoothstep(v0 - 0.12, v0 - 0.06, zn) * bOben * (1.0 - aermel) * (1.0 - brust);
      kc = mix(kc, uKleidCol * 1.7 + 0.09, revers); // glänzendes Revers
      kc = mix(kc, vec3(0.97), brust);
      kc = mix(kc, vec3(0.08), brust * (1.0 - smoothstep(0.02, 0.03, length(vec2(q0.x, (fract(zn * 3.5 + 0.5) - 0.5) * uRad[0].z / 3.5)) / uRad[0].x))); // Hemdknöpfe
      kc = mix(kc, vec3(0.97), buend);
    } else if (uKleid > 18.5) { // Tracht: vorn ein kariertes Hemd, hinten die Lederhose, darüber Hosenträger mit Quersteg
      float hint = aermel * (1.0 - smoothstep(0.35, 0.65, gVornW / max(gAermel, 1e-4))); // Hosenbein an den Hinterbeinen
      float hose = max(1.0 - smoothstep(-0.1, -0.06, zn), hint) * (1.0 - (aermel - hint));
      float l1 = 1.0 - smoothstep(0.1, 0.16, abs(fract(zn * 7.0) - 0.5)), l2 = 1.0 - smoothstep(0.1, 0.16, abs(fract(rund * 22.0) - 0.5));
      vec3 hemd = mix(vec3(0.97), uKleid2, 0.5 * l1 + 0.5 * l2); // weiß mit farbigem Karo
      vec3 leder = uKleidCol * (0.94 + 0.06 * sin(zn * 37.0 + ang * 9.0));
      kc = mix(hemd, leder, hose);
      kc = mix(kc, uKleidCol * 0.62, (1.0 - smoothstep(0.0, 0.012, abs(zn + 0.08) - 0.035)) * (1.0 - aermel)); // Hosenbund
      float tr = (1.0 - smoothstep(0.0, 0.03, abs(abs(ang) - 0.62) - 0.1)) * smoothstep(-0.1, -0.06, zn) * (1.0 - aermel); // zwei Träger über den Rücken
      float steg = (1.0 - smoothstep(0.0, 0.012, abs(zn - 0.36) - 0.07)) * (1.0 - smoothstep(0.6, 0.66, abs(ang))) * (1.0 - aermel); // Quersteg
      float traeger = max(tr, steg);
      kc = mix(kc, uKleidCol * 0.86, traeger);
      float naht = max((1.0 - smoothstep(0.0, 0.012, abs(abs(ang) - 0.62) - 0.012)) * tr, (1.0 - smoothstep(0.0, 0.006, abs(zn - 0.36) - 0.045)) * steg * step(0.006, abs(zn - 0.36) - 0.03));
      kc = mix(kc, uKleidBund, 0.85 * naht); // gestickte Zierlinie
      vec2 bl = vec2(ang * 0.42, (zn - 0.36) * uRad[0].z / uRad[0].x * 0.5);
      float blatt = 1.0 - smoothstep(0.045, 0.06, length(bl) * (1.0 + 0.28 * cos(5.0 * atan(bl.y, bl.x))));
      kc = mix(kc, vec3(0.98), blatt * steg); // Blüte auf dem Steg
      kc = mix(kc, vec3(0.95, 0.78, 0.2), (1.0 - smoothstep(0.012, 0.02, length(bl))) * steg);
      kc = mix(kc, mix(vec3(0.9), uKleidBund, step(0.5, hint)), buend); // Ärmelbündchen weiß, Saum der Hosenbeine bestickt
    } else if (uKleid > 17.5) { // Uniform: Hemd mit Krawatte, Knopfreihen, Ärmelstreifen nach Dienstgrad, Schärpe
      float bx = abs(q0.x) / uRad[0].x, by = q0.y / uRad[0].y, v0 = -0.25, vAuf = smoothstep(v0, 1.0, zn), bw = (v0 < -0.1 ? 0.7 : 0.5) * vAuf;
      float bOben = 1.0 - smoothstep(-0.03, 0.03, by - mix(-0.6, 0.72, smoothstep(v0, 0.9, zn)));
      float brust = (1.0 - smoothstep(bw - 0.012, bw + 0.012, bx)) * smoothstep(v0, v0 + 0.04, zn) * bOben * (1.0 - aermel);
      float revers = (1.0 - smoothstep(0.0, 0.016, abs(bx - bw - 0.075) - 0.06)) * smoothstep(v0 - 0.12, v0 - 0.06, zn) * bOben * (1.0 - aermel) * (1.0 - brust);
      float vorn = brust;
      kc = uKleidCol;
      kc = mix(kc, uKleidCol * 1.35 + 0.03, revers * uUni.x); // Kragenaufschlag
      kc = mix(kc, uUniHemd, vorn * uUni.x);
      float tw = mix(0.05, 0.035, vAuf) + 0.03 * smoothstep(0.84, 0.92, vAuf);
      kc = mix(kc, uUniKraw, vorn * uUni.x * (1.0 - smoothstep(tw - 0.012, tw + 0.012, bx))); // Krawatte mit Knoten
      float ks = uUni.y > 1.5 ? 0.3 : 0.0, kn = 1.0 - smoothstep(0.035, 0.047, length(vec2(abs(q0.x) - ks * uRad[0].x, (fract(zn * 3.5 + 0.5) - 0.5) * uRad[0].z / 3.5)) / uRad[0].x);
      kc = mix(kc, uUniMetall, kn * step(0.5, uUni.y) * step(by, 0.1) * (1.0 - smoothstep(v0 - 0.08, v0 - 0.02, zn) * uUni.x) * step(-0.62, zn) * (1.0 - aermel)); // Knopfreihen unter dem Kragen
      kc = mix(kc, vec3(0.96), uUni.z * (1.0 - smoothstep(0.07, 0.1, abs(zn * 0.9 + ang * 0.3 - 0.1))) * (1.0 - aermel) * (1.0 - vorn) * smoothstep(-0.55, -0.4, zn));
      float st = 0.0, pos = 0.3 - 1.3 * uKleidS.y + 0.16;
      for (int j = 0; j < 6; j++) { float b = uRang[j] * 0.042; if (b > 0.0) { st = max(st, smoothstep(pos - 0.012, pos + 0.012, gVornY) * (1.0 - smoothstep(pos + b - 0.012, pos + b + 0.012, gVornY))); pos += b + 0.045; } }
      kc = mix(kc, uUniMetall, st * smoothstep(0.3, 0.5, gVornW));
      kc = mix(kc, uKleidBund, buend);
    } else if (uKleid < 13.5) { // Regenbogenpullover
      float st = clamp((zn + 0.6) / 1.2, 0.0, 0.999) * 6.0, nr = floor(st);
      vec3 rb = nr < 0.5 ? vec3(0.55, 0.3, 0.8) : nr < 1.5 ? vec3(0.22, 0.5, 0.9) : nr < 2.5 ? vec3(0.25, 0.72, 0.4) : nr < 3.5 ? vec3(0.98, 0.84, 0.22) : nr < 4.5 ? vec3(0.97, 0.56, 0.18) : vec3(0.9, 0.24, 0.24);
      kc = rb * (0.94 + 0.06 * sin(ang * 50.0));
      kc = mix(kc, uKleidCol, buend);
    } else if (uKleid < 14.5) { // Tarnweste
      float n1 = sin(zn * 7.0 + sin(ang * 3.0) * 2.2) * sin(ang * 3.5 + zn * 4.0), n2 = sin(zn * 11.0 - ang * 2.0 + 1.7) * sin(ang * 5.0 + 0.6);
      kc = mix(kc, uKleidCol * 0.55, smoothstep(0.15, 0.25, n1));
      kc = mix(kc, vec3(0.6, 0.55, 0.38), smoothstep(0.45, 0.55, n2));
      kc = mix(kc, uKleidCol * 0.45, buend);
    } else if (uKleid < 15.5) { // Herzchenpullover
      float sp = floor(abs(rund) * 9.0);
      vec2 g = vec2(fract(zn * 2.1 + sp * 0.5) - 0.5, 0.5 - fract(abs(rund) * 9.0)) * 3.0;
      g.y -= sqrt(abs(g.x)) * 0.55 - 0.2;
      kc = mix(kc, vec3(0.99, 0.95, 0.96), 1.0 - smoothstep(0.62, 0.72, length(g)));
      kc *= 0.95 + 0.05 * sin(ang * 50.0);
      kc = mix(kc, vec3(0.98), buend);
    } else if (uKleid > 16.5) { // eigenes Design: Muster, zweite Farbe, Bündchen und Mustergröße frei gewählt
      float m = uKleidP.x, di = uKleidP.y, mu = 0.0;
      if (m < 0.5) mu = 0.0;
      else if (m < 1.5) mu = smoothstep(0.44, 0.56, abs(fract(zn * 3.5 * di) - 0.5) * 2.0);
      else if (m < 2.5) mu = smoothstep(0.42, 0.5, abs(fract(rund * floor(7.0 * di + 0.5) + 0.5) - 0.5) * 2.0);
      else if (m < 3.5) { float n = floor(10.0 * di + 0.5), sp = floor(rund * n + n); mu = 1.0 - smoothstep(0.2, 0.25, length(vec2(fract(rund * n) - 0.5, fract(zn * 2.3 * di + sp * 0.5) - 0.5))); }
      else if (m < 4.5) { float n = floor(10.0 * di + 0.5); mu = 0.5 * smoothstep(0.45, 0.55, abs(fract(zn * 4.0 * di) - 0.5) * 2.0) + 0.5 * smoothstep(0.45, 0.55, abs(fract(rund * n) - 0.5) * 2.0); }
      else if (m < 5.5) { float n = floor(9.0 * di + 0.5), sp = floor(abs(rund) * n); vec2 g = vec2(fract(zn * 2.1 * di + sp * 0.5) - 0.5, 0.5 - fract(abs(rund) * n)) * 3.0; g.y -= sqrt(abs(g.x)) * 0.55 - 0.2; mu = 1.0 - smoothstep(0.62, 0.72, length(g)); }
      else if (m < 6.5) { float n = floor(8.0 * di + 0.5), zack = abs(fract(rund * n) - 0.5) * 2.0 - 0.5; mu = 1.0 - smoothstep(0.1, 0.14, abs(fract(zn * 2.0 * di + zack * 0.3) - 0.5)); }
      else if (m > 7.5 && m < 8.5) { float n = floor(8.0 * di + 0.5); mu = 1.0 - smoothstep(0.3, 0.36, abs(fract(zn * 3.0 * di) - 0.5) + abs(fract(rund * n) - 0.5)); }
      else if (m > 8.5 && m < 9.5) mu = smoothstep(0.44, 0.56, abs(fract(zn * 3.5 * di + 0.13 * sin(rund * 6.2832 * floor(6.0 * di + 0.5))) - 0.5) * 2.0);
      else if (m > 9.5) mu = mod(floor(zn * 4.0 * di + 20.0) + floor(rund * floor(10.0 * di + 0.5) + 20.0), 2.0);
      else { float n = floor(9.0 * di + 0.5), sp = floor(abs(rund) * n); vec2 g = vec2(fract(zn * 2.1 * di + sp * 0.5) - 0.5, 0.5 - fract(abs(rund) * n)); mu = 1.0 - smoothstep(0.0, 0.03, length(g) - 0.2 - 0.1 * cos(atan(g.x, g.y) * 5.0)); }
      kc = mix(uKleidCol, uKleid2, mu * (1.0 - aermel)) * (0.95 + 0.05 * sin(ang * 50.0));
      kc = mix(kc, uKleidBund, buend);
    } else { // Warnweste mit Leuchtstreifen
      kc = mix(kc, vec3(0.86, 0.88, 0.9), 1.0 - smoothstep(0.07, 0.09, abs(abs(zn) - 0.3)));
      kc = mix(kc, vec3(0.86, 0.88, 0.9), 1.0 - smoothstep(0.1, 0.13, abs(abs(ang) - 1.2)));
      kc = mix(kc, vec3(0.25, 0.27, 0.3), buend);
    }
    if (uKleidS.z > 0.5) { // Emblem auf beiden Flanken
      // in echten Längen gemessen (entlang des Rumpfs und über den Umfang), damit das Emblem nicht gestaucht wird
      float er = 0.5 * (uRad[0].x + uRad[0].y);
      vec2 g = vec2((zn - uKleidP.z) * uRad[0].z, (1.45 - abs(ang)) * er) / (0.52 * er * max(uKleidS.w, 0.3)); float em;
      if (uKleid > 17.5 && uKleid < 18.5) g = vec2((zn - 0.25) * uRad[0].z, (1.2 - abs(ang)) * er) / (0.36 * er); // Uniform: Abzeichen vorn auf der Brust
      if (uKleidS.z < 1.5) em = 1.0 - smoothstep(0.6, 0.68, length(g));
      else if (uKleidS.z < 2.5) { g.y -= sqrt(abs(g.x)) * 0.55 - 0.2; em = 1.0 - smoothstep(0.62, 0.72, length(g)); }
      else if (uKleidS.z < 3.5) em = 1.0 - smoothstep(0.0, 0.06, length(g) - 0.5 - 0.22 * cos(atan(g.x, g.y) * 5.0));
      else if (uKleidS.z < 4.5) { // Pfote: Ballen und vier Zehen
        float dp = length((g - vec2(0.0, -0.22)) / vec2(1.0, 0.8)) - 0.36;
        dp = min(dp, length(vec2(abs(g.x) - 0.2, g.y - 0.42)) - 0.16); dp = min(dp, length(vec2(abs(g.x) - 0.52, g.y - 0.12)) - 0.15);
        em = 1.0 - smoothstep(0.0, 0.06, dp);
      } else if (uKleidS.z < 5.5) em = 1.0 - smoothstep(0.62, 0.7, abs(g.x) * 1.15 + abs(g.y) * 0.85);
      else em = 1.0 - smoothstep(0.0, 0.06, min(max(abs(g.x) - 0.2, abs(g.y) - 0.62), max(abs(g.x) - 0.62, abs(g.y) - 0.2)));
      if (uKleidA.w > 0.5) kc = mix(kc, uKleidA.rgb, aermel * (1.0 - smoothstep(0.2, 0.45, gBund))); // Ärmel in eigener Farbe
      kc = mix(kc, uKleidE, em * (1.0 - aermel));
    }
    c = mix(c, kc, an);
    if (uKleid > 18.5) { // Trachtenstrümpfe: grob gestrickt, oben ein umgeschlagener Rand mit farbigem Streifen
      float so = smoothstep(0.35, 0.6, gBeinW) * (1.0 - smoothstep(-0.2, -0.14, gBeinY));
      vec3 sc = vec3(0.93, 0.9, 0.82) * (0.93 + 0.07 * sin(gBeinY * 70.0));
      sc = mix(sc, vec3(0.97, 0.95, 0.9), smoothstep(-0.36, -0.33, gBeinY));
      sc = mix(sc, uKleidBund, 1.0 - smoothstep(0.0, 0.012, abs(gBeinY + 0.27) - 0.03));
      c = mix(c, sc, so);
    }
    c = mix(c, gBandC, gBandF); // das Halsband liegt über der Kleidung
  }
  // Schlagschatten der eigenen Körperteile (Kopf auf Brust, Ohren auf Kopf, Beine auf Bauch), weich auslaufend
  float sch = 1.0, ts = 0.06;
  for (int i = 0; i < 7; i++) { float h = feld(p + n * 0.025 + uLicht * ts); sch = min(sch, 5.0 * h / ts); ts += clamp(h, 0.06, 0.22); }
  sch = smoothstep(0.0, 1.0, clamp(sch, 0.0, 1.0));
  // Verschattung in Falten und Mulden, eng und weit
  float falte = 0.55 * clamp(feld(p + n * 0.1) / 0.1, 0.0, 1.0) + 0.45 * clamp(feld(p + n * 0.3) / 0.3, 0.0, 1.0);
  float hell = smoothstep(-0.55, 0.9, dot(n, uLicht)) * mix(0.62, 1.0, sch);
  float rand = pow(1.0 - abs(dot(n, rd)), 2.5);
  vec3 dunkel = c * vec3(0.68, 0.64, 0.73); // Schatten leicht kühl statt nur grau
  c = mix(dunkel, c * vec3(1.08, 1.05, 1.0), hell) * mix(0.76, 1.0, falte) + (c * 0.55 + 0.1) * rand * (0.45 + 0.55 * hell);
  if (uGlanz < 0.01) { // Fell: feine Körnung wie kurze Plüschhaare, am Rand etwas kräftiger
    float fk = fract(sin(dot(floor(p * 95.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float fk2 = fract(sin(dot(floor(p * 47.0 + 3.1), vec3(26.7, 51.3, 17.9))) * 24634.63);
    c *= 1.0 + (fk * 0.6 + fk2 * 0.4 - 0.5) * (0.07 + 0.08 * rand);
  }
  // Glanzlicht: hängt am Licht, nicht an der Form – dreht sich also nicht mit
  float gl = max(dot(n, normalize(uLicht - rd)), 0.0);
  c += uGlanz * sch * (smoothstep(0.955, 0.975, gl) * 0.75 + pow(gl, 24.0) * 0.22);
  // Ein- und Ausblenden gerastert statt durchscheinend: so bleibt Verdecktes (Lider, Zunge) verdeckt
  if (uDeck < 0.999 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > uDeck) discard;
  gl_FragColor = vec4(c, a);
  vec4 cp = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_FragDepth = cp.z / cp.w * 0.5 + 0.5;
  #include <colorspace_fragment>
}`;

const geoKugel = new SphereGeometry(1, 40, 28);
const geoKapsel = new CapsuleGeometry(1, 1.5, 8, 24);
const geoFlaeche = new PlaneGeometry(1, 1);
const geoHuelle = new BoxGeometry(2.8, 2.9, 3.2).translate(0, 1.25, 0);

function glatt(eltern, geo, mat, pos, scale, rot) {
  const m = new Mesh(geo, mat);
  m.position.set(...pos); m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  eltern.add(m);
  return m;
}

const schattenTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(10,20,35,.75)'); g.addColorStop(1, 'rgba(10,20,35,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
})();

const STANDARD = { id: 'a', name: '', rasse: 'mops', fell: '#e2bd86', bauch: '#f2dcb2', schnauze: '#3a2c27', ohr: '#3a2c27', pfote: '#d9b57f',
  fleck: '#35323a', iris: '#b97a34', band: '#d9463e', zeichnung: 'maske', baeckchen: false, ohren: 'haeng', rute: 'ringel' };

// Rutenformen als Pfad [nach hinten, nach oben]; „eigen“ kommt aus der Zeichnung im Einrichtungsfenster.
const RUTEN = {
  buschig: [[0, 0], [0.09, -0.01], [0.18, -0.08], [0.25, -0.2], [0.29, -0.34]],
  pompon:  [[0, 0], [0.04, 0.08], [0.08, 0.17], [0.11, 0.27]],
  lang:  [[0, 0], [0.1, 0.05], [0.2, 0.15], [0.27, 0.28], [0.3, 0.43]],
  knick: [[0, 0], [0.05, 0.12], [0.09, 0.27], [0.13, 0.3], [0.27, 0.27], [0.4, 0.2]],
};
// Pfad auf gleich lange Stücke umrechnen
function gleichmaessig(pfad, anzahl) {
  const lang = [0];
  for (let i = 1; i < pfad.length; i++) lang.push(lang[i - 1] + Math.hypot(pfad[i][0] - pfad[i - 1][0], pfad[i][1] - pfad[i - 1][1]));
  const ganz = lang[lang.length - 1] || 1, aus = [];
  for (let k = 0, i = 1; k < anzahl; k++) {
    const ziel = ganz * k / (anzahl - 1);
    while (i < pfad.length - 1 && lang[i] < ziel) i++;
    const f = (ziel - lang[i - 1]) / ((lang[i] - lang[i - 1]) || 1);
    aus.push([pfad[i - 1][0] + (pfad[i][0] - pfad[i - 1][0]) * f, pfad[i - 1][1] + (pfad[i][1] - pfad[i - 1][1]) * f]);
  }
  return aus;
}
// Namensplakette fürs Halsband
function plakette(name, form = 'knochen') {
  const c = document.createElement('canvas'); c.width = 320; c.height = 128;
  const x = c.getContext('2d');
  const knochen = (zugabe, farbe) => {
    x.fillStyle = farbe;
    for (const [mx, my] of [[36, 38], [36, 90], [284, 38], [284, 90]]) { x.beginPath(); x.arc(mx, my, 30 + zugabe, 0, Math.PI * 2); x.fill(); }
    x.beginPath(); x.roundRect(36 - zugabe, 26 - zugabe, 248 + 2 * zugabe, 76 + 2 * zugabe, 14); x.fill();
  };
  // weitere Formen: rund (oval), Herz, Stern, eckig – jeweils mit dunklem Rand
  const pfad = zugabe => {
    x.beginPath();
    if (form === 'rund') x.ellipse(160, 64, 118 + zugabe, 56 + zugabe, 0, 0, Math.PI * 2);
    else if (form === 'eckig') x.roundRect(44 - zugabe, 14 - zugabe, 232 + 2 * zugabe, 100 + 2 * zugabe, 16);
    else if (form === 'herz') { const r = 1 + zugabe / 60; x.moveTo(160, 64 + 58 * r); x.bezierCurveTo(160 - 150 * r, 64 - 10 * r, 160 - 70 * r, 64 - 90 * r, 160, 64 - 30 * r); x.bezierCurveTo(160 + 70 * r, 64 - 90 * r, 160 + 150 * r, 64 - 10 * r, 160, 64 + 58 * r); }
    else for (let i = 0; i < 10; i++) { const w = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 + zugabe : 62 + zugabe; x.lineTo(160 + Math.cos(w) * r * 1.9, 66 + Math.sin(w) * r); }
    x.closePath();
  };
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#fbe08a'); g.addColorStop(1, '#e2ab2e');
  if (form === 'knochen') { knochen(4, '#9a6c14'); knochen(0, g); }
  else { x.fillStyle = '#9a6c14'; pfad(4); x.fill(); x.fillStyle = g; pfad(0); x.fill(); }
  const platz = { knochen: 226, rund: 190, eckig: 206, herz: 130, stern: 120 }[form];
  let gr = 56;
  do { x.font = '700 ' + gr + 'px "Segoe UI", sans-serif'; gr -= 2; } while (x.measureText(name).width > platz && gr > 14);
  x.fillStyle = '#3a2c27'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(name, 160, form === 'herz' ? 54 : 66);
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Körperbau je Rasse: Rumpfbreite, Rumpflänge, Beinlänge (1 = Mops), Kopfbreite und -höhe, Schnauzenlänge, Ohrgröße
const BAU = {
  mops:      { bw: 0.5,  lang: 0.64, bein: 1,    kw: 0.56, kh: 0.5,  schn: 0,    ohr: 0.82 },
  bully:     { bw: 0.54, lang: 0.64, bein: 1,    kw: 0.63, kh: 0.47, schn: 0,    ohr: 1 },
  dackel:    { bw: 0.4,  lang: 0.92, bein: 0.55, kw: 0.48, kh: 0.44, schn: 0.2,  ohr: 1, bh: 0.39 },
  corgi:     { bw: 0.5,  lang: 0.8,  bein: 0.6,  kw: 0.56, kh: 0.46, schn: 0.12, ohr: 1.05 },
  labrador:  { bw: 0.52, lang: 0.74, bein: 1.2,  kw: 0.54, kh: 0.48, schn: 0.15, ohr: 1 },
  beagle:    { bw: 0.5,  lang: 0.7,  bein: 1,    kw: 0.54, kh: 0.48, schn: 0.12, ohr: 1.1 },
  chihuahua: { bw: 0.33, lang: 0.56, bein: 1.02, kw: 0.44, kh: 0.42, schn: 0.11, ohr: 1.25, bh: 0.36, bd: 0.72, kopf: 0.93 },
  schaefer:  { bw: 0.47, lang: 0.8,  bein: 1.25, kw: 0.5,  kh: 0.47, schn: 0.22, ohr: 1.15 },
  pudel:     { bw: 0.42, lang: 0.66, bein: 1.3,  kw: 0.46, kh: 0.46, schn: 0.2,  ohr: 1.2,  bh: 0.42, bd: 0.85 },
  husky:     { bw: 0.48, lang: 0.76, bein: 1.15, kw: 0.54, kh: 0.47, schn: 0.16, ohr: 1 },
  dalmatiner: { bw: 0.45, lang: 0.74, bein: 1.25, kw: 0.5, kh: 0.47, schn: 0.17, ohr: 1,    bh: 0.43, bd: 0.9 },
  shiba:     { bw: 0.48, lang: 0.68, bein: 1,    kw: 0.56, kh: 0.47, schn: 0.1,  ohr: 0.9 },
  golden:    { bw: 0.52, lang: 0.76, bein: 1.15, kw: 0.55, kh: 0.48, schn: 0.15, ohr: 1 },
  spitz:     { bw: 0.44, lang: 0.56, bein: 0.75, kw: 0.5,  kh: 0.45, schn: 0.06, ohr: 0.7,  kopf: 0.95 },
  collie:    { bw: 0.46, lang: 0.76, bein: 1.1,  kw: 0.5,  kh: 0.46, schn: 0.18, ohr: 1 },
};
const _z = new Vector3(0, 0, 1);
const BAND_H = 0.66; // Lage des Halsbands: Kosinus des Winkels zwischen Kopfrichtung und Ring

// Shader-Material für eine verschmolzene Form aus Ellipsoiden; mit Bandfarbe bekommt das erste Ellipsoid ein Halsband
function formMaterial(blobs, bandFarbe) {
  const feld = (anzahl, mach) => Array.from({ length: anzahl }, (_, i) => mach(i));
  const spot = (i, j) => { const f = blobs[i] && blobs[i].spots[j]; return f ? new Vector4(f[0], f[1], f[2], f[3]) : new Vector4(0, 0, 0, 0); };
  const spotFarbe = (i, j) => { const f = blobs[i] && blobs[i].spots[j]; return new Color(f ? f[4] : '#000000'); };
  return new ShaderMaterial({
    vertexShader: vsK, fragmentShader: fsK, transparent: true,
    uniforms: {
      uN: { value: blobs.length },
      uM: { value: feld(MAXB, () => new Matrix3()) }, uC: { value: feld(MAXB, () => new Vector3()) }, uRad: { value: feld(MAXB, () => new Vector3(1, 1, 1)) },
      uCol: { value: feld(MAXB, i => new Color(blobs[i] ? blobs[i].col : '#000000')) },
      uK: { value: feld(MAXB, i => (blobs[i] ? blobs[i].k : 0.05)) },
      uSA: { value: feld(MAXB, i => spot(i, 0)) }, uSACol: { value: feld(MAXB, i => spotFarbe(i, 0)) },
      uSB: { value: feld(MAXB, i => spot(i, 1)) }, uSBCol: { value: feld(MAXB, i => spotFarbe(i, 1)) },
      uDir: { value: new Vector3(0, 0, -1) }, uLicht: { value: new Vector3(0, 1, 0) }, uFuzz: { value: 0.022 }, uGlanz: { value: 0 }, uDeck: { value: 1 },
      uBand: { value: new Vector4(0, 1, 0, bandFarbe ? BAND_H : 0) }, uBandCol: { value: new Color(bandFarbe || '#000000') }, uKleid: { value: 0 }, uKleidCol: { value: new Color('#c62f2f') }, uKleid2: { value: new Color('#ffffff') }, uKleidBund: { value: new Color('#ffffff') }, uKleidP: { value: new Vector3() }, uKleidT: { value: feld(MAXB, i => (blobs[i] && blobs[i].kleid) || 0) }, uKleidS: { value: new Vector4() }, uKleidE: { value: new Color('#f6d24a') }, uKleidA: { value: new Vector4(1, 1, 1, 0) }, uUni: { value: new Vector4() }, uUniHemd: { value: new Color('#ffffff') }, uUniKraw: { value: new Color('#111111') }, uUniMetall: { value: new Color('#e6b93a') }, uRang: { value: [0, 0, 0, 0, 0, 0] }, uMal: { value: null }, uMalAn: { value: 0 }, uMalT: { value: feld(MAXB, i => (blobs[i] && blobs[i].mal) || 0) }, uBandT: { value: feld(MAXB, i => (blobs[i] && blobs[i].band ? 1 : 0)) },
    },
  });
}

// ---------- Hund bauen ----------
// Flughöhe mit Jetpack: mal dicht über dem Boden, meist auf halber Höhe, öfter auch ganz nach oben (begrenzt die Bildschirmhöhe)
function jetHoehe() { const w = Math.random(); return w < 0.22 ? 1.2 + Math.random() * 1.8 : w < 0.55 ? 3 + Math.random() * 3.5 : 7 + Math.random() * 14; }
function baueHund(c) {
  // Kostüme und weitere Kleidung: Stoff über das eigene Design, die geformten Teile (Kapuze, Gürtel, Stacheln, Flosse) kommen weiter unten dazu
  const kostuem = c.pulli;
  { const K = {
      superheld: { pulliSchnitt: 'anzug', pulliAermel: 1, pulliMuster: 'uni', f: '#2f6fd0', f2: '#f2c230', bund: '#d6302f', pulliEmblem: 'stern', pulliEmblemFarbe: '#f6d24a' },
      hoodie: { pulliSchnitt: 'pulli', pulliAermel: 1, pulliMuster: 'uni', f: '#7a7f8c', f2: '#ffffff', bund: '#5c606b', pulliEmblem: 'keins' },
      latzhose: { pulliSchnitt: 'anzug', pulliAermel: 0, pulliMuster: 'uni', f: '#3f6aa8', f2: '#ffffff', bund: '#2f4f80', pulliEmblem: 'keins' },
      bademantel: { pulliSchnitt: 'pulli', pulliAermel: 1, pulliMuster: 'uni', f: '#f4f1ea', f2: '#ffffff', bund: '#8fb7d9', pulliEmblem: 'keins' },
      dino: { pulliSchnitt: 'anzug', pulliAermel: 1, pulliMuster: 'punkte', f: '#5aa646', f2: '#3d7f33', bund: '#3d7f33', pulliEmblem: 'keins' },
      hai: { pulliSchnitt: 'anzug', pulliAermel: 1, pulliMuster: 'uni', f: '#7d93a8', f2: '#ffffff', bund: '#5f7488', pulliEmblem: 'keins' },
      skelett: { pulliSchnitt: 'anzug', pulliAermel: 1, pulliMuster: 'uni', f: '#17171c', f2: '#f2f0e6', bund: '#17171c', pulliEmblem: 'keins' },
    }[c.pulli];
    if (K) { const { f, f2, bund, ...rest } = K; c = { ...c, pulli: 'eigen', pulliAermelArt: '', pulliKragen: '', pulliEmblemGr: 1, pulliEmblemLage: 0, pulliDichte: 1, ...rest, pulliFarbe: c.pulliFarbe || f, pulliFarbe2: f2, pulliBund: bund }; }
  }
  // Astronautenanzug: ein weißer ganzer Anzug mit orangefarbenen Bündchen und Abzeichen – gebaut wie ein eigenes Design
  if (c.pulli === 'astronaut') c = { ...c, pulli: 'eigen', pulliSchnitt: 'anzug', pulliAermel: 1, pulliAermelArt: '', pulliMuster: 'uni', pulliKragen: '', pulliFarbe: c.pulliFarbe || '#eef1f4', pulliFarbe2: '#cfd6de', pulliBund: '#e2572b', pulliEmblem: 'kreis', pulliEmblemFarbe: '#2f6fd0', pulliEmblemGr: 1, pulliEmblemLage: 0, pulliDichte: 1 };
  if (c.hals === 'schal') c = { ...c, band: c.halsFarbe || '#d6336c' }; // der Schal ist das Halsband in Schalfarbe, vorn hängen Knoten und Enden
  const mops = c.rasse === 'mops', R0 = BAU[c.rasse] || BAU.mops;
  const zahl = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const welpe = Math.max(0, Math.min(1, zahl(c.welpe, 0))); // Welpe: großer Kopf, kurze dicke Beine, kurzer Rumpf, insgesamt kleiner
  // Regler des Hundes auf den Körperbau der Rasse anwenden
  const hals = zahl(c.hals, 0), brust = zahl(c.brust, 0), taille = zahl(c.taille, 0), schraeg = zahl(c.ruecken, 0), maehne = zahl(c.maehne, 0), locken = zahl(c.locken, 0), schnB = zahl(c.schnB, 1);
  const R = { ...R0, kw: R0.kw * zahl(c.kopfB, 1), bein: R0.bein * zahl(c.beinL, 1) * (1 - 0.3 * welpe), bd: (R0.bd || 1) * zahl(c.beinD, 1) * (1 + 0.2 * welpe), lang: R0.lang * zahl(c.rumpfL, 1) * (1 - 0.14 * welpe), schn: Math.max(0, R0.schn + zahl(c.schnL, 0)) * (1 - 0.5 * welpe) };
  const kopfMass = (R0.kopf || 1) * zahl(c.kopf, 1) * (1 + 0.2 * welpe);
  const fig = zahl(c.figur, 1) + 0.12 * welpe, og = zahl(c.ohrGr, 1), sp = zahl(c.spitz, 0.3), kn = zahl(c.knick, 0.5);
  const H = { c, schluessel: JSON.stringify(c), root: new Group(), mops, blobs: [] };
  // Ein Teil des verschmolzenen Körpers: unsichtbarer Träger für Lage und Größe, gezeichnet wird im Shader.
  const teil = (eltern, o) => {
    const t = new Object3D();
    if (o.pos) t.position.set(...o.pos);
    t.scale.set(...o.scale);
    if (o.rot) t.rotation.set(...o.rot);
    eltern.add(t);
    if (H.blobs.length < MAXB) H.blobs.push({ obj: t, col: o.col, k: o.k ?? 0.08, spots: o.spots || [], band: !!o.band, mal: o.mal || 0, kleid: o.kleid || 0 });
    return t;
  };
  const dunkel = new MeshBasicMaterial({ color: 0x1c1310 });
  const irisM = new MeshBasicMaterial({ color: c.iris });
  const pupM = new MeshBasicMaterial({ color: 0x0b0808 });
  const weiss = new MeshBasicMaterial({ color: 0xffffff });
  const rosa = new MeshStandardMaterial({ color: 0xf2919b, roughness: 0.4 });
  const ohrInnen = new MeshStandardMaterial({ color: 0xe8aaa6, roughness: 0.7 });
  const naseM = new MeshStandardMaterial({ color: 0x17110f, roughness: 0.28 });
  const gold = new MeshStandardMaterial({ color: 0xf4c542, roughness: 0.3, metalness: 0.35 });
  const schecke = c.zeichnung === 'schecke', punkte = c.zeichnung === 'punkte';

  // Rumpf (Drehpunkt an der Hüfte, damit er sich zum Sitzen aufrichten kann)
  const rumpf = H.rumpf = new Group(); rumpf.position.set(0, 0.42, -0.5); H.root.add(rumpf);
  const bw0 = R.bw * fig, bh0 = (R.bh || 0.46) * (0.55 + 0.45 * fig);
  H.bw = bw0 * (1 - 0.2 * taille); H.bh = bh0 * (1 - 0.22 * taille); H.fx = Math.min(0.55 + 0.45 * fig, H.bw * 2.35); H.sx = Math.min(1, H.bw / 0.45);
  H.gr = Math.max(0.5, Math.min(1.6, zahl(c.gross, 1))) * (1 - 0.32 * welpe); H.welpe = welpe; H.root.scale.setScalar(H.gr); H.hals = hals; H.schraeg = schraeg; H.schwung = zahl(c.schwung, 1); H.lang = R.lang; H.dz = (R.lang - 0.64) * 0.8; H.tief = (R.bein - 1) * 0.3; H.schn = R.schn;
  H.koerper = teil(rumpf, { pos: [0, 0.2, 0.35], scale: [H.bw, H.bh, H.lang], col: c.fell, k: 0.02, mal: 1, kleid: 1,
    spots: [[0, -0.35, 0.8, 0.85, c.bauch], ...(schecke ? [[-0.7, 0.55, -0.35, 0.7, c.fleck]] : c.zeichnung === 'sattel' ? [[0, 0.95, -0.2, 1.05, c.fleck]] : punkte ? [[0.62, 0.6, -0.2, -0.36, c.fleck]] : [])] });

  // Kopf
  const kopf = H.kopf = new Group(); kopf.rotation.order = 'YXZ'; H.root.add(kopf); kopf.scale.setScalar(kopfMass);
  const kc = H.kc = new Group(); kc.position.set(0, 0.3, 0.16); kopf.add(kc);
  const kw = R.kw, kh = R.kh, sn = R.schn;
  const kopfFlecken = [];
  if (c.zeichnung === 'maske') kopfFlecken.push([0, -0.3, 0.95, 0.78, c.schnauze]);
  if (schecke) kopfFlecken.push([0.62, 0.3, 0.62, 0.62, c.fleck]);
  if (c.zeichnung === 'blesse') kopfFlecken.push([0, 0.75, 0.75, 0.3, c.bauch]);
  if (c.zeichnung === 'gesicht') kopfFlecken.push([0, -0.55, 0.85, 0.85, c.bauch]);
  if (punkte) kopfFlecken.push([0.55, 0.35, 0.7, 0.4, c.fleck], [-0.5, 0.75, 0.3, 0.3, c.fleck]);
  if (c.baeckchen) kopfFlecken.push([0.6, -0.2, 0.72, -0.22, '#f3b9ae']);
  teil(kc, { scale: [kw, kh, 0.5], col: c.fell, k: 0.1, spots: kopfFlecken, mal: 2 });
  // (nach dem Kopf angelegt: das Halsband rechnet mit Rumpf und Kopf als ersten beiden Formen)
  // Brustkorb und Hüfte: mit Taille wird der Rumpf in der Mitte schmal, vorn und hinten bleibt er kräftig
  if (brust > 0.05 || taille > 0.05) teil(rumpf, { pos: [0, 0.2 - 0.03 * brust, 0.35 + R.lang * 0.42], scale: [bw0 * (0.92 + 0.16 * brust), bh0 * (0.94 + 0.2 * brust), R.lang * 0.56], col: c.fell, k: 0.06, band: true, mal: 1, kleid: 1,
    spots: [[0, -0.35, 0.8, 0.85, c.bauch], ...(punkte ? [[0.7, 0.3, 0.5, -0.33, c.fleck]] : [])] });
  if (taille > 0.05) teil(rumpf, { pos: [0, 0.2 + 0.02, 0.35 - R.lang * 0.52], scale: [bw0 * 0.86, bh0 * 0.88, R.lang * 0.44], col: c.fell, k: 0.06, mal: 1, kleid: 1, spots: c.zeichnung === 'sattel' ? [[0, 0.95, 0.2, 1.05, c.fleck]] : [] });
  // Hals: trägt den Kopf höher
  if (hals > 0.05) teil(rumpf, { pos: [0, 0.31 + 0.1 * hals, 0.64 + (R.lang - 0.64) * 0.8 + 0.02 * hals], scale: [0.19, 0.2 + 0.1 * hals, 0.19], rot: [0.45, 0, 0], col: c.fell, k: 0.1, band: true, mal: 1, kleid: (['uniform', 'smoking', 'trikot', 'tracht'].includes(c.pulli) || (c.pulli === 'eigen' && c.pulliSchnitt === 'anzug') ? 1 : 0) }); // unter einem Anzug bleibt auch der Hals bedeckt
  // Halskrause: dichter Fellkragen um Hals und Brust
  if (maehne > 0.05) teil(rumpf, { pos: [0, 0.25 + 0.05 * hals, 0.35 + R.lang * 0.6], scale: [bw0 * (0.9 + 0.28 * maehne), bh0 * (0.98 + 0.32 * maehne), 0.26 + 0.1 * maehne], rot: [0.25, 0, 0], col: c.bauch, k: 0.09, band: true, kleid: (['uniform', 'smoking', 'trikot', 'tracht'].includes(c.pulli) || (c.pulli === 'eigen' && c.pulliSchnitt === 'anzug') ? 1 : 0) });
  teil(kc, { pos: [-0.13 * schnB, -0.17, 0.38], scale: [0.2 * schnB, 0.17 * (0.5 + 0.5 * schnB), 0.16], col: c.schnauze, k: 0.07 });
  teil(kc, { pos: [0.13 * schnB, -0.17, 0.38], scale: [0.2 * schnB, 0.17 * (0.5 + 0.5 * schnB), 0.16], col: c.schnauze, k: 0.07 });
  if (sn > 0) teil(kc, { pos: [0, -0.16, 0.36 + sn * 0.5], scale: [0.19 * schnB, 0.15 * (0.4 + 0.6 * schnB), 0.16 + sn * 0.6], col: c.schnauze, k: 0.07 }); // längere Schnauze
  const hutDeckt = c.hut && !['keiner', 'blume', 'halo', 'kopfhoerer', 'katze', 'teufel', 'einhorn', 'stirnband', 'geweih'].includes(c.hut); // unter einem Hut liegt der Schopf flach
  if (locken > 0.05 && !hutDeckt) teil(kc, { pos: [0, kh * 0.82, 0.02], scale: [0.2 + 0.1 * locken, 0.14 + 0.1 * locken, 0.2 + 0.08 * locken], col: c.fell, k: 0.05 }); // Haarschopf
  H.kinn = teil(kc, { pos: [0, -0.28, 0.34 + sn * 0.8], scale: [0.13, 0.09, 0.13], col: c.schnauze, k: 0.06 });
  H.maul = glatt(kc, geoKugel, new MeshBasicMaterial({ color: 0x4a171c }), [0, -0.3, 0.45 + sn], [0.09, 0.06, 0.07]); H.maul.visible = false;
  if (c.maul && c.maul !== 'nichts') { // trägt etwas dauerhaft im Maul; zum Fressen, Trinken, Bellen und Apportieren legt er es weg
    const mg = H.maulDing = new Group(); mg.position.set(0, -0.3, 0.5 + sn); kc.add(mg);
    const M = (f, r) => new MeshStandardMaterial({ color: f, roughness: r || 0.7 });
    if (c.maul === 'stock') {
      const hz = M(0x7a5230, 0.9);
      glatt(mg, new CylinderGeometry(0.03, 0.036, 0.62, 10), hz, [0, 0, 0.02], [1, 1, 1], [0, 0, Math.PI / 2 + 0.08]);
      glatt(mg, new CylinderGeometry(0.014, 0.02, 0.12, 8), hz, [0.2, 0.05, 0.02], [1, 1, 1], [0, 0, -0.6]);
      glatt(mg, geoKugel, M(0x5aa646), [0.235, 0.115, 0.02], [0.035, 0.02, 0.012], [0, 0, 0.5]);
    } else if (c.maul === 'rose') {
      const gruen = M(0x3f8a3a), rt = M(0xd0213a, 0.5);
      glatt(mg, new CylinderGeometry(0.011, 0.011, 0.5, 8), gruen, [0, 0, 0.02], [1, 1, 1], [0, 0, Math.PI / 2 + 0.12]);
      glatt(mg, geoKugel, gruen, [0.08, -0.03, 0.02], [0.05, 0.02, 0.012], [0, 0, -0.5]);
      const bl = new Group(); bl.position.set(-0.27, -0.035, 0.02); mg.add(bl);
      glatt(bl, geoKugel, rt, [0, 0, 0], [0.05, 0.055, 0.05]);
      for (let i = 0; i < 5; i++) { const w = i / 5 * Math.PI * 2; glatt(bl, geoKugel, rt, [Math.cos(w) * 0.035, Math.sin(w) * 0.035, 0.01], [0.04, 0.04, 0.03]); }
      glatt(bl, geoKugel, gruen, [0.05, 0.005, 0], [0.03, 0.045, 0.045]);
    } else if (c.maul === 'zeitung') {
      const pap = M(0xf1eee4, 0.9), dr = M(0x55555c, 0.9);
      glatt(mg, new CylinderGeometry(0.055, 0.055, 0.56, 16), pap, [0, 0, 0.03], [1, 1, 1], [0, 0, Math.PI / 2]);
      for (const x of [-0.2, -0.12, 0.12, 0.2]) glatt(mg, new TorusGeometry(0.0555, 0.004, 6, 20), dr, [x, 0, 0.03], [1, 1, 1], [0, Math.PI / 2, 0]);
      for (const sx of [-1, 1]) glatt(mg, new TorusGeometry(0.03, 0.012, 6, 16), dr, [sx * 0.281, 0, 0.03], [1, 1, 1], [0, Math.PI / 2, 0]);
    } else { // Schnuller
      const sf = M(c.maulFarbe || '#5ab0f0', 0.5), hl = M(0xfdfdfd, 0.5);
      glatt(mg, new CylinderGeometry(0.1, 0.1, 0.022, 28), sf, [0, 0, 0.03], [1, 0.8, 1], [Math.PI / 2, 0, 0]);
      glatt(mg, geoKugel, hl, [0, 0, 0.045], [0.035, 0.035, 0.02]);
      glatt(mg, new TorusGeometry(0.05, 0.012, 8, 24), hl, [0, -0.04, 0.07], [1, 1, 1], [0.5, 0, 0]);
    }
  }
  glatt(kc, geoKugel, naseM, [0, -0.065, 0.52 + sn], [0.085, 0.06, 0.05]);
  H.zunge = glatt(kc, geoKugel, rosa, [0, -0.3, 0.5 + sn], [0.065, 0.025, 0.085], [0.9, 0, 0]);

  // Augen: große farbige Iris, dunkle Pupille, zwei Glanzpunkte, die bei Kulleraugen wachsen
  H.augen = []; H.blicke = []; H.pupillen = []; H.glanz = []; H.boegen = []; H.lidE = []; H.lider = [];
  const lidM = new MeshStandardMaterial({ color: new Color(c.zeichnung === 'maske' ? c.fleck : c.fell).multiplyScalar(0.86), roughness: 0.9 });
  for (const s of [-1, 1]) {
    const a = new Group(); a.position.set(s * kw * 0.43, 0.05, 0.405); a.rotation.y = s * 0.42; kc.add(a); a.scale.setScalar(1 + 0.14 * welpe);
    // zugekniffenes Auge: fröhlicher Bogen statt eines platt gedrückten Auges
    const bg = new Group(); bg.position.set(s * kw * 0.43, 0.0, 0.405); bg.rotation.y = s * 0.42; kc.add(bg); bg.visible = false;
    glatt(bg, new TorusGeometry(0.095, 0.02, 8, 24, Math.PI), dunkel, [0, 0, 0.055], [1, 0.8, 0.6]); H.boegen.push(bg);
    // Lid: das Auge bleibt rund und wird von oben her abgeschnitten; dahinter kommt das Lid in Fellfarbe zum Vorschein, unten bleibt der Wimpernbogen
    const ebene = new Plane(new Vector3(0, -1, 0), 9), dunkel0 = dunkel, irisM0 = irisM, pupM0 = pupM, weiss0 = weiss;
    H.lidE.push(ebene);
    {
    const schnitt = m => { const k = m.clone(); k.clippingPlanes = [ebene]; return k; };
    const dunkel = schnitt(dunkel0), irisM = schnitt(irisM0), pupM = schnitt(pupM0), weiss = schnitt(weiss0);
    const lid = new Group(); a.add(lid); lid.visible = false; H.lider.push(lid);
    glatt(lid, geoKugel, lidM, [0, 0, -0.002], [0.149, 0.161, 0.066]);
    glatt(lid, new TorusGeometry(0.128, 0.014, 6, 24, Math.PI), dunkel0, [0, -0.012, 0.03], [1, 1.02, 0.7], [0, 0, Math.PI]);
    glatt(a, geoKugel, dunkel, [0, 0, 0], [0.15, 0.162, 0.07]);
    glatt(a, geoKugel, irisM, [0, 0, 0.012], [0.138, 0.15, 0.066]);
    const blick = new Group(); a.add(blick);
    H.pupillen.push(glatt(blick, geoKugel, pupM, [0, 0, 0.04], [0.086, 0.108, 0.045]));
    const glanz = new Group(); glanz.scale.setScalar(0.001); blick.add(glanz);
    glatt(glanz, geoKugel, weiss, [-0.04, 0.05, 0.078], [0.042, 0.042, 0.014]);
    glatt(glanz, geoKugel, weiss, [0.04, -0.045, 0.079], [0.022, 0.022, 0.01]);
    H.augen.push(a); H.blicke.push(blick); H.glanz.push(glanz);
    }
  }

  // Ohren: stehend, hängend oder halb (stehend mit umgeknickter Spitze) – je Seite wählbar
  H.ohren = [];
  // flaches Ohrstück, dessen Fläche in eine Richtung zeigt
  const flach = (o, pos, scale, nach, col, k) => { const f = teil(o, { pos, scale, col, k }); f.quaternion.setFromUnitVectors(_z, _v.set(...nach).normalize()); };
  for (const s of [-1, 1]) {
    const art = c.ohren === 'links' ? (s < 0 ? 'haeng' : 'steh') : c.ohren === 'rechts' ? (s > 0 ? 'haeng' : 'steh') : c.ohren;
    const col = (schecke && s > 0) || (punkte && s < 0) ? c.fleck : c.ohr;
    const o = new Group(); kc.add(o); o.userData.art = art; o.userData.rz = 0; o.userData.rx = 0; o.userData.fest = c.hut === 'astronaut'; // unter dem Helm liegen die Ohren still an
    // og: Größe, sp: 0 rund … 1 spitz, kn: Knickgrad
    // Unter dem Astronautenhelm legen sich die Ohren von selbst an: Stehohren knicken und neigen sich über den Kopf, Schlappohren liegen an der Wange
    const helmOhr = c.hut === 'astronaut';
    const f = kw / 0.56, gr = helmOhr ? Math.min(R.ohr * og, art === 'schlapp' ? 0.78 : 0.5) : R.ohr * og, schmal = 1 - 0.35 * sp;
    if (art === 'haeng') {
      // Knickohr: weiche Falte oben am Kopf, daran ein Lappen, der nach vorn herabhängt (Drehpunkt an der Falte)
      const px = s * (helmOhr ? 0.29 : 0.37) * f, py = helmOhr ? 0.33 : 0.385, pz = 0.1; // im Helm sitzt die Falte tiefer und weiter innen
      o.position.set(px, py, pz);
      o.userData.rx = kn >= 0.5 ? (kn - 0.5) * 0.5 : (kn - 0.5) * 1.8; // wenig Knick: der Lappen steht nach vorn ab
      if (helmOhr) { o.userData.rx = 0.12; o.scale.setScalar(Math.min(1, 0.85 / og)); } // im Helm liegt der Lappen an
      teil(o, { scale: [0.15 * og, 0.055, 0.08], rot: [0, 0, -s * 0.45], col, k: 0.05 });
      flach(o, [s * 0.085 * f, -0.15 * og, 0.165 * og], [0.135 * og * schmal, 0.175 * og, 0.036], [s * 0.68, 0.45, 0.58], col, 0.075);
      if (sp > 0.15) flach(o, [s * 0.11 * f, -0.27 * og, 0.225 * og], [(0.03 + 0.05 * sp) * og, 0.085 * og, 0.03], [s * 0.68, 0.4, 0.62], col, 0.07);
    } else if (art === 'schlapp') {
      // Schlappohr: langer Lappen, der seitlich am Kopf herunterhängt (Drehpunkt am Ansatz)
      const px = s * (kw - 0.03) * (helmOhr ? 0.68 : 1), py = 0.22;
      o.position.set(px, py, 0);
      teil(o, { scale: [helmOhr ? 0.07 : 0.1, 0.09, 0.13], col, k: 0.05 });
      teil(o, { pos: [s * (helmOhr ? 0.03 : 0.065), -0.05 * gr - py, 0.03], scale: [helmOhr ? 0.04 : 0.055, 0.27 * gr, 0.16 * schmal], rot: [0, 0, helmOhr ? -s * 0.2 : s * 0.12], col, k: helmOhr ? 0.04 : 0.07 });
      if (sp > 0.15 && !helmOhr) teil(o, { pos: [s * 0.075, -0.29 * gr - py, 0.03], scale: [0.045, (0.03 + 0.1 * sp) * gr, 0.07], rot: [0, 0, s * 0.12], col, k: 0.07 });
    } else {
      o.position.set(s * (helmOhr ? 0.33 : 0.4) * f, helmOhr ? 0.25 : 0.27, 0); o.userData.rz = helmOhr ? s * 0.75 : -s * 0.5; o.rotation.set(0, -s * 0.25, o.userData.rz);
      if (helmOhr) o.userData.art = 'halb';
      if (art === 'halb' || helmOhr) {
        const a = helmOhr ? 2.5 : 0.6 + kn * 3.1, lang = 0.11 * gr * (1 + 0.3 * sp); // Knickwinkel der Spitze
        teil(o, { pos: [0, 0.17 * gr, 0], scale: [0.2 * gr * schmal, 0.25 * gr, 0.065], col, k: 0.05 });
        teil(o, { pos: [0, 0.4 * gr + Math.cos(a) * lang * 0.9, Math.sin(a) * lang * 0.9], scale: [0.14 * gr * schmal, lang, 0.035], rot: [a, 0, 0], col, k: 0.07 });
        o.userData.innen = glatt(o, geoKugel, ohrInnen, [0, 0.15 * gr, 0.05], [0.125 * gr * schmal, 0.15 * gr, 0.03]);
      } else {
        const hoch = 0.29 * gr * (1 + 0.15 * sp);
        teil(o, { pos: [0, 0.2 * gr, 0], scale: [0.22 * gr * schmal, hoch, 0.075], col, k: 0.05 });
        if (sp > 0.15) teil(o, { pos: [0, 0.2 * gr + hoch * 0.8, 0], scale: [0.075 * gr, (0.03 + 0.13 * sp) * gr, 0.05], col, k: 0.07 });
        o.userData.innen = glatt(o, geoKugel, ohrInnen, [0, 0.2 * gr, 0.055], [0.145 * gr * schmal, hoch * 0.66, 0.035]);
      }
    }
    H.ohren.push(o);
  }

  // Beine und Pfoten
  const bein = (x, z) => {
    const g = new Group(); g.position.set(x, 0.46 + H.tief, z); H.root.add(g);
    teil(g, { pos: [0, -0.17 - H.tief / 2, 0], scale: [0.13 * Math.sqrt(fig) * (R.bd || 1), 0.27 + H.tief / 2, 0.13 * Math.sqrt(fig) * (R.bd || 1)], col: c.fell, k: 0.09, kleid: z > 0 ? 2 : 3 });
    teil(g, { pos: [0, -0.37 - H.tief, 0.04], scale: [0.15, 0.1, 0.17], col: c.pfote, k: 0.05, spots: punkte && x * z > 0 ? [[Math.sign(x) * 0.8, 0.4, 0.3, 0.6, c.fleck]] : [] });
    if (c.schuhe && c.schuhe !== 'keine') { // Schuhe: etwas größer als die Pfote, damit das Fell nirgends durchkommt
      const sf = new MeshStandardMaterial({ color: c.schuhFarbe || '#d6336c', roughness: 0.7 }), hell = new MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.8 }), sohle = new MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9 });
      const py = -0.37 - H.tief, br = 0.13 * Math.sqrt(fig) * (R.bd || 1) + 0.035;
      if (c.schuhe === 'socken') {
        glatt(g, geoKugel, sf, [0, py, 0.04], [0.168, 0.113, 0.19]);
        glatt(g, new CylinderGeometry(br, br, 0.2, 20), sf, [0, py + 0.15, 0], [1, 1, 1]);
        glatt(g, new TorusGeometry(br, 0.022, 8, 24), hell, [0, py + 0.25, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
        glatt(g, new TorusGeometry(br + 0.002, 0.012, 6, 24), hell, [0, py + 0.17, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      } else if (c.schuhe === 'sneaker') {
        glatt(g, geoKugel, sf, [0, py + 0.005, 0.04], [0.17, 0.115, 0.195]);
        glatt(g, new CylinderGeometry(1, 1, 1, 28), hell, [0, py - 0.082, 0.045], [0.172, 0.04, 0.2]);
        glatt(g, geoKugel, hell, [0, py - 0.03, 0.2], [0.11, 0.06, 0.05]);
        glatt(g, new CylinderGeometry(br, br * 1.04, 0.07, 20), sf, [0, py + 0.1, 0], [1, 1, 1]);
        for (const y of [0.03, 0.065]) glatt(g, geoKapsel, hell, [0, py + y, 0.2 - y * 0.9], [0.012, 0.05, 0.012], [0, 0, Math.PI / 2]);
      } else { // Stiefel
        glatt(g, geoKugel, sf, [0, py + 0.005, 0.04], [0.172, 0.118, 0.195]);
        glatt(g, new CylinderGeometry(1, 1, 1, 28), sohle, [0, py - 0.085, 0.045], [0.176, 0.035, 0.203]);
        glatt(g, new CylinderGeometry(br * 1.06, br, 0.24, 20), sf, [0, py + 0.17, 0], [1, 1, 1]);
        glatt(g, new TorusGeometry(br * 1.07, 0.02, 8, 24), sohle, [0, py + 0.29, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      }
    }
    if (locken > 0.3) teil(g, { pos: [0, -0.26 - H.tief, 0.01], scale: [0.13 + 0.07 * locken, 0.09 + 0.04 * locken, 0.13 + 0.07 * locken], col: c.fell, k: 0.03 }); // Pompon über der Pfote
    return g;
  };
  H.vz = 0.18 + H.dz; H.hz = -0.5 - H.dz;
  H.beine = [bein(-0.25 * H.fx, H.vz), bein(0.25 * H.fx, H.vz), bein(-0.27 * H.fx, H.hz), bein(0.27 * H.fx, H.hz)];

  // Rute: Ringel, Stummel oder lang – aus kleinen Kugeln, die miteinander verschmelzen
  if (c.po === 'x' || c.po === 'o') {
    const po = new Group(), pm = new MeshBasicMaterial({ color: new Color(c.fell).multiplyScalar(0.42) });
    po.position.set(0, 0.2 + H.bh * 0.3, 0.35 - H.lang * 0.955 - 0.004); po.rotation.x = 0.32; rumpf.add(po);
    if (c.po === 'x') for (const w of [-1, 1]) glatt(po, geoKapsel, pm, [0, 0, 0], [0.0075, 0.017, 0.004], [0, 0, w * Math.PI / 4]);
    else glatt(po, new TorusGeometry(0.024, 0.0065, 8, 24), pm, [0, 0, 0], [1, 1, 0.5], [0, 0, 0]);
  }
  H.rute = new Group(); rumpf.add(H.rute);
  // Pfad in der Seitenansicht: [nach hinten, nach oben] ab dem Rutenansatz. Längliche Ellipsoide entlang des Pfads
  // überlappen sich und verschmelzen zu einem durchgängigen Schlauch.
  if (c.rute === 'stummel') {
    H.rute.position.set(0, 0.36, 0.42 - H.lang);
    teil(H.rute, { pos: [0, 0.03, -0.05], scale: [0.09, 0.1, 0.1], col: c.fell, k: 0.12 });
  } else {
    const ringel = c.rute === 'ringel' || c.rute === 'puschel', dickR = c.rute === 'puschel' ? 1.9 : 1, busch = c.rute === 'buschig', pompon = c.rute === 'pompon';
    let pfad = RUTEN[c.rute] || (Array.isArray(c.rutePunkte) && c.rutePunkte.length > 1 ? c.rutePunkte : RUTEN.knick);
    if (ringel) { // Spirale: eine gute Windung, wird nach innen enger und wandert leicht zur Seite
      pfad = [];
      for (let i = 0; i <= 28; i++) { const a = i / 28, w = a * Math.PI * 2.6, r = 0.165 - 0.105 * a; pfad.push([0.03 + Math.sin(w) * r, 0.165 - Math.cos(w) * r]); }
    }
    const n = pompon ? 3 : busch ? 7 : c.rute === 'puschel' ? 9 : ringel || c.rute === 'eigen' ? 12 : 9, punkte = gleichmaessig(pfad, n + 1);
    H.rute.position.set(0, ringel ? 0.45 : 0.4, (ringel ? 0.53 : 0.49) - H.lang);
    for (let i = 0; i < n; i++) {
      const [u0, v0] = punkte[i], [u1, v1] = punkte[i + 1], a = i / (n - 1);
      const du = u1 - u0, dv = v1 - v0, lang = Math.hypot(du, dv) || 0.001;
      const d = pompon ? 0.045 : busch ? 0.07 + 0.075 * Math.sin(Math.PI * Math.min(1, a * 0.85 + 0.1)) : (ringel ? 0.047 * dickR : 0.07) * (1 - 0.3 * a) * (i === 0 ? 1.45 / dickR : i === 1 ? 1.2 : 1);
      teil(H.rute, { pos: [ringel ? 0.09 * a : 0, (v0 + v1) / 2, -(u0 + u1) / 2], scale: [d, d, lang / 2 + d * 0.75],
        rot: [Math.atan2(-dv, -du), 0, 0], col: busch && a > 0.8 && c.zeichnung !== 'sattel' ? c.bauch : c.fell, k: i === 0 ? 0.13 : i === 1 ? 0.07 : ringel && dickR === 1 ? 0.02 : 0.03 });
    }
    if (pompon) { const [u, v] = punkte[n]; teil(H.rute, { pos: [0, v + 0.05, -u - 0.01], scale: [0.12, 0.12, 0.12], col: c.fell, k: 0.03 }); }
  }

  // Wintermütze (Dezember bis Februar): rote Zipfelmütze mit weißem Rand und Bommel
  const hutM = new MeshStandardMaterial({ color: c.hutFarbe || '#2b2b33', roughness: 0.7 });
  if (c.hut && c.hut !== 'keiner') {
    const hg = new Group(); hg.position.set(0, R.kh * 0.86, 0.04); hg.rotation.set(-0.12, 0, c.hut === 'party' ? 0.3 : 0.1); hg.scale.setScalar(R.kw / 0.56); kc.add(hg);
    const gold = new MeshStandardMaterial({ color: 0xf0c030, roughness: 0.35, metalness: 0.5 }), hell = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), rotM = new MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.7 });
    if (c.hut === 'dienst') { // Dienstmütze passend zur Uniform; ohne Uniform die Kapitänsmütze der Marine
      const U = c.pulli === 'uniform' ? uniformVon(c) : UNIFORMEN.marineDE, k = U.kappe, M = f => new MeshStandardMaterial({ color: f, roughness: 0.7 });
      const met = new MeshStandardMaterial({ color: U.metall, roughness: 0.35, metalness: 0.5 }), dunkel = M('#101014'), rg = c.pulli === 'uniform' && U.raenge ? Math.round(Number(c.rang) || 0) : U.raenge ? 6 : 0;
      if (k.art === 'helm') { // hoher runder Helm mit Stern vorn und Knauf
        glatt(hg, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(k.deckel), [0, 0.02, 0], [0.245, 0.4, 0.265]);
        glatt(hg, new CylinderGeometry(0.3, 0.31, 0.024, 36), M(k.deckel), [0, 0.012, 0.012], [1, 1, 1.08]);
        glatt(hg, new CylinderGeometry(0.25, 0.252, 0.03, 36), dunkel, [0, 0.04, 0], [1, 1, 1.08]);
        glatt(hg, geoKugel, met, [0, 0.425, 0], [0.03, 0.03, 0.03]);
        glatt(hg, geoKugel, met, [0, 0.2, 0.232], [0.062, 0.078, 0.02], [-0.42, 0, 0]);
      } else if (k.art === 'kepi') { // steifer Zylinder mit silberner Tresse und kurzem Schirm
        glatt(hg, new CylinderGeometry(0.205, 0.228, 0.2, 32), M(k.deckel), [0, 0.125, 0], [1, 1, 1]);
        glatt(hg, new CylinderGeometry(0.231, 0.233, 0.055, 32), M(k.band), [0, 0.05, 0], [1, 1, 1]);
        glatt(hg, new CylinderGeometry(0.21, 0.213, 0.014, 32), met, [0, 0.2, 0], [1, 1, 1]);
        glatt(hg, new CylinderGeometry(0.234, 0.234, 0.01, 32), met, [0, 0.08, 0], [1, 1, 1]);
        glatt(hg, geoKugel, dunkel, [0, 0.028, 0.21], [0.19, 0.011, 0.11], [0.22, 0, 0]);
        glatt(hg, geoKugel, met, [0, 0.13, 0.215], [0.04, 0.045, 0.014]);
      } else { // Schirmmütze mit Teller (rund oder achteckig), Band, Schirm und Abzeichen
        const n = k.art === 'acht' ? 8 : 36;
        glatt(hg, new CylinderGeometry(0.315, 0.225, 0.11, n), M(k.deckel), [0, 0.15, -0.012], [1, 1, 1], [0.1, 0, 0]);
        glatt(hg, new CylinderGeometry(0.2, 0.315, 0.035, n), M(k.deckel), [0, 0.222, -0.02], [1, 1, 1], [0.1, 0, 0]);
        glatt(hg, new CylinderGeometry(0.226, 0.229, 0.078, 36), M(k.band), [0, 0.066, 0], [1, 1, 1]);
        if (k.paspel) glatt(hg, new CylinderGeometry(0.232, 0.232, 0.012, 36), M(k.paspel), [0, 0.1, 0], [1, 1, 1]);
        glatt(hg, geoKugel, dunkel, [0, 0.03, 0.215], [0.205, 0.012, 0.125], [0.25, 0, 0]);
        glatt(hg, geoKugel, met, [0, 0.1, 0.232], [0.052, 0.05, 0.016]);
        glatt(hg, geoKugel, met, [0, 0.062, 0.232], [0.085, 0.016, 0.012]);
        // goldenes Eichenlaub auf dem Schirm: eine Reihe ab Korvettenkapitän, zwei Reihen für Admirale
        if (U.raenge && rg >= U.stab) for (const reihe of rg >= U.admiral ? [0, 1] : [0]) for (let i = -3; i <= 3; i++) { const w = i * 0.27; glatt(hg, geoKugel, met, [Math.sin(w) * (0.19 - reihe * 0.045), 0.036 - Math.cos(w) * 0.03 + reihe * 0.012, 0.215 + Math.cos(w) * (0.115 - reihe * 0.05)], [0.024, 0.007, 0.017], [0.25, w, 0]); }
      }
    } else if (c.hut === 'tracht') { // Trachtenhut: Filzhut mit eingedrückter Krone, Kordel und Gamsbart
      const kordel = new MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.6 }), dunkel = new MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9 });
      glatt(hg, geoKugel, hutM, [0, 0.035, 0], [0.36, 0.028, 0.34]);                                             // Krempe
      glatt(hg, new TorusGeometry(0.3, 0.03, 8, 36, Math.PI), hutM, [0, 0.05, -0.02], [1.12, 1.05, 1], [-Math.PI / 2 - 0.2, 0, 0]); // hinten hochgeschlagen
      glatt(hg, geoKugel, hutM, [0, 0.15, 0], [0.2, 0.19, 0.22]);                                                 // Krone
      glatt(hg, geoKugel, hutM, [0, 0.31, 0.02], [0.1, 0.06, 0.15]);                                              // Kniff oben
      glatt(hg, new TorusGeometry(0.2, 0.017, 8, 36), kordel, [0, 0.085, 0], [1, 1.1, 1], [Math.PI / 2, 0, 0]);   // Kordel
      glatt(hg, new TorusGeometry(0.2, 0.012, 8, 36), new MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.6 }), [0, 0.112, 0], [0.985, 1.085, 1], [Math.PI / 2, 0, 0]);
      const bart = new Group(); bart.position.set(-0.2, 0.1, -0.02); bart.rotation.set(-0.25, 0, 0.3); hg.add(bart); // Gamsbart an der Seite
      glatt(bart, new CylinderGeometry(0.014, 0.014, 0.07, 10), gold, [0, 0.03, 0], [1, 1, 1]);
      glatt(bart, new CylinderGeometry(0.075, 0.02, 0.2, 14), dunkel, [0, 0.16, 0], [1, 1, 0.7]);
      glatt(bart, geoKugel, hell, [0, 0.265, 0], [0.078, 0.022, 0.055]);
    } else if (c.hut === 'zylinder') {
      glatt(hg, new CylinderGeometry(0.3, 0.3, 0.03, 32), hutM, [0, 0.02, 0], [1, 1, 1]);
      glatt(hg, new CylinderGeometry(0.19, 0.18, 0.3, 32), hutM, [0, 0.18, 0], [1, 1, 1]);
      glatt(hg, new CylinderGeometry(0.185, 0.185, 0.06, 32), rotM, [0, 0.07, 0], [1, 1, 1]);
    } else if (c.hut === 'cowboy') {
      glatt(hg, geoKugel, hutM, [0, 0.03, 0], [0.4, 0.03, 0.32]);
      glatt(hg, new TorusGeometry(0.3, 0.035, 8, 32), hutM, [0, 0.05, 0], [1.25, 1, 0.5], [Math.PI / 2, 0, 0]);
      glatt(hg, geoKugel, hutM, [0, 0.12, 0], [0.2, 0.19, 0.19]);
      glatt(hg, new CylinderGeometry(0.195, 0.2, 0.045, 32), new MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 }), [0, 0.07, 0], [1, 1, 0.95]);
    } else if (c.hut === 'party') {
      glatt(hg, new CylinderGeometry(0.01, 0.16, 0.4, 28), hutM, [0, 0.2, 0], [1, 1, 1]);
      for (let i = 0; i < 6; i++) glatt(hg, geoKugel, gold, [Math.sin(i * 2.4) * (0.13 - i * 0.018), 0.06 + i * 0.055, Math.cos(i * 2.4) * (0.13 - i * 0.018)], [0.022, 0.022, 0.022]);
      glatt(hg, geoKugel, hell, [0, 0.42, 0], [0.05, 0.05, 0.05]);
    } else if (c.hut === 'krone') {
      glatt(hg, new CylinderGeometry(0.2, 0.18, 0.12, 32, 1, true), hutM, [0, 0.09, 0], [1, 1, 1]).material.side = 2;
      for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; glatt(hg, new CylinderGeometry(0.001, 0.05, 0.11, 12), hutM, [Math.sin(w) * 0.19, 0.2, Math.cos(w) * 0.19], [1, 1, 1]); glatt(hg, geoKugel, i % 2 ? rotM : hell, [Math.sin(w) * 0.2, 0.09, Math.cos(w) * 0.2], [0.025, 0.025, 0.02]); }
    } else if (c.hut === 'bommel') {
      glatt(hg, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), hutM, [0, -0.02, 0], [0.28, 0.27, 0.28]);
      glatt(hg, new TorusGeometry(0.27, 0.05, 10, 32), hell, [0, 0.0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      glatt(hg, geoKugel, hell, [0, 0.29, 0], [0.085, 0.085, 0.085]);
    } else if (c.hut === 'koch') {
      glatt(hg, new CylinderGeometry(0.2, 0.19, 0.2, 32), hutM, [0, 0.1, 0], [1, 1, 1]);
      for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; glatt(hg, geoKugel, hutM, [Math.sin(w) * 0.14, 0.27, Math.cos(w) * 0.14], [0.13, 0.12, 0.13]); }
      glatt(hg, geoKugel, hutM, [0, 0.31, 0], [0.16, 0.12, 0.16]);
    } else if (c.hut === 'stroh') {
      glatt(hg, new CylinderGeometry(0.44, 0.46, 0.025, 40), hutM, [0, 0.025, 0], [1, 1, 0.85]);
      glatt(hg, new CylinderGeometry(0.19, 0.21, 0.15, 32), hutM, [0, 0.1, 0], [1, 1, 0.95]);
      glatt(hg, geoKugel, hutM, [0, 0.17, 0], [0.19, 0.04, 0.18]);
      glatt(hg, new CylinderGeometry(0.212, 0.216, 0.05, 32), rotM, [0, 0.065, 0], [1, 1, 0.95]);
    } else if (c.hut === 'zauber') {
      glatt(hg, new CylinderGeometry(0.38, 0.4, 0.025, 40), hutM, [0, 0.025, 0], [1, 1, 0.85]);
      glatt(hg, new CylinderGeometry(0.01, 0.2, 0.5, 32), hutM, [0, 0.28, 0], [1, 1, 1], [0, 0, -0.08]);
      glatt(hg, new CylinderGeometry(0.2, 0.205, 0.045, 32), gold, [0, 0.06, 0], [1, 1, 1]);
      for (let i = 0; i < 7; i++) { const w = i * 2.4, hh = 0.13 + i * 0.05, rr = 0.19 * (1 - (hh - 0.03) / 0.5) + 0.012; glatt(hg, geoKugel, gold, [Math.sin(w) * rr + (hh - 0.03) * 0.08, hh, Math.cos(w) * rr], [0.02, 0.02, 0.02]); }
    } else if (c.hut === 'helm') {
      glatt(hg, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), hutM, [0, -0.02, 0], [0.29, 0.24, 0.3]);
      glatt(hg, new CylinderGeometry(0.33, 0.34, 0.025, 36), hutM, [0, 0.0, 0.05], [1, 1, 1.05]);
      glatt(hg, geoKugel, hutM, [0, 0.12, 0], [0.04, 0.12, 0.3]);
    } else if (c.hut === 'geweih') {
      for (const sx of [-1, 1]) {
        const ag = new Group(); ag.position.set(sx * 0.13, 0.0, 0); ag.rotation.z = -sx * 0.35; hg.add(ag);
        glatt(ag, geoKapsel, hutM, [0, 0.15, 0], [0.028, 0.09, 0.028]);
        glatt(ag, geoKapsel, hutM, [sx * 0.07, 0.18, 0], [0.022, 0.05, 0.022], [0, 0, -sx * 1.0]);
        glatt(ag, geoKapsel, hutM, [-sx * 0.05, 0.27, 0], [0.02, 0.04, 0.02], [0, 0, sx * 0.8]);
        glatt(ag, geoKapsel, hutM, [sx * 0.04, 0.33, 0], [0.02, 0.045, 0.02], [0, 0, -sx * 0.5]);
      }
    } else if (c.hut === 'astronaut') { // Astronautenhelm: weiße, hinten geschlossene Schale, vorn ein Visier aus Glas, unten der Halsring
      hg.rotation.set(0, 0, 0);
      const m = R.kh * 0.86 / (R.kw / 0.56), sn = R.schn || 0, P = Math.PI;
      const f = 1 + 0.2 * Math.max(0, (R.ohr || 1) - 0.82); // große Ohren brauchen etwas mehr Platz; sie legen sich unter dem Helm an (siehe Ohren)
      const neig = 0.42; // der Helm sitzt quer zum Hals: vorn tiefer, hinten höher – so schneidet der Ring nicht in den Rücken
      const helm = new Group(); helm.position.set(0, 0.03 - m + 0.25 * (f - 1), 0.03 + 0.2 * sn); helm.rotation.x = neig; hg.add(helm);
      helm.scale.setScalar(Math.max(1, 1 / zahl(c.kopfB, 1))); // ein schmal eingestellter Kopf ist nicht niedriger: der Helm schrumpft nicht mit
      const gr = [0.64 * f, 0.63 * f, (0.64 + 0.3 * sn) * f], null3 = [0, 0, 0]; // eng um den Kopf
      const schale = new MeshStandardMaterial({ color: c.hutFarbe || '#eef1f4', roughness: 0.45, metalness: 0.05, side: DoubleSide });
      const vb = 1.15, o1 = 0.42, o2 = 1.72, u = 2.28; // halbe Visierbreite, Visier von/bis (Polwinkel, im geneigten Helm), unterer Rand der Schale
      glatt(helm, new SphereGeometry(1, 40, 28, P / 2 + vb, 2 * P - 2 * vb, 0, u), schale, null3, gr);            // Rückseite und Seiten
      glatt(helm, new SphereGeometry(1, 24, 10, P / 2 - vb, 2 * vb, 0, o1), schale, null3, gr);                   // Stirn über dem Visier
      glatt(helm, new SphereGeometry(1, 24, 8, P / 2 - vb, 2 * vb, o2, u - o2), schale, null3, gr);               // Kinnteil unter dem Visier
      const glas = glatt(helm, new SphereGeometry(1, 28, 18, P / 2 - vb, 2 * vb, o1, o2 - o1), new MeshStandardMaterial({ color: 0xbfe2ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }), null3, gr.map(v => v * 0.985)); if (glas) glas.renderOrder = 6;
      const gp = H.helmGlanz = new Group(); helm.add(gp); // Drehpunkt: der Glanz bleibt bei jeder Kopfdrehung dem Betrachter schräg zugewandt
      const glanz = glatt(gp, new SphereGeometry(1, 16, 10, P / 2 + 0.25, 0.6, o1 + 0.12, 0.45), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }), null3, gr.map(v => v * 0.99)); if (glanz) glanz.renderOrder = 7;
      // Halsring am unteren Rand der Schale, darüber ein orangefarbener Streifen
      const ry = Math.cos(u) * gr[1], rr = Math.sin(u);
      glatt(helm, new TorusGeometry(rr, 0.07, 14, 48), new MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.3, metalness: 0.55 }), [0, ry - 0.02, 0], [gr[0] * 1.03, gr[2] * 1.03, 1], [P / 2, 0, 0]);
      glatt(helm, new TorusGeometry(rr + 0.04, 0.026, 10, 48), new MeshStandardMaterial({ color: 0xe2572b, roughness: 0.5 }), [0, ry + 0.06, 0], [gr[0] * 1.03, gr[2] * 1.03, 1], [P / 2, 0, 0]);
    } else if (c.hut === 'pirat') { // Piratenhut als Zweispitz: runde Krone, vorn und hinten eine hochgeschlagene Bogenkrempe mit goldener Borte, vorn der Totenkopf
      const pg = new Group(); pg.scale.setScalar(1.35); pg.position.y = -0.03; hg.add(pg);
      const halb = new SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      glatt(pg, halb, hutM, [0, 0, 0], [0.24, 0.2, 0.19]);
      for (const v of [1, -1]) {
        const kg = new Group(); kg.position.set(0, -0.015, v * 0.125); kg.rotation.x = v * 0.2; pg.add(kg);
        glatt(kg, halb, hutM, [0, 0, 0], [0.4, 0.27, 0.03]);
        glatt(kg, new TorusGeometry(1, 0.045, 8, 40, Math.PI), gold, [0, 0, 0], [0.4, 0.27, 0.45]);
        if (v > 0) {
          glatt(kg, geoKugel, hell, [0, 0.135, 0.032], [0.055, 0.05, 0.014]);
          glatt(kg, geoKugel, hell, [0, 0.09, 0.032], [0.032, 0.024, 0.012]);
          for (const sx of [-1, 1]) {
            glatt(kg, geoKugel, hutM, [sx * 0.021, 0.14, 0.045], [0.013, 0.015, 0.005]);
            glatt(kg, geoKapsel, hell, [0, 0.1, 0.028], [0.009, 0.075, 0.008], [0, 0, sx * 0.95]);
          }
        }
      }
    } else if (c.hut === 'wikinger') { // Helm mit Stirnreif, Nasenschutz, Nieten und zwei geschwungenen Hörnern
      const stahl = new MeshStandardMaterial({ color: c.hutFarbe || '#9aa3ad', roughness: 0.35, metalness: 0.75 }), horn = new MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.55 });
      const pg = new Group(); pg.scale.setScalar(1.42); pg.position.y = -0.085; hg.add(pg);
      glatt(pg, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), stahl, [0, -0.02, 0], [0.285, 0.25, 0.285]);
      glatt(pg, new TorusGeometry(0.283, 0.03, 10, 36), gold, [0, 0.0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      glatt(pg, geoKugel, gold, [0, 0.12, 0], [0.03, 0.125, 0.285]);
      glatt(pg, geoKugel, gold, [0, -0.05, 0.285], [0.028, 0.07, 0.016]);
      for (let i = 0; i < 8; i++) { const w = (i + 0.5) / 8 * Math.PI * 2; glatt(pg, geoKugel, stahl, [Math.sin(w) * 0.305, 0.0, Math.cos(w) * 0.305], [0.016, 0.016, 0.016]); }
      for (const sx of [-1, 1]) {
        glatt(pg, new CylinderGeometry(0.06, 0.066, 0.05, 16), gold, [sx * 0.27, 0.07, 0], [1, 1, 1], [0, 0, -sx * 1.25]);
        [[0.33, 0.1, 0.052, 1.15], [0.4, 0.16, 0.044, 0.7], [0.44, 0.24, 0.034, 0.3], [0.45, 0.32, 0.022, 0.05]].forEach(([px, py, r, w]) => glatt(pg, geoKapsel, horn, [sx * px, py, 0], [r, 0.05, r], [0, 0, -sx * w]));
      }
    } else if (c.hut === 'baske') { // Baskenmütze: flacher, weicher Teller, schräg aufgesetzt, mit Stummel in der Mitte
      const bg = new Group(); bg.rotation.set(0.05, 0, -0.22); bg.position.set(0.03, -0.03, 0); bg.scale.setScalar(1.3); hg.add(bg);
      glatt(bg, new TorusGeometry(0.2, 0.03, 10, 32), hutM, [0, 0.02, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      glatt(bg, geoKugel, hutM, [0.03, 0.075, 0], [0.31, 0.06, 0.3]);
      glatt(bg, geoKapsel, hutM, [0.03, 0.14, 0], [0.012, 0.018, 0.012]);
    } else if (c.hut === 'fez') { // Fez: leicht verjüngter Kegelstumpf mit Quaste an einer Kordel
      glatt(hg, new CylinderGeometry(0.135, 0.175, 0.24, 32), hutM, [0, 0.13, 0], [1, 1, 1]);
      glatt(hg, geoKugel, hutM, [0, 0.25, 0], [0.135, 0.012, 0.135]);
      const dm = new MeshStandardMaterial({ color: 0x20202a, roughness: 0.8 });
      glatt(hg, geoKugel, dm, [0, 0.262, 0], [0.018, 0.012, 0.018]);
      H.quaste = new Group(); H.quaste.position.set(0, 0.262, 0); hg.add(H.quaste);
      glatt(H.quaste, geoKapsel, dm, [0.08, -0.005, 0], [0.006, 0.065, 0.006], [0, 0, Math.PI / 2]);
      glatt(H.quaste, geoKapsel, dm, [0.155, -0.07, 0], [0.006, 0.05, 0.006]);
      glatt(H.quaste, geoKugel, dm, [0.155, -0.16, 0], [0.024, 0.05, 0.024]);
    } else if (c.hut === 'sombrero') { // Sombrero: sehr breite, am Rand hochgebogene Krempe, hohe Spitze, Zierband
      glatt(hg, new CylinderGeometry(0.54, 0.5, 0.03, 44), hutM, [0, 0.03, 0], [1, 1, 0.9]);
      glatt(hg, new TorusGeometry(0.535, 0.04, 10, 44), hutM, [0, 0.065, 0], [1, 0.9, 1], [Math.PI / 2, 0, 0]);
      glatt(hg, new TorusGeometry(0.535, 0.016, 8, 44), rotM, [0, 0.106, 0], [1, 0.9, 1], [Math.PI / 2, 0, 0]);
      glatt(hg, new CylinderGeometry(0.11, 0.215, 0.26, 32), hutM, [0, 0.16, 0], [1, 1, 0.95]);
      glatt(hg, geoKugel, hutM, [0, 0.285, 0], [0.112, 0.05, 0.106]);
      glatt(hg, new CylinderGeometry(0.2, 0.218, 0.05, 32), rotM, [0, 0.07, 0], [1, 1, 0.95]);
      for (let i = 0; i < 10; i++) { const w = i / 10 * Math.PI * 2; glatt(hg, geoKugel, gold, [Math.sin(w) * 0.214, 0.07, Math.cos(w) * 0.203], [0.018, 0.018, 0.012]); }
    } else if (c.hut === 'kopfhoerer') { // Kopfhörer: Bügel über den Kopf, gepolsterte Muscheln seitlich; wippen beim Musiknicken von selbst mit
      // sitzt am Kopf selbst (nicht in der geneigten Hutgruppe) und folgt genau dessen Halbachsen, damit nichts durch den Kopf geht
      const dm = new MeshStandardMaterial({ color: 0x23232b, roughness: 0.6 }), ax = R.kw + 0.045, ay = R.kh + 0.045;
      const bg = new Group(); bg.position.set(0, 0, -0.03); bg.scale.set(ax, ay, 1); kc.add(bg); // Bügel und Polster in einer Gruppe: so liegt das Polster auch bei breiten Köpfen genau auf dem Bügel
      glatt(bg, new TorusGeometry(1, 0.05, 10, 48, Math.PI), dm, [0, 0, 0], [1, 1, 0.55]);
      glatt(bg, new TorusGeometry(1, 0.075, 10, 24, 0.8), hutM, [0, 0, 0], [1, 1, 0.8], [0, 0, (Math.PI - 0.8) / 2]);
      for (const sx of [-1, 1]) {
        glatt(kc, new CylinderGeometry(0.15, 0.165, 0.1, 28), hutM, [sx * (ax + 0.035), 0, -0.03], [1, 1, 1], [0, 0, Math.PI / 2]);
        glatt(kc, new TorusGeometry(0.135, 0.045, 10, 28), dm, [sx * (ax - 0.015), 0, -0.03], [1, 1, 1], [0, Math.PI / 2, 0]);
        glatt(kc, geoKugel, gold, [sx * (ax + 0.087), 0, -0.03], [0.008, 0.07, 0.07]);
      }
    } else if (c.hut === 'stirnband') { // Schweißband: breites Frotteeband um die Stirn mit zwei Streifen; folgt der Kopfform
      const y0 = 0.5 * R.kh, hb = 0.11, rad = y => Math.sqrt(Math.max(0.05, 1 - (y / R.kh) ** 2)) + 0.03;
      const band = glatt(kc, new CylinderGeometry(rad(y0 + hb / 2), rad(y0 - hb / 2), hb, 48, 1, true), hutM, [0, y0, 0], [R.kw, 1, 0.5]); band.material.side = 2;
      for (const dy of [0.028, -0.028]) glatt(kc, new TorusGeometry(rad(y0 + dy) + 0.004, 0.011, 6, 48), hell, [0, y0 + dy, 0], [R.kw, 0.5, 1], [Math.PI / 2, 0, 0]);
    } else if (c.hut === 'einhorn') { // Einhorn: gedrehtes Horn auf der Stirn, darunter ein Blütenkranz
      const hn = new Group(); hn.position.set(0, 0.0, 0.13); hn.rotation.x = 0.42; hg.add(hn);
      const perl = new MeshStandardMaterial({ color: c.hutFarbe || '#f6e7b0', roughness: 0.3, metalness: 0.35 });
      glatt(hn, new CylinderGeometry(0.004, 0.058, 0.36, 20), perl, [0, 0.18, 0], [1, 1, 1]);
      for (let i = 0; i < 7; i++) { const y = 0.03 + i * 0.045, r = 0.058 * (1 - y / 0.36) + 0.006; glatt(hn, new TorusGeometry(r, 0.011 * (1 - i * 0.08), 6, 18), gold, [0, y, 0], [1, 1, 1], [Math.PI / 2 + 0.35, 0, 0]); }
      [[-0.1, 0xff8fb5], [0, 0xb99cf0], [0.1, 0x8fd0ff]].forEach(([px, f]) => { const m = new MeshStandardMaterial({ color: f, roughness: 0.6 }); for (let i = 0; i < 5; i++) { const w = i / 5 * Math.PI * 2; glatt(hg, geoKugel, m, [px + Math.sin(w) * 0.03, -0.01 - Math.abs(px) * 0.25 + Math.cos(w) * 0.03, 0.262 - Math.abs(px) * 0.3], [0.024, 0.024, 0.012]); } glatt(hg, geoKugel, gold, [px, -0.01 - Math.abs(px) * 0.25, 0.272 - Math.abs(px) * 0.3], [0.014, 0.014, 0.01]); });
    } else if (c.hut === 'teufel') { // zwei kurze, nach innen gebogene Hörner
      for (const sx of [-1, 1]) [[0.2, -0.01, 0.06, 0.45], [0.235, 0.075, 0.048, 0.15], [0.228, 0.165, 0.033, -0.3], [0.198, 0.225, 0.017, -0.75]].forEach(([px, py, r, w]) => glatt(hg, geoKapsel, hutM, [sx * px, py, 0.03], [r, 0.047, r], [0, 0, -sx * w]));
    } else if (c.hut === 'katze') { // Haarreif mit zwei spitzen Katzenohren, innen rosa; der Reif folgt der Kopfform
      const rosaM = new MeshStandardMaterial({ color: 0xf7a8c0, roughness: 0.7 }), ax = R.kw + 0.03, ay = R.kh + 0.03;
      glatt(kc, new TorusGeometry(1, 0.04, 8, 48, Math.PI), hutM, [0, 0, 0.02], [ax, ay, 0.6]);
      for (const sx of [-1, 1]) {
        const a = 0.3, og = new Group(); og.position.set(sx * Math.sin(a) * ax, Math.cos(a) * ay - 0.02, 0.02); og.rotation.z = -sx * a; kc.add(og);
        glatt(og, new ConeGeometry(0.17, 0.34, 4), hutM, [0, 0.15, 0], [1, 1, 0.4], [0, Math.PI / 4, 0]);
        glatt(og, new ConeGeometry(0.105, 0.22, 4), rosaM, [0, 0.12, 0.04], [1, 1, 0.3], [0, Math.PI / 4, 0]);
      }
    } else if (c.hut === 'halo') {
      glatt(hg, new TorusGeometry(0.2, 0.028, 12, 40), new MeshStandardMaterial({ color: c.hutFarbe || '#f6d24a', roughness: 0.3, metalness: 0.4, emissive: c.hutFarbe || '#f6d24a', emissiveIntensity: 0.35 }), [0, 0.3, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    } else if (c.hut === 'propeller') {
      const hm = new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      glatt(hg, hm, hutM, [0, -0.02, 0], [0.27, 0.2, 0.27]);
      glatt(hg, geoKugel, rotM, [0, 0.02, 0.26], [0.17, 0.018, 0.14]);
      glatt(hg, new CylinderGeometry(0.012, 0.012, 0.09, 10), gold, [0, 0.22, 0], [1, 1, 1]);
      H.propeller = new Group(); H.propeller.position.set(0, 0.27, 0); hg.add(H.propeller);
      glatt(H.propeller, geoKugel, rotM, [0.11, 0, 0], [0.1, 0.012, 0.04]);
      glatt(H.propeller, geoKugel, new MeshStandardMaterial({ color: 0x2f7fd6, roughness: 0.6 }), [-0.11, 0, 0], [0.1, 0.012, 0.04]);
      glatt(H.propeller, geoKugel, gold, [0, 0, 0], [0.028, 0.028, 0.028]);
    } else if (c.hut === 'blume') {
      const bl = new Group(); bl.position.set(0.2, 0.02, 0.12); bl.rotation.set(-0.9, 0, -0.5); hg.add(bl);
      for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; glatt(bl, geoKugel, hutM, [Math.sin(w) * 0.085, 0.01, Math.cos(w) * 0.085], [0.06, 0.022, 0.06]); }
      glatt(bl, geoKugel, gold, [0, 0.025, 0], [0.05, 0.03, 0.05]);
    } else {
      glatt(hg, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), hutM, [0, -0.02, 0], [0.27, 0.2, 0.27]);
      glatt(hg, geoKugel, hutM, [0, 0.02, 0.28], [0.19, 0.018, 0.16]);
      glatt(hg, geoKugel, hell, [0, 0.185, 0], [0.03, 0.02, 0.03]);
    }
  }
  if (c.brille && c.brille !== 'keine') {
    const gm = new MeshStandardMaterial({ color: 0x17171c, roughness: 0.3, metalness: 0.3 });
    for (const sx of [-1, 1]) {
      const bg2 = new Group(); bg2.position.set(sx * kw * 0.43, 0.05, 0.405); bg2.rotation.y = sx * 0.42; kc.add(bg2);
      if (c.brille === 'monokel') { if (sx > 0) { const go = new MeshStandardMaterial({ color: 0xf0c030, roughness: 0.35, metalness: 0.5 }); glatt(bg2, new TorusGeometry(0.17, 0.02, 8, 32), go, [0, 0, 0.07], [1, 1, 1]); glatt(bg2, new CylinderGeometry(0.006, 0.006, 0.3, 6), go, [0.13, -0.27, 0.05], [1, 1, 1], [0, 0, 0.25]); } continue; }
      if (c.brille === 'ski') { // Skibrille: breiter Rahmen, verspiegelte Scheibe, dickes Band
        const rahmen = new MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.5 }), scheibe = new MeshStandardMaterial({ color: 0xff8a1e, roughness: 0.12, metalness: 0.75 }), bandM = new MeshStandardMaterial({ color: 0x2f7fd6, roughness: 0.8 });
        glatt(bg2, geoKugel, rahmen, [-sx * 0.03, 0.01, 0.045], [0.25, 0.2, 0.05]);
        glatt(bg2, geoKugel, scheibe, [-sx * 0.03, 0.01, 0.068], [0.215, 0.165, 0.04]);
        glatt(bg2, geoKugel, new MeshBasicMaterial({ color: 0xffe2b0 }), [-sx * 0.03 - 0.07, 0.07, 0.1], [0.05, 0.022, 0.008], [0, 0, 0.5]);
        glatt(bg2, new BoxGeometry(1, 1, 1), bandM, [sx * 0.24, 0.03, -0.09], [0.035, 0.1, 0.34], [0, sx * -0.5, 0]);
        continue;
      }
      if (c.brille === 'pilot') { // Pilotenbrille: tropfenförmige dunkle Gläser im dünnen Goldrahmen
        const go = new MeshStandardMaterial({ color: 0xe6b93a, roughness: 0.3, metalness: 0.6 }), glas = new MeshStandardMaterial({ color: 0x23342c, roughness: 0.12, metalness: 0.6 });
        glatt(bg2, geoKugel, glas, [0, -0.015, 0.06], [0.17, 0.165, 0.03]);
        glatt(bg2, new TorusGeometry(0.17, 0.011, 8, 36), go, [0, -0.015, 0.068], [1, 0.97, 1]);
        glatt(bg2, new CylinderGeometry(0.009, 0.009, 0.3, 8), go, [sx * 0.2, 0.06, -0.07], [1, 1, 1], [Math.PI / 2, 0, sx * -0.5]);
        if (sx > 0) glatt(kc, new CylinderGeometry(0.009, 0.009, kw * 0.34, 8), go, [0, 0.15, 0.5], [1, 1, 1], [0, 0, Math.PI / 2]);
        continue;
      }
      if (c.brille === 'stern') { // Sternbrille für die Feier
        const sm = new MeshStandardMaterial({ color: 0xf6d24a, roughness: 0.35, metalness: 0.3 });
        for (let i = 0; i < 5; i++) { const w = i * Math.PI * 2 / 5; glatt(bg2, new ConeGeometry(0.075, 0.15, 4), sm, [Math.sin(w) * 0.13, Math.cos(w) * 0.13, 0.06], [1, 1, 0.25], [0, 0, -w]); }
        glatt(bg2, geoKugel, sm, [0, 0, 0.06], [0.11, 0.11, 0.025]); glatt(bg2, geoKugel, gm, [0, 0, 0.07], [0.075, 0.075, 0.022]);
        glatt(bg2, new CylinderGeometry(0.012, 0.012, 0.3, 8), sm, [sx * 0.2, 0.04, -0.07], [1, 1, 1], [Math.PI / 2, 0, sx * -0.5]);
        continue;
      }
      if (c.brille === 'dreid') { // Kinobrille: weißer Papprahmen, ein rotes und ein blaues Glas
        const papp = new MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.8 });
        glatt(bg2, new BoxGeometry(1, 1, 1), papp, [0, 0, 0.055], [0.4, 0.27, 0.025]);
        glatt(bg2, new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: sx < 0 ? 0xd83a3a : 0x2f7fd6, roughness: 0.2, metalness: 0.3 }), [0, 0, 0.066], [0.3, 0.18, 0.02]);
        glatt(bg2, new BoxGeometry(1, 1, 1), papp, [sx * 0.22, 0.04, -0.08], [0.02, 0.09, 0.32], [0, sx * -0.5, 0]);
        continue;
      }
      if (c.brille === 'nerd') { // dicke schwarze Fassung mit hellem Glas
        glatt(bg2, new TorusGeometry(0.165, 0.036, 10, 36), gm, [0, 0, 0.065], [1, 1, 1]);
        glatt(bg2, geoKugel, new MeshStandardMaterial({ color: 0xdff0fa, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35 }), [0, 0, 0.06], [0.15, 0.15, 0.012]);
        glatt(bg2, new CylinderGeometry(0.02, 0.02, 0.3, 8), gm, [sx * 0.2, 0.04, -0.07], [1, 1, 1], [Math.PI / 2, 0, sx * -0.5]);
        continue;
      }
      if (c.brille === 'herz') {
        const hm = new MeshStandardMaterial({ color: 0xe8508a, roughness: 0.35 });
        for (const t of [-1, 1]) glatt(bg2, geoKugel, hm, [t * 0.075, 0.05, 0.06], [0.095, 0.095, 0.03]);
        glatt(bg2, new BoxGeometry(1, 1, 1), hm, [0, -0.035, 0.06], [0.165, 0.165, 0.04], [0, 0, Math.PI / 4]);
      } else if (c.brille === 'eckig') {
        for (const [px, py, bx, by] of [[0, 0.13, 0.36, 0.03], [0, -0.13, 0.36, 0.03], [-0.165, 0, 0.03, 0.26], [0.165, 0, 0.03, 0.26]]) glatt(bg2, new BoxGeometry(1, 1, 1), gm, [px, py, 0.07], [bx, by, 0.03]);
      } else
      if (c.brille === 'sonne') glatt(bg2, geoKugel, gm, [0, 0.005, 0.06], [0.175, 0.15, 0.035]);
      else glatt(bg2, new TorusGeometry(0.17, 0.016, 8, 32), gm, [0, 0, 0.07], [1, 1, 1]);
      glatt(bg2, new CylinderGeometry(0.012, 0.012, 0.3, 8), gm, [sx * 0.2, 0.04, -0.07], [1, 1, 1], [Math.PI / 2, 0, sx * -0.5]);
    }
    if (c.brille === 'ski') glatt(kc, geoKugel, new MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.5 }), [0, 0.06, 0.49], [kw * 0.2, 0.15, 0.05]);
    else if (c.brille === 'nerd') glatt(kc, new CylinderGeometry(0.03, 0.03, kw * 0.3, 8), gm, [0, 0.09, 0.5], [1, 1, 1], [0, 0, Math.PI / 2]);
    else if (c.brille === 'dreid') glatt(kc, new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.8 }), [0, 0.1, 0.49], [kw * 0.4, 0.1, 0.025]);
    else if (c.brille !== 'monokel' && c.brille !== 'pilot') glatt(kc, new CylinderGeometry(0.014, 0.014, kw * 0.36, 8), gm, [0, 0.09, 0.5], [1, 1, 1], [0, 0, Math.PI / 2]);
  }
  // Auf dem Rücken: Rucksack, Flügel, Umhang, Sattel – gewöhnliche Netze, die am Rumpf hängen und sich mit ihm aufrichten
  if (c.tragen && c.tragen !== 'nichts') {
    const tm = new MeshStandardMaterial({ color: c.tragenFarbe || '#3f6fb5', roughness: 0.75, side: 2 }), weiss = new MeshStandardMaterial({ color: 0xfdfdfd, roughness: 0.85 });
    const dunkel = new MeshStandardMaterial({ color: new Color(c.tragenFarbe || '#3f6fb5').multiplyScalar(0.6), roughness: 0.75 });
    const tg = new Group(); tg.position.set(0, 0.2, 0.35); rumpf.add(tg); // Mitte des Rumpfes
    // der Kopf ragt über die vordere Rückenhälfte: hz ist seine hinterste Stelle, frei ist der Rücken von dort bis kurz vor die Kruppe
    const hz = 0.51 + H.dz + 0.03 * hals - 0.5 * kopfMass - 0.07, frei = Math.max(0.2, hz + H.lang * 0.9);
    const oben = H.bh * 0.96, gurt = z => glatt(tg, new TorusGeometry(1, 0.045, 8, 40), dunkel, [0, 0, z], [H.bw * Math.sqrt(1 - (z / H.lang) ** 2) * 1.03, H.bh * Math.sqrt(1 - (z / H.lang) ** 2) * 1.03, 1]);
    if (c.tragen === 'rucksack') {
      const rz = Math.min(0, hz - 0.32); // rückt hinter den Kopf, wenn der weit über den Rücken ragt
      gurt(0.2 + rz); gurt(-0.08 + rz);
      glatt(tg, geoKugel, tm, [0, oben + 0.1, 0.06 + rz], [0.2, 0.17, 0.24]);
      glatt(tg, geoKugel, dunkel, [0, oben + 0.08, -0.17 + rz], [0.14, 0.1, 0.08]);
      glatt(tg, geoKugel, dunkel, [0, oben + 0.22, 0.06 + rz], [0.205, 0.05, 0.245]);
      glatt(tg, geoKugel, new MeshStandardMaterial({ color: 0xf0c030, roughness: 0.35, metalness: 0.5 }), [0, oben + 0.12, -0.25 + rz], [0.025, 0.025, 0.02]);
    } else if (c.tragen === 'fluegel') {
      // Vogelflügel: sitzen hinter den Schultern, sind nach hinten geneigt (die Oberseite zeigt schräg nach oben) und haben ein Handgelenk,
      // an dem die Handschwingen dem Arm beim Schlagen nachlaufen
      for (const sx of [-1, 1]) {
        const fg = new Group(); fg.position.set(sx * 0.09, oben - 0.03, Math.min(-0.03, hz - 0.05)); fg.rotation.set(-0.18, 0, -sx * 0.35); tg.add(fg);
        const hand = new Group(); hand.position.set(sx * 0.2, 0.2, 0); fg.add(hand);
        (H.fluegel = H.fluegel || []).push({ g: fg, hand, sx, rx: -0.18, rz: -sx * 0.35, weit: 0.6, vogel: true });
        glatt(fg, geoKugel, weiss, [sx * 0.11, 0.11, 0.004], [0.15, 0.05, 0.034], [0, 0, sx * 0.8]); // Arm (Vorderkante)
        glatt(fg, geoKugel, weiss, [sx * 0.05, 0.05, 0], [0.085, 0.1, 0.034]); // Ansatz
        [[0.17, 0.04, 0.02, -0.25], [0.19, 0.1, 0.07, -0.05], [0.2, 0.15, 0.12, 0.12]].forEach(([l, px, py, w], i) => glatt(fg, geoKugel, weiss, [sx * (px + l * 0.7 * Math.cos(w)), py + l * 0.7 * Math.sin(w), -0.008 - i * 0.006], [l, 0.05, 0.02], [0, 0, sx * w])); // Armschwingen
        [[0.27, 0.72], [0.26, 0.48], [0.23, 0.24], [0.19, 0.02]].forEach(([l, w], i) => glatt(hand, geoKugel, weiss, [sx * l * 0.78 * Math.cos(w), l * 0.78 * Math.sin(w), -0.004 - i * 0.007], [l, 0.043, 0.018], [0, 0, sx * w])); // Handschwingen
      }
    } else if (c.tragen === 'jetpack') { // zwei Tanks mit Düsen auf dem Rücken; im Flug hängt der Hund daran wie hochgehoben
      gurt(0.2); gurt(-0.08);
      const metall = new MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.3, metalness: 0.7 });
      const feuer = new MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.9 }), glut = new MeshBasicMaterial({ color: 0xffe58a });
      H.fluegel = H.fluegel || []; H.jet = [];
      for (const sx of [-1, 1]) {
        glatt(tg, new CapsuleGeometry(1, 2.2, 6, 16), tm, [sx * 0.215, oben + 0.1, 0.03], [0.082, 0.082, 0.082], [Math.PI / 2, 0, 0]);
        glatt(tg, new TorusGeometry(1, 0.16, 8, 24), metall, [sx * 0.215, oben + 0.1, 0.1], [0.084, 0.084, 0.05]);
        glatt(tg, new CylinderGeometry(0.55, 1, 1, 16), metall, [sx * 0.215, oben + 0.1, -0.2], [0.07, 0.08, 0.07], [Math.PI / 2, 0, 0]);
        const fl = new Group(); fl.position.set(sx * 0.215, oben + 0.1, -0.23); tg.add(fl); fl.visible = false; H.jet.push(fl);
        glatt(fl, new ConeGeometry(1, 1, 14), feuer, [0, 0, -0.2], [0.066, 0.4, 0.066], [-Math.PI / 2, 0, 0]);
        glatt(fl, new ConeGeometry(1, 1, 14), glut, [0, 0, -0.11], [0.036, 0.22, 0.036], [-Math.PI / 2, 0, 0]);
      }
      glatt(tg, geoKugel, dunkel, [0, oben + 0.09, 0.03], [0.2, 0.045, 0.1]);
    } else if (c.tragen === 'schmetter') {
      for (const sx of [-1, 1]) {
        // Gelenk am Rücken, Achse längs des Körpers: die Flügel klappen wie beim Schmetterling über dem Rücken auf und zu
        const gel = new Group(); gel.position.set(sx * 0.04, oben - 0.02, Math.min(0, hz - 0.06)); tg.add(gel);
        const fg = new Group(); fg.rotation.set(-0.2, sx * 0.785, 0); fg.scale.setScalar(1.25); gel.add(fg); (H.fluegel = H.fluegel || []).push({ g: fg, gel, sx, weit: 0.75, falter: true });
        glatt(fg, geoKugel, tm, [sx * 0.2, 0.3, 0], [0.2, 0.22, 0.016]);
        glatt(fg, geoKugel, tm, [sx * 0.15, 0.06, 0], [0.14, 0.13, 0.016]);
        glatt(fg, geoKugel, weiss, [sx * 0.23, 0.33, 0.012], [0.075, 0.085, 0.012]);
        glatt(fg, geoKugel, dunkel, [sx * 0.16, 0.06, 0.012], [0.05, 0.05, 0.012]);
      }
      glatt(tg, geoKapsel, dunkel, [0, oben + 0.06, Math.min(0, hz - 0.06)], [0.025, 0.06, 0.025]);
    } else if (c.tragen === 'gitarre') { // Gitarre quer über dem Rücken, am Gurt
      gurt(hz - 0.12);
      const holz = new MeshStandardMaterial({ color: 0x6b4226, roughness: 0.6 }), saite = new MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.4, metalness: 0.4 });
      const gg = new Group(); gg.rotation.order = 'YXZ'; const gm = Math.min(1, frei / 0.6); gg.position.set(0.03, oben + 0.16 * gm, hz - 0.19 * gm); gg.rotation.set(0, Math.PI / 2 - 0.25, -0.9); gg.scale.setScalar(gm); tg.add(gg);
      glatt(gg, geoKugel, tm, [0, -0.1, 0], [0.16, 0.14, 0.04]); glatt(gg, geoKugel, tm, [0, 0.07, 0], [0.12, 0.11, 0.04]);
      glatt(gg, new CylinderGeometry(0.045, 0.045, 0.012, 20), dunkel, [0, -0.02, 0.036], [1, 1, 1], [Math.PI / 2, 0, 0]);
      glatt(gg, new BoxGeometry(1, 1, 1), holz, [0, 0.3, 0.02], [0.045, 0.36, 0.022]);
      glatt(gg, new BoxGeometry(1, 1, 1), holz, [0, 0.52, 0.02], [0.07, 0.1, 0.022]);
      glatt(gg, new BoxGeometry(1, 1, 1), holz, [0, -0.14, 0.04], [0.09, 0.02, 0.014]);
      for (const x of [-0.012, 0, 0.012]) glatt(gg, new BoxGeometry(1, 1, 1), saite, [x, 0.17, 0.036], [0.003, 0.62, 0.003]);
      for (const sx of [-1, 1]) for (const y of [0.5, 0.54]) glatt(gg, geoKugel, saite, [sx * 0.042, y, 0.02], [0.012, 0.012, 0.012]);
    } else if (c.tragen === 'schwimmring') { // Schwimmring um den Bauch, mit weißen Streifen
      const rg = new Group(); rg.scale.set(H.bw * 1.22, H.bh * 1.22, 0.62); tg.add(rg);
      glatt(rg, new TorusGeometry(1, 0.26, 14, 44), tm, [0, 0, 0], [1, 1, 1]);
      for (let i = 0; i < 4; i++) glatt(rg, new TorusGeometry(1, 0.268, 14, 8, 0.36), weiss, [0, 0, 0], [1, 1, 1], [0, 0, i * Math.PI / 2 + 0.6]);
    } else if (c.tragen === 'skateboard') { // Skateboard, mit zwei Gurten auf den Rücken geschnallt
      gurt(hz - 0.08); gurt(hz - frei + 0.12);
      const rolle = new MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }), achse = new MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.35, metalness: 0.7 });
      const bl = Math.min(0.42, frei / 2), sk = new Group(); sk.position.set(-0.03, oben + 0.15, hz - bl); sk.rotation.set(0, 0, 1.3); tg.add(sk);
      glatt(sk, geoKugel, tm, [0, 0, 0], [0.155, 0.024, bl]);
      glatt(sk, geoKugel, dunkel, [0, -0.02, 0], [0.13, 0.008, bl * 0.9]);
      for (const z of [-1, 1]) { glatt(sk, new BoxGeometry(1, 1, 1), achse, [0, 0.045, z * bl * 0.62], [0.22, 0.02, 0.04]); for (const sx of [-1, 1]) glatt(sk, new CylinderGeometry(0.045, 0.045, 0.045, 16), rolle, [sx * 0.125, 0.07, z * bl * 0.62], [1, 1, 1], [0, 0, Math.PI / 2]); }
    } else if (c.tragen === 'umhang') {
      const ug = H.umhang = new Group(); ug.position.set(0, oben * 0.72, H.lang * 0.62); tg.add(ug); // hängt an der Spange und weht von dort aus
      glatt(ug, new SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), tm, [0, 0.02 - oben * 0.72, -0.07 - H.lang * 0.62], [H.bw * 1.1, H.bh * 1.1, H.lang * 0.98]);
      glatt(tg, geoKugel, new MeshStandardMaterial({ color: 0xf0c030, roughness: 0.35, metalness: 0.5 }), [0, oben * 0.72, H.lang * 0.62], [0.04, 0.04, 0.03]);
    } else if (c.tragen === 'sattel') {
      gurt(0.05);
      glatt(tg, new SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), weiss, [0, 0.0, 0.02], [H.bw * 1.07, H.bh * 1.07, H.lang * 0.5]);
      glatt(tg, geoKugel, tm, [0, oben + 0.04, 0.02], [0.17, 0.05, 0.2]);
      glatt(tg, geoKugel, tm, [0, oben + 0.1, -0.15], [0.15, 0.07, 0.05]);
      glatt(tg, geoKugel, tm, [0, oben + 0.11, 0.18], [0.07, 0.07, 0.05]);
    }
  }
  if (['superheld', 'hoodie', 'latzhose', 'bademantel', 'dino', 'hai', 'skelett'].includes(kostuem)) {
    const kg = new Group(); kg.position.set(0, 0.2, 0.35); rumpf.add(kg); // Mitte des Rumpfes
    const oben = H.bh * 0.96, hz = 0.51 + H.dz + 0.03 * hals - 0.5 * kopfMass - 0.07; // hz: hinterste Stelle des Kopfes
    const F = (f, r) => new MeshStandardMaterial({ color: f, roughness: r || 0.8, side: 2 }), pf = c.pulliFarbe, pd = '#' + new Color(pf).multiplyScalar(0.72).getHexString();
    const quer = z => Math.sqrt(Math.max(0.05, 1 - (z / H.lang) ** 2));
    const ring = (z, mat, d, m) => glatt(kg, new TorusGeometry(1, d, 8, 40), mat, [0, 0, z], [H.bw * quer(z) * m, H.bh * quer(z) * m, 1]);
    if (kostuem === 'superheld') {
      if (!c.tragen || c.tragen === 'nichts') { // Umhang, am Hals mit einer goldenen Spange geschlossen
        const ug = H.umhang = new Group(); ug.position.set(0, oben * 0.72, H.lang * 0.62); kg.add(ug);
        glatt(ug, new SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), F(c.pulliBund), [0, 0.03 - oben * 0.72, -0.09 - H.lang * 0.62], [H.bw * 1.1, H.bh * 1.1, H.lang * 0.98]);
        glatt(kg, geoKugel, new MeshStandardMaterial({ color: 0xf0c030, roughness: 0.35, metalness: 0.5 }), [0, oben * 0.72, H.lang * 0.62], [0.04, 0.04, 0.03]);
      }
      ring(-H.lang * 0.25, F('#f2c230', 0.5), 0.035, 1.05); // Gürtel
    } else if (kostuem === 'hoodie') { // Kapuze liegt offen im Nacken, darunter der Saum
      const kap = new Group(); kap.position.set(0, oben + 0.1, hz - 0.1); kap.rotation.x = -2.0; kg.add(kap);
      const hell = '#' + new Color(pf).lerp(new Color('#ffffff'), 0.35).getHexString();
      glatt(kap, new SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), F(pf), [0, 0, 0], [0.27, 0.25, 0.24]);
      glatt(kap, new SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), F(hell, 0.95), [0, -0.012, 0], [0.245, 0.225, 0.215]);
      glatt(kap, new TorusGeometry(1, 0.085, 8, 32), F(hell, 0.95), [0, -0.035, 0], [0.26, 0.23, 0.26], [Math.PI / 2, 0, 0]);
      const kordel = F('#f4f1ea', 0.7);
      for (const sx of [-1, 1]) { glatt(kg, new CylinderGeometry(0.012, 0.012, 0.2, 8), kordel, [sx * 0.075, -H.bh * 0.5, H.lang * 0.86], [1, 1, 1], [0.25, 0, sx * 0.12]); glatt(kg, geoKugel, kordel, [sx * 0.088, -H.bh * 0.5 - 0.11, H.lang * 0.83], [0.02, 0.032, 0.02]); }
      ring(-H.lang * 0.55, F(pd), 0.04, 1.05); // Saum
      glatt(kg, geoKugel, F(pd), [0, -H.bh * 0.95, H.lang * 0.2], [H.bw * 0.5, 0.05, 0.16]); // Bauchtasche
    } else if (kostuem === 'latzhose') { // Träger über die Schultern, Messingknöpfe am Latz
      const mk = new MeshStandardMaterial({ color: 0xe0b040, roughness: 0.35, metalness: 0.6 });
      const hemd = F(c.pulliFarbe2 || '#f4f1ea', 0.9), naht = F('#e8c060', 0.6);
      glatt(kg, new SphereGeometry(1, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.47), hemd, [0, 0, 0], [H.bw * 1.035, H.lang * 1.0, H.bh * 1.035], [Math.PI / 2, 0, 0]); // Hemd über Brust und Schultern
      for (const sx of [-1, 1]) { // Träger vom Bund über die Schulter zum Latz, vorn ein Messingknopf
        glatt(kg, new TorusGeometry(1, 0.05, 8, 40, Math.PI * 1.02), F(pf), [sx * H.bw * 0.4, 0, H.lang * 0.42], [H.bw * 0.74, H.bh * quer(H.lang * 0.42) * 1.075, 1], [0, sx * 0.22, sx > 0 ? -0.05 : 0.08]);
        glatt(kg, geoKugel, mk, [sx * H.bw * 0.5, -H.bh * 0.12, H.lang * 0.83], [0.036, 0.036, 0.026]);
      }
      glatt(kg, geoKugel, F(pf), [0, -H.bh * 0.42, H.lang * 0.74], [H.bw * 0.62, H.bh * 0.5, H.lang * 0.22]); // Latz auf der Brust
      glatt(kg, geoKugel, F(pd), [0, -H.bh * 0.5, H.lang * 0.93], [H.bw * 0.3, H.bh * 0.2, 0.03]); // Latztasche
      ring(H.lang * 0.1, naht, 0.012, 1.065); // Steppnaht am Bund
      ring(H.lang * 0.12, F(pd), 0.035, 1.04); // Bund
    } else if (kostuem === 'bademantel') { // Schalkragen, Gürtel mit Knoten und zwei Enden
      const gf = F(c.pulliBund, 0.9);
      ring(H.lang * 0.6, F(pf, 0.95), 0.085, 1.03);
      ring(-H.lang * 0.05, gf, 0.045, 1.05);
      const kn = new Group(); kn.position.set(H.bw * 1.02, -H.bh * 0.25, -H.lang * 0.05); kg.add(kn);
      glatt(kn, geoKugel, gf, [0, 0, 0], [0.05, 0.05, 0.05]);
      for (const z of [-1, 1]) glatt(kn, geoKugel, gf, [0.01, -0.1, z * 0.03], [0.025, 0.09, 0.03], [z * 0.25, 0, -0.1]);
      ring(-H.lang * 0.6, F(c.pulliBund, 0.9), 0.035, 1.05); // Saum
    } else if (kostuem === 'dino') { // Zackenkamm vom Scheitel bis zur Kruppe
      const zm = F(c.pulliFarbe2 || '#3d7f33');
      const n = 5, z0 = Math.min(hz - 0.06, H.lang * 0.3), z1 = -H.lang * 0.82;
      for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1), gr = 1 - 0.12 * Math.abs(i - 1.5); glatt(kg, new ConeGeometry(0.1, 0.3, 4), zm, [0, oben * quer(z) + 0.09 * gr, z], [0.45, gr, 1], [-0.25 - 0.25 * i / n, 0, 0]); }
      for (const [a, gr] of [[0.15, 0.8], [0.6, 1], [1.05, 0.8]]) glatt(kc, new ConeGeometry(0.07, 0.17, 4), zm, [0, R.kh * Math.cos(a) + 0.05 * gr * Math.cos(a), -0.5 * Math.sin(a) - 0.05 * gr * Math.sin(a)], [0.45, gr, 1], [-a, 0, 0]);
    } else if (kostuem === 'skelett') { // Wirbelsäule aus hellen Knochenperlen über den Rippenstreifen
      const kn = F('#f2f0e6', 0.6), z0 = Math.min(hz - 0.04, H.lang * 0.4), z1 = -H.lang * 0.85, n = 9;
      for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); glatt(kg, geoKugel, kn, [0, oben * quer(z) + 0.02, z], [0.055, 0.04, 0.042]); }
      const bogen = Math.PI * 1.36; // Rippen: helle Bögen vom Rückgrat über beide Flanken, der Bauch bleibt frei
      for (let i = 0; i < 5; i++) { const z = H.lang * (0.42 - 0.2 * i), d = 0.03 - 0.003 * i;
        glatt(kg, new TorusGeometry(1, d, 6, 36, bogen), kn, [0, 0, z], [H.bw * quer(z) * 1.045, H.bh * quer(z) * 1.045, 1], [0, 0, Math.PI / 2 - bogen / 2]); }
      for (const sx of [-1, 1]) { // Schulterblatt und Becken
        glatt(kg, geoKugel, kn, [sx * H.bw * 0.93, H.bh * 0.25, H.lang * 0.6], [0.03, 0.11, 0.075], [0, 0, sx * 0.25]);
        glatt(kg, geoKugel, kn, [sx * H.bw * 0.86, H.bh * 0.3, -H.lang * 0.66], [0.03, 0.09, 0.1], [0, 0, sx * 0.3]);
      }
    } else { // Hai: Rückenflosse
      const z = Math.min(hz - 0.14, 0);
      glatt(kg, new ConeGeometry(0.19, 0.46, 14), F(pf), [0, oben * quer(z) + 0.18, z - 0.03], [0.26, 1, 1], [-0.5, 0, 0]);
      glatt(kg, new SphereGeometry(1, 30, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), F('#f4f6f8'), [0, 0, 0], [H.bw * 1.045, H.bh * 1.045, H.lang * 0.9]); // heller Bauch
    }
  }
  if (winter() && (!c.hut || c.hut === 'keiner')) {
    // Zipfelmütze: der Fellrand folgt der ovalen Kopfform auf Scheitelhöhe, darüber die rote Kuppel, der Zipfel fällt mit dem Bommel zur Seite
    const rot = new MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.8 }), ws = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const y0 = R.kh * 0.78, q = Math.sqrt(1 - 0.78 * 0.78), ax = R.kw * q + 0.025, az = 0.5 * q + 0.025;
    const mz = new Group(); mz.position.set(0, y0, 0); mz.rotation.set(-0.06, 0, 0.05); kc.add(mz);
    glatt(mz, new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), rot, [0, 0, 0], [ax - 0.01, 0.3, az - 0.01]);
    glatt(mz, new TorusGeometry(1, 0.16, 10, 36), ws, [0, 0.01, 0], [ax, az, 0.42], [Math.PI / 2, 0, 0]);
    // der Zipfel ist eine Kette aus drei Gliedern: jedes hängt am vorigen und schwingt bei Bewegung nach
    const z1 = new Group(); z1.position.set(0.02, 0.24, 0); mz.add(z1);
    const z2 = new Group(); z2.position.set(0.11, 0.12, 0); z1.add(z2);
    const z3 = new Group(); z3.position.set(0.12, 0.015, 0); z2.add(z3);
    glatt(z1, new CylinderGeometry(0.07, 0.1, 0.17, 16), rot, [0.05, 0.06, 0], [1, 1, 1], [0, 0, -0.55]); glatt(z1, geoKugel, rot, [0.11, 0.12, 0], [0.075, 0.075, 0.075]);
    glatt(z2, new CylinderGeometry(0.045, 0.07, 0.16, 16), rot, [0.06, 0.01, 0], [1, 1, 1], [0, 0, -1.35]); glatt(z2, geoKugel, rot, [0.12, 0.015, 0], [0.05, 0.05, 0.05]);
    glatt(z3, new CylinderGeometry(0.022, 0.045, 0.13, 16), rot, [0.055, -0.03, 0], [1, 1, 1], [0, 0, -2.15]); glatt(z3, geoKugel, ws, [0.125, -0.09, 0], [0.068, 0.068, 0.068]);
    H.zipfel = [z1, z2, z3];
  }
  // Schleife: zwei Schlaufen, Knoten, zwei Bänder
  const schleife = (eltern, pos, gr, rz, farbe) => {
    const g = new Group(); g.position.set(...pos); g.scale.setScalar(gr); g.rotation.z = rz; eltern.add(g);
    const f = new MeshStandardMaterial({ color: farbe || c.schleifeFarbe || '#e8508a', roughness: 0.75 }); // eigene Teile: färben nicht aufs Fell ab
    for (const s of [-1, 1]) {
      glatt(g, geoKugel, f, [s * 0.085, 0.012, 0], [0.085, 0.06, 0.034], [0, 0, s * 0.3]);
      glatt(g, geoKugel, f, [s * 0.04, -0.075, 0.004], [0.026, 0.058, 0.016], [0, 0, s * 0.45]);
    }
    glatt(g, geoKugel, f, [0, 0, 0.012], [0.036, 0.042, 0.036]);
    return g;
  };
  if (c.schleife === 'kopf') schleife(kc, [winter() ? 0.26 : 0.15, R.kh * (winter() ? 0.8 : 0.95), 0.22], 1, -0.25).rotation.x = -0.5;
  if (c.schleife === 'ohr') schleife(kc, [R.kw * 0.72, R.kh * 0.72, 0.2], 0.85, -0.75).rotation.x = -0.3;

  // Halsband mit Knochen-Anhänger (folgt dem Hals, kippt aber nicht mit dem Rumpf)
  const marke = H.marke = new Group(); marke.rotation.x = 0.2; marke.scale.setScalar(1.5); H.root.add(marke);
  const sform = c.schild || 'knochen';
  // Smoking (und eigenes Design mit Fliege): statt Halsband und Plakette sitzt eine Fliege am Hals
  const fliege = c.pulli === 'smoking' || (c.pulli === 'eigen' && c.pulliKragen === 'fliege');
  H.ohneBand = fliege || c.pulli === 'uniform';
  if (c.pulli === 'uniform') { // Uniform: Kragen mit Krawatte statt Halsband; Seeoffiziere tragen Schulterklappen mit ihren Streifen
    const r = rangVon(c);
    if (r) { const km = new MeshBasicMaterial({ map: klappenBild(r, uniformVon(c)) }), ug = new Group(); ug.position.set(0, 0.2, 0.35); rumpf.add(ug);
      for (const sx of [-1, 1]) glatt(ug, new BoxGeometry(1, 1, 1), [km, km, km, km, km, km], [sx * H.bw * 0.9, H.bh * 0.66, H.lang * 0.14], [0.13, 0.02, 0.26], [0.1, 0, -sx * 1]); } // seitlich auf den Schultern, unterhalb des Kopfes und leicht nach hinten versetzt
  } else if (fliege) schleife(marke, [0, 0.075, 0.02], 0.62, 0, c.pulli === 'smoking' ? '#15151a' : c.pulliBund || '#15151a');
  else if (c.hals === 'fliege') schleife(marke, [0, 0.075, 0.02], 0.62, 0, c.halsFarbe || '#d6336c');
  else if (c.hals === 'krawatte') {
    const km = new MeshStandardMaterial({ color: c.halsFarbe || '#d6336c', roughness: 0.6, side: 2 }), kd = new MeshStandardMaterial({ color: new Color(c.halsFarbe || '#d6336c').multiplyScalar(0.7), roughness: 0.6 });
    glatt(marke, new CylinderGeometry(0.03, 0.042, 0.05, 4), kd, [0, 0.06, 0.012], [1, 1, 0.45], [0, Math.PI / 4, 0]);
    glatt(marke, new CylinderGeometry(0.03, 0.062, 0.17, 4), km, [0, -0.05, 0.012], [1, 1, 0.3], [0, Math.PI / 4, 0]);
    glatt(marke, new ConeGeometry(0.062, 0.06, 4), km, [0, -0.165, 0.012], [1, 1, 0.3], [Math.PI, Math.PI / 4, 0]);
    for (const y of [-0.01, -0.07]) glatt(marke, new BoxGeometry(1, 1, 1), kd, [0, y, 0.027], [0.07, 0.014, 0.004], [0, 0, 0.5]);
  } else if (c.hals === 'schal') {
    const sm = new MeshStandardMaterial({ color: c.halsFarbe || '#d6336c', roughness: 0.9 }), sd = new MeshStandardMaterial({ color: new Color(c.halsFarbe || '#d6336c').multiplyScalar(0.72), roughness: 0.9 });
    glatt(marke, geoKugel, sm, [0.03, 0.05, 0.02], [0.065, 0.05, 0.04]);
    H.schalEnden = [[0.0, -0.3, 0.2], [0.075, 0.25, 0.16]].map(([px, rz, l]) => { const eg = new Group(); eg.position.set(0.03 + px * 0.3, 0.035, 0.02); eg.userData.rz = rz; eg.rotation.z = rz; marke.add(eg);
      glatt(eg, geoKugel, sm, [0, -l / 2, 0], [0.042, l / 2 + 0.01, 0.018]);
      for (const y of [0.55, 0.78]) glatt(eg, new BoxGeometry(1, 1, 1), sd, [0, -l * y, 0.012], [0.07, 0.016, 0.012]);
      for (const x of [-0.025, 0, 0.025]) glatt(eg, geoKapsel, sd, [x, -l - 0.02, 0], [0.006, 0.014, 0.006]);
      return eg; });
  }
  else if (c.name || sform !== 'knochen') {
    const m = c.name ? 1 : 0.62; // ohne Namen kleiner
    glatt(marke, geoFlaeche, new MeshBasicMaterial({ map: plakette(c.name || '', sform), transparent: true }), [0, sform === 'knochen' ? 0 : -0.015, 0.004], [0.32 * m, 0.128 * m, 1]);
  } else {
    glatt(marke, geoKapsel, gold, [0, 0, 0], [0.022, 0.035, 0.016], [0, 0, Math.PI / 2]);
    for (const [x, y] of [[-0.05, 0.022], [-0.05, -0.022], [0.05, 0.022], [0.05, -0.022]]) glatt(marke, geoKugel, gold, [x, y, 0], [0.03, 0.03, 0.018]);
  }

  if (c.schleife === 'hals') schleife(marke, [0, 0.07, 0.02], 0.6, 0);

  // Shader für die verschmolzene Form
  H.mat = formMaterial(H.blobs, c.band); H.mat.uniforms.uFuzz.value = 0.032; // weicherer Plüschsaum als beim Spielzeug
  H.mat.uniforms.uKleid.value = (["weihnacht","jaeger","jacke","ringel","regen","biene","karo","matrose","punkte","hawaii","trikot","smoking","regenbogen","tarn","herzen","warn"].indexOf(c.pulli) + 1);
  if (c.pulli === 'eigen') { const u = H.mat.uniforms; u.uKleid.value = 17; u.uKleid2.value.set(c.pulliFarbe2 || '#ffffff'); u.uKleidBund.value.set(c.pulliBund || '#ffffff'); u.uKleidP.value.set(Math.max(0, ["uni","ringel","laengs","punkte","karo","herzen","zickzack","sterne","rauten","wellen","schach"].indexOf(c.pulliMuster)), zahl(c.pulliDichte, 1), zahl(c.pulliEmblemLage, 0)); } H.mat.uniforms.uKleidCol.value.set(c.pulliFarbe || '#c62f2f');
  { // Schnitt: Smoking und Trikot sind ganze Anzüge mit Ärmeln; beim eigenen Design ist beides wählbar
    const eigen = c.pulli === 'eigen', anzug = c.pulli === 'smoking' || c.pulli === 'trikot' || (eigen && c.pulliSchnitt === 'anzug');
    H.mat.uniforms.uKleidS.value.set(anzug ? 1 : 0, c.pulli === 'smoking' ? 0.9 : c.pulli === 'trikot' ? 0.4 : eigen ? Math.max(0, Math.min(1, zahl(c.pulliAermel, 0))) : 0, eigen ? Math.max(0, ['keins', 'kreis', 'herz', 'stern', 'pfote', 'raute', 'kreuz'].indexOf(c.pulliEmblem)) : 0, zahl(c.pulliEmblemGr, 1));
    { const a = new Color(c.pulliAermelFarbe || '#ffffff'); H.mat.uniforms.uKleidA.value.set(a.r, a.g, a.b, eigen && c.pulliAermelArt === 'eigen' ? 1 : 0); }
    H.mat.uniforms.uKleidE.value.set(c.pulliEmblemFarbe || '#f6d24a');
  }
  if (c.pulli === 'tracht') { const u = H.mat.uniforms; u.uKleid.value = 19; u.uKleidCol.value.set(c.pulliFarbe || '#7a5230'); u.uKleid2.value.set('#c23b34'); u.uKleidBund.value.set('#2f6b3a'); u.uKleidS.value.set(1, 0.27, 0, 1); u.uKleidA.value.set(1, 1, 1, 0); }
  if (c.pulli === 'uniform') {
    const U = uniformVon(c), u = H.mat.uniforms, r = rangVon(c);
    u.uKleid.value = 18; u.uKleidCol.value.set(U.stoff); u.uKleidBund.value.set(U.bund || U.stoff);
    u.uKleidS.value.set(1, 0.9, U.emblem || 0, 1); u.uKleidA.value.set(1, 1, 1, 0); u.uKleidE.value.set(U.metall);
    u.uUni.value.set(U.hemd ? 1 : 0, U.knopf || 0, U.schaerpe ? 1 : 0, 0);
    u.uUniHemd.value.set(U.hemd || '#ffffff'); u.uUniKraw.value.set(U.krawatte || '#111111'); u.uUniMetall.value.set(U.metall);
    u.uRang.value = [0, 1, 2, 3, 4, 5].map(i => (r && r[i]) || 0);
  }
  if (c.muster) { // selbst gemaltes Fellmuster als kleine Textur
    const lw = document.createElement('canvas'); lw.width = 256; lw.height = 128;
    const tex = new CanvasTexture(lw); tex.generateMipmaps = false; tex.minFilter = tex.magFilter = LinearFilter; tex.premultiplyAlpha = true;
    const bild = new Image();
    bild.onload = () => { lw.getContext('2d').drawImage(bild, 0, 0, 256, 128); tex.needsUpdate = true; H.mat.uniforms.uMalAn.value = 1; };
    bild.src = c.muster;
    H.mat.uniforms.uMal.value = tex; H.malTex = tex;
  }
  H.huelle = new Mesh(geoHuelle, H.mat); H.huelle.frustumCulled = false; H.root.add(H.huelle);

  // Schatten (zur Kamera gedrehte Ellipse)
  H.schatten = new Mesh(geoFlaeche, new MeshBasicMaterial({ map: schattenTex, transparent: true, depthWrite: false, opacity: 0.55 }));
  H.schatten.scale.set(1.7, 0.42, 1);
  H.s = { beug: 0, x: 0, g: 0, zx: 0, zg: 0, yaw: 0, yawZ: 0, ky: 0, kp: 0, kr: 0, kyZ: 0, kpZ: 0, krZ: 0, kyFrei: 0, kpFrei: 0, umT: 0,
          sitz: 0, sitzZ: 0, gang: 0, phase: Math.random() * 6, laeuft: false, tempo: 1, guckt: false, timer: 1, hop: 0,
          blinz: 2 + Math.random() * 3, ph0: Math.random() * 6, freude: 0, schlaf: 0, schlafZ: 0, zzz: 0, kraul: 0, treff: 0, partner: null, kuller: 0, kullerZ: 0,
          mausT: 20 + Math.random() * 50, zurMaus: false, bell: 0, bellN: 0, sabber: 0, tropf: 0, griff: false, hoch: 0, fall: 0, grund: 0, akt: '', aktT: 0, aktD: 1, schiel: 0, spiel: null, traegt: null, ohrW: 0, ohrV: 0, ohrX: 0, ohrU: 0, ohrAlt: 0, ohrAltP: 0, wedel: 1, wedelZ: 1, wedelT: 0, wedelPh: 0, zerrH: 0, pfoteH: 0, buddelH: 0, niesH: 0, hunger: Math.random() * 0.5, durst: Math.random() * 0.5, lust: Math.random() * 0.5, wunschT: 40 + Math.random() * 80, scheibe: 0, abdruckT: 0, abdruckN: 0, kante: null, kanteF: null, kanteZiel: null, kx0: 0, sprung: null, jagd: 0, musik: 0, kraulD: 0, rueckZ: 0, rueck: 0, rueckSeite: 1, trag: 0, tr: [0, 0, 0, 0], trV: [0, 0, 0, 0], xAlt: 0, vxAlt: 0, seite: 1, pfuetze: false, blickT: Math.random() * 3, blickTempo: 2 + Math.random() * 6 };
  return H;
}

// Ein Netz kann mehrere Materialien tragen (Schulterklappen der Uniform); Texturen darin gehen mit weg.
function gibFrei(o) {
  if (!o.isMesh) return;
  for (const m of [].concat(o.material)) { if (!m) continue; if (m.map) m.map.dispose(); m.dispose(); }
}
// Darf nie abbrechen: sonst bliebe der alte Hund unsichtbar in der Liste und der neue käme nicht auf die Bühne.
function raeumeAb(H) {
  if (H.leckA) { try { H.leckA.pause(); } catch { /* egal */ } H.leckA = null; }
  try {
    H.root.traverse(gibFrei);
    H.schatten.material.dispose();
    if (H.malTex) H.malTex.dispose();
  } catch (f) { console.warn('Aufräumen fehlgeschlagen', f); }
}

// Lage aller Körperteile an den Shader geben (in Hundekoordinaten)
const _inv = new Matrix4(), _m = new Matrix4(), _v = new Vector3(), _f = new Vector3(), _c = new Vector3();
const BLICK = new Vector3(0, -Math.sin(NEIGUNG), -Math.cos(NEIGUNG)), LICHT = new Vector3(0.3, 0.75, 0.6).normalize();
function fuelle(H) {
  H.root.updateMatrixWorld(true);
  _inv.copy(H.root.matrixWorld).invert();
  const u = H.mat.uniforms;
  H.blobs.forEach((b, i) => {
    const el = _m.multiplyMatrices(_inv, b.obj.matrixWorld).elements;
    u.uC.value[i].set(el[12], el[13], el[14]);
    u.uRad.value[i].set(Math.hypot(el[0], el[1], el[2]), Math.hypot(el[4], el[5], el[6]), Math.hypot(el[8], el[9], el[10]));
    u.uM.value[i].setFromMatrix4(_m).invert();
  });
  // Halsband: Ring auf dem Rumpf rund um die Richtung zum Kopf; der Anhänger hängt am vordersten, untersten Punkt des Rings.
  const b0 = H.blobs[0].obj;
  _v.setFromMatrixPosition(H.kc.matrixWorld); b0.worldToLocal(_v).normalize();
  u.uBand.value.set(_v.x, _v.y, _v.z, H.ohneBand ? 0 : BAND_H);
  _f.set(0, -0.45, 1).transformDirection(H.root.matrixWorld).add(_c.setFromMatrixPosition(b0.matrixWorld)); b0.worldToLocal(_f);
  _f.addScaledVector(_v, -_f.dot(_v)).normalize();
  _c.copy(_v).multiplyScalar(BAND_H).addScaledVector(_f, Math.sqrt(1 - BAND_H * BAND_H)).multiplyScalar(1.03);
  b0.localToWorld(_c); H.root.worldToLocal(_c);
  H.marke.position.set(_c.x, _c.y - (H.c.name ? 0.1 : 0.07), _c.z + 0.05 + 0.09 * H.s.sitz); // im Sitzen wölbt sich die Brust vor
  u.uDir.value.copy(BLICK).transformDirection(_inv);
  u.uLicht.value.copy(LICHT).transformDirection(_inv);
}

// Dasselbe für Spielzeug: nur Lage der Ellipsoide, Blick- und Lichtrichtung
function fuelleForm(F) {
  F.root.updateMatrixWorld(true);
  _inv.copy(F.root.matrixWorld).invert();
  const u = F.mat.uniforms;
  F.blobs.forEach((b, i) => {
    const el = _m.multiplyMatrices(_inv, b.obj.matrixWorld).elements;
    u.uC.value[i].set(el[12], el[13], el[14]);
    u.uRad.value[i].set(Math.hypot(el[0], el[1], el[2]), Math.hypot(el[4], el[5], el[6]), Math.hypot(el[8], el[9], el[10]));
    u.uM.value[i].setFromMatrix4(_m).invert();
  });
  u.uDir.value.copy(BLICK).transformDirection(_inv);
  u.uLicht.value.copy(LICHT).transformDirection(_inv);
}

// ---------- Bewegung ----------
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
const winkel = a => Math.atan2(Math.sin(a), Math.cos(a));
const zu = (ist, soll, dt, k) => ist + (soll - ist) * Math.min(1, dt * k);

function feder(s, n, ziel, dt, w) {
  // kritisch gedämpft, exakt gerechnet – bleibt auch bei niedriger Bildrate ruhig
  const d = Math.min(dt, 0.1), k = n + 'V', x = s[n] - ziel, v = s[k] || 0, e2 = Math.exp(-w * d), c = v + w * x;
  s[n] = ziel + (x + c * d) * e2; s[k] = (v - w * c * d) * e2;
  return s[n];
}

// Dreht die Ansatzpunkte der vier Beine um den Drehpunkt des Rumpfes mit (Winkel a um die Querachse), damit sich bei gekipptem Rumpf kein Bein vom Körper löst
function mitRumpf(H, a) {
  const c = Math.cos(a), sn = Math.sin(a), py = H.rumpf.position.y, pz = H.rumpf.position.z;
  for (const b of H.beine) { const ry = b.position.y - py, rz = b.position.z - pz; b.position.y = py + ry * c - rz * sn; b.position.z = pz + ry * sn + rz * c; }
}
function bewege(H, dt, t, nr) {
  const s = H.s;
  feder(s, 'sitz', s.sitzZ, dt, 9); feder(s, 'schlaf', s.schlafZ, dt, 4.5);
  if (!s.laeuft) s.vIst = 0;
  const k = s.sitz, q = s.schlaf, akt = s.aktT > 0 ? s.akt : '';
  const stand = H.schraeg * (1 - k) * (1 - q);
  H.rumpf.rotation.x = -0.55 * k - 0.17 * stand; H.rumpf.position.y = 0.42 + H.tief - 0.14 * k - 0.2 * q * (1 + H.tief) - 0.07 * stand;
  const atem = 1 + (0.018 + 0.03 * q) * Math.sin(t * (2.4 - 1.2 * q) + s.ph0);
  H.koerper.scale.set(H.bw * atem, H.bh * atem, H.lang);
  // Beine
  const wendet = s.griff || s.hoch > 0 ? 0 : klemme((Math.abs(s.yawV || 0) - 0.25) / 1.2, 0, 1); // dreht sich der Körper, treten die Pfoten mit
  s.gang = zu(s.gang, s.laeuft || akt === 'dreh' ? 1 : 0, dt, 8);
  s.seitw = zu(s.seitw || 0, s.laeuft || akt === 'dreh' ? 0 : wendet, dt, 8); // Drehen auf der Stelle: Seitwärtsschritte
  if (s.laeuft || akt === 'dreh') s.phase += dt * 9.5 * (akt === 'dreh' ? 1.5 : s.tempo * tagesTempo() / Math.sqrt(H.gr)); // große Hunde machen längere, ruhigere Schritte
  else s.phase += dt * 13 * wendet;
  const sw = s.griff ? Math.sin(t * 3 + s.ph0) * 0.06 : Math.sin(s.phase) * 0.62 * s.gang;
  const [vl, vr, hl, hr] = H.beine;
  const sy = 1 + 0.35 * k;
  vl.scale.y = vr.scale.y = sy;
  const tf = H.tief, vy = 0.47 * sy - 0.01 - 0.22 * q * (1 + tf) + tf, hy = 0.46 - 0.3 * k * (1 + tf) - 0.24 * q * (1 + tf) + tf;
  vl.position.set(-0.25 * H.fx, vy, H.vz - 0.2 * k); vr.position.set(0.25 * H.fx, vy, H.vz - 0.2 * k);
  vl.rotation.x = sw - 1.3 * q; vr.rotation.x = -sw - 1.3 * q;
  hl.position.set(-0.27 * H.fx - (0.1 * k + 0.08 * q) * H.sx, hy, H.hz + 0.12 * k); hr.position.set(0.27 * H.fx + (0.1 * k + 0.08 * q) * H.sx, hy, H.hz + 0.12 * k);
  hl.rotation.x = -sw * (1 - 0.8 * k) - 1.35 * k - 1.3 * q + 0.22 * stand; hr.rotation.x = sw * (1 - 0.8 * k) - 1.35 * k - 1.3 * q + 0.22 * stand; // im Sitzen treten nur die Vorderpfoten
  // Kratzen: ein Hinterbein rattert am Ohr
  hl.rotation.z = hr.rotation.z = vl.rotation.z = vr.rotation.z = 0;
  if (s.seitw > 0.01) { // vorn setzen die Pfoten zur einen Seite, hinten zur anderen – der Hund dreht um seine Mitte
    const ri = Math.sign(s.yawV || 0) || 1, a = Math.sin(s.phase) * 0.34 * s.seitw, hub = Math.cos(s.phase) * ri * 0.07 * s.seitw;
    vl.rotation.z = a; vr.rotation.z = -a; vl.position.y += Math.max(0, hub); vr.position.y += Math.max(0, -hub);
    const hs = 1 - 0.85 * k; // im Sitzen bleiben die Hinterpfoten liegen
    hl.rotation.z = -a * hs; hr.rotation.z = a * hs; hl.position.y += Math.max(0, -hub) * hs; hr.position.y += Math.max(0, hub) * hs;
  }
  if (akt === 'kratz') { hr.rotation.x += -0.75 + Math.sin(t * 34) * 0.32; hr.rotation.z = -0.55; hr.position.y += 0.12; }
  // Bein heben: das Hinterbein auf der Kameraseite geht seitlich hoch
  feder(s, 'beug', akt === 'friss' || akt === 'trink' ? 1 : 0, dt, 9);
  if (s.beug > 0.002) {
    const b = s.beug, nick = akt === 'friss' ? Math.abs(Math.sin(t * 11)) * 0.035 : Math.abs(Math.sin(t * 7)) * 0.02;
    H.rumpf.rotation.x += (0.34 + nick) * b;
    for (const bn of [vl, vr]) { bn.rotation.x -= 0.82 * b; bn.position.y -= 0.17 * b * (1 + H.tief); bn.position.z += 0.07 * b; }
    hl.rotation.x += 0.1 * b; hr.rotation.x += 0.1 * b;
  }
  const streck = akt === 'streck' ? (u => u * u * (3 - 2 * u))(Math.sin(Math.PI * klemme(1 - s.aktT / (s.aktD || 1), 0, 1))) : 0;
  if (streck > 0.001) {
    H.rumpf.rotation.x += 0.42 * streck;
    for (const b of [vl, vr]) { b.rotation.x -= 1.05 * streck; b.position.y -= 0.2 * streck * (1 + H.tief); b.position.z += 0.1 * streck; }
    hl.rotation.x += 0.12 * streck; hr.rotation.x += 0.12 * streck;
  }
  if (akt === 'pinkel' && s.sitz < 0.12) { const b = s.yaw > 0 ? hl : hr; b.rotation.z = (s.yaw > 0 ? -1 : 1) * 1.05; b.rotation.x -= 0.25; b.position.y += 0.1; }
  s.rueck = zu(s.rueck, s.rueckZ && !s.griff && s.hoch === 0 ? 1 : 0, dt, 3.5);
  if (s.rueck > 0.01) {
    const r = s.rueck, st = Math.sin(t * 9 + s.ph0) * 0.35 * r;
    vl.rotation.x += (-0.5 + st) * r; vr.rotation.x += (-0.5 - st) * r; hl.rotation.x += (0.55 - st) * r; hr.rotation.x += (0.55 + st) * r;
    vl.rotation.z -= 0.3 * r; vr.rotation.z += 0.3 * r; hl.rotation.z -= 0.35 * r; hr.rotation.z += 0.35 * r;
  }
  // Getragen: Rumpf, Vorderbeine, Hinterbeine und Kopf hängen als gedämpfte Pendel am Griff und schwingen jedes für sich nach
  s.trag = zu(s.trag, s.griff || (H.jet && s.flug && s.flug.t > 0.9) ? 1 : 0, dt, s.griff ? 8 : 3); // mit Jetpack hängt der Hund im Flug wie hochgehoben
  const vxT = klemme((s.x - s.xAlt) / Math.max(dt, 0.001), -12, 12); s.xAlt = s.x;
  const axT = klemme((vxT - s.vxAlt) / Math.max(dt, 0.001), -60, 60); s.vxAlt = vxT;
  const FEDER = [[38, 4.5], [70, 6], [30, 3.5], [55, 5]];
  for (let i = 0; i < 4; i++) {
    s.trV[i] += (-FEDER[i][0] * s.tr[i] - FEDER[i][1] * s.trV[i] - axT * 0.5 - vxT * 3) * dt;
    s.tr[i] = klemme(s.tr[i] + s.trV[i] * dt, -1.1, 1.1);
  }
  if (s.trag > 0.01) {
    const g = s.trag;
    const w = 0.95 * g, sw2 = Math.sin(w), cw = Math.cos(w);
    H.rumpf.rotation.x -= w;                                          // Rumpf hängt am Nacken herunter
    for (const b of [hl, hr]) { b.position.z += 0.05 * g; } // Hinterbeine sitzen am tief hängenden Hinterteil
    for (const b of [vl, vr]) { const yv = 0.02, zv = H.vz + 0.5; b.position.y += yv * cw + zv * sw2 - yv; b.position.z += -yv * sw2 + zv * cw - zv + 0.1 * g; } // Der Rumpf dreht um die Hüfte: die Schultern wandern nach oben, die Vorderbeine gehen mit
    vl.rotation.z = vr.rotation.z = s.tr[1] * g; hl.rotation.z += s.tr[2] * g; hr.rotation.z += s.tr[2] * g;
    vl.rotation.x += (0.3 + s.trV[1] * 0.03) * g; vr.rotation.x += (0.3 - s.trV[1] * 0.03) * g;                 // Vorderpfoten hängen schlaff nach vorn
    hl.rotation.x += (0.12 + s.tr[2] * 0.5) * g; hr.rotation.x += (0.12 - s.tr[2] * 0.3) * g;                      // Hinterbeine baumeln gerade nach unten
  }

  // Im Flug hängen die Beine locker und ziehen träge hinterher: jedes Bein ist ein weich gefedertes Pendel, das Tempo, Beschleunigung und Steigen erst verspätet folgt
  s.flugB = zu(s.flugB || 0, s.flug && s.flug.t > 0.9 && !H.jet ? 1 : 0, dt, 3.5);
  {
    const vv = klemme((s.hoch - (s.hochAlt === undefined ? s.hoch : s.hochAlt)) / Math.max(dt, 0.001), -3, 3); s.hochAlt = s.hoch;
    const vf = Math.min(2.2, Math.abs(vxT)), af = klemme((vf - (s.vfAlt || 0)) / Math.max(dt, 0.001), -8, 8); s.vfAlt = vf;
    if (!s.fb) { s.fb = [0, 0, 0, 0]; s.fbV = [0, 0, 0, 0]; }
    if (s.flugB > 0.01) {
      const g = s.flugB, soll = 0.22 + 0.42 * vf - 0.3 * klemme(vv, -1, 1) + 0.05 * Math.sin(t * 17 + s.ph0 - 1.3), d = Math.min(dt, 0.05);
      const PENDEL = [[13, 2.6], [10, 2.2], [7.5, 1.9], [6, 1.6]];
      [vl, vr, hl, hr].forEach((b, i) => {
        s.fbV[i] += (PENDEL[i][0] * (soll * (i > 1 ? 1.25 : 0.8) - s.fb[i]) - PENDEL[i][1] * s.fbV[i] + af * 0.9) * d;
        s.fb[i] = klemme(s.fb[i] + s.fbV[i] * d, -0.5, 1.35);
        b.rotation.x += s.fb[i] * g; b.rotation.z += klemme((s.yawV || 0) * (i > 1 ? 0.16 : 0.1), -0.35, 0.35) * g * (i % 2 ? 1 : 0.7);
        b.position.y -= 0.03 * g;
      });
      H.rumpf.rotation.x += (0.07 * vf - 0.16 * klemme(vv, -1, 1) + 0.025 * Math.sin(t * 17 + s.ph0)) * g; // Nase hoch beim Steigen, leicht vornüber im Gleiten
    } else { for (let i = 0; i < 4; i++) { s.fb[i] = 0; s.fbV[i] = 0; } }
  }

  // Zerrspiel: vorn tief, Po hoch, die Beine stemmen sich nach vorn
  feder(s, 'zerrH', akt === 'zerr' ? 1 : 0, dt, 8);
  if (s.zerrH > 0.01) { const g = s.zerrH, w = Math.sin(t * 9 + s.ph0); H.rumpf.rotation.x += (0.24 + w * 0.05) * g; for (const b of [vl, vr]) b.rotation.x -= 0.45 * g; for (const b of [hl, hr]) b.rotation.x -= 0.2 * g; }
  // Pfote geben: im Sitzen hebt sich eine Vorderpfote und winkt leicht
  feder(s, 'pfoteH', akt === 'pfote' && k > 0.6 ? 1 : 0, dt, 9);
  if (s.pfoteH > 0.01) { const g = s.pfoteH; vr.rotation.x -= (1.25 + Math.sin(t * 6) * 0.12) * g; vr.position.y += 0.12 * g; vr.position.z += 0.07 * g; }
  // Buddeln: Kopf tief, die Vorderpfoten scharren schnell abwechselnd
  feder(s, 'buddelH', akt === 'buddel' ? 1 : 0, dt, 9);
  if (s.buddelH > 0.6) { s.erdeT = (s.erdeT ?? 0) - dt; if (s.erdeT <= 0) { s.erdeT = 0.07 + Math.random() * 0.07; erde(H); } }
  if (s.buddelH > 0.01) { const g = s.buddelH, w = Math.sin(t * 21); H.rumpf.rotation.x += 0.2 * g; vl.rotation.x += (-0.35 + w * 0.6) * g; vr.rotation.x += (-0.35 - w * 0.6) * g; vl.position.y += Math.max(0, w) * 0.05 * g; vr.position.y += Math.max(0, -w) * 0.05 * g; }
  // Liegen auf einer Fensterkante: die Vorderpfoten hängen über den Rand
  if (akt === 'platz' && s.kante && q > 0.05) for (const b of [vl, vr]) { b.rotation.x += 1.2 * q; b.position.z += 0.2 * q; b.position.y -= 0.14 * q; }

  // Sprunghaltung: nach oben streckt sich der Hund lang (Vorderpfoten voraus nach oben, Hinterbeine drücken ab und strecken nach hinten),
  // nach unten zeigt der Vorderkörper abwärts, die Vorderpfoten greifen zum Boden, die Hinterbeine sind angezogen
  if (s.abSprung && (s.hoch <= 0 || s.griff)) { s.abSprung = false; if (!s.griff) s.landV = 3.6; }
  s.spHoch ??= 0; s.spAb ??= 0; s.spDuck ??= 0; s.spStreck ??= 0; s.spZieh ??= 0; s.spVor ??= 0; s.land ??= 0;
  const sp = s.sprung, spU = sp ? Math.min(1, sp.t / (sp.d * 1.35)) : 0;
  feder(s, 'spHoch', 0, dt, 14);
  { // Sprung in Phasen: ducken, abdrücken und strecken, in der Luft anziehen, Vorderpfoten zur Landung vor, beim Aufkommen einfedern
    const buckel = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(Math.PI * (u - a) / (b - a)));
    const p = Math.max(0, (spU - 0.22) / 0.78), auf = !!sp && sp.g1 >= sp.g0, fangAuf = s.fang && s.hoch > 0 ? 1 : 0;
    feder(s, 'spDuck', sp ? buckel(spU, 0, 0.3) : 0, dt, 22);
    feder(s, 'spStreck', e.probe === 'sprung' && nr % 2 === 0 ? 1 : auf ? buckel(p, 0, 0.6) : fangAuf && s.fall < 1 ? 1 : 0, dt, 20);
    feder(s, 'spZieh', auf ? buckel(p, 0.4, 0.92) : 0, dt, 16);
    feder(s, 'spVor', auf ? klemme((p - 0.72) / 0.28, 0, 1) * (p < 1 ? 1 : 0) : fangAuf && s.fall >= 1 ? 1 : 0, dt, 16);
    feder(s, 'land', 0, dt, 11);
    const K = s.spDuck + Math.max(0, s.land) * 0.9, S = s.spStreck, Z = s.spZieh, V = s.spVor;
    if (K > 0.01 || S > 0.01 || Z > 0.01 || V > 0.01) {
      const a = 0.1 * K - 0.62 * S - 0.12 * Z + 0.26 * V;
      mitRumpf(H, a); // Schultern und Hüften drehen mit dem Rumpf: die Beine bleiben am Körper
      H.rumpf.position.y -= 0.13 * K * (1 + H.tief); H.rumpf.rotation.x += a;
      for (const b of [vl, vr]) { b.rotation.x += 0.2 * K - 1.05 * S + 0.55 * Z - 0.75 * V; b.position.y += 0.06 * Z; b.rotation.z += (b === vl ? -1 : 1) * 0.12 * Math.max(0, s.land); }
      for (const b of [hl, hr]) { b.rotation.x += -0.45 * K + 1.05 * S - 0.7 * Z - 0.15 * V; b.position.y += 0.06 * Z; b.rotation.z += (b === hl ? -1 : 1) * 0.16 * Math.max(0, s.land); }
      s.ohrU += (S * 9 - V * 12 - Math.max(0, s.land) * 20) * dt; // die Ohren fliegen mit
    }
  }
  feder(s, 'spAb', e.probe === 'sprung' && nr % 2 === 1 ? 1 : (sp && sp.g1 < sp.g0) || s.abSprung ? 1 : 0, dt, 12);
  if (false) {
    const g = s.spHoch;
    H.rumpf.rotation.x -= 0.5 * g;
    for (const b of [vl, vr]) { b.rotation.x -= 1.0 * g; b.position.y += 0.16 * g; b.position.z += 0.1 * g; }
    for (const b of [hl, hr]) { b.rotation.x += 0.95 * g; b.position.z -= 0.05 * g; }
  }
  if (s.spAb > 0.01) {
    const g = s.spAb;
    mitRumpf(H, 0.42 * g); H.rumpf.rotation.x += 0.42 * g; // kopfüber hinunter: die Beine drehen mit dem Rumpf mit
    for (const b of [vl, vr]) b.rotation.x -= 0.55 * g;
    for (const b of [hl, hr]) b.rotation.x += 0.75 * g;
  }

  // An der Scheibe: aufgerichtet auf den Hinterbeinen, die Vorderpfoten drücken von innen gegen das Glas und tapsen abwechselnd
  const scheibeBereit = Math.abs(s.yaw) < 0.07 && Math.abs(s.yawV || 0) < 0.3 && k < 0.06;
  const steht = akt === 'scheibe' || akt === 'maenn' || akt === 'schleck';
  if (steht && !scheibeBereit && s.scheibe < 0.05 && s.aktT > 1) s.aktT = Math.max(s.aktT, 4.2); // die Zeit läuft erst, wenn er frontal steht
  feder(s, 'scheibe', steht && s.aktT > 0.6 && !s.griff && (scheibeBereit || s.scheibe > 0.05) ? 1 : 0, dt, 6);
  if (s.scheibe > 0.05) { s.yaw *= Math.exp(-dt * 12); s.yawV = 0; } // bleibt gerade zur Scheibe
  if (s.scheibe > 0.01) {
    const g = s.scheibe, w = 0.9 * g, sw2 = Math.sin(w), cw = Math.cos(w);
    H.rumpf.rotation.x -= w;
    [vl, vr].forEach((b, i) => {
      const yv = 0.02, zv = H.vz + 0.5, taps = Math.max(0, Math.sin(t * 5.5 + i * Math.PI)) * g;
      b.position.y += yv * cw + zv * sw2 - yv; b.position.z += -yv * sw2 + zv * cw - zv + 0.16 * g;
      b.rotation.x += (-1.62 + taps * 0.4) * g; b.rotation.z = (i ? 1 : -1) * 0.22 * g;
    });
  }

  // Kopf sitzt am Hals, der dem Rumpf folgt
  const a = H.rumpf.rotation.x, ny = 0.43 + 0.17 * H.hals - 0.5 * s.rueck, nz = 0.7 + H.dz + 0.03 * H.hals;
  H.kopf.position.set(0, H.rumpf.position.y + ny * Math.cos(a) - nz * Math.sin(a) - 0.12 * q, -0.5 + ny * Math.sin(a) + nz * Math.cos(a) + 0.06 * q);
  s.blickT -= dt;
  if (s.blickT <= 0) { s.blickT = 2 + Math.random() * 4; s.blickTempo = 1.2 + Math.random() * Math.random() * 9; } // mal träge, mal flink
  s.kyZ = klemme(winkel(s.kyZ), -1.25, 1.25);
  feder(s, 'ky', s.kyZ, dt, 1.5 + s.blickTempo * 1.4); feder(s, 'kp', s.kpZ, dt, 1.5 + s.blickTempo * 1.4); feder(s, 'kr', s.krZ, dt, 7);
  const gaehn = akt === 'gaehn' ? Math.sin(Math.PI * klemme(1 - s.aktT / s.aktD, 0, 1)) : 0;
  const auf = Math.max(s.bell > 0 ? (H.bellA && H.bellH ? bellAuf(H) : Math.max(0, Math.sin(s.bell * 19))) : 0, gaehn * 1.25, akt === 'friss' || akt === 'nag' ? Math.max(0, Math.sin(t * 11)) * 0.5 : 0); // Maul auf beim Bellen und Gähnen
  H.kinn.position.y = -0.28 - 0.075 * auf;
  H.maul.visible = auf > 0.05; H.maul.scale.y = 0.02 + 0.06 * auf;
  if (H.maulDing) H.maulDing.visible = !s.traegt && !s.spiel && auf < 0.25 && !['friss', 'trink', 'nag', 'schleck', 'gaehn'].includes(akt);
  if (H.helmGlanz) { // Lichtreflex auf dem Visier: steht fest zum Betrachter (schräg vorn), solange er auf dem Glas Platz hat
    H.kc.updateWorldMatrix(true, false); _f.set(0, 0, 1).transformDirection(H.kc.matrixWorld);
    H.helmGlanz.rotation.y = klemme(0.55 - Math.atan2(_f.x, _f.z), -0.85, 0.85) - 0.55;
  }
  if (H.zipfel || H.quaste || H.umhang) { // Mützenzipfel und Quaste: federn Kopfdrehung, Schritt und Sprung nach, jedes Glied etwas später als das vorige
    const an = (s.ohrW || 0) * 0.9 + Math.sin(s.phase * 2) * 0.16 * s.gang - klemme((s.hochV || 0) * 0.12, -0.5, 0.5) + Math.sin(t * 1.4 + s.ph0) * 0.035;
    s.hochV = zu(s.hochV || 0, (s.hoch - (s.hochAlt || 0)) / Math.max(dt, 0.001), dt, 12); s.hochAlt = s.hoch;
    if (!(Math.abs(s.zip1) < 9)) s.zip1 = s.zip2 = s.zip3 = 0; feder(s, 'zip1', an, dt, 14); feder(s, 'zip2', s.zip1, dt, 10); feder(s, 'zip3', s.zip2, dt, 8);
    if (H.zipfel) { H.zipfel[0].rotation.z = s.zip1 * 0.3; H.zipfel[1].rotation.z = s.zip2 * 0.5; H.zipfel[2].rotation.z = s.zip3 * 0.7; H.zipfel[0].rotation.x = s.zip2 * 0.25; }
    if (H.quaste) { H.quaste.rotation.z = s.zip2 * 0.5; H.quaste.rotation.x = s.zip3 * 0.6; }
    if (H.umhang) { // Umhang: hebt sich beim Laufen und im Sprung hinten an, flattert und schwingt bei Drehungen zur Seite
      s.wehen = zu(s.wehen || 0, s.gang * 0.2 + (s.flug ? 0.3 : 0) + klemme(Math.abs(s.hochV || 0) * 0.06, 0, 0.3), dt, 5);
      H.umhang.rotation.x = s.wehen * (1 + 0.25 * Math.sin(t * 11 + s.ph0)) + 0.012 * Math.sin(t * 1.9 + s.ph0); H.umhang.rotation.y = -s.zip2 * 0.22; H.umhang.rotation.z = s.zip3 * 0.1;
    }
  }
  if (H.schalEnden) for (const [i, E] of H.schalEnden.entries()) E.rotation.z = E.userData.rz + Math.sin(s.phase + i) * 0.35 * s.gang + (s.ohrW || 0) * 0.5; // Schalenden schwingen beim Laufen
  const schHuell = akt === 'schuettel' ? Math.sin(Math.PI * klemme(1 - s.aktT / (s.aktD || 1), 0, 1)) : 0; // schwillt an, klingt aus
  const schuettel = schHuell * Math.sin(t * 24), schV = schHuell * Math.cos(t * 24) * 24 * 0.55;
  H.kopf.rotation.set(s.kp + Math.sin(s.phase * 2) * 0.03 * s.gang - 0.16 * auf + bassNick() * 0.14 * (e.nick ? e.nick.staerke : 1) * s.musik, klemme(s.ky + (s.musikDreh || 0), -1.35, 1.35), s.kr + (s.musikDreh || 0) * 0.25 + schuettel * 0.55 + s.tr[3] * s.trag * 0.7 - s.rueckSeite * 0.9 * s.rueck);
  // Augen: Pupillen wandern mit, Blinzeln
  s.blinz -= dt;
  s.kuller = zu(s.kuller, q > 0.3 ? 0 : (s.kullerZ || (s.wedel > 1.3 && s.freude > 0.6) || s.kraul > 0 || s.treff > 0 || s.griff || akt === 'schau' || akt === 'schiel') ? 1 : 0, dt, 6);
  s.schiel = zu(s.schiel, akt === 'schiel' ? 1 : 0, dt, 5);
  const ku = s.kuller;
  const lid = (q > 0.3 && akt !== 'platz') || gaehn > 0.35 || (akt === 'nies' && s.aktT < 0.55) ? 0.07 : s.kraul > 0.25 ? 0.1 : s.blinz < (s.blinzD || 0.2) ? 0.06 : 1;
  if (s.lid === undefined) s.lid = 1;
  feder(s, 'lid', lid, dt, s.blinz < (s.blinzD || 0.2) + 0.8 ? s.blinzW || 9 : 12); // Lider schließen und öffnen weich und ohne Ruck
  if (e.probe === 'lid') s.lid = [1, 0.6, 0.35, 0.06][hunde.indexOf(H) % 4];
  if (s.blinz < 0) { s.blinzW = 6.5 + Math.random() * 4.5; s.blinzD = 3.4 / s.blinzW + 0.05 + Math.random() * 0.1; s.blinz = (Math.random() < 0.15 ? 0.45 : 1.8 + Math.random() * 4.5) + s.blinzD; } // jedes Blinzeln mit eigenem Tempo, manchmal doppelt
  // Zwinkern: schaut der Hund her, kneift er ab und zu ein Auge zu
  s.zwink = Math.max(0, (s.zwink || 0) - dt);
  if (s.guckt && q < 0.3 && !(s.zwink > 0) && !(s.kraul > 0.25) && Math.random() < dt * 0.14) { s.zwink = 0.9; s.zwinkI = Math.random() < 0.5 ? 0 : 1; }
  s.zwinkL = zu(s.zwinkL ?? 1, s.zwink > 0.4 ? 0.06 : 1, dt, 8);
  H.kc.updateWorldMatrix(true, false); _f.set(0, 0, 1).transformDirection(H.kc.matrixWorld);
  const glX = klemme(-Math.atan2(_f.x, _f.z) * 0.035, -0.035, 0.035), glY = klemme(_f.y * 0.05, -0.02, 0.02);
  s.glBlitz = zu(s.glBlitz || 0, s.lid < 0.4 ? 1 : 0, dt, s.lid < 0.4 ? 30 : 3); // nach dem Blinzeln kurz größer
  for (let i = 0; i < 2; i++) {
    const offen = klemme(i === s.zwinkI ? Math.min(s.lid, s.zwinkL) : s.lid, 0.05, 1.05), au = H.augen[i];
    au.updateWorldMatrix(true, false);
    _v.set(0, -0.15 + 0.33 * offen, 0).applyMatrix4(au.matrixWorld); _f.set(0, -1, 0).transformDirection(au.matrixWorld);
    H.lidE[i].setFromNormalAndCoplanarPoint(_f, _v); H.lider[i].visible = offen < 0.97;
    const kneif = s.kraul > 0.25 && q < 0.3 && offen < 0.3;
    H.boegen[i].visible = kneif; H.augen[i].visible = !kneif;
    H.blicke[i].position.set(klemme(s.kyZ * 0.05, -0.045, 0.045) * (1 - 0.7 * ku) * (1 - s.schiel) + (i ? -0.05 : 0.05) * s.schiel, klemme(-s.kpZ * 0.06, -0.035, 0.035) * (1 - 0.7 * ku), 0);
    if (H.propeller && i === 0) H.propeller.rotation.y = t * (3 + 14 * Math.min(1, s.gang + s.freude));
    H.pupillen[i].scale.set(0.108 * (1 + 0.16 * ku), 0.124 * (1 + 0.13 * ku), 0.045);
    { const gk = (0.7 + 0.42 * ku) * (1 + 0.05 * Math.sin(t * 2.6 + s.ph0 + i) + 0.22 * s.glBlitz + 0.12 * Math.min(1, s.freude)); H.glanz[i].scale.set(gk, gk, 1); H.glanz[i].position.set(glX + 0.004 * Math.sin(t * 1.7 + s.ph0), glY + 0.003 * Math.cos(t * 2.1 + s.ph0), 0); } // nur in der Fläche: die Glanzpunkte bleiben vor der Pupille
  }
  // Freude: Rute, Zunge, Ohren
  s.musik = zu(s.musik, H.c.musik !== false && bassDa() && q < 0.3 && akt !== 'friss' && akt !== 'trink' && !s.griff ? 1 : 0, dt, akt === 'friss' || akt === 'trink' ? 6 : 1.5); // im Schlaf, beim Fressen und Trinken nickt niemand
  // zur Musik dreht sich der Kopf alle zwei Schläge auf die andere Seite, jeder Hund beginnt auf seiner eigenen
  s.musikDreh = zu(s.musikDreh || 0, s.musik > 0.5 ? (Math.floor((desk.pulsZ || 0) / 2) % 2 ? 1 : -1) * (Math.sin(s.ph0) > 0 ? 1 : -1) * 0.3 * (e.nick ? e.nick.staerke : 1) : 0, dt, 5);
  s.freude = zu(s.freude, q > 0.3 ? 0 : (s.guckt || s.treff > 0 || s.kraul > 0 || s.musik > 0.5) ? 1 : 0.25, dt, 3);
  // Wedeln: mal gemächlich, mal aufgeregt schnell – das Tempo wechselt alle paar Sekunden weich
  s.wedelT -= dt;
  if (s.wedelT <= 0) { s.wedelT = 2.5 + Math.random() * 5; s.wedelZ = Math.random() < 0.35 ? 1.5 + Math.random() * 0.5 : 0.4 + Math.random() * 0.7; }
  if (s.kraul > 0 || s.musik > 0.5) s.wedelZ = Math.max(s.wedelZ, 1.5);
  s.wedel = zu(s.wedel, s.wedelZ, dt, 1.6);
  s.wedelPh += dt * s.wedel * (H.c.rute === 'ringel' ? 13 : H.c.rute === 'stummel' ? 17 : 11);
  if (H.c.rute === 'ringel') H.rute.rotation.z = Math.sin(s.wedelPh) * 0.3 * s.freude;
  else H.rute.rotation.y = Math.sin(s.wedelPh) * 0.7 * s.freude;
  const hechel = q < 0.3 && s.bell <= 0 && (s.guckt || k > 0.5 || s.kraul > 0 || s.sabber > 0 || akt === 'trink' || desk.last > 0.8 || (sommer() && Math.sin(t * 0.21 + s.ph0) > -0.2)) ? 1 : 0;
  const leckt = akt === 'schleck' && s.scheibe > 0.85; // leckt die Scheibe ab: lange Zunge, die auf und ab fährt
  const raus = leckt ? Math.max(0, Math.sin(t * 5.2 + s.ph0)) : 0; s.zungeRaus = raus; H.zungeZ ??= H.zunge.position.z;
  H.zunge.scale.y = zu(H.zunge.scale.y, leckt ? 0.012 + 0.03 * raus : hechel ? 0.03 : 0.001, dt, leckt ? 22 : 8);
  H.zunge.scale.x = zu(H.zunge.scale.x, leckt ? 0.085 : 0.065, dt, 10); H.zunge.scale.z = zu(H.zunge.scale.z, 0.085 + 0.1 * raus, dt, 22);
  H.zunge.position.z = H.zungeZ + 0.02 * raus;
  // Leckgeräusch, solange die Zunge an der Scheibe ist (Lautstärke wie beim Bellen, aus bei „stumm“)
  if (leckt && !H.leckA && (Number(e.laut) || 0) > 0) { const a = H.leckA = new Audio('ton/leck.mp3'); a.loop = true; a.volume = Math.min(1, (Number(e.laut) || 0) * 0.8); a.play().catch(() => { if (H.leckA === a) H.leckA = null; }); }
  else if (!leckt && H.leckA) { try { H.leckA.pause(); } catch { /* schon zu Ende */ } H.leckA = null; }
  H.zunge.visible = H.zunge.scale.y > 0.004;
  H.zunge.position.y = -0.3 - Math.abs(Math.sin(t * 9)) * 0.012 * hechel * (leckt ? 0 : 1) - 0.085 * raus;
  s.hop = 0; // Gregor: die Hunde sollen zwischendurch nicht hüpfen
  const dreh = klemme((s.yaw + s.ky - s.ohrAlt) / Math.max(dt, 0.001), -8, 8), nick = klemme((s.kp - s.ohrAltP) / Math.max(dt, 0.001), -8, 8);
  s.ohrAlt = s.yaw + s.ky; s.ohrAltP = s.kp;
  s.ohrV += (-95 * s.ohrW - 8 * s.ohrV - dreh * 7 - axT * 0.25 - schV * 7) * dt; s.ohrW = klemme(s.ohrW + s.ohrV * dt, -1.1, 1.1);
  s.ohrU += (-95 * s.ohrX - 8 * s.ohrU + nick * 7 + Math.cos(s.phase * 2) * s.gang * 22) * dt; s.ohrX = klemme(s.ohrX + s.ohrU * dt, -0.7, 0.7);
  for (let i = 0; i < 2; i++) {
    const o = H.ohren[i], sgn = i ? 1 : -1;
    const art = o.userData.art, steht = art === 'steh' || art === 'halb';
    if (o.userData.innen) o.userData.innen.visible = Math.cos(s.yaw) > -0.25; // von hinten ist das rosa Ohrinnere nicht zu sehen
    if (o.userData.fest) { o.rotation.z = o.userData.rz; o.rotation.x = o.userData.rx || 0; continue; } // im Helm ist kein Platz zum Schwingen
    const weich = (art === 'schlapp' ? 1 : art === 'haeng' ? 0.75 : art === 'halb' ? 0.45 : 0.32) * H.schwung; // wie stark das Ohr nachschwingt
    o.rotation.z = o.userData.rz + (steht ? sgn * (0.12 * (s.guckt ? 1 : 0) + 0.25 * q) : 0) + s.ohrW * weich + (steht ? 0 : sgn * Math.abs(s.ohrX) * weich * 0.5) + sgn * schHuell * (steht ? 0.12 : 0.5) * Math.min(1.5, H.schwung + 0.3);
    o.rotation.x = (o.userData.rx || 0) + s.ohrX * weich * (steht ? 0.6 : 1);
  }
  // Hüpfer und Position
  const hopY = 0;
  if (Math.abs(s.yaw) > Math.PI) { const neu = winkel(s.yaw); s.ohrAlt += neu - s.yaw; s.yaw = neu; } // Winkel im Rahmen halten
  { const d = Math.min(dt, 0.1), w = s.laeuft ? 7.5 : 4.2, x = -winkel(s.yawZ - s.yaw), v = s.yawV || 0, e2 = Math.exp(-w * d), c = v + w * x; s.yaw += (x + c * d) * e2 - x; s.yawV = (v - w * c * d) * e2; } // Drehen: sanft an, sanft aus
  const rang = H.rang === undefined ? nr : H.rang, z = -s.g * 0.4 - rang * ABSTAND;
  if (s.flug && (s.griff || s.schlafZ || !H.fluegel)) s.flug = null; // gepackt: der Flug endet, losgelassen fällt der Hund wie sonst
  if (s.flatterT > 0) s.flatterT -= dt;
  if (s.flug) {
    const f = s.flug, rand = welt.breite / 2 - 1, decke = Math.max(0.3, innerHeight / e.groesse - s.g - s.grund - 2.3 * H.gr);
    f.t += dt; s.fall = 0; s.laeuft = false; s.sitzZ = 0; s.timer = Math.max(s.timer, 1.5);
    if (f.t < 0.9) s.hoch = 0.001; // flattert erst am Boden
    else if (f.t < f.dauer) { // steigt auf, schwebt mit leichtem Auf und Ab, fliegt hin und her
      s.hoch = Math.max(0.001, zu(s.hoch, Math.min(decke, f.h) + 0.1 * Math.sin(f.t * 2.4), dt, 1.3));
      f.v = zu(f.v, f.vx, dt, 1.5); s.x += f.v * dt;
      if (Math.abs(s.x) > rand) { s.x = klemme(s.x, -rand, rand); f.vx = -f.vx; }
      else if (f.t > f.wende) { f.wende = f.t + 2.5 + Math.random() * 3; if (Math.random() < 0.5) f.vx = -f.vx; if (H.jet && Math.random() < 0.6) f.h = jetHoehe(); } // mit Jetpack wechselt auch die Höhe
      s.yawZ = klemme(f.v * (H.jet ? 0.45 : 1.1), -1.15, 1.15);
    } else { // Landung: gleitet langsam hinunter
      f.v = zu(f.v, 0, dt, 2); s.x += f.v * dt; s.x = klemme(s.x, -rand, rand); s.yawZ = klemme(f.v * (H.jet ? 0.45 : 1.1), -1.15, 1.15);
      s.hoch -= Math.min(0.9, 0.35 + s.hoch) * dt;
      if (s.hoch <= 0.02) { s.hoch = 0; s.flug = null; s.flatterT = 0.7; s.hop = 0.35; s.wedelZ = 2; s.wedelT = 3; s.timer = 2.5; s.yawZ = 0; }
    }
    s.zx = s.x;
  }
  { // Flügelschlag: kräftig im Flug, kurz beim Flattern
    const an = s.flug ? 1 : s.flatterT > 0 ? 0.7 : 0; H.flat = zu(H.flat || 0, an, dt, 6);
    // „reise“: die Webfassung schickt den Hund im Flug an einen Ort – dann brennen die Düsen ebenfalls
    if (H.jet) for (const [i, F] of H.jet.entries()) { F.visible = !!s.flug || !!s.reise; const schub = s.reise || (s.flug && s.flug.t > 0.9 && s.flug.t < s.flug.dauer) ? 1 : 0.45; F.rotation.x = -0.62 * s.trag; F.scale.set(1.5, 1.5, 1.35 * schub * (0.8 + 0.3 * Math.sin(t * 41 + i * 2) + 0.12 * Math.sin(t * 67 + i))); }
    if (H.jet && s.flug && s.flug.t > 0.9) { // Düsenstrahl: Feuer und Dampf schießen kräftig nach unten
      s.jetT = (s.jetT || 0) - dt;
      if (s.jetT <= 0) {
        s.jetT = 0.028; H.root.updateMatrixWorld(true);
        for (const F of H.jet) { F.getWorldPosition(_v).project(kamera); strahl((_v.x * 0.5 + 0.5) * innerWidth, (1 - (_v.y * 0.5 + 0.5)) * innerHeight, H.root.rotation.z, H.gr, s.flug.t < s.flug.dauer ? 1 : 0.55); }
      }
    }
    if (H.fluegel) for (const F of H.fluegel) {
      const ph = t * (s.flug ? 17 : 21) + s.ph0;
      if (F.falter) { F.gel.rotation.z = -F.sx * (0.3 + H.flat * 0.55 * (1 + Math.sin(ph * 0.55))) - F.sx * 0.12 * Math.sin(t * 1.7 + s.ph0); continue; } // in Ruhe leicht geöffnet und sacht fächelnd, im Flug weit auf und zu
      if (!F.vogel) { F.g.rotation.z = F.rz + F.sx * H.flat * (0.15 - F.weit * Math.sin(ph)); continue; }
      // Vogelschlag: der Abschlag ist schneller als der Aufschlag, die Hand läuft dem Arm nach und knickt beim Aufschlag ein,
      // die Fläche stellt sich beim Abschlag flach und beim Aufschlag schräg
      const schlag = Math.sin(ph + 0.45 * Math.cos(ph)), nach = Math.sin(ph - 0.9);
      F.g.rotation.z = F.rz + F.sx * H.flat * (0.2 - F.weit * 1.15 * schlag);
      F.hand.rotation.z = F.sx * (-0.55 * (1 - H.flat) - H.flat * (0.1 + 0.5 * nach)); // in Ruhe angelegt
      F.g.rotation.x = F.rx + H.flat * 0.3 * Math.cos(ph);
    }
  }
  // Loslassen: fallen lassen, unten kurz hüpfen
  if (!s.griff && s.hoch > 0 && !s.flug) {
    s.fall += 9 * dt; s.hoch = Math.max(0, s.hoch - s.fall * dt);
    const decke = Math.max(0, innerHeight / e.groesse - s.g - s.grund - 2.1 * H.gr);
    if (s.hoch > decke) { s.hoch = decke; s.fall = Math.abs(s.fall) * 0.4; } // stößt oben an
    if (s.hoch === 0) {
      if (s.fall > 5) { s.hoch = 0.001; s.fall = -s.fall * 0.25; } // harter Aufprall: federt einmal kurz nach
      else { s.fall = 0; s.hop = 0.35; s.guckt = true; s.kullerZ = 1; s.timer = 2.5; s.landV = Math.max(s.landV || 0, 3); }
    }
  }
  if (!s.griff && (s.wurfX || s.wurfG)) { // Schwung nach dem Loslassen: fliegt weiter, prallt am Rand ab, rutscht am Boden aus
    const rand = welt.breite / 2 - 0.8;
    s.x += (s.wurfX || 0) * dt;
    if (Math.abs(s.x) > rand) { s.x = klemme(s.x, -rand, rand); s.wurfX = -s.wurfX * 0.45; }
    if (s.wurfG) { s.g = klemme(s.g + s.wurfG * dt, 0, welt.hoehe); s.wurfG *= Math.exp(-4 * dt); if (Math.abs(s.wurfG) < 0.08) s.wurfG = 0; s.zg = s.g; }
    if (s.hoch === 0) s.wurfX = (s.wurfX || 0) * Math.exp(-(welt.frei ? 4 : 5.5) * dt);
    if (Math.abs(s.wurfX || 0) < 0.08) s.wurfX = 0;
    s.zx = s.x; s.laeuft = false;
    if (s.wurfX) s.yawZ = klemme(s.wurfX * 0.25, -1.1, 1.1);
  }
  s.grund = zu(s.grund, grundBei(s.x), dt, 9); // Stufe zwischen zwei Bildschirmen
  const tief = s.grund + s.hoch - rang * ABSTAND * Math.tan(NEIGUNG); // gleicht die Kameraneigung für die hinteren Hunde aus
  H.root.position.set(s.x, s.g + tief + hopY + Math.abs(Math.sin(s.phase)) * 0.035 * s.gang * H.schwung, z);
  const hebt = 0; // so viel hängt unten heraus – der Griff sitzt entsprechend höher
  s.jetR = zu(s.jetR || 0, H.jet && s.flug && s.flug.t > 0.9 ? klemme(-s.flug.v * 0.3, -0.6, 0.6) : 0, dt, 3.5); // Jetpack: neigt sich in die Flugrichtung
  const wk = s.tr[0] * s.trag * 0.6 + s.jetR; // der ganze Hund pendelt um den Griff oben am Nacken
  H.root.rotation.y = s.yaw; H.root.rotation.z = schHuell * Math.sin(t * 24 - 1.1) * 0.06 + wk + Math.sin(s.phase) * 0.075 * s.gang * (H.welpe || 0); // Welpen tapsen
  H.root.position.x += Math.sin(wk) * 1.3 * H.gr; H.root.position.y += (1 - Math.cos(wk)) * 1.3 * H.gr + hebt;
  // freudiges Tapsen: schaut der Hund erwartungsvoll her, trippeln die Vorderpfoten abwechselnd
  s.taps = zu(s.taps || 0, s.guckt && s.freude > 0.8 && !s.laeuft && !akt && s.sitz < 0.1 && s.schlaf < 0.1 && !s.griff && s.hoch === 0 ? 1 : 0, dt, 4);
  if (s.taps > 0.02) { const w = t * 13 + s.ph0; vl.rotation.x -= Math.max(0, Math.sin(w)) * 0.22 * s.taps; vr.rotation.x -= Math.max(0, -Math.sin(w)) * 0.22 * s.taps; vl.position.y += Math.max(0, Math.sin(w)) * 0.03 * s.taps; vr.position.y += Math.max(0, -Math.sin(w)) * 0.03 * s.taps; }
  // Kunststücke
  H.root.rotation.order = 'YXZ'; H.root.rotation.x = 0;
  if (H.brett) H.brett.visible = akt === 'skate'; if (H.springseil) H.springseil.visible = akt === 'seil';
  if (akt === 'tanz' || akt === 'salto' || akt === 'skate' || akt === 'seil') {
    s.kunstT = (s.kunstT || 0) + dt; const kt = s.kunstT, u = klemme(1 - s.aktT / (s.aktD || 1), 0, 1), ein = Math.min(1, kt * 3, s.aktT * 3);
    if (akt === 'tanz') { // wiegt sich im Takt, hüpft leicht, dreht sich hin und her, die Vorderpfoten tippen abwechselnd
      const w = kt * 7.5;
      H.root.position.y += Math.abs(Math.sin(w)) * 0.07 * ein * H.gr; H.root.rotation.z += Math.sin(w) * 0.14 * ein;
      s.yawZ = Math.sin(kt * 1.7) * 1.0;
      vl.rotation.x -= Math.max(0, Math.sin(w)) * 0.7 * ein; vr.rotation.x -= Math.max(0, -Math.sin(w)) * 0.7 * ein;
      hl.rotation.z = Math.sin(w) * 0.12 * ein; hr.rotation.z = Math.sin(w) * 0.12 * ein;
    } else if (akt === 'salto') { // duckt sich, springt ab und dreht sich rückwärts einmal um die Körpermitte
      const f = klemme((u - 0.18) / 0.64, 0, 1), dr = -Math.PI * 2 * f * f * (3 - 2 * f), mitte = 0.48 * H.gr;
      const duck = (u < 0.18 ? Math.sin(Math.PI * u / 0.18) : u > 0.82 ? Math.sin(Math.PI * (u - 0.82) / 0.18) : 0) * 0.09 * H.gr;
      H.root.rotation.x = dr;
      H.root.position.y += Math.sin(Math.PI * f) * 1.15 * H.gr + mitte * (1 - Math.cos(dr)) - duck;
      H.root.position.x -= mitte * Math.sin(dr) * Math.sin(s.yaw); H.root.position.z -= mitte * Math.sin(dr) * Math.cos(s.yaw);
      for (const b of [vl, vr, hl, hr]) b.rotation.x += Math.sin(Math.PI * f) * 0.5;
    } else if (akt === 'skate') { // steht auf dem Brett und rollt los
      if (!H.brett) {
        const g = H.brett = new Group(); H.root.add(g);
        const deck = new MeshStandardMaterial({ color: 0x3fae5a, roughness: 0.6 }), rolle = new MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }), achse = new MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.35, metalness: 0.7 });
        const l = H.lang * 0.95 + 0.25, zm = (H.vz + H.hz) / 2;
        glatt(g, geoKugel, deck, [0, -0.045, zm], [0.3, 0.028, l]);
        for (const z of [-1, 1]) { glatt(g, new BoxGeometry(1, 1, 1), achse, [0, -0.075, zm + z * l * 0.6], [0.5, 0.025, 0.05]); for (const sx of [-1, 1]) glatt(g, new CylinderGeometry(0.055, 0.055, 0.06, 16), rolle, [sx * 0.24, -0.085, zm + z * l * 0.6], [1, 1, 1], [0, 0, Math.PI / 2]); }
      }
      const rand = welt.breite / 2 - 1.2, v = 2.6 * Math.min(1, kt * 1.5, s.aktT * 1.5);
      s.yawZ = s.skDir * 0.5; s.skYaw = zu(kt < 0.05 ? s.yaw : s.skYaw ?? s.yaw, s.skDir * 1.35 * Math.min(1, s.aktT * 2), dt, 5); H.root.rotation.y = s.skYaw; if ((s.x > rand && s.skDir > 0) || (s.x < -rand && s.skDir < 0)) s.skDir = -s.skDir;
      if (Math.abs(s.skYaw) > 0.9) { s.x += Math.sign(s.skYaw) * v * dt; s.zx = s.x; }
      H.root.position.y += 0.14 * H.gr + Math.sin(kt * 9) * 0.006; H.root.rotation.z += Math.sin(kt * 2.3) * 0.04;
      for (const b of [vl, vr]) b.rotation.x -= 0.12; for (const b of [hl, hr]) b.rotation.x += 0.12;
    } else { // Seilspringen: das Seil schwingt über den Kopf und unter den Pfoten durch
      if (!H.springseil) {
        const g = H.springseil = new Group(); g.position.set(0, 0.5, (H.vz + H.hz) / 2); H.root.add(g);
        const sm = new MeshStandardMaterial({ color: 0xe8508a, roughness: 0.7 }), gm = new MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5 });
        glatt(g, new TorusGeometry(1, 0.016, 6, 40, Math.PI), sm, [0, 0, 0], [0.95, 1.0, 1]);
        for (const sx of [-1, 1]) glatt(g, geoKapsel, gm, [sx * 0.95, 0, 0], [0.03, 0.07, 0.03], [0, 0, Math.PI / 2]);
      }
      const w = kt * 7; s.yawZ = 0;
      H.springseil.rotation.x = w * ein; H.springseil.scale.setScalar(Math.max(0.7, H.lang * 0.75 + 0.35));
      H.root.position.y += Math.max(0, -Math.cos(w)) ** 0.7 * 0.3 * ein * H.gr;
      for (const b of [vl, vr, hl, hr]) b.rotation.x += Math.max(0, -Math.cos(w)) * 0.3 * ein;
    }
  }
  if (s.schwindel > 0 || H.voegel) schwindel(H, dt);
  if (s.rueck > 0.01) {
    const weich = s.rueck * s.rueck * (3 - 2 * s.rueck), a = Math.PI * weich * s.rueckSeite, c = 0.42 + H.tief;
    H.root.rotation.z += a + Math.sin(t * 5 + s.ph0) * 0.09 * weich; // wälzt sich wohlig hin und her
    H.root.position.y += (c + (0.56 - c) * weich) - Math.cos(a) * c;
  }
  if (s.rueck > 0.01) {
    H.root.updateMatrixWorld(true);
    const R = BAU[H.c.rasse] || BAU.mops, cn = Math.cos(NEIGUNG), sn = Math.sin(NEIGUNG);
    const bild = v => v.y * cn - v.z * sn, boden = (s.g + tief) * cn - z * sn + 0.16;
    const unten = Math.min(bild(_v.setFromMatrixPosition(H.kopf.matrixWorld)) - Math.max(R.kh, R.kw) - 0.1, bild(_v.setFromMatrixPosition(H.rumpf.matrixWorld)) - H.bh - 0.04);
    if (unten < boden) H.root.position.y += (boden - unten) / cn;
  }
  { const zs = Math.min(z - 1.6, -s.g * 0.4 - (hunde.length - 1) * ABSTAND - 1); H.schatten.position.set(s.x, s.g + tief - s.hoch + 0.02 - (z - 1.6 - zs) * Math.tan(NEIGUNG), zs); } // Schatten liegen hinter allen Hunden, nie auf einem anderen Hund
  H.schatten.material.opacity = Math.max(0.15, 0.55 - hopY - s.hoch * 0.25);
  // Wer quer über den Desktop läuft, hinterlässt eine Spur, die bald verblasst
  if ((welt.frei || e.probe === 'spur') && s.laeuft && !s.kante && !s.sprung && s.hoch <= 0 && !s.griff) {
    // Je Bein: solange die Pfote steht, wird ihr Ort gemerkt; hebt sie ab, bleibt genau dort ein Abdruck (Zehen in Laufrichtung)
    const dx = s.x - (s.spurX ?? s.x), dg = s.g - (s.spurG ?? s.g); s.spurX = s.x; s.spurG = s.g;
    if (Math.hypot(dx, dg) > 1e-4) s.spurW = Math.atan2(dx, dg) * 180 / Math.PI;
    s.spur ??= [0, 1, 2, 3].map(() => ({ unten: 9, auf: false, da: false, x: 0, y: 0 }));
    H.beine.forEach((bein, i) => {
      const m = s.spur[i];
      _v.set(0, -0.47 - H.tief, 0.04).applyMatrix4(bein.matrixWorld);
      const h = _v.y - H.root.position.y;
      m.unten = Math.min(m.unten + dt * 0.05, h);
      const auf = h > m.unten + 0.03;
      if (!auf) { _v.project(kamera); m.x = (_v.x * 0.5 + 0.5) * innerWidth; m.y = (1 - (_v.y * 0.5 + 0.5)) * innerHeight; m.da = true; }
      else if (!m.auf && m.da && s.spurW != null) abdruck(m.x, m.y, 0, 0.26 * (H.c.beinD ?? 1), s.spurW, 0.16, true);
      m.auf = auf;
    });
  } else if (s.spur) for (const m of s.spur) { m.da = false; m.auf = false; }
  // Pfotenabdrücke: immer wenn eine Pfote wieder auf dem Glas landet
  // Spucke: beim Ablecken läuft sie in Rinnsalen die Scheibe herunter
  if (s.scheibe > 0.9 && s.akt === 'schleck' && e.probe !== 'film') {
    s.spuckT = (s.spuckT ?? 0.5) - dt;
    if (s.spuckT <= 0 && (s.zungeRaus || 0) > 0.9) { // nur wenn die Zunge gerade an der Scheibe ist
      s.spuckT = 1.8 + Math.random() * 1.6;
      H.root.updateMatrixWorld(true); H.zunge.getWorldPosition(_v).project(kamera);
      spucke((_v.x * 0.5 + 0.5) * innerWidth, (1 - (_v.y * 0.5 + 0.5)) * innerHeight);
    }
  } else s.spuckT = 0.5;
  if (s.scheibe > 0.9 && (s.akt === 'scheibe' || s.akt === 'schleck')) {
    s.abdruckT -= dt;
    if (s.abdruckT <= 0 && s.abdruckN < 7) {
      s.abdruckT = 0.57; const i = s.abdruckN++ % 2;
      H.root.updateMatrixWorld(true);
      _v.set(0, -0.44 - H.tief, 0.06).applyMatrix4(H.beine[i].matrixWorld).project(kamera);
      abdruck((_v.x * 0.5 + 0.5) * innerWidth, (1 - (_v.y * 0.5 + 0.5)) * innerHeight, H.s.ph0 + s.abdruckN);
    }
  } else if (s.scheibe < 0.05) { s.abdruckN = 0; s.abdruckT = 0.25; }
  fuelle(H);
}

// Spucke auf der Scheibe: ein feuchter Schleckfleck und ein Rinnsal, das langsam nach unten läuft und dann verblasst
function spucke(x, y) {
  if (e.spuren === false) return;
  const g = e.groesse, b = Math.max(3, g * (0.05 + Math.random() * 0.035)), lang = g * (0.6 + Math.random() * 1.1), dx = (Math.random() - 0.5) * g * 0.3, dauer = 2.6 + Math.random() * 1.6;
  const fleck = document.createElement('i'), rinne = document.createElement('i');
  fleck.style.cssText = 'position:fixed;pointer-events:none;left:' + (x + dx - g * 0.21) + 'px;top:' + (y - g * 0.13) + 'px;width:' + g * 0.42 + 'px;height:' + g * 0.28 + 'px;border-radius:50%;background:radial-gradient(ellipse at 40% 35%,rgba(255,255,255,.34),rgba(190,225,250,.16) 55%,rgba(190,225,250,0) 72%);opacity:.9;transition:opacity 4s ease-in 2.5s';
  rinne.style.cssText = 'position:fixed;pointer-events:none;left:' + (x + dx - b / 2) + 'px;top:' + (y + g * 0.08) + 'px;width:' + b + 'px;height:' + b + 'px;border-radius:' + b + 'px;background:linear-gradient(rgba(215,238,255,.22),rgba(215,238,255,.6) 72%,rgba(245,252,255,.96));box-shadow:inset 0 0 0 1px rgba(110,165,210,.4);opacity:1;transition:height ' + dauer.toFixed(1) + 's cubic-bezier(.35,0,.65,1),opacity 2.5s ease-in ' + (dauer + 0.8).toFixed(1) + 's';
  document.body.append(fleck, rinne);
  requestAnimationFrame(() => requestAnimationFrame(() => { rinne.style.height = lang + 'px'; rinne.style.opacity = '0'; fleck.style.opacity = '0'; }));
  setTimeout(() => { fleck.remove(); rinne.remove(); }, (dauer + 4.5) * 1000);
}

// Ein Stoß aus der Düse: beginnt als heller Feuerkern, wird zu weißem Dampf, bläht sich auf und verweht. Liegt hinter dem Hund.
function strahl(x, y, neig, gr, stark) {
  const g = e.groesse * gr, d = document.createElement('i'), weit = g * (1.5 + Math.random() * 1.3) * stark, streu = (Math.random() - 0.5) * g * 0.5;
  d.className = 'dampf';
  d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + g * 0.2 + 'px;height:' + g * 0.2 + 'px;--dx:' + (Math.sin(neig) * weit + streu).toFixed(0) + 'px;--dy:' + (Math.cos(neig) * weit).toFixed(0) + 'px;--gr:' + (2.6 + Math.random() * 2.2).toFixed(2) + ';animation-duration:' + (0.55 + Math.random() * 0.5).toFixed(2) + 's';
  d.addEventListener('animationend', () => d.remove());
  document.body.append(d);
}

// Dunkler Pfotenabdruck auf der Scheibe, verblasst nach einigen Sekunden
function abdruck(x, y, zufall, mass = 0.36, dreh = null, deck = 0.62, hinten = false) {
  if (e.spuren === false) return;
  const gr = Math.round(e.groesse * mass), d = document.createElement('i');
  d.style.cssText = (hinten ? 'z-index:-1;' : '') + 'position:fixed;pointer-events:none;left:' + (x - gr / 2 + (dreh == null ? Math.sin(zufall * 7) * gr * 0.12 : 0)) + 'px;top:' + (y - gr / 2 + (dreh == null ? Math.cos(zufall * 5) * gr * 0.12 : 0)) + 'px;width:' + gr + 'px;height:' + gr + 'px;opacity:' + deck + ';filter:blur(' + (gr / 60).toFixed(1) + 'px);transform:rotate(' + ((dreh ?? 0) + Math.sin(zufall * 3) * (dreh == null ? 16 : 4)).toFixed(0) + 'deg);transition:opacity 5s ease-in 5s';
  d.innerHTML = '<svg viewBox="0 0 100 100" width="100%" height="100%"><g fill="#2b2420"><ellipse cx="50" cy="66" rx="25" ry="20"/><ellipse cx="20" cy="40" rx="10" ry="13" transform="rotate(-22 20 40)"/><ellipse cx="39" cy="23" rx="10" ry="14" transform="rotate(-8 39 23)"/><ellipse cx="61" cy="23" rx="10" ry="14" transform="rotate(8 61 23)"/><ellipse cx="80" cy="40" rx="10" ry="13" transform="rotate(22 80 40)"/></g></svg>';
  document.body.append(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = '0'; }));
  setTimeout(() => d.remove(), 10500);
}

function pause(H) {
  const s = H.s;
  lassFallen(H);
  s.laeuft = false; s.tempo = 1; s.bell = 0; s.sabber = 0; s.spiel = null; s.akt = ''; s.aktT = 0;
  s.sitzZ = Math.random() < 0.4 ? 1 : 0;
  s.timer = 2.5 + Math.random() * 4;
  s.guckt = e.mausLust !== 'aus' && Math.random() < (e.mausLust === 'viel' ? 0.85 : 0.6); // „hin und wieder“ dem Mauspfeil nachschauen
  s.krZ = s.guckt && Math.random() < 0.55 ? (Math.random() < 0.5 ? 0.26 : -0.26) : 0;
  if (s.guckt) s.hop = 0.35;
  s.kullerZ = s.guckt && Math.random() < 0.45 ? 1 : 0;
  // ab und zu bellen oder sabbern
  // mit Flügeln: ab und zu flattern, manchmal fliegen
  if (H.fluegel && !s.traegt && Math.random() < 0.3) { s.sitzZ = 0; if (Math.random() < 0.5) fliege(H); else { s.flatterT = 1.2 + Math.random() * 1.2; s.timer = Math.max(s.timer, 2.2); } return; }
  // wie oft der Hund von sich aus bellt, ist je Hund einstellbar (0 = nie, 1 = wie bisher, 3 = sehr oft)
  const lust = H.c.bellLust ?? 1;
  if (lust > 1 && Math.random() < 0.13 * (lust - 1)) { belle(H); return; }
  let wurf = Math.random();
  // im Werbefilm weder sabbern noch pinkeln
  if (e.probe === 'film' && ((wurf >= 0.09 && wurf < 0.18) || (wurf >= 0.61 && wurf < 0.67))) wurf = 0.3;
  if (wurf < 0.09) { if (Math.random() < lust) belle(H); }
  else if (wurf < 0.18) { s.sabber = 3.5 + Math.random() * 2.5; s.tropf = 0.8; s.sitzZ = 1; s.timer = Math.max(s.timer, s.sabber); }
  else if (wurf < 0.27) { tu(H, 'kratz', 2.8); s.sitzZ = 1; }
  else if (wurf < 0.36) tu(H, 'schau', 3.2);     // schaut geradeaus aus dem Bildschirm heraus
  else if (wurf < 0.43) tu(H, 'schiel', 2.6);
  else if (wurf < 0.48) { tu(H, 'dreh', 2.4); s.sitzZ = 0; } // jagt die eigene Rute
  else if (wurf < 0.54) { tu(H, 'schuettel', 1.3); s.sitzZ = 0; }
  else if (wurf < 0.61) tu(H, 'gaehn', 2.2);
  else if (wurf < 0.67) { tu(H, 'pinkel', 3.4); s.sitzZ = 0; s.seite = Math.random() < 0.5 ? 1 : -1; s.tropf = 0.9; s.pfuetze = false; }
  else if (wurf < 0.76) { if (Math.random() < 0.55) tu(H, 'schleck', 6.5); else tu(H, 'scheibe', 5); s.sitzZ = 0; } // Männchen an der Scheibe, oft mit Ablecken
  else if (wurf < 0.8) { tu(H, 'nies', 1.2); }
  else if (wurf < 0.93) { tu(H, 'buddel', 3); s.sitzZ = 0; } // richtet sich auf und stützt die Pfoten an die Scheibe
}
// Hunde mit Flügeln heben ab und drehen eine Runde
// Hochgeworfen: wer Flügel oder ein Jetpack trägt, fängt sich in der Luft und fliegt von dort weiter
// Schwindel nach dem Schütteln: der Kopf eiert, der Hund torkelt auf der Stelle, drei gelbe Vögel kreisen über ihm
function schwindel(H, dt) {
  const s = H.s, nun = performance.now() / 1000;
  if (s.schwindel > 0 && !H.voegel) {
    const g = H.voegel = new Group(), gelb = new MeshStandardMaterial({ color: 0xffd633, roughness: 0.6 }), orange = new MeshStandardMaterial({ color: 0xf28a1e, roughness: 0.6 }), schwarz = new MeshStandardMaterial({ color: 0x1b1b20, roughness: 0.5 });
    g.position.set(0, (BAU[H.c.rasse] || BAU.mops).kh + 0.3, 0); g.userData.teile = [];
    for (let i = 0; i < 3; i++) {
      const arm = new Group(); arm.rotation.y = i * Math.PI * 2 / 3; g.add(arm);
      const v = new Group(); v.position.set(0.5, 0, 0); arm.add(v);
      glatt(v, geoKugel, gelb, [0, 0, 0], [0.06, 0.055, 0.085]);
      glatt(v, geoKugel, gelb, [0, 0.045, -0.07], [0.045, 0.045, 0.045]);
      glatt(v, new ConeGeometry(0.018, 0.045, 8), orange, [0, 0.04, -0.125], [1, 1, 1], [-Math.PI / 2, 0, 0]);
      for (const sx of [-1, 1]) glatt(v, geoKugel, schwarz, [sx * 0.026, 0.058, -0.1], [0.009, 0.009, 0.009]);
      glatt(v, geoKugel, gelb, [0, 0.01, 0.095], [0.022, 0.012, 0.04], [0.35, 0, 0]);
      const fl = [-1, 1].map(sx => { const f = new Group(); f.position.set(sx * 0.045, 0.02, 0); v.add(f); glatt(f, geoKugel, gelb, [sx * 0.05, 0, 0.01], [0.06, 0.01, 0.04]); return f; });
      g.userData.teile.push({ v, fl, ph: i * 2.1 });
    }
    g.scale.setScalar(0.001); H.kc.add(g);
  }
  if (s.schwindel > 0 && !s.griff) s.schwindel -= dt;
  const g = H.voegel; if (!g) return;
  const an = s.schwindel > 0 ? 1 : 0, gr = zu(g.scale.x, an, dt, 5); g.scale.setScalar(Math.max(0.001, gr));
  g.rotation.y = nun * 4.2;
  for (const T of g.userData.teile) { T.v.position.y = 0.05 * Math.sin(nun * 6 + T.ph); for (const [i, f] of T.fl.entries()) f.rotation.z = (i ? 1 : -1) * 0.75 * Math.sin(nun * 30 + T.ph); }
  if (an) {
    if (!s.griff && s.hoch === 0 && !s.flug) { s.laeuft = false; s.sitzZ = 0; s.guckt = false; s.timer = Math.max(s.timer, 0.6); H.root.rotation.z += Math.sin(nun * 3.1) * 0.09; H.root.position.x += Math.sin(nun * 2.3) * 0.05; }
    H.kopf.rotation.z += Math.sin(nun * 4.4) * 0.24; H.kopf.rotation.x += Math.cos(nun * 4.4) * 0.1;
  } else if (gr < 0.02) { H.kc.remove(g); g.traverse(gibFrei); H.voegel = null; }
}
function fliegeAb(H, vx) {
  const s = H.s;
  if (!H.fluegel || s.schlafZ || s.kante) return false;
  lassFallen(H); s.akt = ''; s.aktT = 0; s.spiel = null; s.laeuft = false; s.sitzZ = 0; s.guckt = false; s.wurfX = 0; s.fall = 0;
  const decke = Math.max(0.3, innerHeight / e.groesse - s.g - s.grund - 2.3 * H.gr), r = Math.abs(vx) > 0.6 ? Math.sign(vx) : (Math.random() < 0.5 ? -1 : 1);
  s.flug = { t: 0.95, dauer: 6 + Math.random() * 6, h: klemme(s.hoch + 0.9, 0.9, decke), vx: r * (0.9 + Math.random() * 0.8), v: klemme(vx, -4, 4), wende: 3.5 + Math.random() * 3 };
  s.hoch = Math.max(s.hoch, 0.001); return true;
}
function fliege(H) {
  const s = H.s;
  if (!H.fluegel || s.flug || s.dauerJagd || s.griff || s.hoch > 0 || s.schlafZ || s.kante || s.sprung || s.g > 0.1) return false;
  lassFallen(H); s.akt = ''; s.aktT = 0; s.spiel = null; s.laeuft = false; s.sitzZ = 0; s.guckt = false; s.wurfX = 0;
  s.flug = { t: 0, dauer: 7 + Math.random() * 7, h: H.jet ? jetHoehe() : 0.9 + Math.random() * 1.8, vx: (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.8), v: 0, wende: 3 + Math.random() * 3 };
  s.hoch = 0.001; return true;
}
// Eine Einlage beginnen: der Hund bleibt so lange stehen
function tu(H, akt, dauer) {
  const s = H.s;
  s.akt = akt; s.aktT = s.aktD = dauer; s.timer = Math.max(s.timer, dauer + 0.6); s.guckt = false; s.laeuft = false; s.krZ = 0; s.kullerZ = 0;
}
// Knochen verbuddeln: mit dem Knochen im Maul ein Loch scharren, ihn hineinfallen lassen, zuscharren.
// Nach einer Weile taucht der Knochen an derselben Stelle wieder auf.
function beginneVergraben(H, T) {
  const s = H.s, ppu = e.groesse, x = s.x + Math.sin(s.yawZ) * 0.62, b = 1.05 * ppu, h = 0.24 * ppu;
  s.traegt = T; T.getragen = H; T.vx = T.vy = 0;
  const k = document.createElement('i');
  k.style.cssText = 'position:fixed;pointer-events:none;border-radius:50%;left:' + (innerWidth / 2 + x * ppu - b / 2) + 'px;top:' + (innerHeight - (s.grund + s.g) * ppu - h * 0.55) + 'px;width:' + b + 'px;height:' + h + 'px;'
    + 'background:radial-gradient(ellipse at 50% 55%, #24160c 0 38%, #4a3120 52%, #6e4a2b 68%, #7a5533 80%, rgba(122,85,51,0) 100%);transform:scale(0);transition:opacity .8s;z-index:-1';
  document.body.append(k);
  // vorderer Erdrand: liegt vor der Bühne, damit der Knochen sichtbar dahinter ins Loch fällt
  const vorn = document.createElement('i');
  vorn.style.cssText = 'position:absolute;inset:0;border-radius:50%;clip-path:inset(58% 0 0 0);background:radial-gradient(ellipse at 50% 55%, rgba(74,49,32,0) 0 40%, #4a3120 52%, #6e4a2b 68%, #7a5533 80%, rgba(122,85,51,0) 100%)';
  const kv = document.createElement('i'); kv.style.cssText = k.style.cssText.replace('z-index:-1', 'z-index:2').replace(/background:[^;]+;/, ''); kv.append(vorn); document.body.append(kv);
  k.vorn = kv;
  s.grab = { T, k, phase: 0, t: 0, x };
  s.sitzZ = 0; tu(H, 'buddel', 2.4);
}
function vergrabe(H, dt) {
  const s = H.s, g = s.grab; if (!g) return;
  const T = g.T, ende = fertig => {
    s.grab = null; g.k.style.opacity = '0'; g.k.vorn.style.opacity = '0'; setTimeout(() => { g.k.remove(); g.k.vorn.remove(); }, 900);
    if (!fertig) { lassFallen(H); T.sink = 0; T.loch = 0; T.root.scale.setScalar(1); return; }
    tu(H, 'schau', 1.8); s.wedelZ = 2; s.wedelT = 5;
  };
  g.t += dt;
  if (s.griff || s.hoch > 0 || s.schlafZ || T.griff || !spielzeug.includes(T) || s.akt !== (g.phase === 1 ? 'guckloch' : 'buddel')) return ende(false);
  if (g.phase === 0) {
    g.k.vorn.style.transform = g.k.style.transform = 'scale(' + Math.min(1, g.t / 2.1).toFixed(3) + ')';
    if (g.t > 2.2) { g.phase = 1; g.t = 0; s.traegt = null; T.getragen = null; T.vy = 0; T.vx = (g.x - T.x) / 0.3; tu(H, 'guckloch', 1.6); }
  } else if (g.phase === 1) {
    if (g.t > 0.3) { T.vx = 0; T.x = g.x; }
    T.loch = Math.min(1, g.t / 0.35);
    if (T.hoch <= 0.02 && g.t > 0.3) { T.sink = Math.min(1, (T.sink || 0) + dt * 1.9); T.root.scale.setScalar(1 - 0.7 * T.sink); }
    if ((T.sink || 0) >= 1 || g.t > 1.5) { T.vergraben = true; T.wartet = 40 + Math.random() * 70; g.phase = 2; g.t = 0; tu(H, 'buddel', 2.1); }
  } else {
    g.k.vorn.style.transform = g.k.style.transform = 'scale(' + Math.max(0.3, 1 - g.t / 2.4).toFixed(3) + ')';
    if (g.t > 2) ende(true);
  }
}
// Spielzeug aus dem Maul fallen lassen
// Eine fliegende Frisbee: der nächste freie Hund rennt mit, springt hoch und schnappt nach ihr – meistens erwischt er sie, manchmal daneben
function jageFrisbee(T) {
  let H = T.faenger;
  if (H && (!hunde.includes(H) || H.s.griff || H.s.schlafZ || (H.s.hoch > 0 && H.s.fang !== T))) H = T.faenger = null;
  if (!H) {
    H = T.holer && hunde.includes(T.holer) && bereit(T.holer) && !T.holer.s.dauerJagd ? T.holer : hunde.filter(A => bereit(A) && !A.s.dauerJagd && !A.s.flug).sort((a, b) => Math.abs(a.s.x - T.x - T.vx * 0.8) - Math.abs(b.s.x - T.x - T.vx * 0.8))[0];
    if (!H) return;
    T.faenger = H; T.fangOk = T.fangFest || Math.random() < 0.75;
  }
  const s = H.s, maul = 0.85 * H.gr;
  if (s.fang === T) { // im Sprung: nah genug am Maul?
    if (Math.hypot(T.x - (s.x + Math.sin(s.yaw) * 0.4 * H.gr), T.hoch - (s.hoch + maul)) < 0.5 * H.gr) {
      if (T.fangOk) { s.traegt = T; T.getragen = H; T.vx = T.vy = 0; T.faenger = null; wolke(H, '♥', 'herz'); s.apport = { T, phase: 'bring', t: 0 }; T.holer = H; }
      else { T.faenger = null; T.vy = Math.max(T.vy, 1.2); } // daneben geschnappt: die Scheibe hüpft weiter
    }
    return;
  }
  const rd = welt.breite / 2 - 1;
  s.zx = klemme(T.x + T.vx * 0.4, -rd, rd); s.zg = s.g; s.laeuft = true; s.tempo = 2.5; s.sitzZ = 0; s.spiel = T; s.guckt = false; s.akt = ''; s.aktT = 0; s.kanteZiel = null; s.festD = null; s.timer = Math.max(s.timer, 1);
  const voraus = T.x + T.vx * 0.22 - s.x;
  if (Math.abs(voraus) < 0.75 * H.gr && T.hoch > 0.25 && T.hoch < maul + 1.5) { // Absprung, so hoch wie nötig
    s.fang = T; s.laeuft = false; s.hoch = 0.001; s.fall = -Math.sqrt(18 * klemme(T.hoch - maul + 0.15, 0.12, 1.4)); s.wurfX = klemme(T.vx * 0.35, -2.5, 2.5); s.yawZ = Math.sign(T.vx) * 1.15;
  }
}
function lassFallen(H) {
  const T = H.s.traegt; if (!T) return;
  H.s.traegt = null; T.getragen = null; T.vx = Math.sin(H.s.yaw) * 0.8; T.vy = 0.6;
}
let bellZeit = 0;
// Trick auf Zuruf (Rechtsklick-Menü)
function trick(H, art) {
  const s = H.s;
  if (s.griff || s.hoch > 0 || s.sprung) return;
  lassFallen(H); s.schlafZ = 0; s.spiel = null; s.leck = null; s.lust = 0;
  const kunst = { tanz: 6, salto: 1.25, dreh: 2.6, streck: 3, skate: 5, seil: 5.6 }[art];
  if (kunst) { // Kunststücke: Tanzen, Rückwärtssalto, Rute jagen, Strecken, Skateboard fahren, Seilspringen
    tu(H, art, kunst); s.sitzZ = 0; s.wedelZ = 2; s.wedelT = kunst + 2; s.kunstT = 0;
    if (art === 'skate') { const rand = welt.breite / 2 - 1.2; s.skDir = s.x > rand - 5 ? -1 : s.x < -rand + 5 ? 1 : (Math.random() < 0.5 ? -1 : 1); }
    setTimeout(() => wolke(H, '♥', 'herz'), kunst * 1000);
    return;
  }
  tu(H, { sitz: 'sitzT', platz: 'platz', pfote: 'pfote', maenn: 'maenn' }[art], art === 'platz' ? 6 : art === 'maenn' ? 5 : 4.5);
  s.sitzZ = art === 'sitz' || art === 'pfote' ? 1 : 0; s.wedelZ = 2; s.wedelT = 6;
  setTimeout(() => wolke(H, '♥', 'herz'), 1500);
}
// Leckerli: fällt beim Mauspfeil herunter, alle wachen Hunde rennen hin, der erste frisst es
const leckerlis = [];
function wirfLeckerli() {
  const rand = welt.breite / 2 - 0.6, x = klemme(maus.wx, -rand, rand);
  const m = new Mesh(geoKapsel, new MeshStandardMaterial({ color: 0xb9773a, roughness: 0.8 })); m.scale.set(0.055, 0.05, 0.055); m.rotation.z = Math.PI / 2;
  const L = { x, y: Math.max(maus.wy, grundBei(x) + 0.4), v: 0, m, unten: false, weg: false, alt: 0 };
  szene.add(m); leckerlis.push(L);
  for (const H of hunde) { const s = H.s; if (s.schlafZ || s.griff || s.hoch > 0 || s.kante || s.sprung) continue; los(H, x + (Math.random() - 0.5) * 0.3, 0, 1.7); s.leck = L; }
}
function bewegeLeckerli(dt) {
  for (let i = leckerlis.length - 1; i >= 0; i--) {
    const L = leckerlis[i], boden = grundBei(L.x) + 0.07;
    L.alt += dt;
    if (!L.unten) { L.v += 9 * dt; L.y -= L.v * dt; if (L.y <= boden) { L.y = boden; L.unten = true; } }
    L.m.position.set(L.x, L.y, 0.5); L.m.rotation.x += L.unten ? 0 : dt * 6;
    for (const H of hunde) {
      const s = H.s;
      if (s.leck !== L) continue;
      if (L.weg) { s.leck = null; s.laeuft = false; tu(H, 'schau', 1.6); continue; }
      if (L.unten && Math.abs(s.x - L.x) < 0.5 && s.g < 0.3) { L.weg = true; s.leck = null; s.laeuft = false; s.hunger = 0; tu(H, 'friss', 1.8); s.wedelZ = 2; s.wedelT = 5; }
    }
    if (L.weg || L.alt > 25) { szene.remove(L.m); L.m.material.dispose(); leckerlis.splice(i, 1); for (const H of hunde) if (H.s.leck === L) H.s.leck = null; }
  }
}
// Zerrspiel: zwei Hunde laufen an die Enden des Seils, packen es und ziehen hin und her
const bereit = H => !H.s.schlafZ && !H.s.griff && H.s.hoch === 0 && !H.s.kante && !H.s.sprung && !H.s.traegt && H.s.g < 0.1;
function beginneZerren(H, sofort) {
  const T = spielzeug.find(A => A.art === 'seil');
  if (!T || T.zerr || T.griff || T.getragen || T.hoch > 0.05 || !bereit(H)) return false;
  const A = hunde.filter(B => B !== H && bereit(B) && (sofort || B.s.aktT <= 0)).sort((a, b) => Math.abs(a.s.x - T.x) - Math.abs(b.s.x - T.x))[0];
  if (!A) return false;
  const [L, R] = H.s.x < A.s.x ? [H, A] : [A, H];
  T.zerr = { L, R, t: 0, an: false, x: T.x };
  los(L, T.x - 0.93, 0, 1.3); los(R, T.x + 0.93, 0, 1.3);
  return true;
}
const _zL = new Vector3(), _zR = new Vector3(), _zT = new Vector3();
// Welche Höhe muss ein Punkt in der Tiefe tz haben, um auf dem Bildschirm so hoch zu stehen wie m? (Die Kamera schaut schräg von oben.)
function hoeheWie(m, tz) {
  const ym = _zT.copy(m).project(kamera).y, y0 = _zT.set(m.x, 0, tz).project(kamera).y, y1 = _zT.set(m.x, 1, tz).project(kamera).y;
  return (ym - y0) / (y1 - y0);
}
function zerre(dt) {
  const T = spielzeug.find(A => A.zerr);
  if (!T) return;
  const z = T.zerr, paar = [z.L, z.R];
  z.t += dt;
  const ende = sieger => {
    T.zerr = null; T.vy = 0.5; T.root.scale.x = 1;
    paar.forEach(H => { H.s.akt = ''; H.s.aktT = 0; H.s.lust = 0; });
    if (sieger) { const V = sieger === z.L ? z.R : z.L; tu(sieger, 'schau', 2); sieger.s.wedelZ = 2; sieger.s.wedelT = 5; wolke(sieger, '♥', 'herz'); tu(V, 'schuettel', 1.4); }
  };
  if (T.griff || !spielzeug.includes(T) || paar.some(H => !hunde.includes(H) || H.s.griff || H.s.hoch > 0 || H.s.schlafZ) || (!z.an && z.t > 9)) return ende(null);
  if (!z.an) {
    if (paar.some(H => H.s.laeuft)) return;
    if (Math.abs(z.L.s.x - (z.x - 0.93)) > 0.3 || Math.abs(z.R.s.x - (z.x + 0.93)) > 0.3) return ende(null);
    z.an = true; z.t = 0; z.dauer = 5 + Math.random() * 3; z.zug = 0;
  }
  // gemeinsames Hin und Her, am Ende gewinnt eine Seite
  const schluss = Math.max(0, z.t - z.dauer + 1.2), ziel = Math.sin(z.t * 2.3) * 0.16 + Math.sin(z.t * 5.1) * 0.04 + schluss * (z.seite ??= Math.random() < 0.5 ? -0.35 : 0.35);
  z.zug = zu(z.zug, ziel, dt, 6);
  // Das Seil gehört ins Maul: Abstand und Höhe richten sich nach der wirklichen Lage der Mäuler (Größe, Alter und Rasse verschieben sie)
  const mL = z.L.maul.getWorldPosition(_zL), mR = z.R.maul.getWorldPosition(_zR), tz = T.root.position.z, STRECK = 1.75;
  mL.y += 0.13 * z.L.maul.parent.getWorldScale(_zT).y; mR.y += 0.13 * z.R.maul.parent.getWorldScale(_zT).y;
  T.root.scale.x = zu(T.root.scale.x, STRECK, dt, 8);
  const yL = hoeheWie(mL, tz), yR = hoeheWie(mR, tz), schraeg = Math.atan2(yR - yL, 0.72 * STRECK), HALB = 0.37 * T.root.scale.x * Math.cos(schraeg);
  z.abL = zu(z.abL ?? 0.93, klemme(HALB + (mL.x - z.L.s.x), 0.45, 2.4), dt, 7);
  z.abR = zu(z.abR ?? 0.93, klemme(HALB + (z.R.s.x - mR.x), 0.45, 2.4), dt, 7);
  z.L.s.x = z.x - z.abL + z.zug; z.R.s.x = z.x + z.abR + z.zug;
  z.L.s.yawZ = 1.35; z.R.s.yawZ = -1.35;
  paar.forEach(H => { const s = H.s; s.akt = 'zerr'; s.aktT = s.aktD = 0.5; s.timer = Math.max(s.timer, 1); s.laeuft = false; s.guckt = false; s.spiel = null; });
  T.x = z.x + z.zug; T.hoch = zu(T.hoch, Math.max(0.1, (yL + yR) / 2 - T.grund - T.r - tz * Math.tan(NEIGUNG)), dt, 10);
  T.root.rotation.z = zu(T.root.rotation.z, schraeg, dt, 10) + Math.sin(z.t * 13) * 0.03; // ungleich große Hunde: das Seil liegt schräg von Maul zu Maul
  if (z.t > z.dauer) ende(z.seite < 0 ? z.L : z.R);
}
// ---------- Tagesform, Schlafplätze, Seifenblasen, Helfer ----------
const tx = (de, en) => (e.en ? en : de);
const abend = () => { const h = new Date().getHours(); return h >= 19 && h < 22; };
// Lauftempo nach Tageszeit: morgens munter, abends und nachts gemächlich
const tagesTempo = () => (e.tagesform === false ? 1 : nacht() ? 0.82 : abend() ? 0.9 : morgen() ? 1.1 : 1);
// Freies Körbchen oder freie Hütte suchen und hinlaufen; true, solange der Hund dorthin unterwegs ist
function sucheSchlafplatz(H) {
  const s = H.s;
  if (s.kante || s.g > 0.1 || s.hoch > 0 || (s.platzN || 0) >= 2) return false;
  const P = spielzeug.filter(T => T.platz && !T.griff && T.hoch < 0.05 && (!T.gast || T.gast === H) && (T.art !== 'huette' || !T.hund || T.hund === H.c.id)).sort((a, b) => Math.abs(a.x - s.x) - Math.abs(b.x - s.x))[0];
  if (!P) return false;
  P.gast = H; s.platz = P;
  if (Math.abs(P.x - s.x) < 0.12) return false; // schon da
  s.platzN = (s.platzN || 0) + 1;
  lassFallen(H); los(H, P.x, 0, 1);
  return true;
}
// Nickerchen bei Müdigkeit, wenn möglich am Schlafplatz
function nickerchen(H) {
  const s = H.s;
  if (!s.nickGang && sucheSchlafplatz(H)) { s.nickGang = true; return; }
  s.nickGang = false; s.platzN = 0;
  lassFallen(H); tu(H, 'nick', 45 + Math.random() * 60); s.sitzZ = 0;
}
function zumNapf(H, art) {
  const T = spielzeug.find(A => A.art === art && A.fuell > 0.05 && !A.griff && A.hoch < 0.05 && (!A.hund || A.hund === H.c.id)); // zugewiesene Näpfe gehören nur ihrem Hund
  if (!T || !bereit(H)) return false;
  los(H, T.x, 0, 1.3); H.s.spiel = T;
  return true;
}
// Körbchen und Hütte: stehen hinter den Hunden; legt sich ein Hund hinein, rücken sie zu ihm vor und passen sich seiner Größe an
function platzLage(T, dt) {
  const G = T.gast;
  if (G && (!hunde.includes(G) || G.s.platz !== T)) T.gast = null;
  else if (G && !G.s.laeuft && !G.s.schlafZ && G.s.akt !== 'dreh' && G.s.akt !== 'nick' && Math.abs(G.s.x - T.x) > 0.6) { G.s.platz = null; T.gast = null; }
  const L = T.gast && T.gast.s.schlafZ && Math.abs(T.gast.s.x - T.x) < 0.6 ? T.gast : null;
  const grund = T.platz === 'korb' ? 1 : 1.22; // die Hütte ist etwas größer als der Hund
  T.mass = zu(T.mass || grund, L ? Math.max(0.7, L.gr) * grund : grund, dt, 4);
  const ruhe = -hunde.length * ABSTAND - 0.5, ziel = L ? L.root.position.z + (T.platz === 'korb' ? 0.15 : -0.5) * T.mass : ruhe;
  T.z = T.z == null ? ruhe : zu(T.z, ziel, dt, 5);
  T.root.scale.setScalar(T.mass);
}
// Seifenblasen: schweben langsam herab, die Hunde laufen darunter und schnappen danach
const blasen = [];
let blasenT = 0;
function seifenblasen(H) {
  const x0 = H ? H.s.x : maus.wx, rand = welt.breite / 2 - 0.5;
  for (let i = 0; i < 10; i++) setTimeout(() => {
    const d = document.createElement('i'), gr = e.groesse * (0.16 + Math.random() * 0.17);
    d.className = 'blase'; d.style.width = d.style.height = gr.toFixed(0) + 'px';
    document.body.append(d);
    blasen.push({ d, gr, x: klemme(x0 + (Math.random() - 0.5) * 4.5, -rand, rand), y: 1.7 + Math.random() * 1.5, ph: Math.random() * 6, v: 0.16 + Math.random() * 0.16, alt: 0 });
  }, i * 230);
}
function bewegeBlasen(dt) {
  if (!blasen.length) return;
  for (let i = blasen.length - 1; i >= 0; i--) {
    const B = blasen[i]; B.alt += dt; B.y -= B.v * dt; B.x += Math.sin(B.alt * 1.3 + B.ph) * 0.14 * dt;
    let platzt = B.y < 0.14 || B.alt > 45;
    for (const H of hunde) {
      const s = H.s; if (s.schlafZ || s.griff) continue;
      if (Math.hypot(B.x - (s.x + Math.sin(s.yaw) * 0.35 * H.gr), B.y - (s.g + s.hoch + 1.05 * H.gr)) < 0.45 * H.gr + B.gr / e.groesse / 2) { platzt = true; s.bell = 0.35; s.wedelZ = 2; s.wedelT = 3; s.lust = 0; }
    }
    if (platzt) { const d = B.d; d.classList.add('weg'); setTimeout(() => d.remove(), 220); blasen.splice(i, 1); continue; }
    B.d.style.transform = 'translate(' + (innerWidth / 2 + B.x * e.groesse - B.gr / 2).toFixed(1) + 'px,' + (innerHeight - (grundBei(B.x) + B.y) * e.groesse - B.gr / 2).toFixed(1) + 'px)';
  }
  blasenT -= dt;
  if (blasenT > 0) return;
  blasenT = 0.6;
  const vergeben = new Set();
  for (const H of hunde) { // jeder freie Hund nimmt sich die nächste Blase vor
    const s = H.s;
    if (!bereit(H) || s.kraul > 0 || s.treff > 0 || (s.aktT > 0 && s.akt !== 'schau')) continue;
    const B = blasen.filter(A => !vergeben.has(A)).sort((a, b) => Math.abs(a.x - s.x) - Math.abs(b.x - s.x))[0];
    if (!B) break;
    vergeben.add(B);
    if (Math.abs(B.x - s.x) > 0.3) { if (!s.laeuft || Math.abs(s.zx - B.x) > 0.3) los(H, B.x, 0, 1.4); }
    else { s.timer = Math.max(s.timer, 1.2); s.sitzZ = 0; }
    s.guckt = false; s.kyFrei = 0; s.kpFrei = -0.5; s.umT = 1.2; // schaut nach oben
  }
}
// Sprechblase über einem Hund
const sprueche = [];
function sprich(H, text) {
  const d = document.createElement('div'); d.className = 'sprech'; d.textContent = text;
  const S = { H, d, t: 0 }; document.body.append(d); sprueche.push(S);
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('an')));
  return S;
}
// Termin-Erinnerung: ein Hund bellt und zeigt den Termin, bis er gekrault wird. Weitere Termine warten, es bellt immer nur einer.
const termine = []; let terminAn = null;
function termineTakt(dt) {
  if (terminAn) {
    const A = terminAn, s = A.H.s;
    if (A.fertig || !hunde.includes(A.H)) { A.S.t = 13.5; terminAn = null; return; }
    A.S.t = 0; A.t -= dt; // die Sprechblase bleibt stehen
    if (!s.griff && s.hoch === 0) { s.laeuft = false; s.sitzZ = 1; s.schlafZ = 0; s.spiel = null; s.timer = Math.max(s.timer, 2); s.guckt = true; }
    if (A.t <= 0 && s.bell <= 0 && !s.griff) { belle(A.H); A.t = 2.7; }
    return;
  }
  if (!termine.length) return;
  const da = hunde.filter(A => !A.s.griff && A.s.hoch === 0), H = da.find(A => !A.s.schlafZ) || da[0] || hunde[0];
  if (!H) return;
  const s = H.s; lassFallen(H); s.laeuft = false; s.spiel = null; s.platzAn = false; s.schlafZ = 0; s.dauerJagd = false; s.akt = ''; s.aktT = 0;
  terminAn = { H, t: 0.3, S: sprich(H, termine.shift()) };
}
function bewegeSprueche(dt) {
  for (let i = sprueche.length - 1; i >= 0; i--) {
    const S = sprueche[i]; S.t += dt;
    if (S.t > 14 || !hunde.includes(S.H)) { const d = S.d; d.classList.remove('an'); setTimeout(() => d.remove(), 400); sprueche.splice(i, 1); continue; }
    const p = kopfPunkt(S.H);
    S.d.style.left = p.x + 'px'; S.d.style.top = (p.y - e.groesse * 0.5 - S.H.s.hoch * e.groesse) + 'px';
  }
}
// Ein Hund meldet etwas: bellt oder streckt sich und zeigt den Text
function melde(text, art) {
  const da = hunde.filter(A => !A.s.griff && A.s.hoch === 0), H = da.find(A => !A.s.schlafZ) || da[0] || hunde[0];
  if (!H) return;
  const s = H.s;
  lassFallen(H); s.laeuft = false; s.spiel = null; s.platzAn = false; s.schlafZ = 0;
  if (art === 'streck') { tu(H, 'streck', 2.8); s.sitzZ = 0; }
  else { tu(H, 'schau', 6); s.sitzZ = 1; belle(H); setTimeout(() => belle(H), 1900); }
  sprich(H, text);
}
// Pausenerinnerung (gezählt wird nur Zeit, in der am Rechner gearbeitet wird) und Erinnerungen zu festen Uhrzeiten
let arbeitsZeit = 0, letzteMinute = '';
function helfer(dt) {
  const min = Number(e.pauseMin) || 0;
  if (maus.ruhe > 240 || !min) arbeitsZeit = 0; else arbeitsZeit += dt;
  if (min && arbeitsZeit > min * 60) { arbeitsZeit = 0; melde(tx('Zeit für eine Pause!', 'Time for a break!'), 'streck'); }
  const d = new Date(), jetzt = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (jetzt === letzteMinute) return;
  const erste = !letzteMinute; letzteMinute = jetzt;
  if (!erste) for (const r of e.erinnerungen || []) if (r && r.zeit === jetzt) melde(r.text || jetzt, 'bell');
}

// Papierkorb: hinlaufen, schnüffeln; liegt etwas darin, wird gewedelt
function geheZumKorb(H) {
  const k = desk.papierkorb, s = H.s;
  if (!k || !bereit(H)) return false;
  const kx = kanteX(k.x), hoehe = (innerHeight - k.y) / e.groesse - grundBei(kx), rand = welt.breite / 2 - 0.6;
  if (Math.abs(kx) > rand + 1 || (!welt.frei && hoehe > 2.4)) return false; // auf einem anderen Bildschirm oder zu hoch über der Taskleiste
  const seite = kx > 0 ? -1 : 1, zx = klemme(kx + seite * 0.75, -rand, rand);
  los(H, zx, welt.frei ? Math.max(0, hoehe - 0.75) : 0, 1.2);
  s.korb = { x: zx, seite, tief: !welt.frei && hoehe < 0.6 };
  return true;
}
function pruefeKorb(H) {
  const s = H.s;
  if (!s.korb || s.laeuft) return;
  const k = s.korb; s.korb = null;
  if (Math.abs(s.x - k.x) > 0.4 || s.griff || s.hoch > 0 || s.schlafZ) return;
  tu(H, 'schnueff', 3.6); s.korbYaw = -k.seite * 1.2; s.korbTief = k.tief;
  if (desk.papierkorb && desk.papierkorb.voll) { s.wedelZ = 2; s.wedelT = 6; setTimeout(() => wolke(H, '♥', 'herz'), 1800); }
}

// Zur vollen Stunde meldet sich ein wacher Hund
let letzteStunde = new Date().getHours();
function pruefeStunde() {
  const d = new Date();
  if (d.getHours() === letzteStunde) return;
  letzteStunde = d.getHours();
  if (!e.stunde || d.getMinutes() > 1) return;
  const wach = hunde.filter(H => !H.s.schlafZ && !H.s.griff);
  if (wach.length) { const H = wach[Math.floor(Math.random() * wach.length)]; belle(H); setTimeout(() => belle(H), 1900); }
}
const sommer = () => !!e.saison && [5, 6, 7].includes(new Date().getMonth());
const winter = () => !!e.saison && [11, 0, 1].includes(new Date().getMonth());
// Leichter Schnee über den Hunden
let schneeT = 0;
function schneie(dt) {
  if (!winter() || !hunde.length) return;
  schneeT -= dt;
  if (schneeT > 0) return;
  schneeT = 0.35 + Math.random() * 0.5;
  const H = hunde[Math.floor(Math.random() * hunde.length)], p = kopfPunkt(H), d = document.createElement('i');
  d.className = 'flocke';
  const gr = 3 + Math.random() * 4;
  d.style.cssText = 'left:' + (p.x + (Math.random() - 0.5) * e.groesse * 1.6) + 'px;top:' + (p.y - e.groesse * (0.5 + Math.random() * 0.5)) + 'px;width:' + gr + 'px;height:' + gr + 'px';
  document.body.append(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = 'translate(' + ((Math.random() - 0.5) * 30).toFixed(0) + 'px,' + Math.round(e.groesse * 1.5) + 'px)'; d.style.opacity = '0'; }));
  setTimeout(() => d.remove(), 2700);
}
// Regenbogenpullover: über dem Hund schneit es Glitzer, der am Boden liegen bleibt und nach einer Weile verblasst
const GLITZERFARBEN = ['#ff5a6e', '#ff9f2e', '#ffd93b', '#5fd66a', '#3fb6ff', '#8f6bff', '#ff7ad9', '#ffffff'];
let glitzerZahl = 0;
function glitzer(dt) {
  for (const H of hunde) {
    if (H.c.pulli !== 'regenbogen' || !H.root.visible) continue;
    const s = H.s; s.glitzT = (s.glitzT || 0) - dt;
    if (s.glitzT > 0 || glitzerZahl > 420) continue;
    s.glitzT = 0.07 + Math.random() * 0.1;
    const p = kopfPunkt(H), g = e.groesse * H.gr, d = document.createElement('i');
    const x = p.x + (Math.random() - 0.5) * g * 3.4, y0 = -8 - Math.random() * 30; // fällt vom oberen Bildschirmrand über dem Hund
    const boden = innerHeight - grundBei((x - innerWidth / 2) / e.groesse) * e.groesse - 2 - Math.random() * g * 0.16; // liegt leicht gestreut auf dem Boden
    const gr = 1.6 + Math.random() * 2.4, fall = Math.max(1.6, (boden - y0) / (230 + Math.random() * 170)), liegt = 7 + Math.random() * 7;
    d.className = 'glitzer' + (Math.random() < 0.35 ? ' stern' : '');
    d.style.cssText = 'left:' + x.toFixed(0) + 'px;top:' + y0.toFixed(0) + 'px;width:' + gr.toFixed(1) + 'px;height:' + gr.toFixed(1) + 'px;color:' + GLITZERFARBEN[Math.floor(Math.random() * GLITZERFARBEN.length)]
      + ';--dx:' + ((Math.random() - 0.5) * g * 1.1).toFixed(0) + 'px;--dy:' + Math.max(10, boden - y0).toFixed(0) + 'px;--dreh:' + (Math.random() * 360).toFixed(0) + 'deg'
      + ';animation:glitzerfall ' + fall.toFixed(2) + 's linear forwards, glitzerfunkel ' + (0.5 + Math.random() * 0.9).toFixed(2) + 's ease-in-out infinite alternate, glitzerweg 2.6s ease-in ' + (fall + liegt).toFixed(2) + 's forwards';
    glitzerZahl++;
    d.addEventListener('animationend', ev => { if (ev.animationName === 'glitzerweg') { d.remove(); glitzerZahl--; } });
    document.body.append(d);
  }
}
// Sanfte Wünsche: Hunger, Durst und Spiellaune steigen langsam; eine Gedankenblase erinnert daran, sonst passiert nichts
function wuensche(H, dt) {
  const s = H.s;
  s.hunger += dt / 1500; s.durst += dt / 1100; s.lust += dt / 900;
  // Müdigkeit: steigt abends und nachts schneller, im Schlaf sinkt sie
  s.muede = (s.muede ?? Math.random() * 0.5) + (e.tagesform === false ? 0 : dt / (nacht() ? 700 : abend() ? 1100 : morgen() ? 2600 : 1800));
  if (s.schlaf > 0.8) s.muede = Math.max(0, s.muede - dt / 90);
  if (s.kraul > 0 || s.spiel || s.traegt) s.lust = 0;
  s.wunschT -= dt;
  if (!e.wuensche || s.wunschT > 0 || s.schlafZ || s.griff || s.aktT > 0) return;
  const w = [['🦴', s.hunger], ['💧', s.durst], ['🎾', s.lust]].sort((a, b) => b[1] - a[1])[0];
  s.wunschT = 70 + Math.random() * 80;
  if (w[1] >= 1) { wolke(H, w[0], 'wunsch'); s.guckt = true; s.kullerZ = 1; }
}

// Maulöffnung aus dem Lautstärkeverlauf des gerade laufenden Belltons (etwas voraus, damit Bild und Ton zusammenfallen)
function bellAuf(H) {
  const a = H.bellA, h = H.bellH; if (a.paused || !(a.currentTime > 0)) return 0;
  const i = (a.currentTime + 0.03) * 50, j = Math.floor(i), v = Math.max(h[j] || 0, h[j + 1] || 0, (h[j - 1] || 0) * 0.6);
  return v < 0.12 ? 0 : Math.min(1, 0.35 + v * 0.9);
}
function belle(H) {
  if (terminAn && terminAn.H !== H) return; // während einer Termin-Erinnerung bellt nur dieser eine Hund
  if (hunde.some(A => A !== H && A.s.bell > 0)) return; // es bellt immer nur einer
  H.s.bell = 1; H.s.bellN = 0; H.s.hop = 0.2; H.bellA = null;
  // Ton: je Hund eine eigene Stimme, nie zwei gleichzeitig
  const nr = H.c.bellTon, laut = Number(e.laut) || 0;
  if (nr && nr !== 'aus' && laut > 0 && performance.now() - bellZeit > 2500) {
    bellZeit = performance.now();
    const a = new Audio('ton/bell' + String(nr).padStart(2, '0') + '.mp3'); a.volume = Math.min(1, laut);
    // das Maul folgt der Lautstärke des Tons: bis er wirklich läuft, bleibt es zu
    H.bellA = a; H.bellH = HUELLE[String(nr).padStart(2, '0')] || null; H.s.bell = 3;
    const fertig = () => { if (H.bellA === a) { H.bellA = null; H.s.bell = Math.min(H.s.bell, 0.05); } };
    a.addEventListener('ended', fertig); a.addEventListener('error', fertig);
    a.play().then(() => { if (H.bellA === a) H.s.bell = (isFinite(a.duration) ? a.duration : 1.6) + 0.1; }).catch(fertig);
  }
}
// Platz vor der Scheibe: wer Männchen macht (auch mit Ablecken), hat ihn für sich
const anScheibe = H => hunde.find(A => A !== H && (A.s.scheibe > 0.05 || ['scheibe', 'schleck', 'maenn'].includes(A.s.akt)) && !A.s.griff && Math.abs(A.s.g - H.s.g) < 1.6 * Math.max(A.gr, H.gr));
const platzBreite = (H, S) => 0.8 * (H.gr + S.gr) + 0.1;
// Wer dort schon steht oder sitzt, geht zur Seite
function haltePlatzFrei() {
  for (const H of hunde) {
    const s = H.s;
    if (s.laeuft || s.schlafZ || s.griff || s.hoch > 0 || s.kante || s.sprung || s.scheibe > 0.05 || ['scheibe', 'schleck', 'maenn', 'zerr'].includes(s.akt)) continue;
    const S = anScheibe(H); if (!S) continue;
    const b = platzBreite(H, S);
    if (Math.abs(s.x - S.s.x) < b) { const rand = welt.breite / 2 - 0.8, seite = s.x < S.s.x ? -1 : 1; let zx = S.s.x + seite * (b + 0.3); if (Math.abs(zx) > rand) zx = S.s.x - seite * (b + 0.3); los(H, zx, s.g, 1.4); }
  }
}
function los(H, zx, zg, tempo = 1, aufKante = false) {
  const s = H.s;
  if (s.kante && !aufKante) return vonKante(H);
  if (!aufKante) s.kanteZiel = null;
  s.zurMaus = false; s.stupsMaus = false; s.bell = 0; s.sabber = 0; s.spiel = null; s.akt = ''; s.aktT = 0;
  s.zx = zx; s.zg = zg; s.festD = null; s.laeuft = true; s.sitzZ = 0; s.tempo = tempo; s.krZ = 0;
  s.guckt = e.mausLust !== 'aus' && Math.random() < 0.25; s.kullerZ = 0;
}

function denke(H, dt) {
  const s = H.s;
  // In der Hand: stillhalten, große Augen
  if (s.spiel && !spielzeug.includes(s.spiel)) s.spiel = null;
  if (s.traegt && !spielzeug.includes(s.traegt)) s.traegt = null;
  if (s.griff) { s.kante = null; s.sprung = null; s.jagd = 0; }
  if (s.fang && s.hoch === 0 && !s.griff) { // nach dem Fangsprung gelandet: mit der Beute stolz davon, sonst hinterher
    const T = s.fang; s.fang = null;
    if (s.apport && s.apport.T === T) { /* bringt die Beute zum Mauszeiger */ }
    else if (s.traegt === T) { const rand = welt.breite / 2 - 1.2; s.zx = klemme(s.x + (2.5 + Math.random() * 3) * (Math.random() < 0.5 ? -1 : 1), -rand, rand); s.zg = s.g; s.laeuft = true; s.tempo = 1.25; s.timer = 0; s.wedelZ = 2; s.wedelT = 4; }
    else if (spielzeug.includes(T)) { los(H, T.x, 0, 1.8); s.spiel = T; }
  }
  if (s.griff) s.fang = null;
  if (s.griff || s.hoch > 0) { if (!s.fang) lassFallen(H); s.akt = ''; s.aktT = 0; s.spiel = null; s.laeuft = false; s.sitzZ = 0; s.schlafZ = 0; s.treff = 0; s.bell = 0; s.sabber = 0; s.guckt = false; s.kyZ = 0; s.kpZ = -0.1; s.krZ = 0.1; if (!s.flug) s.yawZ = 0; return; }
  // Sprung auf eine Fensterkante: Bogen nach oben
  if (s.sprung) {
    const sp = s.sprung; sp.t += dt; const u = Math.min(1, sp.t / (sp.d * 1.35)), p = Math.max(0, (u - 0.22) / 0.78), w = sp.g1 >= sp.g0 ? 1 - (1 - p) * (1 - p) : p * p; // das erste Fünftel duckt sich der Hund nur
    s.g = sp.g0 + (sp.g1 - sp.g0) * w + Math.sin(Math.PI * p) * 0.32; s.laeuft = false;
    if (u >= 1) s.landV = 3.2;
    if (u >= 1) { s.g = sp.g1; s.sprung = null; s.kante = sp.id; s.kanteF = sp.f; s.kx0 = sp.x0; s.guckt = true; s.timer = 1.5 + Math.random() * 2; }
    return;
  }
  // Auf der Kante: dem Fenster folgen; ist es weg oder zu Ende, fällt der Hund herunter
  if (s.kante) {
    const k = kanteVon(s);
    if (!k || !welt.frei) vonKante(H);
    else {
      s.kante = k.id;
      if (k.x0 !== s.kx0 && Math.abs(k.x0 - s.kx0) < 400) { const dx = (k.x0 - s.kx0) / e.groesse; s.x += dx; s.zx += dx; }
      s.kx0 = k.x0;
      const ziel = kanteHoehe(k, s);
      if (Math.abs(ziel - s.g) > 0.02) { s.g = ziel; s.zg = ziel; }
      if (s.x < kanteX(k.x0) + 0.25 || s.x > kanteX(k.x1) - 0.25) vonKante(H);
    }
  }
  // Jagen aus dem Menü: der Hund läuft dem Mauszeiger so lange hinterher, bis er gekrault wird
  if (s.apport) apportiere(H, dt);
  if (s.jagdSchutz > 0) s.jagdSchutz -= dt;
  if (s.dauerJagd && s.kante && !s.griff && !s.sprung) vonKante(H); // von der Fensterkante herunter, dann hinterher
  else if (s.dauerJagd && s.schlafZ === 0 && !s.griff && s.hoch === 0 && !s.sprung && s.kraul <= 0) {
    const rd = welt.breite / 2 - 1, zx = klemme(maus.wx + (s.jagdVersatz || 0), -rd, rd), zg = welt.frei ? klemme(maus.wy - s.grund - 0.6, 0, welt.hoehe) : s.g, d = Math.hypot(zx - s.x, zg - s.g);
    s.spiel = null; s.akt = ''; s.aktT = 0; s.guckt = true; s.zurMaus = false; s.jagd = 0; s.timer = Math.max(s.timer, 1);
    if (d > (s.laeuft ? 0.3 : 0.9)) { s.zx = zx; s.zg = zg; s.kanteZiel = null; s.festD = null; s.laeuft = true; s.tempo = d > 3 ? 2.2 : 1.5; s.sitzZ = 0; }
    else if (s.laeuft) { s.laeuft = false; s.zx = s.x; s.sitzZ = 1; s.wedelZ = 2; s.wedelT = 2; }
  }
  // Mauszeiger jagen: saust er nah vorbei, rennt ab und zu ein Hund hinterher und schnappt danach
  jagdPause -= dt / Math.max(1, hunde.length);
  if (s.jagd <= 0 && jagdPause <= 0 && e.mausLust !== 'aus' && s.akt !== 'nick' && !s.kante && s.g < 0.1 && s.schlafZ === 0 && s.kraul <= 0 && s.aktT <= 0 && !s.traegt && maus.tempo > 9 && Math.abs(maus.wx - s.x) < 4.5 && maus.ruhe < 2) { s.jagd = 2.4; jagdPause = (14 + Math.random() * 20) * (e.mausLust === 'viel' ? 0.35 : 1); }
  if (s.jagd > 0) {
    s.jagd -= dt;
    const rd = welt.breite / 2 - 1;
    s.zx = klemme(maus.wx, -rd, rd); s.zg = s.g; s.laeuft = true; s.tempo = 2.2; s.sitzZ = 0; s.spiel = null; s.guckt = true;
    if (Math.abs(s.zx - s.x) < 0.5) { s.jagd = 0; s.bell = 0.4; s.laeuft = false; s.timer = 1.2; }
  }
  s.mausT -= dt;
  // Bellen (stumm, ohne Schrift): das Maul klappt zwei-, dreimal auf
  if (s.bell > 0) s.bell -= dt;
  // Sabbern: Zunge raus, Tropfen fallen vom Maul
  if (e.probe === 'film') s.sabber = 0;
  if (s.sabber > 0) {
    s.sabber -= dt; s.tropf -= dt;
    if (s.tropf <= 0 && s.schlaf < 0.3) { s.tropf = 0.7 + Math.random() * 0.5; tropfen(H); }
  }
  if (maus.ruhe < 5) s.kreis = false;
  // Einschlafen, wenn am Rechner länger nichts passiert; jede Eingabe weckt.
  if (maus.ruhe > SCHLAF_NACH * (nacht() ? 0.5 : 1) && !s.laeuft && s.kraul <= 0 && !s.sprung) {
    if (s.schlafZ === 0 && sucheSchlafplatz(H)) return; // erst ins Körbchen oder in die Hütte
    s.platzAn = false;
    if (!s.kreis && !s.kante && s.schlafZ === 0) { s.kreis = true; lassFallen(H); tu(H, 'dreh', 2.2); s.sitzZ = 0; return; }
    if (s.akt === 'dreh' && s.aktT > 0) return;
    lassFallen(H); s.akt = ''; s.aktT = 0; s.spiel = null;
    s.schlafZ = 1; s.sitzZ = 0; s.guckt = false; s.treff = 0; s.krZ = 0.12; s.kyZ = s.ph0 > 3 ? 0.45 : -0.45; s.kpZ = 0.32; s.yawZ = s.platz && s.platz.platz === 'huette' ? 0 : klemme(s.yawZ, -0.5, 0.5);
    s.zzz -= dt;
    if (s.zzz <= 0 && s.schlaf > 0.8) { s.zzz = 1.9; wolke(H, 'z', 'zzz'); }
    return;
  }
  if (s.schlafZ === 1 && !s.platzAn) { s.platz = null; s.platzN = 0; s.muede = Math.min(s.muede || 0, 0.3); setTimeout(() => { if (!s.griff && !s.laeuft && s.hoch === 0 && s.kraul <= 0) { tu(H, 'streck', 2.8); s.sitzZ = 0; } }, 1100 + Math.random() * 1500); // nach dem Aufwachen erst einmal strecken
    s.schlafZ = 0; s.guckt = true; s.hop = 0.35; s.timer = 3; s.krZ = 0; }
  if (s.kraul > 0) {
    s.kraul -= dt; s.laeuft = false; s.guckt = true; s.timer = Math.max(s.timer, 1.5); s.kraulD += dt;
    if (RUECKENROLLE && s.kraulD > 4.2 && !s.rueckZ) { s.rueckZ = 1; s.rueckSeite = Math.random() < 0.5 ? 1 : -1; s.yawZ = s.rueckSeite * 0.95; }
    if (s.rueckZ) { s.sitzZ = 0; s.kyZ = 0; s.kpZ = 0; s.yawZ = s.rueckSeite * 1.2; }
  } else { s.kraulD = Math.max(0, s.kraulD - dt * 2); if (s.rueckZ) { s.rueckZ = 0; s.timer = 1.6; } }
  // Beschnuppern: einander zuwenden, schnüffeln, wedeln
  if (s.treff > 0) {
    s.treff -= dt;
    if (s.partner && hunde.includes(s.partner)) {
      const seite = Math.sign(s.partner.s.x - s.x) || 1;
      s.laeuft = false; s.sitzZ = 0; s.yawZ = seite * 1.15; s.kyZ = seite * 0.2; s.krZ = 0;
      s.kpZ = 0.1 + Math.sin(performance.now() / 1000 * 11 + s.ph0) * 0.09;
      return;
    }
    s.treff = 0;
  }
  s.timer -= dt;
  const dxm = maus.wx - s.x, dym = maus.wy - s.grund - (s.g + 1.15);
  const ruht = s.schlafZ > 0 || !!s.grab || !!s.rueckZ || ['friss', 'trink', 'buddel', 'nag', 'nick', 'guckloch', 'platz'].includes(s.akt); // schlafen, buddeln, fressen: der Mauszeiger ist dann egal
  if (!ruht && s.mausT <= 0 && mausPause <= 0 && s.kraul <= 0 && e.mausLust !== 'aus' && s.akt !== 'nick') {
    const rand = welt.breite / 2 - 1, oft = e.mausLust === 'viel' ? 0.35 : 1;
    s.mausT = (35 + Math.random() * 60) * oft; mausPause = (5 + Math.random() * 7) * oft; // der nächste Hund folgt erst später
    los(H, klemme(maus.wx + (Math.random() - 0.5) * 2.2, -rand, rand), klemme(maus.wy - s.grund - 0.6, 0, welt.hoehe), 1.3);
    s.zurMaus = true; s.guckt = true;
  }
  // Steht der Mauszeiger länger still, kommt ein Hund hin und bettelt
  if (e.mausLust !== 'aus' && stupsPause <= 0 && maus.ruhe > (e.mausLust === 'viel' ? 6 : 12) && maus.ruhe < 90 && bereit(H) && !s.laeuft && s.aktT <= 0 && s.kraul <= 0 && s.treff <= 0
    && Math.abs(maus.wx) < welt.breite / 2 - 1 && maus.wy - s.grund < 3.4 && Math.abs(dxm) < 7) {
    const rand = welt.breite / 2 - 1;
    stupsPause = (e.mausLust === 'viel' ? 25 : 60) + Math.random() * 40;
    los(H, klemme(maus.wx + (s.x < maus.wx ? -0.3 : 0.3), -rand, rand), 0, 1.3); s.stupsMaus = true; s.guckt = true;
  }
  // Ein schneller Mauspfeil in der Nähe weckt die Aufmerksamkeit.
  if (!ruht && !s.laeuft && !s.guckt && e.mausLust !== 'aus' && Math.hypot(dxm, dym) < 5 && maus.tempo > 5) {
    s.guckt = true; s.hop = 0.35; s.timer = Math.max(s.timer, 3); s.kullerZ = Math.random() < 0.6 ? 1 : 0;
    s.krZ = Math.random() < 0.5 ? (Math.random() < 0.5 ? 0.26 : -0.26) : 0;
  }
  if (s.laeuft) {
    if (s.spiel) { const rd = welt.breite / 2 - 1; s.zx = klemme(s.spiel.x + (s.x < s.spiel.x ? -0.75 : 0.75), -rd, rd); s.zg = 0; } // dem Spielzeug hinterher
    { // Macht ein anderer Hund Männchen an der Scheibe, läuft keiner vor ihm durch: der Weg endet vor seinem Platz
      const S = anScheibe(H);
      if (S) {
        const b = platzBreite(H, S), l = S.s.x - b, r = S.s.x + b;
        if (s.x > l && s.x < r) { s.zx = s.x < S.s.x ? l - 0.05 : r + 0.05; s.zg = s.g; s.spiel = null; }
        else if (s.x <= l && s.zx > l) { s.zx = l; s.spiel = null; }
        else if (s.x >= r && s.zx < r) { s.zx = r; s.spiel = null; }
      }
    }
    const dx = s.zx - s.x, dg = s.zg - s.g, d = Math.hypot(dx, dg);
    if (s.festD == null || d < s.festD - 0.04 || d > s.festD + 0.5) { s.festD = d; s.festT = 0; } else s.festT += dt;
    if (s.festT > 1.5 && d >= 0.06) { s.festD = null; s.kanteZiel = null; s.spiel = null; s.leck = null; s.zurMaus = false; pause(H); }
    else if (d < 0.06 && s.spiel) ankunft(H);
    else if (d < 0.06 && s.kanteZiel) {
      const k = desk.kanten.find(a => a.id === s.kanteZiel); s.kanteZiel = null; s.laeuft = false;
      if (k && s.x > kanteX(k.x0) + 0.3 && s.x < kanteX(k.x1) - 0.3) { const g1 = kanteHoehe(k, s); s.sprung = { t: 0, d: 0.35 + Math.min(0.5, g1 * 0.07), g0: s.g, g1, id: k.id, f: k.fenster, x0: k.x0 }; s.sitzZ = 0; }
      else pause(H);
    }
    else if (d < 0.06 && s.stupsMaus) { // beim ruhenden Mauszeiger angekommen: betteln
      const oben = maus.wy - s.grund > 1.5; pause(H); s.stupsMaus = false;
      tu(H, oben ? 'maenn' : 'pfote', e.probe === 'stups' ? 9 : oben ? 4 : 3.6); s.sitzZ = oben ? 0 : 1; s.wedelZ = 2; s.wedelT = 5; wolke(H, '❔', 'wunsch');
    }
    else if (d < 0.06) {
      const gerufen = s.tempo > 1.5 || s.zurMaus; s.zurMaus = false; pause(H);
      if (gerufen) { s.guckt = true; s.sitzZ = 1; s.hop = 0.35; s.kullerZ = 1; s.sabber = 0; if (Math.random() < 0.35 * Math.min(1.6, H.c.bellLust ?? 1)) belle(H); }
    }
    else {
      const zielV = s.tempo * tagesTempo() * 1.05 * Math.min(1, d / 0.7 + 0.15);
      s.vIst = (s.vIst || 0) + klemme(zielV - (s.vIst || 0), -5 * dt, 3.5 * dt);
      const v = Math.min(d, s.vIst * dt);
      s.x += dx / d * v; s.g += dg / d * v;
      let y = Math.atan2(dx, -dg);
      if (Math.abs(y) < Math.PI * 0.7) y *= 0.8; // beim Seitwärtslaufen bleibt das Gesicht etwas zu sehen
      s.yawZ = y;
    }
  } else if (s.timer <= 0) {
    const andere = hunde.filter(A => A !== H), ziel = andere[Math.floor(Math.random() * andere.length)], rand = welt.breite / 2 - 1;
    const frei = desk.kanten.filter(k => kanteX(k.x1) - kanteX(k.x0) > 1.6 && kanteHoehe(k, s) > 1.2 && kanteHoehe(k, s) < innerHeight / e.groesse - s.grund - 1.6);
    if (s.kante) {
      const k = kanteVon(s), w = Math.random();
      if (!k) vonKante(H);
      else if (w < 0.5) los(H, kanteX(k.x0) + 0.5 + Math.random() * Math.max(0.1, kanteX(k.x1) - kanteX(k.x0) - 1), s.g, 0.8, true); // auf der Kante spazieren
      else if (w < 0.62 && e.stupsen) { tu(H, 'kratz', 1.6); s.sitzZ = 1; window.hunde.stups(k.fenster, Math.random() < 0.5 ? -24 : 24); }                // Fenster anstupsen
      else if (w < 0.74) pause(H);
      else if (w < 0.88) tu(H, 'platz', 8 + Math.random() * 8); // legt sich hin und lässt die Pfoten über den Rand hängen
      else vonKante(H);
    }
    else if (e.tagesform !== false && (s.muede || 0) >= 1 && s.g < 0.1) nickerchen(H);
    else if (s.hunger >= 1 && s.g < 0.1 && zumNapf(H, 'napf')) { /* frisst von selbst */ }
    else if (s.durst >= 1 && s.g < 0.1 && zumNapf(H, 'wasser')) { /* trinkt von selbst */ }
    else if (welt.frei && frei.length && s.g < 0.1 && !s.traegt && Math.random() < 0.4) {
      const k = frei[Math.floor(Math.random() * frei.length)];
      los(H, kanteX(k.x0) + 0.5 + Math.random() * Math.max(0.1, kanteX(k.x1) - kanteX(k.x0) - 1), s.g); s.kanteZiel = k.id;
    }
    else if (desk.papierkorb && Math.random() < 0.07 && geheZumKorb(H)) { /* unterwegs zum Papierkorb */ }
    else if (andere.length && Math.random() < 0.16 && beginneZerren(H)) { /* unterwegs zum Seil */ }
    else if ((nacht() && Math.random() < 0.3) || (abend() && e.tagesform !== false && Math.random() < 0.15)) tu(H, 'gaehn', 2.2);
    else if (morgen() && s.g < 0.1 && Math.random() < 0.25) { tu(H, 'streck', 2.8); s.sitzZ = 0; }
    else if (spielzeug.some(A => !A.vergraben && !A.platz) && Math.random() < 0.45) { const da = spielzeug.filter(A => !A.vergraben && !A.platz), T = da[Math.floor(Math.random() * da.length)]; los(H, T.x, 0, 1.2); s.spiel = T; }
    else if (ziel && treffPause <= 0 && Math.random() < 0.3) los(H, klemme(ziel.s.x + (s.x < ziel.s.x ? -1.9 : 1.9), -rand, rand), ziel.s.g);
    else if (Math.random() < 0.7) {
      // Näpfe, Spielzeug und Maus ziehen die Hunde immer wieder auf denselben Bildschirm: jedes zweite freie Ziel liegt deshalb bewusst auf dem Bildschirm mit den wenigsten Hunden
      let zx = (Math.random() - 0.5) * (welt.breite - 2.4);
      if (e.flaechen && e.flaechen.length > 1 && Math.random() < 0.5) {
        const wx = px => (px - innerWidth / 2) / e.groesse, auf = (k, x) => x >= wx(k.x0) && x <= wx(k.x1);
        const andere = e.flaechen.filter(k => !auf(k, s.x)).map(k => [hunde.filter(A => auf(k, A.s.x)).length + Math.random() * 0.5, k]).sort((a, b) => a[0] - b[0]);
        if (andere.length) { const k = andere[0][1], a = wx(k.x0) + 1.2, b = wx(k.x1) - 1.2; if (b > a) zx = klemme(a + Math.random() * (b - a), -rand, rand); }
      }
      los(H, zx, welt.frei ? Math.random() * welt.hoehe : 0);
    }
    else pause(H);
  }
  if (ruht) s.guckt = false; // wer schläft, buddelt, frisst oder trinkt, dreht sich nicht zum Mauszeiger
  if (s.guckt) {
    const yw = Math.atan2(dxm, 1.8);
    const wk = winkel(yw - s.yaw);
    s.kyZ = Math.abs(wk) > 2.3 ? Math.sign(s.kyZ || wk) * 1.15 : klemme(wk, -1.15, 1.15); // liegt das Ziel hinter dem Hund, bleibt der Kopf auf seiner Seite statt umzuschlagen
    s.kpZ = klemme(-Math.atan2(dym, Math.hypot(dxm, 1.8)), -0.7, 0.4);
    if (!s.laeuft) s.yawZ = klemme(yw * 0.45, -0.7, 0.7);
  } else {
    s.umT -= dt;
    if (s.umT <= 0) { s.umT = 1.2 + Math.random() * 2.2; s.kyFrei = (Math.random() - 0.5) * 1.1; s.kpFrei = (Math.random() - 0.5) * 0.3; }
    s.kyZ = s.kyFrei * (s.laeuft ? 0.25 : 1); s.kpZ = s.kpFrei * (s.laeuft ? 0.3 : 1);
    if (desk.tippt && desk.vorn && !s.laeuft && Math.sin(performance.now() / 4000 + s.ph0 * 3) > 0.2) { // nicht alle gleichzeitig
      const vx = kanteX(desk.vorn.x) - s.x, vy = (innerHeight - desk.vorn.y) / e.groesse - s.grund - s.g - 1;
      s.kyZ = klemme(winkel(Math.atan2(vx, 1.8) - s.yaw), -1.1, 1.1); s.kpZ = klemme(-Math.atan2(vy, Math.hypot(vx, 1.8)), -0.6, 0.3); s.krZ = s.ph0 > 3 ? 0.2 : -0.2;
    }
    if (!s.laeuft) s.yawZ = klemme(s.yawZ, -0.5, 0.5);
  }
  if (s.traegt) { s.kyZ *= 0.3; s.kpZ = -0.08; }
  if (s.platzAn && !(s.aktT > 0 && (s.akt === 'platz' || s.akt === 'nick'))) { s.platzAn = false; s.schlafZ = 0; }
  // Einlagen überschreiben Kopf und Blick
  if (s.aktT > 0) {
    s.aktT -= dt;
    const a = s.akt, zeit = performance.now() / 1000;
    if (a === 'schau' || a === 'schiel') { s.yawZ = klemme(s.yawZ, -0.4, 0.4); s.kyZ = -s.yaw; s.kpZ = -0.14; s.krZ = a === 'schau' ? 0.2 : 0; }
    if (a === 'kratz') { s.kyZ = 0.25; s.kpZ = 0.15; s.krZ = -0.32; }
    if (a === 'dreh') { s.yawZ = s.yaw + 1.0; s.kyZ = 0.6; s.kpZ = 0.25; }
    if (a === 'gaehn') { s.kpZ = -0.38; s.kyZ *= 0.3; }
    if (a === 'streck') { s.kpZ = -0.3; s.kyZ = 0; s.krZ = 0; if (Math.abs(s.yawZ) < 0.7) s.yawZ = s.ph0 > 3 ? 0.95 : -0.95; } // von der Seite sieht man die Verbeugung
    if (a === 'schuettel') { s.kyZ = 0; s.kpZ = 0; }
    if (a === 'sitzT' || a === 'pfote') { s.sitzZ = 1; s.yawZ = klemme(s.yawZ, -0.3, 0.3); s.kyZ = -s.yaw; s.kpZ = -0.12; s.kullerZ = 1; }
    if (a === 'platz') { s.schlafZ = 1; s.sitzZ = 0; s.platzAn = true; s.kyZ = -s.yaw * 0.6; s.kpZ = s.kante ? 0.3 : 0.05; if (s.kante) s.yawZ = 0; }
    if (a === 'nick') { // Nickerchen: liegt mit geschlossenen Augen, bis es ausgeschlafen ist
      s.schlafZ = 1; s.sitzZ = 0; s.platzAn = true; s.kyZ = s.ph0 > 3 ? 0.45 : -0.45; s.kpZ = 0.32; s.krZ = 0.12;
      s.yawZ = s.platz && s.platz.platz === 'huette' ? 0 : klemme(s.yawZ, -0.5, 0.5);
      s.zzz -= dt; if (s.zzz <= 0 && s.schlaf > 0.8) { s.zzz = 1.9; wolke(H, 'z', 'zzz'); }
    }
    if (a === 'zerr') { s.kyZ = Math.sin(zeit * 13 + s.ph0) * 0.14; s.kpZ = 0.2; s.sitzZ = 0; }
    if (a === 'schnueff') { s.yawZ = s.korbYaw; s.kyZ = Math.sin(zeit * 3) * 0.12; s.kpZ = (s.korbTief ? 0.3 : -0.2) + Math.sin(zeit * 14) * 0.06; s.sitzZ = 0; }
    if (a === 'buddel') { s.kyZ = 0; s.kpZ = 0.5; s.sitzZ = 0; }
    if (a === 'guckloch') { s.kyZ = 0; s.kpZ = 0.5; s.sitzZ = 0; }
    if (a === 'nies') { const u = 1 - s.aktT / 1.2; s.kyZ = 0; s.kpZ = u < 0.55 ? -0.35 * u / 0.55 : 0.6 * Math.max(0, 1 - (u - 0.55) / 0.2); }
    if (a === 'schleck') { s.yawZ = 0; s.sitzZ = 0; s.guckt = false; s.kyZ = Math.sin(zeit * 3.2 + s.ph0) * 0.12; s.kpZ = -0.08 + Math.sin(zeit * 6.5) * 0.2; s.krZ = Math.sin(zeit * 1.3 + s.ph0) * 0.1; s.kullerZ = 1; }
    if (a === 'scheibe' || a === 'maenn') { s.yawZ = 0; s.sitzZ = 0; s.guckt = false; s.kyZ = 0; s.kpZ = -0.1; s.krZ = Math.sin(zeit * 1.3 + s.ph0) * 0.14; s.kullerZ = 1; }
    if (a === 'friss' || a === 'trink') {
      s.kyZ = 0; s.sitzZ = 0; s.kpZ = (s.napf ? -0.13 - (s.napfHeb || 0) : 0) + (a === 'friss' ? 0.62 + Math.sin(zeit * 11) * 0.09 : 0.6 + Math.sin(zeit * 7) * 0.05); // am Napf bleibt die Nase über dem Rand
      s.spritzT = (s.spritzT ?? 0.5) - dt;
      if (s.spritzT <= 0 && s.beug > 0.7) { s.spritzT = a === 'friss' ? 0.1 + Math.random() * 0.1 : 0.14 + Math.random() * 0.12; spritze(H, a === 'trink'); }
    }
    if (a === 'pinkel') {
      s.yawZ = s.seite * 1.15; s.kyZ = -s.yaw * 0.5; s.kpZ = -0.05; s.sitzZ = 0;
      if (s.sitz > 0.12) { s.aktT = Math.max(s.aktT, 3); s.tropf = 0.6; } else s.tropf -= dt; // nie im Sitzen: erst aufstehen, dann das Bein heben
      if (s.tropf <= 0 && s.aktT > 0.5) { s.tropf = 0.11; pinkle(H); }
    }
    if ((a === 'friss' || a === 'trink') && s.napf) { s.yawZ = 0; s.kyZ = 0; s.krZ = 0; s.x += (s.napf.x - s.x) * Math.min(1, dt * 7); s.zx = s.x; } // der Napf steht genau zwischen den Vorderpfoten
    if (a === 'nag') { s.kyZ = 0; s.kpZ = 0.42 + Math.sin(zeit * 9) * 0.09; s.krZ = Math.sin(zeit * 4.5) * 0.12; }
    if (s.aktT <= 0) { s.krZ = 0; if (a === 'dreh') s.yawZ = 0; s.akt = ''; s.napf = null;
      if (a === 'nick') { s.muede = 0; s.platz = null; s.platzN = 0; s.timer = 4; setTimeout(() => { if (!s.griff && !s.laeuft && s.hoch === 0 && s.aktT <= 0) { tu(H, 'streck', 2.8); s.sitzZ = 0; } }, 900); } }
  }
}
// Beim Spielzeug angekommen: Ball und Ente anstupsen, am Knochen nagen
function ankunft(H) {
  const s = H.s, T = s.spiel, seite = Math.sign(T.x - s.x) || 1;
  pause(H);
  if (T.griff || T.getragen || T.hoch > 1) return;
  s.yawZ = seite * 1.15; s.sitzZ = 0; s.sabber = 0; s.bell = 0; s.akt = ''; s.aktT = 0; s.guckt = false;
  if (T.platz) return;
  if (s.apport && s.apport.T === T && !T.fest) { s.traegt = T; T.getragen = H; T.vx = T.vy = 0; s.apport.phase = 'bring'; return; } // aufnehmen und zurückbringen
  if (T.fest) { if (T.fuell > 0.05 && (!T.hund || T.hund === H.c.id)) { s.napf = T; s.yawZ = 0; tu(H, T.art === 'napf' ? 'friss' : 'trink', 4); if (T.art === 'napf') s.hunger = 0; else s.durst = 0; T.fuell = Math.max(0, T.fuell - 0.25); } return; }
  if (s.g < 0.1 && !s.kante && !s.apport && Math.random() < (T.art === 'knochen' ? 0.3 : 0.14)) return beginneVergraben(H, T); // jedes Spielzeug kann vergraben werden, der Knochen am liebsten
  const wurf = Math.random(), rand = welt.breite / 2 - 1.2;
  if (wurf < (T.kuschel ? 0.75 : T.art === 'knochen' || T.nagbar ? 0.5 : 0.4)) {
    // ins Maul nehmen und stolz herumtragen
    s.traegt = T; T.getragen = H; T.vx = T.vy = 0;
    const weit = (2.5 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1);
    s.zx = klemme(s.x + weit, -rand, rand); s.zg = welt.frei ? Math.random() * welt.hoehe * 0.3 : 0;
    s.laeuft = true; s.tempo = 1.25; s.timer = 0;
    return;
  }
  if (T.art === 'knochen' || T.nagbar) { tu(H, 'nag', 4.5); s.sitzZ = 1; return; }
  // anstupsen: das Spielzeug fliegt los, der Hund (oder ein zweiter) rennt hinterher
  T.vx = seite * (2.2 + Math.random() * 3); T.vy = 2.8 + Math.random() * 2.2;
  const mit = hunde.filter(A => A !== H && A.s.schlafZ === 0 && !A.s.laeuft && !A.s.griff && A.s.hoch === 0 && A.s.aktT <= 0 && A.s.kraul <= 0 && A.s.treff <= 0);
  if (mit.length && Math.random() < 0.5) { const A = mit[Math.floor(Math.random() * mit.length)]; los(A, T.x, 0, 1.6); A.s.spiel = T; }
  if (Math.random() < 0.75) { s.spiel = T; s.laeuft = true; s.tempo = 1.5; }
  else s.timer = 1.2 + Math.random() * 1.5;
}

// ---------- Extras ----------
let treffPause = 15, mausPause = 0, stupsPause = 20, griffHund = null, griffStart = null;

// Bildschirmpunkt des Mauls (für Tropfen)
function maulPunkt(H) {
  _v.set(0, -0.37, 0.5 + H.schn).applyMatrix4(H.kc.matrixWorld).project(kamera);
  return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (1 - (_v.y * 0.5 + 0.5)) * innerHeight };
}
// Krümel (Fressen) oder Wasserspritzer (Trinken): fliegen vom Maul in kleinen Bögen nach links und rechts weg
let spritzSeite = 1;
function spritze(H, wasser) {
  const p = maulPunkt(H), ppu = e.groesse, boden = innerHeight - (H.s.grund + H.s.g - 0.02) * ppu;
  for (let i = 0; i < (wasser ? 1 : 2); i++) {
    spritzSeite = -spritzSeite;
    const d = document.createElement('i'), gr = Math.max(3, ppu * (wasser ? 0.045 : 0.035) * (0.7 + Math.random() * 0.6));
    const dx = spritzSeite * ppu * (0.22 + Math.random() * 0.4), hoch = ppu * (0.12 + Math.random() * 0.22), fall = Math.max(4, boden - p.y - gr);
    d.style.cssText = 'position:fixed;pointer-events:none;left:' + (p.x - gr / 2) + 'px;top:' + (p.y - gr * 0.5) + 'px;width:' + gr + 'px;height:' + (wasser ? gr * 1.25 : gr) + 'px;'
      + (wasser ? 'border-radius:50% 50% 50% 50% / 62% 62% 38% 38%;background:linear-gradient(#e9f6ff,#9fd0f2);border:1px solid rgba(60,120,170,.55)'
        : 'border-radius:' + (30 + Math.random() * 20) + '%;background:' + ['#8a5a33', '#a06a3c', '#6f4526'][Math.floor(Math.random() * 3)] + ';border:1px solid rgba(60,35,15,.5)');
    document.body.append(d);
    const dauer = 520 + Math.random() * 260, dreh = spritzSeite * (120 + Math.random() * 240);
    d.animate([
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.2,.6,.5,1)' },
      { transform: 'translate(' + dx * 0.5 + 'px,' + -hoch + 'px) rotate(' + dreh * 0.5 + 'deg)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'translate(' + dx + 'px,' + fall + 'px) rotate(' + dreh + 'deg)', opacity: 1, offset: 0.92 },
      { transform: 'translate(' + dx + 'px,' + fall + 'px) rotate(' + dreh + 'deg)', opacity: 0 }], { duration: dauer, fill: 'forwards' });
    tropfenListe.push({ d, H });
    setTimeout(() => d.remove(), dauer + 40);
  }
}
// Erdbrocken beim Buddeln: fliegen von den Vorderpfoten nach hinten und zu beiden Seiten weg
function erde(H) {
  const ppu = e.groesse, boden = innerHeight - (H.s.grund + H.s.g - 0.02) * ppu;
  _v.set(0, -0.45 - H.tief, 0.1).applyMatrix4(H.beine[Math.random() < 0.5 ? 0 : 1].matrixWorld).project(kamera);
  const x = (_v.x * 0.5 + 0.5) * innerWidth, y = Math.min(boden - 3, (1 - (_v.y * 0.5 + 0.5)) * innerHeight);
  const hinten = -Math.sign(Math.sin(H.s.yaw)) || (Math.random() < 0.5 ? -1 : 1);
  for (let i = 0; i < 2; i++) {
    const d = document.createElement('i'), gr = Math.max(3, ppu * 0.045 * (0.6 + Math.random() * 0.9));
    const ri = Math.random() < 0.75 ? hinten : -hinten, dx = ri * ppu * (0.3 + Math.random() * 0.9), hoch = ppu * (0.25 + Math.random() * 0.5);
    d.style.cssText = 'position:fixed;pointer-events:none;left:' + (x - gr / 2) + 'px;top:' + (y - gr / 2) + 'px;width:' + gr + 'px;height:' + gr * (0.7 + Math.random() * 0.3) + 'px;border-radius:' + (30 + Math.random() * 20) + '%;background:'
      + ['#5b3d24', '#6e4a2b', '#4a3120', '#7a5533'][Math.floor(Math.random() * 4)] + ';border:1px solid rgba(40,25,12,.5)';
    document.body.append(d);
    const dauer = 600 + Math.random() * 350, dreh = ri * (150 + Math.random() * 300);
    d.animate([
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.2,.6,.5,1)' },
      { transform: 'translate(' + dx * 0.5 + 'px,' + -hoch + 'px) rotate(' + dreh * 0.5 + 'deg)', opacity: 1, offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'translate(' + dx + 'px,' + (boden - y) + 'px) rotate(' + dreh + 'deg)', opacity: 1, offset: 0.9 },
      { transform: 'translate(' + dx + 'px,' + (boden - y) + 'px) rotate(' + dreh + 'deg)', opacity: 0 }], { duration: dauer, fill: 'forwards' });
    tropfenListe.push({ d, H });
    setTimeout(() => d.remove(), dauer + 40);
  }
}
function tropfen(H) {
  const p = maulPunkt(H), d = document.createElement('i');
  const boden = innerHeight - (H.s.grund + H.s.g - 0.02) * e.groesse;
  d.className = 'tropfen';
  d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  d.style.setProperty('--weg', Math.max(10, boden - p.y) + 'px');
  d.style.setProperty('--gr', Math.max(0.6, e.groesse / 100).toFixed(2));
  document.body.append(d);
  tropfenListe.push({ d, H });
  setTimeout(() => d.remove(), 1500);
}
const tropfenListe = [];
// Gelbe Tropfen unter dem Bauch und eine kleine Pfütze, die wieder verschwindet
function pinkle(H) {
  _v.set(0, -0.15, 0.15).applyMatrix4(H.rumpf.matrixWorld).project(kamera);
  const x = (_v.x * 0.5 + 0.5) * innerWidth, y = (1 - (_v.y * 0.5 + 0.5)) * innerHeight, boden = innerHeight - (H.s.grund + H.s.g - 0.02) * e.groesse;
  const d = document.createElement('i');
  d.className = 'tropfen';
  d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.background = '#f3d54a'; d.style.borderColor = 'rgba(170,130,20,.6)';
  d.style.setProperty('--weg', Math.max(8, boden - y) + 'px'); d.style.setProperty('--gr', Math.max(0.5, e.groesse / 140).toFixed(2));
  document.body.append(d);
  tropfenListe.push({ d, H });
  setTimeout(() => d.remove(), 1500);
  if (H.s.pfuetze) return;
  H.s.pfuetze = true;
  const p = document.createElement('i'), b = 0.7 * e.groesse, h = 0.13 * e.groesse;
  p.style.cssText = 'position:fixed;z-index:-1;pointer-events:none;border-radius:50%;background:rgba(240,205,60,.8);transform:scale(.1);transition:transform 2.6s ease-out,opacity 3s ease-in 5s;'
    + 'left:' + (x - b / 2) + 'px;top:' + (boden - h / 2) + 'px;width:' + b + 'px;height:' + h + 'px';
  document.body.append(p);
  requestAnimationFrame(() => requestAnimationFrame(() => { p.style.transform = 'scale(1)'; p.style.opacity = '0'; }));
  setTimeout(() => p.remove(), 8600);
}
function verdeckeTropfen() {
  const ppu = e.groesse;
  for (let i = tropfenListe.length - 1; i >= 0; i--) {
    const { d, H } = tropfenListe[i];
    if (!d.isConnected) { tropfenListe.splice(i, 1); continue; }
    const r = d.getBoundingClientRect(), px = r.left + r.width / 2, py = r.top + r.height / 2;
    const verdeckt = hunde.some(A => {
      if (A === H || A.root.position.z <= H.root.position.z) return false;
      const dx = (px - (innerWidth / 2 + A.s.x * ppu)) / (0.66 * ppu), dy = (py - (innerHeight - (A.s.grund + A.s.g + A.s.hoch + 0.85) * ppu)) / (0.95 * ppu);
      return dx * dx + dy * dy < 1;
    });
    d.style.visibility = verdeckt ? 'hidden' : '';
  }
}

function kopfPunkt(H) {
  const ppu = e.groesse;
  return { x: innerWidth / 2 + H.s.x * ppu, y: innerHeight - (H.s.grund + H.s.g + 1.55 - 0.45 * H.s.schlaf) * ppu };
}
// Kleine aufsteigende Zeichen über dem Kopf (Zzz, Herzen)
function wolke(H, zeichen, klasse) {
  const p = kopfPunkt(H), d = document.createElement('span');
  p.y -= H.s.hoch * e.groesse;
  d.className = 'wolke ' + klasse; d.textContent = zeichen;
  d.style.left = (p.x + (Math.random() - 0.5) * 40 + 30) + 'px'; d.style.top = (p.y - 20) + 'px';
  d.style.fontSize = Math.round(e.groesse * 0.3) + 'px';
  document.body.append(d);
  setTimeout(() => d.remove(), 1900);
}
function begegne(dt) {
  treffPause -= dt; mausPause -= dt; stupsPause -= dt;
  if (treffPause > 0) return;
  const frei = H => H.s.schlafZ === 0 && H.s.kraul <= 0 && H.s.tempo < 1.5 && H.s.treff <= 0 && !H.s.griff && H.s.hoch === 0 && !H.s.zurMaus;
  for (let i = 0; i < hunde.length; i++) for (let j = i + 1; j < hunde.length; j++) {
    const a = hunde[i], b = hunde[j], abstand = Math.abs(a.s.x - b.s.x);
    if (frei(a) && frei(b) && abstand < 2.2 && abstand > 1.6 && Math.abs(a.s.g - b.s.g) < 0.4) {
      treffPause = 50;
      a.s.partner = b; b.s.partner = a;
      for (const H of [a, b]) { H.s.treff = 3.4; H.s.laeuft = false; H.s.guckt = false; H.s.timer = 1 + Math.random() * 2; H.s.hop = 0.35; }
      return;
    }
  }
}
function treffer(px, py) {
  const ppu = e.groesse;
  for (const H of hunde) {
    // Die Fläche reicht vom Boden bis über Kopf und Hut – gegriffen wird meist am Kopf oder Nacken
    const dx = (px - (innerWidth / 2 + H.s.x * ppu)) / (0.95 * ppu * H.gr);
    const dy = (py - (innerHeight - (H.s.grund + H.s.g + H.s.hoch + 1.2 * H.gr) * ppu)) / (1.45 * ppu * H.gr);
    if (dx * dx + dy * dy < 1) return H;
  }
  return null;
}
const RUECKENROLLE = false; // abgeschaltet: die Rückenlage sah nicht echt genug aus
// Kraulen heißt: über dem Hund auf und ab streichen (zwei Richtungswechsel kurz nacheinander)
// Apportieren: Ball, Frisbee und Stöckchen holt der Hund, bringt sie zum Mauszeiger, lässt sie fallen, wedelt wild und schaut mit glänzenden Augen.
// Wird innerhalb von fünf Sekunden wieder geworfen, rennt derselbe Hund erneut los.
const APPORT = ['ball', 'frisbee', 'stock'];
function schickeHolen(T) {
  if (!APPORT.includes(T.art)) return null;
  const kann = A => A.s.schlafZ === 0 && !A.s.griff && A.s.hoch === 0 && !A.s.dauerJagd && !A.s.flug;
  const H = T.holer && hunde.includes(T.holer) && kann(T.holer) ? T.holer : hunde.filter(kann).sort((a, b) => Math.abs(a.s.x - T.x) - Math.abs(b.s.x - T.x))[0];
  if (!H) return null;
  for (const A of hunde) if (A.s.apport && A.s.apport.T === T && A !== H) A.s.apport = null;
  H.s.apport = { T, phase: 'hin', t: 0 }; T.holer = H; H.s.kullerZ = 0;
  if (H.s.kante) vonKante(H); else { los(H, T.x, 0, 2); H.s.spiel = T; }
  return H;
}
function apportiere(H, dt) {
  const s = H.s, A = s.apport, T = A.T;
  if (!spielzeug.includes(T) || s.schlafZ || s.dauerJagd || (T.getragen && T.getragen !== H) || T.vergraben) { s.apport = null; if (T.holer === H) T.holer = null; return; }
  if (s.griff || s.hoch > 0 || s.sprung || s.kante) return;
  if (A.phase === 'hin') {
    if (s.traegt === T) { A.phase = 'bring'; return; }
    if (T.griff) return; // liegt wieder in der Hand: abwarten
    if (!s.laeuft || s.spiel !== T || Math.abs(s.zx - T.x) > 0.6) { const rd = welt.breite / 2 - 0.8; s.zx = klemme(T.x, -rd, rd); s.zg = 0; s.laeuft = true; s.tempo = 2; s.sitzZ = 0; s.spiel = T; s.akt = ''; s.aktT = 0; s.guckt = false; s.kanteZiel = null; s.festD = null; }
    s.timer = Math.max(s.timer, 1);
  } else if (A.phase === 'bring') {
    if (s.traegt !== T) { A.phase = T.griff ? 'wart' : 'hin'; A.t = 5; return; }
    const rd = welt.breite / 2 - 1, zx = klemme(maus.wx, -rd, rd), zg = welt.frei ? klemme(maus.wy - s.grund - 0.6, 0, welt.hoehe) : s.g, d = Math.hypot(zx - s.x, zg - s.g);
    s.spiel = null; s.akt = ''; s.aktT = 0; s.timer = Math.max(s.timer, 1);
    if (d > 0.9) { s.zx = zx; s.zg = zg; s.laeuft = true; s.tempo = 1.7; s.sitzZ = 0; s.guckt = false; s.kanteZiel = null; s.festD = null; }
    else { // abgeliefert: fallen lassen und erwartungsvoll warten
      lassFallen(H); T.vx *= 0.4; s.laeuft = false; s.zx = s.x; A.phase = 'wart'; A.t = 5; s.hop = 0.35; s.wedelT = 5.5;
    }
  } else { // wartet auf den nächsten Wurf
    if (!T.griff) A.t -= dt; else A.t = Math.max(A.t, 5);
    s.laeuft = false; s.guckt = e.mausLust !== 'aus' || true; s.kullerZ = 1; s.wedelZ = 3; s.wedelT = Math.max(s.wedelT || 0, 0.5); s.sitzZ = 0; s.spiel = null; s.timer = Math.max(s.timer, 0.6);
    if (A.t <= 0) { s.apport = null; s.kullerZ = 0; if (T.holer === H) T.holer = null; }
  }
}
// Jagen aus dem Menü: alle Hunde laufen dem Mauszeiger nach, bis sie gekrault werden. Jeder Aufruf beginnt neu.
function beginneJagd() {
  const da = hunde.filter(A => !A.s.griff);
  maus.kraul = null;
  da.forEach((A, i) => {
    const s = A.s;
    s.dauerJagd = true; s.jagdVersatz = (i - (da.length - 1) / 2) * 0.75; s.jagdSchutz = 1.2;
    if (s.schlafZ) { s.schlafZ = 0; s.platz = null; s.platzN = 0; }
    if (s.flug) s.flug.dauer = Math.min(s.flug.dauer, s.flug.t); // wer gerade fliegt, landet zuerst
    lassFallen(A); s.kraul = 0; s.kraulD = 0; s.rueckZ = 0; s.treff = 0; s.akt = ''; s.aktT = 0; s.spiel = null; s.jagd = 0; s.zurMaus = false; s.sabber = 0; s.sitzZ = 0; s.timer = 0;
    s.hop = 0.35; s.bell = 0.4; s.wedelZ = 2; s.wedelT = 3; // zeigt sofort: es geht los
  });
}
// Tiefenreihenfolge: wer weiter oben läuft, steht weiter hinten. Bei fast gleicher Höhe bleibt die bisherige Reihenfolge, damit nichts flackert.
let tiefenReihe = [];
function ordneTiefe() {
  tiefenReihe = tiefenReihe.filter(H => hunde.includes(H)); for (const H of hunde) if (!tiefenReihe.includes(H)) tiefenReihe.push(H);
  for (let i = 1; i < tiefenReihe.length; i++) for (let j = i; j > 0 && tiefenReihe[j - 1].s.g - tiefenReihe[j].s.g > 0.15; j--) { const h = tiefenReihe[j]; tiefenReihe[j] = tiefenReihe[j - 1]; tiefenReihe[j - 1] = h; }
  tiefenReihe.forEach((H, i) => { H.rang = i; });
}
function kraulGeste(unter, p) {
  const K = maus.kraul || (maus.kraul = { H: null, y: p.y, x: p.x, r: 0, n: 0, t: 0 }), jetzt = performance.now();
  if (unter !== K.H || jetzt - K.t > 900) { K.H = unter || null; K.r = 0; K.n = 0; K.t = jetzt; K.x = p.x; K.y = p.y; }
  const dy = p.y - K.y, dx = p.x - K.x;
  if (unter && Math.abs(dy) > 10) {
    const r = Math.sign(dy), steil = Math.abs(dy) > Math.abs(dx) * 1.2;
    if (steil && K.r && r !== K.r) { K.n++; K.t = jetzt; }
    if (steil) K.r = r; else { K.r = 0; K.n = 0; }
    K.x = p.x; K.y = p.y;
    if (K.n >= 2 && unter.s.hoch === 0) { if (unter.s.kraul < 0.4) streichle(unter); else unter.s.kraul = Math.max(unter.s.kraul, 2.2); K.n = 1; }
  } else if (Math.abs(dx) > 14) { K.r = 0; K.n = 0; K.x = p.x; K.y = p.y; }
}
function streichle(H) {
  const s = H.s;
  if (terminAn && terminAn.H === H) { terminAn.fertig = true; s.bell = 0; if (H.bellA) { try { H.bellA.pause(); } catch { /* schon still */ } H.bellA = null; } } // gekrault: die Erinnerung ist bestätigt
  if (s.dauerJagd && s.jagdSchutz > 0) return; // gerade erst losgeschickt: ein Zucken der Maus beendet die Jagd nicht
  if (s.dauerJagd) { s.dauerJagd = false; s.laeuft = false; s.zx = s.x; } // gekrault: die Jagd ist für diesen Hund vorbei
  s.kraul = 2.6; s.hop = 0.35; s.sitzZ = 1; s.krZ = Math.random() < 0.5 ? 0.22 : -0.22;
  for (let i = 0; i < 3; i++) setTimeout(() => wolke(H, '♥', 'herz'), i * 260);
}
const schilder = new Map();
function zeigeNamen() {
  for (const [H, d] of schilder) if (!hunde.includes(H)) { d.remove(); schilder.delete(H); }
  for (const H of hunde) {
    const name = H.c.name || '';
    let d = schilder.get(H);
    if (!d) { d = document.createElement('div'); d.className = 'schild'; document.body.append(d); schilder.set(H, d); }
    const nah = false && Math.hypot(maus.wx - H.s.x, maus.wy - H.s.grund - (H.s.g + 0.9)) < 2.4;
    d.classList.toggle('an', !!nah);
    if (name) {
      const p = kopfPunkt(H);
      if (d.textContent !== name) d.textContent = name;
      d.style.left = p.x + 'px'; d.style.top = (p.y - e.groesse * 0.55) + 'px';
    }
  }
}

// ---------- Spielzeug ----------
// Liegt vor den Hunden auf dem Boden, lässt sich greifen und werfen; die Hunde laufen hin, stupsen es an oder nagen daran.
const ZT = 1.15, NAPF_VOR = -0.02; // NAPF_VOR: so weit steht die Napfmitte hinter der Schnauzenspitze
let spielzeug = [], griffDing = null;
const geoKlein = new BoxGeometry(1.1, 0.9, 1.1);
// Baupläne: teil(...) fügt ein Ellipsoid hinzu; alles verschmilzt weich wie bei den Hunden
const BAUPLAN = {
  ball: teil => {
    teil({ scale: [0.2, 0.2, 0.2], col: '#e5483f', k: 0.02 });
    return { r: 0.2, prall: 0.62, rollt: true };
  },
  knochen: teil => {
    teil({ scale: [0.2, 0.05, 0.05], col: '#fbf6ea', k: 0.02 });
    for (const [x, y] of [[-0.2, 0.055], [-0.2, -0.055], [0.2, 0.055], [0.2, -0.055]]) teil({ pos: [x, y, 0], scale: [0.078, 0.078, 0.07], col: '#fbf6ea', k: 0.07 });
    return { r: 0.13, prall: 0.3 };
  },
  ente: (teil, g) => {
    teil({ scale: [0.23, 0.16, 0.17], col: '#ffd23a', k: 0.02 });
    teil({ pos: [-0.2, 0.07, 0], scale: [0.09, 0.07, 0.09], rot: [0, 0, 0.6], col: '#ffd23a', k: 0.08 });
    teil({ pos: [0.11, 0.2, 0], scale: [0.125, 0.12, 0.12], col: '#ffd23a', k: 0.09 });
    teil({ pos: [0.245, 0.18, 0], scale: [0.07, 0.03, 0.06], col: '#f2812a', k: 0.03 });
    glatt(g, geoKugel, new MeshBasicMaterial({ color: 0x1c1310 }), [0.16, 0.24, 0.105], [0.022, 0.026, 0.02]);
    return { r: 0.16, prall: 0.42 };
  },
  seil: teil => {
    const glieder = [];
    for (let i = 0; i < 13; i++) { const ende = i === 0 || i === 12, r = ende ? 0.082 : 0.05; glieder.push(teil({ pos: [(i - 6) * 0.066, 0, 0], scale: [r, r, r], col: ende ? '#3f8fd6' : i % 4 === 2 ? '#d9463e' : '#e9dcc0', k: 0.035 })); }
    return { r: 0.07, prall: 0.2, glieder, haeng: 0, sw: 0, swV: 0, xAlt: null };
  },
  frisbee: teil => {
    teil({ scale: [0.27, 0.04, 0.27], col: '#35b6c9', k: 0.02 });
    teil({ pos: [0, 0.022, 0], scale: [0.15, 0.036, 0.15], col: '#f4f7f8', k: 0.03 });
    return { r: 0.045, prall: 0.25, gleitet: true };
  },
  stock: teil => {
    teil({ scale: [0.31, 0.042, 0.042], col: '#8a5a33', k: 0.02 });
    teil({ pos: [0.1, 0.05, 0], scale: [0.09, 0.028, 0.028], rot: [0, 0, 0.7], col: '#8a5a33', k: 0.04 });
    teil({ pos: [-0.16, 0.035, 0], scale: [0.05, 0.024, 0.024], rot: [0, 0, -0.8], col: '#7a4d2a', k: 0.03 });
    for (const x of [-0.3, 0.3]) teil({ pos: [x, 0, 0], scale: [0.018, 0.036, 0.036], col: '#ecd5a8', k: 0.008 });
    return { r: 0.045, prall: 0.25, nagbar: true };
  },
  teddy: (teil, g) => {
    const fell = '#b98552', hell = '#f0dcb8';
    teil({ pos: [0, -0.03, 0], scale: [0.13, 0.14, 0.11], col: fell, k: 0.03, spots: [[0, -0.1, 1, 0.75, hell]] });
    teil({ pos: [0, 0.17, 0], scale: [0.115, 0.105, 0.1], col: fell, k: 0.04 });
    for (const s of [-1, 1]) {
      teil({ pos: [s * 0.085, 0.265, 0], scale: [0.045, 0.045, 0.035], col: fell, k: 0.03 });
      teil({ pos: [s * 0.15, 0.0, 0.02], scale: [0.045, 0.08, 0.045], rot: [0, 0, s * 0.7], col: fell, k: 0.04 });
      teil({ pos: [s * 0.075, -0.15, 0.05], scale: [0.058, 0.055, 0.075], col: fell, k: 0.04 });
      glatt(g, geoKugel, new MeshBasicMaterial({ color: 0x1c1310 }), [s * 0.042, 0.195, 0.092], [0.016, 0.019, 0.012]);
    }
    teil({ pos: [0, 0.145, 0.085], scale: [0.05, 0.04, 0.04], col: hell, k: 0.03 });
    glatt(g, geoKugel, new MeshBasicMaterial({ color: 0x1c1310 }), [0, 0.158, 0.125], [0.02, 0.014, 0.01]);
    return { r: 0.2, prall: 0.3, kuschel: true };
  },
  // Schlafplätze: stehen fest, ein müder Hund legt sich hinein
  korb: teil => {
    teil({ pos: [0, 0.03, 0], scale: [0.9, 0.08, 0.58], col: '#e9d9bd', k: 0.03 }); // Kissen
    const n = 16;
    for (let i = 0; i < n; i++) { // geflochtener Rand, hinten höher als vorn
      const a = i / n * Math.PI * 2, hinten = (1 - Math.cos(a)) / 2;
      teil({ pos: [Math.sin(a) * 0.95, 0.1 + 0.09 * hinten, Math.cos(a) * 0.62], scale: [0.2, 0.1 + 0.07 * hinten, 0.15], col: i % 2 ? '#b07a45' : '#9c6936', k: 0.08 });
    }
    return { r: 0.05, prall: 0, fest: true, platz: 'korb', huelle: [2.7, 1.1, 2.1, 0.15], fang: 0.6, fangY: 0.1 };
  },
  // Hundehütte: eckig gezimmert – Kasten mit Giebel, zwei Dachplatten mit Überstand, rechteckiger Eingang mit Rahmen
  huette: (teil, root) => {
    const stoff = f => new MeshStandardMaterial({ color: f, roughness: 1, metalness: 0 });
    const wand = stoff('#d6a565'), dach = stoff('#c0392b'), first = stoff('#a93226'), dunkel = stoff('#3a2a20'), rahmen = stoff('#b98a52');
    const kasten = new BoxGeometry(1, 1, 1), giebel = new CylinderGeometry(1, 1, 1, 3);
    glatt(root, kasten, wand, [0, 0.33, 0], [1.5, 0.9, 1.3]);                                   // Wände
    glatt(root, giebel, wand, [0, 0.98, 0], [0.866, 1.3, 0.4], [-Math.PI / 2, 0, 0]);           // Giebeldreieck
    for (const sx of [-1, 1]) glatt(root, kasten, dach, [sx * 0.47, 1.07, 0], [1.2, 0.09, 1.5], [0, 0, -sx * 0.675]); // Dachplatten
    glatt(root, kasten, first, [0, 1.405, 0], [0.11, 0.05, 1.5]);                                 // First
    glatt(root, kasten, rahmen, [0, 0.235, 0.652], [0.74, 0.71, 0.02]);                         // Türrahmen
    glatt(root, kasten, dunkel, [0, 0.21, 0.66], [0.62, 0.66, 0.02]);                           // Eingang
    glatt(root, kasten, rahmen, [0, -0.1, 0.01], [1.56, 0.05, 1.36]);                           // Sockelleiste
    return { r: 0.12, prall: 0, fest: true, platz: 'huette', huelle: [2.6, 2.1, 2.4, 0.72], fang: 0.75, fangY: 0.55 };
  },
  napf: (teil, root, farbe) => schale(teil, farbe || '#d9463e', '#8a5a33', 0.1, root),
  wasser: (teil, root, farbe) => schale(teil, farbe || '#3f8fd6', '#a9defa', 0.05),
};
// Napf mit Inhalt: steht fest, wird leer gefressen oder getrunken; ein Klick füllt nach
function schale(teil, farbe, inhaltFarbe, hoeheVoll, futter) {
  teil({ pos: [0, -0.02, 0], scale: [0.31, 0.085, 0.31], col: farbe, k: 0.02 });   // Fuß
  teil({ pos: [0, 0.035, 0], scale: [0.27, 0.07, 0.27], col: farbe, k: 0.05 });    // Rand
  if (futter) { // Trockenfutter: ein matter Haufen aus einzelnen Brocken statt einer glatten, glänzenden Fläche
    const inhalt = new Group(); inhalt.position.set(0, 0.075, 0); futter.add(inhalt);
    const stoffe = [0x8a5a33, 0x77492a, 0x9b6b40, 0x6c4326].map(c => new MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }));
    let z = 7; const zuf = () => (z = (z * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 30; i++) {
      const w = zuf() * 6.283, r = Math.sqrt(zuf()) * 0.175, h = (1 - r / 0.175) * 0.045 + zuf() * 0.018, gr = 0.03 + zuf() * 0.02;
      glatt(inhalt, geoKugel, stoffe[i % 4], [Math.cos(w) * r, h, Math.sin(w) * r], [gr, gr * 0.72, gr], [zuf() * 3, zuf() * 3, zuf() * 3]);
    }
    return { r: 0.08, prall: 0, fest: true, fuell: 1, inhalt, hoeheVoll: 1 };
  }
  const inhalt = teil({ pos: [0, 0.075, 0], scale: [0.22, hoeheVoll, 0.22], col: inhaltFarbe, k: 0.025 });
  return { r: 0.08, prall: 0, fest: true, fuell: 1, inhalt, hoeheVoll };
}
let spielzeugDa = false; // ab dem zweiten Aufstellen fällt neues Spielzeug beim Mauspfeil von oben herein
function stelleSpielzeug() {
  const soll = [];
  for (const a of (e.spielzeug || []).filter(a => BAUPLAN[a])) {
    // die Farbe gehört zur Kennung: neue Farbe = neuer Napf an gleicher Stelle
    if ((a === 'napf' || a === 'wasser' || a === 'huette') && Array.isArray(e.naepfe)) { for (const n of e.naepfe) if (n.art === a) soll.push({ art: a, kenn: a + ':' + n.id + ':' + (n.farbe || ''), n }); }
    else soll.push({ art: a, kenn: a });
  }
  const voll = {}; for (const T of spielzeug) if (T.id) voll[T.id] = T.fuell; // der Füllstand überlebt den Farbwechsel
  for (const T of spielzeug) if (!soll.some(o => o.kenn === T.kenn)) { szene.remove(T.root); T.root.traverse(gibFrei); }
  spielzeug = soll.map((o, i) => {
    const art = o.art, alt = spielzeug.find(T => T.kenn === o.kenn);
    if (alt) { if (o.n) { alt.hund = o.n.hund || ''; napfSchild(alt); } return alt; }
    const root = new Group(), blobs = [], mitte = e.mitte == null ? 0 : (e.mitte - innerWidth / 2) / e.groesse;
    const teil = o => {
      const k = new Object3D();
      if (o.pos) k.position.set(...o.pos);
      k.scale.set(...o.scale);
      if (o.rot) k.rotation.set(...o.rot);
      root.add(k); blobs.push({ obj: k, col: o.col, k: o.k ?? 0.05, spots: o.spots || [] });
      return k;
    };
    const rand = welt.breite / 2 - 0.6;
    const T = { art, kenn: o.kenn, id: o.n ? o.n.id : '', hund: o.n ? o.n.hund || '' : '', root, blobs, ...BAUPLAN[art](teil, root, o.n && o.n.farbe), vx: 0, vy: 0, griff: false, grund: 0,
      x: o.n && o.n.x != null ? klemme(o.n.x * welt.breite, -rand, rand) : spielzeugDa ? klemme(maus.wx + (Math.random() - 0.5), -rand, rand) : e.dingOrt && e.dingOrt[art] != null && ['napf', 'wasser', 'korb', 'huette'].includes(art) ? klemme(e.dingOrt[art] * welt.breite, -rand, rand) : !['napf', 'wasser', 'korb', 'huette'].includes(art) && !e.probe ? (Math.random() * 2 - 1) * rand : art === 'korb' || art === 'huette' ? klemme(mitte + (art === 'korb' ? -4.6 : 4.6), -rand + 0.6, rand - 0.6) : mitte + (i - (soll.length - 1) / 2) * 1.5 + 0.9, hoch: spielzeugDa ? 2.2 : 0 };
    T.mat = formMaterial(blobs, null);
    T.mat.uniforms.uGlanz.value = { ball: 1, ente: 0.55, seil: 0.05, napf: 0.4, wasser: 0.4, knochen: 0.12, frisbee: 0.6, stock: 0.05 }[T.art] || 0;
    const huelle = new Mesh(T.huelle ? new BoxGeometry(T.huelle[0], T.huelle[1], T.huelle[2]).translate(0, T.huelle[3] || 0, 0) : geoKlein, T.mat); huelle.frustumCulled = false; root.add(huelle);
    T.grund = grundBei(T.x);
    szene.add(root);
    if (o.n) { if (voll[T.id] != null) { T.fuell = voll[T.id]; T.hoch = 0; } napfSchild(T); if (o.n.x == null && !e.probe && window.hunde.merkeOrt) window.hunde.merkeOrt(T.art, T.x / welt.breite, T.id); }
    return T;
  });
  spielzeugDa = true;
}
// Zugewiesener Napf: vorn hängt das Namensschild seines Hundes (gleiche Form wie dessen Anhänger)
function napfSchild(T) {
  const huette = T.art === 'huette', wem = T.hund; // die Hütte trägt das Schild über dem Eingang
  const h = wem ? (e.hunde || []).find(a => a.id === wem) : null, kenn = h ? h.id + '|' + (h.name || '') + '|' + (h.schild || 'knochen') : '';
  if (T.schildKenn === kenn) return;
  T.schildKenn = kenn;
  if (T.schild) { T.root.remove(T.schild); gibFrei(T.schild); if (T.schild.material.map) T.schild.material.map.dispose(); T.schild = null; }
  if (h) T.schild = glatt(T.root, geoFlaeche, new MeshBasicMaterial({ map: plakette(h.name || '', h.schild || 'knochen'), transparent: true }), huette ? [0, 0.7, 0.668] : [0, 0.0, 0.335], huette ? [0.52, 0.21, 1] : [0.3, 0.12, 1]);
}
// Füllstand: fährt die Maus über einen Napf, steht darüber, wie voll er ist (und wem er gehört)
let napfInfo = null, napfInfoFest = null;
function zeigeNapfInfo() {
  const ppu = e.groesse;
  let T = napfInfoFest || trefferDing(innerWidth / 2 + maus.wx * ppu, innerHeight - maus.wy * ppu);
  if (T && (T.fuell == null || T.griff || !spielzeug.includes(T))) T = null;
  if (!T && !napfInfo) return;
  if (!napfInfo) { napfInfo = document.createElement('div'); napfInfo.className = 'schild'; document.body.append(napfInfo); }
  napfInfo.classList.toggle('an', !!T);
  if (!T) return;
  const h = T.hund ? (e.hunde || []).find(a => a.id === T.hund) : null;
  const text = (T.art === 'napf' ? tx('Futter', 'Food') : tx('Wasser', 'Water')) + ': ' + Math.round(klemme(T.fuell, 0, 1) * 100) + ' %' + (h && h.name ? ' · ' + h.name : '');
  if (napfInfo.textContent !== text) napfInfo.textContent = text;
  napfInfo.style.left = (innerWidth / 2 + T.x * ppu) + 'px'; napfInfo.style.top = (innerHeight - (T.grund + T.hoch + 0.5) * ppu) + 'px';
}
// Seil: liegt es, ist es fast gerade; wird es in der Mitte gehalten (Maus oder Maul), hängen beide Enden herab und schwingen nach
function formeSeil(T, dt) {
  const vx = T.xAlt == null ? 0 : klemme((T.x - T.xAlt) / Math.max(dt, 0.001), -6, 6); T.xAlt = T.x;
  const gehalten = (T.griff || T.getragen) && !T.zerr, luft = !gehalten && !T.zerr && T.hoch > 0.05;
  T.haeng = zu(T.haeng, gehalten ? 1 : luft ? 0.35 : 0, dt, gehalten ? 7 : 12);
  T.swV += (-70 * (T.sw - klemme(-vx * 0.16, -0.7, 0.7)) - 4.5 * T.swV) * dt; T.sw += T.swV * dt;
  const zeit = performance.now() / 1000, straff = T.zerr && T.zerr.an ? 1 : 0;
  for (const seite of [-1, 1]) {
    let x = 0, y = 0;
    for (let n = 1; n <= 6; n++) {
      const u = n / 6;
      // Neigung des Gliedes: am Griff fast waagerecht, zum Ende hin senkrecht; im Liegen eine leichte Welle
      const w = T.haeng * Math.min(1.3, 0.1 + u * 1.5) + (1 - T.haeng) * (straff ? Math.sin(u * 3.1) * 0.1 + Math.sin(zeit * 14 + n) * 0.02 : Math.sin(n * 1.3 + seite) * 0.16);
      const a = w + seite * T.sw * u * T.haeng;
      x += Math.cos(a) * 0.066 * seite; y -= Math.sin(a) * 0.066 * (T.haeng > 0.02 || straff ? 1 : 0.35);
      T.glieder[6 + seite * n].position.set(x, y, 0);
    }
  }
  T.glieder[6].position.set(0, 0, 0);
}
function bewegeSpielzeug(dt) {
  const rand = welt.breite / 2 - 0.4;
  for (const T of spielzeug) {
    if (T.vergraben) { // liegt unter der Erde, bis er von selbst wieder hochkommt
      T.root.visible = false; T.wartet -= dt;
      if (T.wartet > 0 && !T.griff) continue;
      T.vergraben = false; T.sink = 0; T.loch = 0; T.root.visible = true; T.root.scale.setScalar(1); T.hoch = 0.05; T.vy = 3.6; T.vx = (Math.random() - 0.5) * 1.6;
    }
    if (T.glieder) formeSeil(T, dt);
    if (T.getragen) {
      // im Maul: hängt am Kopf des Hundes
      const H = T.getragen;
      _v.set(0, -0.3, 0.56 + H.schn).applyMatrix4(H.kc.matrixWorld);
      T.x = _v.x; T.grund = H.s.grund; T.hoch = Math.max(0, _v.y - T.grund - T.r - _v.z * Math.tan(NEIGUNG));
      T.root.rotation.z = zu(T.root.rotation.z, 0, dt, 10);
      T.root.position.set(_v.x, _v.y, _v.z + 0.03);
      fuelleForm(T);
      continue;
    }
    if (T.zerr) { T.vx = 0; T.vy = 0; }
    else if (!T.griff) {
      const segelt = T.gleitet && Math.abs(T.vx) > 0.8 && T.hoch > 0.08; // die Frisbee segelt: wenig Schwerkraft, sinkt nur langsam
      if (segelt && !T.getragen) jageFrisbee(T); else if (T.faenger && T.hoch <= 0.08) T.faenger = null;
      T.vy -= (segelt ? 2.2 : 12) * dt; if (segelt) { T.vy = Math.max(T.vy, -0.9); T.vx *= 1 - Math.min(1, dt * 0.25); }
      T.hoch += T.vy * dt; T.x += T.vx * dt;
      const decke = innerHeight / e.groesse - T.grund - 0.45;
      if (T.hoch > decke) { T.hoch = decke; T.vy = -Math.abs(T.vy) * 0.5; } // prallt oben am Fensterrand ab
      if (T.hoch <= 0) { const prallt = T.vy < -1.2; T.hoch = 0; T.vy = prallt ? -T.vy * T.prall : 0; T.vx *= prallt ? 0.9 : 1 - Math.min(1, dt * (T.rollt ? 0.7 : 2.2)); } // hüpft mit Schwung weiter, erst im Liegen bremst es
      if (Math.abs(T.x) > rand) { T.x = klemme(T.x, -rand, rand); T.vx = -T.vx * 0.6; }
    }
    T.grund = zu(T.grund, grundBei(T.x), dt, 9);
    if (T.rollt) T.root.rotation.z -= T.vx * dt / T.r;
    else if (T.gleitet) T.root.rotation.z = zu(T.root.rotation.z, T.hoch > 0.05 && !T.griff && !T.getragen ? klemme(-T.vx * 0.035, -0.22, 0.22) : 0, dt, 8); // überschlägt sich nicht
    else if (!T.fest) T.root.rotation.z = T.hoch > 0.02 && !T.griff ? T.root.rotation.z - T.vx * dt * 1.6 : zu(T.root.rotation.z, 0, dt, 12);
    if (T.inhalt) { const voll = T.fuell > 0.05; T.inhalt.scale.y = voll ? T.hoeheVoll * Math.max(0.3, T.fuell) : 0.02; T.inhalt.position.y = voll ? 0.075 : 0.02; }
    if (T.platz) platzLage(T, dt);
    if (T.art === 'huette') napfSchild(T);
    let tz = T.platz ? T.z : ZT;
    if (T.fuell != null) {
      const E = hunde.find(A => A.s.napf === T && (A.s.akt === 'friss' || A.s.akt === 'trink'));
      if (E) E.maul.getWorldPosition(_v);
      T.zEss = zu(T.zEss == null ? ZT : T.zEss, E ? Math.min(ZT, _v.z - NAPF_VOR) : ZT, dt, 7); tz = T.zEss;
      // kurze Beine, lange Schnauze (Dackel): der Kopf neigt sich nur so weit, dass das Maul über dem Napfrand bleibt
      if (E) E.s.napfHeb = klemme((E.s.napfHeb || 0) + (T.root.position.y + 0.11 - _v.y) * dt * 5, 0, 0.75);
    }
    T.root.position.set(T.x, T.grund + T.hoch + T.r * (T.platz ? T.mass : 1) - 0.07 * (T.sink || 0) - 0.14 * (T.loch || 0) + tz * Math.tan(NEIGUNG), tz);
    fuelleForm(T);
  }
}
function trefferDing(px, py) {
  const ppu = e.groesse;
  for (const T of spielzeug) {
    if (T.vergraben || Math.hypot(px - (innerWidth / 2 + T.x * ppu), py - (innerHeight - (T.grund + T.hoch + T.r + (T.fangY || 0)) * ppu)) >= (T.fang || 0.3) * ppu) continue;
    if (T.platz && treffer(px, py)) continue; // ein Hund im Körbchen geht vor
    return T;
  }
  return null;
}

// ---------- Bühne ----------
const canvas = document.getElementById('buehne');
const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: SYMBOL });
renderer.localClippingEnabled = true; // für die Augenlider
renderer.setPixelRatio(SYMBOL ? 1 : Math.min(1.5, devicePixelRatio));
renderer.setClearColor(0x000000, 0);
const szene = new Scene();
szene.add(new HemisphereLight(0xffffff, 0x8d8378, 2.2));
const sonne = new DirectionalLight(0xffffff, 2.0); sonne.position.set(2, 5, 6); szene.add(sonne);
const kamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
const D = 20;
kamera.position.set(0, D * Math.tan(NEIGUNG), D); kamera.rotation.x = -NEIGUNG;

let e = { weg: 'leiste', groesse: 100, hunde: [STANDARD], spielzeug: [], probe: '', mitte: null, flaechen: [{ x0: -1e9, x1: 1e9, boden: 14, hoehe: 1e9 }] };
// Bodenhöhe (in Welt-Einheiten über der Fensterunterkante) an einer Stelle: jeder Bildschirm hat seine eigene Taskleiste.
function grundBei(xWelt) {
  const px = xWelt * e.groesse + innerWidth / 2;
  let f = e.flaechen[0], best = 1e9;
  for (const k of e.flaechen) { const d = px < k.x0 ? k.x0 - px : px > k.x1 ? px - k.x1 : 0; if (d < best) { best = d; f = k; } }
  return f.boden / e.groesse;
}
const welt = { breite: 10, hoehe: 0, frei: false };
const maus = { wx: 0, wy: 3, lx: 0, ly: 3, tempo: 0, ruhe: 0, ueber: false };
const desk = { kanten: [], ton: 0, mitteilung: false, last: 0, tippt: false, vorn: null };
let jagdPause = 6, tippZeit = 0;
const morgen = () => { const h = new Date().getHours(); return h >= 6 && h < 10; };
const nacht = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
// Höhe einer Fensterkante über dem Boden des Hundes (die schräge Kamera eingerechnet)
const kanteHoehe = (k, s) => ((innerHeight - k.y) / e.groesse - s.grund) / (Math.cos(NEIGUNG) + 0.4 * Math.sin(NEIGUNG));
const kanteX = px => (px - innerWidth / 2) / e.groesse;
const kanteVon = s => desk.kanten.find(k => k.id === s.kante) || desk.kanten.find(k => k.fenster === s.kanteF && kanteX(k.x0) < s.x && kanteX(k.x1) > s.x);
// Mitnicken: nur auf Bassschläge. Ein Schlag ist ein Ausschlag der tiefen Töne deutlich über ihrem laufenden Mittel;
// ohne Bass (Stille, Sprache, leise Systemklänge) nickt niemand.
function bassSchlag(b) {
  const nun = performance.now();
  desk.bassM = desk.bassM == null ? b : desk.bassM + (b - desk.bassM) * 0.06;
  if (b > 0.002 / (e.nick ? e.nick.empf : 1) && b > desk.bassM * 1.3 && nun - (desk.pulsT || -1e9) > 230) { desk.pulsT = nun; desk.pulsZ = (desk.pulsZ || 0) + 1; }
  if (nun - (desk.pulsT || -1e9) > 2500) desk.pulsZ = 0; // die Reihe ist abgerissen
}
const bassNick = () => { const p = (performance.now() - (desk.pulsT || -1e9)) / 300; return p < 1 ? Math.sin(Math.PI * p) : 0; };
const bassDa = () => (desk.pulsZ || 0) >= 3 && performance.now() - (desk.pulsT || -1e9) < 1500; // erst ab dem dritten Schlag in Folge
window.__bass = () => ({ dreh: hunde.map(H => +(H.s.musikDreh || 0).toFixed(2)), z: desk.pulsZ || 0, da: bassDa(), m: +(desk.bassM || 0).toFixed(4) }); // Prüfhilfe
function uebernimmDesktop(d) {
  if (d.bass != null) return bassSchlag(d.bass);
  const neu = d.mitteilung && !desk.mitteilung;
  if (desk.fest) delete d.kanten; // Prüfbild mit gedachten Kanten
  Object.assign(desk, d);
  // Mitteilung: der nächste wache Hund schaut hin und bellt
  if (neu) { const H = hunde.find(A => A.s.schlafZ === 0 && !A.s.griff && A.s.hoch === 0 && !A.s.laeuft); if (H) { H.s.guckt = false; H.s.kyFrei = 0.9; H.s.kpFrei = -0.25; H.s.umT = 2.5; H.s.timer = Math.max(H.s.timer, 2.5); belle(H); } }
}
// Hund verlässt seine Fensterkante und fällt zu Boden
function vonKante(H) { const s = H.s; if (!s.kante) return; s.abSprung = true; s.kante = null; s.hoch = s.g; s.g = 0; s.zg = 0; s.fall = 0; s.laeuft = false; }
let hunde = [];

function passeAn() {
  const w = innerWidth, h = innerHeight, ppu = e.groesse;
  renderer.setSize(w, h, false);
  if (SYMBOL) { kamera.left = -0.82; kamera.right = 0.82; kamera.bottom = 0.42; kamera.top = 2.06; }
  else {
    kamera.left = -w / 2 / ppu; kamera.right = w / 2 / ppu;
    kamera.top = h / ppu; kamera.bottom = 0;
  }
  kamera.updateProjectionMatrix();
  welt.breite = w / ppu; welt.frei = e.weg === 'frei';
  welt.hoehe = welt.frei ? Math.max(0, Math.min(...e.flaechen.map(f => Math.min(f.hoehe, h))) / ppu - 2.5) : 0;
  for (const H of hunde) {
    const s = H.s, rand = welt.breite / 2 - 1;
    s.x = klemme(s.x, -rand, rand); s.zx = klemme(s.zx, -rand, rand);
    s.g = klemme(s.g, 0, welt.hoehe); s.zg = klemme(s.zg, 0, welt.hoehe);
  }
}

// Hunde nach den Einstellungen aufstellen; ein geänderter Hund wird neu gebaut und behält Platz und Laune.
function stelleAuf() {
  const alt = new Map(hunde.map(H => [H.c.id, H]));
  const liste = [...(e.hunde && e.hunde.length ? e.hunde : [STANDARD]), ...(e.gast ? [e.gast] : [])];
  hunde = liste.map((c, i) => {
    const vorher = alt.get(c.id);
    alt.delete(c.id);
    if (vorher && vorher.schluessel === JSON.stringify(c)) return vorher;
    const H = baueHund(c);
    if (vorher) { Object.assign(H.s, vorher.s); H.s.hop = 0.35; szene.remove(vorher.root, vorher.schatten); raeumeAb(vorher); }
    else {
      const mitte = e.mitte == null ? 0 : (e.mitte - innerWidth / 2) / e.groesse;
      H.s.x = mitte + (i - (liste.length - 1) / 2) * 2.4; H.s.grund = grundBei(H.s.x); H.s.timer = 0.5 + i * 0.8;
    }
    szene.add(H.root, H.schatten); H.schatten.visible = false; // keine Schattenflecken auf dem Desktop
    if (c.gast && !vorher) gastKommt(H);
    return H;
  });
  for (const H of alt.values()) { szene.remove(H.root, H.schatten); raeumeAb(H); }
}

// ── Zufallshund ──────────────────────────────────────────────────────────────────────────────────────────────
// Eine Tür blendet sich ein und geht auf, der Gast blendet sich ein und läuft heraus; zum Abschied dasselbe rückwärts.
function setzeDeck(H, d) {
  H.deck = d;
  H.root.traverse(o => {
    const m = o.material; if (!m) return;
    if (m.uniforms && m.uniforms.uDeck) m.uniforms.uDeck.value = d;
    else {
      if (m.userData.deck0 == null) { m.userData.deck0 = m.opacity; m.userData.durch0 = m.transparent; }
      const raster = d < 1 && !m.userData.durch0; // deckende Teile gerastert, schon durchscheinende (Glas, Schilder) über die Deckkraft
      if (!!m.alphaHash !== raster) { m.alphaHash = raster; m.needsUpdate = true; }
      m.opacity = m.userData.deck0 * d;
    }
  });
}
function baueTuer(x) {
  const root = new Group(), stoff = f => new MeshStandardMaterial({ color: f, roughness: 0.9, metalness: 0, transparent: true, opacity: 0 });
  const rahmen = stoff('#8a5a33'), innen = new MeshBasicMaterial({ color: '#1d1410', transparent: true, opacity: 0 }), blatt = stoff('#c98a4b'), knauf = stoff('#f2c84b'), kasten = new BoxGeometry(1, 1, 1);
  const b = 1.25, h = 2.05, st = 0.11;
  glatt(root, kasten, innen, [0, h / 2, -0.03], [b, h, 0.02]);
  glatt(root, kasten, rahmen, [-(b + st) / 2, h / 2, 0], [st, h + st, 0.14]);
  glatt(root, kasten, rahmen, [(b + st) / 2, h / 2, 0], [st, h + st, 0.14]);
  glatt(root, kasten, rahmen, [0, h + st / 2, 0], [b + 2 * st, st, 0.14]);
  // Das Türblatt schwingt nach vorn. Die Kamera schaut leicht von oben; ohne Ausgleich sackte die freie Kante sichtbar ab.
  // Die Scherung hebt alles, was nach vorn kommt, um genau diesen Betrag: die Tür wirkt wie auf Augenhöhe gesehen.
  const scher = new Group(); scher.matrixAutoUpdate = false; scher.matrix.set(1, 0, 0, 0, 0, 1, Math.tan(NEIGUNG), 0, 0, 0, 1, 0, 0, 0, 0, 1); root.add(scher);
  const angel = new Group(); angel.position.set(-b / 2, 0, 0.05); scher.add(angel);
  glatt(angel, kasten, blatt, [b / 2, h / 2, 0], [b, h, 0.06]);
  for (const y of [0.55, 1.5]) glatt(angel, kasten, rahmen, [b / 2, y, 0.035], [b * 0.7, 0.62, 0.012]); // Füllungen
  glatt(angel, geoKugel, knauf, [b - 0.16, h * 0.48, 0.07], [0.07, 0.07, 0.07]);
  const z = -(hunde.length + 1) * ABSTAND - 0.6;
  root.position.set(x, grundBei(x) + z * Math.tan(NEIGUNG), z);
  szene.add(root);
  return { root, angel, x, deck: 0, auf: 0, mats: [rahmen, innen, blatt, knauf] };
}
function tuerStand(T, deck, auf) {
  T.deck = deck; T.auf = auf;
  for (const m of T.mats) m.opacity = deck;
  T.angel.rotation.y = -1.75 * auf; // schwingt nach hinten in den Raum
}
function tuerWeg(T) { szene.remove(T.root); T.root.traverse(gibFrei); }
window.__gast = () => { const H = hunde.find(A => A.c.gast); return JSON.stringify({ hunde: hunde.length, gast: H ? H.c.name + '/' + H.c.rasse : null, deck: H ? +(H.deck ?? 1).toFixed(2) : null, x: H ? +H.s.x.toFixed(1) : null, spiel: gastSpiel ? gastSpiel.art + ' t=' + gastSpiel.t.toFixed(1) + ' Tür ' + gastSpiel.tuer.deck.toFixed(2) + '/' + gastSpiel.tuer.auf.toFixed(2) : null }); }; // Prüfhilfe
window.__pruef = { fliegeAb: (...a) => fliegeAb(...a), get hunde() { return hunde; }, get spielzeug() { return spielzeug; }, desk }; // Prüfhilfe für Testläufe
let gastSpiel = null; // { H, tuer, art: 'kommt' | 'geht', t }
function gastKommt(H) {
  const rand = Math.max(1, welt.breite / 2 - 2.5), x = (Math.random() * 2 - 1) * rand;
  if (gastSpiel && gastSpiel.tuer) tuerWeg(gastSpiel.tuer);
  H.s.x = H.s.zx = x; H.s.grund = grundBei(x); H.s.laeuft = false; H.s.timer = 4;
  setzeDeck(H, 0);
  gastSpiel = { H, tuer: baueTuer(x), art: 'kommt', t: 0 };
}
function gastGeht() {
  const H = hunde.find(A => A.c.gast);
  if (!H) { if (window.hunde.gastWeg) window.hunde.gastWeg(); return; }
  if (gastSpiel && gastSpiel.tuer) tuerWeg(gastSpiel.tuer);
  const rand = Math.max(1, welt.breite / 2 - 2.5), x = klemme(H.s.x + (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2), -rand, rand);
  gastSpiel = { H, tuer: baueTuer(x), art: 'geht', t: 0, lauf: 0 };
}
const weich = v => { v = klemme(v, 0, 1); return v * v * (3 - 2 * v); };
// Tiefe in der Tür: der Hund wird kleiner und rückt etwas nach oben, als ginge er in den Raum hinein (k = 1 vorn, 0 ganz hinten)
function gastTiefe(H, k) {
  const m = 0.45 + 0.55 * k;
  H.root.scale.setScalar(H.gr * m);
  H.root.position.y += (1 - m) * 0.55;
}
function gastTakt(dt) {
  const g = gastSpiel; if (!g) return;
  if (hunde.includes(g.H) && !g.H.c.gast) { tuerWeg(g.tuer); setzeDeck(g.H, 1); g.H.root.scale.setScalar(g.H.gr); gastSpiel = null; return; } // adoptiert: bleibt da
  if (!hunde.includes(g.H)) { const neu = hunde.find(A => A.c.gast); if (neu) g.H = neu; else { tuerWeg(g.tuer); gastSpiel = null; return; } }
  const H = g.H, s = H.s, T = g.tuer;
  g.t += dt;
  if (g.art === 'kommt') {
    // 0–0,7 s Tür erscheint · 0,7–1,3 geht auf · 1,2–2,7 der Hund kommt von hinten aus der Tiefe nach vorn (von vorn zu sehen) · dann läuft er los · 3,5–4,1 Tür zu · 4,1–4,8 Tür verschwindet
    tuerStand(T, weich(g.t / 0.7) * (1 - weich((g.t - 4.1) / 0.7)), weich((g.t - 0.7) / 0.6) * (1 - weich((g.t - 3.5) / 0.6)));
    setzeDeck(H, weich((g.t - 1.2) / 0.6));
    if (g.t < 2.8) {
      s.x = s.zx = T.x; s.laeuft = false; s.timer = Math.max(s.timer, 0.5); s.sitzZ = 0; s.schlafZ = 0; s.yaw = s.yawZ = 0; s.guckt = true;
      H.root.position.x = T.x; H.root.rotation.y = 0;
      gastTiefe(H, weich((g.t - 1.2) / 1.5));
      H.root.position.y += Math.abs(Math.sin(g.t * 9)) * 0.05 * (g.t > 1.2 && g.t < 2.7 ? 1 : 0); // tapst heraus
    } else if (!g.los) { g.los = true; H.root.scale.setScalar(H.gr); const rand = welt.breite / 2 - 1; los(H, klemme(T.x + (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 1.6), -rand, rand), 0, 1.2); s.wedelZ = 2; s.wedelT = 4; }
    if (g.t >= 4.8) { tuerWeg(T); setzeDeck(H, 1); gastSpiel = null; }
    return;
  }
  // Abschied: Tür erscheint und geht auf, der Hund läuft hin, dreht sich um und geht hinein (von hinten zu sehen), Tür zu und weg
  if (!g.da) {
    tuerStand(T, weich(g.t / 0.7), weich((g.t - 0.7) / 0.6));
    g.lauf -= dt;
    if (Math.abs(s.x - T.x) < 0.25 && !s.griff && s.hoch < 0.05) { g.da = true; g.t = 0; s.laeuft = false; s.x = s.zx = T.x; g.yaw0 = s.yaw; }
    else if (g.lauf <= 0 && !s.griff) { g.lauf = 1.2; s.schlafZ = 0; s.sitzZ = 0; s.akt = ''; s.aktT = 0; s.spiel = null; if (s.kante) vonKante(H); los(H, T.x, 0, 1.5); }
    if (g.t > 30) { g.da = true; g.t = 0; g.yaw0 = s.yaw; } // kommt nicht an (wird z. B. festgehalten): dann eben von dort
    return;
  }
  // 0–0,6 s umdrehen · 0,5–2,0 hineingehen · 1,5–2,1 verschwindet im Dunkeln · 2,1–2,7 Tür zu · 2,6–3,3 Tür verschwindet
  s.laeuft = false; s.timer = Math.max(s.timer, 0.5); s.x = s.zx = T.x; s.sitzZ = 0; s.guckt = false; s.kyZ = 0;
  const dreh = weich(g.t / 0.6);
  s.yaw = s.yawZ = (g.yaw0 || 0) + (Math.PI - (g.yaw0 || 0)) * dreh;
  H.root.position.x = T.x; H.root.rotation.y = s.yaw;
  gastTiefe(H, 1 - weich((g.t - 0.5) / 1.5));
  H.root.position.y += Math.abs(Math.sin(g.t * 9)) * 0.05 * (g.t > 0.5 && g.t < 2 ? 1 : 0);
  setzeDeck(H, 1 - weich((g.t - 1.5) / 0.6));
  tuerStand(T, 1 - weich((g.t - 2.6) / 0.7), 1 - weich((g.t - 2.1) / 0.6));
  if (g.t >= 3.3) { tuerWeg(T); gastSpiel = null; if (window.hunde.gastWeg) window.hunde.gastWeg(); }
}
function uebernimm(neu) {
  e = { ...e, ...neu };
  passeAn();
  stelleAuf();
  stelleSpielzeug();
}

function rufe() {
  const rand = welt.breite / 2 - 1;
  hunde.forEach((H, i) => los(H, klemme(maus.wx + (i - (hunde.length - 1) / 2) * 1.6, -rand, rand), klemme(maus.wy - H.s.grund - 0.6, 0, welt.hoehe), 2.3));
}

addEventListener('resize', passeAn);

if (SYMBOL) {
  // Programmsymbol: Mopskopf von vorn
  uebernimm({});
  const H = hunde[0]; H.schatten.visible = false;
  Object.assign(H.s, { x: 0, guckt: true, krZ: 0.12, kr: 0.12, kullerZ: 1, kuller: 1 });
  H.zunge.scale.y = 0.03;
  bewege(H, 0.016, 0.4, 0);
  renderer.render(szene, kamera);
  document.title = 'bereit';
} else {
  const api = window.hunde;
  const canvasFang = document.body;
  // Hund in der Hand folgt dem Mauspfeil
  const ziehe = (x, y) => {
    const H = griffHund; if (!H) return;
    if (!griffStart.gezogen && Math.hypot(x - griffStart.x, y - griffStart.y) < 6) return;
    griffStart.gezogen = true;
    const s = H.s, rand = welt.breite / 2 - 0.8;
    s.griff = true; s.fall = 0;
    const xNeu = klemme((x - innerWidth / 2) / e.groesse, -rand, rand);
    const hochNeu = klemme((innerHeight - y) / e.groesse - 0.9 * H.gr - s.g - s.grund, 0, Math.max(0, innerHeight / e.groesse - s.g - s.grund - 2.1 * H.gr));
    const jetzt = performance.now(), d = Math.max(0.004, (jetzt - (s.zugT || jetzt)) / 1000);
    if (s.zugT && d < 0.2) { s.zugVx = (s.zugVx || 0) * 0.55 + (xNeu - s.x) / d * 0.45; s.zugVy = (s.zugVy || 0) * 0.55 + (hochNeu - s.hoch) / d * 0.45; } else { s.zugVx = 0; s.zugVy = 0; }
    s.zugT = jetzt; s.wurfX = 0; s.wurfG = 0;
    { // Schütteln: schnelle Richtungswechsel der Hand kurz hintereinander
      const vx = (xNeu - s.x) / d, vy = (hochNeu - s.hoch) / d, r = Math.abs(vx) > Math.abs(vy) ? Math.sign(vx) : 2 * Math.sign(vy);
      if (Math.hypot(vx, vy) > 7 && r) {
        if (jetzt - (s.ruettelT || 0) > 450) s.ruettelN = 0;
        if (r !== s.ruettelR) { s.ruettelN = (s.ruettelN || 0) + 1; s.ruettelT = jetzt; s.ruettelR = r; }
        if (s.ruettelN >= 7) { s.ruettelN = 0; s.schwindel = 6; }
      }
    }
    s.x = xNeu; s.hoch = hochNeu;
  };
  // Spielzeug in der Hand: folgt dem Mauspfeil und merkt sich dessen Schwung für den Wurf
  const zieheDing = (x, y) => {
    const T = griffDing; if (!T) return;
    if (!griffStart.gezogen && Math.hypot(x - griffStart.x, y - griffStart.y) < 6) return;
    griffStart.gezogen = true;
    const rand = welt.breite / 2 - 0.4, nx = klemme((x - innerWidth / 2) / e.groesse, -rand, rand), nh = klemme((innerHeight - y) / e.groesse - T.grund - T.r, 0, innerHeight / e.groesse - T.grund - 0.45);
    T.vx = T.vx * 0.5 + (nx - T.x) / 0.033 * 0.5; T.vy = T.vy * 0.5 + (nh - T.hoch) / 0.033 * 0.5;
    T.x = nx; T.hoch = nh;
  };
  // Zustand für Prüfläufe und Fehlersuche
  window.__stand = () => ({ breite: welt.breite, hoehe: welt.hoehe, frei: welt.frei, iw: innerWidth, ih: innerHeight, gr: e.groesse, maus: [maus.wx, maus.wy], ueber: maus.ueber, griff: [!!griffHund, griffDing ? griffDing.art : ''], dinge: spielzeug.map(T => [T.art, T.x, T.hoch, T.grund, T.r, T.fang || 0, T.fangY || 0, !!T.vergraben, !!T.getragen]), hunde: hunde.map(H => [H.s.x, H.s.g, H.s.hoch, H.s.grund, H.gr, H.s.akt, +(H.s.scheibe || 0).toFixed(2), !!H.s.laeuft, H.s.zx, +H.root.position.x.toFixed(2), +H.root.position.y.toFixed(2), H.root.visible, H.root.parent === szene]) });
  const setzeMaus = (x, y) => { maus.wx = (x - innerWidth / 2) / e.groesse; maus.wy = (innerHeight - y) / e.groesse; };
  if (api) {
    uebernimm(await api.einstellungen());
    if (api.aufGastGeh) api.aufGastGeh(gastGeht);
    api.aufEinstellungen(uebernimm);
    api.aufMaus(p => {
      if (e.probe === 'demo' || e.probe === 'film' || e.probe === 'stups' || e.probe === 'jagen') return; // im Demovideo führt der nachgestellte Mauszeiger
      const war = maus.ruhe;
      maus.ruhe = e.probe === 'schlaf' ? 999 : e.probe ? 0 : p.ruhe || 0;
      if (war > 120 && maus.ruhe < 2) setTimeout(() => { rufe(); hunde.forEach(H => wolke(H, '♥', 'herz')); }, 900);
      setzeMaus(p.x, p.y);
      ziehe(p.x, p.y); zieheDing(p.x, p.y);
      // Nur über einem Hund (oder mit einem Hund in der Hand) fängt das Fenster Klicks ab, sonst gehen sie zum Desktop durch.
      const unter = !griffHund && !griffDing && treffer(p.x, p.y);
      kraulGeste(unter, p);
      const ueber = !!griffHund || !!griffDing || !!trefferDing(p.x, p.y) || !!treffer(p.x, p.y);
      document.documentElement.style.cursor = griffHund || griffDing ? 'grabbing' : ueber ? 'grab' : '';
      const nun = performance.now();
      if (ueber !== maus.ueber || (!griffHund && !griffDing && nun - (maus.ueberT || 0) > 1500)) { maus.ueber = ueber; maus.ueberT = nun; api.ueberHund(ueber); } // regelmäßig bestätigen, falls das Fenster den Zustand verloren hat
    });
    api.aufRuf(rufe);
    api.aufDesktop(uebernimmDesktop);
    // Klick = streicheln, Ziehen = greifen und verschieben
    addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      const T = trefferDing(ev.clientX, ev.clientY);
      if (T) { if (T.getragen) { T.getragen.s.traegt = null; T.getragen = null; } griffDing = T; T.griff = true; T.vx = T.vy = 0; griffStart = { x: ev.clientX, y: ev.clientY, gezogen: false }; try { canvasFang.setPointerCapture(ev.pointerId); } catch { /* ohne Fang geht es auch */ } return; }
      const H = treffer(ev.clientX, ev.clientY);
      if (!H) return;
      griffHund = H; griffStart = { x: ev.clientX, y: ev.clientY, gezogen: false };
      try { canvasFang.setPointerCapture(ev.pointerId); } catch { /* ohne Fang geht es auch */ }
    });
    const lass = () => {
      if (griffDing) {
        // Loslassen wirft; der nächste wache Hund rennt hinterher
        const T = griffDing; griffDing = null; T.griff = false;
        if (!griffStart.gezogen) { if (T.fest) T.fuell = 1; return; } // Klick auf den Napf füllt nach
        if (T.fest) { T.vx = 0; T.vy = Math.min(0, T.vy); window.hunde.merkeOrt(T.art, T.x / welt.breite, T.id); return; } // der Platz von Napf, Korb und Hütte bleibt über den Neustart erhalten
        T.vx = klemme(T.vx, -30, 30); T.vy = klemme(T.vy, -14, 14);
        const wach = hunde.filter(A => A.s.schlafZ === 0 && !A.s.griff && A.s.hoch === 0).sort((a, b) => Math.abs(a.s.x - T.x) - Math.abs(b.s.x - T.x))[0];
        if (Math.hypot(T.vx, T.vy) > 1.2 && !schickeHolen(T) && wach) { los(wach, T.x, 0, 2); wach.s.spiel = T; }
        return;
      }
      const H = griffHund; if (!H) return;
      griffHund = null;
      if (!griffStart.gezogen) return; // ein Klick krault nicht mehr
      H.s.griff = false;
      { // Schwung der Hand mitnehmen: der Hund fliegt im Bogen weiter und rutscht aus
        const z = H.s, frisch = performance.now() - (z.zugT || 0) < 120, vx = frisch ? klemme(z.zugVx || 0, -9, 9) : 0, vy = frisch ? klemme(z.zugVy || 0, -9, 9) : 0;
        z.zugT = 0; z.wurfX = Math.abs(vx) > 0.6 ? vx : 0;
        if (welt.frei) z.wurfG = Math.abs(vy) > 0.6 ? vy : 0; else z.fall = -vy;
        if (!welt.frei && vy > 2.2 && !(z.schwindel > 0) && fliegeAb(H, vx)) z.wurfX = 0;
      }
      if (welt.frei) { H.s.g = klemme(H.s.g + H.s.hoch, 0, welt.hoehe); H.s.hoch = 0; H.s.hop = 0.35; H.s.guckt = true; H.s.kullerZ = 1; H.s.timer = 2.5; }
    };
    // Windows liefert das Drücken der Taste manchmal nicht an dieses Fenster (es nimmt keinen Fokus an), wohl aber die Bewegung mit
    // gehaltener Taste und das Loslassen. Dann beginnt der Griff mit der ersten Bewegung, und ein Klick zählt beim Loslassen.
    // Sicherungen: der Ersatzgriff beginnt nur, wenn direkt davor eine Bewegung OHNE Taste zu sehen war (die Taste wurde also eben erst
    // gedrückt); jede Bewegung ohne gehaltene Taste lässt los; und länger als eine Minute bleibt nichts in der Hand.
    // Ohne das könnte ein hängender Griff das Fenster dauerhaft Klicks abfangen lassen.
    let druckGesehen = false, ohneTaste = 0, griffSeit = 0;
    addEventListener('pointerdown', ev => { if (ev.isTrusted) druckGesehen = true; griffSeit = performance.now(); }, true);
    addEventListener('pointermove', ev => {
      const nun = performance.now();
      if (!(ev.buttons & 1)) { ohneTaste = nun; druckGesehen = false; if (griffHund || griffDing) lass(); return; }
      if (griffHund || griffDing || druckGesehen || nun - ohneTaste > 2500) return;
      ohneTaste = 0;
      if (trefferDing(ev.clientX, ev.clientY) || treffer(ev.clientX, ev.clientY)) dispatchEvent(new PointerEvent('pointerdown', { clientX: ev.clientX, clientY: ev.clientY, button: 0, buttons: 1, pointerId: ev.pointerId }));
    });
    setInterval(() => { if ((griffHund || griffDing) && performance.now() - griffSeit > 60000) lass(); }, 2000);
    addEventListener('pointerup', ev => {
      if (ev.button === 0 && !druckGesehen && !griffHund && !griffDing) { const T = trefferDing(ev.clientX, ev.clientY); if (T && T.fest) T.fuell = 1; } // Klick auf den Napf füllt nach
      druckGesehen = false;
    }, true);
    addEventListener('pointerup', lass); addEventListener('pointercancel', lass);
    addEventListener('blur', lass); // verliert das Fenster mitten im Griff die Maus, bleibt nichts in der Hand hängen
    api.aufTrick(window.__trick = was => {
      const H = hunde.find(A => A.c.id === was.id);
      if (String(was.art).startsWith('hol:')) { // Spielzeug aus dem Rechtsklick-Menü: fällt neben dem Hund herunter, ein vergrabener Knochen kommt sofort zurück
        const T = spielzeug.find(A => A.art === was.art.slice(4));
        if (!T || T.zerr || T.griff) return;
        for (const A of hunde) { if (A.s.traegt === T) A.s.traegt = null; if (A.s.grab && A.s.grab.T === T) { const k = A.s.grab.k; k.style.opacity = '0'; k.vorn.style.opacity = '0'; setTimeout(() => { k.remove(); k.vorn.remove(); }, 900); A.s.grab = null; pause(A); } }
        const rand = welt.breite / 2 - 0.6, bei = H ? H.s.x + (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.4) : maus.wx;
        T.getragen = null; T.vergraben = false; T.wartet = 0; T.sink = 0; T.loch = 0; T.root.visible = true; T.root.scale.setScalar(1);
        T.x = klemme(bei, -rand, rand); T.grund = grundBei(T.x); T.hoch = 2.2; T.vx = 0; T.vy = 0;
        return;
      }
      if (was.art === 'blasen') return seifenblasen(H);
      if (was.art === 'jagen') return beginneJagd();
      if (was.art === 'adoptiert') { if (H) { for (let i = 0; i < 4; i++) setTimeout(() => wolke(H, '♥', 'herz'), i * 240); H.s.wedelZ = 2; H.s.wedelT = 6; H.s.kullerZ = 1; H.s.guckt = true; } return; }
      if (was.art === 'termin') { if (termine.length < 8) termine.push(String(was.text || '')); return; }
      if (H) trick(H, was.art);
    });
    api.aufLeckerli(() => wirfLeckerli());
    if (api.aufNapf) api.aufNapf(was => { const T = spielzeug.find(A => A.id && A.id === was.id); if (T && was.was === 'fuellen') T.fuell = 1; });
    addEventListener('contextmenu', ev => {
      ev.preventDefault();
      const T = trefferDing(ev.clientX, ev.clientY), H = treffer(ev.clientX, ev.clientY);
      if (T && T.id && (T.fuell != null || T.art === 'huette') && api.napfMenue) api.napfMenue(T.id, T.fuell || 0); // Napf und Hütte: Auffüllen, Zuweisen, Wegstellen
      else if (T) api.raeumeWeg(T.art); else if (H) api.menue(H.c.id);
    });
    if (e.probe === 'bell') { hunde.forEach(H => { H.s.timer = 9; }); setTimeout(() => { hunde.forEach(belle); const H = hunde.find(A => A.bellA); let z = 0; const iv = setInterval(() => { if (!H || ++z > 40) return clearInterval(iv); console.log('PRUEF bell t=' + (H.bellA ? H.bellA.currentTime.toFixed(2) : '-') + ' ton=' + (H.bellA && H.bellH ? (H.bellH[Math.floor(H.bellA.currentTime * 50)] || 0) : '-') + ' maul=' + H.maul.scale.y.toFixed(3) + (H.maul.visible ? ' auf' : ' zu')); }, 60); }, 2500); }
    if (e.probe === 'sabber') hunde.forEach(H => { H.s.timer = 9; H.s.sabber = 9; H.s.sitzZ = 1; H.s.tropf = 2.2; });
    if (e.probe === 'flug' || e.probe === 'jet') setTimeout(() => { hunde.forEach((H, i) => { H.s.timer = 9; console.log('PRUEF flug ' + i + ' ' + fliege(H)); if (H.s.flug) { H.s.flug.t = i * 1.2; H.s.flug.dauer = 30; } }); setInterval(() => console.log('PRUEF ' + hunde.map(H => 'h=' + H.s.hoch.toFixed(2) + ' x=' + H.s.x.toFixed(1) + ' bein=' + (H.s.fb ? H.s.fb.map(v => v.toFixed(2)).join('/') : '-') + ' fl=' + (H.fluegel && H.fluegel[0] ? H.fluegel[0].g.rotation.z.toFixed(2) : '-')).join(' | ')), 400); }, 5200);
    if (e.probe === 'tiefe') setInterval(() => hunde.forEach((H, i) => { H.s.timer = 9; if (welt.frei) { H.s.g = H.s.zg = 3 + (i % 2 ? 0 : 0.55) + (i > 3 ? (i % 2 ? 0.55 : -0.55) : 0); } H.s.laeuft = false; H.s.guckt = false; H.s.sitzZ = 0; H.s.x = (i % 2 ? 0.45 : -0.45) + Math.floor(i / 2) * 3.2 - 3.2; H.s.zx = H.s.x; H.s.yawZ = H.s.yaw = [0, 3.1, 0.2, -2.9, 1.5, 0][i % 6]; }), 100);
    if (e.probe === 'jagen') setTimeout(() => { beginneJagd(); let z = 0; const iv = setInterval(() => { z++; maus.wx = z < 12 ? 5 : -4; maus.wy = welt.frei ? (z < 12 ? 5 : 2.5) : 1; if (z === 20) { const A = hunde[0], x0 = 500; kraulGeste(A, { x: x0, y: 300 }); for (const y of [340, 300]) kraulGeste(A, { x: x0 + 60, y }); console.log('PRUEF quer gestrichen: jagt=' + A.s.dauerJagd); for (const y of [330, 300, 332, 301, 334]) kraulGeste(A, { x: x0 + 60, y }); console.log('PRUEF auf und ab gestrichen: jagt=' + A.s.dauerJagd + ' kraul=' + A.s.kraul.toFixed(1)); } console.log('PRUEF jagen ' + hunde.map(A => 'x=' + A.s.x.toFixed(1) + ' g=' + A.s.g.toFixed(1) + ' rang=' + A.rang + (A.s.laeuft ? ' läuft' : ' steht') + (A.s.dauerJagd ? ' jagt' : ' fertig')).join(' | ')); if (z === 24) { beginneJagd(); console.log('PRUEF zweites Jagen'); } if (z >= 24) maus.wx = 5; if (z > 38) clearInterval(iv); }, 190); }, 700);
    if (e.probe === 'termin') setTimeout(() => { if (!termine.length && !terminAn) termine.push('12:00 · Probe-Termin'); termine.push('13:00 · Zweiter Termin'); let z = 0; setInterval(() => { z++; console.log('PRUEF termin ' + (terminAn ? hunde.indexOf(terminAn.H) + ' „' + terminAn.S.d.textContent + '“' : '-') + ' bellen=' + hunde.map(A => A.s.bell > 0 ? 1 : 0).join('') + ' wartend=' + termine.length); if (z === 8 && terminAn) { hunde.filter(A => A !== terminAn.H).forEach(belle); console.log('PRUEF anderer sollte nicht bellen: ' + hunde.map(A => A.s.bell > 0 ? 1 : 0).join('')); } if (z === 10 && terminAn) { streichle(terminAn.H); console.log('PRUEF gekrault'); } }, 400); }, 2000);
    if (e.probe === 'sprungfilm') setInterval(() => hunde.forEach((H, i) => { const u = [0.12, 0.3, 0.45, 0.62, 0.82, 0.96][i % 6]; H.s.timer = 9; H.s.guckt = false; H.s.sitzZ = 0; H.s.x = H.s.zx = (i - 2.5) * 2.3; H.s.yawZ = H.s.yaw = 1.15; if (i < 5) H.s.sprung = { t: 0.6 * 1.35 * u, d: 0.6, g0: 0, g1: 1.7, id: 'x', f: null, x0: 0 }; else { H.s.sprung = null; H.s.abSprung = true; H.s.hoch = 1.6; H.s.fall = 0; H.s.g = 0; } }), 12);
    if (e.probe === 'apport') setTimeout(() => { const T = spielzeug.find(A => A.art === 'ball'), wirf = () => { T.getragen = null; hunde.forEach(A => { if (A.s.traegt === T) A.s.traegt = null; }); T.x = maus.wx + 0.5; T.hoch = 0.8; T.vx = 1.6; T.vy = 1; console.log('PRUEF Wurf, Holer: ' + hunde.indexOf(schickeHolen(T))); }; maus.wx = -5; maus.wy = 1; hunde.forEach((A, i) => { A.s.x = A.s.zx = -4 + i * 6; }); wirf(); let z = 0, zweiter = false; setInterval(() => { z++; maus.wx = -5; maus.wy = 1; const H = T.holer; console.log('PRUEF apport ball x=' + T.x.toFixed(1) + ' | ' + hunde.map(A => 'x=' + A.s.x.toFixed(1) + ' ' + (A.s.apport ? A.s.apport.phase : '-') + (A.s.traegt ? ' trägt' : '') + (A.s.kullerZ ? ' Glanzaugen' : '')).join(' | ')); if (H && H.s.apport && H.s.apport.phase === 'wart' && !zweiter) { zweiter = true; setTimeout(wirf, 500); } }, 300); }, 900);
    if (e.probe === 'griff') { hunde[0].s.griff = true; hunde[0].s.hoch = 0.9; hunde.forEach(H => { H.s.timer = 9; }); }
    // Zustände für Prüffotos
    if (e.probe === 'ruecken') setTimeout(() => setInterval(() => hunde.forEach(H => { streichle(H); H.s.kraulD = Math.max(H.s.kraulD, 6); }), 700), 600);
    if (e.probe === 'desktop') { const t0 = performance.now(); const warte = setInterval(() => { if (!desk.kanten.length && performance.now() - t0 > 4500) { desk.fest = true; desk.kanten = [{ id: 't:0', fenster: 't', x0: innerWidth / 4 - 500, x1: innerWidth / 4 + 300, y: 500 }, { id: 'u:0', fenster: 'u', x0: innerWidth / 4 + 400, x1: innerWidth / 4 + 900, y: 900 }]; } if (!desk.kanten.length) return; clearInterval(warte); // Prüfbild: Kanten einzeichnen, Hunde hinaufspringen lassen
      desk.kanten.forEach(k => { const d = document.createElement('i'); d.style.cssText = 'position:fixed;height:3px;background:#e33;left:' + k.x0 + 'px;width:' + (k.x1 - k.x0) + 'px;top:' + k.y + 'px'; document.body.append(d); });
      hunde.forEach((H, i) => { const k = desk.kanten[i % Math.max(1, desk.kanten.length)]; if (!k) return; const s = H.s; s.x = kanteX((k.x0 + k.x1) / 2) + (i - 1) * 0.4; s.grund = grundBei(s.x); s.laeuft = false; s.timer = 9; const g1 = kanteHoehe(k, s); s.sprung = { t: 0, d: 0.6, g0: 0, g1, id: k.id, f: k.fenster, x0: k.x0 }; });
    }, 300); }
    if (e.probe === 'kraul') setTimeout(() => hunde.forEach(streichle), 2600);
    if (e.probe === 'treff' && hunde.length > 1) { const m = (hunde[0].s.x + hunde[1].s.x) / 2; hunde[0].s.x = m - 0.95; hunde[1].s.x = m + 0.95; hunde[0].s.timer = hunde[1].s.timer = 9; treffPause = 1.5; }
    if (e.probe === 'trag') setTimeout(() => hunde.forEach((H, i) => { const T = spielzeug[i]; if (T) { H.s.traegt = T; T.getragen = H; H.s.zx = H.s.x + (i ? 3 : -3); H.s.laeuft = true; H.s.tempo = 0.6; H.s.timer = 9; } }), 800);
    if (e.probe === 'hol') { setTimeout(() => { const T = spielzeug.find(D => D.art === 'knochen'); if (T) { T.vergraben = true; T.wartet = 99; } }, 3000); setTimeout(() => window.__trick({ id: hunde[0].c.id, art: 'hol:knochen' }), 8300); }
    if (e.probe === 'loch') setTimeout(() => { const T = spielzeug.find(D => D.art === 'knochen'), H = hunde[0]; if (T && H) { H.s.laeuft = false; H.s.yaw = H.s.yawZ = 1.1; beginneVergraben(H, T); H.s.grab.t = 2.19; H.s.grab.k.vorn.style.transform = H.s.grab.k.style.transform = 'scale(1)'; } }, 7600);
    if (e.probe === 'vergrab') setTimeout(() => { const T = spielzeug.find(D => D.art === 'ente'), H = hunde[0]; if (T && H) { H.s.laeuft = false; H.s.yaw = H.s.yawZ = 1.1; beginneVergraben(H, T); if (e.vergrabSpaet) H.s.grab.t = 2.2; } }, 5200);
    if (e.probe === 'wurf') setTimeout(() => hunde.forEach((H, i) => { H.s.laeuft = false; H.s.hoch = 0.4; H.s.fall = -5; H.s.wurfX = i ? -4 : 4; }), 8450);
    if (e.probe === 'napf') setTimeout(() => { ['napf', 'wasser'].forEach((art, i) => { const H = hunde[i], T = spielzeug.find(D => D.art === art && (!D.hund || !H || D.hund === H.c.id)); if (T && H) { los(H, T.x, 0, 1.4); H.s.spiel = T; } }); const N = spielzeug.filter(D => D.art === 'napf')[1]; if (N) { N.fuell = 0.5; napfInfoFest = N; } setInterval(() => hunde.forEach(H => { if (H.s.akt === 'friss' || H.s.akt === 'trink') H.s.aktT = 3; }), 300); }, 3200);
    if (['kratz', 'schau', 'schiel', 'dreh', 'schuettel', 'gaehn', 'nag', 'friss', 'trink', 'pinkel', 'streck', 'scheibe', 'schleck'].includes(e.probe)) setTimeout(() => hunde.forEach(H => { tu(H, e.probe, 9); H.s.aktD = 3; if (e.probe === 'streck') { H.s.aktD = 6.6; H.s.aktT = 3.7; } if (e.probe === 'kratz' || e.probe === 'nag') H.s.sitzZ = 1; }), 1200);
    if (e.probe === 'film' && e.film) {
      // Werbevideo im Hochformat: Hintergrundbild hinter der Bühne, fester Ablauf je Szene
      const hg = document.createElement('div');
      hg.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:-3;background:#ead9c0 center/cover no-repeat';
      if (e.film.bild) hg.style.backgroundImage = 'url(' + e.film.bild + ')';
      document.body.append(hg);
      const warte = ms => new Promise(f => setTimeout(f, ms));
      const ding = art => spielzeug.find(T => T.art === art);
      const K = 130 / e.groesse; // kleinere Hunde: Abstände in der Szene entsprechend weiter
      const stell = (H, x) => { H.s.x = H.s.zx = x * K; H.s.laeuft = false; H.s.timer = 1.5; };
      const wach = H => { H.s.timer = Math.max(H.s.timer, 1); };
      maus.wx = 0; maus.wy = 9; maus.ruhe = 0;
      (async () => {
        const [a, b, c] = hunde, nr = e.film.nr;
        hunde.forEach((H, i) => stell(H, (i - (hunde.length - 1) / 2) * 1.7));
        await warte(2200);
        document.title = 'film-start';
        if (nr === 1) { // Tricks
          await warte(900); trick(a, 'sitz'); await warte(1300); trick(b, 'maenn'); await warte(3400); trick(a, 'pfote'); await warte(2600); trick(b, 'platz'); await warte(1500); trick(a, 'maenn');
        } else if (nr === 2) { // Fressen und Trinken am eigenen Napf
          await warte(700);
          for (const H of [a, b]) { const T = spielzeug.find(D => D.hund === H.c.id); if (T) { los(H, T.x, 0, 1.3); H.s.spiel = T; } }
          setInterval(() => hunde.forEach(H => { if ((H.s.akt === 'friss' || H.s.akt === 'trink') && H.s.aktT < 1) H.s.aktT = 2.5; }), 300);
        } else if (nr === 3 || nr === 11) { // Flug: Jetpack im Astronautenanzug bzw. Flügel
          await warte(900);
          hunde.forEach((H, i) => setTimeout(() => { if (fliege(H) && H.s.flug) { H.s.flug.dauer = 30; if (H.jet) H.s.flug.h = (i ? 2.4 : 4.6) * K; } }, i * 1300));
          if (nr === 3) setInterval(() => hunde.forEach((H, i) => { if (H.s.flug && Math.random() < 0.35) H.s.flug.h = (1.6 + Math.random() * 4.2) * K; }), 2600);
        } else if (nr === 4) { // Ball werfen und holen
          const T = ding('ball');
          const wirf = r => { if (!T) return; T.getragen = null; hunde.forEach(A => { if (A.s.traegt === T) A.s.traegt = null; }); T.griff = false; T.x = -r * 1.6 * K; T.hoch = 1.2; T.vx = r * 2.6 * K; T.vy = 3.2; schickeHolen(T); };
          await warte(800); wirf(1); await warte(4300); wirf(-1); await warte(4300); wirf(1);
        } else if (nr === 5) { // Seifenblasen
          await warte(600); seifenblasen(a); await warte(3200); seifenblasen(b); await warte(3500); seifenblasen(a);
        } else if (nr === 6) { // Nickerchen in der Hütte, der Welpe tollt davor
          const T = ding('huette'); if (T) T.x = 0.9 * K;
          stell(a, 0.9); stell(b, -1.2);
          await warte(600); tu(a, 'gaehn', 2.2); tu(b, 'schau', 2); await warte(2400); nickerchen(a); await warte(1500); tu(b, 'dreh', 2.4); await warte(3000); tu(b, 'gaehn', 2.2); await warte(2400); trick(b, 'platz');
        } else if (nr === 7) { // Tracht
          await warte(700); trick(a, 'maenn'); await warte(1200); b.s.laeuft = false; b.s.timer = 4; belle(b); await warte(2800); tu(b, 'dreh', 2.4); await warte(2600); trick(a, 'sitz'); trick(b, 'pfote');
        } else if (nr === 8) { // Zerrseil
          const T = ding('seil'); if (T) { T.x = 0; T.hoch = 0; }
          stell(a, -1.1); stell(b, 1.1);
          await warte(900); beginneZerren(a, true); await warte(7000); beginneZerren(b, true);
        } else if (nr === 9) { // Welpen und Leckerli
          await warte(800);
          for (const x of [0.9, -1.1, 0.2]) { maus.wx = x * K; maus.wy = 3.2; wirfLeckerli(); await warte(3300); }
          hunde.forEach(H => { H.s.timer = 6; H.s.guckt = true; H.s.kullerZ = 1; });
        } else if (nr === 10) { // Mode
          await warte(700); tu(a, 'dreh', 2.4); await warte(1500); tu(b, 'schau', 2.2); await warte(2200); los(a, 1.2 * K, 0, 1.2); los(b, -1.2 * K, 0, 1.2); await warte(2600); trick(a, 'sitz'); tu(b, 'dreh', 2.4); await warte(3000); trick(b, 'maenn');
        } else if (nr === 12) { // Kraulen im Winter
          await warte(900); streichle(a); a.s.kraulD = 5; await warte(2600); b.s.laeuft = false; b.s.timer = 4; belle(b); await warte(1800); streichle(b); b.s.kraulD = 5; await warte(2800); trick(a, 'pfote'); tu(b, 'schuettel', 1.4);
        }
      })();
    }
    if (e.probe === 'demo') {
      // Fester Ablauf fürs Demovideo: Hintergrund, Taskleiste und ein nachgestellter Mauszeiger
      document.body.style.background = 'linear-gradient(#4f86d1, #9cc3ee 72%, #c5dbf3)';
      const leiste = document.createElement('div');
      leiste.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:' + e.flaechen[0].boden + 'px;background:#1b2230;z-index:-1';
      const zeiger = document.createElement('div');
      zeiger.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 1v24l6-6 4 9 4-2-4-9h9z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      zeiger.style.cssText = 'position:fixed;left:0;top:0;z-index:9;pointer-events:none';
      document.body.append(leiste, zeiger);
      let zx = 980, zy = 110;
      const setze = () => { zeiger.style.transform = 'translate(' + zx + 'px,' + zy + 'px)'; setzeMaus(zx, zy); ziehe(zx, zy); zieheDing(zx, zy); };
      const fahre = (x, y, ms) => new Promise(fertig => {
        const x0 = zx, y0 = zy, t0 = performance.now();
        const iv = setInterval(() => {
          const a = Math.min(1, (performance.now() - t0) / ms), w = a * a * (3 - 2 * a);
          zx = x0 + (x - x0) * w; zy = y0 + (y - y0) * w; setze();
          if (a >= 1) { clearInterval(iv); fertig(); }
        }, 33);
      });
      const warte = ms => new Promise(f => setTimeout(f, ms));
      const ort = H => ({ x: innerWidth / 2 + H.s.x * e.groesse, y: innerHeight - (H.s.grund + H.s.g + 0.95 * H.gr) * e.groesse });
      const ortDing = T => ({ x: innerWidth / 2 + T.x * e.groesse, y: innerHeight - (T.grund + T.hoch + T.r) * e.groesse });
      const ding = art => spielzeug.find(T => T.art === art);
      setze();
      (async () => {
        const [a, b, c, d] = hunde;
        let p;
        await warte(3000);
        tu(a, 'schau', 3); await warte(1400);
        b.s.laeuft = false; b.s.timer = 3; belle(b); await warte(1500);
        tu(c, 'kratz', 2.8); c.s.sitzZ = 1;
        p = ort(a); await fahre(p.x, p.y, 1200); streichle(a); await warte(2400);
        b.s.laeuft = false; b.s.timer = 9; p = ort(b); await fahre(p.x, p.y, 900);
        griffHund = b; griffStart = { x: zx, y: zy, gezogen: false };
        await fahre(zx + 240, zy - 190, 1300); await warte(600); await fahre(zx + 70, zy + 40, 600); lass(); await warte(2000);
        tu(d, 'schiel', 2.8); Object.assign(a.s, { laeuft: false, sabber: 4, tropf: 0.3, sitzZ: 1, timer: 5 }); await warte(3000);
        const ball = ding('ball');
        p = ortDing(ball); await fahre(p.x, p.y, 900);
        griffDing = ball; ball.griff = true; griffStart = { x: zx, y: zy, gezogen: false };
        await fahre(zx + 110, zy - 170, 500); await fahre(zx - 260, zy - 60, 240); lass(); await warte(5000);
        const napf = ding('napf'), wasser = ding('wasser');
        los(c, napf.x, 0, 1.4); c.s.spiel = napf; los(d, wasser.x, 0, 1.4); d.s.spiel = wasser; await warte(7000);
        tu(b, 'dreh', 2.4); b.s.sitzZ = 0; tu(a, 'gaehn', 2.2); await warte(3200);
        await fahre(innerWidth / 2, innerHeight - 300, 900); rufe(); await warte(5000);
        document.title = 'demo-fertig';
      })();
    }
    if (e.probe === 'kuller') hunde.forEach(H => { H.s.timer = 9; H.s.guckt = true; H.s.kullerZ = 1; });
    if (e.probe === 'sprung') hunde.forEach((H, i) => { H.s.timer = 9; H.s.yaw = H.s.yawZ = i ? -1.0 : 1.0; });
    if (['sitzT', 'platz', 'pfote', 'maenn', 'buddel', 'nies'].includes(e.probe)) setTimeout(() => hunde.forEach((H, i) => { if (e.probe === 'buddel' || e.probe === 'nies') { tu(H, e.probe, 9); H.s.yawZ = H.s.yaw = i ? -0.9 : 0.9; } else trick(H, { sitzT: 'sitz' }[e.probe] || e.probe); H.s.aktT = Math.max(H.s.aktT, 9); H.s.aktD = 9; }), 3000);
    if (e.probe === 'seil') setTimeout(() => { const T = spielzeug.find(A => A.art === 'seil'); if (T) { T.griff = true; T.hoch = 1.1; setInterval(() => { T.x += 0.012; }, 16); } }, 3000);
    if (e.probe === 'platz') setTimeout(() => { tu(hunde[0], 'scheibe', 9); hunde[0].s.aktD = 3; hunde[0].s.sitzZ = 0; hunde[0].s.timer = 9; setTimeout(() => los(hunde[1], hunde[0].s.x - 2.6, 0, 1.5), 1000); }, 4300);
    if (e.probe === 'zerr') setTimeout(() => beginneZerren(hunde[0], true), 3000);
    if (e.probe === 'korb') setTimeout(() => { desk.papierkorb = { x: innerWidth / 2 + e.groesse * 1.2, y: innerHeight - e.groesse * 0.8, voll: true }; geheZumKorb(hunde[0]); }, 4500);
    if (e.probe === 'schlafplatz') setTimeout(() => hunde.forEach((H, i) => { const P = spielzeug.filter(T => T.platz)[i]; H.s.timer = 20; if (P) { H.s.x = P.x; H.s.platz = P; P.gast = H; H.s.laeuft = false; tu(H, 'nick', 30); } }), 2500);
    if (e.probe === 'blasen') setTimeout(() => seifenblasen(hunde[0]), 4200);
    if (e.probe === 'sprech') setTimeout(() => melde('Zeit für eine Pause!', 'streck'), 6800);
    if (e.probe === 'stups') setTimeout(() => { maus.wx = hunde[0].s.x + 2.2; maus.wy = grundBei(maus.wx) + 2.3; maus.ruhe = 20; stupsPause = 0; }, 1500);
    if (e.probe === 'leckerli') setTimeout(() => { maus.wx = 0.4; maus.wy = 2.5; wirfLeckerli(); }, 2600);
    if (e.probe === 'wende') hunde.forEach((H, i) => { H.s.timer = 9; H.s.yaw = i ? 0.6 : -0.6; H.s.yawZ = i ? -1.6 : 1.6; });
    if (e.probe === 'frisbee') setTimeout(() => { const T = spielzeug.find(A => A.art === 'frisbee'); if (T) { T.fangFest = true; hunde.forEach((H, i) => { lassFallen(H); H.s.laeuft = false; H.s.spiel = null; H.s.x = H.s.zx = 2 + i * 3; }); T.getragen = null; T.x = -7; T.hoch = 1.6; T.vx = 4.5; T.vy = 1.4; setInterval(() => console.log('PRUEF fang ' + hunde.map(H => 'x=' + H.s.x.toFixed(1) + ' h=' + H.s.hoch.toFixed(2) + (H.s.fang ? ' springt' : '') + (H.s.traegt ? ' trägt' : '')).join(' | ') + ' ok=' + T.fangOk), 300); window.__fr = setInterval(() => console.log('PRUEF frisbee x=' + T.x.toFixed(2) + ' h=' + T.hoch.toFixed(2) + ' rot=' + T.root.rotation.z.toFixed(2)), 300); } }, 2000);
    if (e.probe === 'uniform' || e.probe === 'uniform2' || e.probe === 'brille' || e.probe === 'astro' || e.probe === 'astrow' || e.probe === 'tracht') setInterval(() => hunde.forEach((H, i) => { H.s.timer = 9; H.s.laeuft = false; H.s.guckt = false; H.s.aktT = 0; H.s.sitzZ = 0; H.s.x = (e.mitte == null ? 0 : (e.mitte - innerWidth / 2) / e.groesse) + (i - 2.5) * 2.2; H.s.yawZ = H.s.yaw = e.probe === 'brille' ? (i % 2 ? -0.5 : 0.5) : e.probe === 'uniform' ? [0.95, -0.95, 0.5, 2.5, -0.5, 1.1][i % 6] : [0.9, -0.9, 0.3, -0.3, 2.6, 1.1][i % 6]; }), 100);
    if (e.probe === 'anzug') setInterval(() => hunde.forEach((H, i) => { H.s.timer = 9; H.s.laeuft = false; H.s.guckt = false; H.s.aktT = 0; H.s.sitzZ = 0; H.s.x = (i - 2.5) * 2.2; H.s.yawZ = H.s.yaw = [2.6, -2.4, 0.5, 2.9, -1.3, 1.3][i % 6]; }), 100);
    if (e.probe === 'name' || e.probe === 'alle') hunde.forEach((H, i) => { H.s.timer = 9; H.s.yawZ = H.s.yaw = [0, 0.9, -0.9, 0, 2.6, -0.5][i % 6]; });
  } else {
    // Ohne Hauptprozess (im Browser geöffnet): Maus direkt, Klick ruft oder streichelt.
    uebernimm({});
    addEventListener('pointermove', ev => setzeMaus(ev.clientX, ev.clientY));
    addEventListener('pointerdown', ev => { const H = treffer(ev.clientX, ev.clientY); if (H) streichle(H); else rufe(); });
  }
  let zuletzt = performance.now(), hochGemeldet = false, launeT = 1;
  const takt = 1000 / BILDER_JE_SEKUNDE - 2;
  let filmHand = false;
  const bild = (jetzt, hand) => {
    if (!hand) requestAnimationFrame(bild);
    if (filmHand && !hand) return;
    if (!hand && jetzt - zuletzt < takt) return;
    const dt = Math.min(0.06, (jetzt - zuletzt) / 1000); zuletzt = jetzt;
    const v = Math.hypot(maus.wx - maus.lx, maus.wy - maus.ly) / Math.max(dt, 0.001);
    maus.tempo = zu(maus.tempo, v, dt, 8); maus.lx = maus.wx; maus.ly = maus.wy;
    begegne(dt);
    ordneTiefe();
    hunde.forEach((H, i) => { denke(H, dt); bewege(H, dt, jetzt / 1000, i); });
    zeigeNamen(); zeigeNapfInfo();
    hunde.forEach(H => wuensche(H, dt));
    hunde.forEach(pruefeKorb); zerre(dt); haltePlatzFrei(); hunde.forEach(H => vergrabe(H, dt));
    bewegeLeckerli(dt); pruefeStunde(); schneie(dt); glitzer(dt);
    bewegeBlasen(dt); helfer(dt); termineTakt(dt); bewegeSprueche(dt);
    launeT -= dt;
    if (launeT <= 0 && window.hunde && window.hunde.laune) { launeT = 2; window.hunde.laune(hunde.map(H => ({ id: H.c.id, hunger: H.s.hunger, durst: H.s.durst, lust: H.s.lust, muede: H.s.muede || 0 }))); }
    bewegeSpielzeug(dt); verdeckeTropfen(); gastTakt(dt);
    renderer.render(szene, kamera);
  };
  requestAnimationFrame(bild);
  if (e.probe === 'film') {
    // Aufnahme Bild für Bild: ab dem ersten Schritt läuft eine eigene Uhr (1/30 s je Schritt) auch für Wartezeiten und Zeitmessung
    const echt = performance.now.bind(performance), cT = window.clearTimeout.bind(window), cI = window.clearInterval.bind(window), liste = new Map();
    let uhr = 0, nr = 1, filmStart = null, taktNr = 0;
    window.__filmSchritt = () => {
      if (!filmHand) {
        filmHand = true; uhr = echt(); zuletzt = uhr; performance.now = () => uhr;
        window.setTimeout = (fn, ms, ...a) => { liste.set(++nr, { bei: uhr + (ms || 0), fn, a }); return -nr; };
        window.setInterval = (fn, ms, ...a) => { liste.set(++nr, { bei: uhr + (ms || 1), fn, a, je: Math.max(1, ms || 1) }); return -nr; };
        window.clearTimeout = id => (id < 0 ? liste.delete(-id) : cT(id));
        window.clearInterval = id => (id < 0 ? liste.delete(-id) : cI(id));
      }
      uhr += 1000 / 30;
      // --takt=datei.json: Schlagzeiten der Filmmusik (ms ab Aufnahmebeginn), die Hunde nicken genau darauf
      if (e.film && e.film.takt) { if (filmStart == null) { filmStart = uhr; desk.pulsZ = 3; } while (taktNr < e.film.takt.length && e.film.takt[taktNr] <= uhr - filmStart) { taktNr++; desk.pulsT = uhr; desk.pulsZ++; } }
      for (const [id, z] of [...liste]) if (z.bei <= uhr) { if (z.je) z.bei += z.je; else liste.delete(id); try { z.fn(...z.a); } catch { /* weiter */ } }
      bild(uhr, true);
      return new Promise(f => requestAnimationFrame(() => requestAnimationFrame(() => f(1))));
    };
  }
}

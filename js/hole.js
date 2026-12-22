// Deep space for the notes map, drawn on the graphics card (WebGL2): a black hole whose light is really traced around it,
// a galaxy of drifting dust, the notes as glowing stars, and the links between them. map.js decides where everything is.
export const RS = 25; // the hole's Schwarzschild radius in map units; its shadow comes out 2.6 times that

const FULL = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
// Smooth noise read from a small block of random numbers (uNoise). Computing it instead makes the driver compile for ten seconds.
const NOISE = `
uniform highp sampler3D uNoise;
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); return textureLod(uNoise, (i + f * f * f * (f * (f * 6. - 15.) + 10.) + .5) / 64., 0.).r; }
float fbm(vec3 p, int n){ float s = 0., a = .5; for (int i = 0; i < n; i++) { s += a * vn(p); p = p * 2.03 + vec3(17.1, 9.2, 5.7); a *= .5; } return s; }`;

// The far sky, painted once into a texture (longitude × latitude) so that looking it up along a bent ray is cheap.
const SKY = `#version 300 es
precision highp float; uniform vec2 uRes; uniform vec3 uAcc, uBase, uSA, uSB, uSC, uSD; uniform vec4 uNeb; out vec4 o;${NOISE} // uNeb: clouds, dust lanes, milky way, northern lights
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; float th = uv.x * 6.2831853 - 3.14159265, ph = uv.y * 3.14159265;
  vec3 d = vec3(cos(th) * sin(ph), cos(ph), sin(th) * sin(ph));
  float lat = dot(d, normalize(vec3(.42, 1., -.3))), band = exp(-lat * lat * 7.), core = exp(-lat * lat * 30.);
  vec3 w = d * 2.1 + 1.5 * vec3(fbm(d * 1.6 + 3., 4), fbm(d * 1.6 + 11., 4), fbm(d * 1.6 + 23., 4));
  float a = fbm(w, 6), b = fbm(w * 1.8 + 40., 6), c = fbm(d * 6. + a * 3. + 60., 6);
  vec3 col = vec3(0.);
  col += uSA * pow(smoothstep(.40, .80, a), 1.7) * (.3 + band);
  col += uSB * pow(smoothstep(.44, .82, b), 1.7) * (.35 + .9 * band);
  col += uSC * pow(smoothstep(.52, .86, a * .55 + c * .55), 2.) * (.15 + band);
  col += uAcc * .10 * pow(smoothstep(.45, .85, b * .5 + c * .5), 2.) * (.3 + band);
  if (uNeb.w > 0.) { // curtains of light standing on the horizon
    float n1 = fbm(vec3(d.x * 2.6, d.y * .35, d.z * 2.6) + w * .32 + 90., 5), n2 = fbm(vec3(d.x * 9., d.y * .5, d.z * 9.) + w * .5 + 30., 4), cu = pow(1. - abs(2. * n1 - 1.), 7.) * (.35 + 1.3 * n2 * n2), up = d.y + .55 * (a - .5);
    col += mix(uSB, uSA, smoothstep(-.12, .5, up)) * cu * smoothstep(-.42, -.02, up) * exp(-max(up, 0.) * 2.6) * uNeb.w;
  }
  col = col * uNeb.x + uSD * core * (.25 + c) * (.35 + a) * uNeb.z + uBase;
  col *= 1. - uNeb.y * smoothstep(.46, .66, fbm(d * 3.6 + w * .5 + 80., 6)) * exp(-lat * lat * 26.); // dust lanes through the milky way
  o = vec4(max(col, 0.), 1.);
}`;
const SMOKE = `#version 300 es
precision highp float; uniform vec2 uRes; out vec4 o;${NOISE}
void main(){ vec2 q = gl_FragCoord.xy / uRes * 2., i = floor(q), u = fract(q) * 2. - 1.; float r = length(u), k = i.x + i.y * 2.;
  vec3 p = vec3(u * 1.7, k * 9.); p += 1.3 * vec3(fbm(p + 5., 4), fbm(p + 15., 4), 0.);
  o = vec4(pow(smoothstep(.34, .85, fbm(p, 6)), 1.4) * pow(max(0., 1. - r), 1.3) * 2.2); }`;

// One ray per pixel through curved space. Units here are Schwarzschild radii, so the horizon is at r = 1.
const SCENE = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uView; uniform float uF, uT, uSpin; uniform vec3 uCam, uFw, uRt, uUp; uniform int uN, uAA; uniform sampler2D uSky; out vec4 o;
uniform vec3 uH0, uH1, uH2, uH3, uRing, uTA, uTB, uStar; uniform vec4 uDisk, uGas, uJet; // uDisk: outer edge, falloff, haze, corona · uGas: light, clean rings, Doppler brightness, two colours · uStar: brightness, colour, how many are missing
const float SPH = 17.;${NOISE}
vec3 stars(vec3 d){
  vec3 a = abs(d), c = vec3(0.); vec2 q; float f, px = 1. / (uF * uRes.x / uView.x);
  if (a.x >= a.y && a.x >= a.z) { q = d.yz / a.x; f = d.x > 0. ? 1. : 2.; } else if (a.y >= a.z) { q = d.xz / a.y; f = d.y > 0. ? 3. : 4.; } else { q = d.xy / a.z; f = d.z > 0. ? 5. : 6.; }
  float wrap = 1. + dot(q, q);
  for (int l = 0; l < 3; l++) {
    float n = l == 0 ? 17. : l == 1 ? 46. : 105.; vec2 g = q * n, i = floor(g), e = fract(g) - .5; vec3 s = vec3(i, f * 7.3 + float(l) * 31.);
    float h = h31(s); if (h < (l == 0 ? .55 : .52) + uStar.z * .47) continue;
    vec2 off = (vec2(h31(s + 3.1), h31(s + 7.7)) - .5) * (l == 0 ? .8 : .97); float m = h31(s + 13.3), dist = length(e - off) / n / wrap;
    float lum = (l == 0 ? 2.6 * pow(m, 5.) + .25 : l == 1 ? .75 * pow(m, 3.) + .07 : .3 * pow(m, 2.) + .03) * (.85 + .15 * sin(uT * (1. + 2. * h) + m * 40.));
    float sg = px * (l == 0 ? .7 + .5 * m : .62), k = exp(-dist * dist / (2. * sg * sg));
    if (l == 0) k += .012 * px / (dist + px) * step(.7, m);
    vec3 tint = h > .9 ? vec3(1., .72, .5) : h > .75 ? vec3(1., .92, .78) : h > .62 ? vec3(.66, .78, 1.) : vec3(.93, .95, 1.);
    c += mix(vec3(.93, .95, 1.), tint, uStar.y) * lum * k;
  }
  return c * uStar.x;
}
vec3 sky(vec3 d){ return textureLod(uSky, vec2(atan(d.z, d.x) / 6.2831853 + .5, acos(clamp(d.y, -1., 1.)) / 3.14159265), 0.).rgb + stars(d); }
float prof(float r){ return pow(3. / r, uDisk.y) * smoothstep(2.55, 3.25, r) * smoothstep(uDisk.x, uDisk.x * .4516, r); }
vec3 heat(float t){ return t < .5 ? mix(uH0, uH1, t * 2.) : t < .8 ? mix(uH1, uH2, (t - .5) / .3) : mix(uH2, uH3, min(1., (t - .8) / .3)); }
// The gas where a ray crosses the disk: light in rgb, how much it hides in a.
vec4 disk(vec3 p, vec3 v){
  float r = length(p.xz); if (r < 2.55 || r > uDisk.x) return vec4(0.);
  float phi = atan(p.z, p.x), om = uSpin * 2.1 * pow(r, -1.5), d = 0., fine = 0., thread = 0., cl = smoothstep(24., 8., distance(p, uCam));
  for (int k = 0; k < 2; k++) { // the inside laps the outside, which would wind the gas up for ever: fade between two copies that start over in turn
    float ph = fract(uT / 30. + .5 * float(k)), w = 1. - abs(2. * ph - 1.), a = phi - om * (ph - .5) * 30. + 1.5 * log(r) + float(k) * 2.;
    vec3 q = vec3(cos(a), sin(a), 0.) * 1.7; q.z = r * .9 + float(k) * 13.;
    q.z += .55 * vn(q * 1.4 + 7.);
    d += w * fbm(vec3(q.xy, q.z * 1.5), 6);
    fine += w * (.7 * vn(vec3(q.xy * 2.6, q.z * 9.)) + .3 * vn(vec3(q.xy * 7., q.z * 27.)));
    if (cl > 0.) thread += w * (1. - abs(2. * vn(vec3(q.xy * 5., q.z * 21. + 3. * d)) - 1.)) * (.45 + .55 * vn(vec3(q.xy * 23., q.z * 88.)));
  }
  fine = mix(fine, .28 + 1.15 * thread * thread, cl * .72); // from close by the gas breaks up into threads
  float gas = smoothstep(.27, .76, d) * (.42 + 1.15 * fine * fine), pr = prof(r);
  gas *= .72 + .28 * smoothstep(.0, .5, abs(fract(r * .42 + .12 * sin(phi)) - .5) * 2.); // faint gaps, like the rings of a planet
  if (uGas.y > 0.) { // rings: the same brightness all the way round, with clean gaps
    float g = smoothstep(.3, .72, .6 * vn(vec3(r * 2.7, 1.5, 2.5)) + .4 * vn(vec3(r * 10., 5.5, 2.5))) * (1. - .9 * exp(-pow((r - 6.6) / .32, 2.))) * (.8 + .4 * vn(vec3(r * 34., 8.5, .5)));
    gas = mix(gas, g * (.85 + .3 * fine), uGas.y);
  }
  float be = sqrt(.5 / (r - 1.)) * .9, sd = dot(vec3(-p.z, 0., p.x) / r, -v), dop = sqrt(1. - be * be) / (1. - be * sd); // the side turning towards you is brighter
  float t = pow(3. / r, .66) * mix(1., dop, .3) * (.78 + .26 * gas);
  vec3 hc = heat(t); hc = mix(hc, mix(uTB, uTA, smoothstep(-.6, .6, sd)) * (.25 + 1.1 * dot(hc, vec3(.34))), uGas.w); // light from the side coming closer turns one colour, from the other side another
  return vec4(hc * pr * (.06 + 2.3 * gas * gas + .35 * gas) * pow(dop, uGas.z) * 1.75 * uGas.x, clamp(pr * 1.6 + .25, 0., 1.) * smoothstep(.02, .6, gas) * smoothstep(uDisk.x, uDisk.x * .645, r) * .93);
}
// Light gathered from the two jets along one step of a ray: a Gaussian beam around the poles, added up exactly, so a long step can't miss it.
float th(float x){ return tanh(clamp(x, -9., 9.)); } // some drivers overflow beyond that
vec3 jets(vec3 p, vec3 q, float dt){
  vec2 e = q.xz - p.xz; float l = max(length(e), 1e-3), a = dot(p.xz, e) / l; vec3 m = mix(p, q, clamp(-a / l, 0., 1.)); float y = abs(m.y); if (y < 1.05 || y > 16.) return vec3(0.);
  float d2 = max(dot(p.xz, p.xz) - a * a, 0.), w = .13 + .05 * y, W = w * 3.6, b = a + l;
  float core = exp(-d2 / (w * w)) * w * (th(1.2 * b / w) - th(1.2 * a / w)), haze = exp(-d2 / (W * W)) * W * (th(1.2 * b / W) - th(1.2 * a / W));
  float kn = .45 + 1.5 * pow(vn(vec3(y * 1.1 - uT * 1.3 * uSpin, 4.5, sign(m.y) * 7.5)), 2.), f = smoothstep(1.05, 2.6, y) * exp(-y * .17) * smoothstep(16., 10., y) * dt / l;
  return (mix(uJet.rgb, vec3(1.), .55) * core * 1.5 * kn + uJet.rgb * haze * .13 * (.5 + kn)) * f * uJet.w;
}
float near = 99.; // how close the last traced ray came to the hole
float part(float s, float b2){ float q = b2 + s * s; return s / (3. * b2 * q * sqrt(q)) + 2. * s / (3. * b2 * b2 * sqrt(q)); } // ∫ds/(b²+s²)^5/2: the bending gathered so far along a nearly straight ray
vec3 trace(vec3 rd){
  float s0 = dot(uCam, rd); vec3 bv = uCam - rd * s0; float b = max(length(bv), .4), b2 = b * b, b3 = 1.5 * b * b2, bend = 1. / b - b3 * part(s0, b2), r0 = length(uCam), tr = 1.; near = 99.;
  vec3 col = vec3(0.), dir = rd;
  if (b < SPH && (s0 < 0. || r0 < SPH)) {
    float S = sqrt(SPH * SPH - b2), se = max(s0, -S); bend -= b3 * (part(S, b2) - part(se, b2)); // outside this sphere the formula is enough
    vec3 p = uCam + rd * (se - s0), v = rd, L = cross(p, v); float h = -1.5 * dot(L, L), r = length(p), low = 99.; bool fell = false; vec3 ac = h * p / (r * r * r * r * r);
    for (int i = 0; i < uN; i++) {
      float dt = clamp(.115 * (r - .62), .035, 1.6); vec3 q = p + v * dt + .5 * ac * dt * dt; float rn = length(q); vec3 an = h * q / (rn * rn * rn * rn * rn); v += .5 * (ac + an) * dt;
      if (uJet.w > 0.) col += tr * jets(p, q, dt);
      if (p.y * q.y < 0.) { vec4 D = disk(mix(p, q, p.y / (p.y - q.y)), normalize(v)); col += tr * D.rgb; tr *= 1. - D.a; }
      float ry = length(q.xz); if (abs(q.y) < ry * .45 && ry > 2.5 && ry < 12.) col += tr * heat(pow(3. / ry, .62)) * prof(ry) * exp(-abs(q.y) * 9. / ry) * dt * .035 * uDisk.z; // haze above and below it
      p = q; ac = an; r = rn; near = low = min(low, r);
      if (r < 1.) { fell = true; break; }
      if ((r > SPH && dot(p, v) > 0.) || tr < .01) break;
    }
    if (fell || r < 2.) return col;
    dir = normalize(v); bv = p - dir * dot(p, dir);
    col += tr * uRing * (exp(-(low - 1.5) * 13.) * 1.5 + exp(-(low - 1.5) * 3.) * .10); // light that nearly orbited: the photon ring
    if (uDisk.w > 0.) { vec3 u = normalize(bv); col += tr * uRing * uDisk.w * (exp(-(low - 1.5) * 1.15) * (.12 + 1.5 * pow(vn(u * 4.3 + vec3(0., 0., uT * .05 * uSpin)), 3.)) + exp(-(low - 1.5) * .42) * .28 * pow(vn(u * 9. + 20.), 3.)); } // a corona with streamers, like the sun's in an eclipse
  }
  if (tr > .01) col += tr * sky(normalize(dir - normalize(bv) * tan(min(bend, 1.2))));
  return col;
}
void main(){
  vec3 c = vec3(0.); int n = 0;
  for (int i = 0; i < uAA; i++) {
    if (i > 0 && near > 3.4) break; // more rays only around the ring and the inner disk, where the fine detail is
    n++;
    vec2 j = uAA == 1 ? vec2(0.) : i == 0 ? vec2(.125, .375) : i == 1 ? vec2(-.375, .125) : i == 2 ? vec2(.375, -.125) : vec2(-.125, -.375);
    vec2 px = (gl_FragCoord.xy + j) / uRes * uView - uView * .5;
    c += trace(normalize(uFw * uF + uRt * px.x + uUp * px.y));
  }
  o = vec4(min(c / float(n), 24.), 1.);
}`;

// Where a map point lands on screen (from the centre, y up) and its depth. Anything behind the hole is seen around it.
const PROJ = `
uniform vec2 uView; uniform float uF, uT, uDpr; uniform vec3 uCam, uFw, uRt, uUp, uHole; float far = 1.; // far: fades what is straight behind the hole, where one point would smear into a ring
vec3 proj(vec3 p){ vec3 v = p - uCam; float z = dot(v, uFw); vec2 s = vec2(dot(v, uRt), dot(v, uUp)) / max(z, 1.) * uF;
  if (z > uHole.z) { vec2 e = s - uHole.xy; float r = length(e) + 1e-3, R = ${2 * RS}. * uF * uF * (z - uHole.z) / (z * uHole.z); s = uHole.xy + e * (r + sqrt(r * r + 4. * R)) / (2. * r); far = smoothstep(.12, .7, r / sqrt(R + 1.)); }
  return vec3(s, z); }`;
// Dust, gas and comets: each point rides a circle  centre + U cos + V sin.
const DUST_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aU; layout(location=1) in vec3 aV; layout(location=2) in vec4 aO; layout(location=3) in vec4 aC; uniform float uMax; flat out vec4 vC; flat out vec2 vK;${PROJ}
void main(){ float a = aO.y + aO.z * uT; vec3 s = proj(aU * cos(a) + aV * sin(a) + vec3(0., aO.x, 0.)); float px = aO.w * uF / max(s.z, 1.) * uDpr, big = step(40., aO.w), lo = 1.7;
  float f = px < lo ? px * px / (lo * lo) : 1.; gl_PointSize = clamp(px, lo, uMax);
  f *= far * smoothstep(20., 140. + aO.w * 2.2, s.z) * mix(.82 + .18 * sin(uT * 1.6 + aO.y * 37.), 1., big);
  vC = vec4(aC.rgb * aC.a * f, 1.); vK = vec2(big, aO.y * 5.); gl_Position = s.z < 10. || f < .004 ? vec4(2., 2., 2., 1.) : vec4(s.xy / (uView * .5), 0., 1.); }`;
const DUST_F = `#version 300 es
precision highp float; flat in vec4 vC; flat in vec2 vK; uniform sampler2D uSmoke; out vec4 o;
void main(){ vec2 u = gl_PointCoord * 2. - 1.; float r = dot(u, u); if (r > 1.) discard;
  if (vK.x > .5) { float c = cos(vK.y), s = sin(vK.y); vec2 q = vec2(c * u.x - s * u.y, s * u.x + c * u.y) * .5 + .5; o = vec4(vC.rgb * textureLod(uSmoke, (clamp(q, .01, .99) + floor(fract(vK.y * vec2(3.7, 5.3)) * 2.)) * .5, 0.).r, 1.); }
  else o = vec4(vC.rgb * exp(-r * 4.) * (1. - r), 1.); }`;
const STAR_V = `#version 300 es
precision highp float; layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform vec2 uView; uniform float uDpr, uMax; flat out vec4 vC; flat out float vA;
void main(){ vC = aC; vA = aP.w; gl_PointSize = min(aP.z * uDpr, uMax); gl_Position = vec4(aP.x / uView.x * 2. - 1., 1. - aP.y / uView.y * 2., 0., 1.); }`;
const STAR_F = `#version 300 es
precision highp float; flat in vec4 vC; flat in float vA; out vec4 o;
void main(){ vec2 u = gl_PointCoord * 2. - 1.; float r = length(u); if (r > 1.) discard; float e = (1. - r) * (1. - r);
  float core = exp(-r * r * 190.), halo = exp(-r * r * 30.) * .42 + .008 / (r * r + .02) * e;
  vec2 a = abs(u), g = abs(vec2(u.x + u.y, u.x - u.y)) * .7071;
  float sp = (exp(-a.x * 70.) * exp(-a.y * 5.5) + exp(-a.y * 70.) * exp(-a.x * 5.5) + .3 * (exp(-g.x * 80.) * exp(-g.y * 11.) + exp(-g.y * 80.) * exp(-g.x * 11.))) * e * vC.a;
  o = vec4((vC.rgb * (halo * 1.5 + sp * .9) + mix(vC.rgb, vec3(1.), .62) * core * 2.) * vA, 1.); }`;
// A link: a strip that curves away from the hole, with a pulse of light running along it.
const LINK_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec3 aCa; layout(location=3) in vec3 aCb; layout(location=4) in vec4 aK;
out vec3 vC; out vec4 vQ; out vec3 vS; flat out vec2 vH;${PROJ}
vec3 at(float u){ vec3 m = (aA + aB) * .5; float d = distance(aA, aB); m += (normalize(m * vec3(1., .35, 1.) + vec3(0., .01, 0.)) * .22 + vec3(0., .10, 0.)) * d * aK.z; return mix(mix(aA, m, u), mix(m, aB, u), u); }
void main(){ float u = float(gl_VertexID / 2) / 20., side = float(gl_VertexID % 2) * 2. - 1.; vec3 s = proj(at(u)); float f = far; vec3 n = proj(at(u + .01)); vec2 t = normalize(n.xy - s.xy + 1e-4); float w = (aK.w > .5 ? 5. : 2.6);
  vC = mix(aCa, aCb, u); vQ = vec4(u, side, aK.x * f * smoothstep(30., 180., s.z), aK.y); vS = s; vH = vec2(aK.w, distance(aA, aB)); gl_Position = s.z < 10. ? vec4(2., 2., 2., 1.) : vec4((s.xy + vec2(-t.y, t.x) * side * w) / (uView * .5), 0., 1.); }`;
const LINK_F = `#version 300 es
precision highp float; in vec3 vC; in vec4 vQ; in vec3 vS; flat in vec2 vH; uniform vec3 uHole; uniform float uT, uF, uFlow; out vec4 o;
void main(){ if (vS.z > uHole.z && length(vS.xy - uHole.xy) < ${(RS * 2.6).toFixed(1)} * uF / uHole.z) discard;
  float x = vQ.y * vQ.y, line = exp(-x * (vH.x > .5 ? 9. : 5.)) * (1. - x), ends = smoothstep(0., .06, vQ.x) * smoothstep(1., .94, vQ.x);
  float p = fract(vQ.x * .5 - uT * (.05 + .05 * vQ.w) + vQ.w * 7.) - .5, run = exp(-p * p * 900.) * uFlow;
  o = vec4((vC * line * ends * (1. + vH.x * .6) + mix(vC, vec3(1.), .5) * run * line * (2.2 + vH.x * 2.)) * vQ.z, 1.); }`;

const COPY = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec2 uRes; out vec4 o; void main(){ o = textureLod(uA, gl_FragCoord.xy / uRes, 0.); }`;
const DOWN = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec2 uRes, uPx; uniform float uCut; out vec4 o;
void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 c = textureLod(uA, u, 0.).rgb * .5; for (int i = 0; i < 4; i++) c += textureLod(uA, u + vec2(i & 1, i >> 1) * uPx * 2. - uPx, 0.).rgb * .125;
  float l = max(c.r, max(c.g, c.b)); o = vec4(c * (uCut > 0. ? smoothstep(uCut * .4, uCut * 2., l) : 1.), 1.); }`;
const UPS = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec2 uRes, uPx; uniform float uK; out vec4 o;
void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 c = textureLod(uA, u, 0.).rgb * 4.;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += textureLod(uA, u + d * uPx, 0.).rgb; c += textureLod(uA, u + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * uPx, 0.).rgb * 2.; }
  o = vec4(c / 16. * uK, 1.); }`;
const FINAL = `#version 300 es
precision highp float; uniform sampler2D uA, uB; uniform vec2 uRes; uniform float uT, uEx, uBloom, uSat, uGrain; out vec4 o;
void main(){ vec2 u = gl_FragCoord.xy / uRes, q = u - .5; vec3 c = textureLod(uA, u, 0.).rgb + textureLod(uB, u, 0.).rgb * uBloom; c *= 1. - dot(q, q) * .55;
  float l = max(c.r, max(c.g, c.b)) + 1e-4; c = mix(1. - exp(-c * uEx), c / l * (1. - exp(-l * uEx)), .5); c = mix(c, c * c * (3. - 2. * c), .25); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uSat);
  o = vec4(c + (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * (1. / 255. + uGrain * (.25 + sqrt(l))), 1.); }`; // a little noise, so dark gradients don't show steps; more of it is film grain

const LEVELS = [[1, 4, 260], [1, 2, 230], [1, 1, 210], [0.72, 1, 180], [0.52, 1, 150], [0.38, 1, 120]]; // [resolution, samples per pixel, steps along a ray], from best to fastest

// A theme from cosmos.js as the shaders want it.
const uniforms = t => ({ uH0: t.heat[0], uH1: t.heat[1], uH2: t.heat[2], uH3: t.heat[3], uRing: t.ring, uTA: t.two[0], uTB: t.two[1], uStar: t.stars, uDisk: [t.size, t.fall, t.haze, t.corona], uGas: [t.light, t.rings, t.doppler, t.twoTone],
  uJet: [...t.jetC, t.jets], uBloom: t.bloom, uSat: t.sat, uGrain: t.grain, uAcc: t.tint, uBase: t.base, uSA: t.sky[0], uSB: t.sky[1], uSC: t.sky[2], uSD: t.sky[3], uNeb: [t.clouds, t.lanes, t.milky, t.aurora] });

// theme: colours and shape of the hole · level: where in LEVELS to start · budget: milliseconds a frame may cost the graphics card before detail is given up
export function space(cv, { theme, mobile = false, still = false, level = mobile ? 3 : 0, budget = 12, sky: skyW = mobile ? 1024 : 2048 }) {
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const maxP = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1], none = gl.createVertexArray();
  // The big shader takes a second or two to compile. The driver does that on the side (KHR_parallel_shader_compile) while draw() waits.
  const par = gl.getExtension('KHR_parallel_shader_compile'), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const start = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
  const made = p => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map(h => gl.getShaderInfoLog(h)).join('\n'));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  };
  const tex = (w, h) => {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  };
  const drop = x => { if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } };
  // Select a program and set its uniforms by name; a texture takes the next free unit. Names the program doesn't use are ignored.
  const use = ({ p, u }, o) => {
    gl.useProgram(p); let unit = 0;
    for (const k in o) {
      const x = u[k], v = o[k]; if (!x) continue;
      if (x[1] === gl.SAMPLER_2D || x[1] === gl.SAMPLER_3D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(x[1] === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D, v.t); gl.uniform1i(x[0], unit++); }
      else if (x[1] === gl.INT) gl.uniform1i(x[0], v); else if (x[1] === gl.FLOAT) gl.uniform1f(x[0], v); else if (x[1] === gl.FLOAT_VEC2) gl.uniform2fv(x[0], v); else if (x[1] === gl.FLOAT_VEC4) gl.uniform4fv(x[0], v); else gl.uniform3fv(x[0], v);
    }
  };
  const onto = (t, prog, o) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); const w = t ? t.w : cv.width, h = t ? t.h : cv.height; gl.viewport(0, 0, w, h); use(prog, { ...o, uRes: [w, h] }); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // A vertex buffer of floats, `sizes` per attribute in order.
  const buffer = (sizes, per = 0) => {
    const va = gl.createVertexArray(), b = gl.createBuffer(), stride = sizes.reduce((s, x) => s + x, 0); let n = 0;
    gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride * 4, n * 4); if (per) gl.vertexAttribDivisor(i, 1); n += s; });
    return { va, n: 0, set(a, len = a.length, live = false) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.subarray(0, len), live ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); this.n = len / stride; } };
  };

  const jobs = Object.entries({ scene: [FULL, SCENE], dust: [DUST_V, DUST_F], star: [STAR_V, STAR_F], link: [LINK_V, LINK_F], copy: [FULL, COPY], down: [FULL, DOWN], up: [FULL, UPS], final: [FULL, FINAL], sky: [FULL, SKY], smoke: [FULL, SMOKE] }).map(([k, a]) => [k, start(...a)]);
  const [dust, extra] = [0, 1].map(() => buffer([3, 3, 4, 4])), stars = buffer([4, 4]), links = buffer([3, 3, 3, 3, 4], 1);
  const noise = { t: gl.createTexture() }; gl.bindTexture(gl.TEXTURE_3D, noise.t);
  let z = 9; const bytes = new Uint8Array(64 ** 3).map(() => (z = (z * 1664525 + 1013904223) >>> 0) >>> 24);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, bytes); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); // the rest of its settings are the defaults: smooth, and repeating
  let P = null, sky, smoke, T = uniforms(theme);
  const finish = () => {
    const o = Object.fromEntries(jobs.map(([k, p]) => [k, made(p)]));
    onto(sky = tex(skyW, skyW / 2), o.sky, { ...T, uNoise: noise }); onto(smoke = tex(512, 512), o.smoke, { uNoise: noise });
    const er = gl.getError(); if (er) throw new Error('WebGL error ' + er);
    P = o;
  };

  let lv = level, W = 0, H = 0, dpr = 1, scene, full, blooms = [], ema = 0, warm = 0, n = 0, query = null;
  const sized = () => { drop(scene); scene = tex(Math.max(2, Math.round(cv.width * LEVELS[lv][0])), Math.max(2, Math.round(cv.height * LEVELS[lv][0]))); };
  // Too slow for a while: give up some detail. It never climbs back by itself, so it can't flicker between two levels.
  // Judged by the graphics card's own time where the browser tells it, because a screen or battery saver capped at 30 frames is not a slow card.
  const judge = (ms, limit, k, wait) => { ema = ema ? ema + (ms - ema) * k : ms; if (++warm > wait && ema > limit && lv < LEVELS.length - 1) { lv++; warm = 0; ema = 0; sized(); } };
  const tune = ms => {
    if (!tq) { if (ms < 120) judge(ms, 36, 0.05, 50); return false; }
    if (query) { if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) judge(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6, budget, 0.3, 5); gl.deleteQuery(query); query = null; } return false; }
    if (n++ % 8) return false;
    gl.beginQuery(tq.TIME_ELAPSED_EXT, query = gl.createQuery()); return true;
  };

  return {
    level: () => lv, cost: () => ema,
    dress(t) { T = uniforms(t); if (P) { gl.disable(gl.BLEND); onto(sky, P.sky, { ...T, uNoise: noise }); } }, // put on another theme
    resize(w, h, d) {
      W = w; H = h; dpr = d; cv.width = Math.max(2, Math.round(w * d)); cv.height = Math.max(2, Math.round(h * d));
      drop(full); blooms.forEach(drop); sized(); full = tex(cv.width, cv.height);
      blooms = []; for (let i = 1, a = cv.width, b = cv.height; i < 7 && Math.min(a, b) > 16; i++) blooms.push(tex(a = Math.ceil(a / 2), b = Math.ceil(b / 2)));
    },
    dust: a => dust.set(a), // the galaxy: 14 floats a point (U, V, height, angle, speed, size, r, g, b, alpha)
    extra: a => extra.set(a), // the same layout, for what changes with the journal: each group's cloud, the comets
    links: a => links.set(a), // 16 floats a link (from, to, colour, colour, alpha, seed, curve, hot)
    draw({ cam, fw, rt, up, F, t, hole, nodes, count, ms }) { // nodes: 8 floats each (x, y, size, alpha, r, g, b, spikes), on screen
      if (gl.isContextLost()) return false; // false: draw it the simple way instead
      if (!P) {
        if (par && !jobs.every(j => gl.getProgramParameter(j[1], par.COMPLETION_STATUS_KHR))) return null; // null: not yet
        try { finish(); } catch (e) { console.warn('Notes map: using the simple drawing.', e); return false; }
      }
      const timed = tune(ms);
      const v = { uView: [W, H], uF: F, uT: t, uFw: fw, uRt: rt, uUp: up, uCam: cam, uHole: hole, uDpr: dpr, uMax: maxP, uFlow: still ? 0 : 1, ...T }, [, aa, steps] = LEVELS[lv];
      gl.disable(gl.BLEND);
      onto(scene, P.scene, { ...v, uCam: cam.map(x => x / RS), uSky: sky, uNoise: noise, uSpin: still ? 0.1 : 1, uAA: aa, uN: steps });
      onto(full, P.copy, { uA: scene });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      use(P.dust, { ...v, uSmoke: smoke }); for (const b of [dust, extra]) { gl.bindVertexArray(b.va); gl.drawArrays(gl.POINTS, 0, b.n); }
      if (links.n) { use(P.link, v); gl.bindVertexArray(links.va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 42, links.n); }
      if (count) { stars.set(nodes, count * 8, true); use(P.star, v); gl.bindVertexArray(stars.va); gl.drawArrays(gl.POINTS, 0, count); }
      gl.disable(gl.BLEND);
      let from = full; for (const b of blooms) { onto(b, P.down, { uA: from, uPx: [1 / from.w, 1 / from.h], uCut: from === full ? 0.55 : 0 }); from = b; }
      gl.enable(gl.BLEND);
      for (let i = blooms.length - 1; i > 0; i--) onto(blooms[i - 1], P.up, { uA: blooms[i], uPx: [1 / blooms[i].w, 1 / blooms[i].h], uK: 0.9 });
      gl.disable(gl.BLEND);
      const near = Math.max(0, Math.min(1, (620 - Math.hypot(...cam)) / 460));
      onto(null, P.final, { ...T, uA: full, uB: blooms[0], uT: t, uEx: 1.2 - 0.72 * near * near * (3 - 2 * near) }); // like an eye: less light let in close to the disk
      if (timed) gl.endQuery(tq.TIME_ELAPSED_EXT);
      return true;
    },
    stop() { gl.getExtension('WEBGL_lose_context')?.loseContext(); }, // browsers keep only a few of these alive
  };
}

/**
 * 混ざらない二色の液体を指でかき混ぜる。WebGL2。
 * 圧力は解かない。指の動きから「発散ゼロで、壁を越えない流れ」を式で直接作る。
 * 色は phase（0=金, 1=紫）一枚だけで持ち、毎フレーム境界を立て直す。
 * 比重の差も色を直接いじらず、流れにする。金が沈むと、押しのけられた紫が脇から上がる。
 */
import { makeLiquidSound } from "./liquid-sound";

type StirOptions = { isFull: () => boolean; levelOf: () => number };

export const STIR = {
  size: 256, // 液体の格子
  finger: 0.075, // 指の太さ（円の直径を1とする）
  coast: 0.45, // 指のあとに残る流れの強さ
  coastTime: 0.5, // 残る流れが弱まる秒数
  gather: 0.06, // まとまりやすさ。0で筋が残り、0.1で早く玉に戻る
  weight: 0.2, // 比重の差。0で沈まず、大きいほど金が速く沈む
};

const EAR_SPAN = STIR.finger * 2.2;
const MAX = 12;
const LIFT = 64; // 比重の流れを解く格子

const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uLevel;
float inside(vec2 p){ return min(0.5 - length(p-0.5), uLevel - p.y); }
// 液の外の点を、いちばん近い液の中へ寄せる
vec2 wetPoint(vec2 p){
  vec2 c = p - 0.5; float R = length(c);
  if(R > 0.49) p = 0.5 + c*0.49/R;
  p.y = min(p.y, uLevel - 0.008);
  return p;
}
`;

// 比重の差が作る流れ関数を解く。-∇²psi = 比重差 × 色の横方向の変化。壁と液面で psi=0。
// 横に並んだ金と紫だけが回り、金が下・紫が上に重なると自然に止まる。
const BUOY =
  HEAD +
  `
uniform sampler2D uPsi; uniform int uTurn;
float color(vec2 p){ return textureLod(uTex, wetPoint(p), 3.).r; }
float at(ivec2 q){ return texelFetch(uPsi, clamp(q, ivec2(0), ivec2(${LIFT - 1})), 0).r; }
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy);
  float old = at(q);
  if(inside(vUv) <= 0.){ o = vec4(0.,0.,0.,1.); return; }
  if(((q.x + q.y) & 1) != uTurn){ o = vec4(old,0.,0.,1.); return; }
  const float h = 1./${LIFT}.;
  float push = (color(vUv+vec2(h,0)) - color(vUv-vec2(h,0))) * 0.5 * h;
  float next = 0.25*(at(q+ivec2(1,0)) + at(q-ivec2(1,0)) + at(q+ivec2(0,1)) + at(q-ivec2(0,1)) + push);
  o = vec4(mix(old, next, 1.8), 0., 0., 1.);
}`;

// 流れ関数 psi の回転を速度にする。発散は常にゼロ。壁で psi=0 なので漏れない。
const ADVECT =
  HEAD +
  `
uniform vec4 uStroke[${MAX}]; uniform int uCount; uniform float uFinger; uniform float uStretch;
uniform sampler2D uPsi; uniform float uLift;
float psi(vec2 p){
  float s = 0.;
  for(int i=0;i<uCount;i++){
    vec2 r = p - uStroke[i].xy, d = uStroke[i].zw;
    s += (d.x*r.y - d.y*r.x) * exp(-dot(r,r)/(2.*uFinger*uFinger));
  }
  return s * smoothstep(0., 0.09, inside(p));
}
vec2 flow(vec2 p){
  const float h = 0.002;
  vec2 finger = vec2(psi(p+vec2(0,h))-psi(p-vec2(0,h)), psi(p-vec2(h,0))-psi(p+vec2(h,0)))/(2.*h);
  const float k = 1./${LIFT}.;
  vec2 lift = vec2(texture(uPsi,p+vec2(0,k)).r-texture(uPsi,p-vec2(0,k)).r,
                   texture(uPsi,p-vec2(k,0)).r-texture(uPsi,p+vec2(k,0)).r)/(2.*k);
  return finger + uLift*lift;
}
void main(){
  vec2 here = wetPoint(vUv);
  vec2 mid = here - 0.5*flow(here);
  vec2 from = here - flow(mid);
  from.y *= uStretch;
  o = vec4(texture(uTex, from).r, 0., 0., 1.);
}`;

// 境界を一定の細さに保つ（保存形）＋小さな粒をまとめる＋二色の量を元に戻す
const SHARPEN =
  HEAD +
  `
uniform float uGather; uniform float uShare;
const float E = 1.2;
float f(ivec2 q){ return texelFetch(uTex, clamp(q, ivec2(0), textureSize(uTex,0)-1), 0).r; }
float flux(float a, float b, vec2 g, float along){
  float m = 0.5*(a+b);
  return E*(b-a) - m*(1.-m)*along/(length(g)+1e-4);
}
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy);
  float c=f(q), l=f(q+ivec2(-1,0)), r=f(q+ivec2(1,0)), b=f(q+ivec2(0,-1)), t=f(q+ivec2(0,1));
  float lb=f(q+ivec2(-1,-1)), rb=f(q+ivec2(1,-1)), lt=f(q+ivec2(-1,1)), rt=f(q+ivec2(1,1));
  vec2 gr=vec2(r-c, .25*(t+rt-b-rb)), gl=vec2(c-l, .25*(t+lt-b-lb));
  vec2 gt=vec2(.25*(r+rt-l-lt), t-c), gb=vec2(.25*(r+rb-l-lb), c-b);
  float v = c + 0.2*(flux(c,r,gr,gr.x)-flux(l,c,gl,gl.x)+flux(c,t,gt,gt.y)-flux(b,c,gb,gb.y));
  v += uGather*(l+r+b+t-4.*c - c*(1.-c)*(1.-2.*c)/(E*E));
  vec4 mean = textureLod(uTex, vec2(.5), 20.);
  if(mean.b > 0.01) v += clamp(4.*(uShare - mean.g/mean.b), -.05, .05)*4.*c*(1.-c);
  v = clamp(v, 0., 1.);
  float m = smoothstep(-.004, .004, inside(vUv));
  o = vec4(v, v*m, m, 1.);
}`;

const DRAW =
  HEAD +
  `
uniform float uTime; uniform float uFull; uniform float uWave; uniform float uTilt;
float ph(vec2 p){ return texture(uTex,p).r; }
void main(){
  vec2 p = vUv-0.5; float R = length(p), px = fwidth(vUv.x);
  float chop = sin(vUv.x*16.+uTime*2.4)*0.65 + sin(vUv.x*7.-uTime*1.1)*0.35;
  float surface = uLevel + uTilt*(vUv.x-0.5) + uWave*chop;
  float liquid = smoothstep(-px, px, surface - vUv.y);
  float d = ph(vUv);
  float w = max(fwidth(d) * .9, .02);
  float side = smoothstep(.5 - w, .5 + w, d);
  float deep = clamp((surface - vUv.y) / max(surface, .2), 0., 1.);
  vec3 gold = vec3(1., .84, .42);
  vec3 violet = mix(vec3(.66, .34, 1.), vec3(.34, .1, .7), deep * .55);
  vec3 col = mix(gold, violet, side);
  col += vec3(1.,.96,.88)*smoothstep(3.*px, 0., abs(vUv.y-surface))*.45;
  col = mix(col, vec3(1.,.97,.9), uFull*.14);
  vec3 glass = vec3(.05,.025,.09);
  col = mix(glass, col, liquid);
  col *= 1. - .45*smoothstep(.3,.5,R);
  col += vec3(1.)*exp(-dot(p-vec2(-.17,.24),p-vec2(-.17,.24))*90.)*.35;
  col += vec3(.95,.88,1.)*smoothstep(.47,.495,R)*.35;
  o = vec4(col, smoothstep(.5,.5-2.*px,R));
}`;

// 軌道の帯で、境界と、その中の色の割合を取る。
// 1行目 r: 長さ  g: 折れ  b: 法線の向き
// 2行目 r: 紫の割合（0が金、1が紫）
const PROBE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uLevel;
uniform vec2 uPath[48]; uniform int uCount; uniform float uRadius;
vec2 grad(vec2 p){
  float h = 1.5 / 256.;
  return vec2(
    texture(uTex, p + vec2(h, 0.)).r - texture(uTex, p - vec2(h, 0.)).r,
    texture(uTex, p + vec2(0., h)).r - texture(uTex, p - vec2(0., h)).r
  );
}
void main(){
  float len = 0., fold = 0., ink = 0., seen = 0.;
  vec2 dir = vec2(0.);
  vec2 prevN = vec2(1., 0.);
  float prevOn = 0.;
  int count = clamp(uCount, 1, 48);
  for(int i = 0; i < 48; i++){
    if(i >= count) break;
    vec2 p = uPath[i];
    vec2 prev = uPath[max(i - 1, 0)];
    vec2 next = uPath[min(i + 1, count - 1)];
    vec2 tang = next - prev;
    float tl = length(tang);
    vec2 nrm = tl > 1e-4 ? vec2(-tang.y, tang.x) / tl : vec2(0., 1.);
    float best = 0.;
    vec2 bestG = vec2(0.);
    for(int k = 0; k < 9; k++){
      float s = (float(k) - 4.) / 4. * uRadius;
      vec2 q = p + nrm * s;
      if(q.y > uLevel || length(q - 0.5) > 0.49) continue;
      ink += texture(uTex, q).r;
      seen += 1.;
      vec2 g = grad(q);
      float on = smoothstep(.05, .22, length(g));
      if(on > best){ best = on; bestG = g; }
    }
    len += best;
    if(best > .15 && prevOn > .15){
      vec2 n = bestG / max(length(bestG), 1e-4);
      fold += abs(prevN.x * n.y - prevN.y * n.x) * min(best, prevOn);
    }
    if(best > .15){
      dir += bestG;
      prevN = bestG / max(length(bestG), 1e-4);
      prevOn = best;
    }else{
      prevOn = 0.;
    }
  }
  float length01 = clamp(len / max(float(count) * .65, 1.), 0., 1.);
  float fold01 = clamp(fold / max(len, 1.) * 3.2, 0., 1.);
  float aim = atan(dir.y, dir.x) / 6.2831853 + .5;
  float violet = seen > 0. ? ink / seen : .5;
  o = gl_FragCoord.y < 1. ? vec4(length01, fold01, aim, 1.) : vec4(violet, 0., 0., 1.);
}`;

type Ear = { ctx: AudioContext; liquid: ReturnType<typeof makeLiquidSound> };

function openEar(): Ear | null {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    const ctx = new Ctx();
    return { ctx, liquid: makeLiquidSound(ctx) };
  } catch {
    return null;
  }
}

function closeEar(ear: Ear | null) {
  if (!ear) return;
  ear.liquid.close();
  window.setTimeout(() => void ear.ctx.close().catch(() => {}), 200);
}

type Shape = { length: number; fold: number; aim: number; violet: number };

const RATIO = [1, 1.01, 16 / 15, 5 / 4, 3 / 2, 2];
const TWIN = [0.001, 0.045, 0.07, 0.075, 0.08, 0.05];
const SPACE = [0.001, 0.045, 0.07, 0.1, 0.13, 0.16];
const EARLY = [0.02, 0.024, 0.028, 0.032, 0.036, 0.04];

function partVoice(shape: Shape, span: number) {
  const period = 1 / (220 * 2 ** (shape.length * 1.45));
  const gold = 1 - shape.violet;
  const x = Math.min(1, Math.max(0, (gold - 0.5) * 1.7 + 0.5));
  const g = x * x * (3 - 2 * x);
  const v = 1 - g;
  const fast = 14 + shape.fold * 4;
  const center = 1400 + g * 3800;
  const step = Math.max(0, Math.min(5, g < 0.5 ? Math.round(g * 4) : 3 + Math.round((g - 0.5) * 4)));
  return {
    period,
    cut: 1500 + g * (800 + shape.fold * 2600),
    center,
    colorQ: 0.7 + v * 0.8,
    colorRate: 0.5 + g * 6.2,
    colorDepth: center * (0.03 + v * 0.02),
    bodyHz: 520 + g * 2000,
    bodyQ: 0.9 + g * 2.2,
    bodyGain: 5 + v * 3,
    bodyRate: 0.45 + v * 2.4,
    bodyDepth: 0.4 + v * 0.5,
    vibRate: fast + (0.5 - fast) * span,
    vibDepth: period * shape.aim * 0.05,
    pick: 0.26 + g * 0.2 + shape.fold * 0.12,
    twinHz: (1 / period) * RATIO[step],
    twinGain: TWIN[step],
    space: SPACE[step],
    early: EARLY[step],
  };
}

function glide(param: AudioParam, values: number[], t: number, sustain: number) {
  param.setValueAtTime(values[0], t);
  param.linearRampToValueAtTime(values[1], t + sustain * 0.5);
  param.linearRampToValueAtTime(values[2], t + sustain);
}

function hold(param: AudioParam, values: number[], t: number, sustain: number) {
  param.setValueAtTime(values[0], t);
  param.setValueAtTime(values[1], t + sustain * 0.5);
  param.setValueAtTime(values[2], t + sustain);
}

function glideBack(param: AudioParam, values: number[], t: number, sustain: number) {
  glide(param, [values[2], values[1], values[0]], t, sustain);
}

function blip(ctx: AudioContext, parts: Shape[], travel: number) {
  const t = ctx.currentTime;
  const fold = (parts[0].fold + parts[1].fold + parts[2].fold) / 3;
  const u = travel <= 0.03 ? 0 : Math.min(1, Math.log(travel / 0.03) / Math.log(10 / 0.03));
  const sustain = (0.28 + (2.8 - 0.28) * u) * (1 - fold * 0.12);
  const span = Math.min(1, Math.max(0, (sustain - 0.28) / (2.8 - 0.28)));
  const voices = parts.map((shape) => partVoice(shape, span));
  const period = voices[0].period;
  const burst = Math.max(8, Math.floor(ctx.sampleRate * period));
  const buf = ctx.createBuffer(1, burst, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < burst; i++) {
    const along = i / burst;
    data[i] = (Math.random() * 2 - 1) * (1 - along * 0.35) * (0.7 + parts[0].fold * 0.5);
  }
  const src = ctx.createBufferSource();
  const delay = ctx.createDelay(0.05);
  const tone = ctx.createBiquadFilter();
  const fb = ctx.createGain();
  const pick = ctx.createGain();
  const amp = ctx.createGain();
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  const color = ctx.createBiquadFilter();
  const colorLfo = ctx.createOscillator();
  const colorDepth = ctx.createGain();
  const body = ctx.createBiquadFilter();
  const bodyLfo = ctx.createOscillator();
  const bodyDepth = ctx.createGain();
  const twin = ctx.createOscillator();
  const twinGain = ctx.createGain();
  const wet = ctx.createGain();
  const early = ctx.createDelay(0.05);
  const echo = ctx.createDelay(0.2);
  const echoGain = ctx.createGain();
  const late = ctx.createDelay(0.3);
  const lateGain = ctx.createGain();
  const air = ctx.createBiquadFilter();
  const loop = Math.min(0.972, 0.86 + u * 0.11);
  const at = (pickOne: (voice: ReturnType<typeof partVoice>) => number) => voices.map(pickOne);
  src.buffer = buf;
  tone.type = "lowpass";
  tone.Q.value = 0.4;
  color.type = "lowpass";
  body.type = "peaking";
  lfo.type = "sine";
  colorLfo.type = "sine";
  bodyLfo.type = "sine";
  twin.type = "sine";
  air.type = "highpass";
  air.frequency.value = 480;
  echo.delayTime.value = 0.12;
  echoGain.gain.value = 0.4;
  late.delayTime.value = 0.16;
  lateGain.gain.value = 0.16;
  hold(twin.frequency, at((voice) => voice.twinHz), t, sustain);
  hold(twinGain.gain, at((voice) => voice.twinGain), t, sustain);
  hold(wet.gain, at((voice) => voice.space), t, sustain);
  hold(early.delayTime, at((voice) => voice.early), t, sustain);
  glide(delay.delayTime, at((voice) => voice.period), t, sustain);
  glide(tone.frequency, at((voice) => voice.cut), t, sustain);
  fb.gain.setValueAtTime(loop, t);
  fb.gain.setValueAtTime(loop, t + sustain * 0.62);
  fb.gain.exponentialRampToValueAtTime(0.001, t + sustain);
  pick.gain.setValueAtTime(voices[0].pick, t);
  pick.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(0.5, t + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + sustain);
  glideBack(lfo.frequency, at((voice) => voice.vibRate), t, sustain);
  glideBack(depth.gain, at((voice) => voice.vibDepth), t, sustain);
  glide(color.frequency, at((voice) => voice.center), t, sustain);
  glide(color.Q, at((voice) => voice.colorQ), t, sustain);
  glideBack(colorLfo.frequency, at((voice) => voice.colorRate), t, sustain);
  glideBack(colorDepth.gain, at((voice) => voice.colorDepth), t, sustain);
  glide(body.frequency, at((voice) => voice.bodyHz), t, sustain);
  glide(body.Q, at((voice) => voice.bodyQ), t, sustain);
  glide(body.gain, at((voice) => voice.bodyGain), t, sustain);
  glideBack(bodyLfo.frequency, at((voice) => voice.bodyRate), t, sustain);
  glideBack(bodyDepth.gain, at((voice) => voice.bodyDepth), t, sustain);
  src.connect(delay);
  src.connect(pick);
  delay.connect(tone);
  tone.connect(fb);
  fb.connect(delay);
  delay.connect(color);
  pick.connect(color);
  color.connect(body);
  body.connect(amp);
  body.connect(air);
  air.connect(early);
  early.connect(wet);
  early.connect(echo);
  echo.connect(echoGain);
  echoGain.connect(wet);
  echo.connect(late);
  late.connect(lateGain);
  lateGain.connect(wet);
  wet.connect(amp);
  twin.connect(twinGain);
  twinGain.connect(amp);
  amp.connect(ctx.destination);
  lfo.connect(depth);
  depth.connect(delay.delayTime);
  colorLfo.connect(colorDepth);
  colorDepth.connect(color.frequency);
  bodyLfo.connect(bodyDepth);
  bodyDepth.connect(body.gain);
  src.start(t);
  lfo.start(t);
  colorLfo.start(t);
  bodyLfo.start(t);
  twin.start(t);
  src.stop(t + period * 3);
  lfo.stop(t + sustain + 0.05);
  colorLfo.stop(t + sustain + 0.05);
  bodyLfo.stop(t + sustain + 0.05);
  twin.stop(t + sustain + 0.05);
}

function openGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
  });
  if (!gl) return null;
  const ok =
    gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  return ok ? gl : null;
}

function build(gl: WebGL2RenderingContext, source: string) {
  const prog = gl.createProgram()!;
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, text);
    gl.compileShader(sh);
    // 黙って代替に落とすと原因が見えないので、必ず出す
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      console.error("mana-stir", gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("mana-stir", gl.getProgramInfoLog(prog));
    return null;
  }
  const at = new Map<string, WebGLUniformLocation | null>();
  return {
    prog,
    loc: (n: string) =>
      at.has(n) ? at.get(n)! : (at.set(n, gl.getUniformLocation(prog, n)), at.get(n)!),
  };
}

type Finger = {
  x: number;
  y: number;
  path: { x: number; y: number }[];
  trail: { x: number; y: number }[];
  vx: number;
  vy: number;
  since: number;
};
type Eddy = { x: number; y: number; vx: number; vy: number };

function trailLength(points: { x: number; y: number }[]) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

function resampleTrail(points: { x: number; y: number }[], maxCount: number) {
  if (points.length <= 1) return points.slice(0, 1);
  const dist = [0];
  for (let i = 1; i < points.length; i++) {
    dist.push(dist[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const total = dist[dist.length - 1] ?? 0;
  if (total < 1e-4) return [points[points.length - 1]];
  const count = Math.min(maxCount, Math.max(2, Math.ceil(total / 0.01)));
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < count; k++) {
    const d = (total * k) / (count - 1);
    let i = 1;
    while (i < dist.length - 1 && dist[i] < d) i += 1;
    const span = Math.max(1e-6, dist[i] - dist[i - 1]);
    const t = (d - dist[i - 1]) / span;
    const a = points[i - 1];
    const b = points[i];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

export function mountManaStir(canvas: HTMLCanvasElement, options: StirOptions) {
  const gl = openGl(canvas);
  if (!gl) return null;
  const buoy = build(gl, BUOY),
    advect = build(gl, ADVECT),
    sharpen = build(gl, SHARPEN),
    draw = build(gl, DRAW),
    probe = build(gl, PROBE);
  if (!buoy || !advect || !sharpen || !draw) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  const N = STIR.size;
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const seed = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const e = x - N / 2 + Math.sin((y / N) * 6) * N * 0.04;
      seed[(y * N + x) * 4] = 1 / (1 + Math.exp(-e / 1.2));
    }
  const levels = Math.floor(Math.log2(N)) + 1;
  const tex = [0, 1].map(() => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, N, N);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, seed);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, tex[0].f);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const psi = [0, 1].map(() => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, LIFT, LIFT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f };
  });
  const ear = probe
    ? (() => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 2);
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, f, pix: new Uint8Array(8) };
      })()
    : null;
  let read = 0,
    psiRead = 0;

  const fingers = new Map<number, Finger>();
  let eddies: Eddy[] = [];
  const at = (e: PointerEvent) => {
    const b = surface.getBoundingClientRect();
    return {
      x: (e.clientX - b.left) / Math.max(b.width, 1),
      y: 1 - (e.clientY - b.top) / Math.max(b.height, 1),
    };
  };
  const surface = canvas.parentElement ?? canvas;
  const veil = document.createElement("canvas");
  veil.className = "manaEar";
  veil.setAttribute("aria-hidden", "true");
  surface.appendChild(veil);
  const ink = veil.getContext("2d");
  let see = false;
  let ghost: { x: number; y: number }[] = [];
  let hold: { id: number; x: number; y: number; moved: number; toggled: boolean; timer: number } | null = null;
  const down = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.cancelable) e.preventDefault();
    const p = at(e);
    fingers.set(e.pointerId, { ...p, path: [], trail: [p], vx: 0, vy: 0, since: 0 });
    ghost = [];
    if (hold) clearTimeout(hold.timer);
    hold = {
      id: e.pointerId,
      x: p.x,
      y: p.y,
      moved: 0,
      toggled: false,
      timer: window.setTimeout(() => {
        if (!hold || hold.id !== e.pointerId || hold.moved > 0.05) return;
        see = !see;
        hold.toggled = true;
        surface.classList.toggle("ear", see);
        if (!see) ghost = [];
        const finger = fingers.get(e.pointerId);
        const drawn = finger?.trail.length ? finger.trail.slice() : [{ x: p.x, y: p.y }];
        wakeSound();
        const play = () => strike(resampleTrail(drawn, 48), trailLength(drawn));
        if (sound?.ctx.state === "running") play();
        else void sound?.ctx.resume().then(() => {
          if (sound?.ctx.state === "running") play();
        });
      }, 520),
    };
    wakeSound();
    const splash = () => {
      if (fingers.has(e.pointerId)) sound?.liquid.press(p.x * 2 - 1);
    };
    if (sound?.ctx.state === "running") splash();
    else void sound?.ctx.resume().then(() => {
      if (sound?.ctx.state === "running") splash();
    });
    try {
      surface.setPointerCapture(e.pointerId);
    } catch {
      /* キャプチャに失敗しても、指の記録は残す */
    }
  };
  const move = (e: PointerEvent) => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    if (e.cancelable) e.preventDefault();
    const p = at(e);
    if (hold && hold.id === e.pointerId) {
      hold.moved = Math.max(hold.moved, Math.hypot(p.x - hold.x, p.y - hold.y));
      if (hold.moved > 0.05) clearTimeout(hold.timer);
    }
    finger.path.push(p);
    const last = finger.trail[finger.trail.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.006) {
      finger.trail.push(p);
      if (finger.trail.length > 400) finger.trail.splice(0, finger.trail.length - 400);
    }
  };
  const up = (e: PointerEvent) => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    const trail = finger.trail.slice();
    const end = finger.path.at(-1);
    const last = trail[trail.length - 1];
    if (end && (!last || Math.hypot(end.x - last.x, end.y - last.y) > 0.004)) trail.push(end);
    const drawn = trail.length ? trail : [{ x: finger.x, y: finger.y }];
    if (hold?.id === e.pointerId) {
      clearTimeout(hold.timer);
      hold = null;
    }
    fingers.delete(e.pointerId);
    if (see) ghost = drawn;
    wakeSound();
    if (sound?.ctx.state === "running") sound.liquid.release(trailLength(drawn));
  };
  surface.style.touchAction = "none";
  surface.addEventListener("pointerdown", down);
  surface.addEventListener("pointermove", move);
  surface.addEventListener("pointerup", up);
  surface.addEventListener("pointercancel", up);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);

  function pass(p: NonNullable<ReturnType<typeof build>>, level: number, setup: () => void) {
    gl!.useProgram(p.prog);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, tex[1 - read].f);
    gl!.viewport(0, 0, N, N);
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.uniform1f(p.loc("uLevel"), level);
    setup();
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    read = 1 - read;
  }

  // 前のフレームの答えから続けて解くので、少ない回数で足りる
  function solveLift(level: number) {
    gl!.useProgram(buoy!.prog);
    gl!.viewport(0, 0, LIFT, LIFT);
    gl!.uniform1i(buoy!.loc("uPsi"), 1);
    gl!.uniform1f(buoy!.loc("uLevel"), level);
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.activeTexture(gl!.TEXTURE1);
    for (let i = 0; i < 24; i++) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, psi[1 - psiRead].f);
      gl!.bindTexture(gl!.TEXTURE_2D, psi[psiRead].t);
      gl!.uniform1i(buoy!.loc("uTurn"), i & 1);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      psiRead = 1 - psiRead;
    }
    gl!.bindTexture(gl!.TEXTURE_2D, psi[psiRead].t);
    gl!.activeTexture(gl!.TEXTURE0);
  }

  const pack = new Float32Array(MAX * 4);
  const started = performance.now();
  let last = started,
    shown = 0.5,
    prev = 0.5,
    frame = 0,
    wave = 0,
    tilt = 0;
  let sound: Ear | null = null;

  function wakeSound() {
    if (!sound) sound = openEar();
    if (sound && sound.ctx.state !== "running") sound.ctx.resume().catch(() => {});
  }

  const hush = () => {
    if (document.hidden) sound?.ctx.suspend().catch(() => {});
  };
  document.addEventListener("visibilitychange", hush);

  const pathBuf = new Float32Array(48 * 2);
  let violet = 0.5;
  let looked = 0;

  function voice(now: number, dt: number) {
    if (!sound || sound.ctx.state !== "running") return;
    const touching = [...fingers.values()];
    if (touching.length && now - looked > 50) {
      looked = now;
      const pts = touching.flatMap((finger) => finger.trail.slice(-8));
      if (sampleShape(shown, pts.length ? pts : touching.map((finger) => ({ x: finger.x, y: finger.y }))) && ear) {
        violet = ear.pix[4] / 255;
      }
    }
    const speed = Math.max(0, ...touching.map((finger) => Math.hypot(finger.vx, finger.vy)));
    const x = touching.length ? touching.reduce((sum, finger) => sum + finger.x, 0) / touching.length : 0.5;
    sound.liquid.flow({ speed, violet, level: Math.min(1, shown), pan: x * 2 - 1, touching: touching.length > 0 }, dt);
  }

  function sampleShape(level: number, pts: { x: number; y: number }[]) {
    if (!probe || !ear) return false;
    const n = Math.min(48, Math.max(1, pts.length));
    pathBuf.fill(0);
    for (let i = 0; i < n; i++) {
      pathBuf[i * 2] = pts[i].x;
      pathBuf[i * 2 + 1] = pts[i].y;
    }
    gl!.useProgram(probe.prog);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, ear.f);
    gl!.viewport(0, 0, 1, 2);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.uniform1i(probe.loc("uTex"), 0);
    gl!.uniform1f(probe.loc("uLevel"), level);
    gl!.uniform2fv(probe.loc("uPath[0]"), pathBuf);
    gl!.uniform1i(probe.loc("uCount"), n);
    gl!.uniform1f(probe.loc("uRadius"), EAR_SPAN);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    gl!.readPixels(0, 0, 1, 2, gl!.RGBA, gl!.UNSIGNED_BYTE, ear.pix);
    return true;
  }

  function strike(pts: { x: number; y: number }[], travel: number) {
    if (!sound) return;
    const fallback: Shape = { length: 0.4, fold: 0.35, aim: 0.5, violet: 0.5 };
    const n = pts.length;
    const cuts =
      n < 6
        ? [pts, pts, pts]
        : [pts.slice(0, Math.floor(n / 3)), pts.slice(Math.floor(n / 3), Math.floor((2 * n) / 3)), pts.slice(Math.floor((2 * n) / 3))];
    const parts = cuts.map((cut) => {
      try {
        const piece = cut.length >= 2 ? cut : [cut[0] ?? pts[0] ?? { x: 0.5, y: 0.5 }, cut[0] ?? pts[0] ?? { x: 0.5, y: 0.5 }];
        if (sampleShape(shown, piece) && ear && ear.pix[3] > 0) {
          return { length: ear.pix[0] / 255, fold: ear.pix[1] / 255, aim: ear.pix[2] / 255, violet: ear.pix[4] / 255 };
        }
      } catch {
        /* 読めなければ中間の形として鳴らす */
      }
      return fallback;
    });
    blip(sound.ctx, parts, travel);
  }

  function paintEar(now: number) {
    if (!ink) return;
    const w = Math.max(2, canvas.clientWidth);
    const h = Math.max(2, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.round(w * ratio);
    const bh = Math.round(h * ratio);
    if (veil.width !== bw || veil.height !== bh) {
      veil.width = bw;
      veil.height = bh;
    }
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink.clearRect(0, 0, w, h);
    if (!see) return;
    const trails: { x: number; y: number }[][] = [];
    for (const finger of fingers.values()) if (finger.trail.length) trails.push(finger.trail);
    if (!trails.length && ghost.length) trails.push(ghost);
    const band = EAR_SPAN * 2 * Math.min(w, h);
    const pulse = 0.62 + 0.38 * Math.sin(now / 280);
    ink.save();
    ink.beginPath();
    ink.arc(w / 2, h / 2, Math.min(w, h) * 0.5, 0, Math.PI * 2);
    ink.clip();
    const top = (1 - Math.min(1, shown)) * h;
    ink.beginPath();
    ink.rect(0, top, w, h - top);
    ink.clip();
    ink.lineCap = "round";
    ink.lineJoin = "round";
    for (const pts of trails) {
      const spot = () => {
        const p = pts[0];
        ink.beginPath();
        ink.arc(p.x * w, (1 - p.y) * h, band / 2, 0, Math.PI * 2);
        ink.fill();
      };
      const line = () => {
        ink.beginPath();
        pts.forEach((p, i) => {
          const x = p.x * w;
          const y = (1 - p.y) * h;
          if (i === 0) ink.moveTo(x, y);
          else ink.lineTo(x, y);
        });
        ink.stroke();
      };
      ink.fillStyle = `rgba(255, 236, 186, ${0.22 * pulse})`;
      ink.strokeStyle = `rgba(255, 236, 186, ${0.22 * pulse})`;
      ink.lineWidth = band;
      if (pts.length < 2) spot();
      else line();
      if (pts.length > 1) {
        ink.strokeStyle = `rgba(255, 250, 230, ${0.85 * pulse})`;
        ink.lineWidth = Math.max(1.5, w * 0.012);
        line();
      }
    }
    ink.restore();
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (gl!.isContextLost()) return;
    try {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    const full = options.isFull();
    const target = full ? 1.02 : 0.5 + Math.min(1, Math.max(0, options.levelOf())) * 0.5;
    shown += (target - shown) * (1 - Math.exp(-dt * (full ? 2 : 7)));

    // このフレームの「移動量」を集める。間に来た pointermove は全部つなぐ
    const moves: { x: number; y: number; dx: number; dy: number }[] = [];
    for (const f of fingers.values()) {
      const end = f.path.at(-1);
      const dx = end ? end.x - f.x : 0,
        dy = end ? end.y - f.y : 0;
      const k = 1 - Math.exp(-dt * 25);
      f.vx += (dx / dt - f.vx) * k;
      f.vy += (dy / dt - f.vy) * k;
      if (end && (dx || dy)) moves.push({ x: f.x, y: f.y, dx, dy });
      f.since += dt;
      if (f.since > 0.07 && Math.hypot(f.vx, f.vy) > 0.15) {
        const s = Math.min(1, 1.5 / Math.hypot(f.vx, f.vy)) * STIR.coast;
        eddies.push({ x: end?.x ?? f.x, y: end?.y ?? f.y, vx: f.vx * s, vy: f.vy * s });
        f.since = 0;
      }
      if (end) {
        f.x = end.x;
        f.y = end.y;
      }
      f.path.length = 0;
    }
    eddies = eddies.filter((e) => Math.hypot(e.vx, e.vy) > 0.01).slice(-(MAX - 4));
    const far = Math.max(
      0,
      ...moves.map((m) => Math.hypot(m.dx, m.dy)),
      ...eddies.map((e) => Math.hypot(e.vx, e.vy) * dt),
    );
    const steps = Math.min(8, Math.max(1, Math.ceil(far / 0.025)));
    gl!.disable(gl!.BLEND);
    gl!.activeTexture(gl!.TEXTURE0);
    solveLift(prev);
    for (let s = 0; s < steps; s++) {
      let n = 0;
      for (const m of moves.slice(0, 4))
        pack.set(
          [
            m.x + (m.dx * (s + 0.5)) / steps,
            m.y + (m.dy * (s + 0.5)) / steps,
            m.dx / steps,
            m.dy / steps,
          ],
          4 * n++,
        );
      for (const e of eddies) {
        const h = dt / steps;
        pack.set([e.x, e.y, e.vx * h, e.vy * h], 4 * n++);
        e.x += e.vx * h;
        e.y += e.vy * h;
      }
      const stretch = s === 0 ? prev / shown : 1;
      pass(advect!, shown, () => {
        gl!.uniform4fv(advect!.loc("uStroke[0]"), pack);
        gl!.uniform1i(advect!.loc("uCount"), n);
        gl!.uniform1f(advect!.loc("uFinger"), STIR.finger);
        gl!.uniform1f(advect!.loc("uStretch"), stretch);
        gl!.uniform1i(advect!.loc("uPsi"), 1);
        gl!.uniform1f(advect!.loc("uLift"), (STIR.weight * dt) / steps);
      });
      for (let k = 0; k < (steps > 2 ? 1 : 2); k++)
        pass(sharpen!, shown, () => {
          gl!.uniform1f(sharpen!.loc("uGather"), STIR.gather);
          gl!.uniform1f(sharpen!.loc("uShare"), 0.5);
        });
    }
    prev = shown;
    let push = 0,
      lean = 0;
    for (const m of moves) {
      if (m.y > shown - 0.16) {
        push += Math.hypot(m.dx, m.dy);
        lean += m.dx;
      }
    }
    for (const e of eddies) {
      if (e.y > shown - 0.18) {
        push += Math.hypot(e.vx, e.vy) * dt;
        lean += e.vx * dt;
      }
    }
    const calm = Math.exp(-dt * 1.4);
    wave = Math.min(0.018, wave * calm + Math.min(0.012, push * 0.45));
    tilt = Math.max(-0.03, Math.min(0.03, tilt * Math.exp(-dt * 0.9) + Math.max(-0.02, Math.min(0.02, lean))));
    const fade = Math.exp(-dt / STIR.coastTime);
    for (const e of eddies) {
      e.vx *= fade;
      e.vy *= fade;
    }
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.generateMipmap(gl!.TEXTURE_2D);
    voice(now, dt);

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(canvas.clientWidth * ratio)),
      h = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (fingers.size === 0 && (Math.abs(canvas.width - w) > 2 || Math.abs(canvas.height - h) > 2)) {
      canvas.width = w;
      canvas.height = h;
    }
    gl!.useProgram(draw!.prog);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, w, h);
    gl!.uniform1f(draw!.loc("uLevel"), shown);
    gl!.uniform1f(draw!.loc("uTime"), (now - started) / 1000);
    gl!.uniform1f(draw!.loc("uFull"), full ? 1 : 0);
    gl!.uniform1f(draw!.loc("uWave"), wave);
    gl!.uniform1f(draw!.loc("uTilt"), tilt);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    } catch {
      /* 1フレーム失敗しても、次の指は受ける */
    }
    paintEar(now);
  }
  frame = requestAnimationFrame(tick);
  canvas.dataset.mana = "stir";

  return () => {
    cancelAnimationFrame(frame);
    if (hold) clearTimeout(hold.timer);
    surface.classList.remove("ear");
    veil.remove();
    document.removeEventListener("visibilitychange", hush);
    closeEar(sound);
    surface.removeEventListener("pointerdown", down);
    surface.removeEventListener("pointermove", move);
    surface.removeEventListener("pointerup", up);
    surface.removeEventListener("pointercancel", up);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    for (const p of [buoy, advect, sharpen, draw, probe]) if (p) gl.deleteProgram(p.prog);
    for (const t of [...tex, ...psi]) {
      gl.deleteTexture(t.t);
      gl.deleteFramebuffer(t.f);
    }
    gl.deleteBuffer(quad);
    if (ear) {
      gl.deleteTexture(ear.t);
      gl.deleteFramebuffer(ear.f);
    }
  };
}

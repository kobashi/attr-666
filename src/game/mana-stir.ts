/**
 * 混ざらない二色の液体を指でかき混ぜる。WebGL2。
 * 圧力は解かない。指の動きから「発散ゼロで、壁を越えない流れ」を式で直接作る。
 * 色は phase（0=金, 1=紫）一枚だけで持ち、毎フレーム境界を立て直す。
 * 比重の差も色を直接いじらず、流れにする。金が沈むと、押しのけられた紫が脇から上がる。
 */
type StirOptions = { isFull: () => boolean; levelOf: () => number };

export const STIR = {
  size: 256, // 液体の格子
  finger: 0.075, // 指の太さ（円の直径を1とする）
  coast: 0.45, // 指のあとに残る流れの強さ
  coastTime: 0.5, // 残る流れが弱まる秒数
  gather: 0.06, // まとまりやすさ。0で筋が残り、0.1で早く玉に戻る
  weight: 0.2, // 比重の差。0で沈まず、大きいほど金が速く沈む
};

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

// 形を3数に潰す。上下の分かれ、左右の偏り、境界の折れ。
const PROBE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform float uLevel;
void main(){
  float vy = 0., vx = 0., edge = 0., w = 0.;
  const int N = 10;
  for(int y = 0; y < N; y++){
    for(int x = 0; x < N; x++){
      vec2 p = (vec2(x, y) + 0.5) / float(N);
      if(p.y > uLevel) continue;
      float c = texture(uTex, p).r;
      float dx = texture(uTex, p + vec2(.02, 0.)).r - texture(uTex, p - vec2(.02, 0.)).r;
      float dy = texture(uTex, p + vec2(0., .02)).r - texture(uTex, p - vec2(0., .02)).r;
      float m = c - .5;
      vy += m * (p.y / max(uLevel, .2) - .5);
      vx += m * (p.x - .5);
      edge += length(vec2(dx, dy));
      w += 1.;
    }
  }
  float n = max(w, 1.);
  o = vec4(clamp(vy / n * 4. + .5, 0., 1.), clamp(vx / n * 4. + .5, 0., 1.), clamp(edge / n * 2.2, 0., 1.), 1.);
}`;

type Voice = {
  ctx: AudioContext;
  a: OscillatorNode;
  b: OscillatorNode;
  partial: GainNode;
  filt: BiquadFilterNode;
  amp: GainNode;
  pan: StereoPannerNode;
};

function openVoice(): Voice | null {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    const ctx = new Ctx();
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    const partial = ctx.createGain();
    const filt = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const pan = ctx.createStereoPanner();
    a.type = "sine";
    b.type = "sine";
    a.frequency.value = 196;
    b.frequency.value = 294;
    partial.gain.value = 0.08;
    filt.type = "lowpass";
    filt.frequency.value = 420;
    filt.Q.value = 0.7;
    amp.gain.value = 0.0001;
    a.connect(filt);
    b.connect(partial);
    partial.connect(filt);
    filt.connect(amp);
    amp.connect(pan);
    pan.connect(ctx.destination);
    a.start();
    b.start();
    return { ctx, a, b, partial, filt, amp, pan };
  } catch {
    return null;
  }
}

function closeVoice(voice: Voice | null) {
  if (!voice) return;
  const t = voice.ctx.currentTime;
  try {
    voice.amp.gain.cancelScheduledValues(t);
    voice.amp.gain.setValueAtTime(Math.max(0.0001, voice.amp.gain.value), t);
    voice.amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    voice.a.stop(t + 0.14);
    voice.b.stop(t + 0.14);
  } catch {
    /* すでに止まっている */
  }
  voice.ctx.close().catch(() => {});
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
  vx: number;
  vy: number;
  since: number;
};
type Eddy = { x: number; y: number; vx: number; vy: number };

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
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, f, pix: new Uint8Array(4) };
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
  const down = (e: PointerEvent) => {
    if (e.cancelable) e.preventDefault();
    fingers.set(e.pointerId, { ...at(e), path: [], vx: 0, vy: 0, since: 0 });
    wakeSound();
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
    finger.path.push(at(e));
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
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
  let voice: Voice | null = null;
  let split = 0.5,
    shear = 0.5,
    edge = 0.15,
    env = 0,
    stage: "idle" | "attack" | "decay" | "sustain" | "release" = "idle",
    peak = 0,
    sampleTick = 0;

  function wakeSound() {
    if (!voice) voice = openVoice();
    if (voice && voice.ctx.state !== "running") voice.ctx.resume().catch(() => {});
  }

  function sampleShape(level: number) {
    if (!probe || !ear) return false;
    gl!.useProgram(probe.prog);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, ear.f);
    gl!.viewport(0, 0, 1, 1);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.uniform1i(probe.loc("uTex"), 0);
    gl!.uniform1f(probe.loc("uLevel"), level);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, ear.pix);
    return true;
  }

  function hear(speed: number, level: number, dt: number, surfaceWave: number, surfaceTilt: number) {
    const touching = fingers.size > 0;
    const moving = touching && speed > 0.08;
    const energy = Math.min(1, Math.max(0, speed - 0.08) * 1.5);
    if (moving && (stage === "idle" || stage === "release")) {
      stage = "attack";
      peak = Math.min(1, 0.4 + energy * 0.6);
    } else if (!touching && env > 0.004 && stage !== "idle") stage = "release";
    else if (touching && !moving && (stage === "sustain" || stage === "decay" || stage === "attack")) stage = "release";

    if (stage === "attack") {
      env += (peak - env) * (1 - Math.exp(-dt / 0.03));
      if (env > peak * 0.9) stage = "decay";
    } else if (stage === "decay") {
      const sus = peak * 0.55;
      env += (sus - env) * (1 - Math.exp(-dt / 0.11));
      if (Math.abs(env - sus) < 0.04) stage = "sustain";
    } else if (stage === "sustain") {
      const sus = Math.min(1, 0.28 + energy * 0.72) * 0.58;
      env += (sus - env) * (1 - Math.exp(-dt / 0.07));
    } else if (stage === "release") {
      env += (0 - env) * (1 - Math.exp(-dt / 0.28));
      if (env < 0.004) {
        env = 0;
        stage = "idle";
      }
    }
    if (!voice || (stage === "idle" && env <= 0)) return;
    sampleTick += 1;
    if (touching && sampleTick % 2 === 0) {
      let got = false;
      try {
        got = sampleShape(level);
      } catch {
        got = false;
      }
      if (got && ear && ear.pix[3] > 0) {
        split += (ear.pix[0] / 255 - split) * 0.45;
        shear += (ear.pix[1] / 255 - shear) * 0.45;
        edge += (ear.pix[2] / 255 - edge) * 0.45;
      } else {
        split += (level - split) * 0.3;
        shear += (0.5 + surfaceTilt / 0.06 - shear) * 0.3;
        edge += (Math.min(1, surfaceWave / 0.012) - edge) * 0.3;
      }
    }
    const now = voice.ctx.currentTime;
    const freq = 146.83 * 2 ** ((split - 0.5) * 2.2);
    const ratio = 1.5 + shear * 1.35;
    const open = stage === "release" ? edge * 0.35 : edge;
    const partialGain = 0.04 + open * 0.58;
    const cutoff = 240 + open * env * 3000;
    voice.a.frequency.setTargetAtTime(freq, now, 0.06);
    voice.b.frequency.setTargetAtTime(freq * ratio, now, 0.06);
    voice.partial.gain.setTargetAtTime(partialGain, now, 0.05);
    voice.filt.frequency.setTargetAtTime(Math.max(160, cutoff), now, 0.04);
    voice.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, (shear - 0.5) * 1.6)), now, 0.05);
    voice.amp.gain.setTargetAtTime(Math.max(0.0001, env * env * 0.085), now, stage === "attack" ? 0.02 : 0.06);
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
    let speed = 0;
    for (const f of fingers.values()) speed = Math.max(speed, Math.hypot(f.vx, f.vy));
    hear(speed, shown, dt, wave, tilt);
    const fade = Math.exp(-dt / STIR.coastTime);
    for (const e of eddies) {
      e.vx *= fade;
      e.vy *= fade;
    }
    gl!.bindTexture(gl!.TEXTURE_2D, tex[read].t);
    gl!.generateMipmap(gl!.TEXTURE_2D);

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
  }
  frame = requestAnimationFrame(tick);
  canvas.dataset.mana = "stir";

  return () => {
    cancelAnimationFrame(frame);
    closeVoice(voice);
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

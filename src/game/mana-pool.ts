type ManaOptions = {
  isFull: () => boolean;
  levelOf: () => number;
};

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const SPLAT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
void main() {
  vec2 vel = texture2D(uTex, vUv).xy;
  vec2 d = vUv - uPoint;
  vel += uForce * exp(-dot(d, d) / uRadius);
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const CURL = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main() {
  float L = texture2D(uTex, vUv - vec2(uTexel.x, 0.0)).y;
  float R = texture2D(uTex, vUv + vec2(uTexel.x, 0.0)).y;
  float B = texture2D(uTex, vUv - vec2(0.0, uTexel.y)).x;
  float T = texture2D(uTex, vUv + vec2(0.0, uTexel.y)).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}
`;

const VORTICITY = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uCurl;
uniform vec2 uTexel;
uniform float uConf;
void main() {
  float L = texture2D(uCurl, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture2D(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
  float B = texture2D(uCurl, vUv - vec2(0.0, uTexel.y)).x;
  float T = texture2D(uCurl, vUv + vec2(0.0, uTexel.y)).x;
  vec2 force = vec2(abs(T) - abs(B), abs(R) - abs(L));
  float curl = texture2D(uCurl, vUv).x;
  vec2 vel = texture2D(uTex, vUv).xy + force * (uConf / (length(force) + 0.0001)) * curl;
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const DIVERGENCE = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main() {
  vec2 C = texture2D(uTex, vUv).xy;
  vec2 l = vUv - vec2(uTexel.x, 0.0);
  vec2 r = vUv + vec2(uTexel.x, 0.0);
  vec2 b = vUv - vec2(0.0, uTexel.y);
  vec2 t = vUv + vec2(0.0, uTexel.y);
  float L = texture2D(uTex, l).x;
  float R = texture2D(uTex, r).x;
  float B = texture2D(uTex, b).y;
  float T = texture2D(uTex, t).y;
  if (l.x < 0.0) L = -C.x;
  if (r.x > 1.0) R = -C.x;
  if (t.y > 1.0) T = -C.y;
  if (b.y < 0.0) B = -C.y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}
`;

const PRESSURE = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uDiv;
uniform vec2 uTexel;
void main() {
  float L = texture2D(uTex, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture2D(uTex, vUv + vec2(uTexel.x, 0.0)).x;
  float B = texture2D(uTex, vUv - vec2(0.0, uTexel.y)).x;
  float T = texture2D(uTex, vUv + vec2(0.0, uTexel.y)).x;
  float div = texture2D(uDiv, vUv).x;
  gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}
`;

const GRADIENT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uPress;
uniform vec2 uTexel;
void main() {
  float L = texture2D(uPress, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture2D(uPress, vUv + vec2(uTexel.x, 0.0)).x;
  float B = texture2D(uPress, vUv - vec2(0.0, uTexel.y)).x;
  float T = texture2D(uPress, vUv + vec2(0.0, uTexel.y)).x;
  vec2 vel = texture2D(uTex, vUv).xy - vec2(R - L, T - B);
  float sp = length(vel);
  if (sp > 10.0) vel *= 10.0 / sp;
  vel *= smoothstep(0.52, 0.38, length(vUv - 0.5));
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

const ADVECT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uVel;
uniform sampler2D uSrc;
uniform float uDt;
uniform float uDiss;
uniform float uSharp;
void main() {
  vec2 trace = texture2D(uVel, vUv).xy;
  vec2 coord = clamp(vUv - uDt * trace, 0.0, 1.0);
  vec4 taken = texture2D(uSrc, coord);
  if (uSharp > 0.5) {
    gl_FragColor = vec4(taken.r, 0.0, 0.0, 1.0);
  } else {
    gl_FragColor = vec4(taken.xy * uDiss, 0.0, 1.0);
  }
}
`;

const BLUR = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uAmt;
void main() {
  vec4 c = texture2D(uTex, vUv);
  vec4 a = texture2D(uTex, vUv + vec2(uTexel.x, 0.0));
  vec4 b = texture2D(uTex, vUv - vec2(uTexel.x, 0.0));
  vec4 d = texture2D(uTex, vUv + vec2(0.0, uTexel.y));
  vec4 e = texture2D(uTex, vUv - vec2(0.0, uTexel.y));
  vec4 around = (a + b + d + e) * 0.25;
  gl_FragColor = mix(c, around, uAmt);
}
`;

const DRAW = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uDye;
uniform sampler2D uVel;
uniform float uLevel;
uniform float uTime;
uniform float uFull;
void main() {
  vec2 p = vUv - 0.5;
  float radius = length(p);
  vec2 vel = texture2D(uVel, vUv).xy;
  float side = smoothstep(0.4, 0.6, texture2D(uDye, vUv).r);
  vec3 ink = mix(vec3(1.0, 0.78, 0.28), vec3(0.5, 0.18, 0.96), side);
  float surface = clamp(uLevel + vel.y * 0.018 + sin(vUv.x * 9.0 + uTime * 0.7) * 0.006, 0.0, 1.06);
  float depth = surface - vUv.y;
  float liquid = smoothstep(0.01, -0.006, -depth);
  float thick = clamp(depth / max(surface, 0.2), 0.0, 1.0);
  vec3 liquor = ink * mix(0.45, 1.05, thick);
  vec2 light = vec2(0.34, min(surface + 0.02, 0.9));
  liquor += vec3(1.0, 0.96, 0.88) * exp(-dot(vUv - light, vUv - light) * 24.0) * liquid * 0.7;
  float lip = smoothstep(0.026, 0.0, abs(vUv.y - surface));
  liquor = mix(liquor, vec3(1.0, 0.96, 0.86), lip * liquid * 0.75);
  if (uFull > 0.5) liquor = mix(liquor, vec3(1.0, 0.97, 0.9), 0.14);
  float fres = pow(smoothstep(0.22, 0.5, radius), 1.5);
  liquor = mix(liquor, vec3(0.9, 0.82, 1.0), fres * liquid * 0.25);
  vec3 glass = vec3(0.03, 0.012, 0.06);
  glass += vec3(0.45, 0.28, 0.7) * exp(-dot(p - vec2(-0.16, 0.18), p - vec2(-0.16, 0.18)) * 16.0) * 0.5;
  vec3 col = mix(glass, liquor, liquid);
  float rim = smoothstep(0.5, 0.47, radius) * smoothstep(0.4, 0.49, radius);
  col += vec3(0.95, 0.88, 1.0) * rim * 0.4;
  gl_FragColor = vec4(col, smoothstep(0.5, 0.478, radius));
}
`;

const PAINT = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uLevel;
uniform float uFull;
uniform vec4 uSpin[5];
void main() {
  vec2 p = vUv - 0.5;
  float radius = length(p);
  vec2 w = vUv;
  float push = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 d = vUv - uSpin[i].xy;
    float reach = exp(-dot(d, d) * 16.0) * uSpin[i].z;
    w += vec2(-d.y, d.x) * reach * 2.4;
    push += reach;
  }
  w.x += sin(vUv.y * 6.0 + uTime * 0.22) * 0.035;
  float side = (w.x - 0.5) + sin(w.y * 6.5 - uTime * 0.18) * 0.12;
  float dye = smoothstep(-0.012, 0.012, side);
  float share = 1.0 - smoothstep(0.0, 0.04, abs(side));
  float surface = clamp(uLevel + push * 0.045 + sin(vUv.x * 9.0 + uTime * 0.7) * 0.006, 0.0, 1.08);
  float depth = surface - vUv.y;
  float liquid = smoothstep(0.012, -0.004, -depth);
  float thick = clamp(depth / max(surface, 0.22), 0.0, 1.0);
  vec3 gold = mix(vec3(0.42, 0.2, 0.04), vec3(1.0, 0.82, 0.38), thick);
  vec3 violet = mix(vec3(0.1, 0.02, 0.22), vec3(0.72, 0.38, 1.0), thick);
  vec3 liquor = mix(gold, violet, dye);
  liquor += vec3(1.0, 0.94, 0.78) * share * liquid * 0.34;
  vec2 light = vec2(0.34, min(surface + 0.02, 0.9));
  liquor += vec3(1.0, 0.97, 0.9) * exp(-dot(vUv - light, vUv - light) * 26.0) * liquid * 0.85;
  float lip = smoothstep(0.028, 0.0, abs(vUv.y - surface));
  liquor = mix(liquor, vec3(1.0, 0.96, 0.86), lip * liquid * 0.8);
  if (uFull > 0.5) liquor = mix(liquor, vec3(1.0, 0.97, 0.9), 0.16);
  float fres = pow(smoothstep(0.22, 0.5, radius), 1.5);
  liquor = mix(liquor, vec3(0.9, 0.82, 1.0), fres * liquid * 0.28);
  vec3 glass = vec3(0.03, 0.012, 0.06);
  glass += vec3(0.45, 0.28, 0.7) * exp(-dot(p - vec2(-0.16, 0.18), p - vec2(-0.16, 0.18)) * 16.0) * 0.55;
  vec3 col = mix(glass, liquor, liquid);
  float rim = smoothstep(0.5, 0.47, radius) * smoothstep(0.4, 0.49, radius);
  col += vec3(0.95, 0.88, 1.0) * rim * 0.45;
  gl_FragColor = vec4(col, smoothstep(0.5, 0.478, radius));
}
`;

type Spin = { x: number; y: number; amp: number; vx: number; vy: number };
type GL = WebGLRenderingContext;
type Prog = WebGLProgram;
type Loc = WebGLUniformLocation | null;

function compile(gl: GL, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(gl: GL, vert: WebGLShader, frag: WebGLShader) {
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function program(gl: GL, vert: WebGLShader, source: string) {
  const frag = compile(gl, gl.FRAGMENT_SHADER, source);
  if (!frag) return null;
  const linked = link(gl, vert, frag);
  if (!linked) {
    gl.deleteShader(frag);
    return null;
  }
  return { linked, frag };
}

function mountPainted(gl: GL, canvas: HTMLCanvasElement, vert: WebGLShader, options: ManaOptions) {
  const made = program(gl, vert, PAINT);
  if (!made) return null;
  const draw = made.linked;
  const spins: Spin[] = [];
  for (let i = 0; i < 5; i++) spins.push({ x: 0.5, y: 0.4, amp: 0, vx: 0, vy: 0 });
  let slot = 0;
  const pointer = { x: 0.5, y: 0.42, px: 0.5, py: 0.42, down: false };
  const pack = new Float32Array(20);
  const started = performance.now();
  let last = started;
  let frameId = 0;
  let shown = 0.5;
  const drawTime = gl.getUniformLocation(draw, "uTime");
  const drawLevel = gl.getUniformLocation(draw, "uLevel");
  const drawFull = gl.getUniformLocation(draw, "uFull");
  const drawSpin = gl.getUniformLocation(draw, "uSpin[0]");

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }
  function place(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = (event.clientX - box.left) / Math.max(box.width, 1);
    pointer.y = 1 - (event.clientY - box.top) / Math.max(box.height, 1);
  }
  function stir() {
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    if (Math.hypot(dx, dy) < 0.0015) return;
    const spin = spins[slot];
    spin.x = pointer.x;
    spin.y = pointer.y;
    spin.vx = dx * 6;
    spin.vy = dy * 6;
    spin.amp = Math.min(1.15, Math.hypot(dx, dy) * 22);
    slot = (slot + 1) % 5;
  }
  function down(event: PointerEvent) {
    canvas.setPointerCapture(event.pointerId);
    pointer.down = true;
    place(event);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
  }
  function move(event: PointerEvent) {
    if (!pointer.down) return;
    place(event);
    stir();
    pointer.px = pointer.x;
    pointer.py = pointer.y;
  }
  function up() {
    pointer.down = false;
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    resize();
    const raw = options.isFull() ? 1 : options.levelOf();
    const target = options.isFull() ? 1 : 0.5 + Math.min(1, Math.max(0, raw)) * 0.5;
    shown += (target - shown) * (options.isFull() && shown < target ? 0.028 : 0.12);
    if (Math.abs(target - shown) < 0.004) shown = target;
    for (const spin of spins) {
      spin.x = Math.min(1, Math.max(0, spin.x + spin.vx * dt));
      spin.y = Math.min(1, Math.max(0, spin.y + spin.vy * dt));
      const fade = Math.exp(-1.35 * dt);
      spin.vx *= fade;
      spin.vy *= fade;
      spin.amp *= Math.exp(-0.72 * dt);
    }
    for (let i = 0; i < 5; i++) {
      pack[i * 4] = spins[i].x;
      pack[i * 4 + 1] = spins[i].y;
      pack[i * 4 + 2] = spins[i].amp;
    }
    gl.useProgram(draw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(drawTime, (now - started) / 1000);
    gl.uniform1f(drawLevel, shown);
    gl.uniform1f(drawFull, options.isFull() ? 1 : 0);
    gl.uniform4fv(drawSpin, pack);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    frameId = window.requestAnimationFrame(tick);
  }
  frameId = window.requestAnimationFrame(tick);
  return () => {
    window.cancelAnimationFrame(frameId);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    gl.deleteProgram(draw);
    gl.deleteShader(made.frag);
  };
}

type FloatSupport = { type: number; filter: number };

function floatSupport(gl: GL): FloatSupport | null {
  const half = gl.getExtension("OES_texture_half_float");
  const halfLinear = gl.getExtension("OES_texture_half_float_linear");
  const full = gl.getExtension("OES_texture_float");
  const fullLinear = gl.getExtension("OES_texture_float_linear");
  const options: FloatSupport[] = [];
  if (half && halfLinear) options.push({ type: half.HALF_FLOAT_OES, filter: gl.LINEAR });
  if (full && fullLinear) options.push({ type: gl.FLOAT, filter: gl.LINEAR });
  if (half) options.push({ type: half.HALF_FLOAT_OES, filter: gl.NEAREST });
  if (full) options.push({ type: gl.FLOAT, filter: gl.NEAREST });
  for (const option of options) {
    const tex = gl.createTexture();
    const frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 4, 4, 0, gl.RGBA, option.type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, option.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, option.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(frame);
    if (ok) return option;
  }
  return null;
}

export function mountManaPool(canvas: HTMLCanvasElement, options: ManaOptions) {
  const maybe = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
  });
  if (!maybe) return null;
  const gl: GL = maybe;
  const vert = compile(gl, gl.VERTEX_SHADER, VERT);
  if (!vert) return null;
  const support = floatSupport(gl);
  if (!support) {
    const stop = mountPainted(gl, canvas, vert, options);
    if (!stop) return null;
    canvas.dataset.mana = "paint";
    return () => {
      stop();
      gl.deleteShader(vert);
    };
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const made = [
    program(gl, vert, SPLAT),
    program(gl, vert, CURL),
    program(gl, vert, VORTICITY),
    program(gl, vert, DIVERGENCE),
    program(gl, vert, PRESSURE),
    program(gl, vert, GRADIENT),
    program(gl, vert, ADVECT),
    program(gl, vert, DRAW),
  ];
  if (made.some((item) => !item)) {
    const stop = mountPainted(gl, canvas, vert, options);
    canvas.dataset.mana = "paint";
    return stop
      ? () => {
          stop();
          gl.deleteShader(vert);
        }
      : null;
  }
  canvas.dataset.mana = "solve";
  const [splat, curl, vorticity, divergence, pressure, gradient, advect, draw] = made as NonNullable<(typeof made)[number]>[];

  const velSize = 160;
  const dyeSize = 256;
  const velTexel = [1 / velSize, 1 / velSize] as const;

  function makeTex(size: number, type: number, filter: number, data: ArrayBufferView | null) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, frame };
  }

  const dyeSeed = new Uint8Array(dyeSize * dyeSize * 4);
  for (let y = 0; y < dyeSize; y++) {
    for (let x = 0; x < dyeSize; x++) {
      const i = (y * dyeSize + x) * 4;
      const violet = x / (dyeSize - 1) + Math.sin((y / dyeSize) * 6.0) * 0.04 > 0.5;
      dyeSeed[i] = violet ? 255 : 0;
      dyeSeed[i + 1] = 0;
      dyeSeed[i + 2] = 0;
      dyeSeed[i + 3] = 255;
    }
  }
  const vel = [makeTex(velSize, support.type, support.filter, null), makeTex(velSize, support.type, support.filter, null)];
  const dye = [makeTex(dyeSize, gl.UNSIGNED_BYTE, gl.LINEAR, dyeSeed), makeTex(dyeSize, gl.UNSIGNED_BYTE, gl.LINEAR, dyeSeed)];
  const curlTex = makeTex(velSize, support.type, support.filter, null);
  const divTex = makeTex(velSize, support.type, support.filter, null);
  const press = [makeTex(velSize, support.type, support.filter, null), makeTex(velSize, support.type, support.filter, null)];
  let velRead = 0;
  let dyeRead = 0;
  let pressRead = 0;

  function bind(unit: number, tex: WebGLTexture | null, loc: Loc) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }
  function drawTo(prog: Prog, frame: WebGLFramebuffer | null, size: number) {
    gl.useProgram(prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, size, size);
  }

  const splatTex = gl.getUniformLocation(splat.linked, "uTex");
  const splatPoint = gl.getUniformLocation(splat.linked, "uPoint");
  const splatForce = gl.getUniformLocation(splat.linked, "uForce");
  const splatRadius = gl.getUniformLocation(splat.linked, "uRadius");
  const curlTexLoc = gl.getUniformLocation(curl.linked, "uTex");
  const curlTexel = gl.getUniformLocation(curl.linked, "uTexel");
  const vortTex = gl.getUniformLocation(vorticity.linked, "uTex");
  const vortCurl = gl.getUniformLocation(vorticity.linked, "uCurl");
  const vortTexel = gl.getUniformLocation(vorticity.linked, "uTexel");
  const vortConf = gl.getUniformLocation(vorticity.linked, "uConf");
  const divTexLoc = gl.getUniformLocation(divergence.linked, "uTex");
  const divTexel = gl.getUniformLocation(divergence.linked, "uTexel");
  const pressTex = gl.getUniformLocation(pressure.linked, "uTex");
  const pressDiv = gl.getUniformLocation(pressure.linked, "uDiv");
  const pressTexel = gl.getUniformLocation(pressure.linked, "uTexel");
  const gradTex = gl.getUniformLocation(gradient.linked, "uTex");
  const gradPress = gl.getUniformLocation(gradient.linked, "uPress");
  const gradTexel = gl.getUniformLocation(gradient.linked, "uTexel");
  const advVel = gl.getUniformLocation(advect.linked, "uVel");
  const advSrc = gl.getUniformLocation(advect.linked, "uSrc");
  const advDt = gl.getUniformLocation(advect.linked, "uDt");
  const advDiss = gl.getUniformLocation(advect.linked, "uDiss");
  const advSharp = gl.getUniformLocation(advect.linked, "uSharp");
  const blurPass = program(gl, vert, BLUR);
  const blurTex = blurPass ? gl.getUniformLocation(blurPass.linked, "uTex") : null;
  const blurTexel = blurPass ? gl.getUniformLocation(blurPass.linked, "uTexel") : null;
  const blurAmt = blurPass ? gl.getUniformLocation(blurPass.linked, "uAmt") : null;
  const drawDye = gl.getUniformLocation(draw.linked, "uDye");
  const drawVel = gl.getUniformLocation(draw.linked, "uVel");
  const drawLevel = gl.getUniformLocation(draw.linked, "uLevel");
  const drawTime = gl.getUniformLocation(draw.linked, "uTime");
  const drawFull = gl.getUniformLocation(draw.linked, "uFull");

  const pointer = { x: 0.5, y: 0.42, px: 0.5, py: 0.42, down: false, dx: 0, dy: 0 };
  const started = performance.now();
  let frameId = 0;
  let shown = 0.5;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }
  function place(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = (event.clientX - box.left) / Math.max(box.width, 1);
    pointer.y = 1 - (event.clientY - box.top) / Math.max(box.height, 1);
    pointer.dx = pointer.x - pointer.px;
    pointer.dy = pointer.y - pointer.py;
  }
  function down(event: PointerEvent) {
    canvas.setPointerCapture(event.pointerId);
    pointer.down = true;
    place(event);
    pointer.dx = 0;
    pointer.dy = 0;
  }
  function move(event: PointerEvent) {
    if (!pointer.down) return;
    place(event);
  }
  function up() {
    pointer.down = false;
    pointer.dx = 0;
    pointer.dy = 0;
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  function tick(now: number) {
    resize();
    const raw = options.isFull() ? 1 : options.levelOf();
    const target = options.isFull() ? 1 : 0.5 + Math.min(1, Math.max(0, raw)) * 0.5;
    shown += (target - shown) * (options.isFull() && shown < target ? 0.028 : 0.12);
    if (Math.abs(target - shown) < 0.004) shown = target;

    const speed = Math.hypot(pointer.dx, pointer.dy);
    if (pointer.down && speed > 0.0008) {
      drawTo(splat.linked, vel[1 - velRead].frame, velSize);
      bind(0, vel[velRead].tex, splatTex);
      gl.uniform2f(splatPoint, pointer.x, pointer.y);
      gl.uniform2f(splatForce, pointer.dx * 320, pointer.dy * 320);
      gl.uniform1f(splatRadius, 0.0016);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      velRead = 1 - velRead;
    }
    pointer.dx = 0;
    pointer.dy = 0;

    drawTo(curl.linked, curlTex.frame, velSize);
    bind(0, vel[velRead].tex, curlTexLoc);
    gl.uniform2f(curlTexel, velTexel[0], velTexel[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    drawTo(vorticity.linked, vel[1 - velRead].frame, velSize);
    bind(0, vel[velRead].tex, vortTex);
    bind(1, curlTex.tex, vortCurl);
    gl.uniform2f(vortTexel, velTexel[0], velTexel[1]);
    gl.uniform1f(vortConf, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    velRead = 1 - velRead;

    drawTo(divergence.linked, divTex.frame, velSize);
    bind(0, vel[velRead].tex, divTexLoc);
    gl.uniform2f(divTexel, velTexel[0], velTexel[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, press[0].frame);
    gl.viewport(0, 0, velSize, velSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    pressRead = 0;
    for (let i = 0; i < 20; i++) {
      drawTo(pressure.linked, press[1 - pressRead].frame, velSize);
      bind(0, press[pressRead].tex, pressTex);
      bind(1, divTex.tex, pressDiv);
      gl.uniform2f(pressTexel, velTexel[0], velTexel[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      pressRead = 1 - pressRead;
    }

    drawTo(gradient.linked, vel[1 - velRead].frame, velSize);
    bind(0, vel[velRead].tex, gradTex);
    bind(1, press[pressRead].tex, gradPress);
    gl.uniform2f(gradTexel, velTexel[0], velTexel[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    velRead = 1 - velRead;

    drawTo(advect.linked, vel[1 - velRead].frame, velSize);
    bind(0, vel[velRead].tex, advVel);
    bind(1, vel[velRead].tex, advSrc);
    gl.uniform1f(advDt, 0.016);
    gl.uniform1f(advDiss, 0.98);
    gl.uniform1f(advSharp, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    velRead = 1 - velRead;
    if (blurPass) {
      drawTo(blurPass.linked, vel[1 - velRead].frame, velSize);
      bind(0, vel[velRead].tex, blurTex);
      gl.uniform2f(blurTexel, velTexel[0], velTexel[1]);
      gl.uniform1f(blurAmt, 0.45);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      velRead = 1 - velRead;
    }

    drawTo(advect.linked, dye[1 - dyeRead].frame, dyeSize);
    bind(0, vel[velRead].tex, advVel);
    bind(1, dye[dyeRead].tex, advSrc);
    gl.uniform1f(advDt, 0.016);
    gl.uniform1f(advDiss, 1);
    gl.uniform1f(advSharp, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    dyeRead = 1 - dyeRead;

    gl.useProgram(draw.linked);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    bind(0, dye[dyeRead].tex, drawDye);
    bind(1, vel[velRead].tex, drawVel);
    gl.uniform1f(drawLevel, shown);
    gl.uniform1f(drawTime, (now - started) / 1000);
    gl.uniform1f(drawFull, options.isFull() ? 1 : 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    frameId = window.requestAnimationFrame(tick);
  }
  frameId = window.requestAnimationFrame(tick);

  return () => {
    window.cancelAnimationFrame(frameId);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    gl.deleteShader(vert);
    for (const item of made) {
      if (!item) continue;
      gl.deleteProgram(item.linked);
      gl.deleteShader(item.frag);
    }
    if (blurPass) {
      gl.deleteProgram(blurPass.linked);
      gl.deleteShader(blurPass.frag);
    }
    gl.deleteBuffer(quad);
    for (const item of [...vel, ...dye, curlTex, divTex, ...press]) {
      gl.deleteTexture(item.tex);
      gl.deleteFramebuffer(item.frame);
    }
  };
}

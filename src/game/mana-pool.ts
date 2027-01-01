type ManaOptions = {
  isFull: () => boolean;
  levelOf: () => number;
};

const SPINS = 5;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const DRAW = `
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
  float spec = exp(-dot(vUv - light, vUv - light) * 26.0);
  liquor += vec3(1.0, 0.97, 0.9) * spec * liquid * 0.85;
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

function compile(gl: WebGLRenderingContext, type: number, source: string) {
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

function link(gl: WebGLRenderingContext, vert: WebGLShader, frag: WebGLShader) {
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

export function mountManaPool(canvas: HTMLCanvasElement, options: ManaOptions) {
  const maybe = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
  });
  if (!maybe) return null;
  const gl: WebGLRenderingContext = maybe;
  const vert = compile(gl, gl.VERTEX_SHADER, VERT);
  const frag = compile(gl, gl.FRAGMENT_SHADER, DRAW);
  if (!vert || !frag) return null;
  const draw = link(gl, vert, frag);
  if (!draw) return null;

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const spins: Spin[] = [];
  for (let i = 0; i < SPINS; i++) spins.push({ x: 0.5, y: 0.4, amp: 0, vx: 0, vy: 0 });
  let slot = 0;
  const pointer = { x: 0.5, y: 0.42, px: 0.5, py: 0.42, down: false };
  const pack = new Float32Array(SPINS * 4);
  const started = performance.now();
  let last = started;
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
  }
  function stir() {
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    const speed = Math.hypot(dx, dy);
    if (speed < 0.0015) return;
    const spin = spins[slot];
    spin.x = pointer.x;
    spin.y = pointer.y;
    spin.vx = dx * 6;
    spin.vy = dy * 6;
    spin.amp = Math.min(1.15, speed * 22);
    slot = (slot + 1) % SPINS;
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

  const drawTime = gl.getUniformLocation(draw, "uTime");
  const drawLevel = gl.getUniformLocation(draw, "uLevel");
  const drawFull = gl.getUniformLocation(draw, "uFull");
  const drawSpin = gl.getUniformLocation(draw, "uSpin[0]");

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    resize();
    const raw = options.isFull() ? 1 : options.levelOf();
    const target = options.isFull() ? 1 : 0.5 + Math.min(1, Math.max(0, raw)) * 0.5;
    const finishing = options.isFull() && shown < target;
    shown += (target - shown) * (finishing ? 0.028 : 0.12);
    if (Math.abs(target - shown) < 0.004) shown = target;
    for (const spin of spins) {
      spin.x = Math.min(1, Math.max(0, spin.x + spin.vx * dt));
      spin.y = Math.min(1, Math.max(0, spin.y + spin.vy * dt));
      const fade = Math.exp(-1.35 * dt);
      spin.vx *= fade;
      spin.vy *= fade;
      spin.amp *= Math.exp(-0.72 * dt);
    }
    for (let i = 0; i < SPINS; i++) {
      const spin = spins[i];
      pack[i * 4] = spin.x;
      pack[i * 4 + 1] = spin.y;
      pack[i * 4 + 2] = spin.amp;
      pack[i * 4 + 3] = 0;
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
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    gl.deleteBuffer(quad);
  };
}

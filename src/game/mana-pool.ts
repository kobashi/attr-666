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

const SIM = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uPrev;
uniform vec2 uPointer;
uniform vec2 uMotion;
uniform float uStir;
uniform float uLevel;
void main() {
  vec2 p = vUv - 0.5;
  vec2 tangent = vec2(-p.y, p.x);
  vec4 s = texture2D(uPrev, vUv);
  vec2 vel = s.xy * 2.0 - 1.0;
  vel += tangent * 0.008;
  vec2 toFinger = vUv - uPointer;
  float dist = dot(toFinger, toFinger);
  float reach = exp(-dist * 260.0);
  vec2 spin = vec2(-toFinger.y, toFinger.x);
  float moving = length(uMotion);
  vel += uMotion * uStir * 2.2 * reach;
  vel += spin * moving * uStir * 5.0 * reach;
  vel *= 0.994;
  vec2 back = clamp(vUv - vel * 0.038, 0.0, 1.0);
  vec4 adv = texture2D(uPrev, back);
  float dyeA = adv.z;
  float dyeB = adv.w;
  float pool = smoothstep(uLevel + 0.02, uLevel - 0.03, vUv.y);
  float empty = pool * (1.0 - smoothstep(0.02, 0.1, dyeA + dyeB));
  float side = smoothstep(0.46, 0.54, vUv.x);
  dyeA += empty * (1.0 - side);
  dyeB += empty * side;
  float total = clamp(dyeA + dyeB, 0.0, 1.0);
  float share = dyeA / max(dyeA + dyeB, 0.001);
  share = clamp((share - 0.5) * 8.0 + 0.5, 0.0, 1.0);
  dyeA = total * share;
  dyeB = total * (1.0 - share);
  gl_FragColor = vec4(clamp(vel, -1.0, 1.0) * 0.5 + 0.5, dyeA, dyeB);
}
`;

const DRAW = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uState;
uniform float uLevel;
uniform float uTime;
uniform float uFull;
void main() {
  vec2 p = vUv - 0.5;
  float radius = length(p);
  vec4 s = texture2D(uState, vUv);
  vec2 vel = s.xy * 2.0 - 1.0;
  float dyeA = s.z;
  float dyeB = s.w;
  float surface = uLevel + vel.y * 0.035 + sin(vUv.x * 11.0 + uTime * 1.1) * 0.006;
  float liquid = smoothstep(surface + 0.012, surface - 0.02, vUv.y);
  vec3 gold = vec3(0.98, 0.74, 0.28);
  vec3 violet = vec3(0.42, 0.16, 0.78);
  float sum = dyeA + dyeB;
  vec3 liquor = mix(gold, violet, dyeB / max(sum, 0.001));
  liquor = mix(vec3(0.16, 0.05, 0.28), liquor, clamp(sum, 0.0, 1.0));
  float lip = smoothstep(0.03, 0.0, abs(vUv.y - surface));
  liquor = mix(liquor, vec3(1.0, 0.95, 0.82), lip * liquid * 0.65);
  if (uFull > 0.5) liquor = mix(liquor, vec3(1.0, 0.96, 0.86), 0.18);
  vec3 bg = vec3(0.028, 0.012, 0.055);
  float disc = smoothstep(0.5, 0.47, radius);
  gl_FragColor = vec4(mix(bg, liquor, liquid), disc);
}
`;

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
  const simFrag = compile(gl, gl.FRAGMENT_SHADER, SIM);
  const drawFrag = compile(gl, gl.FRAGMENT_SHADER, DRAW);
  if (!vert || !simFrag || !drawFrag) return null;
  const sim = link(gl, vert, simFrag);
  const draw = link(gl, vert, drawFrag);
  if (!sim || !draw) return null;

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const size = 96;
  const seed = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / (size - 1);
      const wave = 0.5 + Math.sin((y / size) * Math.PI * 3.0) * 0.07;
      const inPool = y < size * 0.5;
      seed[i] = 128;
      seed[i + 1] = 128;
      seed[i + 2] = inPool && nx < wave ? 220 : 0;
      seed[i + 3] = inPool && nx >= wave ? 220 : 0;
    }
  }
  function makeTexture() {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, seed);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }
  function makeTarget(texture: WebGLTexture | null) {
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return frame;
  }
  const textures = [makeTexture(), makeTexture()];
  const frames = [makeTarget(textures[0]), makeTarget(textures[1])];
  let read = 0;
  const pointer = { x: 0.5, y: 0.42, px: 0.5, py: 0.42, down: false };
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
  }
  function up() {
    pointer.down = false;
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  const simPointer = gl.getUniformLocation(sim, "uPointer");
  const simMotion = gl.getUniformLocation(sim, "uMotion");
  const simStir = gl.getUniformLocation(sim, "uStir");
  const simLevel = gl.getUniformLocation(sim, "uLevel");
  const drawLevel = gl.getUniformLocation(draw, "uLevel");
  const drawTime = gl.getUniformLocation(draw, "uTime");
  const drawFull = gl.getUniformLocation(draw, "uFull");

  function tick(now: number) {
    resize();
    const elapsed = (now - started) / 1000;
    const raw = options.isFull() ? 1 : options.levelOf();
    const target = options.isFull() ? 1 : 0.5 + Math.min(1, Math.max(0, raw)) * 0.5;
    const finishing = options.isFull() && shown < target;
    shown += (target - shown) * (finishing ? 0.028 : 0.12);
    if (Math.abs(target - shown) < 0.004) shown = target;
    const level = shown;
    const write = 1 - read;
    gl.useProgram(sim);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frames[write]);
    gl.viewport(0, 0, size, size);
    gl.bindTexture(gl.TEXTURE_2D, textures[read]);
    gl.uniform2f(simPointer, pointer.x, pointer.y);
    gl.uniform2f(simMotion, pointer.x - pointer.px, pointer.y - pointer.py);
    gl.uniform1f(simStir, pointer.down ? 1 : 0);
    gl.uniform1f(simLevel, level);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    pointer.px = pointer.x;
    pointer.py = pointer.y;

    gl.useProgram(draw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, textures[write]);
    gl.uniform1f(drawLevel, level);
    gl.uniform1f(drawTime, elapsed);
    gl.uniform1f(drawFull, options.isFull() ? 1 : 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    read = write;
    frameId = window.requestAnimationFrame(tick);
  }
  frameId = window.requestAnimationFrame(tick);

  return () => {
    window.cancelAnimationFrame(frameId);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    gl.deleteProgram(sim);
    gl.deleteProgram(draw);
    gl.deleteShader(vert);
    gl.deleteShader(simFrag);
    gl.deleteShader(drawFrag);
    gl.deleteBuffer(quad);
    frames.forEach((frame) => gl.deleteFramebuffer(frame));
    textures.forEach((texture) => gl.deleteTexture(texture));
  };
}

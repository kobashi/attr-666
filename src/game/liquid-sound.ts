/**
 * 液体の音。弦や発振器の揺れではなく、泡で鳴らす。
 * 水の音の正体は、水に閉じこめられた泡の震え。大きい泡ほど低く、鳴りながら少し高くなる。
 * 流れの勢いが泡を生み、色が泡の大きさを決め、二色の境目を越えると大きな泡がひとつ抜ける。
 * 画面の位置を音の高さに割り当てない。周期的な変調（LFO）も使わない。
 */
export const SOUND = {
  volume: 0.8, // 全体の音量
  bubble: 1, // 泡の多さ
  flow: 1, // 流れの「さらさら」の大きさ
  tail: 1.1, // 指を離したあと、泡が残る秒数
  room: 0.34, // 器の響き
};

/** いまの液体のようす。speed は1秒に円の直径いくつ分動いたか。 */
export type Flow = {
  speed: number;
  violet: number; // 指のまわりの紫の割合
  level: number; // 液の量 0..1
  pan: number; // -1..1
  touching: boolean;
};

// 泡の高さのよりどころ。待ち時間のビートの和音と濁らない4音だけを使う（C D G A）
const NOTES = [261.6, 293.7, 392, 440, 523.3, 587.3, 784, 880];
const MOST = 12; // 同時に鳴る泡

type Bubble = {
  at: number;
  hz: number;
  gain: number;
  ring: number; // 消えるまでの速さ（秒）
  rise: number; // 鳴りながら上がる割合
  pan: number;
  wet: number;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function noiseLoop(ctx: BaseAudioContext, random: () => number) {
  const n = Math.floor(ctx.sampleRate * 5);
  const lap = Math.floor(ctx.sampleRate * 0.5);
  const raw = new Float32Array(n + lap);
  let low = 0;
  for (let i = 0; i < raw.length; i++) {
    low += (random() * 2 - 1 - low) * 0.09;
    raw[i] = low * 3;
  }
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const out = buf.getChannelData(0);
  // 継ぎ目が聞こえないよう、終わりと始まりを重ねる
  for (let i = 0; i < n; i++) {
    const k = i < lap ? i / lap : 1;
    out[i] = raw[i] * Math.sqrt(k) + (i < lap ? raw[n + i] * Math.sqrt(1 - k) : 0);
  }
  return buf;
}

// 丸い器の短い響き。高い音ほど早く消える
function vessel(ctx: BaseAudioContext, random: () => number) {
  const n = Math.floor(ctx.sampleRate * 0.9);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      const k = 0.06 + 0.3 * Math.exp(-t * 9);
      low += (random() * 2 - 1 - low) * k;
      d[i] = low * Math.min(1, t / 0.006) * Math.exp(-t * 6.5);
    }
  }
  return buf;
}

export function makeLiquidSound(ctx: BaseAudioContext, random: () => number = Math.random) {
  const out = ctx.createGain();
  const soft = ctx.createBiquadFilter();
  const squeeze = ctx.createDynamicsCompressor();
  const room = ctx.createConvolver();
  const send = ctx.createGain();
  out.gain.value = SOUND.volume;
  soft.type = "lowpass";
  soft.frequency.value = 2600;
  soft.Q.value = 0.3;
  squeeze.threshold.value = -16;
  squeeze.knee.value = 18;
  squeeze.ratio.value = 4;
  squeeze.attack.value = 0.008;
  squeeze.release.value = 0.18;
  room.buffer = vessel(ctx, random);
  send.gain.value = SOUND.room;
  send.connect(room);
  room.connect(soft);
  soft.connect(squeeze);
  squeeze.connect(out);
  out.connect(ctx.destination);

  const wash = ctx.createBufferSource();
  const washTone = ctx.createBiquadFilter();
  const washFloor = ctx.createBiquadFilter();
  const washGain = ctx.createGain();
  wash.buffer = noiseLoop(ctx, random);
  wash.loop = true;
  washTone.type = "lowpass";
  washTone.frequency.value = 300;
  washTone.Q.value = 0.2;
  washFloor.type = "highpass";
  washFloor.frequency.value = 160;
  washGain.gain.value = 0;
  wash.connect(washTone);
  washTone.connect(washFloor);
  washFloor.connect(washGain);
  washGain.connect(soft);
  wash.start();

  let alive: number[] = [];
  let stir = 0; // 液に残っている勢い
  let wait = 0; // 次の泡までの残り
  let side: boolean | null = null; // 指がいる側の色（true=紫）
  let crossed = -1;
  let last: Flow = { speed: 0, violet: 0.5, level: 0.5, pan: 0, touching: false };

  function pop(b: Bubble) {
    const t = Math.max(b.at, ctx.currentTime);
    alive = alive.filter((end) => end > t);
    if (alive.length >= MOST) return;
    const end = t + 0.014 + b.ring * 6;
    alive.push(end);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const pan = ctx.createStereoPanner?.() ?? null;
    const wet = ctx.createGain();
    osc.frequency.setValueAtTime(b.hz * (1 - b.rise * 0.5), t);
    osc.frequency.exponentialRampToValueAtTime(b.hz * (1 + b.rise), t + 0.014 + b.ring * 2.4);
    // 立ち上がりを丸める。ここが速いと「プチ」と刺さる
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(b.gain, t + 0.007 + b.ring * 0.06);
    amp.gain.setTargetAtTime(0, t + 0.007 + b.ring * 0.06, b.ring);
    wet.gain.value = b.wet;
    osc.connect(amp);
    if (pan) {
      pan.pan.value = clamp(b.pan, -1, 1) * 0.45;
      amp.connect(pan);
      pan.connect(soft);
    } else amp.connect(soft);
    amp.connect(wet);
    wet.connect(send);
    osc.start(t);
    osc.stop(end);
    osc.onended = () => {
      amp.disconnect();
      pan?.disconnect();
      wet.disconnect();
    };
  }

  // 紫は大きく丸い泡、金は小さく澄んだ泡。液が増えると器の空きが減り、全体が少し上がる
  function size(shift = 0) {
    const gold = 1 - last.violet;
    const spread = (random() + random() + random() - 1.5) * 2.6;
    const i = Math.round(clamp(1 + gold * 3.2 + last.level * 1.2 + shift + spread, 0, NOTES.length - 1));
    return NOTES[i] * 2 ** (((random() - 0.5) * 36) / 1200);
  }

  function bubble(force: number) {
    const hz = size(force * 0.8);
    const small = clamp((hz - 260) / 800);
    pop({
      at: ctx.currentTime + random() * 0.012,
      hz,
      gain: (0.17 + 0.15 * force) * (0.45 + random() * 0.75) * (1 - small * 0.45),
      ring: (0.075 - small * 0.038) * (0.8 + random() * 0.5),
      rise: 0.08 + random() * 0.16,
      pan: last.pan + (random() - 0.5) * 0.7,
      wet: 0.6 + random() * 0.5,
    });
  }

  return {
    /** 指が入る。「とぷ」 */
    press(pan: number) {
      last = { ...last, pan };
      side = null;
      const hz = size(-1.6);
      pop({ at: 0, hz: hz * 0.75, gain: 0.2, ring: 0.06, rise: 0.3, pan, wet: 0.7 });
    },
    /** 指が抜ける。「ちょん」。よく動かしたあとほど、しずくが増える */
    release(travel: number) {
      const t = ctx.currentTime;
      const much = clamp(travel / 2.5);
      const hz = size(0.3);
      pop({ at: t + 0.012, hz, gain: 0.24, ring: 0.075, rise: 0.24, pan: last.pan, wet: 1.3 });
      if (random() < 0.35 + much * 0.6)
        pop({ at: t + 0.13 + random() * 0.07, hz: size(1.2), gain: 0.12, ring: 0.055, rise: 0.2, pan: last.pan + 0.3, wet: 1.5 });
      stir = Math.min(1, stir + 0.12 + much * 0.25);
    },
    /** 毎フレーム呼ぶ。勢いが泡とさらさらを生む */
    flow(now: Flow, dt: number) {
      last = now;
      const force = clamp(now.speed / 2.4);
      stir += (Math.max(force, 0) - stir) * (1 - Math.exp(-dt / (force > stir ? 0.09 : SOUND.tail * 0.6)));
      const t = ctx.currentTime;
      washGain.gain.setTargetAtTime(0.1 * SOUND.flow * Math.pow(stir, 1.3), t, force > stir ? 0.06 : 0.16);
      washTone.frequency.setTargetAtTime(260 + stir * 620 + (1 - now.violet) * 160 * stir, t, 0.12);

      // 泡はばらばらの間で出る。等間隔に詰まると、うなりに聞こえて耳につく
      wait -= dt * (stir < 0.03 ? 0 : (0.9 + 10 * stir) * SOUND.bubble);
      if (wait <= 0) {
        bubble(stir);
        wait = 0.35 - Math.log(Math.max(1e-3, random())) * 0.65;
      }

      // 二色の境目を越えた瞬間に、大きな泡がひとつ抜ける。「こぽっ」
      if (now.touching) {
        const next = side === null ? now.violet > 0.5 : now.violet > (side ? 0.42 : 0.58);
        if (side !== null && next !== side && t - crossed > 0.22) {
          crossed = t;
          const hz = NOTES[next ? 0 : 2];
          const gain = 0.17 + 0.1 * force;
          pop({ at: t, hz, gain, ring: 0.12, rise: 0.42, pan: now.pan, wet: 1 });
          pop({ at: t + 0.085 + random() * 0.03, hz: hz * 1.5, gain: gain * 0.5, ring: 0.07, rise: 0.25, pan: now.pan, wet: 1.2 });
        }
        side = next;
      }
    },
    close() {
      // 急に切るとプツッと鳴る
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      wash.stop(ctx.currentTime + 0.18);
    },
  };
}

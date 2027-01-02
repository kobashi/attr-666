// @ts-nocheck
// 待ち時間のターンテーブル。本体と試しページで同じものを使う。
var audioCtx = null;
function whenRunning(fn){
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "running") fn(audioCtx);
    else {
      var pending = audioCtx.resume();
      if (pending && pending.then) pending.then(function(){ fn(audioCtx); }).catch(function(){});
      else fn(audioCtx);
    }
  } catch (e) {}
}
var chargeWanted = false;
var chargeNodes = null;
var chargeTimer = 0;
function stopChargeNodes(){
  if (chargeTimer){
    clearTimeout(chargeTimer);
    chargeTimer = 0;
  }
  if (!chargeNodes) return;
  var nodes = chargeNodes;
  chargeNodes = null;
  try { if (nodes.raf) cancelAnimationFrame(nodes.raf); } catch (e) {}
  try { if (nodes.unbind) nodes.unbind(); } catch (e) {}
  try {
    var t = nodes.ctx.currentTime;
    if (nodes.amp){
      nodes.amp.gain.cancelScheduledValues(t);
      nodes.amp.gain.setValueAtTime(0.02, t);
      nodes.amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    }
    try { if (nodes.proc){ nodes.proc.onaudioprocess = null; nodes.proc.disconnect(); } } catch (e) {}
    [nodes.osc, nodes.src].concat(nodes.extra || []).forEach(function(osc){
      if (!osc || !osc.stop) return;
      try { osc.stop(t + 0.2); } catch (err) {}
    });
  } catch (e) {}
}
export function stopCharge(){
  chargeWanted = false;
  stopChargeNodes();
}
function grooveBuffer(ctx, image){
  var sr = ctx.sampleRate;
  var bpm = image ? 96 : 108;
  var beat = 60 / bpm;
  var bar = beat * 4;
  var n = Math.floor(sr * bar);
  var buf = ctx.createBuffer(2, n, sr);
  var d = buf.getChannelData(0);
  function at(time, fn, len){
    var i0 = Math.max(0, Math.floor(time * sr));
    var i1 = Math.min(n, i0 + Math.floor(len * sr));
    for (var i = i0; i < i1; i++) fn((i - i0) / sr, i);
  }
  function kick(b){
    at(beat * b, function(t, i){
      var f = 118 * Math.exp(-t * 22) + 42;
      d[i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 8) * 0.82;
      d[i] += (Math.random() * 2 - 1) * Math.exp(-t * 70) * 0.28;
    }, 0.22);
  }
  function snare(b){
    at(beat * b, function(t, i){
      var noise = Math.random() * 2 - 1;
      var body = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 18);
      d[i] += (noise * 0.62 + body) * Math.exp(-t * 12) * 0.38;
    }, 0.12);
  }
  function hat(b, open){
    at(beat * b, function(t, i){
      d[i] += (Math.random() * 2 - 1) * Math.exp(-t * (open ? 14 : 55)) * (open ? 0.1 : 0.07);
      d[i] += Math.sin(2 * Math.PI * 1680 * t) * Math.exp(-t * 36) * 0.08;
    }, open ? 0.09 : 0.03);
  }
  function stab(b){
    var freqs = image ? [174.61, 261.63] : [220, 329.63];
    at(beat * b, function(t, i){
      var s = Math.sin(2 * Math.PI * freqs[0] * t) + Math.sin(2 * Math.PI * (freqs[1] + 2) * t);
      d[i] += s * 0.5 * Math.exp(-t * 11) * 0.34;
    }, 0.18);
  }
  kick(0);
  kick(2);
  snare(1);
  snare(3);
  hat(0.5, false);
  hat(1.5, false);
  hat(2.5, false);
  hat(3.5, true);
  stab(0);
  stab(2.75);
  for (var i = 0; i < n; i++) d[i] += (Math.random() * 2 - 1) * 0.01;
  var peak = 0;
  for (var j = 0; j < n; j++) peak = Math.max(peak, Math.abs(d[j]));
  var gain = peak > 0.9 ? 0.88 / peak : 1;
  var right = buf.getChannelData(1);
  for (var p = 0; p < n; p++){
    d[p] *= gain;
    right[p] = d[p];
  }
  return { buffer: buf, bar: bar, dur: buf.duration };
}
export function playCharge(image){
  stopChargeNodes();
  chargeWanted = true;
  whenRunning(function(ctx){
    if (!chargeWanted) return;
    var groove = grooveBuffer(ctx, image);
    var dataL = groove.buffer.getChannelData(0);
    var dataR = groove.buffer.getChannelData(1);
    var n = dataL.length;
    var sr = ctx.sampleRate;
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.5, ctx.currentTime);
    master.connect(ctx.destination);
    var pos = 0;
    var rate = 1;
    var motor = 1;
    var scratching = false;
    var tracking = false;
    var held = false;
    var shot = null;
    var holdTimer = 0;
    var proc = ctx.createScriptProcessor(1024, 0, 2);
    var nodes = { osc: null, src: null, proc: proc, amp: master, ctx: ctx, extra: [], raf: 0, unbind: null };
    chargeNodes = nodes;
    function norm(p){
      return ((p % n) + n) % n;
    }
    proc.onaudioprocess = function(e){
      if (!chargeWanted || chargeNodes !== nodes) return;
      var L = e.outputBuffer.getChannelData(0);
      var R = e.outputBuffer.getChannelData(1);
      var follow = motor === 0 ? 8 : 2.2;
      var ease = 1 - Math.exp(-follow / sr);
      var count = L.length;
      for (var i = 0; i < count; i++){
        if (!scratching) rate += (motor - rate) * ease;
        var step = Math.max(-3.2, Math.min(3.2, rate));
        var span = shot ? shot.span : 0;
        if (shot && !scratching){
          if (step >= 0 && pos >= shot.from + span){
            shot.laps += 1;
            if (shot.laps >= 2) shot = null;
            else pos = shot.from;
          } else if (step < 0 && pos < shot.from){
            shot.laps += 1;
            if (shot.laps >= 2) shot = null;
            else pos = shot.from + span - 1;
          }
        }
        var hear = Math.abs(step) < 0.035 ? 0 : 1;
        var p = norm(pos);
        var i0 = Math.floor(p) % n;
        var i1 = (i0 + 1) % n;
        var frac = p - Math.floor(p);
        L[i] = (dataL[i0] * (1 - frac) + dataL[i1] * frac) * hear;
        R[i] = (dataR[i0] * (1 - frac) + dataR[i1] * frac) * hear;
        pos += step;
      }
    };
    proc.connect(master);
    function spin(){
      if (!chargeWanted || chargeNodes !== nodes) return;
      var seal = document.querySelector(".gachaVeil .seal");
      if (seal){
        var deg = norm(pos) / n * 360;
        seal.querySelectorAll(".platter, .sealRing, .sparks").forEach(function(el){
          el.style.transform = "rotate(" + deg + "deg)";
        });
        seal.classList.toggle("short", !!shot);
      }
      nodes.raf = requestAnimationFrame(spin);
    }
    function fireShot(){
      var beat = n / 4;
      var from = Math.floor(norm(pos) / beat) * beat;
      pos = from;
      shot = { from: from, span: beat, laps: 0 };
      motor = 1;
      rate = 1;
    }
    function bind(){
      var seal = document.querySelector(".gachaVeil .seal");
      if (!seal || !chargeWanted || chargeNodes !== nodes){
        if (chargeWanted && chargeNodes === nodes) requestAnimationFrame(bind);
        return;
      }
      seal.classList.add("decking");
      var lastA = 0;
      var lastT = 0;
      var moved = 0;
      function point(e){
        var r = seal.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      }
      function wrap(d){
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      }
      function down(e){
        if (e.target && e.target.closest && e.target.closest(".manaWell")) return;
        tracking = true;
        scratching = false;
        held = false;
        lastA = point(e);
        lastT = performance.now();
        moved = 0;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(function(){
          if (!tracking || moved >= 0.18) return;
          held = true;
          scratching = false;
          shot = null;
          motor = 0;
        }, 460);
        try { seal.setPointerCapture(e.pointerId); } catch (err) {}
      }
      function move(e){
        if (!tracking) return;
        var a = point(e);
        var now = performance.now();
        var dt = Math.max(0.016, (now - lastT) / 1000);
        var d = wrap(a - lastA);
        moved += Math.abs(d);
        if (moved >= 0.18){
          scratching = true;
          clearTimeout(holdTimer);
          shot = null;
          rate = d / dt / (Math.PI * 2) * (n / sr);
        }
        lastA = a;
        lastT = now;
      }
      function up(){
        if (!tracking) return;
        tracking = false;
        scratching = false;
        clearTimeout(holdTimer);
        if (held){
          motor = 0;
          return;
        }
        if (moved < 0.18){
          fireShot();
          return;
        }
        motor = 1;
      }
      seal.addEventListener("pointerdown", down);
      seal.addEventListener("pointermove", move);
      seal.addEventListener("pointerup", up);
      seal.addEventListener("pointercancel", up);
      nodes.unbind = function(){
        clearTimeout(holdTimer);
        seal.classList.remove("decking");
        seal.classList.remove("short");
        seal.querySelectorAll(".platter, .sealRing, .sparks").forEach(function(el){
          el.style.transform = "";
        });
        seal.removeEventListener("pointerdown", down);
        seal.removeEventListener("pointermove", move);
        seal.removeEventListener("pointerup", up);
        seal.removeEventListener("pointercancel", up);
      };
    }
    bind();
    nodes.raf = requestAnimationFrame(spin);
  });
}

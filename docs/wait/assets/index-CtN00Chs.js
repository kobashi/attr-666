(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var e={size:256,finger:.075,coast:.45,coastTime:.5,gather:.06,weight:.2},t=e.finger*2.2,n=12,r=64,i=`#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`,a=`#version 300 es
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
`,o=a+`
uniform sampler2D uPsi; uniform int uTurn;
float color(vec2 p){ return textureLod(uTex, wetPoint(p), 3.).r; }
float at(ivec2 q){ return texelFetch(uPsi, clamp(q, ivec2(0), ivec2(63)), 0).r; }
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy);
  float old = at(q);
  if(inside(vUv) <= 0.){ o = vec4(0.,0.,0.,1.); return; }
  if(((q.x + q.y) & 1) != uTurn){ o = vec4(old,0.,0.,1.); return; }
  const float h = 1./${r}.;
  float push = (color(vUv+vec2(h,0)) - color(vUv-vec2(h,0))) * 0.5 * h;
  float next = 0.25*(at(q+ivec2(1,0)) + at(q-ivec2(1,0)) + at(q+ivec2(0,1)) + at(q-ivec2(0,1)) + push);
  o = vec4(mix(old, next, 1.8), 0., 0., 1.);
}`,s=a+`
uniform vec4 uStroke[${n}]; uniform int uCount; uniform float uFinger; uniform float uStretch;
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
  const float k = 1./${r}.;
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
}`,c=a+`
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
}`,l=a+`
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
}`,u=`#version 300 es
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
}`;function d(){let e=window.AudioContext||window.webkitAudioContext;if(!e)return null;try{return{ctx:new e}}catch{return null}}function f(e){e?.ctx.close().catch(()=>{})}function p(e,t){let n=1/(220*2**(e.length*1.45)),r=1-e.violet,i=Math.min(1,Math.max(0,(r-.5)*1.7+.5)),a=i*i*(3-2*i),o=1-a,s=14+e.fold*4,c=1400+a*3800;return{period:n,cut:1500+a*(800+e.fold*2600),center:c,colorQ:.7+o*.8,colorRate:.5+a*6.2,colorDepth:c*(.12+o*.18),bodyHz:520+a*2e3,bodyQ:.9+a*2.2,bodyGain:5+o*3,bodyRate:.45+o*2.4,bodyDepth:2+o*3,vibRate:s+(.5-s)*t,vibDepth:n*e.aim*.16,pick:.26+a*.2+e.fold*.12}}function m(e,t,n,r){e.setValueAtTime(t[0],n),e.linearRampToValueAtTime(t[1],n+r*.5),e.linearRampToValueAtTime(t[2],n+r)}function h(e,t,n,r){m(e,[t[2],t[1],t[0]],n,r)}function g(e,t,n){let r=e.currentTime,i=(t[0].fold+t[1].fold+t[2].fold)/3,a=n<=.03?0:Math.min(1,Math.log(n/.03)/Math.log(10/.03)),o=(.28+(2.8-.28)*a)*(1-i*.12),s=Math.min(1,Math.max(0,(o-.28)/(2.8-.28))),c=t.map(e=>p(e,s)),l=c[0].period,u=Math.max(8,Math.floor(e.sampleRate*l)),d=e.createBuffer(1,u,e.sampleRate),f=d.getChannelData(0);for(let e=0;e<u;e++){let n=e/u;f[e]=(Math.random()*2-1)*(1-n*.35)*(.7+t[0].fold*.5)}let g=e.createBufferSource(),_=e.createDelay(.05),v=e.createBiquadFilter(),y=e.createGain(),b=e.createGain(),x=e.createGain(),S=e.createOscillator(),C=e.createGain(),w=e.createBiquadFilter(),T=e.createOscillator(),E=e.createGain(),D=e.createBiquadFilter(),O=e.createOscillator(),k=e.createGain(),A=Math.min(.972,.86+a*.11),j=e=>c.map(e);g.buffer=d,v.type=`lowpass`,v.Q.value=.4,w.type=`lowpass`,D.type=`peaking`,S.type=`sine`,T.type=`sine`,O.type=`sine`,m(_.delayTime,j(e=>e.period),r,o),m(v.frequency,j(e=>e.cut),r,o),y.gain.setValueAtTime(A,r),y.gain.setValueAtTime(A,r+o*.62),y.gain.exponentialRampToValueAtTime(.001,r+o),b.gain.setValueAtTime(c[0].pick,r),b.gain.exponentialRampToValueAtTime(1e-4,r+.035),x.gain.setValueAtTime(1e-4,r),x.gain.exponentialRampToValueAtTime(.5,r+.004),x.gain.exponentialRampToValueAtTime(1e-4,r+o),h(S.frequency,j(e=>e.vibRate),r,o),h(C.gain,j(e=>e.vibDepth),r,o),m(w.frequency,j(e=>e.center),r,o),m(w.Q,j(e=>e.colorQ),r,o),h(T.frequency,j(e=>e.colorRate),r,o),h(E.gain,j(e=>e.colorDepth),r,o),m(D.frequency,j(e=>e.bodyHz),r,o),m(D.Q,j(e=>e.bodyQ),r,o),m(D.gain,j(e=>e.bodyGain),r,o),h(O.frequency,j(e=>e.bodyRate),r,o),h(k.gain,j(e=>e.bodyDepth),r,o),g.connect(_),g.connect(b),_.connect(v),v.connect(y),y.connect(_),_.connect(w),b.connect(w),w.connect(D),D.connect(x),x.connect(e.destination),S.connect(C),C.connect(_.delayTime),T.connect(E),E.connect(w.frequency),O.connect(k),k.connect(D.gain),g.start(r),S.start(r),T.start(r),O.start(r),g.stop(r+l*3),S.stop(r+o+.05),T.stop(r+o+.05),O.stop(r+o+.05)}function _(e){let t=e.getContext(`webgl2`,{alpha:!0,antialias:!1,depth:!1,premultipliedAlpha:!1});return t&&(t.getExtension(`EXT_color_buffer_float`)||t.getExtension(`EXT_color_buffer_half_float`))?t:null}function v(e,t){let n=e.createProgram();for(let[r,a]of[[e.VERTEX_SHADER,i],[e.FRAGMENT_SHADER,t]]){let t=e.createShader(r);e.shaderSource(t,a),e.compileShader(t),e.getShaderParameter(t,e.COMPILE_STATUS)||console.error(`mana-stir`,e.getShaderInfoLog(t)),e.attachShader(n,t),e.deleteShader(t)}if(e.bindAttribLocation(n,0,`aPos`),e.linkProgram(n),!e.getProgramParameter(n,e.LINK_STATUS))return console.error(`mana-stir`,e.getProgramInfoLog(n)),null;let r=new Map;return{prog:n,loc:t=>(r.has(t)||r.set(t,e.getUniformLocation(n,t)),r.get(t))}}function y(e){let t=0;for(let n=1;n<e.length;n++)t+=Math.hypot(e[n].x-e[n-1].x,e[n].y-e[n-1].y);return t}function b(e,t){if(e.length<=1)return e.slice(0,1);let n=[0];for(let t=1;t<e.length;t++)n.push(n[t-1]+Math.hypot(e[t].x-e[t-1].x,e[t].y-e[t-1].y));let r=n[n.length-1]??0;if(r<1e-4)return[e[e.length-1]];let i=Math.min(t,Math.max(2,Math.ceil(r/.01))),a=[];for(let t=0;t<i;t++){let o=r*t/(i-1),s=1;for(;s<n.length-1&&n[s]<o;)s+=1;let c=Math.max(1e-6,n[s]-n[s-1]),l=(o-n[s-1])/c,u=e[s-1],d=e[s];a.push({x:u.x+(d.x-u.x)*l,y:u.y+(d.y-u.y)*l})}return a}function x(n,i){let a=_(n);if(!a)return null;let p=v(a,o),m=v(a,s),h=v(a,c),x=v(a,l),S=v(a,u);if(!p||!m||!h||!x)return a.getExtension(`WEBGL_lose_context`)?.loseContext(),null;let C=e.size,w=a.createBuffer();a.bindBuffer(a.ARRAY_BUFFER,w),a.bufferData(a.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),a.STATIC_DRAW),a.enableVertexAttribArray(0),a.vertexAttribPointer(0,2,a.FLOAT,!1,0,0);let T=new Float32Array(C*C*4);for(let e=0;e<C;e++)for(let t=0;t<C;t++){let n=t-C/2+Math.sin(e/C*6)*C*.04;T[(e*C+t)*4]=1/(1+Math.exp(-n/1.2))}let E=Math.floor(Math.log2(C))+1,D=[0,1].map(()=>{let e=a.createTexture();a.bindTexture(a.TEXTURE_2D,e),a.texStorage2D(a.TEXTURE_2D,E,a.RGBA16F,C,C),a.texSubImage2D(a.TEXTURE_2D,0,0,0,C,C,a.RGBA,a.FLOAT,T),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MIN_FILTER,a.LINEAR_MIPMAP_NEAREST),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MAG_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE),a.generateMipmap(a.TEXTURE_2D);let t=a.createFramebuffer();return a.bindFramebuffer(a.FRAMEBUFFER,t),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,e,0),{t:e,f:t}});if(a.bindFramebuffer(a.FRAMEBUFFER,D[0].f),a.checkFramebufferStatus(a.FRAMEBUFFER)!==a.FRAMEBUFFER_COMPLETE)return a.getExtension(`WEBGL_lose_context`)?.loseContext(),null;let O=[0,1].map(()=>{let e=a.createTexture();a.bindTexture(a.TEXTURE_2D,e),a.texStorage2D(a.TEXTURE_2D,1,a.RGBA16F,r,r),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MIN_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MAG_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE);let t=a.createFramebuffer();return a.bindFramebuffer(a.FRAMEBUFFER,t),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,e,0),a.clearColor(0,0,0,1),a.clear(a.COLOR_BUFFER_BIT),{t:e,f:t}}),k=S?(()=>{let e=a.createTexture();a.bindTexture(a.TEXTURE_2D,e),a.texStorage2D(a.TEXTURE_2D,1,a.RGBA8,1,2);let t=a.createFramebuffer();return a.bindFramebuffer(a.FRAMEBUFFER,t),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,e,0),{t:e,f:t,pix:new Uint8Array(8)}})():null,A=0,j=0,M=new Map,N=[],P=e=>{let t=F.getBoundingClientRect();return{x:(e.clientX-t.left)/Math.max(t.width,1),y:1-(e.clientY-t.top)/Math.max(t.height,1)}},F=n.parentElement??n,I=document.createElement(`canvas`);I.className=`manaEar`,I.setAttribute(`aria-hidden`,`true`),F.appendChild(I);let L=I.getContext(`2d`),R=!1,z=[],B=null,V=e=>{if(e.button!==0&&e.pointerType===`mouse`)return;e.cancelable&&e.preventDefault();let t=P(e);M.set(e.pointerId,{...t,path:[],trail:[t],vx:0,vy:0,since:0}),z=[],B&&clearTimeout(B.timer),B={id:e.pointerId,x:t.x,y:t.y,moved:0,toggled:!1,timer:window.setTimeout(()=>{!B||B.id!==e.pointerId||B.moved>.05||(R=!R,B.toggled=!0,F.classList.toggle(`ear`,R),R||(z=[]))},520)},ne();try{F.setPointerCapture(e.pointerId)}catch{}},H=e=>{let t=M.get(e.pointerId);if(!t)return;e.cancelable&&e.preventDefault();let n=P(e);B&&B.id===e.pointerId&&(B.moved=Math.max(B.moved,Math.hypot(n.x-B.x,n.y-B.y)),B.moved>.05&&clearTimeout(B.timer)),t.path.push(n);let r=t.trail[t.trail.length-1];(!r||Math.hypot(n.x-r.x,n.y-r.y)>.006)&&(t.trail.push(n),t.trail.length>400&&t.trail.splice(0,t.trail.length-400))},U=e=>{let t=M.get(e.pointerId);if(!t)return;let n=t.trail.slice(),r=t.path.at(-1),i=n[n.length-1];r&&(!i||Math.hypot(r.x-i.x,r.y-i.y)>.004)&&n.push(r);let a=n.length?n:[{x:t.x,y:t.y}],o=B?.id===e.pointerId&&B.toggled&&y(a)<.05;B?.id===e.pointerId&&(clearTimeout(B.timer),B=null),M.delete(e.pointerId),R&&(z=a),o||(ne(),ie(b(a,48),y(a)))};F.style.touchAction=`none`,F.addEventListener(`pointerdown`,V),F.addEventListener(`pointermove`,H),F.addEventListener(`pointerup`,U),F.addEventListener(`pointercancel`,U),window.addEventListener(`pointermove`,H),window.addEventListener(`pointerup`,U),window.addEventListener(`pointercancel`,U);function W(e,t,n){a.useProgram(e.prog),a.bindFramebuffer(a.FRAMEBUFFER,D[1-A].f),a.viewport(0,0,C,C),a.bindTexture(a.TEXTURE_2D,D[A].t),a.uniform1f(e.loc(`uLevel`),t),n(),a.drawArrays(a.TRIANGLE_STRIP,0,4),A=1-A}function ee(e){a.useProgram(p.prog),a.viewport(0,0,r,r),a.uniform1i(p.loc(`uPsi`),1),a.uniform1f(p.loc(`uLevel`),e),a.bindTexture(a.TEXTURE_2D,D[A].t),a.activeTexture(a.TEXTURE1);for(let e=0;e<24;e++)a.bindFramebuffer(a.FRAMEBUFFER,O[1-j].f),a.bindTexture(a.TEXTURE_2D,O[j].t),a.uniform1i(p.loc(`uTurn`),e&1),a.drawArrays(a.TRIANGLE_STRIP,0,4),j=1-j;a.bindTexture(a.TEXTURE_2D,O[j].t),a.activeTexture(a.TEXTURE0)}let G=new Float32Array(48),K=performance.now(),te=K,q=.5,J=.5,Y=0,X=0,Z=0,Q=null;function ne(){Q||=d(),Q&&Q.ctx.state!==`running`&&Q.ctx.resume().catch(()=>{})}let $=new Float32Array(96);function re(e,n){if(!S||!k)return!1;let r=Math.min(48,Math.max(1,n.length));$.fill(0);for(let e=0;e<r;e++)$[e*2]=n[e].x,$[e*2+1]=n[e].y;return a.useProgram(S.prog),a.bindFramebuffer(a.FRAMEBUFFER,k.f),a.viewport(0,0,1,2),a.activeTexture(a.TEXTURE0),a.bindTexture(a.TEXTURE_2D,D[A].t),a.uniform1i(S.loc(`uTex`),0),a.uniform1f(S.loc(`uLevel`),e),a.uniform2fv(S.loc(`uPath[0]`),$),a.uniform1i(S.loc(`uCount`),r),a.uniform1f(S.loc(`uRadius`),t),a.drawArrays(a.TRIANGLE_STRIP,0,4),a.readPixels(0,0,1,2,a.RGBA,a.UNSIGNED_BYTE,k.pix),!0}function ie(e,t){if(!Q)return;let n={length:.4,fold:.35,aim:.5,violet:.5},r=e.length,i=(r<6?[e,e,e]:[e.slice(0,Math.floor(r/3)),e.slice(Math.floor(r/3),Math.floor(2*r/3)),e.slice(Math.floor(2*r/3))]).map(t=>{try{let n=t.length>=2?t:[t[0]??e[0]??{x:.5,y:.5},t[0]??e[0]??{x:.5,y:.5}];if(re(q,n)&&k&&k.pix[3]>0)return{length:k.pix[0]/255,fold:k.pix[1]/255,aim:k.pix[2]/255,violet:k.pix[4]/255}}catch{}return n});g(Q.ctx,i,t)}function ae(e){if(!L)return;let r=Math.max(2,n.clientWidth),i=Math.max(2,n.clientHeight),a=Math.min(window.devicePixelRatio||1,2),o=Math.round(r*a),s=Math.round(i*a);if((I.width!==o||I.height!==s)&&(I.width=o,I.height=s),L.setTransform(a,0,0,a,0,0),L.clearRect(0,0,r,i),!R)return;let c=[];for(let e of M.values())e.trail.length&&c.push(e.trail);!c.length&&z.length&&c.push(z);let l=t*2*Math.min(r,i),u=.62+.38*Math.sin(e/280);L.save(),L.beginPath(),L.arc(r/2,i/2,Math.min(r,i)*.5,0,Math.PI*2),L.clip();let d=(1-Math.min(1,q))*i;L.beginPath(),L.rect(0,d,r,i-d),L.clip(),L.lineCap=`round`,L.lineJoin=`round`;for(let e of c){let t=()=>{let t=e[0];L.beginPath(),L.arc(t.x*r,(1-t.y)*i,l/2,0,Math.PI*2),L.fill()},n=()=>{L.beginPath(),e.forEach((e,t)=>{let n=e.x*r,a=(1-e.y)*i;t===0?L.moveTo(n,a):L.lineTo(n,a)}),L.stroke()};L.fillStyle=`rgba(255, 236, 186, ${.22*u})`,L.strokeStyle=`rgba(255, 236, 186, ${.22*u})`,L.lineWidth=l,e.length<2?t():n(),e.length>1&&(L.strokeStyle=`rgba(255, 250, 230, ${.85*u})`,L.lineWidth=Math.max(1.5,r*.012),n())}L.restore()}function oe(t){if(Y=requestAnimationFrame(oe),!a.isContextLost()){try{let r=Math.min(.033,Math.max(.001,(t-te)/1e3));te=t;let o=i.isFull(),s=o?1.02:.5+Math.min(1,Math.max(0,i.levelOf()))*.5;q+=(s-q)*(1-Math.exp(-r*(o?2:7)));let c=[];for(let t of M.values()){let n=t.path.at(-1),i=n?n.x-t.x:0,a=n?n.y-t.y:0,o=1-Math.exp(-r*25);if(t.vx+=(i/r-t.vx)*o,t.vy+=(a/r-t.vy)*o,n&&(i||a)&&c.push({x:t.x,y:t.y,dx:i,dy:a}),t.since+=r,t.since>.07&&Math.hypot(t.vx,t.vy)>.15){let r=Math.min(1,1.5/Math.hypot(t.vx,t.vy))*e.coast;N.push({x:n?.x??t.x,y:n?.y??t.y,vx:t.vx*r,vy:t.vy*r}),t.since=0}n&&(t.x=n.x,t.y=n.y),t.path.length=0}N=N.filter(e=>Math.hypot(e.vx,e.vy)>.01).slice(-8);let l=Math.max(0,...c.map(e=>Math.hypot(e.dx,e.dy)),...N.map(e=>Math.hypot(e.vx,e.vy)*r)),u=Math.min(8,Math.max(1,Math.ceil(l/.025)));a.disable(a.BLEND),a.activeTexture(a.TEXTURE0),ee(J);for(let t=0;t<u;t++){let n=0;for(let e of c.slice(0,4))G.set([e.x+e.dx*(t+.5)/u,e.y+e.dy*(t+.5)/u,e.dx/u,e.dy/u],4*n++);for(let e of N){let t=r/u;G.set([e.x,e.y,e.vx*t,e.vy*t],4*n++),e.x+=e.vx*t,e.y+=e.vy*t}let i=t===0?J/q:1;W(m,q,()=>{a.uniform4fv(m.loc(`uStroke[0]`),G),a.uniform1i(m.loc(`uCount`),n),a.uniform1f(m.loc(`uFinger`),e.finger),a.uniform1f(m.loc(`uStretch`),i),a.uniform1i(m.loc(`uPsi`),1),a.uniform1f(m.loc(`uLift`),e.weight*r/u)});for(let t=0;t<(u>2?1:2);t++)W(h,q,()=>{a.uniform1f(h.loc(`uGather`),e.gather),a.uniform1f(h.loc(`uShare`),.5)})}J=q;let d=0,f=0;for(let e of c)e.y>q-.16&&(d+=Math.hypot(e.dx,e.dy),f+=e.dx);for(let e of N)e.y>q-.18&&(d+=Math.hypot(e.vx,e.vy)*r,f+=e.vx*r);let p=Math.exp(-r*1.4);X=Math.min(.018,X*p+Math.min(.012,d*.45)),Z=Math.max(-.03,Math.min(.03,Z*Math.exp(-r*.9)+Math.max(-.02,Math.min(.02,f))));let g=Math.exp(-r/e.coastTime);for(let e of N)e.vx*=g,e.vy*=g;a.bindTexture(a.TEXTURE_2D,D[A].t),a.generateMipmap(a.TEXTURE_2D);let _=Math.min(window.devicePixelRatio||1,2),v=Math.max(2,Math.round(n.clientWidth*_)),y=Math.max(2,Math.round(n.clientHeight*_));M.size===0&&(Math.abs(n.width-v)>2||Math.abs(n.height-y)>2)&&(n.width=v,n.height=y),a.useProgram(x.prog),a.bindFramebuffer(a.FRAMEBUFFER,null),a.viewport(0,0,v,y),a.uniform1f(x.loc(`uLevel`),q),a.uniform1f(x.loc(`uTime`),(t-K)/1e3),a.uniform1f(x.loc(`uFull`),+!!o),a.uniform1f(x.loc(`uWave`),X),a.uniform1f(x.loc(`uTilt`),Z),a.drawArrays(a.TRIANGLE_STRIP,0,4)}catch{}ae(t)}}return Y=requestAnimationFrame(oe),n.dataset.mana=`stir`,()=>{cancelAnimationFrame(Y),B&&clearTimeout(B.timer),F.classList.remove(`ear`),I.remove(),f(Q),F.removeEventListener(`pointerdown`,V),F.removeEventListener(`pointermove`,H),F.removeEventListener(`pointerup`,U),F.removeEventListener(`pointercancel`,U),window.removeEventListener(`pointermove`,H),window.removeEventListener(`pointerup`,U),window.removeEventListener(`pointercancel`,U);for(let e of[p,m,h,x,S])e&&a.deleteProgram(e.prog);for(let e of[...D,...O])a.deleteTexture(e.t),a.deleteFramebuffer(e.f);a.deleteBuffer(w),k&&(a.deleteTexture(k.t),a.deleteFramebuffer(k.f))}}var S=null;function C(e){try{if(S||=new(window.AudioContext||window.webkitAudioContext),S.state===`running`)e(S);else{var t=S.resume();t&&t.then?t.then(function(){e(S)}).catch(function(){}):e(S)}}catch{}}var w=!1,T=null,E=0;function D(){if(E&&=(clearTimeout(E),0),T){var e=T;T=null;try{e.raf&&cancelAnimationFrame(e.raf)}catch{}try{e.unbind&&e.unbind()}catch{}try{var t=e.ctx.currentTime;e.amp&&(e.amp.gain.cancelScheduledValues(t),e.amp.gain.setValueAtTime(.02,t),e.amp.gain.exponentialRampToValueAtTime(1e-4,t+.18));try{e.proc&&(e.proc.onaudioprocess=null,e.proc.disconnect())}catch{}[e.osc,e.src].concat(e.extra||[]).forEach(function(e){if(e&&e.stop)try{e.stop(t+.2)}catch{}})}catch{}}}function O(){w=!1,D()}function k(e,t){var n=e.sampleRate,r=60/(t?96:108),i=r*4,a=Math.floor(n*i),o=e.createBuffer(2,a,n),s=o.getChannelData(0);function c(e,t,r){for(var i=Math.max(0,Math.floor(e*n)),o=Math.min(a,i+Math.floor(r*n)),s=i;s<o;s++)t((s-i)/n,s)}function l(e){c(r*e,function(e,t){var n=118*Math.exp(-e*22)+42;s[t]+=Math.sin(2*Math.PI*n*e)*Math.exp(-e*8)*.82,s[t]+=(Math.random()*2-1)*Math.exp(-e*70)*.28},.22)}function u(e){c(r*e,function(e,t){var n=Math.random()*2-1,r=Math.sin(2*Math.PI*220*e)*Math.exp(-e*18);s[t]+=(n*.62+r)*Math.exp(-e*12)*.38},.12)}function d(e,t){c(r*e,function(e,n){s[n]+=(Math.random()*2-1)*Math.exp(-e*(t?14:55))*(t?.1:.07),s[n]+=Math.sin(2*Math.PI*1680*e)*Math.exp(-e*36)*.08},t?.09:.03)}function f(e){var n=t?[174.61,261.63]:[220,329.63];c(r*e,function(e,t){var r=Math.sin(2*Math.PI*n[0]*e)+Math.sin(2*Math.PI*(n[1]+2)*e);s[t]+=r*.5*Math.exp(-e*11)*.34},.18)}l(0),l(2),u(1),u(3),d(.5,!1),d(1.5,!1),d(2.5,!1),d(3.5,!0),f(0),f(2.75);for(var p=0;p<a;p++)s[p]+=(Math.random()*2-1)*.01;for(var m=0,h=0;h<a;h++)m=Math.max(m,Math.abs(s[h]));for(var g=m>.9?.88/m:1,_=o.getChannelData(1),v=0;v<a;v++)s[v]*=g,_[v]=s[v];return{buffer:o,bar:i,dur:o.duration}}function A(e){D(),w=!0,C(function(t){if(!w)return;var n=k(t,e),r=n.buffer.getChannelData(0),i=n.buffer.getChannelData(1),a=r.length,o=t.sampleRate,s=t.createGain();s.gain.setValueAtTime(.5,t.currentTime),s.connect(t.destination);var c=0,l=1,u=1,d=!1,f=!1,p=!1,m=null,h=0,g=t.createScriptProcessor(1024,0,2),_={osc:null,src:null,proc:g,amp:s,ctx:t,extra:[],raf:0,unbind:null};T=_;function v(e){return(e%a+a)%a}g.onaudioprocess=function(e){if(w&&T===_)for(var t=e.outputBuffer.getChannelData(0),n=e.outputBuffer.getChannelData(1),s=1-Math.exp(-(u===0?8:2.2)/o),f=t.length,p=0;p<f;p++){d||(l+=(u-l)*s);var h=Math.max(-3.2,Math.min(3.2,l)),g=m?m.span:0;m&&!d&&(h>=0&&c>=m.from+g?(m.laps+=1,m.laps>=2?m=null:c=m.from):h<0&&c<m.from&&(m.laps+=1,m.laps>=2?m=null:c=m.from+g-1));var y=Math.abs(h)<.035?0:1,b=v(c),x=Math.floor(b)%a,S=(x+1)%a,C=b-Math.floor(b);t[p]=(r[x]*(1-C)+r[S]*C)*y,n[p]=(i[x]*(1-C)+i[S]*C)*y,c+=h}},g.connect(s);function y(){if(w&&T===_){var e=document.querySelector(`.gachaVeil .seal`);if(e){var t=v(c)/a*360;e.querySelectorAll(`.platter, .sealRing, .sparks`).forEach(function(e){e.style.transform=`rotate(`+t+`deg)`}),e.classList.toggle(`short`,!!m)}_.raf=requestAnimationFrame(y)}}function b(){var e=a/4,t=Math.floor(v(c)/e)*e;c=t,m={from:t,span:e,laps:0},u=1,l=1}function x(){var e=document.querySelector(`.gachaVeil .seal`);if(!e||!w||T!==_){w&&T===_&&requestAnimationFrame(x);return}e.classList.add(`decking`);var t=0,n=0,r=0;function i(t){var n=e.getBoundingClientRect();return Math.atan2(t.clientY-(n.top+n.height/2),t.clientX-(n.left+n.width/2))}function s(e){for(;e>Math.PI;)e-=Math.PI*2;for(;e<-Math.PI;)e+=Math.PI*2;return e}function c(a){if(!(a.target&&a.target.closest&&a.target.closest(`.manaWell`))){f=!0,d=!1,p=!1,t=i(a),n=performance.now(),r=0,clearTimeout(h),h=setTimeout(function(){!f||r>=.18||(p=!0,d=!1,m=null,u=0)},460);try{e.setPointerCapture(a.pointerId)}catch{}}}function g(e){if(f){var c=i(e),u=performance.now(),p=Math.max(.016,(u-n)/1e3),g=s(c-t);r+=Math.abs(g),r>=.18&&(d=!0,clearTimeout(h),m=null,l=g/p/(Math.PI*2)*(a/o)),t=c,n=u}}function v(){f&&(f=!1,d=!1,clearTimeout(h),p?u=0:r<.18?b():u=1)}e.addEventListener(`pointerdown`,c),e.addEventListener(`pointermove`,g),e.addEventListener(`pointerup`,v),e.addEventListener(`pointercancel`,v),_.unbind=function(){clearTimeout(h),e.classList.remove(`decking`),e.classList.remove(`short`),e.querySelectorAll(`.platter, .sealRing, .sparks`).forEach(function(e){e.style.transform=``}),e.removeEventListener(`pointerdown`,c),e.removeEventListener(`pointermove`,g),e.removeEventListener(`pointerup`,v),e.removeEventListener(`pointercancel`,v)}}x(),_.raf=requestAnimationFrame(y)})}var j=document.querySelector(`.gachaVeil`),M=document.querySelector(`.manaWell`),N=document.querySelector(`.gachaVeil p`),P=document.querySelector(`canvas`),F=document.querySelector(`#again`),I=2e4,L=.06,R=!1,z=performance.now(),B=!1;x(P,{isFull:()=>R,levelOf:()=>L});function V(){B||(B=!0,A(!0))}function H(){z=performance.now(),R=!1,L=.06,O(),B=!1,V()}function U(e){let t=Math.min(1,(e-z)/I);L=.06+t*.94,R=t>=1,M.style.setProperty(`--pour`,String(R?1:L)),j.classList.toggle(`full`,R),N.textContent=R?`完了`:`マナを集めています`,requestAnimationFrame(U)}window.addEventListener(`pointerdown`,V),F.addEventListener(`pointerdown`,e=>{e.stopPropagation(),H()}),requestAnimationFrame(U);
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('outward.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('outward.' + k, JSON.stringify(v)); } catch {} } };
const still = matchMedia('(prefers-reduced-motion:reduce)');
const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// English lives in data.js and index.html, European Portuguese in data.pt.js. T() picks for one-off phrases.
let lang = store.get('lang') || (/^pt/i.test(navigator.language) ? 'pt' : 'en');
const T = (en, pt) => lang === 'pt' ? pt : en;
const stopIn = s => lang === 'pt' ? { ...s, full: '', ...PT.stops[s.id] } : s;
const factIn = f => lang === 'pt' ? [PT.cats[f[0]], ...PT.facts[FACTS.indexOf(f)]] : f;
const photoIn = p => lang === 'pt' ? { ...p, ...PT.photos[p.img] } : p;
let view = 'journey', cur = 0, W = 1, H = 1, D = 1, dirty = 1;

/* ---------- dates: everything is worked out from today ---------- */
const DAY = 864e5, MONTHS = { en: 'January February March April May June July August September October November December'.split(' '), pt: 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ') };
const mon = i => MONTHS[lang][i], monthYear = d => T(`${mon(d.getMonth())} ${d.getFullYear()}`, `${mon(d.getMonth())} de ${d.getFullYear()}`);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const nice = s => { const d = parse(s); return `${d.getDate()}${T(' ', ' de ')}${monthYear(d)}`; };
const fill = s => s.replace(/\{(\w+):?([^}]*)\}/g, (_, k, v) => {
  const now = new Date();
  if (k === 'orbit') return Math.max(1, Math.round((now - new Date(now.getFullYear(), 0, 1)) / DAY * 2.573));
  if (k === 'monthAgo') { const d = new Date(now - v * 365.25 * DAY); return monthYear(d); }
  if (k === 'yearAgo') return now.getFullYear() - v;
  if (k === 'since') return Math.floor((now - parse(v)) / DAY / 365.2425);
  if (k === 'voyager') return Math.round(25.9 + (now - parse('2026-11-18')) / 36e5 * 61155e-9);
  return '';
});

/* ---------- sky: stars that stream past as you scroll ---------- */
const sky = $('sky'), g = sky.getContext('2d');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stars = Array.from({ length: 420 }, () => ({ x: rnd() * 2 - 1, y: rnd() * 2 - 1, z: rnd() * .9 + .1, c: ['#fff', '#fff', '#ffe2bd', '#cfe0ff'][rnd() * 4 | 0] }));
function drawSky(v, lit = 1) {
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const S = Math.max(W, H) * .3;
  for (const p of stars) {
    p.z -= v * .02; if (p.z < .1) p.z += .9; else if (p.z > 1) p.z -= .9;
    const x = W / 2 + p.x / p.z * S, y = H / 2 + p.y / p.z * S; if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
    const r = .5 + (1 - p.z) * .9; g.globalAlpha = (.25 + (1 - p.z) * .6) * lit; g.fillStyle = g.strokeStyle = p.c;
    if (Math.abs(v) > .03) { const q = p.z + v * .09; g.lineWidth = r * 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(W / 2 + p.x / q * S, H / 2 + p.y / q * S); g.stroke(); }
    else { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  }
}

/* ---------- GPU: one quad per globe in sight ---------- */
const glc = $('gl'), gl = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
const FS = `precision highp float;
uniform vec2 c,span;uniform float wide;uniform float gain,R,T,tilt,spin,tip,rings,px,fade;uniform int kind;uniform vec3 air,glow;uniform sampler2D tex,ring;
const float PI=3.14159265;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 body(vec3 q){float ct=cos(tilt),st=sin(tilt),cx=cos(tip),sx=sin(tip);q=vec3(q.x,q.y*cx-q.z*sx,q.y*sx+q.z*cx);return vec3(q.x*ct+q.y*st,-q.x*st+q.y*ct,q.z);}
void main(){
 vec2 p=(gl_FragCoord.xy-c)/R;float r=length(p);vec3 L=normalize(vec3(-.6,.4,.95));vec4 o=vec4(0);
 if(kind==3){vec2 q=gl_FragCoord.xy/R;float a=fbm(q*1.4+T*.03),b=fbm(q*2.6+a*2.2-T*.02);vec3 k=mix(vec3(.46,.1,.02),vec3(1.,.55,.18),b);k=mix(k,vec3(1.,.86,.58),smoothstep(.55,.85,b+a*.25));float v=(gl_FragCoord.y-span.x)/span.y;float m=smoothstep(0.,.22,v)*smoothstep(1.,.8,v);m*=wide>0.?mix(.1,1.,smoothstep(.3,.75,gl_FragCoord.x/wide)):smoothstep(.6,.86,v);o=vec4(k,1.)*m;}
 else if(kind==2){float a=atan(p.y,p.x);float w=fbm(p*3.2+vec2(T*.12,-T*.08));float d=abs(r-.72-w*.05+.025);
  float ringv=exp(-d*d*48.)+.25*exp(-d*3.4);float side=.42+.58*pow(.5+.5*cos(a+1.75),1.3);float v=ringv*side*(.82+.4*w);v*=smoothstep(.36,.6,r);
  vec3 k=mix(vec3(.45,.06,.01),vec3(1.,.5,.1),smoothstep(.1,.55,v));k=mix(k,vec3(1.,.9,.62),smoothstep(.55,1.05,v));float A=clamp(v*1.5,0.,1.);A=max(A,smoothstep(.62,.5,r));o=vec4(k*clamp(v*1.6,0.,1.),A);}
 else{
  float e=px*1.5;float cov=smoothstep(1.+e*.5,1.-e*.5,r);float z=sqrt(max(0.,1.-r*r));vec3 N=vec3(p,z);
  if(r<1.+e){vec3 b=body(N);float lon=atan(b.x,b.z)+spin,lat=asin(clamp(b.y,-1.,1.));vec3 t=texture2D(tex,vec2(lon/(2.*PI)+.5,.5-lat/PI)).rgb;
   if(kind==1){float g=t.r+.22*(fbm(vec2(lon*14.,lat*14.)+T*.05)-.5);vec3 k=mix(glow*vec3(.75,.35,.2),mix(glow,vec3(1.,.93,.72),.55),smoothstep(.25,.85,g));k*=mix(.62,1.08,pow(z,.45));o=vec4(k,1.)*cov;}
   else{float d=dot(N,L);float l=smoothstep(-.12,.95,d);vec3 k=t*gain*(.035+1.22*l);float f=pow(1.-z,2.6);k+=air*f*(.12+.95*smoothstep(-.25,.7,d));o=vec4(k,1.)*cov;}}
  if(kind==1&&r>=1.-e){float f=exp(-(r-1.)*3.2)*(.55+.35*fbm(p/r*3.+r*2.-T*.12));o+=vec4(glow*f,f*.55)*(1.-cov);}
  if(kind==0&&r>=1.-e&&dot(air,air)>.01){float f=exp(-(r-1.)*26.)*.6*smoothstep(-.35,.8,dot(normalize(vec3(p,.0)),L));o+=vec4(air*f,f*.4)*(1.-cov);}
  if(rings>.5){vec3 A=vec3(-sin(tilt),cos(tilt),0.);float cx=cos(tip),sx=sin(tip);A=vec3(A.x,A.y*cx,-A.y*sx);
   if(abs(A.z)<.02)A.z=.02;float zz=-(A.x*p.x+A.y*p.y)/A.z;vec3 q=vec3(p,zz);float s=length(q);float u=(s-1.24)/(2.27-1.24);
   if(u>0.&&u<1.&&(zz>z||r>1.)){vec4 k=texture2D(ring,vec2(u,.5));float al=k.a*.95;float back=dot(q,L);float sh=length(q-back*L);float dim=back<0.?mix(.12,1.,smoothstep(.97,1.03,sh)):1.;vec3 kc=k.rgb*1.25*dim;o=vec4(kc*al,al)+o*(1.-al);}}
 }
 gl_FragColor=o*fade;}`;
let P, U = {}, texs = {};
function initGL() {
  if (!gl) return;
  P = gl.createProgram();
  for (const [ty, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); gl.attachShader(P, s);
  }
  gl.linkProgram(P); gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'a'), 2, gl.FLOAT, false, 0, 0);
  for (const k of ['gain', 'span', 'wide', 'c', 'R', 'T', 'tilt', 'spin', 'tip', 'rings', 'px', 'fade', 'kind', 'air', 'glow', 'tex', 'ring']) U[k] = gl.getUniformLocation(P, k);
}
async function load(name, ext = 'jpg') {
  if (!gl || !name || texs[name]) return; texs[name] = { ok: 0 };
  try {
    const im = await createImageBitmap(await (await fetch(`img/${name}.${ext}`)).blob(), { premultiplyAlpha: 'none' });
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (ext === 'png') { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    texs[name] = { ok: 1, x, at: performance.now() }; dirty = 1;
  } catch (e) { delete texs[name]; console.error('image failed', name, e); }
}
const KIND = { globe: 0, star: 1, hole: 2, fog: 3 };
function drawGL(t, now) {
  if (!gl) return;
  gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const e of active) {
    const s = e.stop; if (!s || !(s.kind in KIND)) continue;
    if (s.tex && !texs[s.tex]?.ok) { load(s.tex); continue; } if (s.rings && !texs.rings?.ok) { load('rings', 'png'); continue; }
    const b = (s.kind === 'fog' ? e.layer : e.spot).getBoundingClientRect(), calm = still.matches, far = calm ? 1 : e.near, past = calm ? 0 : e.past;
    const x = W / 2 + (b.left + b.width / 2 - W / 2) * (.35 + .65 * far) + past * past * W * .45, y = H * .45 + (b.top + b.height / 2 - H * .45) * far - past * past * H * .12;
    const R = Math.min(b.width, b.height) / 2 * (s.scale || .92) * (.1 + .9 * far * far) * (1 + 1.9 * past * past) * (calm ? 1 : 1 + .09 * e.raw) * D, reach = s.kind === 'fog' ? 0 : R * (s.rings ? 2.4 : s.kind === 'globe' ? 1.25 : 2.6);
    const fade = Math.min(1, (now - (texs[s.tex]?.at || 0)) / 700) * e.alpha; if (fade < .004) continue;
    let x0 = 0, x1 = W * D, y0 = b.top * D, y1 = b.bottom * D;
    if (reach) { x0 = x * D - reach; x1 = x * D + reach; y0 = y * D - reach; y1 = y * D + reach; }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(glc.width, x1); y1 = Math.min(glc.height, y1); if (x1 <= x0 || y1 <= y0) continue;
    gl.scissor(x0, glc.height - y1, x1 - x0, y1 - y0);
    gl.uniform2f(U.c, x * D, glc.height - y * D); gl.uniform1f(U.R, s.kind === 'fog' ? Math.max(W, H) * D * .3 : R); gl.uniform1f(U.px, 1 / R); gl.uniform1f(U.fade, fade);
    gl.uniform2f(U.span, glc.height - b.bottom * D, b.height * D); gl.uniform1f(U.wide, W > 760 ? W * D : 0);
    gl.uniform1f(U.T, t); gl.uniform1f(U.tilt, -(s.tilt || 0) * Math.PI / 180); gl.uniform1f(U.spin, (s.spin || 0) + t * .05 + (calm ? 0 : e.raw * .55) - e.spin); gl.uniform1f(U.tip, (s.rings ? .3 : .12) + e.tip);
    gl.uniform1f(U.rings, s.rings || 0); gl.uniform1i(U.kind, KIND[s.kind]); gl.uniform3fv(U.air, s.air || [0, 0, 0]); gl.uniform3fv(U.glow, s.glow || [1, 1, 1]);
    gl.uniform1f(U.gain, s.gain || 1); gl.uniform1i(U.tex, 0); gl.uniform1i(U.ring, 1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texs.rings?.x || null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[s.tex]?.x || null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/* ---------- the endless road: stops, with a fact or a NASA picture between them ---------- */
const NOTE = {
  hole: ['Drawing based on the 2019 image, not a photograph.', 'Desenho baseado na imagem de 2019, não é uma fotografia.'], dot: ['Drawing, not a photograph.', 'Desenho, não é uma fotografia.'],
  fog: ['Drawing. The glow itself is real, but its light has stretched beyond what eyes can see.', 'Desenho. O brilho é real, mas a sua luz esticou-se para lá do que os olhos conseguem ver.'], map: ['Artist’s map: NASA/JPL-Caltech/R. Hurt.', 'Mapa artístico: NASA/JPL-Caltech/R. Hurt.']
};
const road = []; let active = [], unit = 1; let laps = 0, factBag = [];
const hex = h => [1, 3, 5].map(i => parseInt(h.length < 7 ? h[(i + 1) / 2].repeat(2) : h.slice(i, i + 2), 16));
// Each scene is a stretch of scroll with a layer that stays put; place() turns the scroll position into flight.
function add(cls, html, o) { const el = document.createElement('section'); el.className = 'scene'; el.innerHTML = `<div class="layer ${cls}">${html()}</div>`; $('road').append(el); const layer = el.firstChild; const e = { el, layer, spot: layer.querySelector('.spot'), spin: 0, tip: 0, html, ...o }; layer.scene = e; road.push(e); return e; }
function stopHTML(stop) {
  const s = stopIn(stop);
  const ph = PHOTOS.find(p => p.img === s.img?.replace('-wide', ''));
  const note = s.note ? s.note : NOTE[s.kind] ? T(...NOTE[s.kind]) : ph ? T('Photo: ', 'Foto: ') + ph.credit + '.' : s.kind === 'globe' && gl ? T('Drag the globe to turn it.', 'Arrasta o globo para o rodar.') : '';
  return `${s.kind === 'photo' ? '<div class="photo"></div>' : ''}<div class="spot">${s.kind === 'map' ? `<img alt=""><span class="here">${T('We are about here', 'Estamos mais ou menos aqui')}</span>` : s.kind === 'dot' ? `<i class="dot"></i><span class="sun">${T('The Sun', 'O Sol')}</span>` : ''}</div>
  <div class="card"><h2 tabindex="-1">${s.full || s.name}</h2><p class="time">${s.id === 'earth' ? s.time : T('Light takes ', 'A luz demora ') + s.time}</p><p class="dist">${fill(s.dist)}</p><h3>${s.title}</h3><div class="beats"><p class="b1">${s.text}</p><div class="b2">
  <dl>${s.figs.map(f => `<div><dt>${fill(f[0])}</dt><dd>${f[1]}</dd></div>`).join('')}</dl><p class="clock">${fill(s.clock)}</p><p class="note">${note}</p></div></div></div>`;
}
function lap() {
  STOPS.forEach((s, i) => {
    add('stop k-' + s.kind, () => stopHTML(s), { stop: s, i, lap: laps, bg: hex(s.bg) });
    if (i % 2 === 0) return;
    if (i % 4 === 1) { if (!factBag.length) factBag = shuffle(FACTS); const f = factBag.pop(); add('between', () => { const x = factIn(f); return `<div class="fact"><p>${x[0]}</p><h2>${x[1]}</h2><p>${x[2]}</p></div>`; }, { bg: hex('#07080b') }); }
    else add('between pic', () => `<div class="frame"></div><div class="words"><p>${T('From NASA’s archive', 'Do arquivo da NASA')}</p><h2>${T('Developing', 'A revelar')}</h2></div>`, { bg: hex('#07080b'), pic: 1 });
  });
  laps++; measure();
}
const two = matchMedia('(max-width:760px),(max-height:700px)');
function measure() {
  let top = 0; unit = Math.round(H * (two.matches ? .75 : 1));
  for (const e of road) { e.n = e.stop && two.matches ? 2 : 1; if (e.u !== unit * 10 + e.n) { e.u = unit * 10 + e.n; e.el.innerHTML = ''; e.el.append(e.layer, ...Array.from({ length: e.n }, () => { const s = document.createElement('i'); s.style.height = unit + 'px'; return s; })); } e.top = top; top += e.n * unit; }
}
// Fetch and decode what is coming while it is still far off, so nothing pops in or stalls the flight.
const ready = u => { const i = new Image(); i.src = u; return i.decode().then(() => i, () => i); };
function wake(e) {
  if (e.awake) return; e.awake = 1; const s = e.stop;
  if (s?.tex) load(s.tex); if (s?.rings) load('rings', 'png');
  if (s?.kind === 'photo') { const p = e.el.querySelector('.photo'); const u = `img/${s.img}.jpg`; ready(u).then(() => p.style.backgroundImage = `url(${u})`); p.style.backgroundPosition = s.pos?.[innerWidth <= 760 ? 1 : 0] || 'center'; }
  if (s?.kind === 'map') e.spot.querySelector('img').src = `img/${s.img}.jpg`;
  if (e.pic) (e.pick ??= randomPic()).then(inLang).then(async a => {
    await ready(a.big);
    e.el.querySelector('.frame').innerHTML = `<img alt="${esc(a.alt || a.title)}" src="${esc(a.big)}">`;
    e.el.querySelector('.words').innerHTML = `<p>${T('NASA’s picture for ', 'A imagem da NASA de ')}${nice(a.date)}</p><h2${a.en}>${esc(a.title)}</h2><p class="tale"${a.en}>${esc(short(a.text))}</p><p class="note">${esc(a.credit)}</p><a class="btn" href="#day-${a.date}">${T('Read the full story', 'Abrir esta imagem')}</a>`;
  }).catch(() => { e.el.querySelector('.words').innerHTML = `<p>${T('From NASA’s archive', 'Do arquivo da NASA')}</p><h2>${T('This picture did not load', 'Esta imagem não carregou')}</h2><p>${T('Keep scrolling. The next one may.', 'Continua a deslizar. A próxima talvez carregue.')}</p>`; });
}
const drawTrack = () => $('track').innerHTML = STOPS.map(stopIn).map((s, i) => `<button data-i="${i}" aria-label="${s.name}, ${s.time}"><span>${s.name}: ${s.time}</span></button>`).join('');
let here = null, lastY = 0, speed = 0, roadY = 0;
const glide = y => scrollTo({ top: y, behavior: still.matches ? 'auto' : 'smooth' });
function jump(d) { const stops = road.filter(e => e.stop), k = stops.indexOf(here) + d; if (stops[k]) glide(stops[k].top); }
$('track').onclick = ev => { const b = ev.target.closest('button'); if (b) scrollTo(0, road.find(e => e.stop && e.lap === (here?.lap || 0) && e.i === +b.dataset.i).top); };
$('next').onclick = () => glide((Math.round(scrollY / unit) + 1) * unit);
function goHome() { scrollTo(0, 0); cam = 0; $('road').querySelector('h2').focus({ preventScroll: true }); if (!still.matches) { speed = -1; lastY = 0; } dirty = 1; }
$('home').onclick = goHome;
document.querySelectorAll('a[href="#journey"]').forEach(a => a.addEventListener('click', () => { if (view === 'journey') goHome(); }));
addEventListener('keydown', e => { if (view !== 'journey' || e.target.matches('input,select')) return; if (e.key === 'ArrowRight') jump(1); if (e.key === 'ArrowLeft') jump(-1); });
const ramp = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// Scroll is free. The flight slows down near each scene, so it can be read, and speeds up in between. It never stops and has no corners.
const flow = x => x - .8 * Math.sin(2 * Math.PI * x) / (2 * Math.PI);
function place(e, raw) {
  const x = flow(raw); e.raw = raw;
  const L = e.layer.style, last = e.n - 1, s = e.stop, calm = still.matches;
  e.near = ramp(-1, 0, x); e.past = Math.max(0, Math.min(1, x - last)); e.alpha = ramp(-.92, -.45, x) * (1 - ramp(.35, .8, e.past));
  const text = ramp(-.5, -.13, x) * (1 - ramp(.13, .5, e.past)), move = calm ? 0 : (1 - ramp(-.42, 0, x)) * 34 - ramp(0, .42, e.past) * 34, grow = calm ? 1 : 1 + ramp(0, .5, e.past) * .08 - (1 - ramp(-.42, 0, x)) * .06;
  e.layer.classList.add('on'); L.pointerEvents = text > .6 ? 'auto' : 'none';
  for (const w of e.words ??= [...e.layer.querySelectorAll('.card,.words,.fact')]) { w.style.opacity = text; w.style.transform = `translateY(${move - (calm ? 0 : (raw - last / 2) * 16)}px) scale(${grow})`; }
  if (e.n === 2) { const t = ramp(.3, .7, x); e.b1 ??= e.layer.querySelector('.b1'); e.b2 ??= e.layer.querySelector('.b2'); e.b1.style.opacity = 1 - ramp(0, .5, t); e.b2.style.opacity = ramp(.5, 1, t); e.b2.style.pointerEvents = t > .5 ? 'auto' : 'none'; }
  else if (e.b2) e.b1.style.opacity = e.b2.style.opacity = 1;
  const far = e.alt ??= e.layer.querySelector('.photo,.frame') || (s && /map|dot/.test(s.kind) ? e.spot : 0);
  if (far) { const z = calm ? 1 : (s?.kind === 'photo' ? .72 + .28 * e.near : .25 + .75 * e.near) * (1 + e.past * e.past * 1.6) * (1 + .06 * (raw + 1)); far.style.opacity = e.alpha; far.style.scale = z; }
}
const markTrack = () => document.querySelectorAll('#track button').forEach((x, i) => { x.classList.toggle('past', i < cur); i === cur ? x.setAttribute('aria-current', 'step') : x.removeAttribute('aria-current'); });
// The bar shows the stop and its distance in light-years, so the count grows as you go.
const far = n => { const [d, w] = n >= 1e9 ? [1e9, T(' billion', ' mil milhões de')] : n >= 1e6 ? [1e6, T(' million', ' milhões de')] : [1, '']; return `${(n / d).toLocaleString(T('en', 'pt-PT'), { maximumFractionDigits: n < 1 ? 8 : 1 })}${w} ${T('light-years', 'anos-luz')}`; };
const nameBar = () => { $('now').innerHTML = `${stopIn(here.stop).name} <small>${far(here.stop.ly)}</small>`; };
function locate() {
  const pos = cam / unit, was = active; active = []; let k = 0;
  for (let i = 0; i < road.length; i++) { const e = road[i], x = pos - e.top / unit; if (x < -4) break; if (x > -1 && x < e.n) { active.push(e); place(e, x); if (x >= -.5) k = i; } if (x < e.n + 1) wake(e); }
  for (const e of was) if (!active.includes(e)) { e.layer.classList.remove('on'); }
  active.reverse(); // farthest first, so what is passing you is drawn on top
  const a = road[k], coming = active.find(e => pos < e.top / unit) , going = active.at(-1), m = coming && going !== coming ? ramp(-.75, -.25, flow(pos - coming.top / unit)) : 1, A = (going || a).bg, B = (coming || a).bg;
  document.body.style.backgroundColor = `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * m))})`;
  const st = a.stop ? a : road.slice(0, k).findLast(e => e.stop);
  if (st && st !== here) { here = st; cur = st.i; nameBar(); store.set('stop', st.stop.id); markTrack(); }
  $('home').disabled = scrollY < 40;
  if (road.length - k < 32) lap();
}
let clock = 0, last = 0, cam = NaN; // cam follows the page's scroll position, evening out wheel clicks and late frames
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (view === 'journey' && !document.hidden) {
    const goal = scrollY, gap = goal - cam; cam = still.matches || !(Math.abs(gap) < unit * 2.5) || Math.abs(gap) < .3 ? goal : cam + gap * (1 - Math.exp(-dt / .07));
    const y = cam, dy = y - lastY; lastY = y; if (dy) dirty = 1;
    if (!still.matches) { clock += dt; speed += (Math.max(-1, Math.min(1, dy / 60)) - speed) * .15; dirty = 1; }
    if (dirty) { dirty = 0; roadY = goal; locate(); drawSky(Math.abs(speed) < .003 ? .0015 : speed, 1 - .94 * Math.max(0, ...active.filter(e => e.stop?.kind === 'void').map(e => e.alpha))); drawGL(clock, now); if (still.matches) for (const e of active) if (e.stop?.tex && now - (texs[e.stop.tex]?.at ?? now) < 750) dirty = 1; }
  }
  requestAnimationFrame(frame);
}
let lastH = 0;
let shape = '';
function size() {
  const b = $('space').getBoundingClientRect(); if (!b.width) return; W = b.width; H = b.height; D = Math.min(devicePixelRatio || 1, 2);
  for (const c of [sky, glc]) { c.width = Math.round(W * D); c.height = Math.round(H * D); } dirty = 1;
  const now = `${two.matches} ${Math.round(W)}`; if (road.length && (now !== shape || Math.abs(H - lastH) > 160)) { const at = here, f = at ? Math.min(at.n - 1, Math.max(0, Math.round((scrollY - at.top) / unit))) : 0; shape = now; lastH = H; measure(); if (at && view === 'journey') { scrollTo(0, at.top + Math.min(f, at.n - 1) * unit); cam = NaN; } }
}
const fit = new ResizeObserver(size); fit.observe($('space'));
let drag = null;
$('road').addEventListener('pointerdown', ev => { const sp = ev.target.closest('.k-globe .spot,.k-star .spot'); if (!sp) return; drag = { e: sp.parentNode.scene, x: ev.clientX, y: ev.clientY, r: sp.clientWidth / 2 }; sp.setPointerCapture(ev.pointerId); });
addEventListener('pointermove', ev => { if (!drag) return; const e = drag.e; e.spin += (ev.clientX - drag.x) / drag.r; if (ev.pointerType === 'mouse') e.tip = Math.max(-1, Math.min(1, e.tip + (ev.clientY - drag.y) / drag.r)); drag.x = ev.clientX; drag.y = ev.clientY; dirty = 1; });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => drag = null);

/* ---------- picture of the day: files in pod/, topped up every day by tools/update_pictures.py ---------- */
const FIRST = '1995-06-16', PACKS = '2026-10', PRE = 'https://science.nasa.gov/image-article/apod-', files = new Map();
const short = t => { if (t.length < 260) return t; const c = t.slice(0, 260), k = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? ')); return k > 90 ? c.slice(0, k + 1) : c.slice(0, c.lastIndexOf(' ')) + '…'; };
const safe = u => /^https:\/\/([\w-]+\.)*nasa\.gov\//.test(u || '') ? u : 'https://science.nasa.gov/apod/archive/';
const jpeg = b => b ? 'data:image/jpeg;base64,' + b : '';
function file(n) { if (!files.has(n)) files.set(n, fetch(`pod/${n}.json`, { cache: 'no-cache' }).then(r => { if (r.ok) return r.json(); if (r.status === 404) return null; throw new Error(r.status); }).catch(e => { files.delete(n); throw e; })); return files.get(n); }
let titles = null; const archive = async () => titles ??= new Map((await file('archive')).map(x => [x[0], x]));
const pack = k => k >= PACKS ? file(k).then(x => x || {}) : Promise.resolve({});
const rich = (d, x) => ({ date: d, title: x.t, text: x.x, credit: x.c, alt: x.a, link: safe(x.l), big: x.i ? `pod/img/${d}.jpg` : '', thumb: jpeg(x.s), video: !!x.v });
const plain = x => ({ date: x[0], title: x[1], text: '', credit: '', big: '', thumb: '', link: safe(x[2].startsWith('http') ? x[2] : PRE + x[2]) });
async function day(d) { const p = await pack(d.slice(0, 7)); if (p[d]) return rich(d, p[d]); const x = (await archive()).get(d); return x ? plain(x) : null; }
async function month(k) { const [p, t] = await Promise.all([pack(k), archive()]), out = {}; for (const [d, x] of t) if (d.startsWith(k)) out[d] = plain(x); for (const d in p) out[d] = rich(d, p[d]); return out; }
const lately = n => Array.from({ length: n }, (_, i) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7); }).filter(k => k >= PACKS);
async function newest() { for (const k of lately(4)) { const p = await pack(k), d = Object.keys(p).filter(x => x <= iso(new Date())).sort().at(-1); if (d) return rich(d, p[d]); } return null; }
// Portuguese titles and texts for the saved pictures: pod/pt.json, { date: { t, x, f: 1 when x is the whole story, not a summary } }.
async function inLang(a) {
  if (!a || lang !== 'pt') return a && { ...a, en: '' };
  const p = (await file('pt').catch(() => null))?.[a.date]; return p ? { ...a, title: p.t, text: p.x, alt: p.t, whole: p.f, orig: a, en: '' } : { ...a, en: ' lang="en"' };
}
let bag = [];
async function randomPic() {
  if (!bag.length) { const ps = await Promise.all(lately(3).map(pack)); bag = shuffle(ps.flatMap(p => Object.keys(p).filter(d => p[d].i && !p[d].v).map(d => rich(d, p[d])))); }
  return bag.pop();
}

let shown = '', auto = true, calY = 0, calM = 0;
async function show(d) {
  auto = !d; const t = iso(new Date()); let a = null, note = '';
  $('pic').setAttribute('aria-busy', 'true');
  try {
    a = await inLang(await day(d || t));
    if (!a && !d) { a = await inLang(await newest()); note = T('Today’s picture is not out yet. It is added here early each morning, New York time. This is the latest one.', 'A imagem de hoje ainda não saiu. Chega aqui todos os dias de madrugada, hora de Nova Iorque. Esta é a mais recente.'); }
    if (!a) note = T('NASA has no picture for this date.', 'A NASA não tem imagem para esta data.');
  } catch { note = T('The picture did not load. Try again in a moment.', 'A imagem não carregou. Tenta de novo daqui a pouco.'); }
  if (a && !a.big && !note) note = T('This one opens on NASA’s site. The app keeps the pictures themselves from October 2026 onward.', 'Esta abre no site da NASA, em inglês. A app só guarda as imagens a partir de outubro de 2026.');
  if (a?.video) note ||= T('This one is a video. Here is a still. Play it at NASA.', 'Esta é um vídeo. Aqui está um fotograma. Podes vê-lo no site da NASA.');
  if (view !== 'today') return; shown = a?.date || d || t; const D0 = parse(shown); calY = D0.getFullYear(); calM = D0.getMonth();
  $('pic').removeAttribute('aria-busy');
  const media = a?.big ? `<img src="${esc(a.big)}" alt="${esc(a.alt || a.title)}">` : '';
  $('pic').innerHTML = `${media}<div class="story"><p class="when">${shown === t ? T('Today, ', 'Hoje, ') : ''}${nice(shown)}</p><h1${a?.en || ''}>${a ? esc(a.title) : T('No picture', 'Sem imagem')}</h1>${note ? `<p class="hint">${note}</p>` : ''}${a ? `${lang === 'pt' && a.text ? `<p class="note src">${!a.orig ? 'Este texto ainda só está em inglês.' : a.whole ? 'Texto da NASA traduzido para português.' : 'Resumo em português do texto da NASA.'}</p>` : ''}<p${a.en}>${esc(a.text)}</p>${a.orig ? `<details><summary>Ler o original em inglês</summary><div lang="en"><b>${esc(a.orig.title)}</b><p>${esc(a.orig.text)}</p></div></details>` : ''}${a.credit ? `<p class="note">${T('Credit', 'Créditos')}: ${esc(a.credit)}</p>` : ''}<a class="btn" href="${esc(a.link)}">${a.video ? T('Play it at NASA', 'Ver o vídeo na NASA') : T('See it at NASA', 'Ver no site da NASA')}</a>` : ''}</div>`;
  $('dprev').disabled = shown <= FIRST; $('dnext').disabled = shown >= t; $('dtoday').disabled = auto;
  cal(); years();
}
async function cal() {
  const y = calY, m = calM, t = iso(new Date()), k = `${y}-${String(m + 1).padStart(2, '0')}`, n = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const draw = data => { $('days').innerHTML = '<i></i>'.repeat(lead) + Array.from({ length: n }, (_, i) => { const d = `${k}-${String(i + 1).padStart(2, '0')}`, a = data?.[d], off = d > t || d < FIRST || data && !a; return `<button data-d="${d}" ${off ? 'disabled' : ''} class="${d === t ? 'today' : ''}" ${d === shown ? 'aria-current="date"' : ''} aria-label="${nice(d)}${a ? ': ' + esc(a.title) : ''}">${a?.thumb ? `<img src="${esc(a.thumb)}" alt="" loading="lazy">` : ''}<span>${i + 1}</span></button>`; }).join(''); };
  $('month').value = m; $('year').value = y; $('mprev').disabled = k <= FIRST.slice(0, 7); $('mnext').disabled = k >= t.slice(0, 7); draw(null); $('calnote').textContent = '';
  try { const data = await month(k); if (lang === 'pt') for (const d in data) if (data[d].text) data[d] = await inLang(data[d]); if (calY === y && calM === m) draw(data); } catch { $('calnote').textContent = T('The calendar did not load fully. You can still pick a day.', 'O calendário não carregou por completo. Podes escolher um dia na mesma.'); }
}
let yearsFor = '';
async function years() {
  const key = shown; if (yearsFor === key) return; yearsFor = key; $('same').hidden = true;
  const md = key.slice(5), t = iso(new Date()); let row = [];
  try { row = ((await file('years'))?.[md] || []).map(x => ({ date: x.d, title: x.t, thumb: jpeg(x.s), link: safe(x.l) })); } catch {}
  if (!row.length) try { row = [...(await archive()).values()].filter(x => x[0].endsWith(md) && x[0] <= t).map(plain); } catch {}
  row = row.filter(a => a.date !== key).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 8); if (yearsFor !== key || !row.length) return;
  $('samehead').textContent = T(`${+md.slice(3)} ${mon(md.slice(0, 2) - 1)} in other years`, `${+md.slice(3)} de ${mon(md.slice(0, 2) - 1)} noutros anos`); $('samerow').innerHTML = row.map(a => `<a href="${esc(a.link)}">${a.thumb ? `<img src="${a.thumb}" alt="">` : ''}<b>${a.date.slice(0, 4)}</b><span lang="en">${esc(a.title)}</span></a>`).join(''); $('same').hidden = false;
}
const open = d => { const h = d && d !== iso(new Date()) ? '#day-' + d : '#today'; if (location.hash === h) route(); else location.hash = h; };
const step = n => { const d = parse(shown); d.setDate(d.getDate() + n); open(iso(d)); };
$('dprev').onclick = () => step(-1); $('dnext').onclick = () => step(1); $('dtoday').onclick = () => open(); $('drand').onclick = () => randomPic().then(a => open(a.date)).catch(() => {});
const drawMonths = () => $('month').innerHTML = MONTHS[lang].map((m, i) => `<option value="${i}">${m}</option>`).join('');
const fillYears = () => { $('year').innerHTML = Array.from({ length: new Date().getFullYear() - 1994 }, (_, i) => `<option>${new Date().getFullYear() - i}</option>`).join(''); }; fillYears();
const turn = n => { const d = new Date(calY, calM + n, 1); calY = d.getFullYear(); calM = d.getMonth(); cal(); };
$('mprev').onclick = () => turn(-1); $('mnext').onclick = () => turn(1); $('month').onchange = $('year').onchange = () => { calY = +$('year').value; calM = +$('month').value; const t = iso(new Date()), k = `${calY}-${String(calM + 1).padStart(2, '0')}`; if (k > t.slice(0, 7)) calM = new Date().getMonth(); if (k < FIRST.slice(0, 7)) calM = 5; cal(); };
$('days').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.d); };
// Keep up with the calendar: at midnight, on return to the page, and until today's picture is out.
let stamp = iso(new Date());
function tick() { const t = iso(new Date()); if (t !== stamp) { stamp = t; fillYears(); for (const e of road) if (e.stop) { const s = stopIn(e.stop); e.layer.querySelector('.clock').textContent = fill(s.clock); e.layer.querySelector('.dist').textContent = fill(s.dist); } } if (view === 'today' && auto && shown !== t) { files.delete(t.slice(0, 7)); files.delete('years'); files.delete('pt'); yearsFor = ''; show(); } }
setInterval(tick, 5 * 60e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* ---------- facts ---------- */
let saved = store.get('saved', []), fi = Math.floor(Math.random() * FACTS.length), filter = 'All', queue = [];
const key = f => f[1];
const toggle = f => { saved = saved.includes(key(f)) ? saved.filter(k => k !== key(f)) : [...saved, key(f)]; store.set('saved', saved); facts(); };
function facts() {
  const f = factIn(FACTS[fi]), on = saved.includes(key(FACTS[fi])), cat = c => T(c, PT.cats[c]);
  $('fcat').textContent = f[0]; $('fhead').textContent = f[1]; $('fbody').textContent = f[2];
  $('save').textContent = on ? T('Saved', 'Guardado') : T('Save', 'Guardar'); $('save').setAttribute('aria-pressed', on);
  $('filters').innerHTML = ['All', ...new Set(FACTS.map(f => f[0])), 'Saved'].map(c => `<button data-c="${c}" aria-pressed="${c === filter}">${cat(c)}</button>`).join('');
  const list = FACTS.filter(f => filter === 'All' || (filter === 'Saved' ? saved.includes(key(f)) : f[0] === filter));
  $('flist').innerHTML = list.map(f => { const x = factIn(f), has = saved.includes(key(f)); return `<article><h3>${x[1]}</h3><p>${x[2]}</p><button data-f="${FACTS.indexOf(f)}" aria-label="${has ? T('Remove from saved', 'Remover dos guardados') : T('Save', 'Guardar')}: ${esc(x[1])}">${has ? T('Saved, remove', 'Guardado, remover') : T('Save', 'Guardar')}</button></article>`; }).join('') || `<p style="padding:24px 0">${T('Nothing saved yet. Press Save on any fact and it will wait for you here, in this browser.', 'Ainda não guardaste nada. Carrega em Guardar em qualquer facto e ele fica aqui à tua espera, neste navegador.')}</p>`;
}
$('another').onclick = () => { if (!queue.length) queue = FACTS.map((_, i) => i).filter(i => i !== fi).sort(() => Math.random() - .5); fi = queue.pop(); facts(); };
$('save').onclick = () => toggle(FACTS[fi]);
$('filters').onclick = e => { const c = e.target.dataset.c; if (c) { filter = c; facts(); document.querySelector(`[data-c="${c}"]`).focus(); } };
$('flist').onclick = e => { const i = e.target.dataset.f; if (i) { toggle(FACTS[i]); document.querySelector(`[data-f="${i}"]`)?.focus(); } };

/* ---------- photos ---------- */
const drawPhotos = () => $('grid').innerHTML = PHOTOS.map(photoIn).map((p, i) => `<button data-i="${i}"><img src="img/${p.img}.jpg" loading="lazy" alt="${esc(p.title)}"><b>${p.title}</b><span>${p.text}</span><span class="c">${p.by}. ${esc(p.credit)}</span></button>`).join('');
$('grid').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = photoIn(PHOTOS[b.dataset.i]); $('boximg').src = `img/${p.img}.jpg`; $('boximg').alt = p.title; $('boxtext').innerHTML = `<b>${p.title}</b><p>${p.text}</p><small>${esc(p.credit)}. <a href="${p.url}">${T('Original at the source', 'Original na fonte')}</a></small>`; $('box').showModal(); };
$('close').onclick = () => $('box').close();

/* ---------- you in space ---------- */
const me = store.get('me', {}); if (me.age) $('age').value = me.age; if (me.kg) $('kg').value = me.kg;
function you() {
  const age = Math.max(0, +$('age').value || 0), kg = Math.max(0, +$('kg').value || 0); store.set('me', { age: $('age').value, kg: $('kg').value });
  const f = (n, d) => n.toLocaleString(T('en', 'pt-PT'), { maximumFractionDigits: d });
  $('worlds').innerHTML = WORLDS.map(w => { const a = w[2] ? age * 365.25 / w[2] : 0; return `<div class="w"><b>${T(w[0], PT.worlds[w[0]])}</b><div><i style="width:calc((100% - 84px)*${w[1] / 2.36});background:${w[3]}"></i>${f(kg * w[1], kg * w[1] < 10 ? 1 : 0)} kg</div><span>${w[2] ? T(`You would be ${f(a, a < 10 ? 2 : 0)} there`, `Lá terias ${f(a, a < 10 ? 2 : 0)} anos`) : T('It shares Earth’s year', 'Partilha o ano da Terra')}</span></div>`; }).join('');
}
$('age').oninput = $('kg').oninput = you;

/* ---------- views ---------- */
const PAGEBG = { today: '#101318', facts: '#0b2b30', photos: '#121013', you: '#34120a' };
let first = true;
function route() {
  const h = location.hash.slice(1), d = h.match(/^day-(\d{4}-\d\d-\d\d)$/)?.[1], was = view, keep = roadY;
  document.documentElement.classList.toggle('fly', !d && !['today', 'facts', 'photos', 'you'].includes(h));
  view = d ? 'today' : ['today', 'facts', 'photos', 'you'].includes(h) ? h : 'journey';
  for (const v of ['journey', 'today', 'facts', 'photos', 'you']) $('v-' + v).hidden = v !== view;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.body.style.backgroundColor = PAGEBG[view] || '';
  if (view === 'journey') { size(); if (first) { const s = road.find(e => e.stop?.id === store.get('stop')); if (s && s.i) scrollTo(0, s.top); } else if (was !== 'journey') scrollTo(0, keep); first = false; lastY = cam = scrollY; }
  else if (view !== was || view !== 'today' || d) scrollTo(0, 0);
  if (view === 'today') show(d && d >= FIRST && d <= iso(new Date()) ? d : null);
}

/* ---------- language: PT / EN, switched in place without losing the spot ---------- */
const english = new Map([...document.querySelectorAll('[data-t]')].map(x => [x, x.innerHTML])), labels = new Map([...document.querySelectorAll('[data-a]')].map(x => [x, x.getAttribute('aria-label')]));
function speak() {
  document.documentElement.lang = T('en', 'pt-PT');
  for (const [x, en] of english) x.innerHTML = T(en, PT.page[x.dataset.t]);
  for (const [x, en] of labels) x.setAttribute('aria-label', T(en, PT.page[x.dataset.a]));
  $('lang').textContent = T('PT', 'EN'); $('lang').lang = T('pt-PT', 'en'); $('lang').setAttribute('aria-label', T('PT, mudar para português', 'EN, switch to English'));
  drawTrack(); markTrack(); drawMonths(); drawPhotos(); facts(); you();
}
$('lang').onclick = () => {
  lang = T('pt', 'en'); store.set('lang', lang); speak();
  for (const e of road) { e.layer.innerHTML = e.html(); e.spot = e.layer.querySelector('.spot'); e.words = e.b1 = e.b2 = e.alt = undefined; e.awake = 0; }
  if (here) nameBar(); dirty = 1;
  if (view === 'today') { yearsFor = ''; show(auto ? null : shown); }
};
addEventListener('hashchange', route);
history.scrollRestoration = 'manual';
initGL(); speak(); lap(); route(); requestAnimationFrame(frame);
}

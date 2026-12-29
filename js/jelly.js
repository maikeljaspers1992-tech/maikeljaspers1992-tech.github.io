// Een squishy die je kunt indrukken en uitrekken, zoals in de Squish Room.
// Een raster van punten aan veren, getekend met WebGL. Zonder WebGL blijft het gewone plaatje staan.
(() => {
  const plek = document.querySelector('[data-jelly]');
  if (!plek) return;
  const doek = plek.querySelector('canvas');
  const gl = doek.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true});
  if (!gl) return;

  const minder = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = 18;                     // vakjes per kant
  const RAND = 0.13;                // ruimte rond het plaatje om in uit te rekken
  const ANKER = {x: 0.5, y: RAND + 0.86 * (1 - 2 * RAND)}; // onderkant van de squishy staat stil
  const K = 240, DEMP = 13;         // veer en demping: genoeg om na te wiebelen

  // punten: rust, positie, snelheid
  const n = (N + 1) * (N + 1);
  const rust = new Float32Array(n * 2), pos = new Float32Array(n * 2), snel = new Float32Array(n * 2), uv = new Float32Array(n * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = (j * (N + 1) + i) * 2, u = i / N, v = j / N;
    uv[k] = u; uv[k + 1] = v;
    rust[k] = pos[k] = RAND + u * (1 - 2 * RAND);
    rust[k + 1] = pos[k + 1] = RAND + v * (1 - 2 * RAND);
  }
  const vlak = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    vlak.push(a, b, d, a, d, c);
  }

  // WebGL
  const maak = (soort, bron) => { const s = gl.createShader(soort); gl.shaderSource(s, bron); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, maak(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 t;varying vec2 v;void main(){v=t;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);}'));
  gl.attachShader(prog, maak(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D s;varying vec2 v;void main(){gl_FragColor=texture2D(s,v);}'));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const bufP = gl.createBuffer(), bufT = gl.createBuffer(), bufI = gl.createBuffer();
  const lp = gl.getAttribLocation(prog, 'p'), lt = gl.getAttribLocation(prog, 't');
  gl.bindBuffer(gl.ARRAY_BUFFER, bufT); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(lt); gl.vertexAttribPointer(lt, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufI); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(vlak), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufP); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  // vier gezichtjes: 0 slaperig, 1 blij, 2 knijpt, 3 verrast
  const plaatjes = plek.dataset.jelly.split(',').map(src => { const i = new Image(); i.decoding = 'async'; i.src = src; return i; });
  let texturen = [], gezicht = 0, maat = 0;

  // het plaatje eerst op schermmaat brengen: scherper dan WebGL zelf verkleint
  function laadTexturen() {
    const px = Math.round(doek.width * (1 - 2 * RAND));
    if (!px || px === maat || plaatjes.some(i => !i.complete || !i.naturalWidth)) return;
    maat = px;
    const tijdelijk = document.createElement('canvas');
    tijdelijk.width = tijdelijk.height = px;
    const g = tijdelijk.getContext('2d');
    g.imageSmoothingQuality = 'high';
    texturen.forEach(t => gl.deleteTexture(t));
    texturen = plaatjes.map(img => {
      g.clearRect(0, 0, px, px);
      g.drawImage(img, 0, 0, px, px);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tijdelijk);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      return t;
    });
    plek.classList.add('klaar');
    wek();
  }

  function schaal() {
    const dpr = Math.min(2, devicePixelRatio || 1), b = doek.clientWidth;
    if (!b) return;
    const w = Math.round(b * dpr);
    if (doek.width !== w) { doek.width = doek.height = w; gl.viewport(0, 0, w, w); }
    laadTexturen();
  }
  new ResizeObserver(schaal).observe(doek);
  plaatjes.forEach(i => i.addEventListener('load', schaal));

  // invoer
  let druk = 0, drukDoel = 0, vast = false, grijp = null, nu = null, over = false, blijTot = 0;
  const punt = e => { const r = doek.getBoundingClientRect(); return {x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height}; };
  const raak = p => Math.hypot(p.x - 0.5, (p.y - 0.52) * 1.05) < 0.36;

  doek.addEventListener('pointerdown', e => {
    const p = punt(e);
    if (!raak(p)) return;
    e.preventDefault();
    try { doek.setPointerCapture(e.pointerId); } catch {}
    vast = true; grijp = p; nu = p; drukDoel = 1;
    wek();
  });
  doek.addEventListener('pointermove', e => {
    const p = punt(e);
    if (vast) { nu = p; wek(); }
    else { const was = over; over = raak(p); doek.style.cursor = over ? 'grab' : ''; if (over !== was) wek(); }
  });
  const los = () => { if (!vast) return; vast = false; drukDoel = 0; blijTot = performance.now() + 1100; wek(); };
  doek.addEventListener('pointerup', los);
  doek.addEventListener('pointercancel', los);
  doek.addEventListener('pointerleave', () => { over = false; doek.style.cursor = ''; wek(); });
  plek.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !vast) { e.preventDefault(); vast = true; grijp = nu = {x: 0.5, y: 0.5}; drukDoel = 1; wek(); }
  });
  plek.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') los(); });

  // beweging
  let loopt = false, zichtbaar = true, vorige = 0;
  new IntersectionObserver(([x]) => { zichtbaar = x.isIntersecting; if (zichtbaar) wek(); }).observe(plek);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wek(); });
  function wek() { if (!loopt && zichtbaar && !document.hidden) { loopt = true; vorige = performance.now(); requestAnimationFrame(stap); } }

  function stap(t) {
    const dt = Math.min(0.033, (t - vorige) / 1000); vorige = t;
    druk += (drukDoel - druk) * Math.min(1, dt * (drukDoel ? 22 : 9));
    const adem = minder ? 0 : Math.sin(t / 900) * 0.012;
    const sx = 1 + 0.22 * druk - adem * 0.6, sy = 1 - 0.3 * druk + adem;
    let dx = 0, dy = 0;
    if (vast && grijp && nu) { dx = Math.max(-0.22, Math.min(0.22, nu.x - grijp.x)); dy = Math.max(-0.22, Math.min(0.22, nu.y - grijp.y)); }
    let energie = 0;
    const sub = 3, h = dt / sub;
    for (let s = 0; s < sub; s++) for (let k = 0; k < n * 2; k += 2) {
      const rx = rust[k], ry = rust[k + 1];
      let tx = ANKER.x + (rx - ANKER.x) * sx, ty = ANKER.y + (ry - ANKER.y) * sy;
      if (grijp && druk > 0.01) {
        const ax = rx - grijp.x, ay = ry - grijp.y, d2 = ax * ax + ay * ay;
        const deuk = Math.exp(-d2 / 0.03) * druk, trek = vast ? Math.exp(-d2 / 0.07) : 0;
        tx += ax * 0.12 * deuk + dx * 0.85 * trek;
        ty += 0.045 * deuk + dy * 0.85 * trek;
      }
      const ax = (tx - pos[k]) * K - snel[k] * DEMP, ay = (ty - pos[k + 1]) * K - snel[k + 1] * DEMP;
      snel[k] += ax * h; snel[k + 1] += ay * h;
      pos[k] += snel[k] * h; pos[k + 1] += snel[k + 1] * h;
      if (s === sub - 1) energie += Math.abs(snel[k]) + Math.abs(snel[k + 1]) + Math.abs(tx - pos[k]) + Math.abs(ty - pos[k + 1]);
    }
    const nieuw = vast ? 2 : t < blijTot ? 1 : over ? 3 : 0;
    gezicht = nieuw;
    teken();
    const bezig = vast || druk > 0.002 || energie > 0.002 * n || t < blijTot;
    // in rust: blijf zachtjes ademen, tenzij iemand minder beweging wil
    if ((bezig || !minder) && zichtbaar && !document.hidden) requestAnimationFrame(stap);
    else loopt = false;
  }

  function teken() {
    if (!texturen.length) return;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, texturen[gezicht]);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
    gl.drawElements(gl.TRIANGLES, vlak.length, gl.UNSIGNED_SHORT, 0);
  }

  // eerste keer tekenen zodra het doek een maat heeft
  schaal();
})();

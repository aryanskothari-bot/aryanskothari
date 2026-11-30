/* Shared design layer for the agent sites. Theme chosen by <html data-fx="dd|mb">.
   Shader hero background, kinetic type, scroll-scrubbed infographics, magnetic buttons, card spotlight,
   scroll progress and reveal. Everything respects prefers-reduced-motion. */
(function () {
  const THEME = document.documentElement.dataset.fx || "dd";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(pointer: fine)").matches;
  // colour theory: DD = analogous cool triad (indigo, violet, cyan) + complementary gold accent.
  // MB = warm analogous (coral, peach, cream) + complementary teal accent.
  const PAL = {
    dd: { a: [0.04, 0.12, 0.23], b: [0.18, 0.36, 0.55], c: [0.07, 0.23, 0.39], d: [0.72, 0.45, 0.20], alpha: 0.85 },
    mb: { a: [0.99, 0.95, 0.91], b: [1.0, 0.62, 0.5], c: [1.0, 0.84, 0.74], d: [0.55, 0.85, 0.8], alpha: 0.42 },
  }[THEME];

  /* ---------- 1. shader background (domain-warped flow field) ---------- */
  function shader(host) {
    if (!host) return;
    const cv = document.createElement("canvas"); cv.className = "fx-shader"; cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    const gl = cv.getContext("webgl", { premultipliedAlpha: false, antialias: false }); if (!gl) { cv.remove(); return; }
    const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    const fs = `precision mediump float;uniform vec2 r;uniform float t;uniform vec2 m;uniform vec3 A,B,C,D;uniform float al;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
      void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=uv*vec2(r.x/r.y,1.)*1.6;float tt=t*.045;
        vec2 q=vec2(fbm(p+tt),fbm(p+vec2(5.2,1.3)-tt));vec2 w=vec2(fbm(p+3.*q+vec2(1.7,9.2)+tt*1.3+m*.6),fbm(p+3.*q+vec2(8.3,2.8)-tt));
        float f=fbm(p+2.5*w);vec3 col=mix(A,B,smoothstep(.25,.85,f));col=mix(col,C,smoothstep(.45,1.,length(q)*.9)*.75);
        col=mix(col,D,pow(smoothstep(.6,1.05,w.x),3.)*.55);float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);col+=(g-.5)*.025;
        float v=smoothstep(1.3,.2,length(uv-vec2(.62,.45)));gl_FragColor=vec4(col,al*mix(.55,1.,v));}`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (k) => gl.getUniformLocation(pr, k); gl.uniform3fv(U("A"), PAL.a); gl.uniform3fv(U("B"), PAL.b); gl.uniform3fv(U("C"), PAL.c); gl.uniform3fv(U("D"), PAL.d); gl.uniform1f(U("al"), PAL.alpha);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    let mx = 0, my = 0, tx = 0, ty = 0, vis = true, t0 = performance.now();
    host.addEventListener("pointermove", (e) => { const b = host.getBoundingClientRect(); tx = (e.clientX - b.left) / b.width - 0.5; ty = (e.clientY - b.top) / b.height - 0.5; });
    new IntersectionObserver((es) => (vis = es[0].isIntersecting)).observe(host);
    const size = () => { const d = Math.min(1.5, devicePixelRatio || 1) * 0.6; cv.width = host.clientWidth * d; cv.height = host.clientHeight * d; gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U("r"), cv.width, cv.height); };
    size(); addEventListener("resize", size);
    const frame = (now) => { if (vis) { mx += (tx - mx) * 0.04; my += (ty - my) * 0.04; gl.uniform1f(U("t"), RM ? 20 : (now - t0) / 1000); gl.uniform2f(U("m"), mx, my); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } if (!RM) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }

  /* ---------- 2. kinetic type: words rise through a mask ---------- */
  function kinetic(el, delay = 0) {
    if (!el || el.dataset.kin) return; el.dataset.kin = 1;
    const walk = (node) => [...node.childNodes].forEach((c) => {
      if (c.nodeType === 3) { const f = document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach((w) => { if (!w.trim()) { f.append(w); return; } const s = document.createElement("span"); s.className = "kw"; s.innerHTML = `<span>${w.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`; f.append(s); }); c.replaceWith(f); }
      else if (c.nodeType === 1 && !c.classList.contains("kw")) walk(c);
    });
    walk(el);
    el.querySelectorAll(".kw>span").forEach((s, i) => { s.style.transitionDelay = s.style.animationDelay = delay + i * 0.055 + "s"; });
    el.classList.add("kin");
  }

  /* ---------- 3. scroll progress + reveal ---------- */
  function progress() {
    const b = document.createElement("div"); b.className = "fx-prog"; document.body.append(b);
    const up = () => { const h = document.documentElement; b.style.transform = `scaleX(${h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)})`; };
    addEventListener("scroll", up, { passive: true }); up();
  }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in-view"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  function reveal() {
    document.querySelectorAll(".sec-head h2").forEach((h) => { kinetic(h); io.observe(h); });
    document.querySelectorAll(".sec-head p, .card.step, .fx-reveal, .firm-grid>*, #firm .card, #plans .card, .stepgrid>*, #clinics .card, #faq details").forEach((el, i) => { el.classList.add("fx-up"); el.style.setProperty("--d", (i % 4) * 0.07 + "s"); io.observe(el); });
  }

  /* ---------- 4. magnetic buttons + card spotlight ---------- */
  function hover() {
    if (!FINE || RM) return;
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest(".card, .dcard, .os-k>div, .labk>div, .dd-k>div"); if (c) { const b = c.getBoundingClientRect(); c.style.setProperty("--mx", e.clientX - b.left + "px"); c.style.setProperty("--my", e.clientY - b.top + "px"); }
      const m = e.target.closest(".btn, .tabs button, .chips button, [data-ex], [data-kx], [data-fx], [data-cx], [data-mx]");
      document.querySelectorAll(".fx-mag").forEach((x) => { if (x !== m) { x.style.transform = ""; x.classList.remove("fx-mag"); } });
      if (m) { const b = m.getBoundingClientRect(), dx = (e.clientX - b.left - b.width / 2) / b.width, dy = (e.clientY - b.top - b.height / 2) / b.height; m.classList.add("fx-mag"); m.style.transform = `translate(${dx * 6}px, ${dy * 5}px)`; }
    }, { passive: true });
  }

  /* ---------- 5. ticker ribbon ---------- */
  function ticker(after, items) {
    if (!after) return; const t = document.createElement("div"); t.className = "fx-tick"; t.setAttribute("aria-hidden", "true");
    const row = items.map((x) => `<span>${x}</span><i>✦</i>`).join(""); t.innerHTML = `<div>${row}${row}</div>`; after.after(t);
  }

  /* ---------- 6. signature infographics ---------- */
  const scrubbed = []; // elements whose --p (0..1) follows scroll through them
  function scrub() {
    const vh = innerHeight; scrubbed.forEach(([el, cb]) => { const b = el.getBoundingClientRect(), p = Math.max(0, Math.min(1, (vh * 0.85 - b.top) / (b.height + vh * 0.35))); el.style.setProperty("--p", p.toFixed(4)); cb && cb(p); });
  }
  addEventListener("scroll", () => requestAnimationFrame(scrub), { passive: true }); addEventListener("resize", scrub);

  // DD: "signal river": evidence flows from sources, through the five desks, into one verdict
  function ddRiver(before) {
    if (!before) return;
    const S = [["Annual reports", "📑"], ["Live prices", "📈"], ["News & filings", "📰"], ["Ratings & bonds", "🏦"], ["Web & registries", "🌐"]];
    const D = [["Deal sourcing", "4 agents", "#8b7bff", "sourcing"], ["Company DD", "12 departments", "#3ad1ff", "company"], ["Stock DD", "3 desks · 3,000 paths", "#5cf2c4", "stock"], ["Credit DD", "5 agents", "#e8b44a", "credit"], ["Model", "live DCF", "#ff8bd1", "model"]];
    const W = 1100, H = 460, xs = 150, xd = 560, xv = 960, ys = (i) => 50 + i * 90, yd = (i) => 50 + i * 90;
    let paths = "", dots = "", grads = "";
    S.forEach((s, i) => D.forEach((d, j) => { if ((i + j) % 2 && Math.abs(i - j) > 2) return; const id = `r${i}${j}`; paths += `<path id="${id}" class="rv-p" data-d="${j}" d="M${xs + 90} ${ys(i)} C ${(xs + xd) / 2 + 40} ${ys(i)}, ${(xs + xd) / 2 - 40} ${yd(j)}, ${xd - 110} ${yd(j)}" stroke="url(#gs${j})"/>`; if (!RM) dots += `<circle r="2.6" fill="${d[2]}" class="rv-dot" data-d="${j}"><animateMotion dur="${3 + ((i * 7 + j * 3) % 5) * 0.6}s" repeatCount="indefinite" begin="${(i * 0.37 + j * 0.21) % 2}s"><mpath href="#${id}"/></animateMotion></circle>`; }));
    D.forEach((d, j) => { grads += `<linearGradient id="gs${j}" x1="0" x2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".08"/><stop offset="1" stop-color="${d[2]}" stop-opacity=".75"/></linearGradient>`; const id = `v${j}`; paths += `<path id="${id}" class="rv-p rv-out" data-d="${j}" d="M${xd + 110} ${yd(j)} C ${xd + 260} ${yd(j)}, ${xv - 170} ${H / 2}, ${xv - 70} ${H / 2}" stroke="${d[2]}"/>`; if (!RM) dots += `<circle r="3.4" fill="${d[2]}" class="rv-dot" data-d="${j}"><animateMotion dur="2.6s" repeatCount="indefinite" begin="${j * 0.45}s"><mpath href="#${id}"/></animateMotion></circle>`; });
    const sec = document.createElement("section"); sec.className = "sec fx-river"; sec.id = "how-it-thinks";
    sec.innerHTML = `<div class="wrap"><div class="sec-head"><div><p class="eyebrow">How the firm thinks</p><h2>Evidence in, <em>one verdict out.</em></h2></div><p>Five kinds of live evidence flow through five desks and 22 agents into a single, sourced recommendation. Hover a desk to trace its signal.</p></div>
      <div class="rv-wrap"><svg viewBox="0 0 ${W} ${H}" class="rv-svg" role="img" aria-label="Sources flow through five desks into one verdict"><defs>${grads}<radialGradient id="core"><stop offset="0" stop-color="#fff6dc"/><stop offset=".45" stop-color="#e8b44a"/><stop offset="1" stop-color="#e8b44a" stop-opacity="0"/></radialGradient><filter id="soft"><feGaussianBlur stdDeviation="6"/></filter></defs>
      <g class="rv-paths">${paths}</g><g>${dots}</g>
      ${S.map((s, i) => `<g class="rv-src" style="--i:${i}"><rect x="${xs - 95}" y="${ys(i) - 22}" width="185" height="44" rx="22"/><text x="${xs - 74}" y="${ys(i) + 6}" class="rv-ic">${s[1]}</text><text x="${xs - 48}" y="${ys(i) + 5}">${s[0]}</text></g>`).join("")}
      ${D.map((d, j) => `<g class="rv-desk" data-d="${j}" data-go="${d[3]}" style="--c:${d[2]};--i:${j}" tabindex="0" role="button" aria-label="Open ${d[0]}"><rect x="${xd - 110}" y="${yd(j) - 30}" width="220" height="60" rx="16"/><circle cx="${xd - 84}" cy="${yd(j)}" r="7" class="rv-led"/><text x="${xd - 66}" y="${yd(j) - 3}" class="rv-t">${d[0]}</text><text x="${xd - 66}" y="${yd(j) + 16}" class="rv-s">${d[1]}</text></g>`).join("")}
      <g class="rv-core"><circle cx="${xv}" cy="${H / 2}" r="110" fill="url(#core)" opacity=".35" filter="url(#soft)" class="rv-halo"/><circle cx="${xv}" cy="${H / 2}" r="62" class="rv-ring"/><circle cx="${xv}" cy="${H / 2}" r="46" class="rv-orb"/><text x="${xv}" y="${H / 2 - 4}" class="rv-v">Verdict</text><text x="${xv}" y="${H / 2 + 16}" class="rv-vs">sourced</text></g>
      </svg></div>
      <div class="rv-stats">${[["22", "agents"], ["5", "desks"], ["12", "departments"], ["3,000", "simulated paths"], ["1", "verdict"]].map(([n, l]) => `<div><b data-to="${n}">0</b><span>${l}</span></div>`).join("")}</div></div>`;
    before.before(sec);
    const svg = sec.querySelector(".rv-svg");
    svg.addEventListener("pointerover", (e) => { const g = e.target.closest(".rv-desk"); svg.classList.toggle("focus", !!g); svg.querySelectorAll("[data-d]").forEach((x) => x.classList.toggle("hot", !!g && x.dataset.d === g.dataset.d)); });
    svg.addEventListener("pointerleave", () => { svg.classList.remove("focus"); });
    svg.addEventListener("click", (e) => { const g = e.target.closest(".rv-desk"); if (g && window.DD) { DD.show(g.dataset.go); document.getElementById("top").scrollIntoView({ behavior: "smooth" }); } });
    scrubbed.push([sec, null]); io.observe(sec); counters(sec);
  }

  // MB: journey ribbon; scroll flies the plane home → clinic → home, and the price melts from home price to abroad
  function mbJourney(before) {
    if (!before) return;
    const ST = [["Plan", "Budget & true cost"], ["Choose", "Clinic check · quote decoder"], ["Book", "Timeline · documents"], ["Travel", "Phrasebook · handover"], ["Recover", "Daily log · red flags"]];
    const W = 1100, H = 300, path = `M 80 230 C 260 40, 420 40, 550 130 S 860 250, 1020 80`;
    const sec = document.createElement("section"); sec.className = "sec fx-journey"; sec.id = "journey";
    sec.innerHTML = `<div class="wrap"><div class="sec-head"><div><p class="eyebrow">The journey</p><h2>Same surgery. <em>Half the price.</em></h2></div><p>Scroll to fly the trip. The price falls as each step removes a cost you would otherwise pay at home.</p></div>
      <div class="jr-stage"><svg viewBox="0 0 ${W} ${H}" class="jr-svg" role="img" aria-label="Patient journey from home to clinic and back"><defs><linearGradient id="jrg" x1="0" x2="1"><stop offset="0" stop-color="#1aa79a"/><stop offset=".55" stop-color="#ff5a36"/><stop offset="1" stop-color="#ffb08a"/></linearGradient></defs>
        <path d="${path}" class="jr-base"/><path d="${path}" class="jr-line" id="jrPath" pathLength="1"/>
        ${ST.map((s, i) => `<g class="jr-stop" data-i="${i}"><circle r="11"/><circle r="22" class="jr-pulse"/><text class="jr-t" y="-28" text-anchor="middle">${s[0]}</text><text class="jr-s" y="40" text-anchor="middle">${s[1]}</text></g>`).join("")}
        <g id="jrPlane" class="jr-plane"><circle r="20" class="jr-halo"/><text text-anchor="middle" y="7" font-size="20">✈️</text></g></svg>
        <div class="jr-price"><div class="jr-bar"><i class="home"></i><i class="abroad"></i></div><div class="jr-nums"><div><small>At home</small><b>€32,000</b></div><div class="jr-now"><small>You pay</small><b id="jrNow">€32,000</b></div><div class="jr-save"><small>Saved</small><b id="jrSave">€0</b></div></div></div></div></div>`;
    before.before(sec);
    const P = sec.querySelector("#jrPath"), L = P.getTotalLength ? 1 : 0, plane = sec.querySelector("#jrPlane"), stops = [...sec.querySelectorAll(".jr-stop")];
    const pt = (f) => P.getPointAtLength(f * P.getTotalLength());
    stops.forEach((g, i) => { const q = pt([0.02, 0.27, 0.5, 0.74, 0.98][i]); g.setAttribute("transform", `translate(${q.x},${q.y})`); });
    const fmt = (v) => "€" + Math.round(v).toLocaleString("en-US");
    scrubbed.push([sec, (p) => {
      const f = Math.max(0, Math.min(1, (p - 0.08) / 0.75)), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2, a = pt(e), b = pt(Math.min(1, e + 0.01)), ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      plane.setAttribute("transform", `translate(${a.x},${a.y}) rotate(${ang + 45})`); P.style.strokeDashoffset = 1 - e;
      stops.forEach((g, i) => g.classList.toggle("on", e >= [0.02, 0.27, 0.5, 0.74, 0.98][i] - 0.01));
      const now = 32000 - (32000 - 14200) * e; sec.style.setProperty("--e", e); sec.querySelector("#jrNow").textContent = fmt(now); sec.querySelector("#jrSave").textContent = fmt(32000 - now);
    }]);
    io.observe(sec);
  }

  function counters(root) {
    const ob = new IntersectionObserver((es) => es.forEach((en) => { if (!en.isIntersecting) return; ob.disconnect(); root.querySelectorAll("[data-to]").forEach((b) => { const to = +String(b.dataset.to).replace(/,/g, ""), t0 = performance.now(); const f = (n) => { const k = Math.min(1, (n - t0) / 1400), v = to * (1 - Math.pow(1 - k, 4)); b.textContent = Math.round(v).toLocaleString("en-US"); if (k < 1) requestAnimationFrame(f); }; RM ? (b.textContent = b.dataset.to) : requestAnimationFrame(f); }); }), { threshold: 0.3 });
    ob.observe(root);
  }

  /* ---------- boot ---------- */
  function boot() {
    document.documentElement.classList.add("fx-on");
    if (THEME === "dd") {
      shader(document.querySelector(".dhero")); kinetic(document.getElementById("hTitle"), 0.15);
      ticker(document.querySelector(".dhero"), ["Deal sourcing", "12-department due diligence", "Stock DD · 3,000 paths", "Credit committee", "Live DCF model", "Shadow rating", "Recovery waterfall", "Quality of earnings", "LBO returns"]);
      ddRiver(document.getElementById("firm"));
    } else {
      shader(document.querySelector(".hero")); kinetic(document.querySelector(".hero h1"), 0.15);
      ticker(document.querySelector(".hero"), ["All-in prices", "Verified clinics", "True cost incl. risk", "Quote decoder", "Trip timeline", "Care phrasebook", "Recovery log", "Home-doctor handover", "EU refund letter"]);
      mbJourney(document.getElementById("how"));
    }
    progress(); reveal(); hover(); scrub();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();

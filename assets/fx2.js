/* fx2: second design layer. Theme from <html data-fx2="night|sunrise|studio">.
   Ambient drifting colour field, film grain, cursor light + ring, glass cards with a light-tracking edge,
   3D tilt, intro curtain (once per session), section meter, animated empty states. Respects reduced motion. */
(function () {
  const H = document.documentElement, T = H.dataset.fx2 || "studio";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches, FINE = matchMedia("(pointer: fine)").matches;
  const make = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.setAttribute("aria-hidden", "true"); d.innerHTML = html; document.body.appendChild(d); return d; };

  function intro() {
    if (RM) return; try { if (sessionStorage.getItem("fx2i_" + T)) return; sessionStorage.setItem("fx2i_" + T, 1); } catch (e) {}
    const txt = { night: "Diligence <em>Desk.</em>", paper: "Diligence <em>Desk.</em>", sunrise: "Medi<em>Bridge.</em>", studio: "Aryan <em>Kothari.</em>" }[T];
    const el = make("fx2-intro", `<b>${txt}</b>`); setTimeout(() => el.remove(), 2000);
  }

  function ambient() { const bg = make("fx2-bg", "<i></i><i></i><i></i><i></i>"); document.body.prepend(bg); make("fx2-grain"); }

  function cursor() {
    if (!FINE || RM) return;
    const spot = make("fx2-spot"), dot = make("fx2-dot");
    let x = innerWidth / 2, y = innerHeight / 3, sx = x, sy = y, dx = x, dy = y;
    addEventListener("pointermove", (e) => { x = e.clientX; y = e.clientY; H.classList.add("fx2-on"); }, { passive: true });
    document.addEventListener("pointerover", (e) => dot.classList.toggle("big", !!e.target.closest("a,button,[role=tab],input[type=range],label,summary,[data-tool],[data-open]")));
    (function loop() { sx += (x - sx) * 0.08; sy += (y - sy) * 0.08; dx += (x - dx) * 0.35; dy += (y - dy) * 0.35;
      spot.style.transform = `translate3d(${sx}px,${sy}px,0)`; dot.style.transform = `translate3d(${dx}px,${dy}px,0)`; requestAnimationFrame(loop); })();
  }

  const GLASS = ".card,.dcard,.lab,.mini,.os-k>div,.labk>div,.dd-k>div,.tile,.dest";
  function glass() {
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest && e.target.closest(GLASS); if (!c) return;
      if (!c.classList.contains("fx2-glass")) c.classList.add("fx2-glass");
      const r = c.getBoundingClientRect(); c.style.setProperty("--gx", e.clientX - r.left + "px"); c.style.setProperty("--gy", e.clientY - r.top + "px");
    }, { passive: true });
  }

  const TILT = ".dest,.tile,.mini,#firm .card,#plans .card,.firm-grid>*,.os-nav button,.stepgrid>*";
  function tilt() {
    if (!FINE || RM) return; let cur = null;
    document.addEventListener("pointermove", (e) => {
      const c = e.target.closest && e.target.closest(TILT);
      if (cur && cur !== c) { cur.style.transform = ""; cur = null; }
      if (!c) return; cur = c; c.classList.add("fx2-tilt");
      const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg) translateZ(6px)`;
    }, { passive: true });
  }

  function meter() {
    const secs = [...document.querySelectorAll("main section[id], body > section[id]")].filter((s) => s.offsetHeight > 200 && !s.hidden).slice(0, 10); if (secs.length < 3) return;
    const m = make("fx2-meter"); m.removeAttribute("aria-hidden"); m.setAttribute("aria-label", "Sections");
    const name = (s) => ((s.querySelector("h2,h1") || {}).textContent || s.id).replace(/\s+/g, " ").trim().slice(0, 28);
    m.innerHTML = secs.map((s) => `<a href="#${s.id}"><span>${name(s)}</span></a>`).join("");
    const links = [...m.children], io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { const i = secs.indexOf(en.target); links.forEach((l, k) => l.classList.toggle("on", k === i)); } }), { rootMargin: "-45% 0px -50% 0px" });
    secs.forEach((s) => io.observe(s));
  }

  // animated empty states: a sonar that "searches" while the desk waits for input
  function sonar() {
    const col = T === "night" ? ["#8b7bff", "#5fd6ff", "#e8b44a"] : T === "paper" ? ["#2f5d8c", "#6b9bc3", "#b87333"] : ["#ff5a36", "#2aa198", "#ffb347"];
    const svg = () => { const pts = [[120, 140], [270, 110], [300, 250], [150, 280], [210, 190], [90, 220]];
      return `<svg class="fx2-sonar" viewBox="0 0 400 400" aria-hidden="true"><defs><radialGradient id="sg${T}"><stop offset="0" stop-color="${col[0]}" stop-opacity=".55"/><stop offset="1" stop-color="${col[0]}" stop-opacity="0"/></radialGradient><linearGradient id="sw${T}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${col[1]}" stop-opacity="0"/><stop offset="1" stop-color="${col[1]}" stop-opacity=".55"/></linearGradient></defs>
        ${[60, 110, 160].map((r) => `<circle cx="200" cy="200" r="${r}" fill="none" stroke="${col[0]}" stroke-opacity=".22" stroke-dasharray="2 6"/>`).join("")}
        <line x1="40" y1="200" x2="360" y2="200" stroke="${col[0]}" stroke-opacity=".12"/><line x1="200" y1="40" x2="200" y2="360" stroke="${col[0]}" stroke-opacity=".12"/>
        <g class="sw"><path d="M200 200 L360 200 A160 160 0 0 0 313 87 Z" fill="url(#sw${T})"/></g>
        ${pts.map(([x, y], i) => { const a = (Math.atan2(y - 200, x - 200) + 2 * Math.PI) % (2 * Math.PI), del = -(4.5 - (a / (2 * Math.PI)) * 4.5); return `<g><circle cx="${x}" cy="${y}" r="16" fill="url(#sg${T})" class="ping" style="animation-delay:${(4.5 + del).toFixed(2)}s"/><circle cx="${x}" cy="${y}" r="4" fill="${i % 3 === 2 ? col[2] : col[1]}" class="ping" style="animation-delay:${(4.5 + del).toFixed(2)}s"/></g>`; }).join("")}
        <circle cx="200" cy="200" r="6" fill="${col[2]}"/></svg>`; };
    document.querySelectorAll(".card.empty").forEach((c) => { if (!c.querySelector(".fx2-sonar")) c.insertAdjacentHTML("afterbegin", svg()); });
  }

  function waves() {
    if (T !== "sunrise") return;
    document.querySelectorAll("main > section.sec, body > section.sec").forEach((s, i) => { if (i === 0 || i % 2) return;
      s.insertAdjacentHTML("beforebegin", `<svg class="fx2-wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30 C 240 0, 480 60, 720 30 S 1200 0, 1440 30" fill="none" stroke="url(#wv${i})" stroke-width="2"/><defs><linearGradient id="wv${i}"><stop offset="0" stop-color="#ff5a36" stop-opacity="0"/><stop offset=".5" stop-color="#ff5a36" stop-opacity=".5"/><stop offset="1" stop-color="#2aa198" stop-opacity="0"/></linearGradient></defs></svg>`); });
  }

  function boot() {
    intro(); ambient(); cursor(); glass(); tilt(); meter(); sonar(); waves();
    new MutationObserver(() => sonar()).observe(document.body, { childList: true, subtree: true });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();

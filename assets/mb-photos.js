/* MediBridge photos + map.
   Photos: each city's lead image from Wikipedia / Wikimedia Commons (free licences), fetched in the browser,
   faded in over the illustration (which stays as the fallback). Coordinates come from the same call.
   Map: Leaflet with pins for the destination hubs, and for every package after a search. */
(function () {
  const cache = new Map();
  const first = (s) => String(s || "").split(/[·,\/]| - /)[0].trim();
  const FIX = { "Tijuana": "Tijuana", "Abu Dhabi": "Abu Dhabi", "Seoul": "Seoul", "Singapore": "Singapore", "San José": "San José, Costa Rica", "Warsaw": "Warsaw", "Delhi": "Delhi", "Cancún": "Cancún" };
  async function sum(title) {
    const r = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title.replace(/ /g, "_")), { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error("no page"); return r.json();
  }
  function info(city, country) {
    const c = first(city) || country, key = (c + "|" + country).toLowerCase();
    if (!cache.has(key)) cache.set(key, (async () => {
      for (const t of [FIX[c] || c, `${c}, ${country}`, country]) {
        try { const d = await sum(t); const img = (d.originalimage || d.thumbnail || {}).source; if (img && d.type !== "disambiguation") {
          const big = d.thumbnail ? d.thumbnail.source.replace(/\/(\d+)px-/, "/1280px-") : img;
          return { img: (d.originalimage && d.originalimage.width < 1280) ? img : big, thumb: d.thumbnail ? d.thumbnail.source.replace(/\/(\d+)px-/, "/500px-") : img, lat: d.coordinates && d.coordinates.lat, lon: d.coordinates && d.coordinates.lon, url: d.content_urls && d.content_urls.desktop.page, title: d.title }; } } catch (e) {}
      }
      return null;
    })());
    return cache.get(key);
  }
  window.MBPhoto = { info };

  /* 1. photos over every illustration */
  if (window.Places && Places.art && !Places.__ph) {
    const orig = Places.art; Places.__ph = 1;
    Places.art = (country, city) => orig(country, city) + `<img class="mb-ph" data-ph="${String(city || "").replace(/"/g, "")}|${String(country || "").replace(/"/g, "")}" alt="" loading="lazy" decoding="async">`;
  }
  const io = new IntersectionObserver((es) => es.forEach(async (e) => {
    if (!e.isIntersecting) return; const im = e.target; io.unobserve(im);
    const [city, country] = im.dataset.ph.split("|"), d = await info(city, country); if (!d) return;
    const big = im.closest(".d-art, .dd-hero") && !im.closest(".cmpgrid");
    im.onload = () => im.classList.add("on"); im.onerror = () => { if (!im.dataset.r) { im.dataset.r = 1; im.src = d.img; } }; im.src = big ? d.img : d.thumb; im.title = "Photo: Wikimedia Commons";
  }), { rootMargin: "300px" });
  const scan = () => document.querySelectorAll("img.mb-ph:not([data-seen])").forEach((im) => { im.dataset.seen = 1; io.observe(im); });

  /* 2. maps */
  const loadLeaflet = () => window.L ? Promise.resolve() : new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
  const pin = (label, hot) => L.divIcon({ className: "mb-pin" + (hot ? " hot" : ""), html: `<span>${label}</span><i></i>`, iconSize: null, iconAnchor: [0, 0] });
  function mapIn(host) {
    const m = L.map(host, { scrollWheelZoom: false, worldCopyJump: true, zoomControl: true, attributionControl: true }).setView([30, 40], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · photos Wikimedia Commons', className: "mb-tiles" }).addTo(m);
    return m;
  }
  const popup = (d, title, sub, btn) => `<div class="mb-pop">${d && d.thumb ? `<img src="${d.thumb}" alt="">` : ""}<b>${title}</b><span>${sub}</span>${btn || ""}</div>`;

  async function destMap() {
    const host = document.getElementById("destMap"); if (!host || typeof DEST === "undefined") return;
    await loadLeaflet(); const m = mapIn(host), pts = [];
    for (const [country, cities] of DEST.slice(0, 12)) {
      const d = await info(cities, country); if (!d || d.lat == null) continue; pts.push([d.lat, d.lon]);
      L.marker([d.lat, d.lon], { icon: pin(country) }).addTo(m).bindPopup(popup(d, country, cities, `<button class="btn sm primary" data-dpick="${country}">See packages →</button>`), { maxWidth: 260 });
    }
    if (pts.length) m.fitBounds(pts, { padding: [40, 40] });
    host.addEventListener("click", (e) => { const b = e.target.closest("[data-dpick]"); if (b) { const c = document.querySelector(`#dests [data-d="${b.dataset.dpick}"]`); if (c) c.click(); } });
  }

  let resMap = null, resLayer = null;
  async function resultsMap() {
    if (typeof ALL === "undefined" || !ALL.length) return;
    let host = document.getElementById("resMap");
    if (!host) { const list = document.getElementById("list"); if (!list) return; list.insertAdjacentHTML("beforebegin", '<div class="mb-mapwrap res"><div id="resMap"></div></div>'); host = document.getElementById("resMap"); }
    await loadLeaflet(); if (!resMap) resMap = mapIn(host); if (resLayer) resLayer.remove(); resLayer = L.layerGroup().addTo(resMap);
    const fmt = typeof m === "function" ? m : (v) => "$" + Math.round(v);
    const pts = []; const cheapest = Math.min(...ALL.map((p) => p.price || Infinity));
    await Promise.all(ALL.map(async (p) => { const d = await info(p.city, p.country); if (!d || d.lat == null) return; pts.push([d.lat, d.lon]);
      L.marker([d.lat, d.lon], { icon: pin(fmt(p.price), p.price === cheapest) }).addTo(resLayer).bindPopup(popup(d, `${p.city}, ${p.country}`, `${fmt(p.price)} all-in · ${Math.round(p.nights)} nights`, `<button class="btn sm primary" data-open="${p.id}">Open package →</button>`), { maxWidth: 260 }); }));
    setTimeout(() => { resMap.invalidateSize(); if (pts.length) resMap.fitBounds(pts, { padding: [50, 50], maxZoom: 6 }); }, 50);
  }
  function late() {
  if (typeof draw === "function") { const d0 = draw; window.draw = function () { const r = d0.apply(this, arguments); resultsMap(); return r; }; }
  // the map's "Open package" button reuses the list's own handler when it bubbles through #list; handle it here too
  document.addEventListener("click", (e) => { const b = e.target.closest(".mb-pop [data-open]"); if (b && typeof openDeal === "function" && typeof ALL !== "undefined") openDeal(ALL.find((p) => p.id === b.dataset.open)); });

  const dm = document.getElementById("destMap");
  let started = false; const go = () => { if (started) return; started = true; destMap().catch((e) => console.warn("[MediBridge map]", e)); };
  if (dm) { new IntersectionObserver((es, o) => { if (es.some((x) => x.isIntersecting)) { o.disconnect(); go(); } }, { rootMargin: "600px" }).observe(dm); setTimeout(go, 2500); }
  scan();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", late) : late();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();

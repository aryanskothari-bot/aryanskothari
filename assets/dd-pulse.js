/* Deal sourcing · live deal & news pulse.
   Live European situations from the web: takeover talks, strategic reviews, announced bids, carve-outs,
   activist campaigns, refinancing or distress, IPO plans. After a sourcing run it switches to news on that
   company. Each situation links straight into the desks (find buyers, company DD, credit DD). */
(function () {
  const { ask, esc, safeUrl, store, toast } = App;
  const $ = (id) => document.getElementById(id);
  const box = $("pOut"); if (!box) return;
  const TY = { "Takeover talks": "#123a63", "Strategic review": "#6b9bc3", "Announced bid": "#1f6f54", "Carve-out / disposal": "#b87333", "Activist": "#c2413b", "Refinancing / distress": "#ff4d6d", "IPO / listing": "#8fa9c6", "Merger completed": "#7fd6a8" };
  const col = (t) => TY[t] || "#123a63";
  let ITEMS = [], filt = "", focus = null, busy = false;
  const today = new Date().toISOString().slice(0, 10);

  async function load(force) {
    if (busy) return; busy = true;
    const sec = $("pSec").value, cty = $("pCty").value, key = `pulse_${focus || ""}_${sec}_${cty}`, c = store.get(key, null);
    if (!force && c && Date.now() - c.t < 6 * 3600e3) { ITEMS = c.items; draw(c.sources); busy = false; return; }
    box.innerHTML = `<div class="pl-load">${Array.from({ length: 4 }, (_, i) => `<div class="sk" style="height:118px;animation-delay:${i * 0.1}s"></div>`).join("")}</div>`;
    const scope = focus ? `about ${focus} (the company itself, its competitors and any deal involving it)` : `in ${cty === "Europe" ? "Europe" : cty}${sec ? `, ${sec} sector` : ""}`;
    try {
      const r = await ask(`You are an M&A news desk. Today is ${today}. From the live web results ONLY, list current deal situations ${scope} from roughly the last 60 days: takeover talks or rumours, companies exploring a sale or under strategic review, announced bids not yet closed, carve-outs and disposals, activist campaigns, refinancing or distress, IPO plans${focus ? ", plus material company news (results, guidance, management change, litigation)" : ""}. Never invent a situation; if fewer exist, return fewer. Mark rumours as rumours.
Return ONLY JSON: {"items":[{"type":"Takeover talks|Strategic review|Announced bid|Carve-out / disposal|Activist|Refinancing / distress|IPO / listing|Merger completed|Company news","headline":"max 12 words","target":"company the situation is about","counterparty":"bidder, buyer or other party, or ''","country":"","sector":"","date":"YYYY-MM-DD or month year","status":"rumour|reported|confirmed|announced","likelihood":0-100 (chance it completes or happens; announced bids high, rumours lower),"size":"deal or company value if reported, else ''","why":"why it matters for a dealmaker, max 22 words","next":"what to watch next, max 14 words","url":"source URL from the results"}] (up to 8, most recent first)}`, focus ? `${focus} news merger acquisition takeover talks ${new Date().getFullYear()}` : `Europe M&A takeover talks strategic review exploring sale bid ${cty !== "Europe" ? cty : ""} ${sec} this week`);
      ITEMS = (r.data.items || []).filter((x) => x && x.headline); store.set(key, { t: Date.now(), items: ITEMS, sources: r.sources }); draw(r.sources);
    } catch (e) { box.innerHTML = `<div class="err" role="alert">${esc(e.message || "Could not load the news pulse.")} <button class="btn sm" id="pRetry">Try again</button></div>`; $("pRetry").onclick = () => load(true); }
    busy = false;
  }

  function draw(sources) {
    if (!ITEMS.length) { box.innerHTML = `<p class="labx">No live situations found${focus ? " for " + esc(focus) : ""} in recent public news.</p>`; return; }
    const types = [...new Set(ITEMS.map((x) => x.type))], list = ITEMS.filter((x) => !filt || x.type === filt);
    const C = 2 * Math.PI * 16;
    box.innerHTML = `${focus ? `<div class="pl-focus">News & situations: <b>${esc(focus)}</b> <button class="btn sm" id="pAll">Back to all Europe</button></div>` : ""}
      <div class="pl-chips"><button class="${!filt ? "on" : ""}" data-pf="">All · ${ITEMS.length}</button>${types.map((t) => `<button class="${filt === t ? "on" : ""}" data-pf="${esc(t)}"><i style="background:${col(t)}"></i>${esc(t)} · ${ITEMS.filter((x) => x.type === t).length}</button>`).join("")}</div>
      <div class="pl-grid">${list.map((x, i) => { const L = Math.max(0, Math.min(100, +x.likelihood || 0)), u = safeUrl(x.url); return `<article class="pl-card" style="--c:${col(x.type)};animation-delay:${i * 0.06}s">
        <div class="pl-top"><span class="pl-type">${esc(x.type)}</span><span class="pl-st ${esc(x.status || "")}">${esc(x.status || "")}</span><span class="pl-date">${esc(x.date || "")}</span></div>
        <h4>${esc(x.headline)}</h4>
        <div class="pl-who"><b>${esc(x.target || "")}</b>${x.counterparty ? `<span>⇄</span><b>${esc(x.counterparty)}</b>` : ""}${x.size ? `<em>${esc(x.size)}</em>` : ""}</div>
        <div class="pl-mid"><svg viewBox="0 0 40 40" width="46" aria-label="Likelihood ${L}%"><circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="4"/><circle cx="20" cy="20" r="16" fill="none" stroke="${col(x.type)}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * L) / 100} ${C}" transform="rotate(-90 20 20)" class="pl-ring"/><text x="20" y="24" text-anchor="middle" font-size="11" font-weight="700">${L}</text></svg><p>${esc(x.why || "")}<small>Watch: ${esc(x.next || "")}</small></p></div>
        <div class="pl-act"><button class="btn sm" data-pa="buyers" data-co="${esc(x.target || "")}">Find buyers</button><button class="btn sm" data-pa="dd" data-co="${esc(x.target || "")}" data-by="${esc(x.counterparty || "")}">Company DD</button><button class="btn sm" data-pa="credit" data-co="${esc(x.target || "")}">Credit DD</button>${u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ""}</div></article>`; }).join("")}</div>
      <p class="note">From public news found by the agents; rumours are labelled. Likelihood is the agents' estimate, not a forecast. Nothing here is investment advice.</p>`;
  }

  box.addEventListener("click", (e) => {
    const f = e.target.closest("[data-pf]"); if (f) { filt = f.dataset.pf; draw(); return; }
    if (e.target.id === "pAll") { focus = null; filt = ""; load(); return; }
    const a = e.target.closest("[data-pa]"); if (!a) return; const co = a.dataset.co; if (!co) return toast("No company named");
    if (a.dataset.pa === "buyers") { $("co").value = co; document.querySelector('[data-m="buyers"]').click(); $("searchForm").requestSubmit(); $("s-app").scrollIntoView({ behavior: "smooth" }); }
    if (a.dataset.pa === "dd") DD.goCompany(co, a.dataset.by || "");
    if (a.dataset.pa === "credit") { DD.show("credit", true); $("fCo").value = co; $("fForm").requestSubmit(); }
  });
  $("pGo").onclick = () => load(true); $("pSec").onchange = () => load(); $("pCty").onchange = () => load();
  window.addEventListener("dd:sourcing-done", (ev) => { const S = ev.detail; focus = (S.profile && S.profile.name) || S.co; filt = ""; load(); });
  // load when the sourcing desk is first seen, not on page load of other desks
  let started = false; const go = () => { if (!started && !$("d-sourcing").hidden) { started = true; load(); } };
  window.addEventListener("dd:tab", (e) => e.detail === "sourcing" && setTimeout(go, 50)); setTimeout(go, 600);
})();

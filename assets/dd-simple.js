/* Simple layer for every desk: after a run, the answer comes first in plain English.
   One sentence, a green/amber/red verdict, three traffic lights and "what next" buttons.
   The full analysis stays below, folded to a preview with "Show the full analysis". */
(function () {
  const { esc } = App;
  const $ = (id) => document.getElementById(id);
  const C = { green: "#1f6f54", amber: "#d49a2a", red: "#c2413b" };
  const light = (label, value, rag, hint) => `<div class="sv-l ${rag}"><i></i><div><small>${esc(label)}</small><b>${value}</b>${hint ? `<em>${esc(hint)}</em>` : ""}</div></div>`;
  const pc = (v) => (v == null || !isFinite(v) ? "n/a" : Math.round(v * 100) + "%");

  function mount(outId, html) {
    const out = $(outId); if (!out) return;
    let card = $(outId + "-sv"); if (!card) { card = document.createElement("div"); card.id = outId + "-sv"; out.parentNode.insertBefore(card, out); }
    card.innerHTML = html;
    out.classList.add("sv-fold"); out.classList.remove("sv-open");
    let btn = $(outId + "-svb"); if (!btn) { btn = document.createElement("button"); btn.id = outId + "-svb"; btn.type = "button"; btn.className = "sv-more"; out.parentNode.insertBefore(btn, out.nextSibling); }
    btn.textContent = "Show the full analysis ▾"; btn.hidden = false;
    btn.onclick = () => { const open = out.classList.toggle("sv-open"); btn.textContent = open ? "Hide the full analysis ▴" : "Show the full analysis ▾"; if (!open) card.scrollIntoView({ behavior: "smooth", block: "start" }); };
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const shell = (kind, title, sentence, rag, verdict, lights, actions) => `<section class="sv ${rag}"><div class="sv-top"><span class="sv-k">${kind}</span><span class="sv-badge">${verdict}</span></div>
    <h3>${title}</h3><p class="sv-s">${sentence}</p><div class="sv-ls">${lights.join("")}</div>${actions ? `<div class="sv-a"><span>What next?</span>${actions}</div>` : ""}</section>`;

  /* 01 · sourcing */
  window.addEventListener("dd:sourcing-done", (e) => {
    const S = e.detail; if (!S || !S.cands) return; const tot = typeof total === "function" ? total : (c) => c.score || 0;
    const top = [...S.cands].sort((a, b) => tot(b) - tot(a)), best = top[0]; if (!best) return;
    const sc = Math.round(tot(best)), rag = sc >= 70 ? "green" : sc >= 55 ? "amber" : "red", buyers = S.mode !== "targets";
    mount("out", shell("Deal sourcing", `Best ${buyers ? "buyer" : "target"} for ${esc((S.profile && S.profile.name) || S.co)}: <em>${esc(best.name)}</em>`,
      `Out of ${S.cands.length} names, <b>${esc(top.slice(0, 3).map((c) => c.name).join(", "))}</b> fit best. ${esc(best.thesis || best.rationale || "")}`, rag, rag === "green" ? "Strong fit" : rag === "amber" ? "Decent fit" : "Weak field",
      [light("Best match score", sc + "/100", rag), light("Names found", S.cands.length, S.cands.length >= 6 ? "green" : "amber"), light("Strong fits (70+)", top.filter((c) => tot(c) >= 70).length, top.some((c) => tot(c) >= 70) ? "green" : "amber")],
      `<button class="btn sm" data-sv="dd" data-co="${esc((S.profile && S.profile.name) || S.co)}" data-by="${esc(buyers ? best.name : "")}">Due diligence on the deal</button><button class="btn sm" data-sv="credit" data-co="${esc(buyers ? best.name : (S.profile && S.profile.name) || S.co)}">Can the buyer pay? (credit)</button>`));
  });

  /* 02 · company DD */
  window.addEventListener("dd:company-done", (e) => {
    const S = e.detail, ic = (S && S.ic) || {}; if (!ic.verdict) return;
    const rag = /do not/i.test(ic.verdict) ? "red" : /condition/i.test(ic.verdict) ? "amber" : "green", R = S.rag || {}, cnt = (c) => Object.values(R).filter((x) => x === c).length;
    const flag = (ic.top_flags || [])[0];
    mount("cOut", shell("Company due diligence", `${esc(S.co)}: <em>${esc(ic.verdict)}</em>`, `${esc(ic.headline || ic.summary || "")}${flag ? ` Biggest worry: <b>${esc(flag)}</b>.` : ""}`, rag, rag === "green" ? "Go" : rag === "amber" ? "Go, with conditions" : "Walk away",
      [light("Overall score", ic.score != null ? ic.score + "/100" : "n/a", rag), light("Teams happy", cnt("green") + " of " + Object.keys(R).length, cnt("green") >= Object.keys(R).length / 2 ? "green" : "amber"), light("Red flags", cnt("red"), cnt("red") ? "red" : "green")],
      `<button class="btn sm" data-sv="credit" data-co="${esc(S.co)}">Check its debt (credit)</button><button class="btn sm" data-sv="model" data-co="${esc(S.co)}">What is it worth? (model)</button>`));
  });

  /* 03 · stock DD */
  window.addEventListener("dd:stock-done", (e) => {
    const S = e.detail, v = S.view || {}, k = S.k || {}, q = S.q || {}, base = ((S.r || {}).scenarios || {}).base || {};
    const rag = v.rag || (v.total >= 65 ? "green" : v.total >= 45 ? "amber" : "red"), up = k.mc ? k.mc.pUp : null, tgt = +base.target, ret = tgt && k.last ? tgt / k.last - 1 : null;
    mount("kOut", shell("Stock due diligence", `${esc(q.name || q.symbol || "")}: <em>${esc(v.label || "")}</em>`,
      `Over the next six months the most likely price is around <b>${tgt ? (q.currency || "") + " " + tgt.toFixed(2) : "n/a"}</b>${ret != null ? ` (${ret >= 0 ? "+" : ""}${Math.round(ret * 100)}% from today)` : ""}. The stock moves about ${pc(k.vol)} a year, so expect swings.`, rag, rag === "green" ? "Looks attractive" : rag === "amber" ? "Mixed picture" : "Be careful",
      [light("Desk score", v.total != null ? Math.round(v.total) + "/100" : "n/a", rag), light("Chance it's higher in 6 months", pc(up), up >= 0.55 ? "green" : up >= 0.45 ? "amber" : "red"), light("How bumpy", pc(k.vol) + " a year", k.vol < 0.25 ? "green" : k.vol < 0.4 ? "amber" : "red", k.vol < 0.25 ? "calm" : k.vol < 0.4 ? "normal" : "very volatile")],
      `<button class="btn sm" data-sv="model" data-co="${esc(q.name || q.symbol || "")}">What is it worth? (model)</button><button class="btn sm" data-sv="dd" data-co="${esc(q.name || "")}">Full company DD</button>`));
  });

  /* 04 · credit DD */
  window.addEventListener("dd:credit-done", (e) => {
    const S = e.detail, c = S.c || {}, M = S.m || {}, F = S.f || {}; if (!M) return;
    const dec = c.decision || c.verdict || "", rag = /decline/i.test(dec) ? "red" : /condition/i.test(dec) ? "amber" : "green";
    const lev = M.nlev, icr = M.icr, rating = (M.rating && (M.rating.label || M.rating)) || "n/a";
    mount("fOut", shell("Credit due diligence", `Lend to ${esc(F.name || S.co)}? <em>${esc(dec || "n/a")}</em>`, `${esc(c.headline || c.summary || "")} Our estimated rating <b>${esc(String(rating))}</b>.`, rag, rag === "green" ? "Lend" : rag === "amber" ? "Lend, with conditions" : "Don't lend",
      [light("Debt ÷ yearly profit", lev == null ? "n/a" : lev < 0 ? "net cash" : lev.toFixed(1) + "x", lev < 3 ? "green" : lev < 5 ? "amber" : "red", "below 3x is comfortable"), light("Profit ÷ interest bill", icr == null ? "n/a" : icr.toFixed(1) + "x", icr >= 4 ? "green" : icr >= 2 ? "amber" : "red", "above 4x is comfortable"), light("Chance of default (1 year)", M.pd != null ? (M.pd * 100).toFixed(1) + "%" : "n/a", M.pd < 0.01 ? "green" : M.pd < 0.04 ? "amber" : "red")],
      `<button class="btn sm" data-sv="analyst">Add to my loan book</button><button class="btn sm" data-sv="dd" data-co="${esc(F.name || S.co)}">Full company DD</button>`));
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sv]"); if (!b) return; const co = b.dataset.co || "";
    if (b.dataset.sv === "dd") DD.goCompany(co, b.dataset.by || "");
    if (b.dataset.sv === "credit") { DD.show("credit", true); $("fCo").value = co; $("fForm").requestSubmit(); }
    if (b.dataset.sv === "model") { DD.show("model", true); $("mCo").value = co; $("mForm").requestSubmit(); }
    if (b.dataset.sv === "analyst") DD.show("analyst", true);
  });
})();

/* Extras for every desk:
   1. "What the market thinks": credit ratings, analyst consensus and expert views (like a terminal's ratings page), compared with our verdict
   2. Trust line: data date, confidence, sources read, estimated figures
   3. Export any answer as PDF or Excel
   4. Comparable companies & past deal prices on the Model desk
   5. Full deal check: one company through every desk, one final page
   6. "See an example" + a reality check of known past cases
   7. Progress pill while agents work, and "Pro tools" switch on the Credit analyst desk */
(function () {
  const { esc, safeUrl, ask, toast } = App;
  const $ = (id) => document.getElementById(id);
  const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const num = (v) => (v == null || v === "" || !isFinite(+v) ? null : +v);
  const f1 = (v) => (v == null ? "n/a" : (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-GB") : (+v).toFixed(1)));
  const med = (a) => { a = a.filter((x) => x != null && x > 0).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const LAST = {}; // desk -> {co, ours, card, out, S, market, comps}

  /* ---------------- 1. market view ---------------- */
  const FOCUS = {
    sourcing: ["Focus on takeover interest: sale rumours, possible buyers named by the press or analysts, and what the owners have said.", "takeover bid sale rumours possible buyers analyst"],
    company: ["Cover credit ratings, the analyst consensus and what experts say about the business.", "credit rating analyst consensus target price outlook"],
    stock: ["Focus on the analyst consensus: how many buy, hold and sell recommendations, and the average target price.", "analyst consensus buy hold sell target price"],
    credit: ["Focus on credit ratings and outlooks from S&P, Moody's, Fitch, Scope and others, and what bond investors say.", "credit rating S&P Moody's Fitch outlook bonds"],
    model: ["Focus on the analyst consensus target price and what analysts think the company is worth.", "analyst consensus target price valuation"],
    analyst: ["Focus on credit ratings and outlooks from S&P, Moody's, Fitch, Scope and others, and what bond investors say.", "credit rating S&P Moody's Fitch outlook"],
  };
  const CACHE = {};
  async function market(desk, co, ours) {
    const key = desk + "|" + co.toLowerCase(); if (CACHE[key]) return CACHE[key];
    const [focus, q] = FOCUS[desk] || FOCUS.company;
    const r = await ask(`You are a market-data researcher. For the company "${co}", report what OUTSIDE experts currently say, using ONLY the live web results. ${focus} Our desk's own conclusion is: "${ours}".
Return ONLY JSON: {"ratings":[{"agency":"S&P|Moody's|Fitch|Scope|DBRS|other","rating":"","outlook":"stable|positive|negative|watch","date":"month year"}] (only real public ratings found in the results, [] if none),"consensus":{"analysts":n,"buy":n,"hold":n,"sell":n,"target":n,"currency":"","price":n} (null if not listed or not in the results),"views":[{"who":"bank, broker, agency or newspaper","view":"max 18 words","stance":"positive|neutral|negative","date":"month year"}] (3 to 5, most recent first),"compare":"agree|partly|disagree","why":"max 22 words: how the outside view compares with ours"}. Never invent a rating or a number: leave it out if it is not in the results.`, `${co} ${q}`);
    const d = r.data || {}; d.sources = (r.sources || []).filter((s) => safeUrl(s.url));
    return (CACHE[key] = d);
  }
  const STC = { positive: "green", neutral: "amber", negative: "red", stable: "amber", watch: "red" };
  function marketHTML(d, ours) {
    const R = (d.ratings || []).filter((x) => x && x.rating), C = d.consensus, V = (d.views || []).filter((x) => x && x.view);
    const cn = C && (num(C.buy) || num(C.hold) || num(C.sell)) ? C : null, tot = cn ? (num(cn.buy) || 0) + (num(cn.hold) || 0) + (num(cn.sell) || 0) : 0;
    const up = cn && num(cn.target) && num(cn.price) ? cn.target / cn.price - 1 : null;
    const cmp = { agree: ["green", "Market agrees with us"], partly: ["amber", "Market partly agrees"], disagree: ["red", "Market sees it differently"] }[d.compare] || ["amber", "Market view"];
    const sum = [R[0] ? `${esc(R[0].agency)} <b>${esc(R[0].rating)}</b> (${esc(R[0].outlook || "n/a")})` : "Not rated", cn ? `Analysts: <b>${num(cn.buy) || 0} buy · ${num(cn.hold) || 0} hold · ${num(cn.sell) || 0} sell</b>` : "", cn && num(cn.target) ? `target ${esc(cn.currency || "")} ${f1(cn.target)}` : ""].filter(Boolean).join(" · ");
    return `<p class="mk-sum">${sum}</p><div class="mk-c ${cmp[0]}"><span>${cmp[1]}</span><p>${esc(d.why || "")}</p></div><details class="mk-d"><summary>See ratings, analysts and expert views</summary><div class="mk-g">
      <div class="mk-b"><small>Credit ratings</small>${R.length ? `<table class="mk-t"><tr><th>Agency</th><th>Rating</th><th>Outlook</th><th>Since</th></tr>${R.map((x) => `<tr><td>${esc(x.agency)}</td><td><b>${esc(x.rating)}</b></td><td><span class="mk-o ${STC[String(x.outlook).toLowerCase()] || "amber"}">${esc(x.outlook || "n/a")}</span></td><td>${esc(x.date || "")}</td></tr>`).join("")}</table>` : `<p class="mk-n">No public rating found (often the case for smaller or private companies).</p>`}</div>
      <div class="mk-b"><small>Analyst consensus</small>${cn ? `<div class="mk-bar">${["buy", "hold", "sell"].map((k) => `<i class="${k}" style="flex:${num(cn[k]) || 0}">${num(cn[k]) || ""}</i>`).join("")}</div><p class="mk-l"><span class="buy">Buy</span><span class="hold">Hold</span><span class="sell">Sell</span> · ${tot || num(cn.analysts) || "?"} analysts</p>${num(cn.target) ? `<p class="mk-tg">Average target <b>${esc(cn.currency || "")} ${f1(cn.target)}</b>${up != null ? ` <span class="${up >= 0 ? "pos" : "neg"}">${up >= 0 ? "+" : ""}${Math.round(up * 100)}% vs today</span>` : ""}</p>` : ""}` : `<p class="mk-n">No analyst consensus found (not listed, or not covered).</p>`}</div>
      </div>
      ${V.length ? `<div class="mk-v"><small>What experts say</small>${V.slice(0, 5).map((x) => `<p><i class="${STC[x.stance] || "amber"}"></i><b>${esc(x.who)}</b> ${esc(x.view)} <em>${esc(x.date || "")}</em></p>`).join("")}</div>` : ""}
      ${d.sources && d.sources.length ? `<div class="mk-s">${d.sources.slice(0, 4).map((s) => `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(String(s.title || s.url).slice(0, 44))} ↗</a>`).join("")}</div>` : ""}</details>`;
  }
  async function loadMarket(desk, co, ours, box) {
    box.innerHTML = `<div class="mk"><div class="mk-h"><b>📡 What the market thinks</b><span>ratings · analysts · experts</span></div><div class="mk-load"><i></i>Checking rating agencies and analysts for ${esc(co)}…</div></div>`;
    try { const d = await market(desk, co, ours); if (LAST[desk]) LAST[desk].market = d; box.innerHTML = `<div class="mk"><div class="mk-h"><b>📡 What the market thinks</b><span>as of ${today()}</span></div>${marketHTML(d, ours)}</div>`; }
    catch (e) { box.innerHTML = `<div class="mk"><div class="mk-h"><b>📡 What the market thinks</b></div><p class="mk-n">Couldn't reach outside views right now. <button class="btn sm" type="button">Try again</button></p></div>`; box.querySelector("button").onclick = () => loadMarket(desk, co, ours, box); }
  }

  /* ---------------- 2 + 3. trust line and export ---------------- */
  function trust(S, srcN, est, conf) {
    const c = conf || (srcN >= 8 && est <= 2 ? "high" : srcN >= 4 && est <= 5 ? "medium" : "low");
    return `<div class="tr-l"><span>📅 <b>${today()}</b></span><span class="tr-c ${c === "high" ? "green" : c === "medium" ? "amber" : "red"}">Confidence: <b>${c}</b></span><span>🔗 ${srcN} source${srcN === 1 ? "" : "s"}</span>${est ? `<span>✏️ ${est} estimated</span>` : ""}</div>`;
  }
  function extras(desk, card, out, co, ours, S, srcN, est, conf) {
    let x = card.querySelector(".xt"); if (!x) { x = document.createElement("div"); x.className = "xt"; card.appendChild(x); }
    x.innerHTML = trust(S, srcN, est, conf) + `<div class="xt-a"><button class="btn sm" data-xp="pdf" data-desk="${desk}">⬇ PDF</button><button class="btn sm" data-xp="xls" data-desk="${desk}">⬇ Excel</button></div><div class="xt-m"></div>`;
    LAST[desk] = { co, ours, card, out, S, desk };
    loadMarket(desk, co, ours, x.querySelector(".xt-m"));
  }
  const estN = (...a) => a.reduce((n, x) => n + (Array.isArray(x) ? x.length : 0), 0);
  const ourText = (card) => { const b = card.querySelector(".sv-badge"), h = card.querySelector("h3"); return ((b ? b.textContent + ": " : "") + (h ? h.textContent : "")).replace(/\s+/g, " ").trim(); };
  const later = (fn) => setTimeout(fn, 60);

  window.addEventListener("dd:sourcing-done", (e) => later(() => { const S = e.detail, c = $("out-sv"); if (!c) return; const co = (S.profile && S.profile.name) || S.co; extras("sourcing", c, $("out"), co, ourText(c), S, (S.sources || []).length, 0, S.profile && S.profile.confidence); }));
  window.addEventListener("dd:company-done", (e) => later(() => { const S = e.detail, c = $("cOut-sv"); if (!c) return; extras("company", c, $("cOut"), S.co, ourText(c), S, (S.sources || []).length, estN(S.company && S.company.estimated)); }));
  window.addEventListener("dd:stock-done", (e) => later(() => { const S = e.detail, c = $("kOut-sv"); if (!c) return; const q = S.q || {}; extras("stock", c, $("kOut"), q.name || q.symbol || "", ourText(c), S, (S.sources || []).length + 1, 0); }));
  window.addEventListener("dd:credit-done", (e) => later(() => { const S = e.detail, c = $("fOut-sv"); if (!c) return; const F = S.f || {}; extras("credit", c, $("fOut"), F.name || S.co, ourText(c), S, (S.sources || []).length, estN(F.estimated)); }));

  /* model desk has no answer card: build a small one under the model */
  window.addEventListener("dd:model-done", (e) => later(() => {
    const S = e.detail, d = S.d || {}, mOut = $("mOut"); if (!mOut) return;
    let box = $("mX"); if (!box) { box = document.createElement("div"); box.id = "mX"; mOut.parentNode.insertBefore(box, mOut.nextSibling); }
    const tag = mOut.querySelector(".vtag"), val = mOut.querySelector(".sumhero b");
    const ours = `${tag ? tag.textContent.replace(/\s+/g, " ").trim() : "Value"}; our value ${val ? val.textContent : "n/a"}`;
    box.innerHTML = `<section class="sv amber xcard"><div class="sv-top"><span class="sv-k">Model · checks</span><span class="sv-badge">${esc(tag ? tag.textContent.split("·")[0] : "Value")}</span></div><h3>${esc(d.name || S.co)}: is our value sensible?</h3><p class="sv-s">Compare our model with similar listed companies, past deal prices and what analysts expect.</p><div id="mComps"></div></section>`;
    const card = box.querySelector(".xcard"); extras("model", card, mOut, d.name || S.co, ours, S, (S.sources || []).length, estN(d.estimated));
    comps(S, $("mComps"), val ? val.textContent : "");
  }));

  /* ---------------- 4. comparables ---------------- */
  async function comps(S, box, ourVal) {
    const d = S.d || {}, co = d.name || S.co, cur = d.currency || "";
    box.innerHTML = `<div class="mk-load"><i></i>Finding similar companies and past deal prices…</div>`;
    try {
      const r = await ask(`You are an investment banking analyst building a comparables table for "${co}" (${d.summary || ""}). From the live web results, list 5 similar LISTED companies with their current EV/EBITDA, P/E and EV/Sales multiples, and 3 recent takeovers in the same sector with the EV/EBITDA paid. Use numbers from the results; if a multiple is not available, use 0.
Return ONLY JSON: {"peers":[{"name":"","country":"","ev_ebitda":n,"pe":n,"ev_sales":n}],"deals":[{"target":"","buyer":"","year":"","ev_ebitda":n}],"note":"max 20 words on how comparable they are"}`, `${co} peers comparable companies EV/EBITDA multiples sector acquisitions`);
      const P = (r.data.peers || []).filter((x) => x && x.name), D = (r.data.deals || []).filter((x) => x && x.target);
      const eb = (d.ebitda_m || []).slice(-1)[0], nd = +d.net_debt_m || 0, sh = +d.shares_m || 0, px = +d.price || 0;
      const mP = med(P.map((x) => num(x.ev_ebitda))), mD = med(D.map((x) => num(x.ev_ebitda)));
      const imp = (m) => (m && eb ? (sh > 0 ? (m * eb - nd) / sh : m * eb - nd) : null);
      const vP = imp(mP), vD = imp(mD), ours = parseFloat(String(ourVal).replace(/[^0-9.\-]/g, "")) || null;
      LAST.model && (LAST.model.comps = { P, D, mP, mD, vP, vD });
      const bars = [["Our model (DCF)", ours, "ours"], ["Similar companies", vP, "peer"], ["Past deal prices", vD, "deal"], ...(px && sh > 0 ? [["Today's share price", px, "px"]] : [])].filter((b) => b[1] > 0);
      const mx = Math.max(...bars.map((b) => b[1]), 1);
      box.innerHTML = `<div class="cp">
        <div class="cp-ff"><small>Value ${sh > 0 ? "per share" : "of the equity (m)"}, ${esc(cur)}: four ways</small>${bars.map((b) => `<div class="cp-r ${b[2]}"><span>${b[0]}</span><i style="width:${Math.max(4, (b[1] / mx) * 100)}%"></i><b>${f1(b[1])}</b></div>`).join("")}</div>
        <div class="cp-tw"><table class="mk-t"><tr><th>Similar company</th><th>EV/EBITDA</th><th>P/E</th><th>EV/Sales</th></tr>${P.map((x) => `<tr><td>${esc(x.name)} <em>${esc(x.country || "")}</em></td><td>${num(x.ev_ebitda) ? f1(x.ev_ebitda) + "x" : "–"}</td><td>${num(x.pe) ? f1(x.pe) + "x" : "–"}</td><td>${num(x.ev_sales) ? f1(x.ev_sales) + "x" : "–"}</td></tr>`).join("")}<tr class="md"><td>Middle value</td><td>${mP ? f1(mP) + "x" : "–"}</td><td>${f1(med(P.map((x) => num(x.pe))))}x</td><td>${f1(med(P.map((x) => num(x.ev_sales))))}x</td></tr></table>
        <table class="mk-t"><tr><th>Past deal</th><th>Buyer</th><th>Year</th><th>EV/EBITDA paid</th></tr>${D.map((x) => `<tr><td>${esc(x.target)}</td><td>${esc(x.buyer || "")}</td><td>${esc(x.year || "")}</td><td>${num(x.ev_ebitda) ? f1(x.ev_ebitda) + "x" : "–"}</td></tr>`).join("")}</table></div>
        <p class="mk-n">${esc(r.data.note || "")} Takeovers usually pay more than market multiples (a "control premium").</p></div>`;
    } catch (e) { box.innerHTML = `<p class="mk-n">Couldn't build the comparables right now.</p>`; }
  }

  /* ---------------- export ---------------- */
  const CSS = ["assets/site.css", "assets/dd.css", "assets/fx2.css"].map((h) => `<link rel="stylesheet" href="${new URL(h, location.href)}">`).join("");
  function exportPDF(L) {
    const w = window.open("", "_blank"); if (!w) { toast("Allow pop-ups to save the PDF"); return; }
    const full = L.out ? L.out.cloneNode(true) : null; if (full) { full.classList.remove("sv-fold"); full.querySelectorAll("canvas,button,form,input,select").forEach((n) => n.remove()); }
    const card = L.card.cloneNode(true); card.querySelectorAll("button").forEach((n) => n.remove());
    w.document.write(`<!DOCTYPE html><html data-fx2="paper"><head><meta charset="utf-8"><title>${esc(L.co)}: ${esc(L.desk)} · Diligence Desk</title>${CSS}<style>body{background:#fff;padding:24px;max-width:960px;margin:0 auto}.sv-fold{max-height:none!important;-webkit-mask:none!important;mask:none!important}*{animation:none!important;transition:none!important;opacity:1!important;transform:none!important}@media print{.pb{page-break-before:always}}</style></head><body><p style="font:600 11px monospace;letter-spacing:.12em;color:#b87333">DILIGENCE DESK · ${today()}</p>${card.outerHTML}${full ? `<div class="pb"><h2 style="margin-top:24px">Full analysis</h2>${full.innerHTML}</div>` : ""}<p style="color:#8a97a8;font-size:12px;margin-top:24px">Nothing here is investment advice. Figures come from public sources and may be estimated.</p></body></html>`);
    w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 900);
  }
  function exportXLS(L) {
    const c = L.card, rows = [["Diligence Desk", L.desk], ["Company", L.co], ["Date", today()], ["Verdict", ourText(c)], ["Summary", (c.querySelector(".sv-s") || {}).textContent || ""], []];
    c.querySelectorAll(".sv-l").forEach((l) => rows.push([(l.querySelector("small") || {}).textContent || "", (l.querySelector("b") || {}).textContent || "", l.classList.contains("green") ? "green" : l.classList.contains("red") ? "red" : "amber"]));
    const M = L.market; if (M) { rows.push([], ["MARKET VIEW"]); (M.ratings || []).forEach((r) => rows.push(["Rating " + r.agency, r.rating, r.outlook, r.date])); if (M.consensus) rows.push(["Consensus buy/hold/sell", M.consensus.buy, M.consensus.hold, M.consensus.sell], ["Consensus target", M.consensus.target, M.consensus.currency]); (M.views || []).forEach((v) => rows.push(["View: " + v.who, v.view, v.stance, v.date])); }
    const tbl = (r) => `<table border="1">${r.map((x) => `<tr>${(x || []).map((v) => `<td>${esc(v == null ? "" : v)}</td>`).join("")}</tr>`).join("")}</table>`;
    const extra = [...(L.out ? L.out.querySelectorAll("table") : []), ...c.querySelectorAll(".cp table")].map((t) => `<br>${t.outerHTML}`).join("");
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>${tbl(rows)}${extra}</body></html>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + html], { type: "application/vnd.ms-excel" })); a.download = `${String(L.co).replace(/[^\w-]+/g, "_")}_${L.desk}_${new Date().toISOString().slice(0, 10)}.xls`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-xp]"); if (!b) return; const L = b.dataset.desk === "full" ? FULL : LAST[b.dataset.desk]; if (!L) return; b.dataset.xp === "pdf" ? exportPDF(L) : exportXLS(L); });

  /* ---------------- 5. full deal check ---------------- */
  let FULL = null, running = false;
  const wait = (ev, desk, ms) => new Promise((res) => {
    let done = false; const t0 = Date.now();
    const h = (e) => { if (done) return; done = true; window.removeEventListener(ev, h); clearInterval(iv); res(e.detail); };
    window.addEventListener(ev, h);
    const iv = setInterval(() => { const err = document.querySelector(`#d-${desk} .err`); if (Date.now() - t0 > ms || (err && Date.now() - t0 > 3000)) { done = true; window.removeEventListener(ev, h); clearInterval(iv); res(null); } }, 1000);
  });
  const STEPS = [["sourcing", "🤝", "Who would buy it?"], ["company", "🔍", "Is it worth buying?"], ["credit", "🏦", "Can it carry debt?"], ["stock", "📈", "How do its shares look?"], ["model", "💶", "What is it worth?"]];
  function fullBox() {
    let b = $("fullOut"); if (!b) { b = document.createElement("section"); b.id = "fullOut"; b.className = "wrap fullout"; const first = document.querySelector(".desk"); first.parentNode.insertBefore(b, first); }
    return b;
  }
  function drawFull(st, cur) {
    const b = fullBox();
    b.innerHTML = `<div class="fj"><div class="fj-h"><span class="sv-k">Full deal check</span><h3>${esc(FULL.co)}: one company through every desk</h3><p>Each desk runs in turn. This takes a few minutes; you can watch each desk below.</p></div>
      <ol class="fj-s">${STEPS.map((s, i) => { const r = st[s[0]]; return `<li class="${r ? r.rag : i === cur ? "run" : ""}"><span>${s[1]}</span><b>${s[2]}</b><em>${r ? esc(r.text) : i === cur ? "working…" : i < cur ? "skipped" : "waiting"}</em></li>`; }).join("")}</ol><div id="fjEnd"></div></div>`;
  }
  async function fullCheck(co) {
    if (running) { toast("A full check is already running"); return; }
    running = true; FULL = { co, desk: "full", st: {} }; const st = FULL.st; drawFull(st, 0); fullBox().scrollIntoView({ behavior: "smooth" });
    const rag = (card) => (card && card.classList.contains("red") ? "red" : card && card.classList.contains("green") ? "green" : "amber");
    const take = (id) => { const c = $(id); return c ? { rag: rag(c.querySelector(".sv") || c), text: ourText(c.querySelector(".sv") || c) } : null; };
    // 1 sourcing
    $("uCo").value = co; DD.show("sourcing"); $("co").value = co; const mb = document.querySelector('[data-m="buyers"]'); if (mb) mb.click(); $("searchForm").requestSubmit();
    const S1 = await wait("dd:sourcing-done", "sourcing", 240000); await new Promise((r) => setTimeout(r, 300));
    let buyer = ""; if (S1) { st.sourcing = take("out-sv"); const tot = typeof total === "function" ? total : (c) => c.score || 0; const best = [...(S1.cands || [])].sort((a, b) => tot(b) - tot(a))[0]; buyer = best ? best.name : ""; FULL.buyer = buyer; FULL.buyerScore = best ? Math.round(tot(best)) : null; }
    drawFull(st, 1);
    // 2 company DD
    DD.goCompany(co, buyer); const S2 = await wait("dd:company-done", "company", 360000); await new Promise((r) => setTimeout(r, 300)); if (S2) st.company = take("cOut-sv"); drawFull(st, 2);
    // 3 credit
    DD.show("credit", true); $("fCo").value = co; $("fForm").requestSubmit(); const S3 = await wait("dd:credit-done", "credit", 300000); await new Promise((r) => setTimeout(r, 300)); if (S3) { st.credit = take("fOut-sv"); FULL.lev = S3.m && S3.m.nlev; FULL.rating = S3.m && S3.m.rating && (S3.m.rating.label || S3.m.rating); } drawFull(st, 3);
    // 4 stock (skipped if not listed)
    DD.show("stock", true); $("kSym").value = co; $("kForm").requestSubmit(); const S4 = await wait("dd:stock-done", "stock", 180000); await new Promise((r) => setTimeout(r, 300)); if (S4) st.stock = take("kOut-sv"); drawFull(st, 4);
    // 5 model
    DD.show("model", true); $("mCo").value = co; $("mForm").requestSubmit(); const S5 = await wait("dd:model-done", "model", 300000); await new Promise((r) => setTimeout(r, 600));
    if (S5) { const tag = $("mOut").querySelector(".vtag"), val = $("mOut").querySelector(".sumhero b"); st.model = { rag: tag && tag.classList.contains("green") ? "green" : tag && tag.classList.contains("red") ? "red" : "amber", text: (tag ? tag.textContent : "Value") + (val ? " · " + val.textContent : "") }; FULL.value = val && val.textContent; FULL.vtag = tag && tag.textContent; }
    drawFull(st, 5); finishFull(); running = false;
  }
  function finishFull() {
    const st = FULL.st, R = Object.values(st), reds = R.filter((x) => x.rag === "red").length, greens = R.filter((x) => x.rag === "green").length;
    const overall = reds >= 2 ? "red" : reds === 1 || greens < 2 ? "amber" : "green";
    const head = overall === "green" ? "Attractive deal: move forward" : overall === "amber" ? "Possible deal, but fix the weak points first" : "Hard deal today: rethink before spending more";
    const parts = [];
    if (FULL.buyer) parts.push(`The best buyer is <b>${esc(FULL.buyer)}</b>${FULL.buyerScore != null ? ` (fit ${FULL.buyerScore}/100)` : ""}.`);
    if (st.company) parts.push(`Due diligence says <b>${esc(st.company.text.split(":")[0])}</b>.`);
    if (st.credit) parts.push(`Lenders would say <b>${esc(st.credit.text.split(":")[0])}</b>${FULL.lev != null ? `, with debt at ${FULL.lev < 0 ? "net cash" : FULL.lev.toFixed(1) + "x yearly profit"}` : ""}${FULL.rating ? ` (our rating ${esc(String(FULL.rating))})` : ""}.`);
    if (st.model) parts.push(`Our model gives <b>${esc(FULL.value || "")}</b>: ${esc((FULL.vtag || "").split("·")[0].toLowerCase())}.`);
    if (st.stock) parts.push(`The shares look <b>${esc(st.stock.text.split(":")[0].toLowerCase())}</b>.`);
    const missing = STEPS.filter((s) => !st[s[0]]).map((s) => s[2].toLowerCase());
    const html = `<section class="sv ${overall} fj-end"><div class="sv-top"><span class="sv-k">Final page</span><span class="sv-badge">${overall === "green" ? "Go" : overall === "amber" ? "Go, with care" : "Stop / rethink"}</span></div><h3>${esc(FULL.co)}: ${head}</h3><p class="sv-s">${parts.join(" ")}${missing.length ? ` <em>Not available: ${esc(missing.join(", "))}.</em>` : ""}</p>
      <div class="sv-ls">${STEPS.filter((s) => st[s[0]]).map((s) => `<div class="sv-l ${st[s[0]].rag}"><i></i><div><small>${s[1]} ${s[2]}</small><b>${esc(st[s[0]].text.split(":")[0])}</b></div></div>`).join("")}</div>
      <div class="xt-a"><button class="btn sm" data-xp="pdf" data-desk="full">⬇ PDF</button><button class="btn sm" data-xp="xls" data-desk="full">⬇ Excel</button></div></section>`;
    $("fjEnd").innerHTML = html; FULL.card = $("fjEnd").querySelector(".sv"); FULL.out = null; FULL.market = (LAST.credit || LAST.company || {}).market;
    fullBox().scrollIntoView({ behavior: "smooth" }); toast("Full deal check finished");
  }

  /* hero buttons: full check + example */
  const uf = $("uForm");
  if (uf) {
    const row = uf.querySelector(".uni-i");
    row.insertAdjacentHTML("beforeend", `<button type="button" data-u="full" class="uni-full">🧭 Full deal check</button>`);
    uf.addEventListener("click", (e) => { const b = e.target.closest('[data-u="full"]'); if (!b) return; e.stopImmediatePropagation(); const co = $("uCo").value.trim(); if (!co) { $("uCo").focus(); toast("Type a company first"); return; } fullCheck(co); }, true);
    uf.insertAdjacentHTML("afterend", `<p class="uni-ex"><button type="button" id="exBtn">▶ See an example</button> <span>Ubisoft through every desk, start to finish</span></p>`);
    $("exBtn").onclick = () => { $("uCo").value = "Ubisoft"; fullCheck("Ubisoft"); };
  }

  /* ---------------- 6. reality check ---------------- */
  const CASES = [
    { co: "Kellanova", desk: "buyers", q: "Who would buy it?", what: "In August 2024 Mars agreed to buy Kellanova (Pringles, Pop-Tarts) for about $36bn, one of the biggest food deals in years.", test: "Does Mars appear among the likely buyers?", src: "https://en.wikipedia.org/wiki/Kellanova" },
    { co: "Atos", desk: "lend", q: "Should a bank lend to it?", what: "In 2024 Atos could not refinance its debt: rating agencies cut it deep into junk and creditors took control in a financial restructuring.", test: "Does the desk flag very high debt and say don't lend?", src: "https://en.wikipedia.org/wiki/Atos" },
    { co: "Casino Guichard-Perrachon", desk: "lend", q: "Can it repay its debt?", what: "In 2024 the French retailer Casino went through a restructuring that wiped out most old shareholders and handed control to new investors.", test: "Does the desk show weak repayment ability?", src: "https://en.wikipedia.org/wiki/Groupe_Casino" },
  ];
  const firm = $("firm") || document.querySelector("main > section:last-of-type");
  if (firm) {
    const s = document.createElement("section"); s.className = "sec rc"; s.id = "reality";
    s.innerHTML = `<div class="wrap"><p class="eyebrow">Reality check</p><h2>Does it get real cases right?</h2><p class="lead" style="max-width:680px">Three companies where we already know what happened. Run the agent and compare. It reads today's sources, so this is a sense check, not a blind test.</p>
      <div class="rc-g">${CASES.map((c, i) => `<div class="rc-c"><small>${esc(c.q)}</small><h3>${esc(c.co)}</h3><p><b>What really happened:</b> ${esc(c.what)}</p><p class="rc-t">🎯 ${esc(c.test)}</p><div><button class="btn sm primary" data-rc="${i}">Run it now →</button> <a href="${c.src}" target="_blank" rel="noopener noreferrer">Source ↗</a></div></div>`).join("")}</div></div>`;
    firm.parentNode.insertBefore(s, firm);
    s.addEventListener("click", (e) => { const b = e.target.closest("[data-rc]"); if (!b) return; const c = CASES[+b.dataset.rc]; $("uCo").value = c.co; const u = document.querySelector(`[data-u="${c.desk}"]`); if (u) u.click(); });
  }

  /* ---------------- 7a. progress pill ---------------- */
  const pill = document.createElement("div"); pill.className = "xpp"; pill.setAttribute("role", "status"); pill.innerHTML = `<i></i><span></span><em></em>`; document.body.appendChild(pill);
  let t0 = 0, piv = null;
  const STAGE = [[0, "Searching the web…"], [6, "Reading the sources…"], [18, "Agents are analysing…"], [40, "Calculating and checking…"], [90, "Almost there, big companies take longer…"]];
  window.addEventListener("dd:pulse", (e) => {
    if (e.detail === "done") { clearInterval(piv); pill.classList.remove("on"); return; }
    t0 = Date.now(); pill.classList.add("on"); clearInterval(piv);
    const tick = () => { const s = (Date.now() - t0) / 1000; pill.querySelector("span").textContent = STAGE.filter((x) => s >= x[0]).pop()[1]; pill.querySelector("em").textContent = Math.round(s) + "s"; };
    tick(); piv = setInterval(tick, 1000);
  });

  /* ---------------- 7b. credit analyst: pro tools + market view ---------------- */
  const an = $("d-analyst");
  if (an) {
    const pro = (() => { try { return localStorage.getItem("an_pro") === "1"; } catch (e) { return false; } })();
    document.body.classList.toggle("an-pro", pro);
    const w = an.querySelector(".wrap") || an;
    const tg = document.createElement("div"); tg.className = "pro-t";
    tg.innerHTML = `<button type="button" id="proBtn" aria-pressed="${pro}">${pro ? "⚙ Hide pro tools" : "⚙ Show pro tools"}</button><span>Controls, supplier grades, provisions & capital, stress test</span>`;
    w.insertBefore(tg, w.firstChild.nextSibling);
    $("proBtn").onclick = () => { const on = document.body.classList.toggle("an-pro"); try { localStorage.setItem("an_pro", on ? "1" : "0"); } catch (e) {} $("proBtn").textContent = on ? "⚙ Hide pro tools" : "⚙ Show pro tools"; $("proBtn").setAttribute("aria-pressed", on); };
    let mk = document.createElement("div"); mk.id = "anMk"; w.appendChild(mk);
    window.addEventListener("dd:analyst-done", (e) => { const CO = e.detail || {}; if (!CO.name) return; LAST.analyst = { co: CO.name, desk: "analyst", card: mk, out: null }; loadMarket("analyst", CO.name, `our rating ${CO.rating || "n/a"}, debt ${CO.ebitda_m ? ((+CO.net_debt_m || 0) / +CO.ebitda_m).toFixed(1) + "x yearly profit" : "n/a"}`, mk); });
  }

  /* ---------------- 8. simple mode: one question, one answer, one next step ---------------- */
  const fold = (el, label) => { if (!el || el.dataset.fx) return; el.dataset.fx = 1; const b = document.createElement("button"); b.type = "button"; b.className = "more-b"; b.textContent = label + " ▾"; el.parentNode.insertBefore(b, el); el.classList.add("fold-x"); b.onclick = () => { const o = el.classList.toggle("open"); b.textContent = label + (o ? " ▴" : " ▾"); }; };
  const eb = document.querySelector(".dhero .eyebrow"); if (eb) eb.innerHTML = "<b>Type a company. Get a clear answer.</b>";
  const TL = { sourcing: "Who'd buy it?", company: "Should I buy it?", stock: "Its shares", credit: "Lend to it?", model: "What's it worth?", analyst: "Loan book" };
  document.querySelectorAll(".tabs [data-tab]").forEach((b) => { const t = TL[b.dataset.tab]; if (t) b.innerHTML = t; });
  const sd = document.querySelector("#d-sourcing .side"); if (sd) fold(sd, "More options: country, size, scoring");
  fold($("claimCard"), "✔ Check the seller's claims (optional)");
  fold($("pipeCard"), "📁 My saved deals");
  ["sourcing", "company", "stock", "credit"].forEach((k) => fold($("lab-" + k), "🧰 Advanced tools"));
  ["firm", "plans"].forEach((id) => { const e = $(id); if (e) e.hidden = true; });
})();

/* MediBridge simple layer.
   1. Ask in one sentence: "knee replacement, I live in Paris" fills the search and runs it.
   2. Plain words (on by default): medical and insurance jargon swapped for everyday words; switch restores it.
   3. Answer first: after a search, one card says the best pick, the saving and the safety, with next steps. */
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = App.esc;

  /* ---------- 1. one sentence ---------- */
  const form = $("tripForm");
  if (form) {
    form.insertAdjacentHTML("beforebegin", `<form class="mb-one" id="oneForm" role="search"><label class="sr" for="oneQ">What do you need?</label><input id="oneQ" autocomplete="off" placeholder="e.g. knee replacement, I live in Paris"><button class="btn primary" type="submit">Find my options →</button><div class="mb-chips">${["Dental implants, I live in London", "Hip replacement, I live in Sydney", "IVF, I live in Paris", "Cataract surgery, I live in New York"].map((x) => `<button type="button" data-one="${x}">${x.split(",")[0]}</button>`).join("")}</div><p class="mb-or">or fill in the details below</p></form>`);
    const run = (q) => {
      const m = q.match(/^(.*?)(?:,|\.|\s+-\s+)?\s*(?:i\s+live\s+in|living\s+in|from|i'm\s+in|i\s+am\s+in|based\s+in|in)\s+(.+)$/i);
      const proc = (m ? m[1] : q).replace(/^(i\s+need|i\s+want|looking\s+for|need)\s+(an?\s+)?/i, "").trim(), from = m ? m[2].replace(/[.!]$/, "").trim() : "";
      if (!proc) return App.toast("Tell us the treatment");
      $("proc").value = proc; if (from) $("from").value = from;
      if (!from) { App.toast("Where do you live? Add it to the sentence or the form"); $("from").focus(); return; }
      form.requestSubmit(); setTimeout(() => { const r = $("list"); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" }); }, 200);
    };
    $("oneForm").onsubmit = (e) => { e.preventDefault(); run($("oneQ").value.trim()); };
    document.querySelectorAll("[data-one]").forEach((b) => (b.onclick = () => { $("oneQ").value = b.dataset.one; run(b.dataset.one); }));
  }

  /* ---------- 3. answer first ---------- */
  function answer() {
    if (typeof ALL === "undefined" || !ALL.length || typeof tc !== "function") return;
    const list = $("list"); if (!list) return;
    const h = typeof homeTC === "function" ? homeTC() : null, fm = typeof m === "function" ? m : (v) => "$" + Math.round(v);
    const scored = ALL.map((p) => ({ p, t: tc(p).total, acc: !!p.accreditation && !/no|none|not/i.test(String(p.accreditation)) }));
    const safe = scored.filter((x) => x.acc), pool = safe.length ? safe : scored, best = pool.sort((a, b) => a.t - b.t)[0], cheapest = [...scored].sort((a, b) => a.p.price - b.p.price)[0];
    const save = h ? h.total - best.t : null, pct = h && h.total ? save / h.total : null, comp = +best.p.complication_pct || 0, away = Math.round(+best.p.nights || 7);
    const rag = (v, g, a) => (v >= g ? "green" : v >= a ? "amber" : "red");
    const L = [
      [h ? (save >= 0 ? "You save" : "Costs more") : "All-in price", h ? fm(Math.abs(save)) + (pct != null ? ` · ${Math.round(Math.abs(pct) * 100)}%` : "") : fm(best.p.price), h ? rag(pct, 0.3, 0.1) : "amber", h ? "vs the same treatment at home, all costs included" : "add your home price to compare"],
      ["Chance something goes wrong", comp.toFixed(1) + "%", comp <= 2 ? "green" : comp <= 5 ? "amber" : "red", comp <= 2 ? "low" : comp <= 5 ? "normal for this treatment" : "higher than usual"],
      ["Time away from home", away + " nights", away <= 7 ? "green" : away <= 14 ? "amber" : "red", `${Math.round(+best.p.flight_hours || 0)} h flight each way`],
    ];
    let card = $("mbAnswer"); if (!card) { card = document.createElement("section"); card.id = "mbAnswer"; list.parentNode.insertBefore(card, list); }
    card.className = "mb-ans";
    card.innerHTML = `<div class="mb-ans-top"><span>Our pick for you</span>${best.acc ? `<em>✓ Quality-checked hospital</em>` : `<em class="warn">Check the hospital's certificates</em>`}</div>
      <h3>${esc(best.p.city)}, ${esc(best.p.country)} <small>· ${esc(best.p.title)}</small></h3>
      <p>${h && save > 0 ? `Best value once travel, recovery and risk are counted: <b>${fm(best.t)}</b> in total, against <b>${fm(h.total)}</b> at home.` : `Best value once travel, recovery and risk are counted: <b>${fm(best.t)}</b> in total.`}${cheapest.p.id !== best.p.id ? ` The cheapest sticker price (${esc(cheapest.p.city)}) costs more once everything is added.` : ""}</p>
      <div class="mb-ls">${L.map(([l, v, r, hint], i) => `<div class="mb-l ${r}" style="animation-delay:${i * 0.08}s"><i></i><div><small>${l}</small><b>${v}</b><em>${hint}</em></div></div>`).join("")}</div>
      <div class="mb-next"><span>What next?</span><button class="btn sm primary" data-ans="open">See this package</button><button class="btn sm" data-ans="cmp">Compare the top 3</button><button class="btn sm" data-ans="trip">Plan my trip</button><button class="btn sm" data-ans="check">Check this hospital</button></div>`;
    card.onclick = (e) => {
      const b = e.target.closest("[data-ans]"); if (!b) return; const a = b.dataset.ans;
      if (a === "open" && typeof openDeal === "function") openDeal(best.p);
      if (a === "cmp") { const top = [...scored].sort((x, y) => x.t - y.t).slice(0, 3); if (typeof CMP !== "undefined") { CMP.clear(); top.forEach((x) => CMP.add(x.p.id)); } if (typeof draw === "function") draw(); const c = $("cmpGo"); if (c) c.click(); else App.toast("Top 3 selected for comparison"); }
      if (a === "trip") { location.hash = "#os"; const t = document.querySelector('[data-tool="plan"]'); if (t) t.click(); const p = $("tP"); if (p) { const o = [...p.options].find((x) => String(best.p.title + " " + ($("proc") || {}).value).toLowerCase().includes(x.value.toLowerCase().split(" ")[0])); if (o) { p.value = o.value; p.dispatchEvent(new Event("change", { bubbles: true })); } } }
      if (a === "check") { location.hash = "#os"; const t = document.querySelector('[data-tool="verify"]'); if (t) t.click(); setTimeout(() => { const v = $("vName"); if (v) { v.value = `${best.p.hospital_name || best.p.title}, ${best.p.city}`; v.focus(); } }, 300); }
    };
  }
  if (typeof draw === "function") { const d0 = window.draw; window.draw = function () { const r = d0.apply(this, arguments); try { answer(); } catch (e) {} return r; }; }

  /* ---------- 2. plain words ---------- */
  const G = [
    [/\barthroplasty\b/gi, "joint replacement"], [/\bIVF\b/g, "IVF (fertility treatment)"], [/\bJCI[- ]accredited\b/gi, "internationally quality-checked"], [/\baccreditation\b/gi, "quality certificate"], [/\baccredited\b/gi, "quality-checked"],
    [/\bcomplication rate\b/gi, "chance something goes wrong"], [/\bcomplications?\b/gi, "problems after treatment"], [/\brevision surgery\b/gi, "redo surgery"], [/\bprosthesis\b/gi, "implant"], [/\bDVT\b/g, "blood clot"],
    [/\btelemedicine\b/gi, "video check-ups"], [/\bitemised\b/gi, "line-by-line"], [/\bitinerary\b/gi, "day-by-day plan"], [/\bpost-?op(erative)?\b/gi, "after the operation"], [/\bpre-?op(erative)?\b/gi, "before the operation"],
    [/\bcross-border (healthcare )?directive\b/gi, "EU rule for refunds abroad"], [/\breimburse(ment)?\b/gi, "refund"], [/\bco-?pay(ment)?\b/gi, "your share of the bill"], [/\binpatient\b/gi, "staying in hospital"], [/\boutpatient\b/gi, "same-day (no overnight stay)"],
    [/\bfit-to-fly\b/gi, "OK-to-fly"], [/\bdischarge letter\b/gi, "leaving-hospital letter"], [/\banaesthe?si(a|st)\b/gi, "anaesthesia (being put to sleep)"], [/\bconsultation\b/gi, "first meeting with the doctor"], [/\bGMV\b/g, "money spent through the platform"],
  ];
  const ORIG = new WeakMap(); const on = true;
  const SKIP = "SCRIPT,STYLE,TEXTAREA,INPUT,SELECT,OPTION,CODE,PRE,NOSCRIPT";
  function walk(root, fn) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (!n.nodeValue.trim() || (n.parentNode && (SKIP.includes(n.parentNode.nodeName) || n.parentNode.closest(".nogl,.leaflet-container"))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); const L = []; while (w.nextNode()) L.push(w.currentNode); L.forEach(fn); }
  function plain(n) { const o = ORIG.has(n) ? ORIG.get(n) : n.nodeValue; let t = o; for (const [re, rep] of G) t = t.replace(re, (mm) => (/^[A-Z][a-z]/.test(mm) ? rep.charAt(0).toUpperCase() + rep.slice(1) : rep)); t = t.replace(/\(fertility treatment\) \(fertility treatment\)/g, "(fertility treatment)").replace(/IVF \(fertility treatment\) \(fertility treatment\)/g, "IVF (fertility treatment)"); if (t !== o) { ORIG.set(n, o); if (n.nodeValue !== t) n.nodeValue = t; } }
  function expert(n) { if (ORIG.has(n)) { n.nodeValue = ORIG.get(n); ORIG.delete(n); } }
  let busy = false; const apply = () => { if (busy) return; busy = true; walk(document.querySelector("main") || document.body, on ? plain : expert); const d = $("drawer"); if (d) walk(d, on ? plain : expert); busy = false; };
  let t = 0; new MutationObserver(() => { if (!on || busy) return; clearTimeout(t); t = setTimeout(apply, 150); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(apply, 400);
  /* ---------- 3. tidy: keep results short and scannable ---------- */
  function tidy(root) {
    root.querySelectorAll("p, .labx, li").forEach((el) => {
      if (el.dataset.td || el.closest(".sv, .an-co-k, .an-ex, .an-memo, form, .nogl, summary, .labpitch, .mb-ans, .dd-docs, .tidy-skip")) return;
      el.dataset.td = 1; const n = el.textContent.trim().length;
      if (n > 230) { el.classList.add("tidy"); const b = document.createElement("button"); b.type = "button"; b.className = "tidy-more"; b.textContent = "more"; b.onclick = (e) => { e.stopPropagation(); const o = el.classList.toggle("open"); b.textContent = o ? "less" : "more"; }; el.after(b); }
    });
    root.querySelectorAll("ul, ol").forEach((ul) => {
      if (ul.dataset.td || ul.closest(".an-memo footer, nav, .nogl, .tidy-skip")) return; ul.dataset.td = 1;
      const items = [...ul.children].filter((x) => x.tagName === "LI"); if (items.length <= 5) return;
      items.slice(4).forEach((x) => x.classList.add("tidy-hide"));
      const b = document.createElement("button"); b.type = "button"; b.className = "tidy-more"; b.textContent = `+${items.length - 4} more`;
      b.onclick = () => { const o = ul.classList.toggle("tidy-all"); b.textContent = o ? "show less" : `+${items.length - 4} more`; }; ul.after(b);
    });
    root.querySelectorAll(".an-ex").forEach((x) => { if (x.dataset.td) return; x.dataset.td = 1; const b = document.createElement("button"); b.type = "button"; b.className = "tidy-more an-ex-t"; b.textContent = "ⓘ How it works"; b.onclick = () => { const o = x.classList.toggle("open"); b.textContent = o ? "Hide" : "ⓘ How it works"; }; (x.lastElementChild || x).append(b); });
  }
  let tq = 0; new MutationObserver(() => { clearTimeout(tq); tq = setTimeout(() => document.querySelectorAll("#list, #drawer, #os, #clinics, #employers, #opinion").forEach(tidy), 160); }).observe(document.body, { childList: true, subtree: true });
})();

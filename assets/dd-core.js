/* Diligence Desk: shared shell (tabs, hero copy, department directory, 3D scene hooks) */
(function () {
  const $ = (id) => document.getElementById(id);
  $("yr").textContent = new Date().getFullYear();

  const DEPTS = [
    ["financial", "Financial DD", "💷", "Quality of earnings, normalised EBITDA, net debt, working capital and cash conversion."],
    ["tax", "Tax DD", "🧾", "Effective tax rate, exposures, transfer pricing, losses carried forward and structuring."],
    ["commercial", "Commercial DD", "📈", "Market size and growth, share, competitors, customers, pricing power and the plan."],
    ["operations", "Operational DD", "⚙️", "Footprint, supply chain, capex needs, unit economics and scalability."],
    ["esg", "ESG DD", "🌿", "Emissions, governance, controversies, social risks and regulation like CSRD."],
    ["legal", "Legal DD", "⚖️", "Litigation, key contracts, change-of-control clauses, IP ownership and compliance."],
    ["regulatory", "Regulatory & antitrust", "🏛️", "Merger control, foreign-investment screening, sector licences and sanctions."],
    ["tech", "IT & cyber DD", "🛡️", "Systems, technical debt, data protection, GDPR and cyber incidents."],
    ["people", "HR & management DD", "👥", "Leadership, key-person risk, culture, pensions, unions and retention."],
    ["valuation", "Valuation", "🧮", "DCF, trading comps and precedent deals, plus LBO returns and IRR sensitivity."],
    ["integration", "Synergies & integration", "🔗", "Cost and revenue synergies, costs to achieve and a 100-day plan."],
    ["ic", "Investment committee", "🎯", "Weighs every department, ranks red flags and gives the verdict and SPA protections."],
  ];
  const HERO = {
    analyst: { t: 'Portfolio risk, <em>under control.</em>', l: "Key risk indicators for the risk committee, credit review of new leveraged and asset-backed deals, control self-assessment, QA sampling, outsourcing KPIs and ESG, in one place.", s: [["7", "KRIs with limits"], ["2", "deal models"], ["4", "control tools"]] },
    sourcing: { t: 'Find the right <em>buyer</em> for any European company.', l: "Type a company. Four agents read live sources, build the buyer or target universe, score each name on eight pillars and draft a first deal memo.", s: [["8", "counterparties"], ["8", "pillars scored"], ["4", "agents"]] },
    company: { t: 'Twelve departments. <em>One verdict.</em>', l: "Check the seller's claims before you sign anything, then let twelve teams review the target. The investment committee decides, and writes the pre-mortem: how this deal could fail.", s: [["12", "departments"], ["60+", "data-room requests"], ["1", "IC verdict"]] },
    model: { t: 'Move an assumption, <em>watch the value move.</em>', l: "A live five-year model and DCF for any company: revenue, margins, cash flow, discounting, terminal value and value per share, each step explained, with a guided tour and an interactive summary.", s: [["5", "forecast years"], ["9", "live drivers"], ["1", "value per share"]] },
    credit: { t: 'Will we get our money <em>back?</em>', l: "Capital structure, ratios, shadow rating, expected loss and pricing, covenant stress, recovery at default and an early-warning news scan. The credit committee decides.", s: [["5", "credit agents"], ["13", "rating notches"], ["1", "committee decision"]] },
    stock: { t: 'The next six months, <em>in probabilities.</em>', l: "Live prices, quant risk and 3,000 simulated paths, plus fundamentals, catalysts and bull, base and bear cases from the research desk.", s: [["3,000", "simulated paths"], ["126", "trading days"], ["3", "scenarios"]] },
  };

  let current = "sourcing";
  function show(tab, scroll) {
    if (!HERO[tab]) tab = "sourcing";
    current = tab;
    document.querySelectorAll(".tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
    document.querySelectorAll("[data-for]").forEach((el) => (el.hidden = el.dataset.for !== tab));
    document.querySelectorAll("[data-desk]").forEach((el) => (el.hidden = el.dataset.desk !== tab));
    const h = HERO[tab];
    $("hTitle").innerHTML = h.t; $("hLead").textContent = h.l;
    ["A", "B", "C"].forEach((k, i) => { $("hs" + k).textContent = h.s[i][0]; $("hs" + k + "l").textContent = h.s[i][1]; });
    if (location.hash.slice(1) !== tab) history.replaceState(null, "", "#" + tab);
    window.dispatchEvent(new CustomEvent("dd:tab", { detail: tab }));
    if (scroll) document.querySelector(".dhero").scrollIntoView({ behavior: "smooth" });
  }
  document.querySelectorAll(".tabs [data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); show(a.dataset.go, true); }));
  addEventListener("hashchange", () => { const h = location.hash.slice(1); if (HERO[h] && h !== current) show(h); });
  const start = location.hash.slice(1);
  show(HERO[start] ? start : "sourcing");

  // department directory with a light 3D tilt
  $("deptGrid").innerHTML = [...DEPTS, ["credit", "Credit committee", "🏦", "Ratios, shadow rating, expected loss, covenant stress, recovery waterfall and the lending decision."]].map((d, i) => `<div class="dept rv"><span class="no">${String(i + 1).padStart(2, "0")}</span><i>${d[2]}</i><b>${d[1]}</b><small>${d[3]}</small></div>`).join("");
  if (matchMedia("(hover:hover)").matches) document.querySelectorAll(".dept").forEach((el) => {
    el.onmousemove = (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-3px)`; };
    el.onmouseleave = () => (el.style.transform = "");
  });
  if (window.App && App.reveal) App.reveal();

  document.querySelectorAll("[data-close]").forEach((el) => (el.onclick = () => $("drawer").classList.remove("on")));
  addEventListener("keydown", (e) => { if (e.key === "Escape") $("drawer").classList.remove("on"); });

  // shared helpers for the desks
  function board(el, items, active, done, rag) {
    $(el).innerHTML = items.map((s, i) => `<div class="stage ${i < done || (rag && rag[i]) ? "done " + ((rag && rag[i]) || "") : i === active || (Array.isArray(active) && active.includes(i)) ? "run" : ""}"><span class="dot"></span><span class="ic">${s[2] || ""}</span><b>${s[1]}</b><small>${(rag && rag[i]) || i < done ? "Done" : i === active || (Array.isArray(active) && active.includes(i)) ? "Working…" : "Queued"}</small></div>`).join("");
  }
  function logTo(el, t) { const l = $(el); l.hidden = false; const d = document.createElement("div"); d.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + "  " + t; l.appendChild(d); l.scrollTop = l.scrollHeight; }
  function errTo(el, m, retry) { $(el).innerHTML = `<div class="err" role="alert"><span>${App.esc(m)}</span>${retry ? '<button class="btn sm" data-retry>Try again</button>' : ""}</div>`; const b = $(el).querySelector("[data-retry]"); if (b) b.onclick = retry; }
  function gauge(v, label) {
    const r = 48, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, v)) / 100, id = "gg" + Math.random().toString(36).slice(2, 8);
    return `<div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${r}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="10"/><circle cx="60" cy="60" r="${r}" fill="none" stroke="url(#${id})" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c * p} ${c}"/><defs><linearGradient id="${id}"><stop offset="0" stop-color="#8b7bff"/><stop offset="1" stop-color="#e8b44a"/></linearGradient></defs></svg><b>${Math.round(v)}</b><small>${label || "SCORE"}</small></div>`;
  }

  /* follow-up Q&A grounded in the report + live web */
  function followup(el, getCtx, role, subject) {
    const box = $(el); box.hidden = false;
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `<div class="card pad ask"><p class="eyebrow"><b>Ask the desk</b> · follow-up questions on this report</p><form class="askf"><label class="sr" for="${el}-q">Your question</label><input id="${el}-q" autocomplete="off" placeholder="e.g. What would change your verdict? Which risk matters most?"><button class="btn ink" type="submit">Ask →</button></form><div class="sugg"></div><div class="qa"></div></div>`;
      const f = box.querySelector("form"), inp = box.querySelector("input"), qa = box.querySelector(".qa"), sg = box.querySelector(".sugg");
      const askIt = async (q) => {
        if (!q) return; inp.value = ""; const btn = f.querySelector("button"); btn.disabled = true;
        const item = document.createElement("div"); item.className = "qi"; item.innerHTML = `<b>${App.esc(q)}</b><div class="sk" style="height:48px;margin-top:6px"></div>`; qa.prepend(item);
        try {
          const ctx = JSON.stringify(box._ctx()).slice(0, 9000);
          const r = await App.ask(`You are the ${box._role}. Answer the user's question about ${box._subject}. Use the report below first, then the live web results; if neither answers it, say what is unknown and how to find out. Plain English, max 120 words, no investment or medical advice.
REPORT: ${ctx}
QUESTION: ${q}
Return ONLY JSON: {"answer":"","confidence":"high|medium|low","follow_ups":["2 short next questions"]}`, `${box._subject} ${q}`.slice(0, 190));
          const d = r.data;
          item.innerHTML = `<b>${App.esc(q)}</b><p>${App.esc(d.answer || "No answer.")}</p><span class="tag ${d.confidence === "high" ? "green" : d.confidence === "low" ? "red" : "amber"}">confidence: ${App.esc(d.confidence || "medium")}</span>${(r.sources || []).slice(0, 2).map((s) => App.safeUrl(s.url) ? ` <a href="${App.esc(s.url)}" target="_blank" rel="noopener noreferrer">↗ ${App.esc(String(s.title).slice(0, 50))}</a>` : "").join("")}`;
          sg.innerHTML = (d.follow_ups || []).slice(0, 2).map((x) => `<button type="button" class="chip">${App.esc(x)}</button>`).join("");
        } catch (e) { item.innerHTML = `<b>${App.esc(q)}</b><p class="dn">${App.esc(e.message || "Could not answer")}</p>`; }
        btn.disabled = false;
      };
      f.onsubmit = (e) => { e.preventDefault(); askIt(inp.value.trim()); };
      sg.onclick = (e) => { const c = e.target.closest(".chip"); if (c) askIt(c.textContent); };
      box._seed = (list) => { sg.innerHTML = list.map((x) => `<button type="button" class="chip">${App.esc(x)}</button>`).join(""); };
    }
    box._ctx = getCtx; box._role = role; box._subject = subject;
    return box;
  }

  /* motion: count numbers up from zero once per element */
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function animate(root) {
    if (still || !root) return;
    root.querySelectorAll(".kpi b, .verdict .gauge b, .countup").forEach((el) => {
      if (el.dataset.counted === el.textContent) return;
      const txt = el.textContent, m = txt.match(/-?\d[\d,]*\.?\d*/);
      if (!m) return;
      const target = parseFloat(m[0].replace(/,/g, "")), dec = (m[0].split(".")[1] || "").length, pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length);
      if (!isFinite(target) || target === 0) return;
      const t0 = performance.now(), dur = 900 + Math.random() * 300;
      el.dataset.counted = txt;
      const step = (now) => { const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3), v = target * e; el.textContent = pre + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + post; if (p < 1) requestAnimationFrame(step); else { el.textContent = txt; el.dataset.counted = txt; } };
      requestAnimationFrame(step);
    });
  }

  window.DD = { followup, animate,
    DEPTS, show, board, logTo, errTo, gauge,
    get tab() { return current; },
    goCompany(target, buyer) { show("company"); $("cCo").value = target || ""; $("cBuyer").value = buyer || ""; $("cForm").requestSubmit(); },
    pulse(kind) { window.dispatchEvent(new CustomEvent("dd:pulse", { detail: kind })); },
  };
})();

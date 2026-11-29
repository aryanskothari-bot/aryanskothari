/* Credit due diligence desk: how a lender underwrites a new facility.
   Agents: capital structure -> credit analyst (5C + early-warning news) -> credit committee.
   Computed in the browser from the agents' figures: ratios, shadow rating, PD / LGD / expected loss,
   risk-based pricing, covenant stress lab, recovery waterfall at default, maturity wall, liquidity runway. */
(function () {
  const { ask, esc, safeUrl, store, toast, download, copy } = App;
  const $ = (id) => document.getElementById(id);
  const ST = [["cap", "Capital structure", "🏗️"], ["analyst", "Credit analyst & news scan", "🔎"], ["model", "Rating, loss & stress models", "📐"], ["committee", "Credit committee", "🏦"]];
  let S = null, busy = false;
  DD.board("fBoard", ST, -1, 0);

  $("fForm").onsubmit = (e) => { e.preventDefault(); run(); };
  document.querySelectorAll("[data-fxc]").forEach((b) => (b.onclick = () => { const [c, a, t, y] = b.dataset.fxc.split("|"); $("fCo").value = c; $("fAmt").value = a; $("fType").value = t; $("fTen").value = y; run(); }));

  /* ---------- reference tables (indicative, S&P-style long-run averages) ---------- */
  const LADDER = ["CCC", "B-", "B", "B+", "BB-", "BB", "BB+", "BBB-", "BBB", "BBB+", "A-", "A", "A+"];
  const PD1Y = { "A+": 0.0004, A: 0.0005, "A-": 0.0007, "BBB+": 0.001, BBB: 0.0015, "BBB-": 0.0025, "BB+": 0.0035, BB: 0.0055, "BB-": 0.009, "B+": 0.018, B: 0.03, "B-": 0.055, CCC: 0.25 };
  const RW = (r) => (LADDER.indexOf(r) >= LADDER.indexOf("BBB-") ? 1 : LADDER.indexOf(r) >= LADDER.indexOf("BB-") ? 1 : 1.5); // Basel standardised corporate weights (simplified)
  const TYPE = (t, name) => {
    if (/super.?senior/i.test(String(name || "") + " " + String(t || ""))) return { rank: 0, float: true, amort: 0, label: "Super senior" };
    const fl = /euribor|sofr|sonia|frn|floating|\+ ?\d{2,3} ?bps/i.test(String(name || ""));
    const r = TYPE0(t); if (fl) r.float = true; return r;
  };
  const TYPE0 = (t) => {
    t = String(t || "").toLowerCase();
    if (/revolv|rcf/.test(t)) return { rank: 1, float: true, amort: 0, label: "RCF" };
    if (/term loan a|tla|amortis/.test(t)) return { rank: 1, float: true, amort: 0.2, label: "TLA" };
    if (/unitranche/.test(t)) return { rank: 1, float: true, amort: 0.01, label: "Unitranche" };
    if (/term loan|tlb|loan/.test(t)) return { rank: 1, float: true, amort: 0.01, label: "TLB" };
    if (/lease/.test(t)) return { rank: 1, float: false, amort: 0.15, label: "Leases" };
    if (/secured/.test(t) && !/unsecured/.test(t)) return { rank: 1, float: false, amort: 0, label: "Secured notes" };
    if (/sub|mezz|junior|hybrid|convertible/.test(t)) return { rank: 3, float: false, amort: 0, label: "Subordinated" };
    return { rank: 2, float: false, amort: 0, label: "Senior unsecured" };
  };

  /* ---------- run ---------- */
  async function run() {
    if (busy) return;
    const co = $("fCo").value.trim(), amt = Math.max(1, +$("fAmt").value || 100), type = $("fType").value, tenor = Math.max(1, Math.min(10, +$("fTen").value || 5));
    if (!co) { $("fCo").focus(); toast("Type the borrower first"); return; }
    busy = true; $("fRun").disabled = true; $("fMsg").innerHTML = ""; $("fLog").innerHTML = ""; $("fAsk").hidden = true;
    S = { co, amt, type, tenor, sources: [] };
    $("fOut").innerHTML = '<div class="card pad"><div class="sk" style="height:120px"></div><div class="sk" style="height:300px;margin-top:14px"></div></div>';
    document.getElementById("f-app").scrollIntoView({ behavior: "smooth" });
    DD.pulse("credit");
    const addSrc = (s) => s.forEach((x) => { if (safeUrl(x.url) && !S.sources.find((y) => y.url === x.url)) S.sources.push(x); });
    try {
      DD.board("fBoard", ST, 0, 0); DD.logTo("fLog", `Capital structure agent: reading ${co}'s latest accounts, debt and ratings`);
      const a = await ask(`You are a leveraged-finance credit analyst. Borrower: "${co}". Using the live web results (annual report, results releases, bond prospectuses, rating actions), rebuild the latest full-year financials and the existing capital structure. Figures in millions of the reporting currency. If a figure is not public, estimate it and add the field name to "estimated". Never invent debt instruments.
Return ONLY JSON: {"found":true (false if no real company with this name),"name":"","country":"","sector":"","currency":"EUR|USD|GBP…","fy":"FY2025","revenue_m":n,"ebitda_m":n,"interest_expense_m":n,"cash_m":n,"capex_m":n,"tax_m":n,"undrawn_rcf_m":n,"gross_debt_m":n (total financial debt, excluding leases unless listed),"rating":"agency rating and outlook, or 'unrated'","business_risk":1-6 (1 excellent, 6 vulnerable: sector cyclicality, scale, market position),"distressed_multiple":n (EV/EBITDA a buyer would pay in a restructuring for this sector),"tranches":[{"name":"","type":"RCF|Term loan A|Term loan B|Senior secured notes|Senior unsecured notes|Subordinated|Leases","amount_m":n (for an RCF: the total commitment),"drawn_m":n (for an RCF: amount drawn, often 0; otherwise same as amount),"rate_pct":n,"maturity_year":n}],"estimated":["field names"],"summary":"max 30 words"}`, `${co} annual results EBITDA net debt bonds term loan maturity credit rating`);
      const d = a.data; addSrc(a.sources);
      if (d.found === false) throw Object.assign(new Error(`We could not identify a borrower called "${co}". Check the spelling or add the country.`), { stop: true });
      if (!(+d.ebitda_m) && !(+d.revenue_m)) throw new Error("The capital-structure agent could not find financials for this borrower. Try a company with public accounts.");
      S.f = d;
      await fillGaps(co);
      DD.logTo("fLog", `Capital structure agent: ${d.fy || "latest year"} EBITDA ${num(d.ebitda_m)}m, ${(d.tranches || []).length} existing debt instruments, rating ${d.rating || "n/a"}`);

      DD.board("fBoard", ST, 1, 1); DD.logTo("fLog", "Credit analyst: 5C assessment and early-warning news scan (downgrades, lawsuits, layoffs, management exits, late filings)");
      const b = await ask(`You are a senior credit analyst assessing "${S.f.name || co}" (${S.f.sector || ""}, ${S.f.country || ""}) for a new ${amt}m ${type}, ${tenor} years. Use the live web results, especially recent news. Score the classic 5 Cs from 1 (weak) to 5 (strong). Then list early-warning signals actually found in recent news (rating actions, lawsuits, layoffs, restructuring advisers hired, auditor or CFO changes, delayed results, covenant waivers, supplier payment delays). Never invent news: if nothing is found, return an empty list.
Return ONLY JSON: {"five_c":{"character":{"score":1-5,"note":"max 18 words"},"capacity":{"score":1-5,"note":""},"capital":{"score":1-5,"note":""},"collateral":{"score":1-5,"note":""},"conditions":{"score":1-5,"note":""}},"signals":[{"date":"month year","signal":"max 18 words","severity":"high|medium|low"}],"industry":"sector credit outlook, max 30 words","collateral":"main assets that could secure the loan, max 24 words"}`, `${S.f.name || co} downgrade lawsuit layoffs restructuring CFO resigns auditor covenant waiver news`);
      S.b = b.data; addSrc(b.sources);
      DD.logTo("fLog", `Credit analyst: ${(S.b.signals || []).length} early-warning signals found in recent news`);

      DD.board("fBoard", ST, 2, 2); DD.logTo("fLog", "Models: ratios, shadow rating, PD × LGD × EAD, pricing, covenant stress, recovery waterfall");
      S.stress = { ebitda: 0, rate: 0, covLev: null, covIcr: null };
      model(); S.base = S.m; render();

      DD.board("fBoard", ST, 3, 3); DD.logTo("fLog", "Credit committee: deciding, structuring covenants and pricing, writing the default pre-mortem");
      const M = S.m;
      const c = await ask(`You are the credit committee of a European lender deciding on a new ${amt}m ${type} (${tenor} years) to ${S.f.name || co}. Facts: ${JSON.stringify({ rating: S.f.rating, sector: S.f.sector, revenue_m: S.f.revenue_m, ebitda_m: S.f.ebitda_m, gross_leverage_pro_forma: +M.lev.toFixed(2), net_leverage_pro_forma: +M.nlev.toFixed(2), interest_cover: +M.icr.toFixed(2), fccr: +M.fccr.toFixed(2), shadow_rating: M.rating, pd_cumulative_pct: +(M.cpd * 100).toFixed(2), lgd_pct: +(M.lgd * 100).toFixed(0), required_margin_bps: Math.round(M.reqBps), covenant_guidance: `set max net leverage at least ${(M.nlev * 1.25).toFixed(1)}x (25% headroom over today's ${M.nlev.toFixed(1)}x) and min interest cover at most ${(M.icr * 0.75).toFixed(1)}x (today ${M.icr.toFixed(1)}x); step-downs may tighten later`, five_c: S.b.five_c, signals: S.b.signals, maturities: M.wall })}.
Return ONLY JSON: {"decision":"Approve|Approve with conditions|Decline","headline":"max 14 words","rationale":"max 60 words","covenants":[{"name":"e.g. Max net leverage","level":"opening level first, e.g. 5.5x stepping down to 4.5x","why":"max 14 words"}] (3-4; follow covenant_guidance so nothing breaches on day one),"security":"security package, max 24 words","pricing":"margin and fees you would ask, max 20 words","conditions_precedent":["3"],"triggers":[{"kpi":"","threshold":"","action":"max 10 words"}] (4 early-warning triggers),"default_story":"Imagine this borrower defaults within the tenor. The most likely path, quarter by quarter, max 60 words","wrong_if":"what would make the committee wrong, max 20 words","questions":["5 questions for management"]}`);
      S.c = c.data;
      { const cv = S.c.covenants || [], lv = cv.find((v) => /leverage/i.test(v.name)), ic = cv.find((v) => /interest|cover|icr/i.test(v.name));
        const n1 = lv && parseFloat(String(lv.level).replace(",", ".")), n2 = ic && parseFloat(String(ic.level).replace(",", "."));
        S.covNote = "";
        if (n1 > 0) { if (n1 < S.base.nlev) S.covNote = `The committee's ${n1.toFixed(1)}x leverage covenant is below today's pro forma ${S.base.nlev.toFixed(1)}x: it would be breached on day one. Negotiate a step-down or more equity.`; S.stress.covLev = n1; }
        if (n2 > 0) { if (n2 > S.base.icr) S.covNote += (S.covNote ? " " : "") + `The ${n2.toFixed(1)}x interest-cover covenant is above today's ${S.base.icr.toFixed(1)}x.`; S.stress.covIcr = n2; }
        model(); S.base = S.m; }
      DD.logTo("fLog", `Credit committee: ${S.c.decision}`);
      DD.board("fBoard", ST, -1, 4);
      render();
      const snap = S;
      DD.followup("fAsk", () => ({ borrower: snap.f, facility: { amount_m: snap.amt, type: snap.type, tenor: snap.tenor }, metrics: snap.m, analyst: snap.b, committee: snap.c }), "credit committee of a lender", snap.f.name || snap.co)._seed(["How much more debt could this borrower carry?", "What happens to recovery if EBITDA halves?", "Which covenant is most likely to bite first?"]);
      const h = store.get("cr_hist", []).filter((x) => x !== co); h.unshift(co); store.set("cr_hist", h.slice(0, 6));
    } catch (e) {
      DD.board("fBoard", ST, -1, S.c ? 4 : S.m ? 3 : S.b ? 2 : S.f ? 1 : 0);
      DD.errTo("fMsg", e.message || "Something went wrong.", e.stop ? null : run);
      if (!S.m) $("fOut").innerHTML = ""; else render();
    }
    busy = false; $("fRun").disabled = false; DD.pulse("done"); if (S && S.m) window.dispatchEvent(new CustomEvent("dd:credit-done", { detail: S }));
  }

  /* ---------- never leave a gap: second targeted search, then labelled estimates ---------- */
  const KEYS = ["revenue_m", "ebitda_m", "interest_expense_m", "cash_m", "capex_m", "tax_m", "gross_debt_m"];
  const missing = (f) => KEYS.filter((k) => !(num(f[k]) > 0)).concat((f.tranches || []).filter((t) => num(t.amount_m) > 0).length ? [] : ["tranches"]);
  async function fillGaps(co) {
    const f = S.f; f.estimated = f.estimated || [];
    let gap = missing(f);
    if (gap.length) {
      DD.logTo("fLog", `Capital structure agent: ${gap.length} figures not found (${gap.join(", ")}). Running a second, targeted search`);
      try {
        const r = await ask(`You are a credit analyst completing a data sheet for "${f.name || co}" (${f.sector || ""}, ${f.fy || "latest year"}, currency ${f.currency || "EUR"}, revenue ${f.revenue_m || "?"}m, EBITDA ${f.ebitda_m || "?"}m). Find ONLY these missing items in the live web results (balance sheet, cash-flow statement, debt note, bond prospectus): ${gap.join(", ")}. "tranches" means the list of existing loans and bonds. If a number is truly not public, give your best estimate from the company's size and sector and list it in "estimated". Millions of the reporting currency.
Return ONLY JSON: {"revenue_m":n,"ebitda_m":n,"interest_expense_m":n,"cash_m":n,"capex_m":n,"tax_m":n,"gross_debt_m":n,"tranches":[{"name":"","type":"","amount_m":n,"drawn_m":n,"rate_pct":n,"maturity_year":n}],"estimated":["field names you estimated"]}`, `${f.name || co} ${f.fy || ""} balance sheet cash gross debt bonds outstanding interest expense capex`);
        S.sources.push(...r.sources.filter((x) => safeUrl(x.url) && !S.sources.find((y) => y.url === x.url)));
        gap.forEach((k) => { if (k === "tranches") { if ((r.data.tranches || []).some((t) => num(t.amount_m) > 0)) f.tranches = r.data.tranches; } else if (num(r.data[k]) > 0) f[k] = +r.data[k]; });
        f.estimated.push(...(r.data.estimated || []).filter((k) => gap.includes(k)));
      } catch (e) { /* fall through to rules */ }
    }
    // last resort: transparent rules of thumb, every one listed as estimated
    const est = (k, v) => { if (!(num(f[k]) > 0) && v > 0) { f[k] = Math.round(v); f.estimated.push(k + " (rule of thumb)"); } };
    const rev = num(f.revenue_m), eb = num(f.ebitda_m);
    est("revenue_m", eb * 6); est("ebitda_m", num(f.revenue_m) * 0.12);
    const hasTr = (f.tranches || []).some((t) => num(t.amount_m) > 0);
    est("gross_debt_m", hasTr ? f.tranches.reduce((a, t) => a + (/rcf|revolv/i.test(t.type) ? num(t.drawn_m) : num(t.amount_m)), 0) : num(f.ebitda_m) * 2.5);
    if (!hasTr && num(f.gross_debt_m) > 0) { f.tranches = [{ name: "Existing financial debt (aggregate)", type: "Senior unsecured notes", amount_m: f.gross_debt_m, rate_pct: num(f.interest_expense_m) > 0 ? +(f.interest_expense_m / f.gross_debt_m * 100).toFixed(1) : 4.5, maturity_year: new Date().getFullYear() + 4 }]; f.estimated.push("debt split by instrument (aggregate shown)"); }
    est("interest_expense_m", num(f.gross_debt_m) * 0.05);
    est("cash_m", num(f.revenue_m) * 0.08);
    est("capex_m", num(f.revenue_m) * 0.04);
    est("tax_m", Math.max(0, (num(f.ebitda_m) - num(f.capex_m) - num(f.interest_expense_m)) * 0.25));
    f.estimated = [...new Set(f.estimated)];
    gap = missing(f);
    DD.logTo("fLog", gap.length ? `Capital structure agent: still missing ${gap.join(", ")}` : `Capital structure agent: data sheet complete${f.estimated.length ? ` (${f.estimated.length} items estimated, flagged below)` : ""}`);
  }

  /* ---------- models ---------- */
  const num = (v) => (v == null || isNaN(+v) ? 0 : +v);
  function model() {
    const f = S.f, st = S.stress, nt = TYPE(S.type);
    const ebitda0 = num(f.ebitda_m), ebitda = ebitda0 * (1 + st.ebitda / 100);
    const base = (f.tranches || []).filter((t) => num(t.amount_m) > 0).map((t) => { const ty = TYPE(t.type, t.name), drawn = ty.label === "RCF" && t.drawn_m != null ? num(t.drawn_m) : num(t.amount_m); return { name: t.name || t.type, ...ty, amount: drawn, commitment: num(t.amount_m), rate: num(t.rate_pct) || 5, mat: num(t.maturity_year) || null, isNew: false }; });
    const newRate = nt.float ? 3 + (nt.rank === 1 ? 4 : 5) : nt.rank === 1 ? 6.5 : nt.rank === 2 ? 7.5 : 10;
    const tr = [...base, { name: `New ${S.type}`, ...nt, amount: S.amt, rate: newRate, mat: new Date().getFullYear() + S.tenor, isNew: true }];
    const debt = tr.reduce((a, t) => a + t.amount, 0), cash = num(f.cash_m), nd = debt - cash;
    const interest = tr.reduce((a, t) => a + t.amount * (t.rate + (t.float ? st.rate / 100 : 0)) / 100, 0);
    const amort = tr.reduce((a, t) => a + t.amount * t.amort, 0);
    const capex = num(f.capex_m), tax = num(f.tax_m);
    const lev = ebitda > 0 ? debt / ebitda : 99, nlev = ebitda > 0 ? nd / ebitda : 99, icr = interest > 0 ? ebitda / interest : 99;
    const fccr = interest + amort > 0 ? (ebitda - capex - tax) / (interest + amort) : 99;
    const fcf = ebitda - capex - tax - interest;
    // shadow rating: leverage, coverage, business risk
    // shadow rating: leverage (60%) and interest cover (40%) mapped to agency-style bands, adjusted for business risk
    const levIdx = nlev <= 1 ? 11 : nlev <= 2 ? 8 : nlev <= 3 ? 6 : nlev <= 4 ? 4 : nlev <= 5 ? 3 : nlev <= 6 ? 2 : nlev <= 7 ? 1 : 0;
    const icrIdx = icr >= 10 ? 11 : icr >= 6 ? 8 : icr >= 4 ? 6 : icr >= 3 ? 4 : icr >= 2 ? 3 : icr >= 1.5 ? 2 : icr >= 1.1 ? 1 : 0;
    const brAdj = [0, 2, 1, 0, -1, -1, -2].at(Math.max(1, Math.min(6, Math.round(num(f.business_risk) || 3))));
    const idx = Math.max(0, Math.min(12, Math.round(0.6 * levIdx + 0.4 * icrIdx + brAdj)));
    const rating = LADDER[idx], pd = PD1Y[rating], cpd = 1 - Math.pow(1 - pd, S.tenor);
    // recovery waterfall at default: EBITDA falls 30% from today, sold at the distressed multiple, 5% admin costs
    const dm = num(f.distressed_multiple) || 5, evD = Math.max(0, ebitda0 * 0.7 * dm * 0.95);
    let left = evD; const ranks = [0, 1, 2, 3];
    const rec = {};
    ranks.forEach((r) => { const claims = tr.filter((t) => t.rank === r).reduce((a, t) => a + t.amount, 0); const got = Math.min(left, claims); rec[r] = claims ? got / claims : 0; left -= got; });
    const equityLeft = left;
    const recNew = rec[nt.rank], lgdFloor = [0.1, 0.15, 0.3, 0.5].at(nt.rank), lgd = Math.max(lgdFloor, 1 - recNew); // workout costs and timing mean no loan loses nothing
    const el = cpd * lgd * S.amt, elBps = (pd * lgd) * 1e4;
    const capBps = 0.08 * RW(rating) * 0.12 * 1e4; // 8% capital x risk weight x 12% cost of equity
    const reqBps = elBps + capBps + 35; // + 35 bps funding and operating costs
    // maturity wall
    const wall = {}; tr.forEach((t) => { if (t.mat) wall[t.mat] = (wall[t.mat] || 0) + t.amount; });
    // headroom against covenants (defaults: committee suggestion later, else market-standard)
    const covLev = st.covLev ?? Math.max(2, Math.ceil((nlev * 1.3) * 2) / 2), covIcr = st.covIcr ?? Math.max(1.5, Math.floor(icr * 0.7 * 2) / 2);
    if (st.covLev == null) { st.covLev = covLev; st.covIcr = covIcr; }
    const ebitdaBreachLev = nd > 0 ? 1 - nd / st.covLev / ebitda0 : 1; // fall in EBITDA (from today) that breaches leverage
    const ebitdaBreachIcr = 1 - (st.covIcr * interest) / ebitda0;
    const debtCap = Math.max(0, Math.min(st.covLev * ebitda0 * 0.85 + cash - (debt - S.amt), ((ebitda0 * 0.85) / 2.5 / 0.075) - (debt - S.amt)));
    const undrawn = num(f.undrawn_rcf_m) || base.filter((t) => t.label === "RCF").reduce((a, t) => a + Math.max(0, t.commitment - t.amount), 0);
    const liq = cash + undrawn, burn = fcf < 0 ? -fcf / 12 : 0;
    S.m = { tr, debt, cash, nd, ebitda, ebitda0, interest, amort, lev, nlev, icr, fccr, fcf, rating, idx, pd, cpd, lgd, recNew, rec, evD, equityLeft, el, elBps, capBps, reqBps, newRate, wall, ebitdaBreachLev, ebitdaBreachIcr, debtCap, liq, burn, runway: burn ? liq / burn : null, dm };
  }

  /* ---------- render ---------- */
  const cur = () => S.f.currency || "EUR";
  const sym = () => ({ EUR: "€", USD: "$", GBP: "£", INR: "₹", CHF: "CHF ", SEK: "SEK " }[cur()] || cur() + " ");
  const mm = (v) => (v == null || isNaN(v) ? "n/a" : v > 0 && v < 1 ? "< " + sym() + "1m" : sym() + (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + "bn" : Math.round(v) + "m"));
  const x = (v) => (!isFinite(v) || v >= 99 ? "n/m" : v >= 20 ? Math.round(v) + "x" : v.toFixed(1) + "x");
  const pc = (v, d = 0) => (v * 100).toFixed(d) + "%";
  const L = (a) => (a && a.length ? "<ul>" + a.map((i) => `<li>${esc(i)}</li>`).join("") + "</ul>" : "");
  const decCls = () => (!S.c ? "" : /decline/i.test(S.c.decision) ? "red" : /condition/i.test(S.c.decision) ? "amber" : "green");

  function render() {
    const f = S.f, M = S.m, b = S.b || {}, c = S.c;
    const score = Math.round((M.idx / 12) * 100);
    let h = `<div class="verdict rv in">${DD.gauge(score, "CREDIT SCORE")}<div><p class="eyebrow">${esc(f.country || "")} · ${esc(f.sector || "")} · agency rating: ${esc(f.rating || "n/a")}</p><h2>${esc(c ? c.headline : (f.name || S.co))}</h2><p>${esc(c ? c.rationale : f.summary || "")}</p></div>${c ? `<span class="vtag ${decCls()}">${esc(c.decision)}</span>` : ""}</div>`;
    // rating ladder + key numbers
    h += `<div class="card pad ratingcard" style="margin-top:16px"><div><div class="bar"><div><p class="eyebrow">Shadow rating · from leverage, coverage and business risk</p><h3 style="font-size:22px;margin-top:4px">${esc(M.rating)}${f.rating && /[ABC]/.test(f.rating) ? ` <span style="font:500 13px var(--sans);color:var(--ink-2)">vs agency ${esc(String(f.rating).split(/[ ,(]/)[0])}</span>` : ""} <span style="font:500 14px var(--sans);color:var(--ink-3)">${M.idx >= 7 ? "investment grade" : "high yield"} · 1-year PD ${pc(M.pd, 2)} · ${S.tenor}-year cumulative PD ${pc(M.cpd, 1)}</span></h3></div></div><div class="ladder">${LADDER.map((r, i) => `<span class="${i === M.idx ? "on " : ""}${i >= 7 ? "ig" : "hy"}">${r}</span>`).join("")}</div><p class="note" style="margin-top:4px">Indicative mapping to long-run average default rates on an S&P-style scale. Not an agency rating.</p></div>${radar()}</div>`;
    h += `<div class="kpis"><div class="kpi"><small>Pro forma gross leverage</small><b>${x(M.lev)}</b><em>debt ${mm(M.debt)} / EBITDA ${mm(M.ebitda)}</em></div><div class="kpi"><small>${M.nd < 0 ? "Net cash" : "Net leverage"}</small><b>${M.nd < 0 ? mm(-M.nd) : x(M.nlev)}</b><em>cash ${mm(M.cash)}</em></div><div class="kpi"><small>Interest cover</small><b class="${M.icr < 2 ? "dn" : ""}">${x(M.icr)}</b><em>interest ${mm(M.interest)}</em></div><div class="kpi"><small>Fixed-charge cover</small><b class="${M.fccr < 1.2 ? "dn" : ""}">${x(M.fccr)}</b><em>after capex, tax, amortisation</em></div><div class="kpi"><small>Free cash flow</small><b class="${M.fcf < 0 ? "dn" : "up"}">${mm(M.fcf)}</b><em>after interest</em></div><div class="kpi"><small>Liquidity</small><b>${mm(M.liq)}</b><em>${M.runway ? Math.round(M.runway) + " months runway at this burn" : "cash + undrawn RCF"}</em></div></div>`;
    // loss + pricing
    h += `<div class="two"><div class="card pad"><p class="eyebrow">Expected loss on the new ${esc(S.type)}</p><h3 style="font-size:22px;margin:4px 0">${mm(M.el)} over ${S.tenor} years</h3><div class="metric"><span>Probability of default</span><div class="gaugebar"><i style="width:${Math.min(100, M.cpd * 100 * 2)}%;background:var(--tomato)"></i></div><b>${pc(M.cpd, 1)} cumulative</b></div><div class="metric"><span>Loss given default</span><div class="gaugebar"><i style="width:${M.lgd * 100}%;background:var(--sun)"></i></div><b>${pc(M.lgd)}</b></div><div class="metric"><span>Exposure at default</span><div class="gaugebar"><i style="width:100%;background:var(--cobalt)"></i></div><b>${mm(S.amt)}</b></div><p class="note">EL = PD × LGD × EAD. LGD comes from the recovery waterfall, with a floor of ${pc([0.1, 0.15, 0.3, 0.5].at(TYPE(S.type).rank))} for workout costs and time to recover.</p></div>
      <div class="card pad"><p class="eyebrow">Risk-based pricing</p><h3 style="font-size:22px;margin:4px 0">Breakeven margin ≈ ${Math.round(M.reqBps)} bps</h3><div class="metric"><span>Expected loss</span><div class="gaugebar"><i style="width:${Math.min(100, M.elBps / M.reqBps * 100)}%;background:var(--tomato)"></i></div><b>${Math.round(M.elBps)} bps a year</b></div><div class="metric"><span>Cost of capital</span><div class="gaugebar"><i style="width:${Math.min(100, M.capBps / M.reqBps * 100)}%;background:var(--cobalt)"></i></div><b>${Math.round(M.capBps)} bps</b></div><div class="metric"><span>Funding & costs</span><div class="gaugebar"><i style="width:${35 / M.reqBps * 100}%;background:var(--lilac)"></i></div><b>35 bps</b></div><p style="font-size:13.5px;margin:10px 0 0">${c && c.pricing ? "<b>Committee asks:</b> " + esc(c.pricing) : "Assumed coupon on the new facility: " + M.newRate.toFixed(1) + "%"}</p><p class="note">8% capital × Basel risk weight × 12% cost of equity, plus 35 bps. Simplified; banks use internal models.</p></div></div>`;
    // stress lab
    h += `<div class="card pad stress" style="margin-top:16px" id="stressCard"><p class="eyebrow"><b>Covenant stress lab</b> · drag to break the deal</p><h3 style="font-size:22px;margin:4px 0" id="cushionH">${cushionText()}</h3>
      <div class="ctl"><label>EBITDA shock <b id="sEv">${S.stress.ebitda}%</b><input type="range" id="sE" min="-70" max="20" step="5" value="${S.stress.ebitda}"></label><label>Rate shock <b id="sRv">+${S.stress.rate} bps</b><input type="range" id="sR" min="0" max="500" step="25" value="${S.stress.rate}"></label><label>Max net leverage <b id="cLv">${S.stress.covLev.toFixed(1)}x</b><input type="range" id="cL" min="1" max="8" step="0.25" value="${S.stress.covLev}"></label><label>Min interest cover <b id="cIv">${S.stress.covIcr.toFixed(1)}x</b><input type="range" id="cI" min="1" max="6" step="0.25" value="${S.stress.covIcr}"></label></div>
      ${S.covNote ? `<div class="err" style="margin:10px 0">${esc(S.covNote)}</div>` : ""}<div id="stressOut">${stressOut()}</div><p class="note">Rate shock applies to floating-rate debt only. Covenant levels start where the committee would set them; move them to test a tighter or looser package.</p></div>`;
    // recovery waterfall + maturity wall
    const ranksName = { 0: "Super senior", 1: "Senior secured", 2: "Senior unsecured", 3: "Subordinated" };
    h += `<div class="two"><div class="card pad"><p class="eyebrow">Recovery waterfall at default</p><h3 style="font-size:20px;margin:4px 0">Enterprise value at default ${mm(M.evD)}</h3><p style="margin:0;color:var(--ink-2);font-size:13px">EBITDA down 30% from today × ${M.dm.toFixed(1)}x distressed multiple, less 5% restructuring costs. Paid in order of seniority.</p><div class="tbl"><table class="wfall"><thead><tr><th>Ranking</th><th>Claims</th><th>Recovery</th><th></th></tr></thead><tbody>${[0, 1, 2, 3].filter((r) => M.tr.some((t) => t.rank === r)).map((r) => { const cl = M.tr.filter((t) => t.rank === r).reduce((a, t) => a + t.amount, 0); return `<tr${TYPE(S.type).rank === r ? ' style="background:#eeebff"' : ""}><td><b>${ranksName[r]}</b>${TYPE(S.type).rank === r ? " · new facility" : ""}</td><td>${mm(cl)}</td><td><b>${pc(M.rec[r])}</b></td><td><div class="rbar"><i style="width:${M.rec[r] * 100}%"></i></div></td></tr>`; }).join("")}<tr><td>Equity</td><td></td><td>${mm(M.equityLeft)}</td><td></td></tr></tbody></table></div></div>
      <div class="card pad"><p class="eyebrow">Maturity wall</p><h3 style="font-size:20px;margin:4px 0">When the debt falls due</h3>${wallSvg()}<p class="note">Refinancing risk peaks where the bars are tallest. The new facility is shown in gold.</p></div></div>`;
    // capital structure
    h += `<div class="card pad" style="margin-top:16px"><p class="eyebrow">Capital structure · pro forma for the new facility</p><div class="tbl"><table><thead><tr><th>Instrument</th><th>Ranking</th><th>Amount</th><th>Coupon</th><th>Rate</th><th>Matures</th><th>× EBITDA (cumulative)</th></tr></thead><tbody>${(() => { let run = 0; return [...M.tr].sort((a, b) => a.rank - b.rank).map((t) => { run += t.amount; return `<tr${t.isNew ? ' style="background:#fff7e3"' : ""}><td><b>${esc(t.name)}</b></td><td>${ranksName[t.rank]}</td><td>${mm(t.amount)}${t.label === "RCF" && t.commitment > t.amount ? ` <span style="color:var(--ink-3);font-size:12px">drawn of ${mm(t.commitment)}</span>` : ""}</td><td>${t.rate.toFixed(1)}%${t.isNew ? " (assumed)" : ""}</td><td>${t.float ? "floating" : "fixed"}</td><td>${t.mat || "n/a"}</td><td>${x(run / M.ebitda0)}</td></tr>`; }).join(""); })()}</tbody></table></div><p class="note">${(f.estimated || []).length ? "Estimated by the agent: " + esc(f.estimated.join(", ")) + ". " : ""}Source: ${esc(f.fy || "latest")} accounts and filings found online. Verify against the latest audited statements.</p></div>`;
    // 5C + news scan
    const fc = b.five_c || {};
    if (b.five_c) h += `<div class="card pad" style="margin-top:16px"><p class="eyebrow">The five Cs of credit</p><div class="fivec" style="margin-top:10px">${["character", "capacity", "capital", "collateral", "conditions"].map((k) => { const v = fc[k] || {}; const s = Math.max(0, Math.min(5, +v.score || 0)); return `<div><b>${k[0].toUpperCase() + k.slice(1)}</b><span class="dots">${"●".repeat(s)}${"○".repeat(5 - s)}</span><p>${esc(v.note || "")}</p></div>`; }).join("")}</div>${b.industry ? `<p style="margin:12px 0 0;font-size:13.5px"><b>Sector outlook:</b> ${esc(b.industry)}</p>` : ""}${b.collateral ? `<p style="margin:6px 0 0;font-size:13.5px"><b>Collateral available:</b> ${esc(b.collateral)}</p>` : ""}</div>`;
    if (S.b) h += `<div class="two"><div class="card pad"><p class="eyebrow">Early-warning news scan</p><h3 style="font-size:20px;margin:4px 0 8px">${(b.signals || []).length ? (b.signals || []).length + " signals in recent news" : "No warning signals found"}</h3>${(b.signals || []).length ? `<ul class="ews">${b.signals.map((s) => `<li><span class="tag ${s.severity === "high" ? "red" : s.severity === "medium" ? "amber" : ""}">${esc(s.date || "")}</span><span>${esc(s.signal)}</span></li>`).join("")}</ul>` : `<p style="color:var(--ink-2);font-size:13.5px">The scan looked for rating actions, lawsuits, layoffs, adviser hires, CFO or auditor changes, late results and waivers.</p>`}</div>`
      + (c ? `<div class="card pad pm"><p class="eyebrow">Default pre-mortem · it is ${new Date().getFullYear() + S.tenor - 1} and the borrower has defaulted</p><p class="story">"${esc(c.default_story)}"</p><div class="k">What would make us wrong</div>${esc(c.wrong_if)}</div>` : `<div class="card pad"><div class="sk" style="height:160px"></div></div>`) + `</div>`;
    // committee
    if (c) h += `<div class="two"><div class="card pad memo" id="crMemo"><div class="bar"><p class="eyebrow">Credit committee paper</p><span class="sp"></span><button class="btn sm" id="crCp">Copy</button><button class="btn sm" id="crDl">Download .md</button></div><h2>${esc(c.decision)}: ${mm(S.amt)} ${esc(S.type)} to ${esc(f.name || S.co)}</h2><h3>Covenants</h3><table class="kpitab"><thead><tr><th>Covenant</th><th>Level</th><th>Why</th></tr></thead><tbody>${(c.covenants || []).map((v) => `<tr><td>${esc(v.name)}</td><td><b>${esc(v.level)}</b></td><td>${esc(v.why)}</td></tr>`).join("")}</tbody></table><h3>Security</h3><p>${esc(c.security)}</p><h3>Conditions precedent</h3>${L(c.conditions_precedent)}<h3>Questions for management</h3>${L(c.questions)}</div>
      <div class="card pad"><p class="eyebrow">Monitoring after drawdown</p><h3 style="font-size:20px;margin:4px 0 8px">Early-warning triggers</h3><table class="kpitab"><thead><tr><th>KPI</th><th>Trigger</th><th>Action</th></tr></thead><tbody>${(c.triggers || []).map((t) => `<tr><td>${esc(t.kpi)}</td><td>${esc(t.threshold)}</td><td>${esc(t.action)}</td></tr>`).join("")}</tbody></table><div class="k" style="margin-top:14px">Debt capacity</div><p style="font-size:13.5px;margin:0">${M.debtCap > 1 ? `At today's EBITDA, the borrower could carry about <b>${mm(M.debtCap)}</b> of new debt and still keep 15% leverage headroom and 2.5x interest cover.` : `<b>No room for more debt:</b> existing debt already uses all capacity at 15% leverage headroom and 2.5x interest cover. Any new money should refinance, not add.`}</p></div></div>`;
    if (S.sources.length) h += `<div class="card pad" style="margin-top:16px"><p class="eyebrow">Sources read (${S.sources.length})</p><div class="srcs" style="columns:2 280px;column-gap:24px">${S.sources.slice(0, 16).map((s) => `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(String(s.title).slice(0, 80))}</a>`).join("")}</div><p class="note">Nothing here is investment advice.</p></div>`;
    $("fOut").innerHTML = h;
    DD.animate($("fOut"));
  }

  function cushionText() { const c = Math.min(S.m.ebitdaBreachLev, S.m.ebitdaBreachIcr); return c <= 0 ? '<span class="dn">A covenant is already breached at today\'s EBITDA</span>' : `EBITDA can fall <span>${pc(c)}</span> before a covenant breaks`; }
  /* credit radar: six dimensions scored 0-100, higher = safer */
  function radar() {
    const M = S.m, fc = (S.b || {}).five_c || {}, cl = (v) => Math.max(4, Math.min(100, v));
    const ax = [
      ["Leverage", cl(100 - (M.nlev / 7) * 100)], ["Coverage", cl((Math.min(M.icr, 12) / 12) * 100)], ["Cash flow", cl(M.fcf > 0 ? 50 + Math.min(50, (M.fcf / Math.max(1, M.ebitda0)) * 150) : 50 + Math.max(-46, (M.fcf / Math.max(1, M.ebitda0)) * 150))],
      ["Liquidity", cl(M.runway ? Math.min(100, M.runway * 3) : 70 + Math.min(30, (M.liq / Math.max(1, M.debt)) * 60))], ["Collateral", cl(((+(fc.collateral || {}).score || 3) / 5) * 100)], ["Business", cl(((7 - (num(S.f.business_risk) || 3)) / 6) * 100)],
    ];
    const C = 150, R = 105, pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / ax.length; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
    const rings = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${ax.map((_, i) => pt(i, R * k).join(",")).join(" ")}" fill="none" stroke="#e0def0"/>`).join("");
    const spokes = ax.map((_, i) => `<line x1="${C}" y1="${C}" x2="${pt(i, R)[0]}" y2="${pt(i, R)[1]}" stroke="#e0def0"/>`).join("");
    const poly = ax.map((a, i) => pt(i, (R * a[1]) / 100).join(",")).join(" ");
    const labels = ax.map((a, i) => { const [lx, ly] = pt(i, R + 22); return `<text x="${lx}" y="${ly}" text-anchor="middle">${a[0]}</text><text class="val" x="${lx}" y="${ly + 13}" text-anchor="middle">${Math.round(a[1])}</text>`; }).join("");
    return `<svg class="radar" viewBox="0 0 300 300" width="100%" role="img" aria-label="Credit radar"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b7bff" stop-opacity=".55"/><stop offset="1" stop-color="#e8b44a" stop-opacity=".45"/></linearGradient><linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5b4cf0" stop-opacity="0"/><stop offset="1" stop-color="#5b4cf0" stop-opacity=".18"/></linearGradient></defs>${rings}${spokes}<path class="radar-sweep" d="M${C} ${C}L${C + R} ${C}A${R} ${R} 0 0 0 ${pt(0, R)[0] + R * 0.0} ${C - R * 0.98}Z" fill="url(#sw)"/><polygon class="radar-poly" points="${poly}" fill="url(#rg)" stroke="#5b4cf0" stroke-width="2"/>${ax.map((a, i) => { const [px, py] = pt(i, (R * a[1]) / 100); return `<circle cx="${px}" cy="${py}" r="4" fill="#fff" stroke="#5b4cf0" stroke-width="2"/>`; }).join("")}${labels}</svg>`;
  }

  function stressOut() {
    const M = S.m, st = S.stress;
    const levH = M.nlev < 50 ? (st.covLev - M.nlev) / st.covLev : -1, icrH = M.icr < 50 ? (M.icr - st.covIcr) / st.covIcr : 1;
    const row = (name, val, cov, head, good) => `<div class="metric"><span>${name}</span><div class="gaugebar"><i style="width:${Math.max(3, Math.min(100, (good ? 1 - Math.max(0, head) : 1 - Math.max(0, head)) * 100))}%;background:${head < 0 ? "var(--tomato)" : head < 0.15 ? "var(--sun)" : "var(--mint)"}"></i></div><b class="${head < 0 ? "dn" : ""}">${val} vs ${cov} · ${head < 0 ? "BREACH" : pc(head) + " headroom"}</b></div>`;
    return row("Net leverage", x(M.nlev), st.covLev.toFixed(1) + "x max", levH, false) + row("Interest cover", x(M.icr), st.covIcr.toFixed(1) + "x min", icrH, true) + `<div class="metric"><span>Free cash flow</span><div class="gaugebar"><i style="width:${M.fcf < 0 ? 100 : 20}%;background:${M.fcf < 0 ? "var(--tomato)" : "var(--mint)"}"></i></div><b class="${M.fcf < 0 ? "dn" : "up"}">${mm(M.fcf)}${M.runway ? " · " + Math.round(M.runway) + " months of liquidity" : ""}</b></div>`;
  }

  function wallSvg() {
    const M = S.m, yrs = Object.keys(M.wall).map(Number).sort((a, b) => a - b);
    if (!yrs.length) return '<p style="color:var(--ink-3)">No maturity dates found.</p>';
    const mx = Math.max(...yrs.map((y) => M.wall[y])), W = 520, H = 200, bw = Math.min(56, (W - 40) / yrs.length - 10), newY = new Date().getFullYear() + S.tenor;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Debt maturities by year" class="wf">${yrs.map((y, i) => { const hgt = (M.wall[y] / mx) * (H - 60), x0 = 20 + i * ((W - 40) / yrs.length); return `<rect x="${x0}" y="${H - 30 - hgt}" width="${bw}" height="${hgt}" rx="5" fill="${y === newY ? "#e8b44a" : "#5b4cf0"}"/><text x="${x0 + bw / 2}" y="${H - 36 - hgt}" text-anchor="middle" font-weight="600">${mm(M.wall[y])}</text><text x="${x0 + bw / 2}" y="${H - 12}" text-anchor="middle">${y}</text>`; }).join("")}</svg>`;
  }

  $("fOut").addEventListener("input", (e) => {
    if (!S || !S.m) return; const t = e.target, st = S.stress;
    if (t.id === "sE") { st.ebitda = +t.value; $("sEv").textContent = st.ebitda + "%"; }
    else if (t.id === "sR") { st.rate = +t.value; $("sRv").textContent = "+" + st.rate + " bps"; }
    else if (t.id === "cL") { st.covLev = +t.value; $("cLv").textContent = st.covLev.toFixed(1) + "x"; }
    else if (t.id === "cI") { st.covIcr = +t.value; $("cIv").textContent = st.covIcr.toFixed(1) + "x"; }
    else return;
    model();
    $("stressOut").innerHTML = stressOut();
    $("cushionH").innerHTML = cushionText();
  });

  function paper() {
    const f = S.f, M = S.base || S.m, c = S.c || {}, Lm = (a) => (a || []).map((i) => "- " + i).join("\n");
    return `# Credit committee paper: ${f.name || S.co}\n\n**Request:** ${S.amt}m ${S.type}, ${S.tenor} years · **Decision:** ${c.decision || "pending"}\n\n${c.rationale || ""}\n\n## Credit profile\n- Agency rating: ${f.rating || "n/a"} · shadow rating ${M.rating}\n- Pro forma gross leverage ${x(M.lev)}, net ${x(M.nlev)}, interest cover ${x(M.icr)}, FCCR ${x(M.fccr)}\n- ${S.tenor}-year PD ${pc(M.cpd, 1)}, LGD ${pc(M.lgd)}, expected loss ${mm(M.el)}\n- Breakeven margin about ${Math.round(M.reqBps)} bps; committee asks: ${c.pricing || "n/a"}\n- EBITDA cushion before covenant breach: ${pc(Math.max(0, Math.min(M.ebitdaBreachLev, M.ebitdaBreachIcr)))}\n\n## Covenants\n${(c.covenants || []).map((v) => `- ${v.name}: ${v.level} (${v.why})`).join("\n")}\n\n## Security\n${c.security || ""}\n\n## Conditions precedent\n${Lm(c.conditions_precedent)}\n\n## Early-warning triggers\n${(c.triggers || []).map((t) => `- ${t.kpi}: ${t.threshold} → ${t.action}`).join("\n")}\n\n## Default pre-mortem\n${c.default_story || ""}\n\nWhat would make us wrong: ${c.wrong_if || ""}\n\n## News signals\n${((S.b || {}).signals || []).map((s) => `- [${s.severity}] ${s.date}: ${s.signal}`).join("\n") || "- none found"}\n\n---\nDiligence Desk (aryanskothari.vercel.app). Nothing here is investment advice.\n`;
  }
  $("fOut").addEventListener("click", (e) => {
    if (e.target.id === "crCp") copy(paper(), "Credit paper copied");
    if (e.target.id === "crDl") download(`credit-paper-${S.co.replace(/\W+/g, "-").toLowerCase()}.md`, paper(), "text/markdown");
  });
})();

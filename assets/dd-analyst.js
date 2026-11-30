/* Desk 06 · Credit analyst: portfolio risk & risk governance (second line of defence).
   Portfolio & KRIs (risk-committee pack) · New deal review (leveraged / acquisition finance and asset-backed)
   · Controls (RCSA heat map + QA sampling) · Outsourcing KPIs · ESG · Committee summary.
   Everything runs in the browser and is saved on this device. Demo data until you load your own. */
(function () {
  const { esc, store, toast, download, copy } = App;
  const $ = (id) => document.getElementById(id);
  const root = $("aApp"); if (!root) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pc = (v, d = 0) => (v == null || !isFinite(v) ? "n/a" : (v * 100).toFixed(d) + "%");
  const em = (v) => (v == null || !isFinite(v) ? "n/a" : (v < 0 ? "−€" : "€") + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(2) + "bn" : Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0) + "m"));
  const xx = (v) => (v == null || !isFinite(v) ? "n/a" : v.toFixed(1) + "x");
  const RAT = ["BBB", "BBB-", "BB+", "BB", "BB-", "B+", "B", "B-", "CCC+", "CCC"], PD = { BBB: 0.002, "BBB-": 0.003, "BB+": 0.005, BB: 0.008, "BB-": 0.013, "B+": 0.022, B: 0.035, "B-": 0.055, "CCC+": 0.12, CCC: 0.2 };
  const SECT = ["Healthcare", "Software", "Business services", "Industrials", "Consumer", "Chemicals", "Energy", "Transport", "Real estate", "Financials"];
  const TYPES = ["LevFin (LBO)", "Acquisition finance", "Asset-backed", "Corporate"];
  const P0 = [
    ["Borrower A · lab services LBO", "LevFin (LBO)", "Healthcare", "France", 42, "B", 5.6, 2.4, 22, 4, 0],
    ["Borrower B · payroll software", "LevFin (LBO)", "Software", "Germany", 38, "B+", 6.1, 2.1, 18, 4, 0],
    ["Borrower C · trade receivables", "Asset-backed", "Business services", "France", 55, "BB+", 0, 0, 30, 3, 0],
    ["Borrower D · specialty chemicals", "Acquisition finance", "Chemicals", "Belgium", 30, "B", 5.2, 2.6, 12, 2, 1],
    ["Borrower E · equipment leases", "Asset-backed", "Transport", "Netherlands", 46, "BB", 0, 0, 26, 3, 0],
    ["Borrower F · packaging", "LevFin (LBO)", "Industrials", "Italy", 28, "B-", 6.4, 1.8, 9, 2, 1],
    ["Borrower G · consumer brands", "Acquisition finance", "Consumer", "Spain", 24, "BB-", 4.1, 3.4, 24, 3, 0],
    ["Borrower H · auto loans pool", "Asset-backed", "Financials", "Germany", 40, "BBB-", 0, 0, 35, 3, 0],
    ["Borrower I · energy services", "Corporate", "Energy", "France", 22, "BB", 3.2, 4.1, 28, 1, 0],
    ["Borrower J · data centres", "LevFin (LBO)", "Real estate", "Ireland", 35, "B+", 5.9, 2.0, 15, 3, 0],
  ].map((r) => ({ n: r[0], t: r[1], s: r[2], c: r[3], e: r[4], r: r[5], lev: r[6], icr: r[7], hd: r[8], esg: r[9], wl: r[10] }));
  let PORT = store.get("an_port", null) || P0.map((x) => ({ ...x }));
  const save = () => store.set("an_port", PORT);
  let tab = "home";

  /* ---------- KRI engine ---------- */
  const LIM = [
    ["single", "Largest single name", 0.12, 0.15, "of exposure"], ["top5", "Top-5 concentration", 0.45, 0.5, "of exposure"], ["sector", "Largest sector", 0.25, 0.3, "of exposure"],
    ["sub", "Rated B- or below", 0.2, 0.25, "of exposure"], ["lev", "Weighted leverage (cash-flow loans)", 5.0, 5.5, "net debt / EBITDA"], ["hd", "Covenant headroom < 15%", 0.15, 0.2, "of exposure"], ["esg", "ESG high risk (score ≤ 2)", 0.15, 0.2, "of exposure"],
  ];
  function kri(P) {
    const T = P.reduce((a, b) => a + +b.e, 0) || 1, sorted = [...P].sort((a, b) => b.e - a.e), by = (k) => P.reduce((m, x) => ((m[x[k]] = (m[x[k]] || 0) + +x.e), m), {});
    const sec = by("s"), cf = P.filter((x) => x.lev > 0), cfT = cf.reduce((a, b) => a + +b.e, 0) || 1;
    const v = { single: sorted[0] ? sorted[0].e / T : 0, top5: sorted.slice(0, 5).reduce((a, b) => a + +b.e, 0) / T, sector: Math.max(...Object.values(sec)) / T,
      sub: P.filter((x) => RAT.indexOf(x.r) >= RAT.indexOf("B-")).reduce((a, b) => a + +b.e, 0) / T, lev: cf.reduce((a, b) => a + b.e * b.lev, 0) / cfT,
      hd: P.filter((x) => +x.hd < 15).reduce((a, b) => a + +b.e, 0) / T, esg: P.filter((x) => +x.esg <= 2).reduce((a, b) => a + +b.e, 0) / T };
    const el = P.reduce((a, b) => a + b.e * (PD[b.r] || 0.05) * (b.t === "Asset-backed" ? 0.25 : 0.45), 0);
    const rows = LIM.map(([k, l, amber, red, u]) => ({ k, l, v: v[k], amber, red, u, rag: v[k] >= red ? "red" : v[k] >= amber ? "amber" : "green" }));
    return { T, rows, el, sec, top: sorted[0], sorted, wl: P.filter((x) => +x.wl).length };
  }
  const fmtK = (r, v) => (r.k === "lev" ? xx(v) : pc(v, 1));

  /* ---------- tiny charts ---------- */
  const ragC = { green: "#1f6f54", amber: "#d49a2a", red: "#c2413b" };
  function gaugeBar(r) { const mx = r.red * 1.6, w = clamp(r.v / mx, 0, 1) * 100; return `<div class="an-g"><i style="width:${w}%;background:${ragC[r.rag]}"></i><b style="left:${(r.amber / mx) * 100}%"></b><b class="r" style="left:${(r.red / mx) * 100}%"></b></div>`; }
  function line(series, labels, o = {}) {
    const W = 560, H = 200, L = 40, all = series.flatMap((s) => s.pts).concat(o.h != null ? [o.h] : []), lo = Math.min(...all) * 0.95, hi = Math.max(...all) * 1.05 || 1;
    const X = (i) => L + (i * (W - L - 12)) / Math.max(1, labels.length - 1), Y = (v) => H - 26 - ((v - lo) / (hi - lo || 1)) * (H - 40);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="lchart">${o.h != null ? `<line x1="${L}" x2="${W - 8}" y1="${Y(o.h)}" y2="${Y(o.h)}" stroke="#c2413b" stroke-dasharray="5 4"/><text x="${W - 10}" y="${Y(o.h) - 5}" text-anchor="end" fill="#c2413b">${esc(o.hl || "")}</text>` : ""}${series.map((s) => `<path class="drawline" d="${s.pts.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join("")}" fill="none" stroke="${s.c}" stroke-width="3"/>${s.pts.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${s.c}"><title>${esc(s.l)} ${esc(labels[i])}: ${(o.f || ((z) => z.toFixed(1)))(v)}</title></circle>`).join("")}`).join("")}${labels.map((l, i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>`).join("")}</svg><div class="legend2">${series.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.l)}</span>`).join("")}</div>`;
  }
  const kp = (a) => `<div class="labk">${a.map(([l, v, s, c]) => `<div class="${c || ""}"><small>${esc(l)}</small><b>${v}</b>${s ? `<em>${s}</em>` : ""}</div>`).join("")}</div>`;
  const note = (t) => `<p class="labx">${t}</p>`;
  const sl = (k, l, mn, mx, st, v, f) => `<label class="msl"><span>${esc(l)}</span><b data-o="${k}">${f(v)}</b><input type="range" data-s="${k}" min="${mn}" max="${mx}" step="${st}" value="${v}"></label>`;

  /* ================= 1. PORTFOLIO & KRIs ================= */
  function port() {
    const K = kri(PORT), br = K.rows.filter((r) => r.rag === "red"), am = K.rows.filter((r) => r.rag === "amber");
    const buckets = ["BBB", "BB", "B", "CCC"], bk = (r) => (r.startsWith("BBB") ? "BBB" : r.startsWith("BB") ? "BB" : r.startsWith("CCC") ? "CCC" : "B");
    const secs = [...new Set(PORT.map((x) => x.s))], cell = (s, b) => PORT.filter((x) => x.s === s && bk(x.r) === b).reduce((a, x) => a + +x.e, 0), mx = Math.max(1, ...secs.flatMap((s) => buckets.map((b) => cell(s, b))));
    return kp([["Total exposure", em(K.T), PORT.length + " borrowers"], ["Expected loss (1y)", em(K.el), pc(K.el / K.T, 2) + " of exposure"], ["KRI breaches", br.length + " red · " + am.length + " amber", br.length ? "escalate to the committee" : "within appetite", br.length ? "neg" : am.length ? "" : "pos"], ["Watchlist", K.wl + " names", "flagged for close monitoring", K.wl ? "neg" : "pos"]])
      + `<div class="an-kri">${K.rows.map((r, i) => `<div class="an-kr ${r.rag}" style="animation-delay:${i * 0.05}s"><span>${esc(r.l)}</span><b>${fmtK(r, r.v)}</b><em>limit ${fmtK(r, r.red)} · trigger ${fmtK(r, r.amber)}</em>${gaugeBar(r)}</div>`).join("")}</div>`
      + note(`Each KRI is checked against an early-warning trigger (amber) and a limit (red) set in the risk appetite. ${br.length ? `<b>${br.map((r) => r.l.toLowerCase()).join(", ")}</b> breach the limit and must be reported to the risk committee with an action plan.` : am.length ? `${am.map((r) => r.l.toLowerCase()).join(", ")} ${am.length > 1 ? "are" : "is"} above the trigger: monitor and explain the trend.` : "All indicators are within appetite."}`)
      + `<h4 class="an-h">Concentration heat map · exposure by sector and rating</h4><div class="an-heat" style="--n:${buckets.length}"><span></span>${buckets.map((b) => `<b>${b}</b>`).join("")}${secs.map((s) => `<span>${esc(s)}</span>${buckets.map((b) => { const v = cell(s, b); return `<i style="--a:${(v / mx).toFixed(2)}" title="${esc(s)} · ${b}: ${em(v)}">${v ? em(v) : ""}</i>`; }).join("")}`).join("")}</div>
      <h4 class="an-h">Portfolio <small>· edit any cell; saved on this device</small></h4>
      <div class="tbl an-tbl"><table><thead><tr><th>Borrower</th><th>Type</th><th>Sector</th><th>Country</th><th>Exposure €m</th><th>Rating</th><th>Leverage</th><th>ICR</th><th>Headroom %</th><th>ESG 1–5</th><th>Watch</th><th></th></tr></thead><tbody>${PORT.map((x, i) => `<tr class="${+x.wl ? "wl" : ""}"><td><input data-i="${i}" data-f="n" value="${esc(x.n)}"></td><td><select data-i="${i}" data-f="t">${TYPES.map((t) => `<option${t === x.t ? " selected" : ""}>${t}</option>`).join("")}</select></td><td><select data-i="${i}" data-f="s">${SECT.map((t) => `<option${t === x.s ? " selected" : ""}>${t}</option>`).join("")}</select></td><td><input data-i="${i}" data-f="c" value="${esc(x.c)}" class="sm"></td><td><input type="number" data-i="${i}" data-f="e" value="${x.e}" class="num"></td><td><select data-i="${i}" data-f="r">${RAT.map((t) => `<option${t === x.r ? " selected" : ""}>${t}</option>`).join("")}</select></td><td><input type="number" step="0.1" data-i="${i}" data-f="lev" value="${x.lev}" class="num"></td><td><input type="number" step="0.1" data-i="${i}" data-f="icr" value="${x.icr}" class="num"></td><td><input type="number" data-i="${i}" data-f="hd" value="${x.hd}" class="num"></td><td><input type="number" min="1" max="5" data-i="${i}" data-f="esg" value="${x.esg}" class="num"></td><td><input type="checkbox" data-i="${i}" data-f="wl" ${+x.wl ? "checked" : ""}></td><td><button class="x" data-del="${i}" aria-label="Remove">×</button></td></tr>`).join("")}</tbody></table></div>
      <div class="bar" style="margin-top:10px"><button class="btn sm primary" data-act="imp">⬆ Load your loan book (CSV)</button><button class="btn sm" data-act="tpl">Download template</button><button class="btn sm" data-act="add">+ Add borrower</button><button class="btn sm" data-act="reset">Back to demo data</button><span class="sp"></span><button class="btn sm" data-act="csv">Export risk-committee pack (CSV)</button></div>
      <p class="note">Demo loan book until you load your own. Leverage and ICR left at 0 for asset-backed deals, which are sized on the collateral, not on EBITDA.</p>`;
  }

  /* ================= 2. NEW DEAL REVIEW ================= */
  let DM = "lbo";
  const LB0 = { ebitda: 40, ev: 10, lev: 5.5, mrg: 4.25, eur: 2.25, am: 1, g: 4, capex: 3, tax: 25, nwc: 1.5, cov: 6.5, rev: 260 };
  const AB0 = { pool: 300, elig: 90, adv: 85, def: 3, rec: 40, dil: 1.5, xs: 4, mult: 4, tenor: 3 };
  let LB = { ...LB0, ...store.get("an_lbo", {}) }, AB = { ...AB0, ...store.get("an_abf", {}) };
  function lbo() {
    const v = LB, rows = []; let debt = v.ebitda * v.lev, e = v.ebitda, rev = v.rev; const rate = (v.mrg + v.eur) / 100;
    for (let y = 1; y <= 5; y++) { rev *= 1 + v.g / 100; e *= 1 + v.g / 100; const int = debt * rate, am = Math.min(debt, v.ebitda * v.lev * v.am / 100), tax = Math.max(0, (e * 0.75 - int) * v.tax / 100), cap = rev * v.capex / 100, nwc = rev * v.nwc / 100 * (v.g / 100) * 10, cfads = e - tax - cap - nwc, ds = int + am, dscr = ds ? cfads / ds : 9, sweep = Math.max(0, (cfads - ds) * 0.5); debt = Math.max(0, debt - am - sweep);
      const lev = debt / e, head = 1 - lev / (v.cov - Math.min(y - 1, 4) * 0.25); rows.push({ y, e, int, am, cfads, dscr, icr: e / int, lev, debt, head, sweep, covL: v.cov - Math.min(y - 1, 4) * 0.25 }); }
    return rows;
  }
  function abf() {
    const v = AB, eligible = v.pool * v.elig / 100, bb = eligible * v.adv / 100, ce = 1 - v.adv / 100, exp = v.def / 100 * (1 - v.rec / 100) * v.tenor + v.dil / 100, stressed = exp * v.mult, cover = (ce + v.xs / 100 * v.tenor) / exp, stressCover = (ce + v.xs / 100 * v.tenor) / stressed;
    const grade = stressCover >= 1.5 ? ["Strong", "pos"] : stressCover >= 1 ? ["Adequate", ""] : ["Weak", "neg"];
    return { eligible, bb, ce, exp, stressed, cover, stressCover, grade, oc: eligible / bb - 1 };
  }
  function deal() {
    const tog = `<div class="scenb" style="max-width:420px"><button data-dm="lbo" class="${DM === "lbo" ? "on" : ""}">Leveraged / acquisition finance</button><button data-dm="abf" class="${DM === "abf" ? "on" : ""}">Asset-backed financing</button></div>`;
    if (DM === "lbo") { const R = lbo(), v = LB, minH = Math.min(...R.map((r) => r.head)), minD = Math.min(...R.map((r) => r.dscr)), y3 = R.find((r) => r.lev <= 4);
      const f = { ebitda: [10, Math.max(300, Math.round(v.ebitda * 3)), 1, (z) => em(+z)], rev: [50, Math.max(2000, Math.round(v.rev * 3)), 10, (z) => em(+z)], ev: [6, 16, 0.5, (z) => (+z).toFixed(1) + "x"], lev: [2, 7.5, 0.25, (z) => (+z).toFixed(2) + "x"], mrg: [2, 7, 0.25, (z) => (+z).toFixed(2) + "%"], eur: [0, 5, 0.25, (z) => (+z).toFixed(2) + "%"], am: [0, 10, 0.5, (z) => (+z).toFixed(1) + "%/yr"], g: [-10, 15, 0.5, (z) => (+z).toFixed(1) + "%"], capex: [0, 10, 0.25, (z) => (+z).toFixed(2) + "% rev"], tax: [0, 35, 1, (z) => z + "%"], nwc: [0, 10, 0.5, (z) => (+z).toFixed(1) + "% rev"], cov: [3, 9, 0.25, (z) => (+z).toFixed(2) + "x"] };
      const L = { ebitda: "EBITDA (€m)", rev: "Revenue (€m)", ev: "Purchase price, EV/EBITDA", lev: "Senior debt / EBITDA", mrg: "Margin over Euribor", eur: "Euribor", am: "Amortisation (of initial debt)", g: "EBITDA & revenue growth", capex: "Capex", tax: "Tax rate", nwc: "Working-capital intensity", cov: "Leverage covenant (steps down 0.25x a year)" };
      return tog + `<div class="labgrid"><div class="labin">${Object.keys(f).map((k) => sl("lb_" + k, L[k], f[k][0], f[k][1], f[k][2], v[k], f[k][3])).join("")}<button class="btn sm" data-act="lbreset">Reset</button></div><div>
        ${kp([["Equity cushion", pc(1 - v.lev / v.ev), `${xx(v.ev - v.lev)} of EBITDA below the debt`, 1 - v.lev / v.ev >= 0.4 ? "pos" : "neg"], ["Min. DSCR", xx(minD), "cash flow ÷ debt service", minD >= 1.2 ? "pos" : "neg"], ["Tightest covenant headroom", pc(minH), "EBITDA cushion before breach", minH >= 0.25 ? "pos" : minH >= 0.15 ? "" : "neg"], ["Leverage below 4.0x", y3 ? "Year " + y3.y : "not in 5 years"]])}
        ${note(`The sponsor pays ${xx(v.ev)} EBITDA and finances ${xx(v.lev)} with senior debt at Euribor + ${v.mrg.toFixed(2)}% (all-in ${(v.mrg + v.eur).toFixed(2)}%), so equity covers ${pc(1 - v.lev / v.ev)} of the price. Cash flow available for debt service covers interest and amortisation <b>${xx(minD)}</b> at its tightest, and EBITDA can fall <b>${pc(minH)}</b> before the leverage covenant breaks. ${minH < 0.15 ? "Headroom is below 15%: ask for a covenant reset or lower leverage." : minD < 1.2 ? "Debt service cover is thin: push for lower amortisation or more equity." : "The structure works on these assumptions."}`)}
        ${line([{ l: "Net leverage", c: "#123a63", pts: R.map((r) => r.lev) }, { l: "Covenant", c: "#c2413b", pts: R.map((r) => r.covL) }, { l: "DSCR", c: "#1f6f54", pts: R.map((r) => Math.min(r.dscr, 6)) }], R.map((r) => "Y" + r.y), { f: (z) => z.toFixed(2) + "x" })}
        <div class="tbl"><table class="mtab"><thead><tr><th>€m</th>${R.map((r) => `<th>Y${r.y}</th>`).join("")}</tr></thead><tbody>${[["EBITDA", "e"], ["Interest", "int"], ["Amortisation", "am"], ["Cash flow for debt service", "cfads"], ["Cash sweep (50%)", "sweep"], ["Senior debt, end of year", "debt"]].map(([l, k]) => `<tr><td>${l}</td>${R.map((r) => `<td>${r[k].toFixed(1)}</td>`).join("")}</tr>`).join("")}<tr class="tot"><td>DSCR</td>${R.map((r) => `<td>${xx(r.dscr)}</td>`).join("")}</tr><tr><td>Headroom</td>${R.map((r) => `<td style="color:${r.head < 0.15 ? "#c2413b" : "inherit"}">${pc(r.head)}</td>`).join("")}</tr></tbody></table></div>
        <div class="bar"><input id="anCo" placeholder="Run the full credit DD on a named borrower…" style="flex:1"><button class="btn sm primary" data-act="tocredit">Open in Credit DD →</button></div></div></div>`; }
    const A = abf(), v = AB, f = { pool: [20, 2000, 10, (z) => em(+z)], elig: [50, 100, 1, (z) => z + "%"], adv: [50, 98, 0.5, (z) => z + "%"], def: [0, 15, 0.1, (z) => (+z).toFixed(1) + "%/yr"], rec: [0, 90, 1, (z) => z + "%"], dil: [0, 8, 0.1, (z) => (+z).toFixed(1) + "%"], xs: [0, 10, 0.25, (z) => (+z).toFixed(2) + "%/yr"], mult: [1, 6, 0.25, (z) => (+z).toFixed(2) + "x"], tenor: [1, 7, 1, (z) => z + " yrs"] };
    const L = { pool: "Receivables / lease pool (€m)", elig: "Eligible after concentration & ageing cuts", adv: "Advance rate", def: "Expected default rate", rec: "Recovery on defaulted assets", dil: "Dilution (credit notes, disputes)", xs: "Excess spread", mult: "Stress multiple on expected loss", tenor: "Weighted average life" };
    const segs = [["Senior advance", A.bb, "#123a63"], ["Over-collateralisation", A.eligible - A.bb, "#1f6f54"], ["Ineligible", v.pool - A.eligible, "#5c5a7a"]];
    return tog + `<div class="labgrid"><div class="labin">${Object.keys(f).map((k) => sl("ab_" + k, L[k], f[k][0], f[k][1], f[k][2], v[k], f[k][3])).join("")}<button class="btn sm" data-act="abreset">Reset</button></div><div>
      ${kp([["Borrowing base", em(A.bb), "what the lender advances"], ["Credit enhancement", pc(A.ce, 1), "first-loss below the senior"], ["Loss coverage (stressed)", A.stressCover.toFixed(2) + "x", `${v.mult}x expected loss`, A.grade[1]], ["Structure", A.grade[0], A.stressCover >= 1 ? "senior survives the stress" : "senior takes losses in the stress", A.grade[1]]])}
      ${note(`Asset-backed lending is repaid from the pool, not from the company's EBITDA. Of ${em(v.pool)} of assets, ${em(A.eligible)} are eligible and the lender advances ${v.adv}%, so <b>${pc(A.ce, 1)}</b> of over-collateralisation plus ${v.xs}% a year of excess spread absorb losses first. Expected lifetime loss is ${pc(A.exp, 1)}; stressed ${v.mult}x it is ${pc(A.stressed, 1)}, covered <b>${A.stressCover.toFixed(2)}x</b>. Lenders also watch eligibility criteria, triggers (default and dilution ratios) and servicer quality.`)}
      <div class="an-stack">${segs.map(([l, val, c]) => `<i style="flex:${Math.max(val, 0.001)};background:${c}" title="${l}: ${em(val)}"><span>${l}<b>${em(val)}</b></span></i>`).join("")}</div>
      ${(() => { const st = [1, 2, 3, 4, 5, 6].map((m) => ({ m, l: A.exp * m, cov: A.ce + v.xs / 100 * v.tenor })); return line([{ l: "Stressed pool loss", c: "#c2413b", pts: st.map((s) => s.l * 100) }, { l: "Enhancement available", c: "#1f6f54", pts: st.map((s) => s.cov * 100) }], st.map((s) => s.m + "x"), { f: (z) => z.toFixed(1) + "%" }); })()}
      </div></div>`;
  }

  /* ================= 3. CONTROLS: RCSA + QA ================= */
  const RISKS0 = [["Credit risk on new transactions", 4, 4, "Adequate", "Credit committee approval, independent risk opinion"], ["Single-name & sector concentration", 3, 4, "Strong", "Limits, monthly KRI reporting"], ["Covenant monitoring failure", 3, 3, "Adequate", "Quarterly compliance certificates, tickler"], ["Model risk in cash-flow models", 3, 3, "Weak", "Four-eyes review of models"], ["Data quality in risk reporting", 4, 2, "Adequate", "Reconciliation to finance ledger"], ["Outsourced risk services", 3, 3, "Adequate", "Monthly KPI review, SLA"], ["ESG / climate transition risk", 3, 3, "Weak", "ESG questionnaire at origination"], ["Regulatory reporting errors", 2, 4, "Strong", "Second review before submission"]];
  let RK = store.get("an_rcsa", null) || RISKS0.map((r) => ({ n: r[0], l: r[1], i: r[2], c: r[3], k: r[4] }));
  const EFF = { Strong: 0.4, Adequate: 0.65, Weak: 0.9 };
  let QA = { pop: 240, exp: 2, tol: 5, conf: 95, found: 1, ...store.get("an_qa", {}) };
  function qa() { const z = { 90: 1.645, 95: 1.96, 99: 2.576 }[QA.conf], p = QA.exp / 100, E = Math.max(0.005, (QA.tol - QA.exp) / 100), n0 = (z * z * p * (1 - p || 0.01)) / (E * E), n = Math.max(10, Math.ceil(n0 / (1 + (n0 - 1) / QA.pop))), rate = QA.found / n, upper = rate + z * Math.sqrt((rate * (1 - rate) || 0.0001) / n) * Math.sqrt((QA.pop - n) / Math.max(1, QA.pop - 1)); return { n, rate, upper, pass: upper <= QA.tol / 100 }; }
  function ctrl() {
    const res = RK.map((r) => ({ ...r, inh: r.l * r.i, resid: r.l * r.i * EFF[r.c] })), Q = qa();
    const dot = (r, i) => { const rl = clamp(Math.round(r.l * Math.sqrt(EFF[r.c])), 1, 5), ri = clamp(Math.round(r.i * Math.sqrt(EFF[r.c])), 1, 5); return { rl, ri }; };
    const grid = []; for (let I = 5; I >= 1; I--) for (let L = 1; L <= 5; L++) { const s = I * L, c = s >= 15 ? "#c2413b" : s >= 8 ? "#b87333" : "#1f6f54"; grid.push(`<i style="background:${c}22;border-color:${c}55">${res.map((r, k) => { const d = dot(r, k); return d.rl === L && d.ri === I ? `<b title="${esc(r.n)}">${k + 1}</b>` : ""; }).join("")}</i>`); }
    return `<h4 class="an-h">Risk & control self-assessment <small>· inherent risk × control effectiveness = residual risk</small></h4>
      <div class="an-rcsa"><div class="an-hm"><div class="an-hmg">${grid.join("")}</div><span class="yl">Impact →</span><span class="xl">Likelihood →</span></div>
      <div class="tbl an-tbl"><table><thead><tr><th>#</th><th>Risk</th><th>Likelihood</th><th>Impact</th><th>Key control</th><th>Control</th><th>Residual</th></tr></thead><tbody>${res.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.n)}</td><td><select data-r="${i}" data-rf="l">${[1, 2, 3, 4, 5].map((v) => `<option${v === r.l ? " selected" : ""}>${v}</option>`).join("")}</select></td><td><select data-r="${i}" data-rf="i">${[1, 2, 3, 4, 5].map((v) => `<option${v === r.i ? " selected" : ""}>${v}</option>`).join("")}</select></td><td><small>${esc(r.k)}</small></td><td><select data-r="${i}" data-rf="c">${Object.keys(EFF).map((v) => `<option${v === r.c ? " selected" : ""}>${v}</option>`).join("")}</select></td><td><span class="tag ${r.resid >= 12 ? "red" : r.resid >= 7 ? "amber" : "green"}">${r.resid.toFixed(1)}</span></td></tr>`).join("")}</tbody></table></div></div>
      ${note(`Highest residual risks: <b>${[...res].sort((a, b) => b.resid - a.resid).slice(0, 2).map((r) => r.n.toLowerCase()).join("</b> and <b>")}</b>. Weak controls are the ones to remediate first, with an owner and a date agreed with the business, finance and compliance.`)}
      <h4 class="an-h">Quality-assurance sampling <small>· re-check a random sample of files to confirm the checks were really done</small></h4>
      <div class="labgrid"><div class="labin">${sl("qa_pop", "Files in the population", 20, 2000, 10, QA.pop, (z) => z)}${sl("qa_exp", "Expected error rate", 0, 10, 0.5, QA.exp, (z) => z + "%")}${sl("qa_tol", "Tolerable error rate", 1, 15, 0.5, QA.tol, (z) => z + "%")}${sl("qa_conf", "Confidence (90 / 95 / 99)", 90, 99, 1, QA.conf, (z) => z + "%")}${sl("qa_found", "Exceptions found in the sample", 0, 30, 1, QA.found, (z) => z)}</div><div>
      ${kp([["Sample to test", Q.n + " files", `of ${QA.pop}, at ${QA.conf}% confidence`], ["Observed error rate", pc(Q.rate, 1), QA.found + (QA.found === 1 ? " exception" : " exceptions")], ["Upper error bound", pc(Q.upper, 1), "vs tolerable " + QA.tol + "%", Q.pass ? "pos" : "neg"], ["Conclusion", Q.pass ? "Control effective" : "Control not effective", Q.pass ? "no action" : "raise a finding, re-test after fix", Q.pass ? "pos" : "neg"]])}
      ${note(`Test ${Q.n} randomly selected files. With ${QA.found} exception${QA.found === 1 ? "" : "s"} the error rate could be as high as ${pc(Q.upper, 1)} across all ${QA.pop} files. ${Q.pass ? "That is within tolerance, so the control can be rated effective." : "That is above tolerance: document the finding, agree remediation and re-test."}`)}
      <div class="an-dots">${Array.from({ length: Math.min(Q.n, 200) }, (_, i) => `<i class="${i < QA.found ? "x" : ""}" style="animation-delay:${(i % 40) * 0.01}s"></i>`).join("")}</div></div></div>`;
  }

  /* ================= 4. OUTSOURCING KPIs ================= */
  const KPI = [["Risk reports delivered on time", "%", 95, 90, true], ["Data accuracy on sample checks", "%", 98, 95, true], ["Incidents in the month", "#", 1, 3, false], ["Ticket turnaround (days)", "d", 2, 4, false]];
  const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  let OUT = store.get("an_out", null) || [[97, 96, 92, 94, 89, 93], [99, 98.5, 97, 96, 95.5, 97], [0, 1, 2, 1, 4, 2], [1.5, 2, 2.5, 3, 4.5, 3]];
  const ragK = (k, v) => { const [, , g, a, hi] = KPI[k]; return hi ? (v >= g ? "green" : v >= a ? "amber" : "red") : (v <= g ? "green" : v <= a ? "amber" : "red"); };
  function out() {
    const last = OUT.map((r) => r.at(-1)), rag = last.map((v, k) => ragK(k, v)), score = rag.reduce((a, r) => a + (r === "green" ? 1 : r === "amber" ? 0.5 : 0), 0) / KPI.length;
    return kp([["Provider scorecard", pc(score), "this month", score >= 0.75 ? "pos" : score < 0.5 ? "neg" : ""], ...KPI.map((k, i) => [k[0], last[i] + (k[1] === "%" ? "%" : k[1] === "d" ? " d" : ""), `target ${k[4] ? "≥" : "≤"} ${k[2]}`, rag[i] === "green" ? "pos" : rag[i] === "red" ? "neg" : ""])])
      + `<div class="tbl an-tbl"><table><thead><tr><th>KPI</th>${MONTHS.map((m) => `<th>${m}</th>`).join("")}<th>Trend</th></tr></thead><tbody>${KPI.map((k, i) => `<tr><td>${esc(k[0])}</td>${OUT[i].map((v, j) => `<td><input type="number" step="0.5" class="num an-${ragK(i, v)}" data-o="${i}" data-m="${j}" value="${v}"></td>`).join("")}<td>${(() => { const p = OUT[i], mn = Math.min(...p), mx = Math.max(...p) || 1; return `<svg viewBox="0 0 80 24" width="80"><polyline fill="none" stroke="#123a63" stroke-width="2" points="${p.map((v, j) => `${j * 16},${22 - ((v - mn) / (mx - mn || 1)) * 20}`).join(" ")}"/></svg>`; })()}</td></tr>`).join("")}</tbody></table></div>
      ${line([{ l: KPI[0][0], c: "#123a63", pts: OUT[0] }, { l: KPI[1][0], c: "#1f6f54", pts: OUT[1] }], MONTHS, { h: 95, hl: "target 95%", f: (z) => z.toFixed(1) + "%" })}
      ${note(`Monthly review of the risk services outsourced to the group. ${rag.filter((r) => r === "red").length ? `<b>${KPI.filter((_, i) => rag[i] === "red").map((k) => k[0].toLowerCase()).join(", ")}</b> ${rag.filter((r) => r === "red").length > 1 ? "are" : "is"} red: raise it with the provider and track the action in the next committee.` : "No KPI is red this month."} Edit any cell to update the scorecard.`)}`;
  }

  /* ================= 5. ESG ================= */
  const TRANS = ["Energy", "Chemicals", "Transport", "Real estate", "Industrials"];
  function esg() {
    const T = PORT.reduce((a, b) => a + +b.e, 0) || 1, w = PORT.reduce((a, b) => a + b.e * b.esg, 0) / T, tr = PORT.filter((x) => TRANS.includes(x.s)).reduce((a, b) => a + +b.e, 0) / T;
    const by = [1, 2, 3, 4, 5].map((s) => PORT.filter((x) => +x.esg === s).reduce((a, b) => a + +b.e, 0));
    const low = PORT.filter((x) => +x.esg <= 2);
    return kp([["Weighted ESG score", w.toFixed(2) + " / 5", w >= 3 ? "above neutral" : "below neutral", w >= 3 ? "pos" : "neg"], ["Transition-risk sectors", pc(tr), "energy, chemicals, transport, real estate, industrials", tr > 0.4 ? "neg" : ""], ["High-risk borrowers", low.length, em(low.reduce((a, b) => a + +b.e, 0)) + " exposure", low.length ? "neg" : "pos"]])
      + `<div class="an-esg">${by.map((v, i) => `<div><i style="height:${(v / Math.max(...by, 1)) * 100}%;background:${["#c2413b", "#f0a35a", "#b87333", "#7fd6a8", "#1f6f54"][i]};animation-delay:${i * 0.08}s"></i><b>${em(v)}</b><span>Score ${i + 1}</span></div>`).join("")}</div>
      ${note(`How ESG feeds credit: a weak score does not reject a deal on its own, it changes the analysis. Transition risk (carbon costs, regulation, stranded assets) is stressed in the cash-flow model through margins and capex; physical risk is checked for assets and sites; governance issues raise the required margin or tighten covenants and reporting. ${low.length ? `This month: <b>${low.map((x) => esc(x.n)).join(", ")}</b> need an ESG action plan and closer monitoring.` : ""}`)}`;
  }

  /* ================= 6. COMMITTEE SUMMARY ================= */
  function summary() {
    const K = kri(PORT), br = K.rows.filter((r) => r.rag !== "green"), Q = qa(), R = lbo(), A = abf(), weak = RK.filter((r) => r.c === "Weak");
    const last = OUT.map((r) => r.at(-1)), red = KPI.filter((_, i) => ragK(i, last[i]) === "red");
    const txt = `Risk committee update. Portfolio of ${PORT.length} borrowers and ${em(K.T)} of exposure, one-year expected loss ${em(K.el)}. ${br.length ? `${br.length} KRI${br.length > 1 ? "s" : ""} above trigger: ${br.map((r) => `${r.l.toLowerCase()} at ${fmtK(r, r.v)} (limit ${fmtK(r, r.red)})`).join("; ")}.` : "All KRIs within appetite."} ${K.wl} name${K.wl === 1 ? "" : "s"} on the watchlist. New deal: senior debt at ${xx(LB.lev)} with minimum DSCR ${xx(Math.min(...R.map((r) => r.dscr)))} and covenant headroom of ${pc(Math.min(...R.map((r) => r.head)))}; the asset-backed facility covers a ${AB.mult}x stress ${A.stressCover.toFixed(2)}x. Controls: ${weak.length} weak control${weak.length === 1 ? "" : "s"} in the RCSA (${weak.map((r) => r.n.toLowerCase()).join(", ")}); QA sample of ${Q.n} files ${Q.pass ? "confirms the control is effective" : "shows the control is not effective"}. Outsourcing: ${red.length ? red.map((k) => k[0].toLowerCase()).join(", ") + " red this month" : "all KPIs green or amber"}.`;
    return ex("A one-paragraph monthly risk update, written automatically.", "It pulls the numbers from every other tab, so change anything there and this updates.", "Copy it into your monthly risk report or send it to management as it is.") + `<div class="sumgrid lsum">${kp([["KRIs above trigger", br.length, "", br.length ? "neg" : "pos"], ["Expected loss", em(K.el)], ["Weak controls", weak.length, "", weak.length ? "neg" : "pos"], ["QA result", Q.pass ? "Effective" : "Not effective", "", Q.pass ? "pos" : "neg"], ["Outsourcing red KPIs", red.length, "", red.length ? "neg" : "pos"]])}</div>
      <div class="labpitch"><div class="bar"><p class="eyebrow" style="margin:0">Committee summary · updates with every tab</p><span class="sp"></span><button class="btn sm" data-act="copysum">Copy</button></div><p class="pitchtxt" id="anSum">${esc(txt)}</p></div>
      <p class="note">Built from the inputs in the other tabs. Demo data until you load your own. Nothing here is investment advice.</p>`;
  }


  /* ================= SIMPLE VIEWS (plain English first, detail on demand) ================= */
  const ex = (what, read, say) => `<div class="an-ex"><div><span>💡</span><b>What it is</b><p>${what}</p></div><div><span>👀</span><b>How to read it</b><p>${read}</p></div><div><span>✅</span><b>What it tells you</b><p>${say}</p></div></div>`;
  const more = (label, html) => `<details class="an-more"><summary>${label}</summary><div>${html}</div></details>`;
  const Q = { single: "Too much lent to one borrower?", top5: "Too much in the five biggest loans?", sector: "Too much in one industry?", sub: "Too many very risky loans?", lev: "Are borrowers too indebted?", hd: "Close to breaking loan rules?", esg: "Too much ESG risk?" };
  const face = { green: "😊 OK", amber: "😐 Watch", red: "😟 Act now" };
  function ring(pctv, c, label, big) { const C = 2 * Math.PI * 42, p = clamp(pctv, 0, 1); return `<svg viewBox="0 0 100 100" width="${big || 120}" class="an-ring"><circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="10"/><circle cx="50" cy="50" r="42" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C * p} ${C}" transform="rotate(-90 50 50)" style="transition:stroke-dasharray .5s"/><text x="50" y="50" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${label}</text></svg>`; }

  function home() {
    const K = kri(PORT), red = K.rows.filter((r) => r.rag === "red").length, R = lbo(), minD = Math.min(...R.map((r) => r.dscr)), Qa = qa();
    const C = [["port", "📊", "Watch the loan book", "Every month, check the bank's loans against its risk limits.", red ? `${red} limit${red > 1 ? "s" : ""} broken` : "All within limits", red ? "red" : "green"],
      ["deal", "🧮", "Check a new loan", "Before the bank lends, test if the borrower can repay.", `Repays ${xx(minD)} its debt bill`, minD >= 1.2 ? "green" : "red"],
      ["ctrl", "🛡️", "Check the checks", "Make sure the bank's controls were really done.", Qa.pass ? "Controls work" : "Control failed", Qa.pass ? "green" : "red"],
      ["out", "🤝", "Grade the supplier", "Score the team that runs risk services for the bank.", "Monthly scorecard", "amber"],
      ["esg", "🌱", "Look at climate & ESG", "Spot borrowers exposed to climate or governance risk.", "Portfolio ESG view", "amber"]];
    const C2 = [["docs", "📄", "Read a loan agreement", "Upload the PDF: covenants and loopholes found in minutes.", DOC ? `${DOC.cov.length} covenants · ${DOC.flags.length} flags` : "Try the sample", DOC && DOC.flags.some((f) => f.severity === "high") ? "red" : "amber"],
      ["memo", "📝", "Write the credit memo", "A committee memo from live sources, every fact cited.", MEMO ? esc(MEMO.recommendation || "Ready") : "One click", "amber"],
      ["watch", "🚨", "Early-warning scan", "News and rating actions on every borrower at once.", WATCH ? `${WATCH.items.length} borrowers scanned` : "Scan now", "amber"],
      ["ifrs", "🏛️", "Provisions & capital", "IFRS 9 expected loss and Basel capital for the book.", em(ecl(PORT).reduce((a, x) => a + x.ecl, 0)) + " provision", "amber"],
      ["stress", "🌪️", "Stress test", "What a severe downturn does to the whole book.", "Try 2008-style", "amber"]];
    return `<div class="an-hero"><h3>One question behind every loan: <em>will we get our money back?</em></h3><p>Five tools to answer it for your whole loan book. Start with the demo data, or load your own loans in the Loan book tab.</p></div>
      <div class="an-cards">${C.map((c, i) => `<button class="an-card ${c[5]}" data-at="${c[0]}" style="animation-delay:${i * 0.07}s"><span class="ic">${c[1]}</span><b>${c[2]}</b><p>${c[3]}</p><em>${c[4]}</em><i>Open →</i></button>`).join("")}</div><p class="an-sub">AI tools</p><div class="an-cards">${C2.map((c, i) => `<button class="an-card ${c[5]}" data-at="${c[0]}" style="animation-delay:${0.3 + i * 0.07}s"><span class="ic">${c[1]}</span><b>${c[2]}</b><p>${c[3]}</p><em>${c[4]}</em><i>Open →</i></button>`).join("")}</div>
      <div class="an-flow">${["New loan request", "Credit check (cash flow)", "Approved & added to the book", "Monthly KRIs to the risk committee", "Controls checked (QA)"].map((t, i) => `<div style="animation-delay:${0.4 + i * 0.12}s"><span>${i + 1}</span>${t}</div>`).join('<i class="arr">→</i>')}</div>`;
  }

  function sPort() {
    const K = kri(PORT);
    return ex("A bank does not want too many eggs in one basket. <b>KRIs</b> (key risk indicators) are 7 simple checks on the whole loan book, each with a <b>limit</b>.", "Each circle answers a yes/no question. Green = fine, amber = getting close, red = limit broken, which must be reported to the risk committee.", `This month ${K.rows.filter((r) => r.rag === "red").map((r) => Q[r.k].toLowerCase().replace("?", "").replace("esg", "ESG")).join(" and ") || "nothing breaches a limit"}: report it to management with an action plan.`)
      + `<div class="an-lights">${K.rows.map((r, i) => `<div class="an-light ${r.rag}" style="animation-delay:${i * 0.06}s">${ring(r.v / (r.red * 1.4), ragC[r.rag], fmtK(r, r.v))}<b>${Q[r.k]}</b><span>${face[r.rag]}</span><em>limit ${fmtK(r, r.red)}</em></div>`).join("")}</div>
      ${kp([["Money lent", em(K.T), PORT.length + " borrowers"], ["Expected yearly loss", em(K.el), "what we expect to lose on average"], ["On the watchlist", K.wl, "borrowers watched closely"]])}
      <div class="an-load"><div><b>Use your own loans</b><span>Download the template, fill one row per loan, upload it. Everything stays in your browser.</span></div><button class="btn sm" data-act="tpl">Template</button><button class="btn sm primary" data-act="imp">⬆ Upload CSV</button></div>
      ${more("Show the full detail: heat map and editable loan table", port())}`;
  }

  function sDeal() {
    if (DM === "abf") { const A = abf(), v = AB, per = v.adv;
      return `<div class="scenb" style="max-width:420px"><button data-dm="lbo">Company loan (LBO)</button><button data-dm="abf" class="on">Loan backed by invoices</button></div>`
        + ex("Here the bank lends against a <b>pool of invoices or leases</b>, not against the company's profits. The money comes back as customers pay their invoices.", `For every €100 of invoices, the bank lends €${per}. The other €${100 - per} is a <b>cushion</b>: losses hit the cushion first, so the bank is protected.`, `Even if defaults are ${v.mult}x worse than normal, the cushion covers the losses ${A.stressCover.toFixed(1)}x: the structure is ${A.grade[0].toLowerCase()}.`)
        + `<div class="labgrid"><div class="labin">${sl("ab_adv", "How much we lend per €100 of invoices", 50, 98, 0.5, v.adv, (z) => "€" + z)}${sl("ab_def", "Invoices that never get paid (per year)", 0, 15, 0.1, v.def, (z) => (+z).toFixed(1) + "%")}${sl("ab_mult", "How bad is the bad scenario?", 1, 6, 0.25, v.mult, (z) => (+z).toFixed(1) + "x normal")}</div><div>
        <div class="an-coins"><div><b>€100</b><span>of invoices</span><div class="stack">${Array.from({ length: 20 }, (_, i) => `<i class="${i < Math.round(per / 5) ? "lend" : "cush"}" style="animation-delay:${i * 0.03}s"></i>`).join("")}</div></div><div class="legend2"><span><i style="background:#123a63"></i>We lend €${per}</span><span><i style="background:#1f6f54"></i>Cushion €${(100 - per).toFixed(1)}</span></div></div>
        <div class="an-vs"><div><span>Losses in the bad scenario</span><i style="width:${clamp(A.stressed / Math.max(A.stressed, A.ce + v.xs / 100 * v.tenor) * 100, 2, 100)}%;background:#c2413b"></i><b>${pc(A.stressed, 1)}</b></div><div><span>Cushion available</span><i style="width:${clamp((A.ce + v.xs / 100 * v.tenor) / Math.max(A.stressed, A.ce + v.xs / 100 * v.tenor) * 100, 2, 100)}%;background:#1f6f54"></i><b>${pc(A.ce + v.xs / 100 * v.tenor, 1)}</b></div></div>
        <div class="an-verdict ${A.grade[1]}">${A.stressCover >= 1 ? "✅ The cushion is bigger than the losses: the bank is protected." : "⚠️ Losses are bigger than the cushion: lend less per €100."}</div></div></div>
        ${more("Show the full asset-backed model", deal())}`; }
    const R = lbo(), v = LB, minD = Math.min(...R.map((r) => r.dscr)), minH = Math.min(...R.map((r) => r.head)), eq = 1 - v.lev / v.ev;
    return `<div class="scenb" style="max-width:420px"><button data-dm="lbo" class="on">${CO ? "Company loan" : "Company loan (LBO)"}</button><button data-dm="abf">Loan backed by invoices</button></div>`
      + ex((CO ? `Before lending €${CO.amt}m to <b>${esc(CO.name)}</b>, the lender checks two things:` : "A private-equity fund buys a company and borrows most of the price. Before lending, the bank checks two things:") + " <b>can the company pay its yearly debt bill</b>, and <b>how much can profits fall</b> before it breaks the loan rules (covenants).", "Left dial: how many times cash covers the yearly debt bill (above 1.2x is safe). Right dial: how far profits can fall before a covenant breaks (25%+ is comfortable).", `Over 5 years the company covers its debt bill ${xx(minD)} and profits could fall ${pc(minH)} before a breach: ${minD >= 1.2 && minH >= 0.2 ? "the loan can be approved" : "lend less or loosen the covenants"}.`)
      + `<div class="labgrid"><div class="labin">${sl("lb_lev", "How much debt (× yearly profit)", 2, 7.5, 0.25, v.lev, (z) => (+z).toFixed(2) + "x")}${sl("lb_mrg", "Interest margin", 2, 7, 0.25, v.mrg, (z) => (+z).toFixed(2) + "%")}${sl("lb_g", "Profit growth a year", -10, 15, 0.5, v.g, (z) => (+z).toFixed(1) + "%")}${sl("lb_ev", "Price paid (× yearly profit)", 6, 16, 0.5, v.ev, (z) => (+z).toFixed(1) + "x")}</div><div>
        <div class="an-dials"><div>${ring(minD / 3, minD >= 1.2 ? "#1f6f54" : "#c2413b", xx(minD), 150)}<b>Can it pay the debt bill?</b><span>${minD >= 1.2 ? "Yes, with room to spare" : "Too tight"}</span></div><div>${ring(minH / 0.6, minH >= 0.25 ? "#1f6f54" : minH >= 0.15 ? "#b87333" : "#c2413b", pc(minH), 150)}<b>Room before breaking the rules</b><span>${minH >= 0.25 ? "Comfortable" : minH >= 0.15 ? "Thin" : "Too close"}</span></div><div>${ring(eq / 0.7, eq >= 0.4 ? "#1f6f54" : "#b87333", pc(eq), 150)}<b>Owner's money in the deal</b><span>${eq >= 0.4 ? "Good cushion below the bank" : "Little skin in the game"}</span></div></div>
        <div class="an-years">${R.map((r) => `<div><i style="height:${clamp(r.debt / (v.ebitda * v.lev) * 100, 4, 100)}%"></i><span>Y${r.y}</span><b>${em(r.debt)}</b></div>`).join("")}<p>Debt left at the end of each year: it should go down.</p></div>
        <div class="an-verdict ${minD >= 1.2 && minH >= 0.2 ? "pos" : "neg"}">${minD >= 1.2 && minH >= 0.2 ? "✅ The company can carry this loan." : "⚠️ Too risky as structured: cut the debt or lengthen repayment."}</div></div></div>
      ${more("Show the full cash-flow model (all assumptions and the yearly table)", deal())}`;
  }

  function sCtrl() {
    const Qa = qa(), res = RK.map((r) => ({ ...r, resid: r.l * r.i * EFF[r.c] })).sort((a, b) => b.resid - a.resid);
    return ex("Banks have <b>controls</b> (checks) on every process. A good lender regularly makes sure those checks were really done, by testing a <b>random sample of files</b>.", "Each square below is one file we checked: green passed, red had a mistake. Few mistakes = the control works.", `Check ${Qa.n} files at random. With ${QA.found} error${QA.found === 1 ? "" : "s"}, the real error rate is under ${pc(Qa.upper, 0)} with 95% confidence: the control ${Qa.pass ? "works" : "does not work, so fix it and re-test"}.`)
      + `<div class="labgrid"><div class="labin">${sl("qa_pop", "Files in total", 20, 2000, 10, QA.pop, (z) => z)}${sl("qa_found", "Mistakes found in the sample", 0, 30, 1, QA.found, (z) => z)}</div><div>
        <div class="an-big"><b>${Qa.n}</b><span>files to check, out of ${QA.pop}</span></div>
        <div class="an-dots big">${Array.from({ length: Math.min(Qa.n, 160) }, (_, i) => `<i class="${i < QA.found ? "x" : ""}" style="animation-delay:${(i % 50) * 0.012}s"></i>`).join("")}</div>
        <div class="an-verdict ${Qa.pass ? "pos" : "neg"}">${Qa.pass ? "✅ Control works: mistakes are rare enough." : "⚠️ Control fails: too many mistakes, raise a finding and re-test."}</div></div></div>
        <h4 class="an-h">The 3 biggest risks after controls</h4><div class="an-top3">${res.slice(0, 3).map((r, i) => `<div><span>${i + 1}</span><b>${esc(r.n)}</b><em>Control: ${r.c}</em></div>`).join("")}</div>
      ${more("Show the full self-assessment (risk heat map and all 8 risks) and sampling settings", ctrl())}`;
  }

  function sOut() {
    const last = OUT.map((r) => r.at(-1)), rag = last.map((v, k) => ragK(k, v)), simple = ["On-time reports", "Accurate data", "Incidents", "Speed to fix"];
    return ex("Some risk work is done by a group team or supplier. Every month the bank <b>grades</b> them, like a school report.", "Four grades, each green, amber or red against a target. The line shows if things are getting better or worse.", `${rag.includes("red") ? `${simple.filter((_, i) => rag[i] === "red").join(" and ")} is red, raise it with the supplier and track the fix.` : "Everything is on target this month."}`)
      + `<div class="an-lights four">${KPI.map((k, i) => `<div class="an-light ${rag[i]}">${ring(k[4] ? (last[i] - 80) / 20 : 1 - last[i] / (k[3] * 2), ragC[rag[i]], last[i] + (k[1] === "%" ? "%" : ""))}<b>${simple[i]}</b><span>${face[rag[i]]}</span><em>target ${k[4] ? "≥" : "≤"} ${k[2]}${k[1] === "%" ? "%" : ""}</em></div>`).join("")}</div>
      ${line([{ l: "On-time reports", c: "#123a63", pts: OUT[0] }, { l: "Accurate data", c: "#1f6f54", pts: OUT[1] }], MONTHS, { h: 95, hl: "target", f: (z) => z.toFixed(1) + "%" })}
      ${more("Show and edit the monthly figures", out())}`;
  }

  function sEsg() {
    const T = PORT.reduce((a, b) => a + +b.e, 0) || 1, w = PORT.reduce((a, b) => a + b.e * b.esg, 0) / T, low = PORT.filter((x) => +x.esg <= 2), tr = PORT.filter((x) => TRANS.includes(x.s)).reduce((a, b) => a + +b.e, 0) / T;
    return ex("ESG = environment, social, governance. A company that pollutes a lot may face <b>carbon taxes</b> that cut its profits, so it may repay less easily.", "Score 1 (bad) to 5 (good) for each borrower. Red bubbles are the ones to watch.", `A low ESG score doesn't reject a loan on its own: for high-carbon borrowers, test the cash flow with higher carbon costs before lending.`)
      + `<div class="an-dials"><div>${ring(w / 5, w >= 3 ? "#1f6f54" : "#b87333", w.toFixed(1) + "/5", 150)}<b>Average ESG score</b><span>${w >= 3 ? "Above neutral" : "Below neutral"}</span></div><div>${ring(tr, tr > 0.4 ? "#c2413b" : "#b87333", pc(tr), 150)}<b>In high-carbon industries</b><span>energy, chemicals, transport…</span></div><div>${ring(low.length / PORT.length, low.length ? "#c2413b" : "#1f6f54", low.length + "", 150)}<b>Borrowers to watch</b><span>ESG score 1–2</span></div></div>
      <div class="an-bub">${PORT.map((x, i) => `<div class="s${x.esg}" style="--z:${20 + x.e}px;animation-delay:${i * 0.05}s" title="${esc(x.n)} · ESG ${x.esg} · ${em(x.e)}"><span>${esc(x.n.split("·")[1] || x.n).trim().slice(0, 18)}</span></div>`).join("")}</div>
      ${more("Show the ESG detail", esg())}`;
  }

  /* ================= COMPANY SEARCH: check any real borrower ================= */
  const { ask, safeUrl } = App;
  let CO = store.get("an_co", null), BUSY = false;
  const MOODY = { Baa1: "BBB", Baa2: "BBB", Baa3: "BBB-", Ba1: "BB+", Ba2: "BB", Ba3: "BB-", B1: "B+", B2: "B", B3: "B-", Caa1: "CCC+", Caa2: "CCC", Caa3: "CCC" };
  function toRat(x) { const t = String(x || ""); for (const [k, v] of Object.entries(MOODY)) if (t.includes(k)) return v; if (/\bA{1,3}[+-]?\b|\bA[123]\b/.test(t) && !/BBB|BB|B[+-]?\b/.test(t)) return "BBB"; const m = t.toUpperCase().match(/CCC\+?|BBB[+-]?|BB[+-]?|B[+-]?/); return m && RAT.includes(m[0]) ? m[0] : m && m[0] === "BBB+" ? "BBB" : "B"; }
  function banner() {
    if (BUSY) return `<div class="an-co busy"><div class="an-scan"><i></i><i></i><i></i></div><div><b>Checking ${esc(BUSY)}…</b><span id="anStep">Finding the latest annual report and debt figures</span></div></div>`;
    if (!CO) return `<div class="an-co empty"><span>🔎</span><div><b>Check any company</b><span>Type a borrower above: every screen fills in with its real numbers.</span></div></div>`;
    const R = lbo(), minD = Math.min(...R.map((r) => r.dscr)), minH = Math.min(...R.map((r) => r.head)), ok = minD >= 1.2 && minH >= 0.2, lev = CO.ebitda_m ? CO.net_debt_m / CO.ebitda_m : null, icr = CO.interest_m ? CO.ebitda_m / CO.interest_m : null;
    const cur = (v) => (v == null || !isFinite(v) ? "n/a" : (CO.currency && CO.currency !== "EUR" ? CO.currency + " " : "€") + (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + "bn" : Math.round(v) + "m"));
    return `<div class="an-co"><div class="an-co-h"><div><small>Borrower checked · ${esc(CO.sector || "")} · ${esc(CO.country || "")}</small><h3>${esc(CO.name)}</h3><p>${esc(CO.summary || "")}</p></div><div class="an-badge ${ok ? "pos" : "neg"}"><b>${ok ? "✅ Can carry the loan" : "⚠️ Risky as asked"}</b><span>Loan of €${CO.amt}m · rating ${esc(CO.rating || "n/a")}${CO.rating_source === "estimate" ? " (est.)" : ""}</span></div></div>
      <div class="an-co-k">${[["Revenue", cur(CO.revenue_m)], ["Yearly profit (EBITDA)", cur(CO.ebitda_m)], ["Net debt", cur(CO.net_debt_m)], ["Debt ÷ profit", lev == null ? "n/a" : lev < 0 ? "net cash" : lev.toFixed(1) + "x"], ["Profit ÷ interest", icr == null ? "n/a" : icr.toFixed(1) + "x"], ["ESG score", (CO.esg_score || "n/a") + "/5"]].map(([l, v], i) => `<div style="animation-delay:${i * 0.05}s"><small>${l}</small><b>${v}</b></div>`).join("")}</div>
      <div class="an-co-r"><div><b>👍 Strengths</b>${(CO.strengths || []).map((x) => `<p>${esc(x)}</p>`).join("")}</div><div><b>👎 Risks</b>${(CO.risks || []).map((x) => `<p>${esc(x)}</p>`).join("")}</div></div>
      <div class="an-co-a"><button class="btn sm" data-at="deal">🧮 Can it repay?</button><button class="btn sm" data-at="port">📊 Effect on the loan book</button><button class="btn sm" data-at="esg">🌱 ESG view</button><button class="btn sm" data-act="fullcredit">Full credit DD →</button><span class="sp"></span>${(CO.sources || []).slice(0, 3).map((x) => `<a href="${esc(safeUrl(x.url) || "#")}" target="_blank" rel="noopener noreferrer">${esc(String(x.title).slice(0, 40))} ↗</a>`).join("")}</div>
      ${(CO.estimated || []).length ? `<p class="note">Estimated where not public: ${esc(CO.estimated.join(", "))}.</p>` : ""}</div>`;
  }
  async function check(name, amt) {
    if (BUSY) return; BUSY = name; tab = "deal"; draw(); document.getElementById("d-analyst").scrollIntoView({ behavior: "smooth" });
    const steps = ["Finding the latest annual report and debt figures", "Reading the interest bill and the credit rating", "Scoring repayment, ESG and the risks"]; let k = 0; const iv = setInterval(() => { const e = $("anStep"); if (e) e.textContent = steps[Math.min(++k, 2)]; }, 6000);
    try {
      const r = await ask(`You are a credit analyst at a European lender checking "${name}" as a borrower for a new €${amt}m loan. Use ONLY the live web results (latest annual or half-year results, rating actions, bond documents). Millions, reporting currency. If a figure is not public, estimate it sensibly and list the field in "estimated".
Return ONLY JSON: {"found":true (false if not a real company),"name":"","sector":"one of: ${SECT.join(", ")}","country":"","currency":"EUR|USD|GBP|…","revenue_m":n,"ebitda_m":n,"net_debt_m":n (negative if net cash),"interest_m":n (annual interest expense),"capex_m":n,"tax_rate_pct":n,"cost_of_debt_pct":n,"growth_pct":n (expected revenue growth next year),"ev_ebitda":n (company or sector EV/EBITDA),"rating":"agency rating like BB- or Ba3 if public, else your estimate","rating_source":"agency|estimate","esg_score":1-5 (5 best),"esg_note":"max 18 words","strengths":["2 items, max 14 words"],"risks":["3 items, max 14 words"],"summary":"max 26 words, plain English","estimated":[]}`, `${name} annual results EBITDA net debt interest expense credit rating ${new Date().getFullYear()}`);
      const d = r.data; if (d.found === false || !(+d.ebitda_m)) throw new Error(`Couldn't find financials for "${name}". Check the spelling or try the full company name.`);
      let src = r.sources || [];
      // sanity check: a B-range rating or a "high debt" risk with low leverage usually means the debt figure was missed
      const spec = /^(B|CCC)/.test(toRat(d.rating)) || (d.risks || []).some((x) => /debt|leverag/i.test(x)), lowLev = (+d.net_debt_m || 0) / +d.ebitda_m < 2.5;
      if (spec && lowLev) { const e0 = $("anStep"); if (e0) e0.textContent = "Double-checking the debt figures in bond and rating reports";
        try { const g = await ask(`Find the CURRENT total financial debt of "${d.name || name}" (including term loans, senior secured notes, bonds and the debt of its parent/holding group if it is owned by a private-equity sponsor), cash, net debt and annual interest expense, from the live web results (rating agency reports, bond notices, results). Millions of ${d.currency || "EUR"}. Return ONLY JSON: {"gross_debt_m":n,"cash_m":n,"net_debt_m":n,"interest_m":n,"leverage_x":n (net debt / EBITDA as reported by the company or rating agency),"ebitda_m":n}`, `${d.name || name} net debt leverage senior secured notes term loan rating report`);
          const G = g.data; if (!(+G.net_debt_m) && +G.leverage_x > 0) G.net_debt_m = +G.leverage_x * +d.ebitda_m;
          if (!(+G.net_debt_m)) { const TYP = { "BBB-": 2.5, "BB+": 2.8, BB: 3.3, "BB-": 3.9, "B+": 4.6, B: 5.5, "B-": 6.4, "CCC+": 7.2, CCC: 8 }, tl = TYP[toRat(d.rating)];
            if (tl) { G.net_debt_m = Math.round(tl * +d.ebitda_m); G.interest_m = Math.round(G.net_debt_m * ((+d.cost_of_debt_pct || 6.5) / 100)); d.estimated = (d.estimated || []).concat([`net debt and interest (typical ${tl}x for a ${toRat(d.rating)} rating: exact figures not in public sources)`]); d._lev_est = 1; } }
          if (+G.net_debt_m > +d.net_debt_m) { d.net_debt_m = +G.net_debt_m; if (+G.interest_m > 0) d.interest_m = +G.interest_m; if (+G.ebitda_m > 0 && Math.abs(G.ebitda_m / d.ebitda_m - 1) < 0.5) d.ebitda_m = +G.ebitda_m; if (!d._lev_est) d.estimated = (d.estimated || []).filter((x) => !/debt|interest/.test(x)); else d.estimated = d.estimated.filter((x) => !/^net_debt_m$|^interest_m$/.test(x)); } src = src.concat(g.sources || []); } catch (e) {} }
      CO = { ...d, amt, sources: src }; store.set("an_co", CO);
      const e = +d.ebitda_m, nd = +d.net_debt_m || 0, lev = clamp(nd / e, 0.5, 7.5), rev = +d.revenue_m || e * 6;
      LB = { ...LB, ebitda: Math.max(1, Math.round(e)), rev: Math.round(rev), lev: +lev.toFixed(2), ev: clamp(+d.ev_ebitda || 8, 4, 16), mrg: clamp((+d.cost_of_debt_pct || 5) - LB.eur, 1, 7), g: clamp(+d.growth_pct || 2, -10, 15), capex: clamp(((+d.capex_m || rev * 0.04) / rev) * 100, 0, 10), tax: clamp(+d.tax_rate_pct || 25, 0, 35), cov: +(Math.max(lev + 1.5, 3)).toFixed(2) };
      store.set("an_lbo", LB);
      const icr = +d.interest_m ? e / +d.interest_m : 4, rat = toRat(d.rating);
      PORT = PORT.filter((x) => !x.src); PORT.unshift({ n: d.name || name, t: nd / e > 4 ? "LevFin (LBO)" : "Corporate", s: SECT.includes(d.sector) ? d.sector : "Industrials", c: d.country || "", e: amt, r: rat, lev: +Math.max(0, nd / e).toFixed(1), icr: +icr.toFixed(1), hd: Math.round((1 - Math.max(0, nd / e) / (Math.max(0, nd / e) + 1.5)) * 100), esg: clamp(Math.round(+d.esg_score || 3), 1, 5), wl: RAT.indexOf(rat) >= RAT.indexOf("B-") || icr < 2 ? 1 : 0, src: 1 }); save();
      toast(`${d.name || name} checked and added to the loan book`); window.dispatchEvent(new CustomEvent("dd:analyst-done", { detail: CO }));
    } catch (e) { CO = null; toast(e.message || "Search failed. Try again."); }
    clearInterval(iv); BUSY = false; draw();
  }
  const aForm = $("aForm"); if (aForm) aForm.onsubmit = (e) => { e.preventDefault(); const n = $("aCo").value.trim(); if (n) check(n, Math.max(1, +$("aAmt").value || 100)); };
  document.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = () => { $("aCo").value = b.dataset.ac; check(b.dataset.ac, Math.max(1, +$("aAmt").value || 100)); }));

  /* =====================================================================
     AI LAYER: loan agreement reader (covenants + loopholes), cited credit memo,
     early-warning monitor, IFRS 9 expected loss + Basel capital, stress test
     ===================================================================== */
  let pdfjsA = null;
  async function pdfText(file) {
    if (!pdfjsA) { pdfjsA = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.min.mjs"); pdfjsA.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.worker.min.mjs"; }
    const doc = await pdfjsA.getDocument({ data: await file.arrayBuffer() }).promise, pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 400); i++) { const c = await (await doc.getPage(i)).getTextContent(); pages.push({ p: i, t: c.items.map((x) => x.str).join(" ") }); }
    return pages;
  }
  // relevance engine: chunk the agreement, score each chunk for covenant / loophole language, keep the best within the prompt budget
  const KW = [[/financial covenant|leverage ratio|net leverage|total net leverage|senior secured net leverage|interest cover|fixed charge|liquidity covenant|test date|testing date|step[- ]?down|equity cure|cure right/gi, 5], [/consolidated ebitda|add[- ]?backs?|pro forma|run[- ]rate|synerg|cost savings/gi, 4], [/incremental|ratio debt|free[- ]and[- ]clear|freebie|mfn|most favou?red|sunset/gi, 5], [/unrestricted subsidiar|designation|investment|restricted payment|builder basket|available amount|general basket|permitted lien|permitted indebtedness/gi, 4], [/release of (guarantee|collateral|lien)|asset sale|sweep|excess cash flow|intellectual property|material ip|j\.?\s?crew|serta|chewy|subordinat|priming|open market purchase|pro rata sharing/gi, 5], [/event of default|cross[- ]default|change of control|compliance certificate|deliver|within \d+ days/gi, 2]];
  function relevant(pages, budget = 13500) {
    const ch = []; pages.forEach(({ p, t }) => { const parts = t.replace(/\s+/g, " ").match(/.{1,700}(\s|$)/g) || []; parts.forEach((x) => { let s = 0; KW.forEach(([re, w]) => { const m = x.match(re); if (m) s += m.length * w; }); if (s) ch.push({ p, x: x.trim(), s }); }); });
    ch.sort((a, b) => b.s - a.s); const keep = []; let n = 0; for (const c of ch) { if (n + c.x.length + 10 > budget) continue; keep.push(c); n += c.x.length + 10; }
    keep.sort((a, b) => a.p - b.p); return { text: keep.map((c) => `[p.${c.p}] ${c.x}`).join("\n"), chunks: keep.length, total: ch.length };
  }
  const DEMO_AGREEMENT = [
    { p: 4, t: "Facilities Agreement dated 15 March 2025 between Northwind Packaging Holdings S.A.S. as Borrower and the Lenders. Facility B: EUR 450,000,000 term loan maturing 2032. Revolving Facility: EUR 80,000,000." },
    { p: 61, t: "Consolidated EBITDA means operating profit before interest, tax, depreciation and amortisation, adjusted to add back (i) any extraordinary, unusual or non-recurring items, (ii) the amount of cost savings, operating expense reductions and synergies projected by the Borrower in good faith to be realised within 24 months of any action, without any cap, and (iii) restructuring charges." },
    { p: 88, t: "Financial Covenant. The Borrower shall ensure that Senior Secured Net Leverage in respect of any Relevant Period shall not exceed: 7.25:1 for each Relevant Period ending on or before 31 December 2025; 6.75:1 thereafter until 31 December 2026; and 6.25:1 thereafter. The financial covenant is tested quarterly on a last twelve months basis and only applies to the Revolving Facility when drawings exceed 40% of commitments. Equity Cure: the Sponsor may cure any breach by contributing equity, which shall be deemed to increase Consolidated EBITDA, no more than 4 times over the life of the facilities and not in consecutive quarters." },
    { p: 92, t: "Interest Cover. The ratio of Consolidated EBITDA to Net Finance Charges shall not be less than 2.00:1 for any Relevant Period, tested semi-annually on 30 June and 31 December." },
    { p: 104, t: "Incremental Facilities. The Borrower may incur incremental facilities in an aggregate amount not exceeding the greater of EUR 150,000,000 and 100% of Consolidated EBITDA (the free and clear amount) plus an unlimited amount provided that Senior Secured Net Leverage does not exceed 6.75:1 on a pro forma basis. MFN protection of 50 basis points applies for 6 months after the Closing Date, excluding any incremental facility incurred to fund a Permitted Acquisition or with a maturity later than 2033." },
    { p: 131, t: "Unrestricted Subsidiaries. The Borrower may designate any Subsidiary as an Unrestricted Subsidiary, and may make Investments in Unrestricted Subsidiaries under the general investment basket of the greater of EUR 60,000,000 and 40% of Consolidated EBITDA, together with the Available Amount. Nothing restricts the transfer of material intellectual property to an Unrestricted Subsidiary." },
    { p: 147, t: "Release of Guarantees. Any Guarantor shall be automatically released from its guarantee upon ceasing to be a wholly owned Subsidiary, including as a result of a disposal of a minority interest to an Affiliate." },
    { p: 176, t: "Amendments. Any amendment may be made with the consent of the Majority Lenders, save that changes to pro rata sharing and the order of the payment waterfall require the consent of all affected Lenders; open market purchases may be made on a non pro rata basis by way of a Dutch auction or otherwise." },
    { p: 182, t: "Information undertakings. The Borrower shall deliver a Compliance Certificate within 45 days of each quarter end and annual audited financial statements within 120 days of each financial year end." },
  ];
  let DOC = store.get("an_doc", null), DOCBUSY = false;
  async function readDoc(pages, name) {
    DOCBUSY = true; redraw();
    try {
      const R = relevant(pages), head = `Loan agreement: ${name}. ${pages.length} pages; ${R.chunks} most relevant passages below, each tagged with its page.\n`;
      const [c, l] = await Promise.all([
        ask(`You are a leveraged-finance lawyer. Extract every covenant from these passages of a credit agreement. Quote at most 20 words per item. ONLY use the text given.\n${head}${R.text}\nReturn ONLY JSON: {"borrower":"","facility":"","covenants":[{"name":"","kind":"financial|reporting|negative","metric":"net leverage|secured leverage|interest cover|fixed charge|liquidity|capex|other","threshold":n (the current level, e.g. 7.25),"direction":"max|min","unit":"x|EUR m|days|%","tested":"how often and on what basis","steps":"step-downs in plain words or ''","springing":"when it applies, e.g. only if RCF >40% drawn, or ''","cure":"equity cure terms or ''","next":"next test date or ''","page":n,"quote":""}]}`),
        ask(`You are a distressed-debt investor reviewing a credit agreement for loopholes that let a borrower or sponsor move value away from lenders. Look for: trap-door / unrestricted subsidiary transfers (J.Crew), non-pro-rata uptiers (Serta), automatic guarantee release when a subsidiary stops being wholly owned (Chewy/PetSmart), uncapped EBITDA add-backs, large free-and-clear or ratio incremental debt, weak MFN (short sunset, carve-outs), builder baskets, weak asset-sale sweeps, equity cures inflating EBITDA, cov-lite or springing covenants. ONLY use the text given; quote at most 20 words.\n${head}${R.text}\nReturn ONLY JSON: {"score":0-100 (100 = tight lender protection),"flags":[{"type":"short name","severity":"high|medium|low","what":"plain English, max 25 words","why":"what lenders could lose, max 18 words","fix":"suggested change, max 16 words","page":n,"quote":""}]}`),
      ]);
      DOC = { name, pages: pages.length, used: R.chunks, total: R.total, cov: c.data.covenants || [], borrower: c.data.borrower || "", facility: c.data.facility || "", flags: (l.data.flags || []).sort((a, b) => ["high", "medium", "low"].indexOf(a.severity) - ["high", "medium", "low"].indexOf(b.severity)), score: +l.data.score || 0, cur: {} };
      store.set("an_doc", DOC); toast(`${DOC.cov.length} covenants and ${DOC.flags.length} loophole flags found`);
    } catch (e) { toast(e.message || "Could not read the agreement"); }
    DOCBUSY = false; redraw();
  }
  function curFor(c) { // current value for the covenant metric: user override, else the checked company
    if (DOC.cur[c.name] != null) return +DOC.cur[c.name];
    if (!CO) return null; const e = +CO.ebitda_m, nd = +CO.net_debt_m, i = +CO.interest_m;
    if (/leverage/.test(c.metric)) return e ? nd / e : null; if (/interest|fixed/.test(c.metric)) return i ? e / i : null; return null;
  }
  function sDocs() {
    const top = ex("Upload a loan agreement (PDF). The agents find every <b>covenant</b> (the rules the borrower must respect) and every <b>loophole</b> that could let the borrower move assets or pile on new debt.", "Covenants: each bar shows how much room the borrower has before breaking the rule. Loopholes: red = could cost lenders real money, with the page to check and a suggested fix.", "Weeks of legal reading become a two-minute screen, with page references so a lawyer can verify each point.")
      + `<div class="an-up"><div><b>📄 ${DOC ? esc(DOC.name) : "No agreement loaded yet"}</b><span>${DOC ? `${DOC.pages} pages read · ${DOC.used} key passages analysed of ${DOC.total} candidates` : "Your file stays in the browser; only the relevant passages are sent for analysis."}</span></div><button class="btn sm primary" data-act="docup">⬆ Upload agreement (PDF)</button><button class="btn sm" data-act="docdemo">Try a sample agreement</button></div>`;
    if (DOCBUSY) return top + `<div class="an-co busy"><div class="an-scan"><i></i><i></i><i></i></div><div><b>Reading the agreement…</b><span>Two agents in parallel: one extracts covenants, one hunts for loopholes.</span></div></div>`;
    if (!DOC) return top;
    const S = DOC.score, srag = S >= 70 ? "green" : S >= 45 ? "amber" : "red", hi = DOC.flags.filter((f) => f.severity === "high").length;
    const covs = DOC.cov.map((c, i) => { const cur = curFor(c), th = +c.threshold, fin = c.kind === "financial" && th > 0, h = fin && cur != null ? (c.direction === "min" ? 1 - th / cur : 1 - cur / th) : null, rag = h == null ? "amber" : h >= 0.25 ? "green" : h >= 0.1 ? "amber" : "red";
      return `<div class="an-cov ${fin ? rag : "info"}"><div class="an-cov-h"><b>${esc(c.name)}</b><span class="tag">${esc(c.kind)}</span><em>p.${esc(c.page || "?")}</em></div>
        ${fin ? `<div class="an-cov-m"><span>Rule: ${c.direction === "min" ? "at least" : "at most"} <b>${th}${esc(c.unit || "x")}</b></span><label>Today <input type="number" step="0.1" data-cur="${esc(c.name)}" value="${cur != null ? (+cur).toFixed(2) : ""}" placeholder="enter"></label><span>${h == null ? "Enter today's value" : h < 0 ? "<b style='color:#c2413b'>Breached</b>" : `Room: <b>${pc(h)}</b>`}</span></div><div class="an-g"><i style="width:${h == null ? 0 : clamp(h / 0.5, 0, 1) * 100}%;background:${ragC[rag]}"></i></div>` : ""}
        <p>${esc([c.tested, c.steps && "Steps: " + c.steps, c.springing && "Applies: " + c.springing, c.cure && "Cure: " + c.cure, c.next && "Next test: " + c.next].filter(Boolean).join(" · "))}</p>${c.quote ? `<q>${esc(c.quote)}</q>` : ""}</div>`; }).join("");
    const flags = DOC.flags.map((f) => `<div class="an-flag ${f.severity}"><div class="an-cov-h"><b>${esc(f.type)}</b><span class="tag ${f.severity === "high" ? "red" : f.severity === "medium" ? "amber" : "green"}">${esc(f.severity)}</span><em>p.${esc(f.page || "?")}</em></div><p>${esc(f.what)}</p><p class="why">⚠️ ${esc(f.why)}</p><p class="fix">🛠 ${esc(f.fix)}</p>${f.quote ? `<q>${esc(f.quote)}</q>` : ""}</div>`).join("");
    return top + `<div class="an-dials"><div>${ring(S / 100, ragC[srag], S + "", 140)}<b>Lender protection</b><span>${S >= 70 ? "Tight documents" : S >= 45 ? "Average, some gaps" : "Loose: borrower-friendly"}</span></div><div>${ring(Math.min(1, DOC.cov.length / 8), "#2f5d8c", DOC.cov.length + "", 140)}<b>Covenants found</b><span>${DOC.cov.filter((c) => c.kind === "financial").length} financial tests</span></div><div>${ring(Math.min(1, hi / 4), hi ? "#c2413b" : "#1f6f54", hi + "", 140)}<b>Serious loopholes</b><span>${DOC.flags.length} flags in total</span></div></div>
      <h4 class="an-h">Covenant tracker ${CO ? `<small>· today's values from ${esc(CO.name)}, edit if needed</small>` : "<small>· enter today's values, or check a company first to fill them</small>"}</h4><div class="an-covs">${covs || "<p class='labx'>No covenants found in the relevant passages.</p>"}</div>
      <h4 class="an-h">Loophole & weak-spot detector</h4><div class="an-covs">${flags || "<p class='labx'>No loopholes flagged.</p>"}</div>
      <p class="note">Quotes are short extracts for verification; always confirm with counsel against the full document.</p>`;
  }

  /* ---------- cited credit memo ---------- */
  let MEMO = store.get("an_memo", null), MEMOBUSY = false;
  async function writeMemo() {
    const name = CO ? CO.name : (($("anMemoCo") || {}).value || "").trim(); if (!name) return toast("Check a company first, or type one");
    MEMOBUSY = true; redraw();
    try {
      const facts = CO ? `Figures already gathered (millions ${CO.currency || "EUR"}): revenue ${CO.revenue_m}, EBITDA ${CO.ebitda_m}, net debt ${CO.net_debt_m}, interest ${CO.interest_m}, rating ${CO.rating}. Loan requested: €${CO.amt}m.` : "";
      const docs = DOC ? `Covenants from the uploaded agreement: ${DOC.cov.slice(0, 6).map((c) => `${c.name} ${c.direction === "min" ? "≥" : "≤"} ${c.threshold}${c.unit || "x"}`).join("; ")}. Loophole flags: ${DOC.flags.slice(0, 4).map((f) => f.type + " (" + f.severity + ")").join("; ")}.` : "";
      const r = await ask(`Write a credit committee memo on ${name} for a European lender. Use the numbered web results; after every factual sentence put its source as [n] using the result number. Never cite a number you did not use; if something is not in the results, say so. ${facts} ${docs}
Return ONLY JSON: {"recommendation":"Approve|Approve with conditions|Decline","one_line":"max 25 words","sections":[{"h":"Business","p":"3-4 sentences with [n]"},{"h":"Financial profile","p":""},{"h":"Debt and covenants","p":""},{"h":"Key risks and mitigants","p":""},{"h":"ESG","p":""},{"h":"Recommendation and conditions","p":""}]}`, `${name} results debt rating outlook refinancing ${new Date().getFullYear()}`);
      MEMO = { name, ...r.data, sources: r.sources || [], at: new Date().toISOString().slice(0, 10) }; store.set("an_memo", MEMO);
    } catch (e) { toast(e.message || "Could not write the memo"); }
    MEMOBUSY = false; redraw();
  }
  function cite(t) { return esc(t).replace(/\[(\d+)\]/g, (m, n) => { const s = MEMO.sources[+n - 1]; return s && safeUrl(s.url) ? `<a class="an-cite" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${n}</a>` : `<sup>${n}</sup>`; }); }
  function sMemo() {
    const top = ex("A credit committee memo written from live sources, with a <b>clickable source number</b> after every fact.", "Read the recommendation first, then each section. Click any small number to open the page it came from.", "A first draft in a minute that a credit officer can check line by line, instead of a day of copy-pasting.")
      + `<div class="an-up"><div><b>📝 ${CO ? "Memo on " + esc(CO.name) : "Which company?"}</b><span>${CO ? "Uses the figures already checked" + (DOC ? " and the uploaded agreement" : "") + "." : "Check a company at the top, or type one here."}</span></div>${CO ? "" : `<input id="anMemoCo" placeholder="Company name">`}<button class="btn sm primary" data-act="memo">${MEMO ? "Rewrite memo" : "Write the memo"}</button>${MEMO ? `<button class="btn sm" data-act="memocopy">Copy</button>` : ""}</div>`;
    if (MEMOBUSY) return top + `<div class="an-co busy"><div class="an-scan"><i></i><i></i><i></i></div><div><b>Writing the memo…</b><span>Reading filings, rating news and results, then citing each fact.</span></div></div>`;
    if (!MEMO) return top;
    const rag = /decline/i.test(MEMO.recommendation) ? "red" : /condition/i.test(MEMO.recommendation) ? "amber" : "green";
    return top + `<article class="an-memo" id="anMemo"><header><small>Credit committee memo · ${esc(MEMO.name)} · ${esc(MEMO.at)}</small><h3>${esc(MEMO.recommendation || "")}</h3><p>${esc(MEMO.one_line || "")}</p><span class="an-badge ${rag === "green" ? "pos" : rag === "red" ? "neg" : ""}"><b>${rag === "green" ? "✅" : rag === "red" ? "⛔" : "⚠️"} ${esc(MEMO.recommendation || "")}</b></span></header>${(MEMO.sections || []).map((s) => `<section><h4>${esc(s.h)}</h4><p>${cite(s.p || "")}</p></section>`).join("")}<footer><b>Sources</b><ol>${MEMO.sources.map((s) => `<li><a href="${esc(safeUrl(s.url) || "#")}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join("")}</ol></footer></article>`;
  }

  /* ---------- early-warning monitor ---------- */
  let WATCH = store.get("an_watch", null), WBUSY = false;
  const SIG = { downgrade: ["Rating downgrade", "red"], "negative outlook": ["Negative outlook", "amber"], "profit warning": ["Profit warning", "red"], refinancing: ["Refinancing need", "amber"], "covenant waiver": ["Covenant waiver", "red"], litigation: ["Litigation", "amber"], "management change": ["Management change", "amber"], restructuring: ["Restructuring", "red"], upgrade: ["Upgrade", "green"], positive: ["Positive news", "green"], none: ["No signal", "green"] };
  async function scan() {
    const real = PORT.filter((x) => !/^Borrower [A-Z]\b/.test(x.n)); if (!real.length) return toast("Add real companies first: check one at the top or upload your loan book");
    WBUSY = true; redraw();
    try {
      const groups = []; for (let i = 0; i < real.length; i += 5) groups.push(real.slice(i, i + 5));
      const out = await Promise.all(groups.map((g) => ask(`You monitor a loan book. For each company, find the most important credit signal in news from the last 90 days in the web results: rating downgrade, negative outlook, profit warning, refinancing need, covenant waiver, litigation, management change, restructuring, upgrade, positive, or none. Today is ${new Date().toISOString().slice(0, 10)}. Never invent; if nothing is found use "none".
Companies: ${g.map((x) => x.n).join("; ")}.
Return ONLY JSON: {"items":[{"name":"exactly as given","signal":"one of the list","severity":"high|medium|low","headline":"max 14 words","date":"YYYY-MM or ''","src":n (result number or 0)}]}`, `${g.map((x) => x.n.split("·")[0].trim()).join(" OR ")} downgrade outlook profit warning refinancing news`).then((r) => (r.data.items || []).map((it) => ({ ...it, url: (r.sources[(+it.src || 0) - 1] || {}).url || "" })))));
      WATCH = { at: new Date().toISOString().slice(0, 16).replace("T", " "), items: out.flat() }; store.set("an_watch", WATCH);
      let n = 0; WATCH.items.forEach((it) => { const s = SIG[String(it.signal).toLowerCase()] || SIG.none; const L = PORT.find((x) => x.n === it.name); if (L && s[1] === "red" && !+L.wl) { L.wl = 1; n++; } }); save();
      toast(n ? `${n} borrower${n > 1 ? "s" : ""} moved to the watchlist` : "Scan complete");
    } catch (e) { toast(e.message || "Scan failed"); }
    WBUSY = false; redraw();
  }
  function sWatch() {
    const real = PORT.filter((x) => !/^Borrower [A-Z]\b/.test(x.n));
    const top = ex("The agents read the news and rating actions on <b>every borrower in your loan book</b> at once, and flag early warning signs.", "Red = act now (downgrade, profit warning, waiver). Amber = watch. Green = nothing worrying. Red names go on the watchlist automatically.", "Problems are spotted weeks before they show up in quarterly numbers.")
      + `<div class="an-up"><div><b>🚨 ${real.length} real borrower${real.length === 1 ? "" : "s"} to scan</b><span>${WATCH ? "Last scan: " + esc(WATCH.at) : "Demo names are skipped; check companies or upload your loan book."}</span></div><button class="btn sm primary" data-act="scan">${WATCH ? "Scan again" : "Scan the loan book"}</button></div>`;
    if (WBUSY) return top + `<div class="an-co busy"><div class="an-scan"><i></i><i></i><i></i></div><div><b>Scanning news and rating actions…</b><span>Groups of borrowers checked in parallel.</span></div></div>`;
    if (!WATCH) return top;
    const it = WATCH.items.map((x) => ({ ...x, s: SIG[String(x.signal).toLowerCase()] || SIG.none })).sort((a, b) => ["red", "amber", "green"].indexOf(a.s[1]) - ["red", "amber", "green"].indexOf(b.s[1]));
    const cnt = (c) => it.filter((x) => x.s[1] === c).length;
    return top + `<div class="an-dials"><div>${ring(cnt("red") / Math.max(1, it.length), "#c2413b", cnt("red") + "", 130)}<b>Act now</b></div><div>${ring(cnt("amber") / Math.max(1, it.length), "#d49a2a", cnt("amber") + "", 130)}<b>Watch</b></div><div>${ring(cnt("green") / Math.max(1, it.length), "#1f6f54", cnt("green") + "", 130)}<b>All quiet</b></div></div>
      <div class="an-watch">${it.map((x, i) => `<div class="${x.s[1]}" style="animation-delay:${i * 0.04}s"><i></i><b>${esc(x.name)}</b><span class="tag ${x.s[1]}">${x.s[0]}</span><p>${esc(x.headline || "")}</p><em>${esc(x.date || "")}</em>${safeUrl(x.url) ? `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">source ↗</a>` : ""}</div>`).join("")}</div>`;
  }

  /* ---------- IFRS 9 expected loss + Basel capital ---------- */
  let MX = { up: 20, base: 55, down: 25, dm: 2.2, um: 0.7, yrs: 4, ...store.get("an_mx", {}) };
  const LGD = (t) => (t === "Asset-backed" ? 0.25 : /LevFin|Acquisition/.test(t) ? 0.4 : 0.45);
  const RW = (r) => (r.startsWith("BBB") ? 0.75 : r.startsWith("CCC") ? 1.5 : 1.0);
  function stageOf(x) { const icr = +x.icr; if ((x.r.startsWith("CCC") && icr > 0 && icr < 1.2) || (x._breach && icr > 0 && icr < 1 && x.r.startsWith("CCC")) || (+x.wl && icr > 0 && icr < 1)) return 3; if (+x.wl || RAT.indexOf(x.r) >= RAT.indexOf("B-") || +x.hd < 15) return 2; return 1; }
  function ecl(P, m = MX, shock) {
    const w = m.up + m.base + m.down || 1, mult = shock ? 1 : (m.up * m.um + m.base + m.down * m.dm) / w; // in a stress test the shock is the scenario
    return P.map((x) => { const st = shock ? shock(x) : x, stage = stageOf(st), esgAdj = 1 + 0.1 * (3 - (+st.esg || 3)), pd1 = Math.min(0.99, (PD[st.r] || 0.05) * mult * esgAdj), life = 1 - Math.pow(1 - pd1, m.yrs * 0.6) /* default rates fade for survivors: flatter term structure */, pd = stage === 3 ? 1 : stage === 2 ? life : pd1, lgd = LGD(st.t) * (shock && st._rh ? 1 + st._rh : 1), e = +st.e;
      return { x: st, stage, pd, lgd: Math.min(0.95, lgd), ead: e, ecl: e * pd * Math.min(0.95, lgd), rwa: e * RW(st.r) }; });
  }
  function sIfrs() {
    const R = ecl(PORT), T = R.reduce((a, b) => a + b.ead, 0) || 1, E = R.reduce((a, b) => a + b.ecl, 0), rwa = R.reduce((a, b) => a + b.rwa, 0);
    const byS = [1, 2, 3].map((s) => ({ s, e: R.filter((r) => r.stage === s).reduce((a, b) => a + b.ead, 0), l: R.filter((r) => r.stage === s).reduce((a, b) => a + b.ecl, 0) }));
    const sc = sl("mx_down", "Weight on the downturn scenario", 0, 80, 5, MX.down, (z) => z + "%") + sl("mx_up", "Weight on the upswing scenario", 0, 60, 5, MX.up, (z) => z + "%") + sl("mx_dm", "How bad is the downturn (× normal defaults)", 1, 4, 0.1, MX.dm, (z) => (+z).toFixed(1) + "x") + sl("mx_yrs", "Average years left on the loans", 1, 8, 1, MX.yrs, (z) => z + " yrs");
    return ex("Accounting rules (<b>IFRS 9</b> in Europe, CECL in the US) make lenders set money aside today for losses they <b>expect</b> in future, using good, base and bad economic scenarios. Bank rules (<b>Basel</b>) set how much capital must back each loan.", "Stage 1 = performing (1 year of expected loss). Stage 2 = risk has risen (lifetime loss). Stage 3 = in trouble. Move the scenario weights and the provision updates.", "Shows the provision and capital a loan book needs, the numbers the finance team and the regulator will ask for.")
      + `<div class="labgrid"><div class="labin">${sc}<p class="note" style="margin-top:8px">ESG is built in: each point of ESG score below 3 raises the default chance by 10%, as European supervisors expect ESG to be treated as a credit risk.</p></div><div>
        ${kp([["Provision to set aside (ECL)", em(E), pc(E / T, 2) + " of the book"], ["Loans in Stage 2–3", pc((byS[1].e + byS[2].e) / T), em(byS[1].e + byS[2].e)], ["Risk-weighted assets", em(rwa), "standardised approach"], ["Capital needed", em(rwa * 0.105), "10.5% of RWA (8% + 2.5% buffer)"]])}
        <div class="an-stages">${byS.map((b) => `<div class="s${b.s}"><i style="height:${clamp((b.e / T) * 100, 3, 100)}%"></i><b>Stage ${b.s}</b><span>${em(b.e)} lent</span><em>${em(b.l)} set aside</em></div>`).join("")}</div>
        <p class="note">For banks using their own models, Basel's output floor means capital can't fall below 72.5% of this standardised figure.</p></div></div>
        ${more("Show loan by loan", `<div class="tbl an-tbl"><table><thead><tr><th>Borrower</th><th>Stage</th><th>Default chance</th><th>Loss if default</th><th>Lent</th><th>Provision</th><th>Risk weight</th></tr></thead><tbody>${R.map((r) => `<tr><td>${esc(r.x.n)}</td><td>${r.stage}</td><td>${pc(r.pd, 1)}</td><td>${pc(r.lgd)}</td><td>${em(r.ead)}</td><td>${em(r.ecl)}</td><td>${pc(RW(r.x.r))}</td></tr>`).join("")}</tbody></table></div>`)}`;
  }

  /* ---------- stress test ---------- */
  let ST = { eb: 25, rate: 200, rh: 20, ...store.get("an_st", {}) };
  function stressed(x) {
    const sh = ST.eb / 100, lev = +x.lev > 0 ? +x.lev / (1 - sh) : 0, icr = +x.icr > 0 ? (+x.icr * (1 - sh)) / (1 + ST.rate / 100 / 6) : 0;
    const notches = (+x.lev > 0 ? Math.round(lev - +x.lev) : Math.round(sh * 4)) + (icr && icr < 1.5 ? 1 : 0) + (ST.rate >= 300 ? 1 : 0), r = RAT[Math.min(RAT.length - 1, RAT.indexOf(x.r) + clamp(notches, 0, 3))];
    const covLev = +x.lev > 0 ? +x.lev / Math.max(0.01, 1 - +x.hd / 100) : 0, breach = +x.lev > 0 && lev > covLev;
    return { ...x, r, lev, icr, wl: breach || +x.wl ? 1 : 0, hd: breach ? 0 : x.hd, _rh: ST.rh / 100, _breach: breach, _n: clamp(notches, 0, 3) };
  }
  function sStress() {
    const B = ecl(PORT), S = ecl(PORT, MX, stressed), eB = B.reduce((a, b) => a + b.ecl, 0), eS = S.reduce((a, b) => a + b.ecl, 0), br = S.filter((r) => r.x._breach), T = PORT.reduce((a, b) => a + +b.e, 0) || 1;
    const capB = B.reduce((a, b) => a + b.rwa, 0) * 0.105, capS = S.reduce((a, b) => a + b.rwa, 0) * 0.105;
    return ex("A stress test asks: <b>what happens to the whole loan book in an extreme but plausible downturn?</b> Regulators require it, and funds use it to show investors they can survive a shock.", "Push the three sliders. Each borrower's profit, interest bill and rating are re-computed; bars compare normal times with the stress.", `In this scenario ${br.length} borrower${br.length === 1 ? "" : "s"} would break a loan rule and provisions would rise ${eB ? pc(eS / eB - 1) : "n/a"}.`)
      + `<div class="labgrid"><div class="labin">${sl("st_eb", "Fall in borrowers' profits", 0, 60, 5, ST.eb, (z) => "−" + z + "%")}${sl("st_rate", "Rise in interest rates", 0, 600, 25, ST.rate, (z) => "+" + (z / 100).toFixed(2) + "%")}${sl("st_rh", "Lower recoveries if a borrower fails", 0, 50, 5, ST.rh, (z) => "−" + z + "%")}<div class="scenb" style="margin-top:8px"><button data-act="stmild">Mild</button><button data-act="stsev">Severe</button><button data-act="st08">2008-style</button></div></div><div>
        <div class="an-vs">${[["Provisions (ECL)", eB, eS], ["Capital needed", capB, capS]].map(([l, a, b]) => `<div><span>${l}</span><div class="an-pair"><i style="width:${(a / Math.max(a, b, 1)) * 100}%;background:#2f5d8c"></i><i style="width:${(b / Math.max(a, b, 1)) * 100}%;background:#c2413b"></i></div><b>${em(a)} → ${em(b)}</b></div>`).join("")}</div>
        <div class="legend2"><span><i style="background:#2f5d8c"></i>Normal</span><span><i style="background:#c2413b"></i>Stressed</span></div>
        ${kp([["Borrowers breaking a loan rule", br.length + " of " + PORT.length, em(br.reduce((a, b) => a + b.ead, 0)) + " of loans", br.length ? "neg" : "pos"], ["Average rating drop", (S.reduce((a, b) => a + b.x._n, 0) / Math.max(1, S.length)).toFixed(1) + " notches"], ["Loss as % of book", pc(eS / T, 2), "stressed provisions"]])}
        <div class="an-mig">${S.map((r, i) => `<div class="${r.x._breach ? "br" : ""}"><span>${esc(r.x.n.split("·")[0])}</span><b>${esc(PORT[i].r)} → ${esc(r.x.r)}</b>${r.x._breach ? "<em>breach</em>" : ""}</div>`).join("")}</div></div></div>`;
  }
  /* ---------- shell ---------- */
  const TABS = [["home", "🏠", "Start here", home], ["port", "📊", "Loan book", sPort], ["deal", "🧮", "New loan", sDeal], ["ctrl", "🛡️", "Controls", sCtrl], ["out", "🤝", "Supplier grades", sOut], ["esg", "🌱", "ESG", sEsg], ["docs", "📄", "Loan agreement", sDocs], ["memo", "📝", "Credit memo", sMemo], ["watch", "🚨", "Early warning", sWatch], ["ifrs", "🏛️", "Losses & capital", sIfrs], ["stress", "🌪️", "Stress test", sStress], ["sum", "★", "Committee summary", summary]];
  function draw(anim = true) {
    const t = TABS.find((x) => x[0] === tab);
    root.innerHTML = banner() + `<section class="card pad lab${anim ? " anim" : ""}"><div class="labtabs" role="tablist">${TABS.map((x) => `<button role="tab" data-at="${x[0]}" class="${x[0] === tab ? "on" : ""}"><span>${x[1]}</span>${x[2]}</button>`).join("")}</div><div class="labout an-out">${t[3]()}</div></section>`;
  }
  let rq = 0; const redraw = () => { if (rq) return; rq = setTimeout(() => { rq = 0; const y = scrollY; draw(false); scrollTo(0, y); }, 0); };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-at]"); if (b) { tab = b.dataset.at; draw(); return; }
    const d = e.target.closest("[data-dm]"); if (d) { DM = d.dataset.dm; redraw(); return; }
    const del = e.target.closest("[data-del]"); if (del) { PORT.splice(+del.dataset.del, 1); save(); redraw(); return; }
    const a = e.target.closest("[data-act]"); if (!a) return; const act = a.dataset.act;
    if (act === "add") { PORT.push({ n: "New borrower", t: "LevFin (LBO)", s: "Industrials", c: "France", e: 20, r: "B", lev: 5, icr: 2.5, hd: 20, esg: 3, wl: 0 }); save(); redraw(); }
    if (act === "reset") { PORT = P0.map((x) => ({ ...x })); save(); redraw(); }
    if (act === "lbreset") { LB = { ...LB0 }; store.set("an_lbo", LB); redraw(); }
    if (act === "abreset") { AB = { ...AB0 }; store.set("an_abf", AB); redraw(); }
    if (act === "tpl") download("loan-book-template.csv", ["Borrower,Type,Sector,Country,Exposure EUR m,Rating,Net debt/EBITDA,Interest cover,Covenant headroom %,ESG score 1-5,Watchlist (yes/no)", "Example Co,LevFin (LBO),Industrials,France,25,B,5.2,2.4,20,3,no"].join("\n"), "text/csv");
    if (act === "imp") { const f = document.createElement("input"); f.type = "file"; f.accept = ".csv,text/csv"; f.onchange = () => { const file = f.files[0]; if (!file) return; file.text().then((txt) => {
      const rows = txt.split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.match(/("([^"]|"")*"|[^,;]*)([,;]|$)/g) || []).map((c) => c.replace(/[,;]$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()));
      const body = /borrower|name/i.test(rows[0].join(" ")) ? rows.slice(1) : rows, num = (v) => +String(v || "").replace(/[^\d.-]/g, "") || 0;
      const L = body.filter((r) => r[0]).map((r) => ({ n: r[0], t: TYPES.find((t) => t.toLowerCase().startsWith(String(r[1] || "").toLowerCase().slice(0, 4))) || "Corporate", s: SECT.find((t) => t.toLowerCase() === String(r[2] || "").toLowerCase()) || r[2] || "Industrials", c: r[3] || "", e: num(r[4]), r: RAT.includes(String(r[5] || "").toUpperCase()) ? String(r[5]).toUpperCase() : "B", lev: num(r[6]), icr: num(r[7]), hd: num(r[8]) || 20, esg: clamp(Math.round(num(r[9]) || 3), 1, 5), wl: /^y|1|true/i.test(r[10] || "") ? 1 : 0 }));
      if (!L.length) return toast("No loans found in that file"); PORT = L; save(); redraw(); toast(`${L.length} loans loaded`); }); }; f.click(); }
    if (act === "fullcredit" && CO) { DD.show("credit", true); $("fCo").value = CO.name; $("fAmt").value = CO.amt; $("fForm").requestSubmit(); return; }
    if (act === "docup") { const f = document.createElement("input"); f.type = "file"; f.accept = ".pdf,.txt"; f.onchange = async () => { const file = f.files[0]; if (!file) return; DOCBUSY = true; redraw(); try { const pages = /\.txt$/i.test(file.name) ? (await file.text()).split(/\f|\n{3,}/).map((t, i) => ({ p: i + 1, t })) : await pdfText(file); readDoc(pages, file.name); } catch (e) { DOCBUSY = false; redraw(); toast("Could not read that file"); } }; f.click(); return; }
    if (act === "docdemo") { readDoc(DEMO_AGREEMENT, "Sample facilities agreement (Northwind Packaging, fictional)"); return; }
    if (act === "memo") { writeMemo(); return; }
    if (act === "memocopy") { copy($("anMemo").innerText, "Memo copied"); return; }
    if (act === "scan") { scan(); return; }
    if (act === "stmild" || act === "stsev" || act === "st08") { ST = act === "stmild" ? { eb: 10, rate: 100, rh: 10 } : act === "stsev" ? { eb: 30, rate: 300, rh: 25 } : { eb: 35, rate: 150, rh: 30 }; store.set("an_st", ST); redraw(); return; }
    if (act === "copysum") copy($("anSum").textContent, "Summary copied");
    if (act === "tocredit") { const n = ($("anCo").value || "").trim(); if (!n) return toast("Type a borrower name"); DD.show("credit", true); $("fCo").value = n; $("fForm").requestSubmit(); }
    if (act === "csv") { const K = kri(PORT); download("risk-committee-pack.csv", [["KRI", "Value", "Trigger", "Limit", "Status"], ...K.rows.map((r) => [r.l, fmtK(r, r.v), fmtK(r, r.amber), fmtK(r, r.red), r.rag.toUpperCase()]), [], ["Borrower", "Type", "Sector", "Country", "Exposure €m", "Rating", "Leverage", "ICR", "Headroom %", "ESG", "Watchlist"], ...PORT.map((x) => [x.n, x.t, x.s, x.c, x.e, x.r, x.lev, x.icr, x.hd, x.esg, +x.wl ? "Yes" : "No"])].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv"); }
  });
  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.f != null && el.dataset.i != null) { const x = PORT[+el.dataset.i], f = el.dataset.f; x[f] = el.type === "checkbox" ? (el.checked ? 1 : 0) : el.type === "number" ? +el.value : el.value; save(); redraw(); }
    if (el.dataset.cur != null && DOC) { DOC.cur[el.dataset.cur] = el.value === "" ? null : +el.value; store.set("an_doc", DOC); redraw(); return; }
    if (el.dataset.rf) { const r = RK[+el.dataset.r]; r[el.dataset.rf] = el.dataset.rf === "c" ? el.value : +el.value; store.set("an_rcsa", RK); redraw(); }
    if (el.dataset.o != null && el.dataset.m != null) { OUT[+el.dataset.o][+el.dataset.m] = +el.value; store.set("an_out", OUT); redraw(); }
  });
  root.addEventListener("input", (e) => {
    const k = e.target.dataset.s; if (!k) return; const [g, f] = k.split("_"), v = +e.target.value;
    if (g === "lb") { LB[f] = v; store.set("an_lbo", LB); } if (g === "ab") { AB[f] = v; store.set("an_abf", AB); } if (g === "qa") { QA[f] = v; store.set("an_qa", QA); } if (g === "mx") { MX[f] = v; if (f === "down" || f === "up") MX.base = Math.max(0, 100 - MX.up - MX.down); store.set("an_mx", MX); } if (g === "st") { ST[f] = v; store.set("an_st", ST); }
    // update only the results, never the slider being dragged
    const t = TABS.find((x) => x[0] === tab), tmp = document.createElement("div"); tmp.innerHTML = t[3]();
    const nE = tmp.querySelectorAll(".an-ex"), oE = root.querySelectorAll(".an-ex"); nE.forEach((x, i) => { if (oE[i]) oE[i].innerHTML = x.innerHTML; });
    const nG = tmp.querySelectorAll(".labgrid"), oG = root.querySelectorAll(".labgrid");
    nG.forEach((g, i) => { const o = oG[i]; if (!o) return; const nOut = g.children[1], oOut = o.children[1]; if (nOut && oOut) { oOut.innerHTML = nOut.innerHTML; oOut.querySelectorAll(".drawline").forEach((p) => (p.style.animation = "none")); }
      g.querySelectorAll("[data-o]").forEach((lab) => { const ol = o.querySelector(`[data-o="${lab.dataset.o}"]`); if (ol) ol.textContent = lab.textContent; }); });
  });
  document.querySelectorAll("[data-ax]").forEach((b) => (b.onclick = () => { tab = b.dataset.ax; draw(); document.getElementById("d-analyst").scrollIntoView({ behavior: "smooth" }); }));
  // add the last Credit DD borrower to the portfolio
  window.addEventListener("dd:credit-done", (ev) => { const S = ev.detail, F = S.f || {}, M = S.m || {}; if (!F.name) return; const r = String(M.rating || "B").replace(/[^A-Z+-]/g, "");
    if (PORT.some((x) => x.n === F.name)) return; PORT.push({ n: F.name, t: /unitranche|term loan b|TLB/i.test(S.type || "") ? "LevFin (LBO)" : "Corporate", s: "Industrials", c: F.country || "", e: +S.amt || 50, r: RAT.includes(r) ? r : "B", lev: +(M.nlev || 0).toFixed(1), icr: +(M.icr || 0).toFixed(1), hd: 20, esg: 3, wl: 0 }); save(); if (tab === "port") redraw(); toast(`${F.name} added to the Credit analyst portfolio`); });
  draw();
})();

/* Model lab: an interactive model, a toolbox and an interactive summary under every desk.
   Each desk dispatches "dd:<desk>-done" with its state; the lab builds from that state.
   All inputs live in one object per desk so every tool and the summary stay in sync. */
(function () {
  const { esc, copy, download, toast } = App;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);
  const P = (v, d = 1) => (v == null || !isFinite(v) ? "n/a" : (v > 0 ? "+" : "") + (v * 100).toFixed(d) + "%");
  const pct = (v, d = 1) => (v == null || !isFinite(v) ? "n/a" : (v * 100).toFixed(d) + "%");
  const x = (v, d = 1) => (v == null || !isFinite(v) ? "n/a" : v.toFixed(d) + "x");
  const lv = (v) => (v == null || !isFinite(v) ? "n/a" : v < 0 ? "net cash" : v.toFixed(1) + "x");
  const SYM = { EUR: "€", USD: "$", GBP: "£", INR: "₹", JPY: "¥" };
  const mk = (cur) => (v) => (v == null || !isFinite(v) ? "n/a" : (v < 0 ? "−" : "") + (SYM[cur] || (cur ? cur + " " : "€")) + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + "bn" : Math.abs(v) >= 10 ? Math.round(Math.abs(v)) + "m" : Math.abs(v).toFixed(1) + "m"));
  const money = (cur, v, dp = 2) => (v == null || !isFinite(v) ? "n/a" : (SYM[cur] || (cur ? cur + " " : "")) + v.toLocaleString("en-US", { maximumFractionDigits: dp }));
  function parseM(s) { // "approx. €1.2bn" -> 1200
    const m = String(s || "").replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(bn|billion|b\b|m|million|mn|k)?/i);
    if (!m) return null; const v = +m[1], u = (m[2] || "m").toLowerCase();
    return u.startsWith("b") ? v * 1000 : u === "k" ? v / 1000 : v;
  }
  const bisect = (f, lo, hi, it = 80) => { let a = lo, b = hi, fa = f(a); if (fa * f(b) > 0) return null; for (let i = 0; i < it; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } return (a + b) / 2; };

  /* ---------- tiny chart kit ---------- */
  function line(series, labels, o = {}) {
    const W = 560, H = o.h || 220, L = 44, B = 28, all = series.flatMap((s) => s.pts).concat(o.hline != null ? [o.hline] : []).filter(isFinite);
    let lo = Math.min(0, ...all), hi = Math.max(...all) * 1.1 || 1; if (o.lo != null) lo = o.lo;
    const X = (i) => L + (i * (W - L - 12)) / Math.max(1, labels.length - 1), Y = (v) => H - B - ((v - lo) / (hi - lo || 1)) * (H - B - 14);
    const fmt = o.fmt || ((v) => v.toFixed(1));
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="lchart" role="img" aria-label="${esc(o.aria || "chart")}">
      ${[0, 0.5, 1].map((t) => { const v = lo + (hi - lo) * t; return `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eceaf6"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }).join("")}
      ${o.hline != null ? `<line x1="${L}" x2="${W - 8}" y1="${Y(o.hline)}" y2="${Y(o.hline)}" stroke="#c2413b" stroke-dasharray="5 4" stroke-width="2"/><text x="${W - 10}" y="${Y(o.hline) - 6}" text-anchor="end" fill="#c2412a" font-weight="600">${esc(o.hlabel || "")}</text>` : ""}
      ${series.map((s) => `<path class="drawline" d="${s.pts.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join("")}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${s.pts.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="#fff" stroke="${s.color}" stroke-width="2"><title>${esc(s.label)} ${esc(labels[i])}: ${fmt(v)}</title></circle>`).join("")}`).join("")}
      ${labels.map((l, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`).join("")}
    </svg><div class="legend2">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("")}</div>`;
  }
  function bars(items, o = {}) { // horizontal bars, items: {label, v, color, note}
    const mx = Math.max(...items.map((i) => Math.abs(i.v)), 1e-9);
    return `<div class="hbars">${items.map((i, k) => `<div class="hb"><span>${esc(i.label)}</span><div><i style="width:${(Math.abs(i.v) / mx) * 100}%;background:${i.color || "#2f5d8c"};animation-delay:${k * 0.06}s"></i></div><b>${esc(o.fmt ? o.fmt(i.v) : i.v)}</b>${i.note ? `<em>${esc(i.note)}</em>` : ""}</div>`).join("")}</div>`;
  }
  const kpis = (arr) => `<div class="labk">${arr.map(([l, v, s, c]) => `<div class="${c || ""}"><small>${esc(l)}</small><b>${v}</b>${s ? `<em>${s}</em>` : ""}</div>`).join("")}</div>`;
  const explain = (t) => `<p class="labx">${t}</p>`;

  /* ---------- shared engines ---------- */
  function lbo(v, e0) { // v: entry, lev, g, exit, years, rate, conv
    const n = Math.round(v.years); let e = e0, debt = v.lev * e0; const ev0 = v.entry * e0, eq0 = ev0 - debt, path = [{ y: 0, e, debt, eq: eq0 }];
    for (let t = 1; t <= n; t++) { e *= 1 + v.g; const int = debt * v.rate, fcf = e * v.conv - int; debt = Math.max(0, debt - fcf); path.push({ y: t, e, debt, eq: e * v.exit - debt }); }
    const eqN = e * v.exit - debt, moic = eq0 > 0 ? eqN / eq0 : null, irr = moic > 0 ? Math.pow(moic, 1 / n) - 1 : -1;
    return { ev0, eq0, eqN, moic, irr, path, debtN: debt, eN: e };
  }
  const maxEntry = (v, e0, hurdle) => bisect((m) => lbo({ ...v, entry: m }, e0).irr - hurdle, Math.max(v.lev + 0.3, 2), 40);

  /* ---------- the lab shell ---------- */
  function Lab(cfg) {
    const root = $(cfg.root); if (!root) return;
    const V = cfg.V; let tab = 0, first = true;
    const tools = cfg.tools.concat([{ id: "sum", name: "Summary", icon: "★", keys: [], calc: cfg.summary }]);
    const slider = (k) => { const d = cfg.inputs[k]; if (!d) return ""; const [label, mn, mx, st, u] = d, f = u === "%" ? (V[k] * 100).toFixed(st < 0.01 ? 1 : 0) + "%" : u === "x" ? (+V[k]).toFixed(1) + "x" : u === "m" ? cfg.fm(V[k]) : (+V[k]).toFixed(st < 1 ? 1 : 0) + (u || "");
      return `<label class="msl"><span>${esc(label)}</span><b data-o="${k}">${f}</b><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${V[k]}"></label>`; };
    function draw() {
      const t = tools[tab];
      root.innerHTML = `<section class="card pad lab${first ? " anim" : ""}">
        <div class="bar"><div><p class="eyebrow"><b>Model lab</b> · ${esc(cfg.sub)}</p><h3 style="font-size:22px;margin-top:4px">${cfg.title}</h3></div><span class="sp"></span><button class="btn sm" data-act="csv" type="button">Export inputs & outputs</button></div>
        <div class="labtabs" role="tablist">${tools.map((x, i) => `<button role="tab" aria-selected="${i === tab}" class="${i === tab ? "on" : ""}" data-t="${i}"><span>${x.icon}</span>${esc(x.name)}</button>`).join("")}</div>
        <div class="labgrid${t.keys.length ? "" : " full"}">${t.keys.length ? `<div class="labin">${t.desc ? `<p class="labd">${t.desc}</p>` : ""}${t.keys.map(slider).join("")}<button class="btn sm" data-act="reset" type="button">Reset</button></div>` : ""}<div class="labout" id="${cfg.root}-o"></div></div></section>`;
      out(); first = false;
    }
    function out() { const o = $(cfg.root + "-o"); if (o) { o.innerHTML = tools[tab].calc(V); } }
    root.oninput = (e) => {
      const k = e.target.dataset.k; if (!k) return; V[k] = +e.target.value;
      const d = cfg.inputs[k], u = d[4], st = d[3]; const b = root.querySelector(`[data-o="${k}"]`);
      if (b) b.textContent = u === "%" ? (V[k] * 100).toFixed(st < 0.01 ? 1 : 0) + "%" : u === "x" ? V[k].toFixed(1) + "x" : u === "m" ? cfg.fm(V[k]) : V[k].toFixed(st < 1 ? 1 : 0) + (u || "");
      root.querySelector(".lab").classList.remove("anim"); out();
    };
    root.onclick = (e) => {
      const b = e.target.closest("[data-t]"); if (b) { tab = +b.dataset.t; first = true; draw(); return; }
      const a = e.target.closest("[data-act]"); if (a) {
        if (a.dataset.act === "reset") { Object.assign(V, cfg.V0); draw(); }
        if (a.dataset.act === "csv") { const rows = [["Input", "Value"], ...Object.entries(V).filter(([, v]) => typeof v === "number").map(([k, v]) => [cfg.inputs[k] ? cfg.inputs[k][0] : k, v]), [], ["Summary"], ...(cfg.csv ? cfg.csv(V) : [])]; download(`${cfg.file}.csv`, rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv"); }
        if (a.dataset.act === "copy") copy(root.querySelector(".pitchtxt").textContent, "Summary copied");
        return;
      }
      if (cfg.click) cfg.click(e, V, out);
    };
    draw();
  }
  const pitchBox = (t) => `<div class="labpitch"><div class="bar"><p class="eyebrow" style="margin:0">Interview pitch · updates as you drag</p><span class="sp"></span><button class="btn sm" data-act="copy" type="button">Copy</button></div><p class="pitchtxt">${esc(t)}</p></div><p class="note">Nothing here is investment advice.</p>`;

  /* =========================================================
     DESK 01 · SOURCING: synergy model, PE buyer LBO, counterparty map
     ========================================================= */
  const PIL = [["strategic", "Strategic fit"], ["capacity", "Capacity"], ["accretion", "Accretion"], ["synergy", "Synergies"], ["regulatory", "Regulatory ease"], ["cultural", "Culture"], ["precedent", "Precedent"], ["timing", "Timing"]];
  window.addEventListener("dd:sourcing-done", (ev) => {
    const S = ev.detail, p = S.profile || {}, rev = parseM(p.revenue) || 500, buyers = S.mode === "buyers";
    const fm = mk(/\$/.test(p.revenue) ? "USD" : /£/.test(p.revenue) ? "GBP" : "EUR");
    const V0 = { ebitda: Math.round(rev * 0.15), entry: 10, prem: 0.3, syn: 0.1, ramp: 3, integ: 1.5, wacc: 0.085, lev: 5, g: 0.05, exit: 10, years: 5, rate: 0.075, conv: 0.5, hurdle: 0.2 };
    PIL.forEach(([k]) => (V0["w_" + k] = 1));
    const V = { ...V0 }; let pick = 0;
    const synNpv = (v) => { const run = v.syn * v.ebitda * (1 - 0.25); let pv = 0; for (let t = 1; t <= 30; t++) pv += (run * Math.min(1, t / v.ramp)) / Math.pow(1 + v.wacc, t); const tv = (run / v.wacc) / Math.pow(1 + v.wacc, 30); return pv + tv; };
    const deal = (v) => { const ev0 = v.ebitda * v.entry, premM = ev0 * v.prem, npv = synNpv(v), integ = v.syn * v.ebitda * v.integ; return { ev0, premM, npv, integ, created: npv - integ - premM, maxPrem: (npv - integ) / ev0 }; };
    const rank = (v) => S.cands.filter((c) => c.scores).map((c) => { let s = 0, w = 0; PIL.forEach(([k]) => { s += v["w_" + k] * (c.scores[k] || 0); w += v["w_" + k]; }); return { c, score: w ? s / w : 0 }; }).sort((a, b) => b.score - a.score);
    Lab({
      root: "lab-sourcing", file: `sourcing-${p.name || S.co}`, fm, V, V0,
      title: `What is ${esc(p.name || S.co)} worth to each ${buyers ? "buyer" : "target"}?`, sub: "synergies · PE capacity · ranking",
      inputs: { ebitda: ["Target EBITDA", Math.max(5, Math.round(V0.ebitda * 0.2)), Math.round(V0.ebitda * 3), Math.max(1, Math.round(V0.ebitda / 100)), "m"], entry: ["Entry EV/EBITDA", 4, 25, 0.5, "x"], prem: ["Control premium", 0, 0.8, 0.01, "%"], syn: ["Run-rate synergies, % of EBITDA", 0, 0.5, 0.01, "%"], ramp: ["Years to full synergies", 1, 6, 1, "y"], integ: ["One-off integration cost, × synergies", 0, 4, 0.1, "x"], wacc: ["Acquirer discount rate", 0.05, 0.14, 0.005, "%"], lev: ["Debt, × EBITDA", 0, 7.5, 0.25, "x"], g: ["EBITDA growth a year", -0.05, 0.2, 0.005, "%"], exit: ["Exit EV/EBITDA", 4, 25, 0.5, "x"], years: ["Holding period", 3, 7, 1, "y"], rate: ["Cost of debt", 0.03, 0.12, 0.0025, "%"], conv: ["Cash conversion of EBITDA", 0.2, 0.8, 0.01, "%"], hurdle: ["Fund's target IRR", 0.12, 0.3, 0.01, "%"], ...Object.fromEntries(PIL.map(([k, l]) => ["w_" + k, ["Weight: " + l, 0, 3, 0.5, "×"]])) },
      tools: [
        { id: "syn", name: "Synergy model", icon: "🤝", keys: ["ebitda", "entry", "prem", "syn", "ramp", "integ", "wacc"], desc: "A strategic buyer can pay a premium only if synergies are worth more than it. This model values the synergies and compares them with the premium.",
          calc: (v) => { const d = deal(v), yrs = [1, 2, 3, 4, 5, 6], run = v.syn * v.ebitda;
            return kpis([["Price paid (EV)", fm(d.ev0)], ["Premium paid", fm(d.premM), pct(v.prem, 0) + " over standalone"], ["Value of synergies", fm(d.npv), "after tax, discounted"], ["Value created for buyer", fm(d.created), d.created >= 0 ? "synergies cover the premium" : "premium destroys value", d.created >= 0 ? "pos" : "neg"]])
              + explain(`Run-rate synergies of ${fm(run)} a year ramp up over ${v.ramp} years. Discounted at ${pct(v.wacc)} they are worth ${fm(d.npv)}. After ${fm(d.integ)} of integration costs, the most a disciplined buyer should pay is a <b>${pct(d.maxPrem, 0)} premium</b>.`)
              + bars([{ label: "Synergy value", v: d.npv, color: "#1f6f54" }, { label: "Integration cost", v: d.integ, color: "#b87333" }, { label: "Premium paid", v: d.premM, color: "#c2413b" }, { label: "Value created", v: d.created, color: d.created >= 0 ? "#2f5d8c" : "#c2412a" }], { fmt: fm })
              + line([{ label: "Synergies realised per year", pts: yrs.map((t) => run * Math.min(1, t / v.ramp)), color: "#1f6f54" }], yrs.map((t) => "Y" + t), { fmt: (z) => fm(z), aria: "synergy ramp" }); } },
        { id: "lbo", name: "PE buyer LBO", icon: "🏦", keys: ["ebitda", "entry", "lev", "g", "exit", "years", "rate", "conv", "hurdle"], desc: "What a private-equity buyer could pay: debt funds part of the price, cash flow pays it down, and the fund needs its target IRR on exit.",
          calc: (v) => { const r = lbo(v, v.ebitda), mx = maxEntry(v, v.ebitda, v.hurdle);
            return kpis([["IRR", pct(r.irr), r.irr >= v.hurdle ? "clears the hurdle" : "below the hurdle", r.irr >= v.hurdle ? "pos" : "neg"], ["Money multiple", x(r.moic, 2)], ["Equity cheque", fm(r.eq0)], ["Max entry multiple", mx ? x(mx) : "n/a", `for a ${pct(v.hurdle, 0)} IRR`]])
              + explain(`The fund pays ${x(v.entry)} EBITDA, borrows ${x(v.lev)} and puts in ${fm(r.eq0)} of equity. Debt falls from ${fm(v.lev * v.ebitda)} to ${fm(r.debtN)} by year ${v.years}. Selling at ${x(v.exit)} returns ${fm(r.eqN)}. ${mx ? `Above <b>${x(mx)}</b> the deal no longer meets the fund's hurdle: that is the ceiling for any PE bid.` : ""}`)
              + line([{ label: "Equity value", pts: r.path.map((z) => z.eq), color: "#2f5d8c" }, { label: "Net debt", pts: r.path.map((z) => z.debt), color: "#c2413b" }], r.path.map((z) => "Y" + z.y), { fmt: fm, aria: "LBO equity and debt" }); } },
        { id: "map", name: "Counterparty map", icon: "🗺️", keys: PIL.map(([k]) => "w_" + k), desc: "Change what matters to you. The ranking and the map update live; click a bubble for the thesis.",
          calc: (v) => { const R = rank(v); if (!R.length) return explain("Scores are not ready yet.");
            const W = 560, H = 300, X = (s) => 40 + (s / 100) * (W - 60), Y = (s) => H - 30 - (s / 100) * (H - 50), cur = R[clamp(pick, 0, R.length - 1)];
            const col = (t) => (/PE|infra/i.test(t) ? "#b87333" : /sovereign|family/i.test(t) ? "#1f6f54" : "#2f5d8c");
            return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="lchart" role="img" aria-label="Counterparty map"><line x1="40" x2="${W - 20}" y1="${Y(50)}" y2="${Y(50)}" stroke="#eceaf6"/><line x1="${X(50)}" x2="${X(50)}" y1="10" y2="${H - 30}" stroke="#eceaf6"/><text x="${W - 22}" y="${H - 10}" text-anchor="end">Financial capacity →</text><text x="44" y="18">↑ Strategic fit</text><text x="${W - 24}" y="24" text-anchor="end" fill="#14946a" font-weight="600">Priority zone</text>
              ${R.map((r, i) => `<g class="bub" data-pick="${i}" style="cursor:pointer;animation-delay:${i * 0.05}s"><circle cx="${X(r.c.scores.capacity || 0)}" cy="${Y(r.c.scores.strategic || 0)}" r="${8 + r.score / 7}" fill="${col(r.c.type)}" fill-opacity="${i === pick ? 0.95 : 0.55}" stroke="#0b1f3b" stroke-width="${i === pick ? 2 : 0}"/><text x="${X(r.c.scores.capacity || 0)}" y="${Y(r.c.scores.strategic || 0) - 12 - r.score / 7}" text-anchor="middle" font-weight="600">${esc(String(r.c.name).slice(0, 18))}</text></g>`).join("")}</svg>
              <div class="legend2"><span><i style="background:#2f5d8c"></i>Strategic</span><span><i style="background:#b87333"></i>Private equity / infra</span><span><i style="background:#1f6f54"></i>Family / sovereign</span><span>Bubble size = weighted score</span></div>
              <div class="labpick"><b>${esc(cur.c.name)}</b> · ${esc(cur.c.type || "")} · score ${cur.score.toFixed(0)}<br>${esc(cur.c.thesis || cur.c.rationale || "")}${cur.c.risk ? `<br><span style="color:#c2412a">Risk: ${esc(cur.c.risk)}</span>` : ""}</div>
              ${bars(R.map((r) => ({ label: r.c.name, v: r.score, color: col(r.c.type) })), { fmt: (z) => z.toFixed(0) })}`; } },
      ],
      click: (e, v, out) => { const g = e.target.closest("[data-pick]"); if (g) { pick = +g.dataset.pick; out(); } },
      summary: (v) => { const R = rank(v), d = deal(v), r = lbo(v, v.ebitda), mx = maxEntry(v, v.ebitda, v.hurdle), top = R.slice(0, 3);
        const best = top.find((t) => /PE/i.test(t.c.type)) ? "a private-equity sponsor is credible" : "strategic buyers lead the field";
        return `<div class="sumgrid lsum">${kpis([["Top counterparty", esc(top[0] ? top[0].c.name : "n/a"), top[0] ? "score " + top[0].score.toFixed(0) : ""], ["Strategic: max premium", pct(d.maxPrem, 0), "covered by synergies"], ["PE: max entry", mx ? x(mx) : "n/a", "at the fund's hurdle"], ["Value created", fm(d.created), "at the premium you set", d.created >= 0 ? "pos" : "neg"], ["Sponsor IRR", pct(r.irr), x(r.moic, 2) + " money multiple"]])}</div>
          <div class="labrank">${top.map((t, i) => `<div><span>${i + 1}</span><b>${esc(t.c.name)}</b><em>${esc(t.c.thesis || t.c.rationale || "")}</em></div>`).join("")}</div>
          ${pitchBox(`For ${p.name || S.co}, the ${buyers ? "buyer" : "target"} universe has ${S.cands.length} names and ${best}. The top three are ${top.map((t) => t.c.name).join(", ")}. At ${x(v.entry)} EBITDA, synergies of ${pct(v.syn, 0)} of EBITDA justify up to a ${pct(d.maxPrem, 0)} premium for a strategic buyer, while a sponsor using ${x(v.lev)} leverage could pay up to ${mx ? x(mx) : "n/a"} and still earn ${pct(v.hurdle, 0)}. That gap tells you who sets the price in an auction.`)}`; },
      csv: (v) => { const d = deal(v), r = lbo(v, v.ebitda); return [["Premium paid", d.premM], ["Synergy NPV", d.npv], ["Value created", d.created], ["Max premium", d.maxPrem], ["Sponsor IRR", r.irr], ["MOIC", r.moic], ...rank(v).map((t) => ["Rank: " + t.c.name, t.score.toFixed(1)])]; },
    });
  });

  /* =========================================================
     DESK 02 · COMPANY: QoE & price, earn-out, LBO returns
     ========================================================= */
  window.addEventListener("dd:company-done", (ev) => {
    const S = ev.detail, f = (S.d && S.d.financial) || {}, sn = f.snapshot || {}; if (num(sn.ebitda_reported_m) == null) return;
    const cur = sn.currency || "EUR", fm = mk(cur), qoe = (f.qoe || []).filter((q) => num(q.amount_m) != null), rep = +sn.ebitda_reported_m;
    const methods = ((S.d.valuation || {}).methods || []).map((m) => ({ name: m.method || m.name || "Method", lo: num(m.low_m ?? m.low), hi: num(m.high_m ?? m.high) })).filter((m) => m.lo != null && m.hi != null);
    const V0 = { mult: 10, nd: num(sn.net_debt_m) || 0, peg: 0, leak: 0, up: 0.7, eoT: 0.1, eoAct: 0.08, eoCap: 0.3, entry: 10, lev: 4.5, g: Math.max(0, Math.min(0.15, (num(sn.revenue_growth_pct) || 5) / 100)), exit: 10, years: 5, rate: 0.075, conv: clamp((num(sn.fcf_conversion_pct) || 50) / 100, 0.2, 0.8), hurdle: 0.2 };
    const vl = (S.d.valuation || {}), lb = vl.lbo || {}, mm = String(vl.multiple || "").match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/);
    if (mm) V0.mult = V0.entry = V0.exit = +((+mm[1] + +mm[2]) / 2).toFixed(1);
    if (num(lb.entry_multiple)) V0.entry = clamp(+lb.entry_multiple, 4, 25); if (num(lb.exit_multiple)) V0.exit = clamp(+lb.exit_multiple, 4, 25);
    if (num(lb.leverage_x)) V0.lev = clamp(+lb.leverage_x, 0, 7.5); if (num(lb.ebitda_cagr_pct)) V0.g = clamp(lb.ebitda_cagr_pct / 100, -0.05, 0.25);
    qoe.forEach((q, i) => (V0["q" + i] = 1));
    const V = { ...V0 };
    const adj = (v) => rep + qoe.reduce((a, q, i) => a + (v["q" + i] ? +q.amount_m : 0), 0);
    const price = (v) => { const e = adj(v), ev0 = e * v.mult; return { e, ev0, eq: ev0 - v.nd + v.peg - v.leak }; };
    const eo = (v) => { const p0 = price(v).eq, upfront = p0 * v.up, pot = p0 - upfront, pay = pot * clamp((v.eoAct - 0) / Math.max(1e-9, v.eoT), 0, 1 + v.eoCap) / 1; return { p0, upfront, pot, pay: Math.min(pay, pot * (1 + v.eoCap)), eff: (upfront + Math.min(pay, pot * (1 + v.eoCap))) }; };
    const inputs = { mult: ["EV/EBITDA you pay", 4, 25, 0.5, "x"], nd: ["Net debt at closing", Math.min(-Math.abs(rep) * 3, V0.nd * 2), Math.max(Math.abs(rep) * 5, V0.nd * 2), Math.max(1, Math.round(Math.abs(rep) / 100)), "m"], peg: ["Working capital vs peg (+ above, − below)", -Math.round(rep * 0.3), Math.round(rep * 0.3), Math.max(1, Math.round(rep / 200)), "m"], leak: ["Locked-box leakage since accounts date", 0, Math.round(rep * 0.3), Math.max(1, Math.round(rep / 200)), "m"], up: ["Paid upfront", 0.4, 1, 0.05, "%"], eoT: ["Earn-out target: EBITDA growth a year", 0.02, 0.3, 0.01, "%"], eoAct: ["What actually happens: EBITDA growth", -0.1, 0.35, 0.01, "%"], eoCap: ["Earn-out cap above target", 0, 1, 0.05, "%"], entry: ["Entry EV/EBITDA", 4, 25, 0.5, "x"], lev: ["Debt, × EBITDA", 0, 7.5, 0.25, "x"], g: ["EBITDA growth a year", -0.05, 0.25, 0.005, "%"], exit: ["Exit EV/EBITDA", 4, 25, 0.5, "x"], years: ["Holding period", 3, 7, 1, "y"], rate: ["Cost of debt", 0.03, 0.12, 0.0025, "%"], conv: ["Cash conversion of EBITDA", 0.2, 0.8, 0.01, "%"], hurdle: ["Target IRR", 0.12, 0.3, 0.01, "%"] };
    Lab({
      root: "lab-company", file: `company-${S.co}`, fm, V, V0, title: `What should we pay for ${esc(S.co)}, and how?`, sub: "QoE · price · earn-out · LBO",
      inputs,
      tools: [
        { id: "qoe", name: "QoE & price", icon: "🧾", keys: ["mult", "nd", "peg", "leak"], desc: "Turn reported EBITDA into the price on the cheque. Tick or untick each quality-of-earnings adjustment and see what it does to the price.",
          calc: (v) => { const pr = price(v), steps = [["Reported EBITDA", rep, "t"], ...qoe.map((q, i) => [q.item, v["q" + i] ? +q.amount_m : 0]), ["Adjusted EBITDA", pr.e, "t"]];
            return kpis([["Adjusted EBITDA", fm(pr.e), `${P(pr.e / rep - 1)} vs reported`], ["Enterprise value", fm(pr.ev0), x(v.mult) + " adjusted EBITDA"], ["Equity price", fm(pr.eq), "what the seller receives", "pos"], ["Price impact of QoE", fm((pr.e - rep) * v.mult), "adjustments × multiple"]])
              + explain(`Every ${fm(1)} of EBITDA moves the price by ${fm(v.mult)} at ${x(v.mult)}. That is why each adjustment is worth arguing about: the QoE here moves the price by <b>${fm((pr.e - rep) * v.mult)}</b>. Net debt, the working-capital peg and any leakage then bridge enterprise value to the cheque.`)
              + `<div class="qoelist">${qoe.map((q, i) => `<label><input type="checkbox" data-q="${i}" ${v["q" + i] ? "checked" : ""}><span>${esc(q.item)}</span><em class="tag">${esc(q.type || "")}</em><b style="color:${q.amount_m >= 0 ? "#14946a" : "#c2412a"}">${q.amount_m >= 0 ? "+" : ""}${fm(+q.amount_m)}</b></label>`).join("") || "<p class='labx'>No adjustments were identified.</p>"}</div>`
              + bars(steps.map((s) => ({ label: s[0], v: s[1], color: s[2] ? "#0b1f3b" : s[1] >= 0 ? "#1f6f54" : "#c2413b" })), { fmt: fm })
              + (methods.length ? `<p class="labd" style="margin-top:14px"><b>Football field</b>: valuation team ranges vs your price</p>${ff(methods, pr.ev0, fm)}` : ""); } },
        { id: "eo", name: "Earn-out designer", icon: "🎯", keys: ["up", "eoT", "eoAct", "eoCap"], desc: "Bridge a price gap: pay part upfront and the rest only if the business delivers. Move 'what actually happens' to see who wins.",
          calc: (v) => { const r = eo(v), pts = [-0.1, 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].map((gg) => eo({ ...v, eoAct: gg }).eff);
            return kpis([["Headline price", fm(r.p0)], ["Upfront", fm(r.upfront), pct(v.up, 0) + " of headline"], ["Earn-out paid", fm(r.pay), `of ${fm(r.pot)} at risk`], ["Total actually paid", fm(r.eff), P(r.eff / r.p0 - 1) + " vs headline", r.eff <= r.p0 ? "pos" : "neg"]])
              + explain(`The seller gets ${fm(r.upfront)} at closing. The remaining ${fm(r.pot)} is paid in proportion to EBITDA growth against a ${pct(v.eoT, 0)} target, capped at ${pct(1 + v.eoCap, 0)} of the pot. If growth comes in at ${pct(v.eoAct, 0)}, the buyer pays <b>${fm(r.eff)}</b> in total: risk the seller's forecast carries, not the buyer.`)
              + line([{ label: "Total paid", pts, color: "#2f5d8c" }, { label: "Headline price", pts: pts.map(() => r.p0), color: "#b87333" }], ["−10%", "0%", "5%", "10%", "15%", "20%", "25%", "30%", "35%"], { fmt: fm, aria: "earn-out payout curve", lo: Math.min(...pts) * 0.9 }); } },
        { id: "lbo", name: "LBO returns", icon: "🏦", keys: ["entry", "lev", "g", "exit", "years", "rate", "conv", "hurdle"], desc: "Could a sponsor make money here? Debt, growth, cash conversion and the exit multiple drive the IRR.",
          calc: (v) => { const e0 = adj(v), r = lbo(v, e0), mx = maxEntry(v, e0, v.hurdle), att = r.eqN - r.eq0;
            const fromG = (r.eN - e0) * v.entry, fromM = r.eN * (v.exit - v.entry), fromD = v.lev * e0 - r.debtN;
            return kpis([["IRR", pct(r.irr), r.irr >= v.hurdle ? "clears the hurdle" : "below the hurdle", r.irr >= v.hurdle ? "pos" : "neg"], ["Money multiple", x(r.moic, 2)], ["Equity in", fm(r.eq0)], ["Max entry multiple", mx ? x(mx) : "n/a", `for ${pct(v.hurdle, 0)} IRR`]])
              + explain(`Value creation splits three ways: EBITDA growth, the change in multiple, and debt paid down with cash flow. Here, ${fm(att)} of equity gain comes from <b>${fm(fromG)}</b> of growth, ${fm(fromM)} of multiple change and ${fm(fromD)} of deleveraging. Returns that rely on multiple expansion are the fragile kind.`)
              + bars([{ label: "EBITDA growth", v: fromG, color: "#1f6f54" }, { label: "Multiple change", v: fromM, color: fromM >= 0 ? "#123a63" : "#c2413b" }, { label: "Debt paydown", v: fromD, color: "#b87333" }], { fmt: fm })
              + line([{ label: "Equity value", pts: r.path.map((z) => z.eq), color: "#2f5d8c" }, { label: "Net debt", pts: r.path.map((z) => z.debt), color: "#c2413b" }], r.path.map((z) => "Y" + z.y), { fmt: fm }); } },
      ],
      click: (e, v, out) => { const c = e.target.closest("[data-q]"); if (c) { v["q" + c.dataset.q] = c.checked ? 1 : 0; out(); } },
      summary: (v) => { const pr = price(v), r = lbo(v, pr.e), o = eo(v), ic = S.ic || {}, flags = (ic.top_flags || []).slice(0, 3);
        return `<div class="sumgrid lsum">${kpis([["Committee verdict", esc(ic.verdict || "n/a"), ic.score != null ? "score " + ic.score + "/100" : "", /do not/i.test(ic.verdict) ? "neg" : /condition/i.test(ic.verdict) ? "" : "pos"], ["Equity price", fm(pr.eq), x(v.mult) + " adjusted EBITDA"], ["QoE impact", fm((pr.e - rep) * v.mult), "on the price"], ["Sponsor IRR", pct(r.irr), x(r.moic, 2)], ["With earn-out", fm(o.eff), "if growth is " + pct(v.eoAct, 0)]])}</div>
          ${flags.length ? `<div class="labrank">${flags.map((t, i) => `<div><span>${i + 1}</span><b>Red flag</b><em>${esc(t)}</em></div>`).join("")}</div>` : ""}
          ${pitchBox(`On ${S.co}, reported EBITDA of ${fm(rep)} becomes ${fm(pr.e)} after quality-of-earnings adjustments, which moves the price by ${fm((pr.e - rep) * v.mult)} at ${x(v.mult)}. That gives an equity price of ${fm(pr.eq)} after net debt and working capital. The committee says "${ic.verdict || "n/a"}"${flags[0] ? `, with the main red flag being ${flags[0].toLowerCase()}` : ""}. To protect the buyer I would pay ${pct(v.up, 0)} upfront with an earn-out on ${pct(v.eoT, 0)} EBITDA growth; a sponsor paying ${x(v.entry)} with ${x(v.lev)} of debt would earn about ${pct(r.irr, 0)}.`)}`; },
      csv: (v) => { const pr = price(v), r = lbo(v, pr.e); return [["Adjusted EBITDA", pr.e], ["EV", pr.ev0], ["Equity price", pr.eq], ["IRR", r.irr], ["MOIC", r.moic]]; },
    });
  });
  function ff(methods, mine, fm) {
    const lo = Math.min(...methods.map((m) => m.lo), mine) * 0.9, hi = Math.max(...methods.map((m) => m.hi), mine) * 1.05, X = (v) => ((v - lo) / (hi - lo || 1)) * 100;
    return `<div class="ff">${methods.map((m, i) => `<div><span>${esc(m.name)}</span><div class="fftrack"><i style="left:${X(m.lo)}%;width:${Math.max(1, X(m.hi) - X(m.lo))}%;animation-delay:${i * 0.08}s"></i></div><em>${fm(m.lo)} – ${fm(m.hi)}</em></div>`).join("")}<div class="ffline" style="left:calc(150px + (100% - 290px) * ${X(mine) / 100})"><b>You: ${fm(mine)}</b></div></div>`;
  }

  /* =========================================================
     DESK 03 · STOCK: scenario EV, reverse DCF, position sizing
     ========================================================= */
  window.addEventListener("dd:stock-done", (ev) => {
    const S = ev.detail, k = S.k, q = S.q, sc = ((S.r || {}).scenarios) || {}, cur = q.currency || "", px = k.last;
    const peM = String((((S.r || {}).fundamentals || {}).metrics || {}).pe || "").match(/\d+(?:\.\d+)?/), peR = peM ? +peM[0] : null, pe0 = peR && peR >= 4 && peR <= 150 ? peR : 20;
    const t = (s, d) => num((sc[s] || {}).target) || px * d;
    const V0 = { pBull: num((sc.bull || {}).prob) ?? 0.25, pBase: num((sc.base || {}).prob) ?? 0.5, pBear: num((sc.bear || {}).prob) ?? 0.25, tBull: t("bull", 1.2), tBase: t("base", 1.03), tBear: t("bear", 0.82), pe: clamp(pe0, 3, 120), req: 0.09, tg: 0.025, yrs: 10, conv: 0.9, cons: 0.08, acct: 100000, risk: 0.01, stop: clamp(+(k.vol * Math.sqrt(21 / 252) * 1.5).toFixed(3), 0.03, 0.4), horizon: 10 };
    const V = { ...V0 }, f = (v) => money(cur, v, v < 100 ? 2 : 0);
    const scen = (v) => { const s = v.pBull + v.pBase + v.pBear || 1, pb = v.pBull / s, pm = v.pBase / s, pr = v.pBear / s, ep = pb * v.tBull + pm * v.tBase + pr * v.tBear, up = pb * Math.max(0, v.tBull - px) + pm * Math.max(0, v.tBase - px) + pr * Math.max(0, v.tBear - px), dn = pb * Math.max(0, px - v.tBull) + pm * Math.max(0, px - v.tBase) + pr * Math.max(0, px - v.tBear); return { pb, pm, pr, ep, er: ep / px - 1, ratio: dn ? up / dn : Infinity }; };
    const rdcf = (v) => { const e0 = px / v.pe, pv = (g) => { let s = 0, c = e0 * v.conv; for (let i = 1; i <= v.yrs; i++) { c *= 1 + g; s += c / Math.pow(1 + v.req, i); } return s + (c * (1 + v.tg)) / (v.req - v.tg) / Math.pow(1 + v.req, v.yrs); }; const g = v.req > v.tg + 0.005 ? bisect((gg) => pv(gg) - px, -0.4, 0.8) : null; const fair = pv(v.cons); return { g, e0, fair, path: Array.from({ length: v.yrs + 1 }, (_, i) => e0 * Math.pow(1 + (g || 0), i)), cpath: Array.from({ length: v.yrs + 1 }, (_, i) => e0 * Math.pow(1 + v.cons, i)) }; };
    const size = (v) => { const riskAmt = v.acct * v.risk, posVal = riskAmt / v.stop, sh = Math.floor(posVal / px), dvol = k.vol / Math.sqrt(252), var1 = sh * px * 1.645 * dvol, varH = var1 * Math.sqrt(v.horizon); return { riskAmt, posVal: sh * px, sh, w: (sh * px) / v.acct, var1, varH, stopPx: px * (1 - v.stop), bear: sh * Math.max(0, px - v.tBear) }; };
    Lab({
      root: "lab-stock", file: `stock-${q.symbol}`, fm: f, V, V0, title: `How do you trade ${esc(q.name)}?`, sub: "scenarios · reverse DCF · sizing",
      inputs: { pBull: ["Bull probability", 0, 1, 0.05, "%"], pBase: ["Base probability", 0, 1, 0.05, "%"], pBear: ["Bear probability", 0, 1, 0.05, "%"], tBull: ["Bull target", +(px * 0.9).toFixed(2), +(px * 2).toFixed(2), +(px / 200).toFixed(3), " " + cur], tBase: ["Base target", +(px * 0.6).toFixed(2), +(px * 1.5).toFixed(2), +(px / 200).toFixed(3), " " + cur], tBear: ["Bear target", +(px * 0.3).toFixed(2), +(px * 1.1).toFixed(2), +(px / 200).toFixed(3), " " + cur], pe: ["P/E today", 3, 120, 0.5, "x"], req: ["Your required return", 0.05, 0.15, 0.0025, "%"], tg: ["Long-run growth after year 10", 0, 0.04, 0.0025, "%"], yrs: ["Years of above-trend growth", 5, 15, 1, "y"], conv: ["Earnings turned into free cash", 0.4, 1.2, 0.05, "%"], cons: ["Your growth view", -0.05, 0.35, 0.005, "%"], acct: ["Portfolio size", 10000, 1000000, 10000, ""], risk: ["Risk per idea", 0.0025, 0.03, 0.0025, "%"], stop: ["Stop-loss distance", 0.02, 0.4, 0.005, "%"], horizon: ["VaR horizon, days", 1, 30, 1, "d"] },
      tools: [
        { id: "ev", name: "Scenario EV", icon: "🎲", keys: ["pBull", "pBase", "pBear", "tBull", "tBase", "tBear"], desc: "A trade is a bet on a distribution, not a target. Set your own probabilities and targets; the expected value and the asymmetry update.",
          calc: (v) => { const s = scen(v), lo = Math.min(v.tBear, px) * 0.9, hi = Math.max(v.tBull, px) * 1.05, X = (z) => 6 + ((z - lo) / (hi - lo)) * 88;
            return kpis([["Expected price", f(s.ep)], ["Expected return", P(s.er), "six months", s.er >= 0 ? "pos" : "neg"], ["Upside : downside", isFinite(s.ratio) ? s.ratio.toFixed(2) + " : 1" : "no downside", s.ratio >= 1.5 ? "asymmetric" : s.ratio < 1 ? "skewed down" : "balanced", s.ratio >= 1.5 ? "pos" : s.ratio < 1 ? "neg" : ""], ["Simulated P(up)", pct(k.mc.pUp, 0), "3,000 paths"]])
              + explain(`Weighting the cases ${pct(s.pb, 0)} / ${pct(s.pm, 0)} / ${pct(s.pr, 0)} gives an expected price of <b>${f(s.ep)}</b> against ${f(px)} today. For every unit you could lose you stand to make ${isFinite(s.ratio) ? s.ratio.toFixed(2) : "∞"}. Desks look for asymmetry above 1.5 before taking risk.`)
              + `<div class="scline"><div class="sctrack"></div>${[["Bear", v.tBear, s.pr, "#c2413b"], ["Base", v.tBase, s.pm, "#123a63"], ["Bull", v.tBull, s.pb, "#1f6f54"]].map(([l, z, p, c]) => `<div class="scdot" style="left:${X(z)}%;--s:${16 + p * 60}px;background:${c}"><b>${l} ${f(z)}</b><em>${pct(p, 0)}</em></div>`).join("")}<div class="scnow" style="left:${X(px)}%"><b>Today ${f(px)}</b></div><div class="scnow ev" style="left:${X(s.ep)}%"><b>EV ${f(s.ep)}</b></div></div>`; } },
        { id: "rdcf", name: "Reverse DCF", icon: "🔁", keys: ["pe", "req", "yrs", "tg", "conv", "cons"], desc: "Instead of forecasting, ask what the price already assumes. The model solves for the growth the market is paying for.",
          calc: (v) => { const r = rdcf(v), gap = r.g != null ? v.cons - r.g : null;
            return kpis([["Growth priced in", r.g != null ? pct(r.g) : "n/m", `a year for ${v.yrs} years`], ["Your growth view", pct(v.cons)], ["Value on your view", f(r.fair), P(r.fair / px - 1) + " vs today", r.fair >= px ? "pos" : "neg"], ["Earnings yield", pct(1 / v.pe), "today"]])
              + explain(`At ${x(v.pe)} earnings and a ${pct(v.req)} required return, ${f(px)} only makes sense if earnings grow about <b>${r.g != null ? pct(r.g) : "n/m"} a year</b> for ${v.yrs} years. ${gap == null ? "" : gap > 0.02 ? "Your view is above that, so the market looks too cautious." : gap < -0.02 ? "Your view is below that: the price needs more than you expect." : "Your view is close to it: the stock looks fairly priced on your numbers."}`)
              + line([{ label: "Earnings path priced in", pts: r.path, color: "#2f5d8c" }, { label: "Earnings path on your view", pts: r.cpath, color: "#1f6f54" }], r.path.map((_, i) => "Y" + i), { fmt: (z) => z.toFixed(2), aria: "implied earnings path" }); } },
        { id: "size", name: "Position sizing", icon: "⚖️", keys: ["acct", "risk", "stop", "horizon"], desc: "Size the idea by what you can lose, not by conviction. The stop and the stock's own volatility set the position.",
          calc: (v) => { const z = size(v), dvol = k.vol / Math.sqrt(252), tight = v.stop < dvol * 2;
            return kpis([["Shares", z.sh.toLocaleString("en-US")], ["Position", f(z.posVal), pct(z.w) + " of portfolio"], ["Stop price", f(z.stopPx), "−" + pct(v.stop)], [`${v.horizon}-day VaR 95%`, f(z.varH), "normal-market loss"]])
              + explain(`Risking ${pct(v.risk, 2)} of ${f(v.acct)} with a ${pct(v.stop)} stop allows ${z.sh.toLocaleString("en-US")} shares. The stock moves about ${pct(dvol)} on a normal day${tight ? ", so this stop is <b>inside normal noise</b> and is likely to be hit by chance" : ""}. If the bear case plays out without a stop, the position loses ${f(z.bear)}.`)
              + bars([{ label: "Planned loss at stop", v: v.acct * v.risk, color: "#b87333" }, { label: `${v.horizon}-day VaR 95%`, v: z.varH, color: "#123a63" }, { label: "Loss in the bear case", v: z.bear, color: "#c2413b" }], { fmt: f }); } },
      ],
      summary: (v) => { const s = scen(v), r = rdcf(v), z = size(v), vw = S.view || {};
        return `<div class="sumgrid lsum">${kpis([["Desk score", vw.total != null ? Math.round(vw.total) + "/100" : "n/a", esc(vw.label || "")], ["Expected 6-month return", P(s.er), "on your scenarios", s.er >= 0 ? "pos" : "neg"], ["Asymmetry", isFinite(s.ratio) ? s.ratio.toFixed(2) + " : 1" : "∞"], ["Growth priced in", r.g != null ? pct(r.g) : "n/m", "vs your " + pct(v.cons)], ["Position", pct(z.w) + " of book", z.sh.toLocaleString("en-US") + " shares"]])}</div>
          ${pitchBox(`${q.name} trades at ${f(px)}. The price assumes earnings grow about ${r.g != null ? pct(r.g, 0) : "n/m"} a year for ${v.yrs} years, against my view of ${pct(v.cons, 0)}. Over six months I weight bull, base and bear at ${pct(s.pb, 0)}, ${pct(s.pm, 0)} and ${pct(s.pr, 0)}, which gives an expected return of ${P(s.er)} and ${isFinite(s.ratio) ? s.ratio.toFixed(1) : "unlimited"}-to-1 upside to downside. With ${pct(k.vol, 0)} annual volatility I would size it at ${pct(z.w)} of the book with a stop at ${f(z.stopPx)}, so a wrong call costs ${pct(v.risk, 2)} of capital.`)}`; },
      csv: (v) => { const s = scen(v), r = rdcf(v), z = size(v); return [["Expected price", s.ep], ["Expected return", s.er], ["Implied growth", r.g], ["Shares", z.sh], ["VaR", z.varH]]; },
    });
  });

  /* =========================================================
     DESK 04 · CREDIT: deleveraging, covenant headroom, bond pricing
     ========================================================= */
  window.addEventListener("dd:credit-done", (ev) => {
    const S = ev.detail, F = S.f || {}, M = S.m || {}, cur = F.currency || "EUR", fm = mk(cur);
    const e0 = num(M.ebitda) || num(F.ebitda_m) || 100, debt0 = num(M.debt) || e0 * 4, cash0 = num(M.cash) || 0;
    const rate0 = clamp((num(M.interest) && debt0 ? M.interest / debt0 : 0.065), 0.02, 0.15), cpn0 = clamp((num(M.newRate) || rate0 * 100) / 100, 0.02, 0.15);
    const V0 = { g: 0.03, capex: clamp((num(F.capex_m) || e0 * 0.3) / e0, 0, 0.9), tax: clamp((num(F.tax_m) || e0 * 0.1) / e0, 0, 0.4), rate: +rate0.toFixed(4), sweep: 0.5, shock: 0, years: clamp(Math.round(num(S.tenor) || 5), 3, 8), covL: num((S.stress || {}).covLev) || Math.max(3, +((M.nlev || 4) * 1.3).toFixed(1)), covI: num((S.stress || {}).covIcr) || 2, cpn: +cpn0.toFixed(4), price: 100, rf: 0.025 };
    const V = { ...V0 };
    const proj = (v) => { let e = e0, d = debt0, c = cash0; const rows = []; for (let t = 1; t <= v.years; t++) { e *= (1 + v.g) * (t === 1 ? 1 + v.shock : 1); const int = d * v.rate, tax = e * v.tax, fcf = e - int - tax - e * v.capex, rep = Math.max(0, fcf * v.sweep); d = Math.max(0, d - rep); c += fcf - rep; const nd = d - Math.max(0, c); rows.push({ t, e, d, c, int, fcf, nlev: nd / e, icr: int ? e / int : 99, headL: 1 - (nd / v.covL) / e, headI: int ? 1 - (int * v.covI) / e : 1 }); } return rows; };
    const bond = (v) => { const n = Math.round(v.years), pv = (y) => { let s = 0; for (let t = 1; t <= n; t++) s += (v.cpn * 100) / Math.pow(1 + y, t); return s + 100 / Math.pow(1 + y, n); }; const y = bisect((yy) => pv(yy) - v.price, -0.05, 0.6); let mac = 0; for (let t = 1; t <= n; t++) mac += (t * ((t === n ? 100 : 0) + v.cpn * 100)) / Math.pow(1 + y, t); mac /= v.price; const md = mac / (1 + y); return { y, md, spread: y - v.rf, dv01: (md * v.price) / 10000, curve: [60, 70, 80, 90, 100, 110].map((p) => ({ p, y: bisect((yy) => pv(yy) - p, -0.05, 0.9) })) }; };
    Lab({
      root: "lab-credit", file: `credit-${F.name || S.co}`, fm, V, V0, title: `Can ${esc(F.name || S.co)} pay it back?`, sub: "deleveraging · covenants · bond pricing",
      inputs: { g: ["EBITDA growth a year", -0.15, 0.2, 0.005, "%"], shock: ["One-off EBITDA shock in year 1", -0.5, 0.1, 0.01, "%"], capex: ["Capex, % of EBITDA", 0, 0.9, 0.01, "%"], tax: ["Cash tax, % of EBITDA", 0, 0.4, 0.01, "%"], rate: ["Average cost of debt", 0.02, 0.15, 0.0025, "%"], sweep: ["Free cash used to repay debt", 0, 1, 0.05, "%"], years: ["Projection years", 3, 8, 1, "y"], covL: ["Leverage covenant (max net debt/EBITDA)", 1, 9, 0.25, "x"], covI: ["Interest cover covenant (min)", 1, 6, 0.25, "x"], cpn: ["Coupon", 0.01, 0.15, 0.0025, "%"], price: ["Bond price", 50, 115, 0.25, ""], rf: ["Government yield, same maturity", 0, 0.06, 0.0025, "%"] },
      tools: [
        { id: "dl", name: "Deleveraging model", icon: "📉", keys: ["g", "shock", "capex", "tax", "rate", "sweep", "years"], desc: "Follow the cash: EBITDA pays interest, tax and capex; what is left repays debt. Add a shock to see how fast leverage comes back down.",
          calc: (v) => { const R = proj(v), last = R.at(-1), y3 = R.find((r) => r.nlev <= 3);
            return kpis([["Leverage today", x(M.nlev ?? (debt0 - cash0) / e0)], [`Leverage in year ${v.years}`, lv(last.nlev), last.nlev < (M.nlev || 99) ? "deleveraging" : "re-leveraging", last.nlev < (M.nlev || 99) ? "pos" : "neg"], ["Debt left at maturity", fm(last.d), P(last.d / debt0 - 1) + " vs today"], ["Below 3.0x", (M.nlev ?? 9) <= 3 ? "already" : y3 ? "Year " + y3.t : "not reached", "investment-grade style"]])
              + explain(`Each year ${fm(R[0].e)} of EBITDA turns into ${fm(R[0].fcf)} of free cash after ${fm(R[0].int)} of interest, tax and capex. Using ${pct(v.sweep, 0)} of it to repay debt takes net leverage from ${lv(M.nlev ?? (debt0 - cash0) / e0)} to <b>${lv(last.nlev)}</b>. ${last.d > debt0 * 0.6 ? "Most of the debt is still there at maturity, so repayment depends on refinancing." : "The company can largely repay from its own cash flow."}`)
              + line([{ label: "Net debt / EBITDA", pts: R.map((r) => r.nlev), color: "#2f5d8c" }, { label: "Interest cover", pts: R.map((r) => Math.min(r.icr, 20)), color: "#1f6f54" }], R.map((r) => "Y" + r.t), { hline: v.covL, hlabel: `covenant ${x(v.covL)}`, fmt: (z) => z.toFixed(1) + "x" }); } },
        { id: "cov", name: "Covenant headroom", icon: "🧱", keys: ["covL", "covI", "shock", "g"], desc: "Headroom is how far EBITDA can fall before a covenant breaks. Lenders want at least 25–30%.",
          calc: (v) => { const R = proj(v), minL = Math.min(...R.map((r) => r.headL)), minI = Math.min(...R.map((r) => r.headI)), bad = R.find((r) => r.headL < 0 || r.headI < 0);
            return kpis([["Tightest leverage headroom", pct(minL, 0), "EBITDA could fall this much", minL >= 0.25 ? "pos" : "neg"], ["Tightest interest-cover headroom", pct(minI, 0), "", minI >= 0.25 ? "pos" : "neg"], ["First breach", bad ? "Year " + bad.t : "none", bad ? "renegotiate or cure" : "within the projection", bad ? "neg" : "pos"], ["Covenant set", `${x(v.covL)} / ${x(v.covI)}`, "leverage / cover"]])
              + explain(`With a ${x(v.covL)} leverage covenant and ${x(v.covI)} interest cover, EBITDA can fall <b>${pct(Math.min(minL, minI), 0)}</b> in the tightest year before a breach. ${Math.min(minL, minI) < 0.25 ? "That is thin: a normal downturn would trigger a waiver negotiation." : "That is a comfortable cushion for a normal downturn."}`)
              + bars(R.flatMap((r) => [{ label: `Y${r.t} leverage`, v: r.headL * 100, color: r.headL >= 0.25 ? "#1f6f54" : r.headL >= 0 ? "#b87333" : "#c2413b" }, { label: `Y${r.t} interest cover`, v: r.headI * 100, color: r.headI >= 0.25 ? "#123a63" : r.headI >= 0 ? "#b87333" : "#c2413b" }]), { fmt: (z) => z.toFixed(0) + "%" }); } },
        { id: "bond", name: "Bond pricing", icon: "💶", keys: ["cpn", "price", "years", "rf"], desc: "Price and yield move in opposite directions. Drag the price to see the yield, the credit spread and how sensitive the bond is.",
          calc: (v) => { const b = bond(v), sh = M.reqBps ? M.reqBps / 10000 : null;
            return kpis([["Yield to maturity", pct(b.y, 2)], ["Credit spread", Math.round(b.spread * 10000) + " bp", sh ? `model fair spread ${Math.round(sh * 10000)} bp` : "", sh ? (b.spread >= sh ? "pos" : "neg") : ""], ["Modified duration", b.md.toFixed(2)], ["DV01 per 100", b.dv01.toFixed(3), "price change per 1 bp"]])
              + explain(`At ${v.price.toFixed(2)} the ${pct(v.cpn, 2)} coupon bond yields <b>${pct(b.y, 2)}</b>, a spread of ${Math.round(b.spread * 10000)} bp over government debt. ${sh ? (b.spread >= sh ? "That spread pays more than the expected loss and capital cost in the shadow-rating model: investors are paid for the risk." : "That is below what the shadow-rating model says the risk needs: the bond looks expensive.") : ""} A 1% rise in yields would cut the price by about ${(b.md).toFixed(1)}%.`)
              + line([{ label: "Yield at each price", pts: b.curve.map((c) => c.y * 100), color: "#2f5d8c" }], b.curve.map((c) => String(c.p)), { fmt: (z) => z.toFixed(1) + "%", aria: "price-yield curve", hline: b.y * 100, hlabel: "you" }); } },
      ],
      summary: (v) => { const R = proj(v), last = R.at(-1), b = bond(v), minH = Math.min(...R.map((r) => Math.min(r.headL, r.headI))), c = S.c || {};
        return `<div class="sumgrid lsum">${kpis([["Committee decision", esc(c.decision || c.verdict || "n/a"), "", /decline|reject/i.test(c.decision || c.verdict) ? "neg" : "pos"], ["Shadow rating", esc((M.rating || {}).label || M.rating || "n/a")], [`Leverage in Y${v.years}`, lv(last.nlev), "from " + lv(M.nlev)], ["Min. covenant headroom", pct(minH, 0), "", minH >= 0.25 ? "pos" : "neg"], ["Bond yield / spread", pct(b.y, 2), Math.round(b.spread * 10000) + " bp"]])}</div>
          ${pitchBox(`${F.name || S.co} carries ${fm(debt0)} of debt on ${fm(e0)} of EBITDA, ${lv(M.nlev)} net leverage. On ${pct(v.g, 0)} EBITDA growth${v.shock ? ` and a ${pct(v.shock, 0)} first-year shock` : ""}, using ${pct(v.sweep, 0)} of free cash to repay debt takes leverage to ${lv(last.nlev)} by year ${v.years}, with ${fm(last.d)} still to refinance. The tightest covenant headroom is ${pct(minH, 0)}${minH < 0.25 ? ", which is too thin" : ""}. At ${v.price.toFixed(1)} a ${pct(v.cpn, 2)} bond yields ${pct(b.y, 2)}, ${Math.round(b.spread * 10000)} bp over government debt.`)}`; },
      csv: (v) => proj(v).map((r) => [`Y${r.t}`, `EBITDA ${r.e.toFixed(0)}`, `Debt ${r.d.toFixed(0)}`, `Lev ${r.nlev.toFixed(2)}`, `ICR ${r.icr.toFixed(2)}`]),
    });
  });
})();

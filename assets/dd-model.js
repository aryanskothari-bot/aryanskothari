/* Interactive model desk: a live five-year operating model and DCF.
   The agent supplies three years of history and starting assumptions; everything else is computed here
   and recalculated on every slider move. Each section explains itself with its own animated visual. */
(function () {
  const { ask, esc, safeUrl, toast, download, copy } = App;
  const $ = (id) => document.getElementById(id);
  const ST = [["data", "Financials agent", "📥"], ["gaps", "Gap check", "🧩"], ["model", "Model build", "🧮"], ["story", "Tour and summary", "🎬"]];
  let S = null, busy = false, first = true;
  DD.board("mBoard", ST, -1, 0);
  $("mForm").onsubmit = (e) => { e.preventDefault(); run(); };
  document.querySelectorAll("[data-mx]").forEach((b) => (b.onclick = () => { $("mCo").value = b.dataset.mx; run(); }));

  const n = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 1. data: agent + gap fill + labelled fallbacks ---------- */
  async function run() {
    if (busy) return;
    const co = $("mCo").value.trim(); if (!co) { $("mCo").focus(); toast("Type a company first"); return; }
    busy = true; $("mRun").disabled = true; $("mMsg").innerHTML = ""; $("mLog").innerHTML = "";
    S = { co, sources: [] };
    $("mOut").innerHTML = '<div class="card pad"><div class="sk" style="height:160px"></div><div class="sk" style="height:320px;margin-top:14px"></div></div>';
    document.getElementById("m-app").scrollIntoView({ behavior: "smooth" });
    DD.pulse("model");
    try {
      DD.board("mBoard", ST, 0, 0); DD.logTo("mLog", `Financials agent: reading ${co}'s last three annual reports and guidance`);
      const r = await ask(`You are a sell-side equity analyst setting up a DCF model for "${co}". From the live web results, give the last three fiscal years of revenue and EBITDA, the balance-sheet items and sensible starting assumptions. Millions of the reporting currency; percentages as numbers. If something is not public, estimate it and list the field in "estimated".
Return ONLY JSON: {"found":true (false if no real company),"name":"","ticker":"Yahoo Finance symbol of the primary home listing, e.g. AIR.PA, MC.PA, SPOT, SU.PA","currency":"EUR|USD|GBP…","years":["FY2023","FY2024","FY2025"],"revenue_m":[n,n,n],"ebitda_m":[n,n,n],"da_pct":n (D&A % of revenue),"capex_pct":n,"nwc_pct":n (net working capital as % of revenue change),"tax_pct":n,"net_debt_m":n (negative if net cash),"shares_m":n (diluted shares, millions),"price":n (latest share price in the reporting currency, 0 if private),"market_cap_m":n (market cap, millions, reporting currency, 0 if private),"beta":n,"risk_free_pct":n,"cost_of_debt_pct":n,"growth_next_pct":n (guidance or consensus for next year),"growth_y5_pct":n,"margin_target_pct":n (EBITDA margin you expect in year 5),"terminal_growth_pct":n,"exit_multiple":n (sector EV/EBITDA),"drivers":["3 key value drivers, max 12 words"],"estimated":[],"summary":"max 30 words"}`, `${co} annual results revenue EBITDA capex guidance shares outstanding share price`);
      const d = r.data; addSrc(r.sources);
      if (d.found === false) throw Object.assign(new Error(`We could not identify a company called "${co}". Check the spelling or add the country.`), { stop: true });
      S.d = d;
      DD.board("mBoard", ST, 1, 1); await fill(co);
      DD.board("mBoard", ST, 2, 2); DD.logTo("mLog", "Model build: projecting five years, discounting cash flows, sensitivities and the tornado");
      base(); first = true; render();
      DD.board("mBoard", ST, 3, 3); DD.logTo("mLog", "Tour ready: use the step bar to walk through the model, or drag any assumption");
      DD.board("mBoard", ST, -1, 4); window.dispatchEvent(new CustomEvent("dd:model-done", { detail: S }));
    } catch (e) {
      DD.board("mBoard", ST, -1, 0); DD.errTo("mMsg", e.message || "Something went wrong.", e.stop ? null : run);
      if (!S.a) $("mOut").innerHTML = "";
    }
    busy = false; $("mRun").disabled = false; DD.pulse("done");
  }
  const addSrc = (s) => s.forEach((x) => { if (safeUrl(x.url) && !S.sources.find((y) => y.url === x.url)) S.sources.push(x); });

  async function fill(co) {
    const d = S.d; d.estimated = d.estimated || [];
    const arr = (k) => Array.isArray(d[k]) && d[k].length >= 2 && d[k].every((v) => n(v) != null && n(v) > 0);
    const gap = [];
    if (!arr("revenue_m")) gap.push("revenue_m"); if (!arr("ebitda_m")) gap.push("ebitda_m");
    ["shares_m", "net_debt_m", "capex_pct", "da_pct", "tax_pct", "beta"].forEach((k) => { if (n(d[k]) == null) gap.push(k); });
    if (gap.length) {
      DD.logTo("mLog", `Gap check: ${gap.length} items missing (${gap.join(", ")}), running a targeted search`);
      try {
        const g = await ask(`Complete the model inputs for "${d.name || co}" (currency ${d.currency || "EUR"}). Find ONLY: ${gap.join(", ")}. revenue_m and ebitda_m are arrays for the years ${JSON.stringify(d.years || ["FY2023", "FY2024", "FY2025"])}. Percentages as numbers; millions. If not public, estimate from size and sector and list in "estimated". Return ONLY JSON with those keys plus "estimated":[]`, `${d.name || co} revenue EBITDA net debt shares outstanding capex annual report`);
        gap.forEach((k) => { if (g.data[k] != null) d[k] = g.data[k]; });
        d.estimated.push(...(g.data.estimated || [])); addSrc(g.sources);
      } catch (e) {}
    } else DD.logTo("mLog", "Gap check: every input found");
    // last resort: transparent rules of thumb
    const est = (k, v) => { if (n(d[k]) == null) { d[k] = v; d.estimated.push(k + " (rule of thumb)"); } };
    if (!arr("revenue_m")) throw new Error("Could not find revenue for this company. Try a company with public accounts.");
    if (!arr("ebitda_m")) { d.ebitda_m = d.revenue_m.map((v) => Math.round(v * 0.15)); d.estimated.push("EBITDA history (15% margin rule of thumb)"); }
    const L = d.revenue_m.length - 1, rev = +d.revenue_m[L], m0 = (+d.ebitda_m[L] / rev) * 100;
    est("da_pct", 4); est("capex_pct", 4.5); est("nwc_pct", 10); est("tax_pct", 25); est("net_debt_m", 0); est("beta", 1);
    est("risk_free_pct", /USD/.test(d.currency) ? 4.2 : /GBP/.test(d.currency) ? 4.3 : 2.8); est("cost_of_debt_pct", 4.5);
    est("growth_next_pct", ((+d.revenue_m[L] / +d.revenue_m[L - 1]) - 1) * 100); est("growth_y5_pct", 3); est("margin_target_pct", m0);
    est("terminal_growth_pct", 2); est("exit_multiple", 10); est("shares_m", 0); est("price", 0);
    // live market price beats whatever the search snippet said
    if (d.ticker) {
      try {
        const q = await App.quote(String(d.ticker).trim());
        let qp = +q.price, qc = String(q.currency || "");
        if (qc === "GBp" || qc === "GBX") { qp /= 100; qc = "GBP"; }
        const R = App.RATES, rc = d.currency;
        if (qp > 0 && qc === rc) {
          d.price = qp; d.liveQuote = true;
          d.estimated = d.estimated.filter((x) => !/^price/.test(x));
          DD.logTo("mLog", `Market data: live price ${qc} ${qp.toFixed(2)}`);
        }
      if (!d.liveQuote) DD.logTo("mLog", "Market data: listing trades in another currency, using the reported price");
      } catch (e) { DD.logTo("mLog", "Market data: live quote unavailable, using the reported price"); }
    }
    // shares sanity check against market cap (search results often mix units)
    const mc = n(d.market_cap_m), pr = +d.price, sh = +d.shares_m;
    if (mc > 0 && pr > 0 && (sh <= 0 || Math.abs(Math.log((sh * pr) / mc)) > Math.log(2.5))) {
      d.shares_m = mc / pr; DD.logTo("mLog", `Gap check: share count reconciled to market cap (${Math.round(d.shares_m)}m shares)`);
    }
    d.estimated = [...new Set(d.estimated)];
    if (d.estimated.length) DD.logTo("mLog", `Gap check: ${d.estimated.length} inputs estimated, flagged in the model`);
  }

  /* ---------- 2. assumptions and the model engine ---------- */
  function base() {
    const d = S.d, L = d.revenue_m.length - 1, rev0 = +d.revenue_m[L], m0 = (+d.ebitda_m[L] / rev0) * 100;
    const rf = clamp(+d.risk_free_pct, 1.5, 5), beta = clamp(+d.beta, 0.6, 1.8), ke = rf + beta * 5, kd = (+d.cost_of_debt_pct) * (1 - (+d.tax_pct) / 100);
    const mcap = (+d.price || 0) * (+d.shares_m || 0), nd = Math.max(0, +d.net_debt_m), wd = mcap > 0 ? nd / (nd + mcap) : 0.25;
    const wacc = clamp(ke * (1 - wd) + kd * wd, 6, 9.5);
    S.a0 = {
      g1: clamp(+d.growth_next_pct, -20, 60), g5: clamp(+d.growth_y5_pct, -5, 30), margin: clamp(+d.margin_target_pct, -10, 70),
      capex: clamp(+d.capex_pct, 0, 30), da: clamp(+d.da_pct, 0, 30), nwc: clamp(+d.nwc_pct, -20, 40), tax: clamp(+d.tax_pct, 0, 40),
      wacc: +wacc.toFixed(1), tg: clamp(+d.terminal_growth_pct, 0, 4), mult: clamp(+d.exit_multiple, 3, 40), method: "blend",
    };
    S.a0.tg = Math.min(S.a0.tg, S.a0.wacc - 1.5);
    S.a = { ...S.a0 }; S.wacc = { rf, beta, ke, kd, wd };
    S.hist = { years: d.years || ["Y-2", "Y-1", "Y0"], rev: d.revenue_m.map(Number), ebitda: d.ebitda_m.map(Number), m0 };
  }

  function compute(a) {
    const d = S.d, h = S.hist, rev0 = h.rev.at(-1), m0 = h.m0, Y = 5, out = [];
    let rev = rev0;
    const y0 = parseInt(String(h.years.at(-1)).replace(/\D/g, "").slice(-4)) || new Date().getFullYear() - 1;
    for (let t = 1; t <= Y; t++) {
      const g = a.g1 + ((a.g5 - a.g1) * (t - 1)) / (Y - 1), prev = rev; rev = rev * (1 + g / 100);
      const m = m0 + ((a.margin - m0) * t) / Y, ebitda = (rev * m) / 100, da = (rev * a.da) / 100, ebit = ebitda - da;
      const tax = Math.max(0, (ebit * a.tax) / 100), nopat = ebit - tax, capex = (rev * a.capex) / 100, dnwc = ((rev - prev) * a.nwc) / 100;
      const fcf = nopat + da - capex - dnwc, df = 1 / Math.pow(1 + a.wacc / 100, t);
      out.push({ year: "FY" + (y0 + t), t, g, rev, m, ebitda, da, ebit, tax, nopat, capex, dnwc, fcf, df, pv: fcf * df });
    }
    const last = out.at(-1), dfN = last.df;
    const tvG = a.wacc > a.tg ? (last.fcf * (1 + a.tg / 100)) / ((a.wacc - a.tg) / 100) : NaN, tvX = last.ebitda * a.mult;
    const tv = a.method === "gordon" ? tvG : a.method === "exit" ? tvX : (isFinite(tvG) ? (tvG + tvX) / 2 : tvX);
    const pvFcf = out.reduce((s, r) => s + r.pv, 0), pvTv = tv * dfN, ev = pvFcf + pvTv, eq = ev - (+d.net_debt_m || 0);
    const sh = +d.shares_m || 0, vps = sh > 0 ? eq / sh : null, px = +d.price || 0, up = vps != null && px > 0 ? vps / px - 1 : null;
    return { rows: out, tvG, tvX, tv, pvFcf, pvTv, ev, eq, vps, px, up, impMult: isFinite(tvG) ? tvG / last.ebitda : null, impG: ((tvX * (a.wacc / 100) - last.fcf) / (tvX + last.fcf)) * 100 };
  }
  const val = (a) => { const r = compute(a); return r.vps ?? r.eq; };

  /* ---------- 3. formatting + small chart helpers ---------- */
  const sym = () => ({ EUR: "€", USD: "$", GBP: "£", INR: "₹", CHF: "CHF ", SEK: "SEK ", DKK: "DKK ", JPY: "¥" }[S.d.currency] || (S.d.currency || "") + " ");
  const mm = (v) => (v == null || !isFinite(v) ? "n/a" : (v < 0 ? "−" : "") + sym() + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(1) + "bn" : Math.round(Math.abs(v)) + "m"));
  const px = (v) => (v == null || !isFinite(v) ? "n/a" : sym() + v.toLocaleString("en-US", { maximumFractionDigits: v < 100 ? 2 : 0 }));
  const pc = (v, d = 1) => (v == null || !isFinite(v) ? "n/a" : (v > 0 ? "+" : "") + v.toFixed(d) + "%");
  const lc = (t) => t.replace(/^[A-Z][a-z]/, (m) => m.toLowerCase());
  const exp = (step, title, text) => `<div class="mexp"><span class="mstep">${step}</span><div><b>${title}</b><p>${text}</p></div></div>`;

  function barsSvg(R) {
    const h = S.hist, all = [...h.rev.map((v, i) => ({ y: h.years[i], v, m: (h.ebitda[i] / v) * 100, f: false })), ...R.rows.map((r) => ({ y: r.year, v: r.rev, m: r.m, f: true }))];
    const W = 620, H = 260, mx = Math.max(...all.map((x) => x.v)) * 1.12, bw = (W - 60) / all.length - 12, mMax = Math.max(5, ...all.map((x) => x.m)) * 1.3, mMin = Math.min(0, ...all.map((x) => x.m));
    const X = (i) => 40 + i * ((W - 60) / all.length), Yv = (v) => H - 34 - (v / mx) * (H - 70), Ym = (m) => H - 34 - ((m - mMin) / (mMax - mMin)) * (H - 70);
    const line = all.map((x, i) => `${i ? "L" : "M"}${X(i) + bw / 2} ${Ym(x.m)}`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="wf mchart" role="img" aria-label="Revenue and EBITDA margin">${all.map((x, i) => `<rect x="${X(i)}" y="${Yv(x.v)}" width="${bw}" height="${H - 34 - Yv(x.v)}" rx="6" fill="${x.f ? "url(#fg)" : "#c9d6e5"}" style="animation-delay:${i * 0.07}s"/><text x="${X(i) + bw / 2}" y="${Yv(x.v) - 6}" text-anchor="middle" font-weight="600">${mm(x.v)}</text><text x="${X(i) + bw / 2}" y="${H - 14}" text-anchor="middle">${esc(x.y)}</text>`).join("")}<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#123a63"/><stop offset="1" stop-color="#2f5d8c"/></linearGradient></defs><path class="drawline" d="${line}" fill="none" stroke="#b87333" stroke-width="3" stroke-linecap="round"/>${all.map((x, i) => `<circle cx="${X(i) + bw / 2}" cy="${Ym(x.m)}" r="4" fill="#fff" stroke="#b87333" stroke-width="2"/>`).join("")}<line x1="${X(h.rev.length) - 6}" x2="${X(h.rev.length) - 6}" y1="20" y2="${H - 30}" stroke="#0b1f3b" stroke-dasharray="4 4" opacity=".4"/><text x="${X(h.rev.length) - 2}" y="28" font-weight="600">forecast →</text></svg><div class="legend2"><span><i style="background:#c9d6e5"></i>Revenue, reported</span><span><i style="background:#2f5d8c"></i>Revenue, forecast</span><span><i style="background:#b87333"></i>EBITDA margin</span></div>`;
  }

  function bridgeSvg(r) {
    const steps = [["EBITDA", r.ebitda, "t"], ["Tax", -r.tax], ["Capex", -r.capex], ["Working capital", -r.dnwc], ["Free cash flow", r.fcf, "t"]];
    const W = 620, H = 240, bw = 92, vals = []; let run = 0;
    steps.forEach((s) => { if (s[2]) { vals.push(0, s[1]); run = s[1]; } else { vals.push(run, run + s[1]); run += s[1]; } });
    const lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.12, Y = (v) => H - 36 - ((v - lo) / (hi - lo || 1)) * (H - 70);
    let cur = 0;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="wf" role="img" aria-label="Cash flow bridge">${steps.map((s, i) => { const x = 20 + i * (bw + 28); let a, b, col; if (s[2]) { a = 0; b = s[1]; cur = s[1]; col = i ? "#0b1f3b" : "#123a63"; } else { a = cur; b = cur + s[1]; cur = b; col = s[1] >= 0 ? "#1f6f54" : "#c2413b"; } const top = Y(Math.max(a, b)), hg = Math.max(2, Math.abs(Y(a) - Y(b))); return `<rect x="${x}" y="${top}" width="${bw}" height="${hg}" rx="6" fill="${col}" style="animation-delay:${i * 0.12}s"/><text x="${x + bw / 2}" y="${top - 6}" text-anchor="middle" font-weight="600">${s[2] ? mm(s[1]) : (s[1] < 0 ? "−" : "+") + mm(Math.abs(s[1])).replace(/^−/, "")}</text><text x="${x + bw / 2}" y="${H - 14}" text-anchor="middle">${s[0]}</text>`; }).join("")}</svg>`;
  }

  function discountSvg(R) {
    const W = 620, H = 230, mx = Math.max(...R.rows.map((r) => Math.abs(r.fcf))) * 1.15 || 1, bw = 44;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="wf" role="img" aria-label="Discounting future cash flows">${R.rows.map((r, i) => { const x = 40 + i * 116, hf = (Math.max(0, r.fcf) / mx) * (H - 80), hp = (Math.max(0, r.pv) / mx) * (H - 80); return `<rect x="${x}" y="${H - 40 - hf}" width="${bw}" height="${hf}" rx="5" fill="#dce3ec"/><rect x="${x + 18}" y="${H - 40 - hp}" width="${bw}" height="${hp}" rx="5" fill="#2f5d8c" class="shrink" style="animation-delay:${0.3 + i * 0.12}s"/><text x="${x + 31}" y="${H - 46 - hf}" text-anchor="middle" font-weight="600">${mm(r.pv)}</text><text x="${x + 31}" y="${H - 22}" text-anchor="middle">${r.year}</text><text x="${x + 31}" y="${H - 8}" text-anchor="middle" fill="#6b7a90">×${r.df.toFixed(2)}</text>`; }).join("")}</svg><div class="legend2"><span><i style="background:#dce3ec"></i>Cash flow in that year</span><span><i style="background:#2f5d8c"></i>Worth today (present value)</span></div>`;
  }

  function donut(R) {
    const share = R.ev > 0 ? clamp(R.pvTv / R.ev, 0, 1) : 0, C = 2 * Math.PI * 70;
    return `<svg viewBox="0 0 200 200" width="190" role="img" aria-label="Share of value from terminal value"><circle cx="100" cy="100" r="70" fill="none" stroke="#dce3ec" stroke-width="26"/><circle class="donut" cx="100" cy="100" r="70" fill="none" stroke="url(#dg)" stroke-width="26" stroke-dasharray="${C * share} ${C}" transform="rotate(-90 100 100)" style="--c:${C}"/><defs><linearGradient id="dg"><stop offset="0" stop-color="#123a63"/><stop offset="1" stop-color="#b87333"/></linearGradient></defs><text x="100" y="98" text-anchor="middle" font-size="30" font-family="Fraunces,serif" fill="#0b1f3b">${Math.round(share * 100)}%</text><text x="100" y="120" text-anchor="middle" font-size="11" fill="#6b7a90">from terminal value</text></svg>`;
  }

  function evBridge(R) {
    const d = S.d, nd = +d.net_debt_m || 0, steps = [["PV of 5 years", R.pvFcf, "a"], ["PV of terminal", R.pvTv, "a"], ["Enterprise value", R.ev, "t"], [nd >= 0 ? "Net debt" : "Net cash", -nd, "a"], ["Equity value", R.eq, "t"]];
    const W = 620, H = 230, bw = 92; let run = 0; const vals = [];
    steps.forEach((s) => { if (s[2] === "t") { vals.push(0, s[1]); run = s[1]; } else { vals.push(run, run + s[1]); run += s[1]; } });
    const lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.12, Y = (v) => H - 36 - ((v - lo) / (hi - lo || 1)) * (H - 70); let cur = 0;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="wf" role="img" aria-label="Enterprise to equity value">${steps.map((s, i) => { const x = 20 + i * (bw + 28); let a, b, col; if (s[2] === "t") { a = 0; b = s[1]; cur = s[1]; col = "#0b1f3b"; } else { a = cur; b = cur + s[1]; cur = b; col = s[1] >= 0 ? (i < 2 ? "#123a63" : "#1f6f54") : "#c2413b"; } const top = Y(Math.max(a, b)), hg = Math.max(2, Math.abs(Y(a) - Y(b))); return `<rect x="${x}" y="${top}" width="${bw}" height="${hg}" rx="6" fill="${col}" style="animation-delay:${i * 0.12}s"/><text x="${x + bw / 2}" y="${top - 6}" text-anchor="middle" font-weight="600">${mm(s[1])}</text><text x="${x + bw / 2}" y="${H - 14}" text-anchor="middle">${s[0]}</text>`; }).join("")}</svg>`;
  }

  function sens() {
    const a = S.a, ws = [-1, -0.5, 0, 0.5, 1].map((x) => +(a.wacc + x).toFixed(1)), gs = [-1, -0.5, 0, 0.5, 1].map((x) => +(a.tg + x).toFixed(1));
    const baseV = val(a), vals = ws.map((w) => gs.map((g) => (w > g + 0.5 ? val({ ...a, wacc: w, tg: g }) : null)));
    const flat = vals.flat().filter((v) => v != null), lo = Math.min(...flat), hi = Math.max(...flat);
    const col = (v) => { if (v == null) return "#eee"; const t = (v - lo) / (hi - lo || 1); return `rgba(${Math.round(255 - t * 208)},${Math.round(122 + t * 69)},${Math.round(89 + t * 54)},.75)`; };
    const f = S.d.shares_m > 0 ? px : mm;
    return `<table class="sens msens"><thead><tr><th>WACC ↓ · g →</th>${gs.map((g) => `<th>${g.toFixed(1)}%</th>`).join("")}</tr></thead><tbody>${ws.map((w, i) => `<tr><th>${w.toFixed(1)}%</th>${vals[i].map((v, j) => `<td class="${i === 2 && j === 2 ? "base" : ""}" style="background:${col(v)}" data-w="${w}" data-g="${gs[j]}" title="${v == null ? "" : pc(((v / baseV) - 1) * 100) + " vs base"}">${v == null ? "n/m" : f(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  const DRV = [["g1", "Next-year growth", 3, "pp"], ["g5", "Year-5 growth", 2, "pp"], ["margin", "Year-5 EBITDA margin", 2, "pp"], ["capex", "Capex % of revenue", 1, "pp"], ["nwc", "Working capital intensity", 5, "pp"], ["tax", "Tax rate", 3, "pp"], ["wacc", "WACC", 1, "pp"], ["tg", "Terminal growth", 0.5, "pp"], ["mult", "Exit multiple", 2, "x"]];
  function tornado() {
    const a = S.a, b0 = val(a);
    const rows = DRV.map(([k, label, dlt]) => { const lo = val({ ...a, [k]: a[k] - dlt }), hi = val({ ...a, [k]: a[k] + dlt }); return { label, dlt, k, lo: (lo / b0 - 1) * 100, hi: (hi / b0 - 1) * 100 }; }).filter((r) => isFinite(r.lo) && isFinite(r.hi)).sort((x, y) => Math.abs(y.hi - y.lo) - Math.abs(x.hi - x.lo));
    const mx = Math.max(...rows.map((r) => Math.max(Math.abs(r.lo), Math.abs(r.hi)))) || 1, W = 620, rowH = 30, H = rows.length * rowH + 30, C = 360, Wd = 220;
    return { rows, svg: `<svg viewBox="0 0 ${W} ${H}" width="100%" class="wf tornado" role="img" aria-label="What moves the value most"><line x1="${C}" x2="${C}" y1="6" y2="${H - 20}" stroke="#0b1f3b" opacity=".35"/>${rows.map((r, i) => { const y = 10 + i * rowH, l = Math.min(r.lo, r.hi), h = Math.max(r.lo, r.hi), x1 = C + (l / mx) * Wd, x2 = C + (h / mx) * Wd; return `<text x="0" y="${y + 15}" font-weight="600">${r.label} ±${r.dlt}${r.k === "mult" ? "x" : r.k === "tg" || r.k === "wacc" ? "pp" : "pp"}</text><rect x="${Math.min(x1, C)}" y="${y + 3}" width="${Math.abs(C - Math.min(x1, C))}" height="18" rx="4" fill="#c2413b" class="tbar" style="animation-delay:${i * 0.06}s"/><rect x="${C}" y="${y + 3}" width="${Math.max(0, x2 - C)}" height="18" rx="4" fill="#1f6f54" class="tbar" style="animation-delay:${i * 0.06}s"/><text x="${Math.min(x1, C) - 4}" y="${y + 16}" text-anchor="end" fill="#c2412a">${pc(l, 0)}</text><text x="${Math.max(x2, C) + 4}" y="${y + 16}" fill="#14946a">${pc(h, 0)}</text>`; }).join("")}<text x="${C}" y="${H - 4}" text-anchor="middle" fill="#6b7a90">change in value</text></svg>` };
  }

  /* ---------- 4. render ---------- */
  const SLIDERS = [["g1", "Revenue growth, next year", -20, 60, 0.5, "%"], ["g5", "Revenue growth, year 5", -5, 30, 0.5, "%"], ["margin", "EBITDA margin, year 5", -10, 70, 0.5, "%"], ["capex", "Capex, % of revenue", 0, 30, 0.25, "%"], ["nwc", "Working capital, % of extra revenue", -20, 40, 1, "%"], ["tax", "Tax rate", 0, 40, 0.5, "%"], ["wacc", "Discount rate (WACC)", 5, 15, 0.1, "%"], ["tg", "Terminal growth", 0, 4, 0.1, "%"], ["mult", "Exit EV/EBITDA", 3, 40, 0.5, "x"]];
  const TOUR = [["m-hist", "History and forecast"], ["m-bridge", "From EBITDA to cash"], ["m-table", "The five-year model"], ["m-disc", "Discounting"], ["m-tv", "Terminal value"], ["m-ev", "Enterprise to equity"], ["m-sens", "Sensitivity"], ["m-torn", "What moves value"], ["m-sum", "Summary"]];

  function render() {
    const d = S.d, a = S.a;
    const sliders = SLIDERS.map(([k, label, mn, mx, st, u]) => `<label class="msl"><span>${label}</span><b id="mv-${k}">${(+a[k]).toFixed(st < 1 ? 1 : 0)}${u}</b><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${a[k]}"${a[k] !== S.a0[k] ? ' class="moved"' : ""}></label>`).join("");
    $("mOut").innerHTML = `<div class="mgrid${first ? " anim" : ""}">
      <aside class="mside card pad"><p class="eyebrow"><b>Assumptions</b> · drag any of them</p>
        <div class="scenb" role="group" aria-label="Scenario"><button data-sc="bear">Bear</button><button data-sc="base" class="on">Base</button><button data-sc="bull">Bull</button></div>
        ${sliders}
        <label class="msl"><span>Terminal value method</span><select id="mMeth"><option value="blend"${a.method === "blend" ? " selected" : ""}>Average of both</option><option value="gordon"${a.method === "gordon" ? " selected" : ""}>Perpetual growth</option><option value="exit"${a.method === "exit" ? " selected" : ""}>Exit multiple</option></select></label>
        <button class="btn sm" id="mReset" type="button" style="margin-top:8px">Reset to the agent's assumptions</button>
        <p class="note">WACC start: ${S.wacc.rf.toFixed(1)}% risk-free + β ${S.wacc.beta.toFixed(2)} × 5% equity premium = ${S.wacc.ke.toFixed(1)}% cost of equity, blended with ${S.wacc.kd.toFixed(1)}% after-tax debt at ${Math.round(S.wacc.wd * 100)}% debt weight.</p>
      </aside>
      <div class="mmain">
        <nav class="mtour" aria-label="Guided tour">${TOUR.map((t, i) => `<button data-go="${t[0]}"><span>${i + 1}</span>${t[1]}</button>`).join("")}<button class="mplay" id="mPlay" type="button">▶ Play tour</button></nav>
        <div id="mLive"></div>
      </div></div>`;
    live();
    if (first) { DD.animate($("mOut")); first = false; setTimeout(() => $("mOut").querySelector(".mgrid").classList.remove("anim"), 2600); }
  }

  function live() {
    const d = S.d, a = S.a, R = compute(a), r1 = R.rows[0], T = tornado(), top = T.rows[0], f = d.shares_m > 0 ? px : mm;
    const est = (d.estimated || []).length ? `<p class="note">Estimated where not public: ${esc(d.estimated.join(", "))}.</p>` : "";
    const verdict = R.up == null ? null : R.up > 0.15 ? ["Undervalued", "green"] : R.up < -0.15 ? ["Overvalued", "red"] : ["Fairly valued", "amber"];
    const tvShare = R.ev > 0 ? R.pvTv / R.ev : 0;
    $("mLive").innerHTML = `
    <section class="card pad mcard" id="m-hist">${exp(1, "History and forecast", `Grey bars are what ${esc(d.name || S.co)} reported; violet bars are the forecast your growth sliders create. The gold line is EBITDA margin: it glides from today's ${S.hist.m0.toFixed(1)}% to your year-5 target of ${a.margin.toFixed(1)}%.`)}${barsSvg(R)}</section>
    <section class="card pad mcard" id="m-bridge">${exp(2, "From EBITDA to cash", `Profit is not cash. Year-1 EBITDA of ${mm(r1.ebitda)} loses tax, capex and the cash tied up in working capital as the business grows. What is left, ${mm(r1.fcf)}, is free cash flow: the money that pays lenders and shareholders.`)}${bridgeSvg(r1)}</section>
    <section class="card pad mcard" id="m-table">${exp(3, "The five-year model", "Each line follows from the assumptions on the left. Change one and the whole table recalculates.")}<div class="tbl"><table class="mtab"><thead><tr><th></th>${R.rows.map((r) => `<th>${r.year}</th>`).join("")}</tr></thead><tbody>${[["Revenue", "rev"], ["Growth", "g", 1], ["EBITDA", "ebitda"], ["EBITDA margin", "m", 1], ["D&A", "da"], ["EBIT", "ebit"], ["Tax", "tax"], ["Capex", "capex"], ["Change in working capital", "dnwc"], ["Free cash flow", "fcf"]].map(([lab, k, p]) => `<tr${k === "fcf" ? ' class="tot"' : ""}><td>${lab}</td>${R.rows.map((r) => `<td>${p ? r[k].toFixed(1) + "%" : mm(r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
    <section class="card pad mcard" id="m-disc">${exp(4, "Discounting", `Money later is worth less than money now. At a ${a.wacc.toFixed(1)}% WACC, one ${sym().trim()} received in ${R.rows.at(-1).year} is worth ${R.rows.at(-1).df.toFixed(2)} today. The violet bars shrink by exactly that factor; together they are worth ${mm(R.pvFcf)}.`)}${discountSvg(R)}</section>
    <section class="card pad mcard" id="m-tv">${exp(5, "Terminal value", `A company does not stop in year 5. Terminal value captures everything after: either cash flows growing ${a.tg.toFixed(1)}% a year forever (${mm(R.tvG)}), or a sale at ${a.mult.toFixed(1)}× EBITDA (${mm(R.tvX)}). ${tvShare > 0.75 ? "Most of the value sits here, so these two assumptions deserve the most scrutiny." : "The forecast years carry a healthy share of the value."}`)}<div class="mtv">${donut(R)}<div><div class="metric"><span>Perpetual growth</span><b>${mm(R.tvG)}</b><b>implies ${R.impMult ? R.impMult.toFixed(1) + "× EBITDA" : "n/m"}</b></div><div class="metric"><span>Exit multiple</span><b>${mm(R.tvX)}</b><b>implies ${isFinite(R.impG) ? R.impG.toFixed(1) + "% growth" : "n/m"}</b></div><div class="metric"><span>Used (${a.method === "blend" ? "average" : a.method === "gordon" ? "perpetual growth" : "exit multiple"})</span><b>${mm(R.tv)}</b><b>worth ${mm(R.pvTv)} today</b></div></div></div></section>
    <section class="card pad mcard" id="m-ev">${exp(6, "Enterprise to equity", `Adding the five years and the terminal value gives enterprise value: what the whole business is worth, ${mm(R.ev)}. ${(+d.net_debt_m || 0) >= 0 ? "Lenders are paid first, so net debt is subtracted" : "Its net cash belongs to shareholders, so it is added"} to reach equity value of ${mm(R.eq)}${d.shares_m > 0 ? `, or ${px(R.vps)} per share across ${Math.round(d.shares_m)}m shares` : ""}.`)}${evBridge(R)}</section>
    <section class="card pad mcard" id="m-sens">${exp(7, "Sensitivity", "Two assumptions drive most DCFs: the discount rate and terminal growth. Each cell revalues the company with that pair. Click any cell to load it into the model.")}${sens()}</section>
    <section class="card pad mcard" id="m-torn">${exp(8, "What moves value most", `Each assumption is pushed down and up by a realistic step. The longer the bar, the more the value depends on it. Here, <b>${top ? lc(top.label) : "n/a"}</b> matters most: that is the assumption to defend in an interview.`)}${T.svg}</section>
    <section class="card pad mcard msum" id="m-sum">
      <p class="eyebrow"><b>Interactive summary</b> · updates as you drag</p>
      <div class="sumgrid">
        <div class="sumhero"><small>${d.shares_m > 0 ? "Value per share" : "Equity value"}</small><b class="countup">${f(R.vps ?? R.eq)}</b>${R.up != null ? `<span class="vtag ${verdict[1]}">${verdict[0]} · ${pc(R.up * 100, 0)} vs ${px(R.px)}</span>` : `<span class="vtag">Enterprise value ${mm(R.ev)}</span>`}${R.up != null ? `<div class="pxbar"><i style="left:${clamp(50 + R.up * 100, 3, 97)}%"></i><span>today ${px(R.px)}</span></div>` : ""}</div>
        <div class="kpi"><small>Enterprise value</small><b>${mm(R.ev)}</b><em>${(R.ev / S.hist.ebitda.at(-1)).toFixed(1)}× last EBITDA</em></div>
        <div class="kpi"><small>From terminal value</small><b>${Math.round(tvShare * 100)}%</b><em>of enterprise value</em></div>
        <div class="kpi"><small>Revenue CAGR</small><b>${pc((Math.pow(R.rows.at(-1).rev / S.hist.rev.at(-1), 1 / 5) - 1) * 100)}</b><em>over five years</em></div>
        <div class="kpi"><small>Biggest lever</small><b style="font-size:15px">${top ? esc(top.label) : "n/a"}</b><em>${top ? pc(top.lo, 0) + " to " + pc(top.hi, 0) : ""}</em></div>
      </div>
      <div class="pitch"><div class="bar"><p class="eyebrow" style="margin:0">Your 30-second pitch</p><span class="sp"></span><button class="btn sm" id="mCopy">Copy</button><button class="btn sm" id="mCsv">Download model (CSV)</button></div><p id="mPitch">${esc(pitch(R, top, tvShare, verdict))}</p></div>
      ${(d.drivers || []).length ? `<div class="k">Key value drivers named by the agent</div><ul style="margin:0;padding-left:18px;font-size:13.5px">${d.drivers.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${est}
      ${S.sources.length ? `<div class="srcs" style="columns:2 260px;column-gap:24px;margin-top:12px">${S.sources.slice(0, 8).map((s) => `<a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(String(s.title).slice(0, 70))}</a>`).join("")}</div>` : ""}
      <p class="note">A model is only as good as its assumptions. Nothing here is investment advice.</p>
    </section>`;
    S.R = R; S.top = top;
  }

  function pitch(R, top, tvShare, verdict) {
    const d = S.d, a = S.a;
    return `I modelled ${d.name || S.co} over five years: revenue growing from ${mm(S.hist.rev.at(-1))} to ${mm(R.rows.at(-1).rev)}, with EBITDA margin moving from ${S.hist.m0.toFixed(1)}% to ${a.margin.toFixed(1)}%. Discounting free cash flow at ${a.wacc.toFixed(1)}% gives an enterprise value of ${mm(R.ev)} and ${d.shares_m > 0 ? px(R.vps) + " per share" : mm(R.eq) + " of equity value"}${R.up != null ? `, ${pc(R.up * 100, 0)} against today's ${px(R.px)}: ${verdict[0].toLowerCase()} on these assumptions` : ""}. ${Math.round(tvShare * 100)}% of the value comes from the terminal value, and the assumption that matters most is ${top ? lc(top.label) : "the discount rate"}, so that is where I would focus diligence.`;
  }

  /* ---------- 5. interaction ---------- */
  const PRE = { bear: { g1: -4, g5: -1.5, margin: -3, wacc: 1, tg: -0.5, mult: -2 }, bull: { g1: 4, g5: 1.5, margin: 2.5, wacc: -0.5, tg: 0.3, mult: 2 } };
  $("mOut").addEventListener("input", (e) => {
    const k = e.target.dataset.k; if (!k) return;
    S.a[k] = +e.target.value; e.target.classList.toggle("moved", S.a[k] !== S.a0[k]);
    const s = SLIDERS.find((x) => x[0] === k); $("mv-" + k).textContent = S.a[k].toFixed(s[4] < 1 ? 1 : 0) + s[5];
    if (k === "wacc" && S.a.tg > S.a.wacc - 1) { S.a.tg = +(S.a.wacc - 1).toFixed(1); const t = $("mOut").querySelector('[data-k="tg"]'); t.value = S.a.tg; $("mv-tg").textContent = S.a.tg.toFixed(1) + "%"; }
    if (k === "tg" && S.a.tg > S.a.wacc - 1) { S.a.tg = +(S.a.wacc - 1).toFixed(1); e.target.value = S.a.tg; $("mv-tg").textContent = S.a.tg.toFixed(1) + "%"; }
    $("mOut").querySelectorAll(".scenb button").forEach((b) => b.classList.remove("on"));
    live();
  });
  $("mOut").addEventListener("change", (e) => { if (e.target.id === "mMeth") { S.a.method = e.target.value; live(); } });
  $("mOut").addEventListener("click", (e) => {
    const sc = e.target.closest("[data-sc]");
    if (sc) { const p = PRE[sc.dataset.sc] || {}; S.a = { ...S.a0 }; Object.entries(p).forEach(([k, v]) => (S.a[k] = +(S.a0[k] + v).toFixed(2))); S.a.tg = Math.min(S.a.tg, S.a.wacc - 1); render(); $("mOut").querySelector(`[data-sc="${sc.dataset.sc}"]`).classList.add("on"); $("mOut").querySelectorAll(".scenb button").forEach((b) => b.classList.toggle("on", b.dataset.sc === sc.dataset.sc)); return; }
    if (e.target.id === "mReset") { S.a = { ...S.a0 }; render(); return; }
    const cell = e.target.closest(".msens td[data-w]");
    if (cell && cell.textContent !== "n/m") { S.a.wacc = +cell.dataset.w; S.a.tg = +cell.dataset.g; render(); document.getElementById("m-sens").scrollIntoView({ behavior: "smooth", block: "center" }); toast(`Loaded WACC ${S.a.wacc}% and terminal growth ${S.a.tg}%`); return; }
    const go = e.target.closest(".mtour [data-go]");
    if (go) { spot(go.dataset.go); return; }
    if (e.target.id === "mPlay") { play(); return; }
    if (e.target.id === "mCopy") copy($("mPitch").textContent, "Pitch copied");
    if (e.target.id === "mCsv") csv();
  });
  function spot(id) {
    const el = document.getElementById(id); if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    document.querySelectorAll(".mcard.spot").forEach((x) => x.classList.remove("spot"));
    el.classList.remove("spot"); void el.offsetWidth; el.classList.add("spot");
    document.querySelectorAll(".mtour [data-go]").forEach((b) => b.classList.toggle("on", b.dataset.go === id));
  }
  let timer = null;
  function play() {
    const b = $("mPlay");
    if (timer) { clearInterval(timer); timer = null; b.textContent = "▶ Play tour"; return; }
    let i = 0; spot(TOUR[0][0]); b.textContent = "❚❚ Pause";
    timer = setInterval(() => { i++; if (i >= TOUR.length) { clearInterval(timer); timer = null; b.textContent = "▶ Play tour"; return; } spot(TOUR[i][0]); }, 4500);
  }
  function csv() {
    const R = S.R, a = S.a, rows = [["Item", ...R.rows.map((r) => r.year)], ...[["Revenue", "rev"], ["Growth %", "g"], ["EBITDA", "ebitda"], ["EBITDA margin %", "m"], ["D&A", "da"], ["EBIT", "ebit"], ["Tax", "tax"], ["Capex", "capex"], ["Change in NWC", "dnwc"], ["Free cash flow", "fcf"], ["Discount factor", "df"], ["PV of FCF", "pv"]].map(([l, k]) => [l, ...R.rows.map((r) => r[k].toFixed(k === "df" ? 4 : 1))]),
      [], ["Assumption", "Value"], ...Object.entries(a).map(([k, v]) => [k, v]), [], ["Terminal value", R.tv.toFixed(0)], ["PV of terminal value", R.pvTv.toFixed(0)], ["Enterprise value", R.ev.toFixed(0)], ["Net debt", S.d.net_debt_m], ["Equity value", R.eq.toFixed(0)], ["Value per share", R.vps == null ? "" : R.vps.toFixed(2)], ["Share price", R.px || ""]];
    download(`model-${(S.d.name || S.co).replace(/\W+/g, "-").toLowerCase()}.csv`, rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
  }
})();

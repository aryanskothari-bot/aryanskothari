/* Plain-words layer + one search box for every desk.
   1. Universal search: type a company once, choose the intent; it is routed to the right desk.
   2. Plain words (on by default): finance jargon in everything the desks show is swapped for plain English.
      The original term stays in a tooltip, and the switch restores the expert wording. */
(function () {
  const $ = (id) => document.getElementById(id);

  /* ---------- 1. one search box ---------- */
  const uf = $("uForm");
  if (uf) {
    const go = (intent) => {
      const co = $("uCo").value.trim(); if (!co) { $("uCo").focus(); App.toast("Type a company first"); return; }
      const route = {
        buyers: () => { DD.show("sourcing"); $("co").value = co; const b = document.querySelector('[data-m="buyers"]'); if (b) b.click(); $("searchForm").requestSubmit(); },
        dd: () => DD.goCompany(co, ""),
        lend: () => { DD.show("analyst"); $("aCo").value = co; $("aForm").requestSubmit(); },
        stock: () => { DD.show("stock"); $("kSym").value = co; $("kForm").requestSubmit(); },
        model: () => { DD.show("model"); $("mCo").value = co; $("mForm").requestSubmit(); },
      }[intent];
      if (route) route();
      setTimeout(() => { const d = document.querySelector(".desk:not([hidden])"); if (d) d.scrollIntoView({ behavior: "smooth" }); }, 150);
    };
    uf.addEventListener("click", (e) => { const b = e.target.closest("[data-u]"); if (b) go(b.dataset.u); });
    uf.addEventListener("submit", (e) => { e.preventDefault(); go("dd"); });
  }

  // show each desk's own search bar only once a desk is picked (the one box above covers the first visit)
  const hero = document.querySelector(".dhero");
  if (hero) { if (location.hash && location.hash !== "#sourcing") hero.classList.add("picked");
    document.querySelectorAll(".tabs [data-tab], [data-go]").forEach((b) => b.addEventListener("click", () => hero.classList.add("picked")));
    window.addEventListener("dd:tab", () => { if (location.hash && location.hash !== "#") hero.classList.add("picked"); }); }

  /* ---------- 2. plain words ---------- */
  const G = [
    [/\bEV\s*\/\s*EBITDA\b/g, "price ÷ yearly profit"], [/\bnet debt\s*÷\s*EBITDA\b/gi, "debt ÷ yearly profit"], [/\bnet debt\s*\/\s*EBITDA\b/gi, "debt ÷ yearly profit"], [/\bnet leverage\b/gi, "debt ÷ yearly profit"], [/\bEBITDA margin\b/g, "profit margin"], [/\badjusted EBITDA\b/gi, "cleaned-up yearly profit"], [/\bEBITDA\b/g, "yearly profit"],
    [/\bDSCR\b/g, "debt-bill cover"], [/\binterest cover(age)?\b/gi, "profit ÷ interest"], [/\bICR\b/g, "profit ÷ interest"], [/\bFCCR\b/g, "fixed-charge cover"],
    [/\bcovenant headroom\b/gi, "safety margin on loan rules"], [/\bheadroom\b/gi, "safety margin"], [/\bcovenants\b/gi, "loan rules"], [/\bcovenant\b/gi, "loan rule"],
    [/\bWACC\b/g, "required return"], [/\bterminal value\b/gi, "value after year 5"], [/\benterprise value\b/gi, "whole-company value"], [/\bequity value\b/gi, "shareholders' value"],
    [/\bfree cash flow\b/gi, "spare cash"], [/\bFCF\b/g, "spare cash"], [/\bcapex\b/gi, "investment spending"], [/\bworking capital\b/gi, "cash tied up in day-to-day"], [/\bNWC\b/g, "cash tied up in day-to-day"],
    [/\bprobability of default\b/gi, "chance of default"], [/\bPD\b/g, "chance of default"], [/\bLGD\b/g, "loss if it defaults"], [/\bshadow rating\b/gi, "estimated credit rating"], [/\brecovery waterfall\b/gi, "who gets paid back first"],
    [/\bIRR\b/g, "yearly return"], [/\bMOIC\b/g, "money multiple"], [/\bquality of earnings\b/gi, "profit quality check"], [/\bQoE\b/g, "profit quality check"], [/\bsynergies\b/gi, "savings from combining"],
    [/\bVaR\b/g, "bad-day loss"], [/\bvolatility\b/gi, "how bumpy the price is"], [/\bMonte Carlo\b/gi, "thousands of simulations"], [/\bpre-mortem\b/gi, "how this could fail"], [/\bKRIs\b/g, "risk checks"], [/\bKRI\b/g, "risk check"],
    [/\bRCSA\b/g, "risk self-check"], [/\bdrawdown\b/gi, "biggest fall"], [/\bbeta\b/g, "market sensitivity"], [/\bmomentum\b/gi, "recent trend"], [/\bLBO\b/g, "buyout with debt"], [/\bTLB\b/g, "term loan"], [/\bbps\b/g, "hundredths of a %"],
  ];
  const ORIG = new WeakMap(); const on = true;
  const SKIP = "SCRIPT,STYLE,TEXTAREA,INPUT,SELECT,OPTION,CODE,PRE,NOSCRIPT";
  const scope = () => document.querySelectorAll(".desk, #firm, #plans, .dhero .lead");
  function walk(root, fn) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (!n.nodeValue.trim() || (n.parentNode && (SKIP.includes(n.parentNode.nodeName) || n.parentNode.closest(".nogl, q, .an-memo footer"))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); const list = []; while (w.nextNode()) list.push(w.currentNode); list.forEach(fn); }
  function plain(n) { const o = ORIG.has(n) ? ORIG.get(n) : n.nodeValue; let t = o; for (const [re, rep] of G) t = t.replace(re, (m) => (/^[A-Z]/.test(m) && !/^[A-Z]{2,}/.test(m) ? rep.charAt(0).toUpperCase() + rep.slice(1) : /^[A-Z]{2,}/.test(m) && t.trim().indexOf(m) === 0 ? rep.charAt(0).toUpperCase() + rep.slice(1) : rep)); if (t !== o) { ORIG.set(n, o); if (n.nodeValue !== t) n.nodeValue = t; const p = n.parentNode; if (p && !p.title) p.title = "Expert term: " + o.trim().slice(0, 120); } }
  function expert(n) { if (ORIG.has(n)) { n.nodeValue = ORIG.get(n); ORIG.delete(n); } }
  let busy = false;
  function apply() { if (busy) return; busy = true; scope().forEach((r) => walk(r, on ? plain : expert)); busy = false; }
  let t = 0; const mo = new MutationObserver(() => { if (!on || busy) return; clearTimeout(t); t = setTimeout(apply, 120); });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(apply, 300);
  /* ---------- 3. tidy: keep results short and scannable ---------- */
  function tidy(root) {
    root.querySelectorAll("p, .labx, li").forEach((el) => {
      if (el.dataset.td || el.closest(".sv, .an-co-k, .an-ex, .an-memo, form, .nogl, summary, .labpitch, .mb-ans, .tidy-skip")) return;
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
  let tq = 0; new MutationObserver(() => { clearTimeout(tq); tq = setTimeout(() => document.querySelectorAll(".desk").forEach(tidy), 160); }).observe(document.body, { childList: true, subtree: true });
})();

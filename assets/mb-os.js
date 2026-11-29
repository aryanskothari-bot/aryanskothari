/* MediBridge OS: the whole patient journey in one place, plus the business model behind it.
   Patient tools: budget & financing, clinic check, quote decoder, trip timeline, documents & visa,
   care phrasebook, recovery log. Business tools: path to $100M, market sizing, trust score, investor one-pager. */
(function () {
  const { ask, esc, safeUrl, store, toast, download, copy } = App;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const usd = (v) => (v == null || !isFinite(v) ? "n/a" : (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US"));
  const big = (v) => (Math.abs(v) >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "bn" : Math.abs(v) >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "m" : Math.abs(v) >= 1e3 ? "$" + (v / 1e3).toFixed(0) + "k" : usd(v));
  const pc = (v, d = 0) => (v * 100).toFixed(d) + "%";
  const RECOVERY = { "Hip replacement": [14, 6], "Knee replacement": [14, 6], "Dental implants": [5, 3], "Veneers / crowns": [6, 1], "IVF cycle": [12, 2], "LASIK": [3, 1], "Cataract surgery": [3, 2], "Rhinoplasty": [8, 3], "Hair transplant": [3, 2], "Gastric sleeve": [10, 4], "Heart bypass": [21, 8], "Spinal fusion": [14, 8], "Tummy tuck": [10, 4], "Breast augmentation": [8, 3] };
  const PROCS = Object.keys(RECOVERY);
  const field = (id, label, input) => `<label class="field"><span>${label}</span>${input}</label>`;
  const num = (id, v, a = "") => `<input type="number" id="${id}" value="${v}" ${a}>`;
  const sel = (id, opts, v) => `<select id="${id}">${opts.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  const kp = (arr) => `<div class="os-k">${arr.map(([l, v, s, c]) => `<div class="${c || ""}"><small>${esc(l)}</small><b>${v}</b>${s ? `<em>${s}</em>` : ""}</div>`).join("")}</div>`;
  const srcs = (s) => (s && s.length ? `<div class="os-src">${s.filter((x) => safeUrl(x.url)).slice(0, 6).map((x) => `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(String(x.title).slice(0, 60))}</a>`).join("")}</div>` : "");
  const busy = (el, t) => (el.innerHTML = `<div class="os-busy"><i></i><span>${esc(t)}</span></div>`);
  const fail = (el, e) => (el.innerHTML = `<div class="err" role="alert">${esc(e.message || "Something went wrong. Try again.")}</div>`);
  const note = `<p class="os-note">Information to plan and to discuss with your doctor. MediBridge does not give medical advice.</p>`;

  /* ---------------- PATIENT TOOLS ---------------- */
  const T = {};

  T.budget = { name: "Budget & financing", icon: "💳", step: "Plan",
    html: () => `<div class="os-form">${field("", "Treatment", sel("bP", PROCS, "Knee replacement"))}${field("", "Procedure package (USD)", num("bPk", 9500, 'min="0" step="100"'))}${field("", "Price for the same at home (USD)", num("bHome", 32000, 'min="0" step="500"'))}${field("", "Return flights per person (USD)", num("bFl", 650, 'min="0" step="50"'))}${field("", "Travellers incl. patient", num("bTv", 2, 'min="1" max="6"'))}${field("", "Hotel per night (USD)", num("bHt", 90, 'min="0" step="10"'))}${field("", "Meals & local transport per day (USD)", num("bDay", 45, 'min="0" step="5"'))}${field("", "Travel & complication insurance (USD)", num("bIns", 350, 'min="0" step="25"'))}${field("", "Income lost per day off work (USD)", num("bWage", 120, 'min="0" step="10"'))}${field("", "Pay over (months)", sel("bM", ["Pay upfront", "6", "12", "24", "36"], "12"))}${field("", "Financing APR", num("bApr", 9.9, 'min="0" max="40" step="0.1"'))}</div><div id="bOut"></div>`,
    run() {
      const v = (id) => +$(id).value || 0, [stay, off] = RECOVERY[$("bP").value];
      const pk = v("bPk"), tv = Math.max(1, v("bTv")), fl = v("bFl") * tv, ht = v("bHt") * stay, day = v("bDay") * stay * tv, ins = v("bIns"), lost = v("bWage") * (stay + off * 5);
      const total = pk + fl + ht + day + ins, all = total + lost, save = v("bHome") - all;
      const m = $("bM").value === "Pay upfront" ? 0 : +$("bM").value, r = v("bApr") / 1200, fin = total * 0.8, pay = m ? (r ? (fin * r) / (1 - Math.pow(1 + r, -m)) : fin / m) : 0, interest = m ? pay * m - fin : 0;
      const parts = [["Procedure", pk, "#ff5a36"], ["Flights", fl, "#5b7cfa"], ["Hotel", ht, "#2fb98a"], ["Daily costs", day, "#f2b233"], ["Insurance", ins, "#8a63d2"], ["Time off work", lost, "#9aa0ad"]];
      $("bOut").innerHTML = kp([["Trip cost", usd(total), `${stay} nights abroad`], ["Incl. time off", usd(all), `${stay + off * 5} working days`], [save >= 0 ? "You save" : "Costs more by", usd(Math.abs(save)), pc(Math.abs(save) / (v("bHome") || 1)) + " vs home", save >= 0 ? "pos" : "neg"], m ? ["Monthly payment", usd(pay), `${m} months, 20% deposit · interest ${usd(interest)}`] : ["Paid upfront", usd(total), "no interest"]])
        + `<div class="os-stack">${parts.map(([l, x, c]) => `<i style="flex:${Math.max(x, 0.0001)};background:${c}" title="${l}: ${usd(x)}"></i>`).join("")}</div><div class="os-leg">${parts.map(([l, x, c]) => `<span><i style="background:${c}"></i>${l} ${usd(x)}</span>`).join("")}</div>
        <p class="os-x">Stay length uses the typical time surgeons ask patients to remain near the clinic after ${esc($("bP").value.toLowerCase())} (${stay} days), plus about ${off} weeks off work. Confirm both with your surgeon.</p>`;
    } };

  T.verify = { name: "Clinic check", icon: "🛡️", step: "Choose",
    html: () => `<div class="os-form one">${field("", "Clinic or surgeon name, and city", '<input id="vName" placeholder="e.g. Memorial Şişli Hospital, Istanbul">')}<button class="btn primary" id="vGo" type="button">Check this clinic →</button></div><div id="vOut"></div>`,
    async go() {
      const q = $("vName").value.trim(), o = $("vOut"); if (!q) return toast("Type a clinic name");
      busy(o, "Checking accreditation, surgeons, reviews and complaints…");
      try {
        const r = await ask(`You are the clinic verification desk of a medical-travel marketplace. Check "${q}" using ONLY the live web results. Never invent accreditations or awards: if not found, say "not found".
Return ONLY JSON: {"found":true,"name":"","city":"","country":"","accreditations":[{"body":"e.g. JCI, ISO 9001, TEMOS, national licence","status":"verified|claimed|not found"}],"specialties":["max 5"],"volume":"approx. international patients or procedures a year, or 'not public'","languages":["max 4"],"reviews":{"rating":"e.g. 4.6/5 on Google, or 'not found'","themes_good":["2"],"themes_bad":["2"]},"red_flags":["anything worrying in news, regulators, lawsuits; empty if none found"],"questions":["5 questions the patient should ask this clinic before booking"],"score":0-100,"verdict":"max 22 words"}`, `${q} hospital accreditation JCI reviews surgeon international patients`);
        const d = r.data; if (d.found === false) throw new Error(`We could not find "${q}". Check the spelling and add the city.`);
        const st = (s) => (s === "verified" ? "green" : s === "claimed" ? "amber" : "red");
        o.innerHTML = `<div class="os-verdict"><div class="os-ring" style="--p:${clamp(+d.score || 0, 0, 100)}"><b>${Math.round(+d.score || 0)}</b><small>trust</small></div><div><h3>${esc(d.name || q)}</h3><p>${esc([d.city, d.country].filter(Boolean).join(", "))} · ${esc(d.volume || "")}</p><p><b>${esc(d.verdict || "")}</b></p></div></div>
          <div class="os-cols"><div><h4>Accreditation</h4>${(d.accreditations || []).map((a) => `<p><span class="tag ${st(a.status)}">${esc(a.status)}</span> ${esc(a.body)}</p>`).join("") || "<p>None found.</p>"}<h4>Reviews</h4><p>${esc((d.reviews || {}).rating || "not found")}</p>${((d.reviews || {}).themes_good || []).length ? `<p class="good">+ ${esc(d.reviews.themes_good.join(" · "))}</p>` : ""}${((d.reviews || {}).themes_bad || []).length ? `<p class="bad">− ${esc(d.reviews.themes_bad.join(" · "))}</p>` : ""}</div>
          <div><h4>Red flags</h4>${(d.red_flags || []).length ? `<ul class="bad">${d.red_flags.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p class='good'>None found in public sources.</p>"}<h4>Ask before you book</h4><ol>${(d.questions || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div></div>${srcs(r.sources)}
          <p class="os-note">"Claimed" means the clinic says so but we found no confirmation from the accrediting body. Always confirm on the accreditor's own website.</p>`;
      } catch (e) { fail(o, e); }
    } };

  T.quote = { name: "Quote decoder", icon: "🔍", step: "Choose",
    html: () => `<div class="os-form one">${field("", "Paste the clinic's quote or package description", '<textarea id="qTxt" rows="6" placeholder="e.g. Hair transplant FUE 4000 grafts €2,200 including hotel 3 nights, VIP transfer, medication, PRP 1 session…"></textarea>')}<button class="btn primary" id="qGo" type="button">Decode the quote →</button></div><div id="qOut"></div>`,
    async go() {
      const t = $("qTxt").value.trim(), o = $("qOut"); if (t.length < 20) return toast("Paste the quote first");
      busy(o, "Reading the quote line by line…");
      try {
        const r = await ask(`You help patients understand medical-travel quotes. Read this quote carefully and do NOT invent prices that are not implied. Quote: """${t.slice(0, 4000)}"""
Return ONLY JSON: {"procedure":"","headline_price":"as written","currency":"","included":["items clearly included"],"missing":[{"item":"commonly needed but not mentioned, e.g. pre-op tests, implant brand, revision policy, follow-up, anaesthesia","why":"max 14 words","typical_cost":"rough range or 'ask'"}],"vague":[{"phrase":"wording that is unclear","ask":"exact question to send the clinic"}],"realistic_total":"rough all-in range including the missing items","score":0-100 (transparency),"email":"a short polite email to the clinic asking for the missing details, max 120 words"}`);
        const d = r.data;
        o.innerHTML = `${kp([["Quoted", esc(d.headline_price || "n/a")], ["Realistic all-in", esc(d.realistic_total || "n/a"), "with the missing items"], ["Transparency", Math.round(+d.score || 0) + "/100", "", +d.score >= 70 ? "pos" : +d.score < 45 ? "neg" : ""]])}
          <div class="os-cols"><div><h4>Included</h4><ul class="good">${(d.included || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul><h4>Unclear wording</h4>${(d.vague || []).map((v) => `<p><b>"${esc(v.phrase)}"</b><br>Ask: ${esc(v.ask)}</p>`).join("") || "<p>None.</p>"}</div>
          <div><h4>Not mentioned</h4>${(d.missing || []).map((m) => `<p><span class="tag amber">${esc(m.typical_cost || "ask")}</span> <b>${esc(m.item)}</b><br><small>${esc(m.why)}</small></p>`).join("")}</div></div>
          <div class="os-mail"><div class="bar"><b>Email to the clinic</b><span class="sp"></span><button class="btn sm" id="qCopy" type="button">Copy</button></div><p id="qMail">${esc(d.email || "")}</p></div>`;
        $("qCopy").onclick = () => copy($("qMail").textContent, "Email copied");
      } catch (e) { fail(o, e); }
    } };

  T.plan = { name: "Trip timeline", icon: "🗓️", step: "Book",
    html: () => { const d = new Date(Date.now() + 42 * 864e5).toISOString().slice(0, 10); return `<div class="os-form">${field("", "Treatment", sel("tP", PROCS, "Dental implants"))}${field("", "Surgery date", `<input type="date" id="tD" value="${d}">`)}${field("", "Destination city", '<input id="tC" value="Istanbul">')}</div><div id="tOut"></div>`; },
    run() {
      const p = $("tP").value, [stay, off] = RECOVERY[p], sd = new Date($("tD").value + "T09:00:00"); if (isNaN(sd)) return;
      const add = (n) => new Date(sd.getTime() + n * 864e5), fmt = (d) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
      const ev = [[-42, "Send records and get the treatment plan", "Medical history, scans, medication list to the clinic"], [-35, "Clinic check and second opinion", "Use Clinic check; ask a home specialist to review the plan"], [-28, "Book flights, hotel and insurance", "Flexible return date; insurance that covers complications abroad"], [-14, "Pre-op tests at home", "Blood tests and anything the surgeon asked for"], [-7, "Documents ready", "Passport, visa if needed, records, prescriptions translated"], [-2, "Fly out", "Arrive with a rest day before surgery"], [-1, "Consultation at the clinic", "Meet the surgeon, confirm the plan and price in writing"], [0, "Treatment day", p], [Math.round(stay / 2), "Check-up with the surgeon", "Wound or result check"], [stay, "Fit-to-fly sign-off and fly home", "Get the discharge letter and handover pack"], [stay + 7, "First check with your home doctor", "Bring the handover pack"], [stay + off * 7, "Back to normal activity (typical)", "Confirm with your surgeon"]];
      $("tOut").innerHTML = `<div class="os-tl">${ev.map(([n, t, s], i) => `<div class="${n === 0 ? "now" : n < 0 ? "pre" : "post"}" style="animation-delay:${i * 0.05}s"><time>${fmt(add(n))}</time><b>${esc(t)}</b><span>${esc(s)}</span></div>`).join("")}</div>
        <div class="bar"><span class="os-x" style="margin:0">Typical timings for ${esc(p.toLowerCase())}: about ${stay} days near the clinic. Confirm with your surgeon.</span><span class="sp"></span><button class="btn sm" id="tIcs" type="button">Add to calendar (.ics)</button></div>`;
      $("tIcs").onclick = () => { const d8 = (d) => d.toISOString().slice(0, 10).replace(/-/g, ""); const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MediBridge//Trip//EN", ...ev.flatMap(([n, t, s], i) => ["BEGIN:VEVENT", `UID:mb-${i}-${d8(sd)}@medibridge`, `DTSTAMP:${d8(new Date())}T000000Z`, `DTSTART;VALUE=DATE:${d8(add(n))}`, `SUMMARY:MediBridge: ${t}`, `DESCRIPTION:${s.replace(/[,;]/g, " ")}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n"); download("medibridge-trip.ics", ics, "text/calendar"); };
    } };

  const DOCS = ["Passport valid 6+ months after return", "Visa or e-visa (if required)", "Medical history summary", "Recent scans / X-rays / blood tests", "Current medication list with doses", "Treatment plan and written price from the clinic", "Travel & complication insurance policy", "Clinic contact and emergency number", "Home doctor's letter (if you have conditions)", "Prescriptions translated", "Flight and hotel bookings", "Companion's passport and booking"];
  T.docs = { name: "Documents & visa", icon: "🧳", step: "Book",
    html: () => { const s = store.get("mb_docs", {}); return `<div class="os-docs">${DOCS.map((d, i) => `<label><input type="checkbox" data-doc="${i}" ${s[i] ? "checked" : ""}><span>${esc(d)}</span></label>`).join("")}</div><div class="os-prog"><i id="dBar"></i><span id="dTxt"></span></div>
      <div class="os-form one" style="margin-top:14px">${field("", "Your passport", '<input id="dFrom" placeholder="e.g. French">')}${field("", "Going to", '<input id="dTo" placeholder="e.g. Turkey">')}<button class="btn" id="dGo" type="button">Check entry rules →</button></div><div id="dOut"></div>`; },
    run() { const s = store.get("mb_docs", {}), n = Object.values(s).filter(Boolean).length; if ($("dBar")) { $("dBar").style.width = (n / DOCS.length) * 100 + "%"; $("dTxt").textContent = `${n} of ${DOCS.length} ready`; } },
    async go() {
      const a = $("dFrom").value.trim(), b = $("dTo").value.trim(), o = $("dOut"); if (!a || !b) return toast("Fill in both countries");
      busy(o, "Checking official entry rules…");
      try {
        const r = await ask(`Using ONLY the live web results (prefer government and embassy pages), summarise entry rules for a ${a} passport holder travelling to ${b} for medical treatment. If unsure, say to check the official site.
Return ONLY JSON: {"visa":"visa-free / e-visa / visa required, with max stay, max 24 words","medical_visa":"whether a medical visa exists and when it is needed, max 24 words","documents":["extra documents often requested"],"official_link":"URL of the official source if in results","caveat":"max 18 words"}`, `${a} citizens visa ${b} medical treatment visa requirements official`);
        const d = r.data;
        o.innerHTML = kp([["Entry", esc(d.visa || "n/a")], ["Medical visa", esc(d.medical_visa || "n/a")]]) + `<ul>${(d.documents || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${safeUrl(d.official_link) ? `<p><a href="${esc(safeUrl(d.official_link))}" target="_blank" rel="noopener noreferrer">Official source →</a></p>` : ""}<p class="os-note">${esc(d.caveat || "Rules change: confirm with the embassy before booking.")}</p>${srcs(r.sources)}`;
      } catch (e) { fail(o, e); }
    } };

  T.lang = { name: "Care phrasebook", icon: "🗣️", step: "Travel",
    html: () => `<div class="os-form">${field("", "Language at the clinic", sel("lL", ["Turkish", "Spanish", "Thai", "Hindi", "Polish", "Hungarian", "Portuguese", "Korean", "Arabic", "Czech", "German", "Mexican Spanish"], "Turkish"))}${field("", "Your situation (optional)", '<input id="lS" placeholder="e.g. allergic to penicillin, diabetic, recovering from knee surgery">')}</div><button class="btn primary" id="lGo" type="button">Make my phrasebook →</button><div id="lOut"></div>`,
    async go() {
      const L = $("lL").value, s = $("lS").value.trim(), o = $("lOut"); busy(o, `Writing phrases in ${L}…`);
      try {
        const r = await ask(`Write a short care phrasebook for a patient in hospital where staff speak ${L}. Patient context: ${s || "general surgery patient"}. Accurate, simple phrases a nurse would understand.
Return ONLY JSON: {"phrases":[{"en":"English","tr":"translation","say":"simple pronunciation"}] (14 DIFFERENT items, ONE phrase each, covering: "my pain is __ out of 10" as a single phrase, allergies, medication, nausea, need the toilet, call the doctor, fever, bleeding, difficulty breathing, how long until I can fly, written discharge letter in English, thank you, plus 2 specific to the patient's context)}`);
        const seen = new Set(), P = (r.data.phrases || []).filter((p) => { const k = String(p.en).replace(/\d+/g, "#"); if (seen.has(k)) return false; seen.add(k); return true; });
        o.innerHTML = `<div class="os-phr">${P.map((p) => `<div><small>${esc(p.en)}</small><b>${esc(p.tr)}</b><em>${esc(p.say || "")}</em></div>`).join("")}</div><div class="bar"><span class="os-x" style="margin:0">Show the card to staff. For anything serious, ask for an interpreter.</span><span class="sp"></span><button class="btn sm" id="lDl" type="button">Download card</button></div>`;
        $("lDl").onclick = () => download(`care-phrases-${L.toLowerCase()}.txt`, P.map((p) => `${p.en}\n${p.tr}\n(${p.say || ""})\n`).join("\n"), "text/plain");
      } catch (e) { fail(o, e); }
    } };

  T.recover = { name: "Recovery log", icon: "❤️‍🩹", step: "Recover",
    html: () => `<div class="os-form">${field("", "Day after treatment", num("rD", (store.get("mb_rec", []).at(-1) || { d: 0 }).d + 1, 'min="0" max="120"'))}${field("", "Pain (0–10)", '<input type="range" id="rP" min="0" max="10" value="4">')}${field("", "Temperature (°C)", num("rT", 36.8, 'min="34" max="42" step="0.1"'))}${field("", "Wound", sel("rW", ["Clean and dry", "A little redness", "Spreading redness or warm", "Discharge or bad smell", "Not applicable"], "Clean and dry"))}${field("", "Other signs", sel("rO", ["None", "Calf swelling or pain", "Short of breath or chest pain", "Bleeding that won't stop", "Vomiting, can't keep fluids down", "Feeling much better"], "None"))}</div><div class="bar"><button class="btn primary" id="rGo" type="button">Log today</button><button class="btn sm" id="rClr" type="button">Clear log</button><span class="sp"></span><button class="btn sm" id="rDl" type="button">Export for my doctor</button></div><div id="rOut"></div>`,
    go() {
      const e = { d: +$("rD").value, p: +$("rP").value, t: +$("rT").value, w: $("rW").value, o: $("rO").value };
      const L = store.get("mb_rec", []).filter((x) => x.d !== e.d); L.push(e); L.sort((a, b) => a.d - b.d); store.set("mb_rec", L); $("rD").value = e.d + 1; this.run();
    },
    run() {
      const L = store.get("mb_rec", []), o = $("rOut"); if (!o) return;
      if (!L.length) { o.innerHTML = `<p class="os-x">Log once a day. The log flags warning signs and builds a chart you can show your doctor.</p>${note}`; return; }
      const last = L.at(-1), flags = [];
      if (/breath|chest/.test(last.o)) flags.push(["red", "Shortness of breath or chest pain can be a blood clot in the lungs. Call emergency services now."]);
      if (/Calf/.test(last.o)) flags.push(["red", "Calf swelling or pain after surgery can be a blood clot. Contact a doctor today."]);
      if (/Bleeding/.test(last.o)) flags.push(["red", "Bleeding that won't stop needs urgent care."]);
      if (last.t >= 38) flags.push(["amber", `Temperature ${last.t}°C. Contact your surgeon today, especially with wound changes.`]);
      if (/Spreading|Discharge/.test(last.w)) flags.push(["amber", "Wound changes can mean infection. Send your surgeon a photo today."]);
      const prev = L.at(-2); if (prev && last.p >= prev.p + 2 && last.p >= 6) flags.push(["amber", "Pain is rising, not falling. Tell your surgeon."]);
      if (/Vomiting/.test(last.o)) flags.push(["amber", "Not keeping fluids down risks dehydration. Contact your clinic."]);
      const W = 520, H = 170, X = (i) => 30 + (i * (W - 50)) / Math.max(1, L.length - 1), Yp = (p) => H - 24 - (p / 10) * (H - 40), Yt = (t) => H - 24 - ((clamp(t, 35, 40) - 35) / 5) * (H - 40);
      o.innerHTML = (flags.length ? flags.map(([c, t]) => `<div class="os-flag ${c}">${c === "red" ? "🚨" : "⚠️"} ${esc(t)}</div>`).join("") : `<div class="os-flag green">✓ No warning signs in today's log. Keep following your surgeon's instructions.</div>`)
        + `<svg viewBox="0 0 ${W} ${H}" width="100%" class="os-chart" role="img" aria-label="Recovery chart"><line x1="30" x2="${W - 20}" y1="${Yt(38)}" y2="${Yt(38)}" stroke="#ff5a36" stroke-dasharray="4 4"/><text x="${W - 22}" y="${Yt(38) - 4}" text-anchor="end" fill="#c93a1c">38°C</text>
          <path class="os-draw" d="${L.map((x, i) => `${i ? "L" : "M"}${X(i)} ${Yp(x.p)}`).join("")}" fill="none" stroke="#5b7cfa" stroke-width="3"/><path class="os-draw" d="${L.map((x, i) => `${i ? "L" : "M"}${X(i)} ${Yt(x.t)}`).join("")}" fill="none" stroke="#f2b233" stroke-width="3"/>
          ${L.map((x, i) => `<circle cx="${X(i)}" cy="${Yp(x.p)}" r="4" fill="#5b7cfa"/><text x="${X(i)}" y="${H - 6}" text-anchor="middle">D${x.d}</text>`).join("")}</svg><div class="os-leg"><span><i style="background:#5b7cfa"></i>Pain</span><span><i style="background:#f2b233"></i>Temperature</span></div>${note}`;
    } };

  /* ---------------- BUSINESS TOOLS ---------------- */
  const B = {};
  const BIN = { pat0: ["Patients booked, year 1", 300, 20000, 50, ""], grow: ["Patient growth a year", 0.2, 3, 0.05, "%"], aov: ["Average package value", 2000, 25000, 250, "$"], take: ["Marketplace take rate", 0.05, 0.25, 0.005, "%"], att: ["Add-on revenue per patient (insurance, financing, travel)", 0, 1500, 25, "$"], emp: ["Employer & insurer contracts, year 1", 0, 100, 1, ""], empG: ["Contract growth a year", 0, 3, 0.05, "%"], empV: ["Fees per contract a year", 10000, 400000, 5000, "$"], clin: ["Clinics on paid SaaS, year 1", 0, 500, 5, ""], clinG: ["Clinic growth a year", 0, 3, 0.05, "%"], saas: ["SaaS fee per clinic a year", 1000, 40000, 500, "$"], cac: ["Cost to acquire a patient", 50, 2500, 25, "$"], opex: ["Fixed costs, year 1", 200000, 10000000, 100000, "$"] };
  const BV0 = { pat0: 2000, grow: 1.5, aov: 7500, take: 0.12, att: 300, emp: 6, empG: 1.4, empV: 80000, clin: 60, clinG: 1.0, saas: 6000, cac: 280, opex: 1500000 };
  const BV = { ...BV0, ...store.get("mb_biz2", {}) };
  function proj(v) {
    const Y = []; let pat = v.pat0, emp = v.emp, cl = v.clin, opex = v.opex;
    for (let y = 1; y <= 6; y++) {
      if (y > 1) { pat *= 1 + v.grow * Math.pow(0.85, y - 2); emp *= 1 + v.empG * Math.pow(0.8, y - 2); cl *= 1 + v.clinG * Math.pow(0.8, y - 2); opex *= 1.45; }
      const gmv = pat * v.aov, mkt = gmv * v.take, add = pat * v.att, ent = emp * v.empV, sw = cl * v.saas, rev = mkt + add + ent + sw, gp = mkt * 0.92 + add * 0.6 + ent * 0.8 + sw * 0.85, cac = pat * v.cac * Math.pow(0.9, y - 1), ebitda = gp - cac - opex;
      Y.push({ y, pat, gmv, mkt, add, ent, sw, rev, gp, cac, opex, ebitda });
    }
    return Y;
  }
  const ltv = (v) => (v.aov * v.take + v.att) * 0.85 * 1.35; // 35% return / referral uplift
  B.growth = { name: "Path to $100M", icon: "🚀", keys: Object.keys(BIN),
    render(v) {
      const Y = proj(v), hit = Y.find((r) => r.rev >= 1e8), be = Y.find((r) => r.ebitda > 0), L = ltv(v), mx = Math.max(...Y.map((r) => r.rev)), last = Y.at(-1);
      const seg = [["mkt", "Marketplace commission", "#ff5a36"], ["add", "Add-ons", "#f2b233"], ["ent", "Employers & insurers", "#5b7cfa"], ["sw", "Clinic SaaS", "#2fb98a"]];
      return kp([["Revenue in year 6", big(last.rev), `${Math.round(last.pat).toLocaleString("en-US")} patients · GMV ${big(last.gmv)}`], ["$100M revenue", hit ? "Year " + hit.y : "not reached", hit ? "on these assumptions" : "push growth, B2B or take rate", hit ? "pos" : "neg"], ["Profitable from", be ? "Year " + be.y : "not in 6 years", "EBITDA positive", be ? "pos" : "neg"], ["LTV / CAC", (L / v.cac).toFixed(1) + "x", `${usd(L)} lifetime gross profit per patient`, L / v.cac >= 3 ? "pos" : "neg"]])
        + `<div class="os-bars">${Y.map((r, i) => `<div><div class="os-col" style="height:${(r.rev / mx) * 100}%">${seg.map(([k, , c]) => `<i style="flex:${Math.max(r[k], 1e-6)};background:${c};animation-delay:${i * 0.08}s"></i>`).join("")}</div><b style="bottom:calc(${(r.rev / mx) * 100}% + 4px)">${big(r.rev)}</b><span>Y${r.y}</span><em class="${r.ebitda >= 0 ? "pos" : "neg"}">${big(r.ebitda)}</em></div>`).join("")}<div class="os-100" style="bottom:${Math.min(100, (1e8 / mx) * 100)}%;${1e8 > mx ? "display:none" : ""}"><span>$100M</span></div></div>
        <div class="os-leg">${seg.map(([, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}<span>Bottom figure = EBITDA</span></div>
        <p class="os-x">Four revenue lines, one patient base. The marketplace commission funds acquisition; <b>employer and insurer contracts</b> bring patients with no ad spend and are what make $100M credible; clinic SaaS (booking, CRM, aftercare tools) adds recurring revenue that does not depend on patient volume. Growth slows each year (−15% decay) so the curve stays realistic.</p>`;
    } };
  B.market = { name: "Market sizing", icon: "🌍", keys: ["tamP", "tamV", "samS", "somS"], inputs: { tamP: ["Medical travellers worldwide a year (m)", 5, 40, 0.5, "m"], tamV: ["Average spend per trip", 2000, 15000, 250, "$"], samS: ["Share in our corridors (Europe, US, Gulf → TR, ES, PL, HU, MX, TH, IN)", 0.05, 0.6, 0.01, "%"], somS: ["Share we can win in 6 years", 0.005, 0.15, 0.005, "%"] },
    v0: { tamP: 20, tamV: 6000, samS: 0.3, somS: 0.03 },
    render(v) { const tam = v.tamP * 1e6 * v.tamV, sam = tam * v.samS, som = sam * v.somS, rev = som * 0.16;
      return `<div class="os-tam"><div style="--s:1"><b>${big(tam)}</b><span>TAM · all medical travel</span></div><div style="--s:${Math.sqrt(v.samS)}"><b>${big(sam)}</b><span>SAM · our corridors</span></div><div style="--s:${Math.sqrt(v.samS * v.somS) * 1.6}"><b>${big(som)}</b><span>SOM · GMV we win</span></div></div>`
        + kp([["Revenue at SOM", big(rev), "at 16% blended take incl. add-ons", rev >= 1e8 ? "pos" : ""], ["Patients at SOM", Math.round(som / v.tamV).toLocaleString("en-US"), "trips a year"]])
        + `<p class="os-x">Estimates of the medical-travel market vary widely (roughly $50bn to $100bn+ depending on what is counted). The sliders let you test the business against a conservative or a generous view. $100M of revenue needs about ${big(1e8 / 0.16)} of GMV: ${pc(1e8 / 0.16 / sam, 1)} of the corridors you selected.</p>`; } };
  const TW = { acc: ["Accreditation verified", 25], out: ["Published outcomes & complication rates", 25], rev: ["Verified patient reviews", 15], price: ["Price transparency (all-in quote)", 15], after: ["Aftercare & home-doctor handover", 10], resp: ["Response time & language support", 10] };
  B.trust = { name: "Trust Score", icon: "⭐", keys: Object.keys(TW).map((k) => "w_" + k).concat(Object.keys(TW).map((k) => "s_" + k)),
    inputs: Object.fromEntries([...Object.entries(TW).map(([k, [l]]) => ["w_" + k, ["Weight: " + l, 0, 40, 1, ""]]), ...Object.entries(TW).map(([k, [l]]) => ["s_" + k, ["Clinic score: " + l, 0, 100, 1, ""]])]),
    v0: Object.fromEntries([...Object.entries(TW).map(([k, [, w]]) => ["w_" + k, w]), ["s_acc", 90], ["s_out", 60], ["s_rev", 85], ["s_price", 75], ["s_after", 50], ["s_resp", 80]]),
    render(v) { const ks = Object.keys(TW), wt = ks.reduce((a, k) => a + v["w_" + k], 0) || 1, sc = ks.reduce((a, k) => a + v["w_" + k] * v["s_" + k], 0) / wt, tier = sc >= 80 ? ["Gold", "pos"] : sc >= 65 ? ["Verified", ""] : ["Not listed", "neg"];
      return `<div class="os-verdict"><div class="os-ring" style="--p:${sc}"><b>${Math.round(sc)}</b><small>trust</small></div><div><h3>${tier[0]} tier</h3><p>The Trust Score ranks clinics on evidence, not on ad spend. Clinics below 65 are not listed; Gold clinics get top placement and employer contracts. Weights are public, so clinics know exactly how to improve.</p></div></div>`
        + `<div class="os-tw">${ks.map((k) => `<div><span>${esc(TW[k][0])}</span><i style="--w:${v["s_" + k]}%"></i><b>${v["s_" + k]}</b><em>${pc(v["w_" + k] / wt)}</em></div>`).join("")}</div>
        <p class="os-x">Why this is the moat: outcomes data compounds. Every patient's recovery log (with consent) feeds complication rates per clinic and per procedure, which no competitor that only lists prices can copy.</p>`; } };
  B.pitch = { name: "Investor one-pager", icon: "📄", keys: [],
    render() { const v = BV, Y = proj(v), hit = Y.find((r) => r.rev >= 1e8), be = Y.find((r) => r.ebitda > 0), L = ltv(v);
      const txt = `MediBridge is the trusted booking layer for treatment abroad. Patients get an all-in price (procedure, travel, insurance, aftercare), verified clinics ranked by a public Trust Score, and support from first quote to recovery at home. Revenue comes from four lines: a ${pc(v.take)} marketplace commission on ${usd(v.aov)} average packages, add-ons (insurance, financing, travel), contracts with self-insured employers and insurers who save on planned surgery, and SaaS for clinics. On the current model we reach ${big(Y.at(-1).rev)} revenue in year 6${hit ? `, crossing $100M in year ${hit.y}` : ""}, with EBITDA positive from ${be ? "year " + be.y : "after year 6"} and LTV/CAC of ${(L / v.cac).toFixed(1)}x. The moat is outcomes data: recovery logs build complication rates per clinic that price-listing sites cannot copy.`;
      return `<div class="os-op"><div><h3>The problem</h3><p>Patients save 40–70% abroad but face opaque quotes, unverified clinics and no aftercare once home. Employers overpay for planned surgery.</p></div><div><h3>The product</h3><p>Search with all-in prices · Clinic check · Quote decoder · Trip timeline · Documents & visa · Care phrasebook · Recovery log · Home-doctor handover · Complication cover · Second opinions.</p></div><div><h3>Business model</h3><p>Commission ${pc(v.take)} · Add-ons ${usd(v.att)}/patient · Employer contracts ${big(v.empV)}/yr · Clinic SaaS ${usd(v.saas)}/yr.</p></div><div><h3>Traction plan</h3><p>Year 1: ${Math.round(v.pat0).toLocaleString("en-US")} patients, ${v.emp} employers, ${v.clin} clinics. Year 6: ${big(Y.at(-1).rev)} revenue.</p></div></div>
        <div class="os-mail"><div class="bar"><b>Elevator pitch</b><span class="sp"></span><button class="btn sm" id="pCopy" type="button">Copy</button><button class="btn sm" id="pCsv" type="button">Download model (CSV)</button></div><p id="pTxt">${esc(txt)}</p></div><p class="os-note">Illustrative model. Real programmes need medical, legal, insurance and regulatory review in each country.</p>`; },
    after() { $("pCopy").onclick = () => copy($("pTxt").textContent, "Pitch copied"); $("pCsv").onclick = () => { const Y = proj(BV); download("medibridge-model.csv", [["Year", "Patients", "GMV", "Commission", "Add-ons", "Employers", "SaaS", "Revenue", "Gross profit", "CAC spend", "Fixed costs", "EBITDA"], ...Y.map((r) => [r.y, Math.round(r.pat), ...["gmv", "mkt", "add", "ent", "sw", "rev", "gp", "cac", "opex", "ebitda"].map((k) => Math.round(r[k]))])].map((r) => r.join(",")).join("\n"), "text/csv"); }; } };
  const BSTATE = { market: { ...B.market.v0 }, trust: { ...B.trust.v0 } };

  /* ---------------- SHELLS ---------------- */
  function patient() {
    const root = $("osApp"); if (!root) return; let cur = store.get("mb_tab", "budget"); if (!T[cur]) cur = "budget";
    const steps = ["Plan", "Choose", "Book", "Travel", "Recover"];
    function draw() {
      const t = T[cur];
      root.innerHTML = `<div class="os-steps">${steps.map((s, i) => `<div class="${Object.values(T).some((x) => x.step === s && x === t) ? "on" : ""}"><span>${i + 1}</span>${s}</div>`).join("")}</div>
        <div class="os-wrap"><nav class="os-nav" aria-label="Patient tools">${Object.entries(T).map(([k, x]) => `<button data-tool="${k}" class="${k === cur ? "on" : ""}" type="button"><span>${x.icon}</span><b>${esc(x.name)}</b><em>${x.step}</em></button>`).join("")}</nav><div class="os-pane card pad" id="osPane">${t.html()}</div></div>`;
      if (t.run) t.run();
      const pane = $("osPane");
      pane.oninput = pane.onchange = (e) => { pane.classList.add("still"); if (e.target.dataset.doc != null) { const s = store.get("mb_docs", {}); s[e.target.dataset.doc] = e.target.checked; store.set("mb_docs", s); } if (cur === "budget" || cur === "plan" || cur === "docs") t.run(); };
      pane.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (/Go$/.test(b.id) && t.go) t.go(); if (b.id === "rClr") { store.set("mb_rec", []); t.run(); } if (b.id === "rDl") { const L = store.get("mb_rec", []); download("recovery-log.csv", [["Day", "Pain", "Temp", "Wound", "Other"], ...L.map((x) => [x.d, x.p, x.t, x.w, x.o])].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n"), "text/csv"); } };
    }
    root.onclick = (e) => { const b = e.target.closest("[data-tool]"); if (b) { cur = b.dataset.tool; store.set("mb_tab", cur); draw(); $("osPane").scrollIntoView({ behavior: "smooth", block: "nearest" }); } };
    draw();
  }
  function business() {
    const root = $("bizApp"); if (!root) return; let cur = "growth";
    const fmtv = (d, v) => (d[4] === "%" ? pc(v, v < 0.1 ? 1 : 0) : d[4] === "$" ? big(v) : d[4] === "m" ? v + "m" : Math.round(v).toLocaleString("en-US"));
    function draw() {
      root.classList.remove("still"); const b = B[cur], inp = b.inputs || BIN, v = cur === "growth" || cur === "pitch" ? BV : BSTATE[cur];
      root.innerHTML = `<div class="labtabs os-btabs">${Object.entries(B).map(([k, x]) => `<button data-b="${k}" class="${k === cur ? "on" : ""}" type="button"><span>${x.icon}</span>${esc(x.name)}</button>`).join("")}</div>
        <div class="os-biz${b.keys.length ? "" : " full"}">${b.keys.length ? `<div class="os-in">${b.keys.map((k) => { const d = inp[k]; return `<label class="os-sl"><span>${esc(d[0])}</span><b data-o="${k}">${fmtv(d, v[k])}</b><input type="range" data-k="${k}" min="${d[1]}" max="${d[2]}" step="${d[3]}" value="${v[k]}"></label>`; }).join("")}${cur === "growth" ? `<div class="os-pre"><button data-pre="lean" type="button">Lean</button><button data-pre="base" type="button">Base</button><button data-pre="b2b" type="button">B2B-led</button></div>` : ""}</div>` : ""}<div class="os-bout" id="bizOut">${b.render(v)}</div></div>`;
      if (b.after) b.after();
    }
    root.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; const b = B[cur], inp = b.inputs || BIN, v = cur === "growth" ? BV : BSTATE[cur]; v[k] = +e.target.value; root.classList.add("still"); root.querySelector(`[data-o="${k}"]`).textContent = fmtv(inp[k], v[k]); $("bizOut").innerHTML = b.render(v); if (cur === "growth") store.set("mb_biz2", BV); };
    root.onclick = (e) => {
      const t = e.target.closest("[data-b]"); if (t) { cur = t.dataset.b; draw(); return; }
      const p = e.target.closest("[data-pre]"); if (p) { const P = { lean: { ...BV0, pat0: 600, grow: 0.8, emp: 1, clin: 15, opex: 700000 }, base: BV0, b2b: { ...BV0, emp: 10, empG: 1.5, empV: 120000, clin: 80 } }; Object.assign(BV, P[p.dataset.pre]); store.set("mb_biz2", BV); draw(); }
    };
    draw();
  }
  patient(); business();
})();

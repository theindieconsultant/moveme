// ===== tunes from there (for now) + hear it from them (once ~30 real notes are in) =====
// OPT "t" = tunes from there, a YouTube song from an artist tied to the city. OPT "c" = hear it from them, big words (the chosen design).
// "a" and "b" are the two designs that weren't picked.
// The button above the map plays a short note about a real place. Notes that match this visitor come first, then the rest at random:
//   3 · same city as "where are you now?", a place they're curious about, or a place they brought up with Monie
//   2 · same state as any of those
//   1 · fits what they picked or talked about (setting, love, food, beach…)
//   0 · anywhere on the map
// Nothing repeats until every note has been heard. What they tell Monie is boiled down to place + topic words and stays in this browser.
window.HEAR = (() => {
  // The test bar shows on the test branch and Claude's preview only, never on the live site.
  const CLIPS = typeof HEAR_CLIPS === "undefined" ? [] : HEAR_CLIPS;   // the sample voice notes aren't shipped to the live site
  const PREVIEW = CLIPS.length > 0 && (/githack/.test(location.hostname) || /Hear it test/.test((document.querySelector('meta[name="mm-source"]') || {}).content || ""));
  const $ = (s, r = document) => r.querySelector(s), esc2 = t => String(t).replace(/'/g, "’").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ss = { get(k){ try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v){ try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, small = () => innerWidth < 960;
  let OPT = PREVIEW && ["t", "c"].includes(ss.get("hear-opt")) ? ss.get("hear-opt") : "t", WHO = (PREVIEW && ss.get("hear-who")) || "me", LOCAL = false;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- who's listening ----------
  const TOPICS = { love: /\b(dat(e|es|ing)|love|single|partner|relationship)\b/, community: /\b(friends?|community|neighbou?rs?|lonely)\b/, beach: /\b(beach(es)?|ocean|surf\w*)\b/,
    mountains: /\b(mountains?|ski\w*)\b/, outdoors: /\b(hik(e|es|ing)|outdoors?|nature|trails?|camping)\b/, trees: /\b(trees?|forests?|woods)\b/, lakes: /\b(lakes?|rivers?)\b/,
    food: /\b(food\w*|restaurants?|eat|eating)\b/, city: /\b(skylines?|downtown|big city|nightlife)\b/, tech: /\b(tech|software|developer|engineer)\b/, walkable: /\bwalk(able|ing)\b/ };
  const SAY = { love: "dating", community: "finding your people", beach: "beaches", mountains: "mountains", outdoors: "the outdoors", trees: "trees & trails", lakes: "lakes & rivers", food: "food", city: "city life", tech: "tech", walkable: "walkable places" };
  const SCENE = { "Mountains": "mountains", "Beach fronts": "beach", "City skylines": "city", "Trees & Trails": "trees", "Lakes & Rivers": "lakes" };
  const stName = st => (byAbbr[st] ? byAbbr[st].s.name : st);
  const PERSONAS = {
    me: null, fresh: { home: "", places: [], said: [], topics: [] },
    home: { home: "Denver, CO", places: [], said: [], topics: [] },
    curious: { home: "Austin, TX", places: ["Seattle, WA", "Colorado"], said: [], topics: [] },
    monie: { home: "", places: [], said: ["atlanta"], topics: ["food"] },
    beach: { home: "", places: [], said: [], topics: [], scene: "Beach fronts" }
  };
  const KEY = "mm-hear-said";
  function heard(text){   // called for each message a visitor types to Monie
    const t = " " + String(text || "").toLowerCase() + " ", m = LS.get(KEY) || { said: [], topics: [] };
    CLIPS.concat(HEAR_TUNES).forEach(c => { if (hits(t, c.city) && !m.said.includes(c.city)) m.said.push(c.city); });
    Object.values(byAbbr).forEach(({ s }) => { if (hits(t, s.name) && !m.said.includes(s.name)) m.said.push(s.name); });
    for (const k in TOPICS) if (TOPICS[k].test(t) && !m.topics.includes(k)) m.topics.push(k);
    if (m.said.length || m.topics.length) LS.set(KEY, { said: m.said.slice(-12), topics: m.topics.slice(-8) });
  }
  const NICK = { "philadelphia": "philly", "minneapolis": "twin cities", "atlanta": "atl" };
  const hits = (t, name) => { const n = name.toLowerCase(); return [n, NICK[n]].some(x => x && new RegExp("\\b" + x.replace(/\./g, "\\.") + "\\b").test(String(t).toLowerCase())); };
  // landmarks on their quiz bucket list lead to a city (when there's a tune for it) or a state
  const LANDS = { canyon: ["the Grand Canyon", "AZ"], liberty: ["the Statue of Liberty", "NY", "New York"], goldengate: ["the Golden Gate Bridge", "CA", "San Francisco"], yellowstone: ["Yellowstone", "WY"], rushmore: ["Mount Rushmore", "SD"], niagara: ["Niagara Falls", "NY"], frenchq: ["the French Quarter", "LA"], needle: ["the Space Needle", "WA", "Seattle"], arch: ["the Gateway Arch", "MO", "St. Louis"], everglades: ["the Everglades", "FL"], crater: ["Crater Lake", "OR"], maroon: ["Maroon Bells", "CO"], alamo: ["the Alamo", "TX"], bean: ["the Bean", "IL", "Chicago"], bell: ["the Liberty Bell", "PA", "Philadelphia"], lincoln: ["the Lincoln Memorial", "DC", "Washington"], hollywood: ["the Hollywood Sign", "CA", "Los Angeles"], vegas: ["the Las Vegas Strip", "NV", "Las Vegas"], smoky: ["the Great Smoky Mountains", "TN"] };
  const saved = () => ["love", "jobs"].map(k => getRes(k)).concat(LS.get("mm-quiz-draft")).filter(Boolean);   // finished quizzes, plus one they started and left
  function visitor(){
    if (PERSONAS[WHO]) return PERSONAS[WHO];
    const rs = saved(), m = LS.get(KEY) || {}, mm = LS.get("mm-monie-mem") || {};
    return { homes: rs.map(r => r.home).filter(Boolean), places: rs.flatMap(r => (r.places || []).map(p => typeof p === "string" ? p : p.label || p.value || "")),
      said: (m.said || []).concat(mm.pull && mm.pull.place ? [mm.pull.place] : []), topics: m.topics || [], lived: rs.flatMap(r => r.lived || []), bucket: rs.flatMap(r => Object.entries(r.landmarks || {}).filter(e => e[1] === "bucket").map(e => LANDS[e[0]])).filter(Boolean), scene: (rs.find(r => r.scene) || {}).scene, love: rs.some(r => r.reason === "love") };
  }
  function match(c, v){
    const homes = v.homes || (v.home ? [v.home] : []), src = [[homes, "because you live in "], [v.places, "because you’re curious about "], [v.said, "because you told Monie about "], [v.lived || [], "because you’ve lived in "]], lands = v.bucket || [];
    for (const [list, why] of src) if (list.some(p => hits(p, c.city) && !(/, *([A-Z]{2})$/.test(p) && RegExp.$1 !== c.st))) return [3, why + c.city];
    const here = lands.find(l => l[2] === c.city); if (here) return [3, `because ${here[0]} is on your bucket list`];
    const inState = p => { const m = /, *([A-Z]{2})$/.exec(p); return m ? m[1] === c.st : hits(p, stName(c.st)); };
    for (const [list, why] of src) if (list.some(inState)) return [2, why + stName(c.st)];
    const near = lands.find(l => l[1] === c.st && !(l[2] && HEAR_TUNES.some(t => t.city === l[2]))); if (near) return [2, `because ${near[0]} ${/(Bells|Falls|Mountains|Everglades)$/.test(near[0]) ? "are" : "is"} on your bucket list`];
    if (OPT === "t" && v.scene && strongSets(c.city, c.st).includes(v.scene)) return [1, "because you picked " + SET_LABEL[v.scene]];
    if (v.scene && c.tags.includes(SCENE[v.scene])) return [1, "because you picked " + SAY[SCENE[v.scene]]];
    const t = v.topics.find(k => c.tags.includes(k)); if (t) return [1, "because you told Monie about " + SAY[t]];
    if (v.love && c.tags.includes("love")) return [1, "because you’re moving for love"];
    if (OPT === "t" && pinEls.some(p => p.c.name === c.city && p.c.st === c.st)) return [.5, "on the map right now"];   // the 10 cities glowing on the current list
    return [0, "a random stop on the map"];
  }
  const played = new Set(); let past = [];
  function pick(){
    const ALL = OPT === "t" ? HEAR_TUNES : CLIPS; let pool = ALL.filter(c => !played.has(c.id));
    if (!pool.length) { played.clear(); pool = ALL.filter(c => !cur || c.id !== cur.id); }
    const v = visitor(), r = shuffle(pool.map(c => ({ c, m: match(c, v) }))).sort((a, b) => b.m[0] - a.m[0])[0];
    return Object.assign({}, r.c, { why: r.m[1] });
  }

  // ---------- the three buttons ----------
  const TRI = "M-7 -10 L11 0 L-7 10 Z";
  const PIN = "M38 82 C30 70 6 58 6 36 A32 32 0 0 1 70 36 C70 58 46 70 38 82 Z";
  const bars = (xs, hs, y, col) => xs.map((x, i) => `<rect class="bar" x="${x}" y="${y - hs[i] / 2}" width="5.5" height="${hs[i]}" rx="2.75" fill="${col}"/>`).join("");
  const LOGO = {
    a: `<span class="ic"><svg viewBox="0 0 76 88" width="100%" height="100%" aria-hidden="true"><path class="sh" d="${PIN}" transform="translate(4 4)"/><path class="ol" d="${PIN}" fill="#D4F25A"/>${bars([17, 26.5, 36, 45.5, 55], [14, 30, 42, 24, 12], 36, "#1B1B2F")}</svg></span><span class="tx"><b>hear it</b><b>from them</b></span>`,
    b: `<svg viewBox="0 0 132 132" width="100%" height="100%" aria-hidden="true"><circle class="sh" cx="70" cy="70" r="61"/><circle class="ol" cx="66" cy="66" r="61" fill="#FF8A65"/><g class="spin"><path id="hearRingP" d="M66 66 m0 44.5 a44.5 44.5 0 1 1 .01 0" fill="none"/><text textLength="272" lengthAdjust="spacing"><textPath href="#hearRingP" startOffset="1.5">hear it from them  •  </textPath></text></g><g class="mid"><circle class="ol" cx="66" cy="66" r="31" fill="#2F4BFF"/><path d="${TRI}" transform="translate(66 66) scale(1.25)" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></g></svg>`,
    c: `<svg viewBox="0 0 226 104" width="100%" height="100%" aria-hidden="true"><g class="b1"><path class="sh" d="M20 4 H124 a16 16 0 0 1 16 16 V34 a16 16 0 0 1 -16 16 H36 L18 64 L22 50 H20 a16 16 0 0 1 -16 -16 V20 a16 16 0 0 1 16 -16 Z" transform="translate(3.5 3.5)"/><path class="ol" d="M20 4 H124 a16 16 0 0 1 16 16 V34 a16 16 0 0 1 -16 16 H36 L18 64 L22 50 H20 a16 16 0 0 1 -16 -16 V20 a16 16 0 0 1 16 -16 Z" fill="#2F4BFF"/><text x="72" y="34.5" text-anchor="middle" fill="#fff">hear it</text></g>
      <g class="b2"><path class="sh" d="M60 42 H202 a16 16 0 0 1 16 16 V72 a16 16 0 0 1 -16 16 H200 L206 101 L186 88 H60 a16 16 0 0 1 -16 -16 V58 a16 16 0 0 1 16 -16 Z" transform="translate(3.5 3)"/><path class="ol" d="M60 42 H202 a16 16 0 0 1 16 16 V72 a16 16 0 0 1 -16 16 H200 L206 101 L186 88 H60 a16 16 0 0 1 -16 -16 V58 a16 16 0 0 1 16 -16 Z" fill="#D4F25A"/><text x="131" y="72.5" text-anchor="middle" fill="#1B1B2F" textLength="138" lengthAdjust="spacingAndGlyphs">from them</text></g>
      <g><circle class="ol" cx="168" cy="24" r="18" fill="#FF8A65"/><path d="${TRI}" transform="translate(168 24) scale(.72)" fill="#1B1B2F" stroke="#1B1B2F" stroke-width="3" stroke-linejoin="round"/></g></svg>`,
    t: `<svg viewBox="0 0 226 104" width="100%" height="100%" aria-hidden="true"><g class="b1"><path class="sh" d="M20 4 H124 a16 16 0 0 1 16 16 V34 a16 16 0 0 1 -16 16 H36 L18 64 L22 50 H20 a16 16 0 0 1 -16 -16 V20 a16 16 0 0 1 16 -16 Z" transform="translate(3.5 3.5)"/><path class="ol" d="M20 4 H124 a16 16 0 0 1 16 16 V34 a16 16 0 0 1 -16 16 H36 L18 64 L22 50 H20 a16 16 0 0 1 -16 -16 V20 a16 16 0 0 1 16 -16 Z" fill="#2F4BFF"/><text x="72" y="34.5" text-anchor="middle" fill="#fff">tunes</text></g>
      <g class="b2"><path class="sh" d="M60 42 H202 a16 16 0 0 1 16 16 V72 a16 16 0 0 1 -16 16 H200 L206 101 L186 88 H60 a16 16 0 0 1 -16 -16 V58 a16 16 0 0 1 16 -16 Z" transform="translate(3.5 3)"/><path class="ol" d="M60 42 H202 a16 16 0 0 1 16 16 V72 a16 16 0 0 1 -16 16 H200 L206 101 L186 88 H60 a16 16 0 0 1 -16 -16 V58 a16 16 0 0 1 16 -16 Z" fill="#D4F25A"/><text x="131" y="72.5" text-anchor="middle" fill="#1B1B2F" textLength="146" lengthAdjust="spacingAndGlyphs">from there</text></g>
      <g><circle class="ol" cx="168" cy="24" r="18" fill="#FF8A65"/><path d="M163.5 31V16.5l10-2.5v14.5" fill="none" stroke="#1B1B2F" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="160.5" cy="31" rx="4" ry="3.2" fill="#1B1B2F"/><ellipse cx="170.5" cy="28.5" rx="4" ry="3.2" fill="#1B1B2F"/></g></svg>`
  };
  const btn = document.createElement("button"); btn.type = "button"; btn.id = "hearBtn"; btn.setAttribute("aria-label", "Hear it from them: play a short audio note about a place on the map"); btn.setAttribute("aria-haspopup", "dialog");
  document.querySelector("#mapView > header").appendChild(btn);
  function drawBtn(){ btn.className = "hear-btn hear-" + (OPT === "t" ? "c" : OPT); btn.setAttribute("aria-label", OPT === "t" ? "Tunes from there: play a song from an artist tied to a city on the map" : "Hear it from them: play a short audio note about a place on the map"); btn.innerHTML = LOGO[OPT]; }
  btn.addEventListener("click", () => box ? close() : open());

  // ---------- sound ----------
  const au = new Audio(); au.preload = "auto";
  let cur = null, box = null, scrim = null, spot = null, raf = 0, words = [], wave = [], tuneT = 0, silent = null, dead = false;
  const now = () => silent ? Math.min(cur.sec, silent.at + (silent.run ? (performance.now() - silent.t0) / 1000 : 0)) : au.currentTime;
  const running = () => silent ? silent.run && now() < cur.sec : !au.paused && !au.ended;
  function play(){
    if (silent) { if (now() >= cur.sec) silent.at = 0; silent.run = true; silent.t0 = performance.now(); sync(); return; }
    if (au.ended) au.currentTime = 0;
    const p = au.play(); if (p) p.catch(e => { if (e.name === "NotSupportedError") goSilent(); sync(); });
  }
  function pause(){ if (silent) { silent.at = now(); silent.run = false; } else au.pause(); sync(); }
  function goSilent(){   // no sound available: the captions still play
    if (silent || !box) return; silent = { at: 0, run: true, t0: performance.now() };
    const s = $(".smp", box); if (s) s.textContent = "The sound didn’t load, so here are the captions on their own."; sync();
  }
  au.addEventListener("error", () => { if (cur) goSilent(); });
  ["play", "pause", "ended", "playing"].forEach(e => au.addEventListener(e, () => sync()));
  function seek(t){ t = Math.max(0, Math.min(cur.sec - .05, t)); if (silent) { silent.at = t; silent.t0 = performance.now(); } else try { au.currentTime = t; } catch (e) {} paint(); }
  function hiss(ms){   // a breath of radio static while the dial moves
    try { const C = hiss.c || (hiss.c = new (window.AudioContext || window.webkitAudioContext)()); C.resume(); const n = C.sampleRate * ms / 1000, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n); const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); f.type = "bandpass"; f.frequency.value = 1500; g.gain.value = .07; s.buffer = b; s.connect(f).connect(g).connect(C.destination); s.start(); } catch (e) {}
  }

  // ---------- captions, word by word ----------
  function capHTML(c){
    const w = c.w.split(" "), span = i => `<span class="w" data-i="${i}">${esc2(w[i])}</span>`;
    if (OPT !== "c") return `<span class="in">${w.map((_, i) => span(i)).join(" ")}</span>`;
    const ph = [[]]; w.forEach((x, i) => { const p = ph[ph.length - 1]; p.push(i); const n = p.length, left = w.length - i - 1; if ((/[.?!]$/.test(x) && n >= 3 && left > 2) || (/,$/.test(x) && n >= 5 && left > 2) || (n >= 9 && left > 3)) ph.push([]); });
    return ph.filter(p => p.length).map(p => `<span class="ph">${p.map(span).join(" ")}</span>`).join("");
  }
  function paint(){
    if (!box) return;
    const t = now(), over = t >= cur.sec - .08 || (!silent && au.ended); let k = -1; while (k + 1 < cur.t.length && cur.t[k + 1] <= t + .04) k++;
    words.forEach((w, i) => { w.classList.toggle("done", over || i < k); w.classList.toggle("cur", !over && i === k); });
    const on = over ? wave.length : Math.floor(t / cur.sec * wave.length); wave.forEach((b, i) => b.classList.toggle("on", i < on));
    $(".time", box).textContent = "0:" + String(Math.max(0, Math.ceil(cur.sec - (over ? cur.sec : t)))).padStart(2, "0");
    $(".wave", box).setAttribute("aria-valuenow", Math.round(over ? cur.sec : t));
    const w = words[Math.max(0, k)];
    if (OPT === "c") { const ph = w.parentNode; if (!ph.classList.contains("on")) { box.querySelectorAll(".ph").forEach(p => p.classList.toggle("on", p === ph)); } }
    if (OPT === "b") { const inn = w.parentNode, lh = parseFloat(getComputedStyle(inn).lineHeight) || 30, line = Math.round(w.offsetTop / lh), last = Math.round(inn.offsetHeight / lh) - 3; inn.style.transform = `translateY(${-Math.max(0, Math.min(last, line - 1)) * lh}px)`; }
  }
  function sync(){
    if (!box) return; const r = running(); box.classList.toggle("playing", r); if (spot) spot.classList.toggle("live", r);
    $(".pp", box).setAttribute("aria-label", r ? "Pause" : "Play"); cancelAnimationFrame(raf); paint();
    if (r) { const tick = () => { paint(); if (box && running()) raf = requestAnimationFrame(tick); else if (silent) { silent.at = now(); silent.run = false; sync(); } }; raf = requestAnimationFrame(tick); }
  }

  // ---------- the players ----------
  const PP = `<button class="pp" type="button" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M7 4.5v15l12-7.5z"/><path class="pa" d="M6 5h4.2v14H6zM13.8 5H18v14h-4.2z"/></svg></button>`;
  const CL = `<button class="cl" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20"/></svg></button>`;
  const SMP = `<p class="smp">Sample clip for the mockup: made-up words, computer voice.</p>`;
  const waveH = c => `<div class="wave" role="slider" tabindex="0" aria-label="Position in the note" aria-valuemin="0" aria-valuemax="${Math.round(c.sec)}">${[...c.wave].map(n => `<i style="height:${14 + n * 9.5}%"></i>`).join("")}</div><span class="time"></span>`;
  const goB = c => c.listed ? `<button class="go" type="button">see ${esc2(c.city)} up close</button>` : "";
  function shapeSVG(c, cls, dot){
    const p = $(`#map .st[data-abbr="${c.st}"] path`); if (!p) return "";
    const b = p.getBBox(), m = Math.max(b.width, b.height) * .06;
    return `<svg class="${cls}" viewBox="${b.x - m} ${b.y - m} ${b.width + 2 * m} ${b.height + 2 * m}" aria-hidden="true"><path d="${p.getAttribute("d")}"/>${dot ? `<circle cx="${c.x}" cy="${c.y}" r="${Math.max(b.width, b.height) * .045}"/>` : ""}</svg>`;
  }
  const place = c => `${esc2(c.city)}, ${esc2(stName(c.st))}`;
  const BODY = {
    a: c => `<span class="tail"></span>${CL}${shapeSVG(c, "hs", true)}<div><h2>${place(c)}</h2><p class="why" style="margin-top:6px">${esc2(c.why)}</p></div><p class="cap">${capHTML(c)}</p><div class="ctl">${PP}${waveH(c)}</div><div class="row"><button class="nx" type="button">hear another</button>${goB(c)}</div>${SMP}`,
    b: c => `${CL}<div class="top">move me road radio</div><div class="dial" aria-hidden="true"><div class="strip">${DIAL.map(d => `<span data-id="${d.id}">${esc2(d.city)}</span>`).join("")}</div><div class="needle"></div></div><div class="scr"><div><h2>${place(c)}</h2><p class="why" style="margin-top:6px">${esc2(c.why)}</p></div><p class="cap">${capHTML(c)}</p></div><div class="ctl"><button class="sk pv" type="button" aria-label="Previous note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h3.5v16H4zM21 4v16L8.5 12z"/></svg></button>${PP}<button class="sk nx2" type="button" aria-label="Next note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4H20v16h-3.5zM3 4v16l12.5-8z"/></svg></button>${waveH(c)}</div><div class="row">${SMP}${goB(c)}</div>`,
    c: c => `${shapeSVG(c, "shape")}${CL}<div class="hd"><h2>${place(c)}</h2><p class="why">${esc2(c.why)}</p></div><p class="cap">${capHTML(c)}</p><div class="ft"><div class="ctl">${PP}${waveH(c)}</div><div class="row"><button class="nx" type="button">hear another</button>${goB(c)}</div>${SMP}</div>`
  };
  const DIAL = CLIPS.slice().sort((a, b) => a.x - b.x);   // stations run west to east

  function markSpot(c){
    if (spot) spot.remove(); const NS = "http://www.w3.org/2000/svg", R = 46 / lastScale, S = byAbbr[c.st].s, X = c.x + S.dx * lastSpread, Y = c.y + S.dy * lastSpread;   // states sit slightly apart, so pins shift with them
    spot = document.createElementNS(NS, "g"); spot.setAttribute("class", "hear-spot");
    spot.innerHTML = `<circle class="r" cx="${X}" cy="${Y}" r="${R}"/>`.repeat(3) + `<circle class="d" cx="${X}" cy="${Y}" r="${10 / lastScale}"/><circle class="e" cx="${X}" cy="${Y}" r="${5 / lastScale}"/>`; svg.appendChild(spot);
  }
  function placeA(c){   // desktop: hang the bubble off the city, and bring both into view
    if (!box || OPT !== "a" || small()) return;
    const st = document.getElementById("stage").getBoundingClientRect(), d = spot.querySelector(".d").getBoundingClientRect(), x = d.left + d.width / 2 - st.left, y = d.top + d.height / 2 - st.top;
    const w = 400, h = box.offsetHeight, right = x + 34 + w <= st.width; box.classList.toggle("right", right); box.classList.toggle("left", !right);
    const top = Math.max(-40, Math.min(st.height - h - 8, y - h * .42)); box.style.left = (right ? x + 34 : Math.max(0, x - 34 - w)) + "px"; box.style.top = top + "px";
    const ty = Math.max(22, Math.min(h - 48, y - top - 13)); $(".tail", box).style.top = ty + "px"; box.style.transformOrigin = `${right ? 0 : 100}% ${ty}px`;
    const a = st.top + Math.min(top, y - 30), b = st.top + Math.max(top + h, y + 30), dy = b > innerHeight - 16 ? Math.min(b - innerHeight + 16, a - 16) : a < 16 ? a - 16 : 0;
    if (Math.abs(dy) > 2) scrollBy({ top: dy, behavior: calm() ? "auto" : "smooth" });
  }
  function placeB(){   // desktop: keep the whole radio in view, clear of the ask Monie button
    if (!box || OPT !== "b" || small()) return;
    const h = box.offsetHeight, top = document.getElementById("stage").getBoundingClientRect().top - 104, dy = top + h - (innerHeight - 88);
    if (dy > 2) scrollBy({ top: Math.min(dy, Math.max(0, top - 12)), behavior: calm() ? "auto" : "smooth" });
  }
  // ---------- tunes from there ----------
  const NOEMBED = /Hear it test/.test(($('meta[name="mm-source"]') || {}).content || "");   // Claude's preview can't load YouTube, so it shows a stand-in
  function showTune(c, first){
    cur = c; played.add(c.id); if (first || !box) build(); box.classList.add("hp-c");
    const s = LOCAL ? c.local : c, url = "https://www.youtube.com/watch?v=" + s.id, title = `${s.artist}, ${s.song}`;
    box.setAttribute("aria-label", `A song from ${c.city}, ${stName(c.st)}: ${title}`);
    box.innerHTML = `${shapeSVG(c, "shape")}${CL}<div class="hd"><h2>${place(c)}</h2><p class="why">${esc2(c.why)}</p></div>
      <div class="tn"><div class="tn-w"><p class="cap"><span class="w done">${c.st === "DC" ? "DC" : esc2(c.city)} ${LOCAL ? "also sounds" : "sounds"} like</span> <span class="w cur">${esc2(s.artist)}</span></p><p class="tn-l">${esc2(s.line)}</p></div>
      <div class="tn-v">${NOEMBED ? `<a class="tn-x" href="${url}" target="_blank" rel="noopener"><b>${esc2(s.song)}</b><span>The YouTube player sits here on the real site. Claude’s preview can’t load it, so tap to play this one on YouTube.</span></a>`
        : `<iframe src="https://www.youtube-nocookie.com/embed/${s.id}?autoplay=1&playsinline=1&rel=0" title="${esc2(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`}</div></div>
      <div class="ft"><div class="row"><button class="nx" type="button">next city</button><button class="lk" type="button">${LOCAL ? "show me the big names" : "show me lesser known artists"}</button></div>
      <div class="row">${goB(c)}<a class="go yt" href="${url}" target="_blank" rel="noopener">${esc2(s.song)} on YouTube</a></div></div>`;
    $(".nx", box).focus({ preventScroll: true });
  }
  function show(c, first){
    if (OPT === "t") return showTune(c, first);
    const prev = cur; cur = c; played.add(c.id); if (first || !box) { build(); first = true; }
    box.innerHTML = BODY[OPT](c); box.setAttribute("aria-label", `Audio note about ${c.city}, ${stName(c.st)}`);
    if (OPT === "a" && !first && !calm()) { box.style.animation = "none"; void box.offsetWidth; box.style.animation = ""; }
    words = [...box.querySelectorAll(".w")]; wave = [...box.querySelectorAll(".wave i")];
    const fit = $('.map-ctrl [data-z="fit"]'); let wait = 0; if (OPT === "a" && !small() && fit && !fit.disabled) { fit.click(); wait = 320; }
    markSpot(c); placeA(c); placeB(); if (wait) { box.style.visibility = "hidden"; setTimeout(() => { if (cur !== c || !box) return; markSpot(c); placeA(c); box.style.visibility = ""; $(".pp", box).focus({ preventScroll: true }); sync(); }, wait); }
    clearTimeout(tuneT); silent = null; au.pause(); au.src = `hear/audio/${c.id}.mp3`;
    if (OPT === "b") {
      const strip = $(".strip", box), W = strip.firstElementChild.offsetWidth, at = id => -(DIAL.findIndex(d => d.id === id) + .5) * W, ms = calm() ? 0 : 850;
      strip.style.transition = "none"; strip.style.transform = `translateX(${at(prev && prev.id !== c.id ? prev.id : DIAL[Math.floor(DIAL.length / 2)].id)}px)`; void strip.offsetWidth; strip.style.transition = "";
      strip.style.transform = `translateX(${at(c.id)}px)`; $(`[data-id="${c.id}"]`, strip).classList.add("on");
      if (ms) { box.classList.add("tuning"); hiss(ms); au.muted = true; const p = au.play(); if (p) p.catch(() => {}); }   // started inside the tap, so phones allow the sound after the dial settles
      tuneT = setTimeout(() => { if (cur !== c || !box) return; box.classList.remove("tuning"); au.pause(); try { au.currentTime = 0; } catch (e) {} au.muted = false; play(); }, ms);
    } else { au.muted = false; play(); }
    sync(); $(".pp", box).focus({ preventScroll: true });
  }
  function swap(){ showTune(cur); $(".lk", box).focus({ preventScroll: true }); }   // same city, other artist. "next city" stays in the chosen mode
  function next(){ if (cur) past.push(cur); show(pick()); }
  function build(){
    kill(); box = document.createElement("div"); box.className = "hp hp-" + OPT; box.setAttribute("role", "dialog");
    const full = OPT === "c" || OPT === "t", modal = full || small(); if (modal) box.setAttribute("aria-modal", "true");
    if (modal && !full) { scrim = document.createElement("div"); scrim.className = "hp-scrim"; scrim.addEventListener("click", close); document.body.appendChild(scrim); }
    (modal ? document.body : document.getElementById("stage")).appendChild(box); if (modal) document.body.classList.add("locked"); box._modal = modal; document.body.classList.toggle("hear-a-on", OPT === "a"); document.body.classList.toggle("hear-b-on", OPT === "b");
    box.addEventListener("click", e => {
      const q = s => e.target.closest(s);
      if (q(".cl")) close(); else if (q(".lk")) { LOCAL = !LOCAL; swap(); } else if (q(".pp")) running() ? pause() : play(); else if (q(".nx,.nx2")) next();
      else if (q(".pv")) { if (now() > 3 || !past.length) { seek(0); play(); } else show(past.pop()); }
      else if (q("button.go")) { const c = cur, p = pinEls.find(p => p.c.name === c.city && p.c.st === c.st), g = p ? p.g : document.createElementNS("http://www.w3.org/2000/svg", "g"); close(); openCity({ name: c.city, st: c.st, x: c.x, y: c.y }, g); }
      else if (q(".wave")) { const r = q(".wave").getBoundingClientRect(); seek((e.clientX - r.left) / r.width * cur.sec); }
    });
    box.addEventListener("keydown", e => {
      if (e.target.closest(".wave") && /Arrow(Left|Right)/.test(e.key)) { e.preventDefault(); seek(now() + (e.key === "ArrowRight" ? 2 : -2)); }
      if (e.key === "Tab" && box._modal) { const f = [...box.querySelectorAll("button,a[href],iframe,[tabindex='0']")], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
  }
  function kill(){ document.body.classList.remove("hear-a-on", "hear-b-on"); if (box) { if (box._modal) document.body.classList.remove("locked"); box.remove(); box = null; } if (scrim) { scrim.remove(); scrim = null; } if (spot) { spot.remove(); spot = null; } }
  function open(){ show(pick(), true); }
  function close(){ clearTimeout(tuneT); cancelAnimationFrame(raf); au.pause(); silent = null; if (cur) past.push(cur); kill(); btn.focus({ preventScroll: true }); }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && box) { e.stopPropagation(); close(); } }, true);
  let rz = innerWidth; addEventListener("resize", () => { if (!box || innerWidth === rz) return; const flip = (rz < 960) !== small(); rz = innerWidth; if (flip) close(); else if (OPT !== "t") setTimeout(() => { if (box) { markSpot(cur); placeA(cur); sync(); } }, 200); });
  ["navAbout", "mmAbout"].forEach(id => { const n = document.getElementById(id); if (n) n.addEventListener("click", () => { if (box) close(); }); });

  // ---------- preview bar ----------
  if (PREVIEW) {
    const bar = document.createElement("div"); bar.className = "hear-pv"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Test preview controls");
    bar.innerHTML = `<span class="t">test preview</span><div class="seg">${[["t", "for now: tunes from there"], ["c", "later: hear it from them"]].map(([k, t]) => `<button type="button" data-o="${k}">${t}</button>`).join("")}</div>
      <label>visitor <select id="hearWho"><option value="me">me (my own quiz + Monie chat)</option><option value="fresh">brand new, no answers yet</option><option value="home">lives in Denver</option><option value="curious">curious about Seattle + Colorado</option><option value="monie">told Monie about Atlanta + food</option><option value="beach">picked beach fronts</option></select></label>`;
    document.body.insertBefore(bar, document.body.firstChild);
    const mark = () => bar.querySelectorAll("[data-o]").forEach(b => b.setAttribute("aria-pressed", b.dataset.o === OPT));
    bar.addEventListener("click", e => { const b = e.target.closest("[data-o]"); if (!b) return; if (box) close(); played.clear(); past = []; OPT = b.dataset.o; ss.set("hear-opt", OPT); mark(); drawBtn(); });
    const sel = $("#hearWho", bar); sel.value = WHO; sel.addEventListener("change", () => { if (box) close(); WHO = sel.value; ss.set("hear-who", WHO); played.clear(); past = []; });
    mark();
  }
  drawBtn();
  // Hidden on a first visit. It appears once they've answered at least one quiz question (or finished the quiz, there or with Monie).
  function refresh(){
    const on = PREVIEW || saved().length > 0; if (mqIsOpen || btn.hidden === !on) return;   // while the quiz is up it waits, then pops in when it closes
    btn.hidden = !on; btn.classList.toggle("in", on); resize();   // the map refits around it
  }
  btn.hidden = !(PREVIEW || saved().length > 0); if (!btn.hidden) resize();
  return { refresh, open, close, heard, pick, _reset(){ played.clear(); past = []; } };
})();

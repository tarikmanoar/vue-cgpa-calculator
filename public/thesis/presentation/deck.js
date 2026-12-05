// FCUB CGPA Calculator thesis deck: navigation, scaling, overview, notes, presenter view (BroadcastChannel sync).
(() => {
  "use strict";
  const W = 1600, H = 900;
  const deck = document.getElementById("deck");
  const slides = [...deck.querySelectorAll(":scope > .slide")];
  const N = slides.length;
  const $ = (id) => document.getElementById(id);
  const isPresenter = new URLSearchParams(location.search).has("presenter");
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("fcub-thesis-deck") : null;
  let index = 0;

  // Content below the title is wrapped in .body and centred vertically, so titles stay put.
  slides.forEach((s) => {
    const h = s.querySelector(":scope > h2");
    if (!h) return;
    const body = document.createElement("div");
    body.className = "body";
    while (h.nextElementSibling && !h.nextElementSibling.matches("aside.notes")) body.appendChild(h.nextElementSibling);
    h.after(body);
  });
  // Footer on content slides (not on dark title/section slides).
  slides.forEach((s, i) => {
    if (s.classList.contains("dark")) return;
    const f = document.createElement("div");
    f.className = "foot";
    f.innerHTML = `<span><b>FCUB CGPA Calculator</b> · Anik Hasan · FCUB CSE</span><span>${i + 1} / ${N}</span>`;
    s.appendChild(f);
  });

  // Build-in animations: every content block gets an effect (data-a) and a staggered delay (--d), in reading
  // order. deck.css plays them each time the slide becomes active. Blocks inside an animated block are skipped,
  // except pills, which cascade inside their card.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const BUILD = [
    [".kicker", "kick"], ["h1, h2", "head"],
    ["ul.points > li, table.cmp tr", "left"],
    [".cards > *, .stat, .agenda > div, .people > div, .formula, .eq, .qr, .pill, .thanks-row > *", "pop"],
    [".portrait .ph", "zoom"], [".fig", "fig"],
    [".tsub, .tpow, .lead, .quote, .src, .cap, .muted, .col > h3, pre.algo, .phone, .links a, .uni, .portrait .nm, .portrait .id", "rise"],
  ];
  const BUILD_ALL = BUILD.map(([sel]) => sel).join(", ");
  slides.forEach((s) => {
    const items = [], tagged = new Set();
    for (const el of s.querySelectorAll(BUILD_ALL)) { // document order: ancestors come first
      let p = el.parentElement, nested = false;
      for (; p && p !== s; p = p.parentElement) if (tagged.has(p)) { nested = true; break; }
      if (nested && !el.matches(".pill")) continue;
      tagged.add(el); items.push(el);
    }
    const step = Math.max(45, Math.min(110, 1300 / Math.max(1, items.length)));
    items.forEach((el, i) => {
      let fx = BUILD.find(([sel]) => el.matches(sel))[1];
      if (fx === "fig") fx = /\.svg($|\?)/.test(el.querySelector("img")?.getAttribute("src") ?? "") ? "draw" : "zoom";
      el.dataset.a = fx;
      el.style.setProperty("--d", `${Math.round(150 + i * step)}ms`);
    });
  });

  // Numbers in stat tiles count up from zero when their slide opens (values of 0 or 1 stay as they are).
  const NUM = /\d+(?:\.\d+)?/g;
  const finalValue = (v) => { if (!v.dataset.final) v.dataset.final = v.innerHTML; return v.dataset.final; };
  function countUp(slide) {
    const run = (slide.countRun = (slide.countRun || 0) + 1);
    slide.querySelectorAll(".stat .v").forEach((v) => {
      v.innerHTML = finalValue(v);
      if (reduced.matches) return;
      const texts = [];
      const walk = document.createTreeWalker(v, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (/\d/.test(walk.currentNode.nodeValue)) texts.push({ node: walk.currentNode, orig: walk.currentNode.nodeValue });
      if (!texts.some(({ orig }) => (orig.match(NUM) || []).some((n) => Number(n) > 1))) return;
      const at = (t) => texts.forEach(({ node, orig }) => {
        node.nodeValue = orig.replace(NUM, (n) => {
          if (Number(n) <= 1) return n;
          const dec = (n.split(".")[1] || "").length;
          return (Number(n) * t).toFixed(dec);
        });
      });
      at(0);
      const delay = parseFloat(v.closest("[data-a]")?.style.getPropertyValue("--d")) || 0;
      const start = performance.now() + delay + 150, dur = 1300;
      const tick = (now) => {
        if (slide.countRun !== run || !slide.classList.contains("active")) { v.innerHTML = finalValue(v); return; }
        const p = Math.min(1, Math.max(0, (now - start) / dur));
        at(1 - Math.pow(1 - p, 3));
        if (p < 1) requestAnimationFrame(tick); else v.innerHTML = finalValue(v);
      };
      requestAnimationFrame(tick);
    });
  }
  const settleCounters = () => document.querySelectorAll(".stat .v[data-final]").forEach((v) => { v.innerHTML = v.dataset.final; });
  addEventListener("beforeprint", () => { slides.forEach((s) => { s.countRun = (s.countRun || 0) + 1; }); settleCounters(); });

  const clamp = (i) => Math.max(0, Math.min(N - 1, i));
  const fromHash = () => { const m = location.hash.match(/^#\/?(\d+)/); return m ? clamp(Number(m[1]) - 1) : 0; };

  function fit() {
    if (isPresenter) return;
    const k = Math.min(innerWidth / W, innerHeight / H);
    deck.style.transform = `scale(${k})`;
  }

  function show(i, { broadcast = true, replace = false } = {}) {
    const was = index;
    index = clamp(i);
    slides.forEach((s, j) => { s.classList.toggle("active", j === index); s.classList.toggle("prev", j < index); s.setAttribute("aria-hidden", j === index ? "false" : "true"); });
    if (!isPresenter && (was !== index || !slides[index].countRun)) countUp(slides[index]);
    const url = `${location.pathname}${location.search}#${index + 1}`;
    if (replace) history.replaceState(null, "", url); else if (location.hash !== `#${index + 1}`) history.pushState(null, "", url);
    $("progress").style.width = `${((index + 1) / N) * 100}%`;
    $("count").textContent = `${index + 1} / ${N}`;
    document.title = `${index + 1}. ${slides[index].dataset.title} — FCUB CGPA Calculator thesis`;
    renderNotes();
    if (isPresenter) renderPresenter();
    if (broadcast && channel) channel.postMessage({ type: "goto", index });
  }
  const next = () => show(index + 1);
  const prev = () => show(index - 1);

  // ---- notes
  const notesOf = (i) => slides[i].querySelector("aside.notes")?.innerHTML ?? "";
  function renderNotes() {
    const p = $("notes");
    if (p.classList.contains("open")) p.innerHTML = `<h4>Speaker notes · slide ${index + 1}</h4>${notesOf(index) || "<em>No notes</em>"}`;
  }
  const toggleNotes = () => { $("notes").classList.toggle("open"); renderNotes(); };

  // ---- overview
  function openOverview() {
    const grid = $("grid");
    if (!grid.childElementCount) {
      slides.forEach((s, i) => {
        const t = document.createElement("div");
        t.className = "thumb"; t.tabIndex = 0; t.setAttribute("role", "button"); t.setAttribute("aria-label", `Slide ${i + 1}: ${s.dataset.title}`);
        t.style.setProperty("--i", i);
        const mini = document.createElement("div"); mini.className = "mini"; mini.appendChild(cloneSlide(s));
        t.innerHTML = `<span class="tn">${i + 1}</span>`; t.appendChild(mini);
        t.addEventListener("click", () => { closeAll(); show(i); });
        t.addEventListener("keydown", (e) => { if (e.key === "Enter") { closeAll(); show(i); } });
        grid.appendChild(t);
      });
    }
    $("overview").classList.add("open");
    requestAnimationFrame(() => {
      [...grid.children].forEach((t, i) => { t.querySelector(".mini").style.transform = `scale(${t.clientWidth / W})`; t.classList.toggle("cur", i === index); });
      grid.children[index]?.scrollIntoView({ block: "center" });
    });
  }
  function cloneSlide(s) {
    const c = s.cloneNode(true);
    c.classList.add("active"); c.classList.remove("prev"); c.removeAttribute("aria-hidden");
    c.querySelectorAll("aside.notes").forEach((n) => n.remove());
    c.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
    c.querySelectorAll(".stat .v[data-final]").forEach((v) => { v.innerHTML = v.dataset.final; });
    return c;
  }
  const closeAll = () => { $("overview").classList.remove("open"); $("help").classList.remove("open"); };

  // ---- fullscreen, blackout, presenter window
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  const blackout = () => $("blackout").classList.toggle("on");
  const openPresenter = () => window.open(`${location.pathname}?presenter#${index + 1}`, "fcub-presenter", "width=1280,height=800");

  // ---- input
  let typed = "";
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if ($("overview").classList.contains("open") || $("help").classList.contains("open")) { if (k === "Escape" || k === "o" || k === "O" || k === "?") { closeAll(); e.preventDefault(); } return; }
    if (/^\d$/.test(k)) { typed += k; return; }
    if (k === "Enter" && typed) { show(Number(typed) - 1); typed = ""; e.preventDefault(); return; }
    typed = "";
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) { e.preventDefault(); next(); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); prev(); }
    else if (k === "Home") show(0);
    else if (k === "End") show(N - 1);
    else if (k === "f" || k === "F") fullscreen();
    else if (k === "o" || k === "O" || k === "Escape") { if (k === "Escape") { $("notes").classList.remove("open"); $("blackout").classList.remove("on"); } else openOverview(); }
    else if (k === "n" || k === "N") toggleNotes();
    else if (k === "p" || k === "P") openPresenter();
    else if (k === "b" || k === "B" || k === ".") blackout();
    else if (k === "?") $("help").classList.add("open");
  });
  $("controls").addEventListener("click", (e) => {
    const act = e.target.closest("button")?.dataset.act;
    ({ prev, next, overview: openOverview, notes: toggleNotes, presenter: openPresenter, fullscreen, help: () => $("help").classList.add("open") })[act]?.();
  });
  $("help").addEventListener("click", closeAll);
  $("blackout").addEventListener("click", blackout);
  // Click / tap on the slide: right two-thirds forward, left third back. Links keep working.
  $("stage").addEventListener("click", (e) => {
    if (isPresenter || e.target.closest("a, button, .controls")) return;
    if (e.clientX < innerWidth / 3) prev(); else next();
  });
  let tx = null, ty = 0;
  $("stage").addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  $("stage").addEventListener("touchend", (e) => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); if (dx < 0) next(); else prev(); }
  });
  // Show the control bar while the mouse moves.
  let uiTimer;
  document.addEventListener("mousemove", () => { document.body.classList.add("show-ui"); clearTimeout(uiTimer); uiTimer = setTimeout(() => document.body.classList.remove("show-ui"), 2200); });
  addEventListener("resize", fit);
  addEventListener("popstate", () => show(fromHash(), { replace: true }));
  channel?.addEventListener("message", (e) => { if (e.data?.type === "goto" && e.data.index !== index) show(e.data.index, { broadcast: false, replace: true }); });

  // ---- presenter view
  let startedAt = null;
  function renderPresenter() {
    const fill = (sel, i) => {
      const box = document.querySelector(sel);
      const mini = box.querySelector(".mini");
      mini.replaceChildren(i < N ? cloneSlide(slides[i]) : Object.assign(document.createElement("div"), { className: "slide dark active", innerHTML: '<h2 style="margin:auto">End of presentation</h2>' }));
      mini.style.transform = `scale(${box.clientWidth / W})`;
      box.style.height = `${(box.clientWidth / W) * H}px`;
    };
    fill(".pv .cur", index);
    fill(".pv .nxt", index + 1);
    document.querySelector(".pv .pnotes").innerHTML = `<h4>Notes · slide ${index + 1}: ${slides[index].dataset.title}</h4>${notesOf(index) || "<em>No notes</em>"}`;
    document.querySelector(".pv .pos").textContent = `${index + 1} / ${N}`;
  }
  function setupPresenter() {
    document.body.classList.add("presenter");
    $("stage").style.display = "none"; $("controls").style.display = "none"; $("progress").style.display = "none";
    const pv = document.createElement("div");
    pv.className = "pv";
    pv.innerHTML = `<div class="bar"><span class="timer" title="Click to restart the timer">00:00</span><span class="clock"></span>
      <button type="button" data-a="prev">◀ Previous</button><button type="button" data-a="next">Next ▶</button><span class="pos"></span></div>
      <div class="cur"><span class="lbl">Current</span><div class="mini"></div></div>
      <div class="side"><div class="nxt"><span class="lbl">Next</span><div class="mini"></div></div><div class="pnotes"></div></div>`;
    document.body.appendChild(pv);
    pv.querySelector('[data-a="prev"]').onclick = prev;
    pv.querySelector('[data-a="next"]').onclick = next;
    const timer = pv.querySelector(".timer");
    timer.onclick = () => { startedAt = Date.now(); };
    startedAt = Date.now();
    setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      timer.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      pv.querySelector(".clock").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }, 500);
    addEventListener("resize", renderPresenter);
  }

  // ---- keep the screen awake while presenting; cache the deck for offline use
  async function wake() { try { await navigator.wakeLock?.request("screen"); } catch { /* not supported */ } }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => {
      // Warm the cache so the deck still works if the venue's internet drops.
      const urls = new Set(["/thesis/presentation/", "/thesis/presentation/deck.css", "/thesis/presentation/deck.js"]);
      document.querySelectorAll("img[src]").forEach((img) => urls.add(new URL(img.getAttribute("src"), location.href).pathname));
      ["inter-latin-wght-normal"].forEach((f) => urls.add(`/thesis/fonts/${f}.woff2`));
      // Same cache as the app service worker's network-first rule for /thesis/.
      caches.open("thesis-deck").then((c) => c.addAll([...urls])).catch(() => {});
    }).catch(() => {});
  }

  if (isPresenter) setupPresenter();
  fit();
  show(fromHash(), { replace: true, broadcast: false });
  wake();
})();

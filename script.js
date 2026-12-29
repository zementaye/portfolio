const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------------------
// Bar and progress line. The page height is cached, so scrolling never forces
// a layout; nothing on this page runs a loop while the visitor is idle.
// ---------------------------------------------------------------------------
const bar = document.getElementById("bar");
const progress = document.getElementById("progress");
let maxScroll = 0;
let ticking = false;

function onScroll() {
  const y = window.scrollY;
  if (bar) bar.classList.toggle("is-scrolled", y > 8);
  if (progress) progress.style.transform = "scaleX(" + (maxScroll > 0 ? clamp(y / maxScroll, 0, 1) : 0) + ")";
}
function requestScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; onScroll(); });
}
function measure() {
  maxScroll = root.scrollHeight - window.innerHeight;
  requestScroll();
}
window.addEventListener("scroll", requestScroll, { passive: true });
window.addEventListener("resize", measure);
if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);

const GLYPHS = "▮▯░▒▓#%&*+<>/=01";

// ---------------------------------------------------------------------------
// Section titles decode when they scroll into view
// ---------------------------------------------------------------------------
function decode(el) {
  const final = el.dataset.final;
  const start = performance.now();
  const total = 750;
  (function step(now) {
    const p = clamp((now - start) / total, 0, 1);
    let out = "";
    for (let i = 0; i < final.length; i++) {
      const settled = p * final.length * 1.25 > i + 1;
      out += final[i] === " " || settled ? final[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    el.textContent = out;
    if (p < 1) requestAnimationFrame(step); else el.textContent = final;
  })(start);
}
const scrambles = Array.from(document.querySelectorAll("[data-scramble]"));
scrambles.forEach((el) => {
  el.dataset.final = el.textContent.trim();
  el.setAttribute("aria-label", el.dataset.final);
});
if (!reduceMotion && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { io.unobserve(entry.target); decode(entry.target); }
    });
  }, { threshold: 0.6 });
  scrambles.forEach((el) => io.observe(el));
}

// ---------------------------------------------------------------------------
// Skills ticker: only moves while it is on screen
// ---------------------------------------------------------------------------
const ticker = document.querySelector(".ticker");
if (ticker && "IntersectionObserver" in window) {
  new IntersectionObserver((entries) => {
    ticker.classList.toggle("is-running", entries[0].isIntersecting);
  }).observe(ticker);
}

// ---------------------------------------------------------------------------
// Tilt: windows lean toward the pointer, with a light that follows it. The box
// is measured once on entry and styles are written at most once per frame.
// ---------------------------------------------------------------------------
if (finePointer && !reduceMotion) {
  document.querySelectorAll(".tilt").forEach((el) => {
    let box = null, x = 0, y = 0, queued = false;
    function paint() {
      queued = false;
      if (!box) return;
      const px = clamp((x - box.left) / box.width, 0, 1);
      const py = clamp((y - box.top) / box.height, 0, 1);
      el.style.setProperty("--ry", ((px - 0.5) * 9).toFixed(2) + "deg");
      el.style.setProperty("--rx", ((0.5 - py) * 7).toFixed(2) + "deg");
      el.style.setProperty("--lx", (px * box.width).toFixed(0) + "px");
      el.style.setProperty("--ly", (py * box.height).toFixed(0) + "px");
    }
    el.addEventListener("pointerenter", () => {
      box = el.getBoundingClientRect();
      el.classList.add("is-hot");
    });
    el.addEventListener("pointermove", (e) => {
      x = e.clientX; y = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(paint); }
    });
    el.addEventListener("pointerleave", () => {
      box = null;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.classList.remove("is-hot");
    });
  });
}

// ---------------------------------------------------------------------------
// Hero stage: the main projects, one after another. A scan line wipes in each
// new screen; the progress line under the active tab runs for the length of
// the slide and its end moves to the next one.
// ---------------------------------------------------------------------------
const stage = document.getElementById("stage");
if (stage) {
  const slides = Array.from(stage.querySelectorAll(".slide"));
  const tabs = Array.from(stage.querySelectorAll(".stage-tabs button"));
  const url = document.getElementById("stage-url");
  const scan = stage.querySelector(".scan");
  let index = 0;
  let first = true;

  function show(n) {
    const prev = index;
    index = (n + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const on = i === index;
      slide.classList.toggle("is-prev", !first && i === prev && !on);
      slide.classList.toggle("is-active", on);
      slide.tabIndex = on ? 0 : -1;
    });
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.classList.remove("run");
      tab.classList.toggle("is-active", on);
      if (on) tab.setAttribute("aria-current", "true"); else tab.removeAttribute("aria-current");
    });
    if (url) url.textContent = slides[index].dataset.url || "";
    if (scan && !first && !reduceMotion) {
      scan.classList.remove("go");
      void scan.offsetWidth;
      scan.classList.add("go");
    }
    if (!reduceMotion) {
      void tabs[index].offsetWidth; // restart the progress animation
      tabs[index].classList.add("run");
    }
    first = false;
  }

  tabs.forEach((tab, i) => tab.addEventListener("click", () => show(i)));
  tabs.forEach((tab) => tab.addEventListener("animationend", () => show(index + 1)));

  // Hold the slide while someone looks at it, or when the hero is off screen
  let hovering = false;
  let visible = true;
  function syncPause() { stage.dataset.paused = String(hovering || !visible); }
  stage.addEventListener("pointerenter", () => { hovering = true; syncPause(); });
  stage.addEventListener("pointerleave", () => { hovering = false; syncPause(); });
  stage.addEventListener("focusin", () => { hovering = true; syncPause(); });
  stage.addEventListener("focusout", () => { hovering = false; syncPause(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      syncPause();
    }, { threshold: 0.2 }).observe(stage);
  }

  show(0);
}

// ---------------------------------------------------------------------------
// Bots: a made-up chat that plays a sample round of each game
// ---------------------------------------------------------------------------
const SCRIPTS = [
  { title: "Group chat: Spy", lines: [
    ["me", "You", "/newgame"],
    ["bot", "Spy", "Word Wolf is on. Check your private chat for your word."],
    ["p", "Hana", "yellow"],
    ["p", "Dawit", "sweet"],
    ["p", "Sara", "monkey?"],
    ["bot", "Spy", "Hints are in. Vote for the impostor."],
  ] },
  { title: "Group chat: Truth", lines: [
    ["me", "You", "/newgame"],
    ["bot", "Truth", "Dawit, send me three statements. Two true, one lie."],
    ["bot", "Truth", "Statements are in. Which one is the lie? Bet your points."],
    ["p", "Hana", "20 points on number 2"],
    ["bot", "Truth", "It was number 2. Hana is on a 3 streak."],
  ] },
  { title: "Group chat: Guess Who", lines: [
    ["me", "You", "/newgame"],
    ["bot", "Guess Who", "I picked a hidden character. Ask me yes or no questions."],
    ["p", "Sara", "Is it a person?"],
    ["bot", "Guess Who", "Yes."],
    ["p", "Dawit", "Is it a footballer?"],
    ["bot", "Guess Who", "No."],
  ] },
  { title: "Group chat: Riddle", lines: [
    ["me", "You", "/emoji"],
    ["bot", "Riddle", "Emoji Riddle! Category: movie. 🦁👑 Type your guess in the chat."],
    ["p", "Dawit", "frozen?"],
    ["p", "Hana", "lion king"],
    ["bot", "Riddle", "Hana solved it first. The answer was The Lion King."],
  ] },
];

const termBody = document.getElementById("term-body");
const termTitle = document.getElementById("term-title");
const termTabs = Array.from(document.querySelectorAll("#term-tabs button"));
const botCards = Array.from(document.querySelectorAll(".bot"));
const terminal = document.getElementById("terminal");

if (termBody && terminal) {
  let token = 0;
  let current = 0;
  let manual = false;
  let inView = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function makeMsg(kind, name, text) {
    const m = document.createElement("div");
    m.className = "msg msg--" + kind;
    const b = document.createElement("b");
    b.textContent = name;
    const t = document.createElement("span");
    if (text.startsWith("/")) { const c = document.createElement("code"); c.textContent = text; t.appendChild(c); }
    else t.textContent = text;
    m.append(b, t);
    return m;
  }

  function select(i) {
    current = i;
    termTabs.forEach((b, k) => { b.classList.toggle("is-active", k === i); b.setAttribute("aria-pressed", String(k === i)); });
    botCards.forEach((c, k) => c.classList.toggle("is-active", k === i));
    if (termTitle) termTitle.textContent = SCRIPTS[i].title;
  }

  async function play(i) {
    const my = ++token;
    select(i);
    termBody.textContent = "";
    if (reduceMotion) {
      SCRIPTS[i].lines.forEach(([k, n, t]) => termBody.appendChild(makeMsg(k, n, t)));
      return;
    }
    await sleep(500);
    for (const [kind, name, text] of SCRIPTS[i].lines) {
      if (my !== token) return;
      let typing = null;
      if (kind !== "me") {
        typing = document.createElement("div");
        typing.className = "msg msg--" + kind + " typing";
        typing.innerHTML = "<i></i><i></i><i></i>";
        termBody.appendChild(typing);
        await sleep(kind === "bot" ? 850 : 600);
        if (my !== token) return;
        typing.remove();
      } else {
        await sleep(350);
        if (my !== token) return;
      }
      termBody.appendChild(makeMsg(kind, name, text));
      await sleep(kind === "me" ? 700 : 450);
    }
    await sleep(4200);
    if (my !== token || !inView) return;
    play(manual ? i : (i + 1) % SCRIPTS.length);
  }

  termTabs.forEach((b, i) => b.addEventListener("click", () => { manual = true; play(i); }));
  botCards.forEach((c, i) => {
    c.addEventListener("pointerenter", () => { if (i !== current && inView) { manual = true; play(i); } });
    c.addEventListener("focusin", () => { if (i !== current && inView) { manual = true; play(i); } });
  });

  if ("IntersectionObserver" in window && !reduceMotion) {
    new IntersectionObserver((entries) => {
      const now = entries[0].isIntersecting;
      if (now && !inView) { inView = true; play(current); }
      else if (!now && inView) { inView = false; token++; }
    }, { threshold: 0.35 }).observe(terminal);
  } else {
    inView = true;
    play(0);
  }
}

// ---------------------------------------------------------------------------
// Copy the email address
// ---------------------------------------------------------------------------
const copyBtn = document.getElementById("copy-email");
const copyStatus = document.getElementById("copy-status");
if (copyBtn) {
  copyBtn.addEventListener("click", async () => {
    const email = copyBtn.dataset.email;
    let ok = false;
    try {
      await navigator.clipboard.writeText(email);
      ok = true;
    } catch (e) {
      const field = document.createElement("textarea");
      field.value = email;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try { ok = document.execCommand("copy"); } catch (err) {}
      field.remove();
    }
    if (copyStatus) {
      copyStatus.textContent = ok ? "Copied" : "Press Ctrl+C after selecting the address above";
      setTimeout(() => { copyStatus.textContent = ""; }, 2600);
    }
  });
}

// ---------------------------------------------------------------------------
// Nav: mark the section that is on screen
// ---------------------------------------------------------------------------
const links = Array.from(document.querySelectorAll('.bar nav a[href^="#"]'));
if ("IntersectionObserver" in window && links.length) {
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const link = byId.get(entry.target.id);
      if (!link) return;
      if (entry.isIntersecting) {
        links.forEach((a) => a.removeAttribute("aria-current"));
        link.setAttribute("aria-current", "true");
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  byId.forEach((_, id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
}

// ---------------------------------------------------------------------------
// Live line in the contact section: the time in Addis Ababa against the visitor's own
// ---------------------------------------------------------------------------
const timeLine = document.getElementById("addis-time");
function updateTime() {
  if (!timeLine) return;
  try {
    const now = new Date();
    const addis = "Africa/Addis_Ababa";
    const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: addis }).format(now);
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const asLocal = (tz) => new Date(now.toLocaleString("en-US", { timeZone: tz }));
    const diff = Math.round(((asLocal(addis) - asLocal(here)) / 36e5) * 2) / 2;
    let rest;
    if (here === addis || diff === 0) rest = "the same time as where you are";
    else {
      const hours = Math.abs(diff) + (Math.abs(diff) === 1 ? " hour" : " hours");
      rest = hours + (diff > 0 ? " ahead of you" : " behind you");
    }
    timeLine.textContent = "It is " + clock + " in Addis Ababa, " + rest + ".";
  } catch (e) {
    /* keep the plain fallback text already in the page */
  }
}
updateTime();
setInterval(updateTime, 30000);

measure();

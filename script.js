const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const topOf = el => el.getBoundingClientRect().top + scrollY;
document.documentElement.classList.add('focus-on');

/* ---------- Smooth scrolling (Lenis, lenis.dev) ----------
   Runs from the page's own loop below, so the 3D world, the agent ring and the scroll always move on the same frame.
   Touch screens keep their native scrolling, and visitors who ask for less motion get none of this. */
const SPEED = .45; // how far the page moves for each turn of the wheel or trackpad: 1 is the browser's own speed, lower is slower
const lenis = window.Lenis && !reduced.matches ? new Lenis({
  lerp: .085, // how softly it comes to rest: lower is softer
  wheelMultiplier: SPEED,
  virtualScroll: e => { e.deltaY = clamp(e.deltaY, -60, 60); return true; }, // a hard flick cannot skip whole scenes
  autoRaf: false
}) : null;
const jumpTo = y => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' }));
const travelTo = y => { // for links: longer trips take a little longer, up to 2.8 seconds
  if (!lenis) return scrollTo({ top: y, behavior: reduced.matches ? 'instant' : 'smooth' });
  lenis.scrollTo(y, { duration: clamp(1.1 + Math.abs(y - scrollY) / innerHeight * .13, 1.1, 2.8), easing: k => (k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2) });
};

/* ---------- Mobile menu ---------- */
const menuBtn = $('.menu-btn'), nav = $('#nav');
const setMenu = open => { nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', open); };
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); } });

/* ---------- The 3D journey ----------
   Time runs from 0 (the pit) to 7 (out at sea). Each .step owns one unit of it. world.js draws whatever time it is told. */
const holder = $('.world'), canvas = $('canvas', holder), hero = $('.hero'), journey = $('.journey');
const steps = $$('.step'), stops = $('.stops'), stopLinks = $$('.stops a');
const loadTag = $('.load-tag'), boxTag = $('.box-tag');
let world = null;
try { world = createWorld(canvas); } catch { holder.classList.add('still'); journey.classList.add('flat'); /* no WebGL: the words still work on a plain ground */ }

// [time, minutes since midnight on day one]
const CLOCK = [[0, 310], [1, 350], [1.9, 402], [2.5, 444], [3, 560], [3.6, 680], [4.05, 1800], [4.5, 1862], [5.1, 2590], [5.6, 2700], [6.5, 2950], [7, 3060]];
// [until this time, what the tag says]
const SAYS = [[.14, 'Loaded, 28 tonnes'], [1.7, 'Haul road, 14 km/h'], [2.4, 'Road, 41 km/h'], [2.62, 'Weighbridge, 28.0 tonnes'], [3, 'Road, 22 km/h'], [3.35, 'Lifted to the rail'], [4, 'Rail, wagon 4 of 7'], [4.48, 'Into the yard'], [4.86, 'Yard, block C'], [5.1, 'Out of the yard'], [5.36, 'To the quay'], [5.85, 'On the crane'], [9, 'At sea, 12 knots']];
const clockAt = t => {
  let i = 0;
  while (i < CLOCK.length - 2 && t >= CLOCK[i + 1][0]) i++;
  const [a, b] = [CLOCK[i], CLOCK[i + 1]];
  const m = Math.floor(lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0])))) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

let boxes = [], journeyTop = 0, journeyEnd = 0, heroEnd = 0;
let time = 0, shown = '', mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -1, py: -1 }, born = 0;

function measure() {
  boxes = steps.map(el => ({ el, top: topOf(el), height: el.offsetHeight }));
  journeyTop = topOf(journey);
  journeyEnd = journeyTop + journey.offsetHeight;
  heroEnd = topOf(hero) + hero.offsetHeight;
  sections.forEach(s => { s.top = topOf(s.el); s.bottom = s.top + s.el.offsetHeight; });
  ringTop = topOf(ringSection);
  ringRun = ringSection.offsetHeight - innerHeight;
  world?.size(canvas.clientWidth, canvas.clientHeight);
  screens.forEach(s => { const r = world?.ratio() || 1, w = Math.round(s.parentNode.offsetWidth * r), h = Math.round(s.parentNode.offsetHeight * r); if (s.width !== w || s.height !== h) { s.width = w; s.height = h; s.classList.remove('live'); } });
}

function goalTime() {
  const mid = scrollY + innerHeight / 2;
  if (scrollY < heroEnd) return 0;
  let i = boxes.findIndex(b => mid < b.top + b.height);
  if (i < 0) i = boxes.length - 1;
  const k = clamp((mid - boxes[i].top) / boxes[i].height);
  return reduced.matches ? i + .5 : i + k;
}

/* ---------- Jarvis and his ring ---------- */
const ringSection = $('.agents'), stage = $('.agents-stage'), robot = $('.robot'), cards = $$('.card');
const N = cards.length;
// Each card's picture comes to life while it is in front: a live view of the 3D world, laid over the still
const screens = world && !reduced.matches ? cards.map(c => { const s = document.createElement('canvas'); $('.card-pic img', c).after(s); return s; }) : [];
let ringTop = 0, ringRun = 1, turn = 0, turnSpeed = 0;
const agentScroll = i => ringTop + ringRun * (i + .5) / N;

function drawRing() {
  const unit = parseFloat(getComputedStyle(cards[0]).width) / 400;
  const R = 560 * unit;
  cards.forEach((card, i) => {
    const a = (i - turn) / N * Math.PI * 2;
    const depth = (1 - Math.cos(a)) / 2; // 0 in front, 1 behind
    // each card turns only part of the way, so its neighbours can still be read
    card.style.transform = `translate3d(${(Math.sin(a) * R).toFixed(1)}px, ${(-depth * 92 * unit).toFixed(1)}px, ${((Math.cos(a) - 1) * R).toFixed(1)}px) rotateY(${(Math.sin(a) * 34 + turnSpeed * 60).toFixed(2)}deg)`;
    card.style.setProperty('--far', depth.toFixed(3));
    const front = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < Math.PI / N;
    if (card.front !== front) { card.front = front; card.inert = !front; }
  });
}

// How many agents you have met, and how many are left
const metCount = $('.met b'), metLeft = $('.met span'), metBars = $$('.met-bar button');
let metNow = 0;
function drawMet(progress) { // 0 to N
  metBars.forEach((b, i) => b.style.setProperty('--fill', clamp((progress - i) * 2).toFixed(3)));
  const i = clamp(Math.round(turn), 0, N - 1);
  if (i === metNow) return;
  metNow = i;
  metCount.textContent = `${i + 1} of ${N} agents`;
  metLeft.textContent = i === N - 1 ? 'You have met them all' : `${N - 1 - i} to go`;
  metBars.forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
}
metBars.forEach((b, i) => b.addEventListener('click', () => { if (reduced.matches) still = i; else glideTo(agentScroll(i)); }));

// Hero: the cyan box on the route slides to the stop you point at
const route = $('.route');
$$('a', route).forEach((a, i) => { for (const on of ['pointerenter', 'focus']) a.addEventListener(on, () => route.style.setProperty('--at', i)); });
for (const off of ['pointerleave', 'focusout']) route.addEventListener(off, () => route.style.setProperty('--at', 0));

// Drag: the page scrolls under your finger, carries your speed, and settles on the nearest agent
let drag = null, glide = 0, dragged = false; // dragged: the click that ends a drag is not a choice
const stopGlide = () => cancelAnimationFrame(glide);
function glideTo(target, v0 = 0) {
  stopGlide();
  if (reduced.matches) { ringRun > 10 ? scrollTo({ top: target, behavior: 'instant' }) : (turn = Math.round((target - ringTop) / Math.max(ringRun, 1) * N - .5)); return; }
  let x = scrollY, v = v0, last = performance.now();
  const step = now => { // critically damped spring
    const dt = Math.min((now - last) / 1000, .032), w = 9;
    last = now;
    v += (-w * w * (x - target) - 2 * w * v) * dt;
    x += v * dt;
    jumpTo(x);
    if (Math.abs(x - target) > .6 || Math.abs(v) > 6) glide = requestAnimationFrame(step); else jumpTo(target);
  };
  glide = requestAnimationFrame(step);
}
const pixelsPerAgent = () => ringRun / N;
const nearest = y => clamp(Math.round((y - ringTop) / pixelsPerAgent() - .5), 0, N - 1);
stage.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('a, button')) return;
  stopGlide();
  if (lenis?.isScrolling) jumpTo(scrollY); // catch the page mid-glide
  dragged = false;
  drag = { id: e.pointerId, x: e.clientX, from: scrollY, trace: [[performance.now(), e.clientX]], live: false };
});
stage.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  if (!drag.live) { if (Math.abs(dx) < 8) return; drag.live = true; stage.setPointerCapture(e.pointerId); stage.classList.add('held'); }
  drag.trace.push([performance.now(), e.clientX]);
  if (drag.trace.length > 6) drag.trace.shift();
  jumpTo(clamp(drag.from - dx * pixelsPerAgent() / (stage.clientWidth * .34), ringTop, ringTop + ringRun));
});
const letGo = e => {
  if (!drag || drag.id !== e.pointerId) return;
  if (drag.live) {
    const [a, b] = [drag.trace[0], drag.trace.at(-1)];
    const v = -(b[1] - a[1]) / Math.max(b[0] - a[0], 1) * 1000 * pixelsPerAgent() / (stage.clientWidth * .34);
    glideTo(agentScroll(nearest(scrollY + v * .22)), v);
  }
  dragged = drag.live;
  stage.classList.remove('held');
  drag = null;
};
stage.addEventListener('pointerup', letGo);
stage.addEventListener('pointercancel', letGo);
addEventListener('wheel', stopGlide, { passive: true });
let still = 0; // the agent in front when motion is reduced and nothing is pinned
$$('.turn').forEach(b => b.addEventListener('click', () => {
  const by = +b.dataset.turn;
  if (reduced.matches) { still = (still + by + N) % N; turn = still; drawRing(); return; }
  glideTo(agentScroll(clamp(nearest(scrollY) + by, 0, N - 1)));
}));
cards.forEach((card, i) => card.addEventListener('click', () => { if (!dragged && !card.front && !reduced.matches) glideTo(agentScroll(i)); }));
// cards behind are inert, so clicks on them land on the stage: find the card by position
stage.addEventListener('click', e => {
  if (dragged || reduced.matches || e.target.closest('a, button')) return;
  const hit = cards.map((c, i) => ({ i, r: c.getBoundingClientRect(), far: +c.style.getPropertyValue('--far') })).filter(c => !cards[c.i].front && e.clientX > c.r.left && e.clientX < c.r.right && e.clientY > c.r.top && e.clientY < c.r.bottom).sort((a, b) => a.far - b.far)[0];
  if (hit && !cards.some(c => c.front && c.contains(e.target))) glideTo(agentScroll(hit.i));
});
setInterval(() => { if (reduced.matches) return; robot.classList.add('blink'); setTimeout(() => robot.classList.remove('blink'), 130); }, 3600);

/* ---------- Other sections: light up, and the truck in the last one ---------- */
const sections = $$('main > section:not(.hero, .journey, .agents)').map(el => ({ el }));
const mover = $('.closing .mover');

/* ---------- One loop for everything ---------- */
const track = e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; mouse.px = e.clientX; mouse.py = e.clientY; };
addEventListener('pointermove', track, { passive: true });
addEventListener('pointerdown', track, { passive: true }); // a tap points at a box too

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  lenis?.raf(now);
  const dt = Math.min((now - last) / 1000, .05), vh = innerHeight, y = scrollY;
  last = now;
  const follow = k => (reduced.matches ? 1 : 1 - Math.exp(-dt * k));
  mouse.sx = lerp(mouse.sx, mouse.x, follow(4));
  mouse.sy = lerp(mouse.sy, mouse.y, follow(4));

  // ring: before the world, because the cards borrow its canvas
  if (y + vh > ringTop && y < ringTop + ringRun + vh) {
    const goal = reduced.matches ? still : clamp((y - ringTop) / Math.max(ringRun, 1)) * N - .5;
    // rest on each agent for a moment instead of sliding straight past
    const base = Math.floor(goal + .5), part = goal - base, settle = reduced.matches ? goal : base + Math.sign(part) * Math.pow(Math.abs(part) * 2, 2.1) / 2;
    const before = turn;
    turn = lerp(turn, settle, follow(8));
    turnSpeed = reduced.matches ? 0 : lerp(turnSpeed, turn - before, .2);
    drawRing();
    drawMet(reduced.matches ? still + 1 : clamp((y - ringTop) / Math.max(ringRun, 1)) * N);
    const on = cards.findIndex(c => c.front), screen = screens[on];
    if (screen?.width) { world.card(on, now / 1000, screen); screen.classList.add('live'); }
    const r = robot.getBoundingClientRect();
    robot.style.setProperty('--lookx', reduced.matches ? 0 : clamp((lerp(-1, 1, (mouse.sx + 1) / 2)) * 1, -1, 1).toFixed(3));
    robot.style.setProperty('--looky', reduced.matches ? 0 : clamp((mouse.py - (r.top + r.height * .34)) / (vh / 2), -1, 1).toFixed(3));
  }

  // world: draw only while some of it can be seen
  const inHero = y < heroEnd, inJourney = y + vh > journeyTop && y < journeyEnd;
  if (world && (inHero || inJourney)) {
    const goal = goalTime();
    time = Math.abs(goal - time) > 1.2 ? goal : lerp(time, goal, follow(6)); // jump when it was out of sight
    if (!born) { born = now; holder.classList.add('ready'); }
    const calm = reduced.matches;
    world.render(time, calm ? 2 : now / 1000, calm ? 0 : mouse.sx, calm ? 0 : mouse.sy, calm ? 1 : (now - born) / 2600);
    journey.style.setProperty('--sky', world.skyColor());

    const [x, ty] = world.loadOnScreen();
    const says = `${clockAt(time)}|${SAYS.find(s => time < s[0])[1]}`;
    if (says !== shown) { shown = says; const [a, b] = says.split('|'); loadTag.firstElementChild.textContent = a; loadTag.lastElementChild.textContent = b; }
    const slide = Math.max(0, Math.min(x - 8, x + loadTag.offsetWidth - innerWidth + 8)); // near the edge the label slides along its pole
    loadTag.style.transform = `translate(${(x - slide).toFixed(1)}px, ${ty.toFixed(1)}px)`;
    loadTag.style.setProperty('--pole', `${slide.toFixed(1)}px`);
    const day = time > 1.9 && time < 5.16;
    loadTag.classList.toggle('ink', day);
    stops.classList.toggle('pale', !day);
    const introTag = !(time > .3 && time < .98 && innerWidth < 960) && !(time < .3 && innerWidth < 360); // no room beside the words
    loadTag.classList.toggle('on', introTag && now - born > 1500 && x > 0 && x < innerWidth - 60);

    const free = inJourney && !document.elementFromPoint(mouse.px, mouse.py)?.closest?.('.step-text > *, .stops');
    const box = free ? world.pick(mouse.px, mouse.py, time) : null;
    boxTag.classList.toggle('on', !!box);
    if (box) { boxTag.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`; boxTag.firstElementChild.textContent = box.id; boxTag.lastElementChild.textContent = `Slot ${box.slot}, ${box.days} ${box.days === 1 ? 'day' : 'days'}`; }
  }

  // journey words
  const mid = y + vh / 2;
  boxes.forEach((b, i) => { const k = (mid - b.top) / b.height; b.el.classList.toggle('lit', k > (i ? .2 : .1) && k < (i === boxes.length - 1 ? 1.2 : .82)); });
  const at = boxes.findIndex(b => mid < b.top + b.height);
  stops.classList.toggle('on', y > journeyTop - vh * .3 && y < journeyEnd - vh * .8);
  stopLinks.forEach((a, i) => { const on = i === at - 1; if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });

  for (const s of sections) s.el.classList.toggle('lit', s.top < y + vh * .78 && s.bottom > y + vh * .22);
  if (mover) { const c = sections.at(-1); mover.style.setProperty('--t', reduced.matches ? 0 : clamp((mid - (c.top + c.bottom) / 2) / (vh * .6), -1, 0).toFixed(4)); }
}
new ResizeObserver(measure).observe($('.page'));
addEventListener('resize', measure);
measure();
drawRing();
requestAnimationFrame(frame);

// Links inside the page. A stop opens in the middle of its scene, and Jarvis with the first agent in front.
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="#"]'), el = link && link.hash.length > 1 && $(link.hash);
  if (!el || link.classList.contains('skip') || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  stopGlide();
  history.pushState(null, '', link.hash);
  travelTo(el === ringSection && !reduced.matches ? agentScroll(0)
    : el.classList.contains('step') ? topOf(el) + (el.offsetHeight - innerHeight) * .45
    : el.id === 'main' ? 0 : topOf(el));
  el.tabIndex = -1; // keyboard and screen reader users carry on from here
  el.focus({ preventScroll: true });
});

/* ---------- Video ----------
   The video plays inside the page. YouTube's player loads only after the visitor presses play. */
const player = $('.player'), play = $('.play', player);
play.addEventListener('click', () => {
  if (!location.protocol.startsWith('http')) { // YouTube refuses to play in a page opened straight from disk
    $('span', play).textContent = 'Plays on the published website';
    return;
  }
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${player.dataset.video}?autoplay=1&rel=0&playsinline=1`;
  f.title = 'Linqhaul Introduction video';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.allowFullscreen = true;
  player.replaceChildren(f);
  f.focus();
});

// The same when the page is opened from a shared link that ends in #jarvis
if (location.hash === '#jarvis' && !reduced.matches) addEventListener('load', () => requestAnimationFrame(() => { measure(); jumpTo(agentScroll(0)); }));

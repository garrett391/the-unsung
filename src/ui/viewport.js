// The page kept where the screen is (owner, 30 Dec 2026: opened from an iPhone's Home Screen and turned on its side, no button
// answered, "as if the tapping and the button positions are off"). A site opened from the Home Screen is a web app, and WebKit
// has turned those badly for years: after a turn the page may be left scrolled, or measured as the screen was before, and a tap
// is then looked for somewhere other than where the button is drawn. Nothing here can mend the browser; it does what is known
// to set it right again: the page is put back at 0, 0, its measure is asked for again a few times after the turn (it is often
// stale in the turn's own event), and in a web app the viewport is declared afresh, which has WebKit lay the page out anew.
// `?view` in the address shows what the browser says of itself, and a mark where each touch is taken to be.

const meta = () => document.querySelector('meta[name=viewport]');
const webApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let seenW = 0,
  seenH = 0,
  base = '',
  flip = false,
  turnT = -1e9,
  timers = [];

function settle() {
  if (scrollX || scrollY) scrollTo(0, 0);
  const el = document.scrollingElement;
  if (el && (el.scrollTop || el.scrollLeft)) el.scrollTop = el.scrollLeft = 0;
  if (document.body.scrollTop || document.body.scrollLeft) document.body.scrollTop = document.body.scrollLeft = 0;
  if (innerWidth !== seenW || innerHeight !== seenH) {
    seenW = innerWidth;
    seenH = innerHeight;
    // (whoever sizes itself by the window hears of it: the renderer)
    dispatchEvent(new Event('resize'));
  }
}

function again() {
  for (const t of timers) clearTimeout(t);
  timers = [80, 250, 500, 1000].map((ms) => setTimeout(settle, ms));
  settle();
}

function turned() {
  const m = meta(),
    now = performance.now(),
    twice = now - turnT < 500;
  turnT = now;
  // (a turn is told twice, by the window and by the screen: said twice, the words would be back as they were)
  if (m && webApp() && !twice) {
    // (`viewport-fit=auto` is what it is without saying so: the words change, and nothing else)
    flip = !flip;
    m.setAttribute('content', flip ? base + ', viewport-fit=auto' : base);
  }
  again();
}

export function keepViewport() {
  base = meta()?.getAttribute('content') || '';
  seenW = innerWidth;
  seenH = innerHeight;
  addEventListener('orientationchange', turned);
  screen.orientation?.addEventListener?.('change', turned);
  addEventListener('resize', () => {
    if (innerWidth !== seenW || innerHeight !== seenH) {
      seenW = innerWidth;
      seenH = innerHeight;
      again();
    }
  });
  addEventListener('pageshow', again);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) again();
  });
  window.visualViewport?.addEventListener('resize', again);
  window.visualViewport?.addEventListener('scroll', settle);
  addEventListener('scroll', settle, { passive: true });
  if (new URLSearchParams(location.search).has('view')) readout();
}

// What the browser says of itself, for a report from a phone: read it out, or send a picture of it.
function readout() {
  const box = document.createElement('div'),
    dot = document.createElement('div');
  box.style.cssText =
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99;pointer-events:none;white-space:pre;' +
    'font:12px/1.35 monospace;color:#fff;background:rgba(0,0,0,.6);padding:6px 9px';
  dot.style.cssText =
    'position:fixed;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;z-index:99;' +
    'pointer-events:none;border:2px solid #ff3a26;display:none';
  document.body.append(box, dot);
  let tap = 'no touch yet';
  addEventListener(
    'pointerdown',
    (e) => {
      const r = e.target.getBoundingClientRect?.();
      tap = `touch ${e.clientX | 0},${e.clientY | 0} page ${e.pageX | 0},${e.pageY | 0}\non ${e.target.id || e.target.tagName}`;
      if (r) tap += ` at ${r.left | 0},${r.top | 0} ${r.width | 0}x${r.height | 0}`;
      dot.style.display = 'block';
      dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    },
    true,
  );
  setInterval(() => {
    const v = window.visualViewport,
      d = document.documentElement;
    box.textContent =
      `${webApp() ? 'web app' : 'browser'}  turn ${screen.orientation?.angle ?? window.orientation ?? '?'}\n` +
      `inner ${innerWidth}x${innerHeight}  client ${d.clientWidth}x${d.clientHeight}\n` +
      `screen ${screen.width}x${screen.height}  scroll ${scrollX | 0},${scrollY | 0}\n` +
      (v
        ? `visual ${v.width | 0}x${v.height | 0} at ${v.offsetLeft | 0},${v.offsetTop | 0} x${v.scale.toFixed(2)}\n`
        : '') +
      tap;
  }, 250);
}

// The switch in Trials between the people as they are and as they were before the graphics audit (owner, 23 Dec 2026: to compare the two
// on his own phone). The old ones are not in this build: they are the whole game as it was at the commit before the first detailed face,
// built once and kept beside this one (public/classic.html, made by tools/classic.mjs), and the switch goes from one page to the other. So
// only one of them is ever loaded, and neither costs the other anything. Saves, chapters and settings are the same browser's, and are shared.
// This file is in both. Which page is opened is remembered: each asks in its head, before anything loads, whether it is the one wanted.
const KEY = 'the-unsung.people',
  OLD = /\/classic(\.html)?$/.test(location.pathname);

export function peopleSwitch(btn) {
  btn.textContent = `CHARACTERS: ${OLD ? 'OLD' : 'NEW'}`;
  btn.addEventListener('click', () => {
    try {
      localStorage.setItem(KEY, OLD ? 'new' : 'old');
    } catch (_) {
      /* no storage: it goes there, and is not remembered */
    }
    location.replace((OLD ? './' : 'classic.html') + location.search);
  });
}

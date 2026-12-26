/** Names shared by lib/resume.ts, lib/person.ts and the script below. No "use client": the layout prints the script. */
export const PLACE = "trackr_place"
export const PICTURE = "trackr_picture"
export const COPY = "trackr-picture"
const SIX_HOURS = 6 * 60 * 60 * 1000

/** Everything on this phone that belongs to one person. Settings (theme, colours, sounds) stay. */
export const PERSONAL = "^(user_notifications_cache|profile_meta_|trackr_(place$|who$|picture$|cache_v1$|scroll:|last_path$)|trackr[_:-](chat_cache|chat_people|chat_keys|chat_pin|recent_convos|latest_msgs|notifications|current_user|last_user|read_timestamps|opp_bookmarks|user_reposts|.*draft))"

/**
 * Runs in <head>, before the first picture:
 *  - the browser blocks storage: things are remembered until the page closes, instead of breaking the app
 *  - another account than last time: nothing of the last one may show
 *  - was the app closed here a short while ago? Then show the picture, skip the launch animation, and put Home behind
 *    the page, so the phone's Back button goes there first
 */
export const RESUME_SCRIPT = `
['localStorage', 'sessionStorage'].forEach(function(name){
  try { window[name].getItem('x') } catch (e) { try {
    var kept = {}, own = function(v){ return { value: v } };
    var store = Object.create(null, {
      getItem: own(function(k){ return k in kept ? kept[k] : null }), setItem: own(function(k, v){ kept[k] = String(v) }),
      removeItem: own(function(k){ delete kept[k] }), clear: own(function(){ kept = {} }), key: own(function(i){ return Object.keys(kept)[i] || null }),
      length: { get: function(){ return Object.keys(kept).length } }
    });
    Object.defineProperty(window, name, { value: store, configurable: true });
  } catch (e) {} }
});
(function(){try{
  var w = window, d = document, root = d.documentElement, ls = localStorage;
  var resumed = /(?:^|; )trackr_resume=1/.test(d.cookie);
  if (resumed) d.cookie = 'trackr_resume=; Max-Age=0; Path=/';
  w.__trackrResumed = resumed;
  var who = null;
  try {
    var part = d.cookie.split('; ').map(function(c){ var i = c.indexOf('='), m = /^sb-.+-auth-token(?:\\.(\\d+))?$/.exec(c.slice(0, i)); return m && c.slice(i + 1) ? { n: +(m[1] || 0), v: decodeURIComponent(c.slice(i + 1)) } : null })
      .filter(Boolean).sort(function(a, b){ return a.n - b.n }).map(function(c){ return c.v }).join('');
    var plain = function(s){ return atob(s.replace(/-/g, '+').replace(/_/g, '/')) };
    if (part.indexOf('base64-') === 0) part = plain(part.slice(7));
    if (part) who = JSON.parse(plain(/"access_token":"[^".]+\\.([^".]+)/.exec(part)[1])).sub;
  } catch (e) {}
  if (who) {
    var last = ls.getItem('trackr_who');
    if (last && last !== who) {
      var mine = new RegExp(${JSON.stringify(PERSONAL)});
      Object.keys(ls).forEach(function(k){ if (mine.test(k)) ls.removeItem(k) });
      sessionStorage.clear(); d.cookie = 'trackr_last=; Max-Age=0; Path=/';
      if (w.caches) caches.delete('trackr-pages').catch(function(){});
    }
    if (last !== who) ls.setItem('trackr_who', who);
  }
  var place = JSON.parse(ls.getItem('${PLACE}') || 'null'), here = location.pathname + location.search;
  var app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var nav = performance.getEntriesByType('navigation')[0], kind = nav && nav.type;
  var fresh = !sessionStorage.getItem('trackr_launched'), age = place ? Date.now() - place.at : -1;
  if (!place || !who || place.uid !== who || place.path !== here || age < 0 || age > ${SIX_HOURS}) return;
  if (!resumed && !d.wasDiscarded && !(app && (fresh || kind === 'reload' || kind === 'back_forward'))) return;
  w.__trackrBack = place;
  var pages = w.navigation && w.navigation.entries ? w.navigation.entries().length : history.length;
  if (app && pages === 1 && location.pathname !== '/dashboard') {
    history.replaceState({ trackrHome: 1 }, '', '/dashboard');
    history.pushState(null, '', here);
    addEventListener('popstate', function(e){
      if (!e.state || !e.state.trackrHome) return;
      e.stopImmediatePropagation();
      if (w.__trackrHome) w.__trackrHome(); else location.replace('/dashboard');
    });
  }
  var shot = JSON.parse(ls.getItem('${PICTURE}') || 'null');
  if (!shot || shot.at !== place.at) return;
  if (place.bars) root.setAttribute('data-chrome-hidden', '');
  var box = d.createElement('div');
  box.id = '${COPY}'; box.setAttribute('aria-hidden', 'true'); box.className = 'font-sans antialiased';
  box.innerHTML = shot.html;
  root.appendChild(box);
  var put = function(){ box.querySelectorAll('[data-top],[data-left]').forEach(function(el){ el.scrollTop = +el.getAttribute('data-top') || 0; el.scrollLeft = +el.getAttribute('data-left') || 0 }) };
  requestAnimationFrame(function(){ put(); requestAnimationFrame(put) });
  // A finger may be on it before the app is ready: comeBack (lib/resume.ts) follows what it did
  var hold = w.__trackrHold = { touched: false, down: false, at: 0 };
  var on = function(names, f){ names.split(' ').forEach(function(n){ box.addEventListener(n, function(){ f(); hold.at = performance.now() }, { capture: true, passive: true }) }) };
  on('touchstart', function(){ hold.touched = hold.down = true });
  on('pointerdown wheel', function(){ hold.touched = true });
  on('touchend touchcancel', function(){ hold.down = false });
  on('scroll', function(){});
  box.addEventListener('click', function(e){ w.__trackrTap = { x: e.clientX, y: e.clientY, at: Date.now() } });
  // Never stay in front of a page that can't get ready
  var away = function(){ box.remove() };
  setTimeout(away, 40000);
  addEventListener('load', function(){ setTimeout(away, 20000) });
}catch(e){}})();
`

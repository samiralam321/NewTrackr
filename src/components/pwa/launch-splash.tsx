/**
 * Animated launch screen for the installed app. Android first shows its own still splash (the icon on
 * white, from the manifest); this takes over from it in the same place: the purple tile settles, the
 * berry drops in and squashes, the sprout unfurls, it blinks, light sweeps across the tile, and the
 * wordmark rises underneath. Pure HTML + CSS, so it animates before any JavaScript has loaded.
 *
 * Hidden unless the script in <head> adds `pwa-launch` to <html> (installed app, first screen of a
 * session, not when it returns to a recent place). The same script removes it once the page has loaded.
 */
export function LaunchSplash() {
  return (
    <div id="launch-splash" aria-hidden="true">
      <div className="ls-center">
        <div className="ls-tile">
          <span className="ls-glow" />
          <span className="ls-sheen" />
          <span className="ls-shadow" />
          <svg viewBox="0 0 120 120" className="ls-berry">
            <defs>
              <radialGradient id="ls-body" cx="36%" cy="32%" r="75%">
                <stop offset="0" stopColor="#D6C8FF" />
                <stop offset="0.5" stopColor="#A685F5" />
                <stop offset="1" stopColor="#7444E0" />
              </radialGradient>
              <linearGradient id="ls-leaf" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#A6E98F" />
                <stop offset="1" stopColor="#4CB944" />
              </linearGradient>
            </defs>
            <g className="ls-sprout">
              <path d="M60 42 V24" stroke="#3F8F2F" strokeWidth="5.5" strokeLinecap="round" />
              <g className="ls-leaf-l">
                <path d="M58 26 C46 12 28 14 26 24 C30 34 48 34 58 26 Z" fill="url(#ls-leaf)" stroke="#2F6F25" strokeWidth="2.6" strokeLinejoin="round" />
              </g>
              <g className="ls-leaf-r">
                <path d="M62 26 C74 12 92 14 94 24 C90 34 72 34 62 26 Z" fill="url(#ls-leaf)" stroke="#2F6F25" strokeWidth="2.6" strokeLinejoin="round" />
              </g>
            </g>
            <ellipse cx="60" cy="76" rx="40" ry="36" fill="url(#ls-body)" stroke="#4C1D95" strokeWidth="3.2" />
            <ellipse cx="43" cy="57" rx="10" ry="5.5" fill="#fff" opacity="0.45" transform="rotate(-25 43 57)" />
            <g className="ls-eyes">
              <ellipse cx="46" cy="76" rx="5.6" ry="7" fill="#1B1433" />
              <ellipse cx="74" cy="76" rx="5.6" ry="7" fill="#1B1433" />
              <circle cx="48" cy="73" r="2.1" fill="#fff" />
              <circle cx="76" cy="73" r="2.1" fill="#fff" />
            </g>
            <path className="ls-smile" d="M52 89 Q60 96 68 89" stroke="#1B1433" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          </svg>
        </div>
        <div className="ls-word">Trackr</div>
        <div className="ls-dots"><i /><i /><i /></div>
      </div>
    </div>
  )
}

/** Runs in <head> before first paint: show the splash on the first screen of an installed-app session. */
export const LAUNCH_SPLASH_SCRIPT = `
(function(){try{
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!standalone || sessionStorage.getItem('trackr_launched')) return;
  sessionStorage.setItem('trackr_launched', '1');
  if (window.__trackrBack || window.__trackrResumed) return; // back to where you were (lib/resume.ts)
  var root = document.documentElement; root.classList.add('pwa-launch');
  var start = Date.now(), done = false;
  function hide(){ if (done) return; done = true;
    var wait = Math.max(0, 1500 - (Date.now() - start));
    setTimeout(function(){ root.classList.add('pwa-launch-out');
      setTimeout(function(){ root.classList.remove('pwa-launch','pwa-launch-out'); }, 420); }, wait); }
  if (document.readyState === 'complete') hide(); else window.addEventListener('load', hide);
  setTimeout(hide, 3500);
}catch(e){}})();
`

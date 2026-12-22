/**
 * The Trackr loading screen: the berry mascot hops, squashes when it lands, its sprout swings and it blinks,
 * while a ring of progress dots chases round it and the line underneath changes. Pure CSS, no JS needed,
 * so it animates even before the app has hydrated.
 */
export function TrackrLoader({ fullScreen = true }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading Trackr"
      className={`${fullScreen ? "min-h-[100dvh]" : "min-h-[60vh]"} w-full grid place-items-center bg-white dark:bg-black`}
    >
      <div className="flex flex-col items-center">
        <div className="tl-stage relative w-[132px] h-[132px]">
          {/* orbiting dots */}
          <div className="tl-orbit absolute inset-0" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <span
                key={i}
                className="tl-dot absolute left-1/2 top-1/2 w-[7px] h-[7px] -ml-[3.5px] -mt-[3.5px] rounded-full bg-violet-600"
                style={{ transform: `rotate(${i * 45}deg) translateY(-62px)`, animationDelay: `${i * 0.11}s` }}
              />
            ))}
          </div>
          <span className="tl-shadow absolute left-1/2 bottom-[22px] w-[46px] h-[7px] -ml-[23px] rounded-[50%] bg-[#0f1419]/15 dark:bg-white/10" aria-hidden="true" />
          <svg viewBox="0 0 120 120" className="tl-berry absolute left-1/2 top-[18px] -ml-[38px] w-[76px] h-[76px] overflow-visible" aria-hidden="true">
            <defs>
              <radialGradient id="tl-body" cx="36%" cy="32%" r="75%">
                <stop offset="0" stop-color="#C4B5FD" />
                <stop offset="0.55" stop-color="#9F7AEA" />
                <stop offset="1" stop-color="#6D28D9" />
              </radialGradient>
              <linearGradient id="tl-leaf" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#9BE38A" />
                <stop offset="1" stop-color="#4CB944" />
              </linearGradient>
            </defs>
            <g className="tl-sprout">
              <path d="M60 40 V22" stroke="#3F8F2F" strokeWidth="5" strokeLinecap="round" />
              <path d="M58 24 C46 10 28 12 26 22 C30 32 48 32 58 24 Z" fill="url(#tl-leaf)" stroke="#2F6F25" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M62 24 C74 10 92 12 94 22 C90 32 72 32 62 24 Z" fill="url(#tl-leaf)" stroke="#2F6F25" strokeWidth="2.6" strokeLinejoin="round" />
            </g>
            <ellipse cx="60" cy="74" rx="42" ry="38" fill="url(#tl-body)" stroke="#4C1D95" strokeWidth="3.4" />
            <ellipse cx="42" cy="54" rx="11" ry="6" fill="#fff" opacity="0.4" transform="rotate(-25 42 54)" />
            <g className="tl-eyes">
              <ellipse cx="45" cy="74" rx="6" ry="7.4" fill="#1B1433" />
              <ellipse cx="75" cy="74" rx="6" ry="7.4" fill="#1B1433" />
              <circle cx="47" cy="71" r="2.2" fill="#fff" />
              <circle cx="77" cy="71" r="2.2" fill="#fff" />
            </g>
            <path d="M52 88 Q60 95 68 88" stroke="#1B1433" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <ellipse cx="34" cy="86" rx="6.5" ry="4" fill="#FF8FB8" opacity="0.55" />
            <ellipse cx="86" cy="86" rx="6.5" ry="4" fill="#FF8FB8" opacity="0.55" />
          </svg>
        </div>
        <div className="mt-3 h-6 overflow-hidden text-[15px] font-semibold text-[#536471] dark:text-[#71767b]" aria-hidden="true">
          <div className="tl-lines flex flex-col items-center">
            <span className="h-6 leading-6">Warming up your feed</span>
            <span className="h-6 leading-6">Counting your streak</span>
            <span className="h-6 leading-6">Finding what&rsquo;s new</span>
            <span className="h-6 leading-6">Warming up your feed</span>
          </div>
        </div>
      </div>
    </div>
  )
}

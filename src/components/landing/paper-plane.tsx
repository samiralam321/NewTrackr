/**
 * A paper plane that flies through the landing hero: it climbs out of the trees, does a loop-the-loop,
 * glides over the headline leaving a dashed trail, and swoops out the other side.
 *
 * Pure SVG animation (animateMotion along a path, the trail revealed by a mask in step with the plane), so it
 * needs no JavaScript and runs off the main thread. It sits behind the hero text. Desktop and phones get
 * their own routes so the plane stays clear of the headline on both. Hidden for reduced motion.
 */

type Route = { viewBox: string; d: string; className: string }

const DESKTOP: Route = {
  viewBox: "0 0 1600 900",
  className: "hidden md:block",
  d: "M -60 760 C 80 700 170 600 230 480 C 270 400 340 330 330 260 C 320 200 240 190 225 245 C 210 300 290 330 360 290 C 470 220 600 105 800 100 C 1000 95 1180 150 1290 260 C 1360 330 1430 370 1480 330 C 1530 290 1560 230 1680 190",
}

const PHONE: Route = {
  viewBox: "0 0 390 844",
  className: "md:hidden",
  d: "M -40 720 C 120 690 330 650 352 540 C 366 466 312 430 296 474 C 282 514 342 522 368 462 C 396 396 384 280 300 212 C 232 158 120 128 -60 96",
}

// Flight takes 70% of each cycle, then the sky stays empty for a moment before the next pass
const CYCLE = "14s"
const KEY_TIMES = "0;0.7;1"

function Plane({ id }: { id: string }) {
  // Drawn pointing along +x so it banks with the path
  return (
    <g filter={`url(#pp-shadow-${id})`}>
      <g transform="scale(1.3)">
      <g>
        <animateTransform attributeName="transform" type="rotate" values="-5;5;-5" dur="1.8s" repeatCount="indefinite" />
        <path d="M26 0 L-22 -14 L-8 1 Z" fill="#FFFFFF" stroke="#6B46C1" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M26 0 L-8 1 L-16 15 Z" fill="#E9E3FF" stroke="#6B46C1" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M26 0 L-8 1 L-11 7 Z" fill="#C9BCF5" stroke="#6B46C1" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M26 0 L-8 1" stroke="#6B46C1" strokeWidth="1" opacity="0.55" />
      </g>
      </g>
    </g>
  )
}

function Flight({ route, id }: { route: Route; id: string }) {
  return (
    <svg
      className={`hero-plane absolute inset-0 w-full h-full pointer-events-none ${route.className}`}
      viewBox={route.viewBox}
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter id={`pp-shadow-${id}`} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="6" stdDeviation="4" floodColor="#2D2459" floodOpacity="0.22" />
        </filter>
        {/* The trail appears behind the plane as it flies */}
        <mask id={`pp-trail-${id}`} maskUnits="userSpaceOnUse">
          <path d={route.d} pathLength={1} fill="none" stroke="#fff" strokeWidth="8" strokeDasharray="1 1" strokeDashoffset="1">
            <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes={KEY_TIMES} dur={CYCLE} begin="1.2s" repeatCount="indefinite" />
          </path>
        </mask>
      </defs>

      <g opacity="0">
        <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.03;0.66;0.8;1" dur={CYCLE} begin="1.2s" repeatCount="indefinite" />
        <path
          d={route.d}
          fill="none"
          stroke="#6B46C1"
          strokeOpacity="0.38"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="2 10"
          mask={`url(#pp-trail-${id})`}
        />
        <g>
          <animateMotion path={route.d} rotate="auto" keyPoints="0;1;1" keyTimes={KEY_TIMES} calcMode="linear" dur={CYCLE} begin="1.2s" repeatCount="indefinite" />
          <Plane id={id} />
        </g>
      </g>
    </svg>
  )
}

export function PaperPlane() {
  return (
    <div className="absolute inset-0 z-[5] overflow-hidden pointer-events-none" aria-hidden="true">
      <Flight route={DESKTOP} id="d" />
      <Flight route={PHONE} id="m" />
    </div>
  )
}

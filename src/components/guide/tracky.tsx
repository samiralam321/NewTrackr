/**
 * Tracky, the berry who knows Trackr. One drawing for every place: he stands in his chat, and sits on the edge of
 * things (the pencil, his answers) with his body behind the edge and his arms and legs in front of it.
 * The poses are CSS (.jm in globals.css), so a change of mood draws nothing again.
 */

export type Pose = "idle" | "wave" | "think" | "talk" | "happy" | "shrug" | "wow" | "wink" | "sleep"

const INK = "#2E1065"

function Leg({ side, sit }: { side: 1 | -1; sit?: boolean }) {
  const x = 11 * side, end = sit ? 38 : 50
  return (
    <g className={`jm-leg ${side > 0 ? "jm-leg-r" : "jm-leg-l"}`}>
      <path d={`M${x} ${sit ? 24 : 30} V${end}`} className="jm-line" stroke={INK} strokeWidth="8.5" strokeLinecap="round" />
      <path d={`M${x} ${sit ? 24 : 30} V${end}`} className="jm-limb" stroke="#7C4DE0" strokeWidth="3.6" strokeLinecap="round" />
      {/* A white trainer, toes outwards */}
      <g transform={`translate(${x} ${end}) scale(${side} 1)`}>
        <path d="M-6 0.5 C-6 -4 6 -4.5 7 -0.5 C11 0.5 16 2.5 16 7 V9.5 H-6 Z" fill="#fff" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M-4.5 7 H14.5" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" />
      </g>
    </g>
  )
}

function Arm({ side }: { side: 1 | -1 }) {
  return (
    <g className={side > 0 ? "jm-arm-r" : "jm-arm-l"}>
      <path d={`M${31 * side} 9 Q${41 * side} 13 ${42 * side} 25`} fill="none" className="jm-line" stroke={INK} strokeWidth="8.5" strokeLinecap="round" />
      <path d={`M${31 * side} 9 Q${41 * side} 13 ${42 * side} 25`} fill="none" className="jm-limb" stroke="#7C4DE0" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx={42 * side} cy="27" r="6.6" fill="#C4B5FD" className="jm-line" stroke={INK} strokeWidth="2.6" />
    </g>
  )
}

/** The face turns as a whole, and the eyes a bit further (--lx, --ly from -1 to 1) */
function Face() {
  return (
    <>
      <ellipse cx="-23" cy="9" rx="5.6" ry="3.4" fill="#FB7185" opacity="0.55" />
      <ellipse cx="23" cy="9" rx="5.6" ry="3.4" fill="#FB7185" opacity="0.55" />
      <g className="jm-eyes">
        <g className="jm-look">
          <g className="jm-eye">
            <ellipse cx="-12.5" cy="-2" rx="5.2" ry="6.4" fill={INK} />
            <circle cx="-10.6" cy="-4.6" r="2" fill="#fff" />
          </g>
          <g className="jm-eye jm-eye-r">
            <ellipse cx="12.5" cy="-2" rx="5.2" ry="6.4" fill={INK} />
            <circle cx="14.4" cy="-4.6" r="2" fill="#fff" />
          </g>
        </g>
      </g>
      <path className="jm-happy-eyes" d="M-18 -1 Q-12.5 -8 -7 -1 M7 -1 Q12.5 -8 18 -1" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      <path className="jm-m-smile" d="M-7 11 Q0 18 7 11" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path className="jm-m-open" d="M-7.5 9.5 H7.5 C7.5 21 -7.5 21 -7.5 9.5Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path className="jm-m-flat" d="M-5 13.5 Q0 11 6 13" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <ellipse className="jm-m-o" cx="0" cy="14" rx="3.6" ry="4.6" fill={INK} />
    </>
  )
}

function Body({ face = true }: { face?: boolean }) {
  return (
    <g className="jm-body">
      <path d="M0 -34 Q1.5 -41 0 -47" stroke="#166534" strokeWidth="3.4" strokeLinecap="round" fill="none" />
      <g className="jm-leaves">
        <path d="M0 -45 C-6 -57 -21 -57 -25 -49 C-17 -43 -8 -42 0 -45Z" fill="#4ADE80" stroke="#166534" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M0 -45 C6 -57 21 -57 25 -49 C17 -43 8 -42 0 -45Z" fill="#22C55E" stroke="#166534" strokeWidth="2.4" strokeLinejoin="round" />
      </g>
      {/* Flat layers instead of a gradient: ids would clash when he is on the page more than once */}
      <circle r="36" fill="#7C4DE0" />
      <circle cx="-3" cy="-4" r="31" fill="#9470EE" />
      <circle cx="-7" cy="-9" r="22" fill="#A98BF4" />
      <circle r="36" fill="none" className="jm-line" stroke={INK} strokeWidth="3" />
      <ellipse cx="-15" cy="-20" rx="8.5" ry="4.6" fill="#fff" opacity="0.6" transform="rotate(-30 -15 -20)" />
      {face && <g className="jm-face"><Face /></g>}
    </g>
  )
}

const BOX = "-60 -62 120 126"

/** On his own two feet */
export function Tracky({ pose = "idle", className = "", style }: { pose?: Pose; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox={BOX} fill="none" aria-hidden="true" data-pose={pose} className={`jm overflow-visible ${className}`} style={style}>
      <ellipse className="jm-shadow" cx="0" cy="60" rx="30" ry="3.6" fill="#1E1040" opacity="0.16" />
      <g className="jm-whole"><Leg side={-1} /><Leg side={1} /><Arm side={-1} /><Body /><Arm side={1} /></g>
    </svg>
  )
}

/** Sitting on an edge: this half goes behind it, the other one in front. In the 64 x 67 box of .jm-perch the edge is 21px above the bottom. */
export const TrackyBehind = ({ className = "" }: { className?: string }) => (
  <>
    <svg viewBox={BOX} fill="none" aria-hidden="true" className={`overflow-visible ${className}`}><Body face={false} /></svg>
    {/* A drawing of its own, so that turning it is the work of the graphics chip */}
    <svg viewBox={BOX} fill="none" aria-hidden="true" className={`jm-turn overflow-visible ${className}`}><g className="jm-body"><Face /></g></svg>
  </>
)
export const TrackyFront = ({ className = "" }: { className?: string }) => (
  <svg viewBox={BOX} fill="none" aria-hidden="true" className={`overflow-visible ${className}`}><Leg side={-1} sit /><Leg side={1} sit /><Arm side={-1} /><Arm side={1} /></svg>
)

/** His face as an icon, drawn in the line style of the buttons around it */
export function TrackyIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="14.2" r="7.6" />
      <path d="M12 6.6 C10.8 3 7.2 2.2 5.4 3.4 C6.4 5.8 9.4 7 12 6.6 C14.6 7 17.6 5.8 18.6 3.4 C16.8 2.2 13.2 3 12 6.6" />
      <path d="M9.4 13 V13.6 M14.6 13 V13.6" strokeWidth="2.4" />
      <path d="M9.8 16.8 Q12 18.6 14.2 16.8" strokeWidth="1.8" />
    </svg>
  )
}

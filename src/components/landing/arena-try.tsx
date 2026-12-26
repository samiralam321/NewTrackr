'use client'

/** An Arena question anyone can answer on the landing page. Nothing is saved or sent. */

import Link from "next/link"
import { useState } from "react"
import { ArrowRight, Check, X } from "lucide-react"
import { Berry } from "./berry"

const QUESTIONS = [
  {
    ask: "What does Python print?", code: 'print("5" * 3)', options: ["15", "555", "5 5 5", "An error"], right: 1,
    why: "The quotes make it text, and multiplying text repeats it: three copies of 5, side by side. For 15 you need int(\"5\") * 3.",
  },
  {
    ask: "Six students each shake hands once with everyone else. How many handshakes is that?", options: ["12", "15", "30", "36"], right: 1,
    why: "Each of the 6 shakes 5 hands, which makes 30. But that counts every handshake twice, so it is 30 / 2 = 15.",
  },
  {
    ask: "You press Undo. Which structure knows what to undo first?", options: ["A queue", "A heap", "A stack", "A hash map"], right: 2,
    why: "Undo takes back the last thing you did. A stack also gives back the last item first, so every edit goes on top of it.",
  },
]

export function ArenaTry() {
  const [n, setN] = useState(0)
  const [pick, setPick] = useState<number | null>(null)
  const q = QUESTIONS[n], done = pick !== null, won = pick === q.right

  return (
    <div className="la">
      <div className="la-side">
        <h2 className="l-h2">Go on, <em>try one.</em></h2>
        <p className="l-sub">The Daily Arena has five of these every day: code, maths and logic. This one is just for fun.</p>
        <Berry key={`${n}-${pick}`} mood={!done ? "idle" : won ? "happy" : "sad"} className="la-berry" />
      </div>

      <div className="la-main">
        <div key={n} className="la-q">
          <h3>{q.ask}</h3>
          {q.code && <pre>{q.code}</pre>}
          <div className="la-opts">
            {q.options.map((o, i) => {
              const state = !done ? undefined : i === q.right ? "right" : i === pick ? "wrong" : "rest"
              return (
                <button key={o} type="button" data-state={state} disabled={done} onClick={() => setPick(i)} style={{ ["--i" as string]: i }}>
                  <span>{o}</span>
                  {state === "right" && <Check aria-label="Correct answer" />}
                  {state === "wrong" && <X aria-label="Your answer, not correct" />}
                </button>
              )
            })}
          </div>
        </div>
        <div className="la-after" aria-live="polite">
          {done && (
            <div>
              <p><b>{won ? "Right." : "Not this time."}</b> {q.why}</p>
              <div className="la-next">
                <button type="button" onClick={() => { setPick(null); setN((n + 1) % QUESTIONS.length) }}>Another question</button>
                <Link href="/auth">Play today’s five <ArrowRight aria-hidden="true" /></Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

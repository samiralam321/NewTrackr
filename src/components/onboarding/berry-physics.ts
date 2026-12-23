/**
 * The physics of the pile on the welcome screen, apart from anything on the page: circles that fall, bounce, roll and
 * come to rest, and one pill (the @username), which is a few circles on a stick. Small steps, positions first.
 */

export type Ball = { x: number; y: number; px: number; py: number; vx: number; vy: number; r: number; a: number; spin: number; tag: boolean }
export type World = {
  balls: Ball[]
  stick: Ball[]
  gap: number
  width: number
  ground: number
  /** Sideways pull while the phone is tilted, as a share of the weight */
  lean: number
  goal: { x: number; y: number } | null
  held: { b: Ball; x: number; y: number } | null
}

export const newBall = (x: number, y: number, r: number, more: Partial<Ball> = {}): Ball => ({ x, y, px: x, py: y, vx: 0, vy: 0, r, a: 0, spin: 0, tag: false, ...more })

export const atRest = (w: World) => !w.held && !w.goal && w.balls.every(b => Math.abs(b.vx) + Math.abs(b.vy) < 14 && Math.abs(b.spin) < 0.12)

export function step(w: World, dt: number) {
  const { balls, stick, gap, goal, held, lean, ground } = w, W = w.width, n = stick.length
  // Always about 1/360 of a second, also when the phone draws slowly
  const STEPS = Math.max(1, Math.ceil(dt * 360))
  const h = dt / STEPS
  for (let s = 0; s < STEPS; s++) {
    // A name should be readable: a pill that leans too far tips over, towards the side it already leans to
    if (!goal && n > 1) {
      const dx = stick[n - 1].x - stick[0].x, dy = stick[n - 1].y - stick[0].y, l = Math.hypot(dx, dy) || 1
      const steep = Math.abs(dy / l) - 0.42
      if (steep > 0) {
        const turn = (dx * dy > 0 ? -1 : 1) * Math.min(1, steep * 3) * 5200 * h
        stick.forEach((b, i) => { const k = (i / (n - 1)) * 2 - 1; b.vx += (-dy / l) * k * turn; b.vy += (dx / l) * k * turn })
      }
    }
    for (const b of balls) {
      if (goal) {
        const dx = goal.x - b.x, dy = goal.y - b.y
        b.vx += (dx * 70 - b.vx * 9) * h
        b.vy += (dy * 70 - b.vy * 9) * h
      } else {
        b.vy += 2300 * h
        b.vx += lean * 2300 * h
      }
      if (held?.b === b) { b.vx = (held.x - b.x) * 22; b.vy = (held.y - b.y) * 22 }
      const v = Math.hypot(b.vx, b.vy)
      if (v > 2600) { b.vx *= 2600 / v; b.vy *= 2600 / v }
      b.px = b.x; b.py = b.y
      b.x += b.vx * h; b.y += b.vy * h
    }
    type Hit = { a: Ball; b: Ball | null; nx: number; ny: number; speed: number }
    const hits: Hit[] = []
    if (!goal) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j]
          if (a.tag && b.tag) continue
          const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r
          if (Math.abs(dx) > min || Math.abs(dy) > min) continue
          const d = Math.hypot(dx, dy) || 0.01
          if (d >= min) continue
          const nx = dx / d, ny = dy / d, wa = b.r * b.r, wb = a.r * a.r, push = (min - d) / (wa + wb)
          hits.push({ a, b, nx, ny, speed: (b.vx - a.vx) * nx + (b.vy - a.vy) * ny })
          a.x -= nx * push * wa; a.y -= ny * push * wa
          b.x += nx * push * wb; b.y += ny * push * wb
        }
        if (a.y + a.r > ground) { hits.push({ a, b: null, nx: 0, ny: -1, speed: -a.vy }); a.y = ground - a.r }
        if (a.x < a.r) { hits.push({ a, b: null, nx: 1, ny: 0, speed: a.vx }); a.x = a.r }
        if (a.x > W - a.r) { hits.push({ a, b: null, nx: -1, ny: 0, speed: -a.vx }); a.x = W - a.r }
      }
      // The pill stays straight: the line that fits its circles best, with the circles put back on it
      let cx = 0, cy = 0, lx = 0, ly = 0
      for (const b of stick) { cx += b.x / n; cy += b.y / n }
      stick.forEach((b, i) => { const k = i - (n - 1) / 2; lx += (b.x - cx) * k; ly += (b.y - cy) * k })
      const l = Math.hypot(lx, ly) || 1
      stick.forEach((b, i) => { const k = (i - (n - 1) / 2) * gap; b.x = cx + (lx / l) * k; b.y = cy + (ly / l) * k })
    }
    for (const b of balls) { b.vx = (b.x - b.px) / h; b.vy = (b.y - b.py) / h }
    for (const c of hits) {
      const { a, b, nx, ny } = c
      // A hard knock bounces, a soft one doesn't: that is what lets the pile come to rest
      const bounce = c.speed < -150 ? -c.speed * (b ? 0.28 : 0.4) : 0
      const rvx = b ? b.vx - a.vx : a.vx, rvy = b ? b.vy - a.vy : a.vy
      const add = Math.max(0, bounce - (rvx * nx + rvy * ny))
      const tx = -ny, ty = nx, slip = (rvx * tx + rvy * ty) * 0.06
      if (b) {
        const wa = b.r * b.r / (a.r * a.r + b.r * b.r), wb = 1 - wa
        a.vx -= nx * add * wa - tx * slip * wa; a.vy -= ny * add * wa - ty * slip * wa
        b.vx += nx * add * wb - tx * slip * wb; b.vy += ny * add * wb - ty * slip * wb
      } else {
        a.vx += nx * add - tx * slip; a.vy += ny * add - ty * slip
      }
    }
    for (const b of balls) {
      // Slow ones lose their last bit of speed sooner, so a wide pile doesn't creep for long
      const drag = 1 - (Math.abs(b.vx) + Math.abs(b.vy) < 90 ? 3.2 : 0.35) * h
      b.vx *= drag; b.vy *= drag
      // They roll, and like a tumbler toy they find their feet again
      b.spin += ((b.vx / b.r) * 0.9 - b.spin) * Math.min(1, h * 7) - b.a * 26 * h
      b.a += b.spin * h
    }
  }
}

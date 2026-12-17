/**
 * Route planner for the hero telemetry pulses.
 *
 * Pulses travel along the major lines of `.hero-blueprint` (120px tiles, centred horizontally,
 * anchored to the top). In the background plane's own pixels those lines sit on
 * x ≡ W/2 − 60 (mod 120) and y ≡ 0 (mod 120).
 *
 * Routes are Manhattan polylines on that lattice (straight runs with 90° L-turns) that never
 * touch an obstacle rectangle (headline block, panel, HUD…). Planning is pure and seeded, so the
 * same layout always yields the same routes.
 */

export const GRID_STEP = 120

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Route {
  /** Corner and end points, in background-plane pixels (on grid lines). */
  points: readonly (readonly [number, number])[]
  /** Total length in px. */
  length: number
}

export interface PlanOptions {
  width: number
  height: number
  obstacles: readonly Rect[]
  seed: number
  /** Rows above this y are left alone (navbar). */
  minY: number
  /** Upper bound on the number of routes. */
  maxRoutes: number
  /** Allowed number of 90° turns per route. */
  turns: readonly [min: number, max: number]
  /** Allowed route length, in grid edges. */
  edges: readonly [min: number, max: number]
  /** Longest straight run, in grid edges. */
  maxLeg: number
}

type Dir = 0 | 1 | 2 | 3 // right, down, left, up
const DX = [1, 0, -1, 0] as const
const DY = [0, 1, 0, -1] as const

export function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** Grid line positions inside the plane. */
export function gridLines(width: number, height: number, minY: number) {
  const x0 = (((width / 2 - GRID_STEP / 2) % GRID_STEP) + GRID_STEP) % GRID_STEP
  const xs: number[] = []
  for (let x = x0; x <= width; x += GRID_STEP) xs.push(x)
  const ys: number[] = []
  for (let y = Math.ceil(minY / GRID_STEP) * GRID_STEP; y <= height; y += GRID_STEP) ys.push(y)
  return { xs, ys }
}

function segmentHits(ax: number, ay: number, bx: number, by: number, r: Rect) {
  const l = Math.min(ax, bx)
  const rr = Math.max(ax, bx)
  const t = Math.min(ay, by)
  const b = Math.max(ay, by)
  return l <= r.right && rr >= r.left && t <= r.bottom && b >= r.top
}

export function planRoutes({ width, height, obstacles, seed, minY, maxRoutes, turns, edges: edgeRange, maxLeg }: PlanOptions): Route[] {
  const { xs, ys } = gridLines(width, height, minY)
  const nx = xs.length
  const ny = ys.length
  if (nx < 2 || ny < 2) return []

  const blocked = (ax: number, ay: number, bx: number, by: number) =>
    obstacles.some((o) => segmentHits(ax, ay, bx, by, o))

  // free[dir][j * nx + i]: can we step from node (i, j) in direction dir?
  const free: boolean[][] = [[], [], [], []]
  let freeEdges = 0
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
        const ni = i + DX[d]
        const nj = j + DY[d]
        const ok =
          ni >= 0 &&
          ni < nx &&
          nj >= 0 &&
          nj < ny &&
          !blocked(xs[i], ys[j], xs[ni], ys[nj])
        free[d][j * nx + i] = ok
        if (ok && (d === 0 || d === 1)) freeEdges++
      }
    }
  }

  const rand = mulberry32(seed)
  const randInt = (n: number) => Math.floor(rand() * n)
  const target = Math.min(maxRoutes, Math.max(6, Math.round(freeEdges / 3)))
  const usedEdges = new Set<string>()
  const edgeKey = (i: number, j: number, d: Dir) =>
    d === 0 || d === 1 ? `${i},${j},${d}` : `${i + DX[d]},${j + DY[d]},${d - 2}`

  const routes: Route[] = []
  for (let attempt = 0; routes.length < target && attempt < target * 80; attempt++) {
    let i = randInt(nx)
    let j = randInt(ny)
    const startDirs = ([0, 1, 2, 3] as Dir[]).filter((d) => free[d][j * nx + i])
    if (startDirs.length === 0) continue
    let dir = startDirs[randInt(startDirs.length)]

    const legs = 1 + turns[0] + randInt(turns[1] - turns[0] + 1)
    const points: [number, number][] = [[xs[i], ys[j]]]
    const edges: string[] = []
    const visited = new Set<number>([j * nx + i])

    for (let leg = 0; leg < legs; leg++) {
      const want = 1 + randInt(maxLeg)
      let steps = 0
      while (steps < want && free[dir][j * nx + i]) {
        const ni = i + DX[dir]
        const nj = j + DY[dir]
        if (visited.has(nj * nx + ni)) break
        edges.push(edgeKey(i, j, dir))
        i = ni
        j = nj
        visited.add(j * nx + i)
        steps++
      }
      if (steps === 0) break
      points.push([xs[i], ys[j]])
      if (leg < legs - 1) {
        const turns = ([(dir + 1) % 4, (dir + 3) % 4] as Dir[]).filter((d) => free[d][j * nx + i])
        if (turns.length === 0) break
        dir = turns[randInt(turns.length)]
      }
    }

    const n = edges.length
    if (points.length - 2 < turns[0] || n < edgeRange[0] || n > edgeRange[1]) continue
    const overlap = edges.filter((e) => usedEdges.has(e)).length / n
    if (overlap > 0.34) continue

    edges.forEach((e) => usedEdges.add(e))
    routes.push({ points, length: n * GRID_STEP })
  }
  return routes
}

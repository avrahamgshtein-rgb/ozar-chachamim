// The little maze of the Ramchal's parable (components/beitMidrash/Maze.tsx). Pure: passages, walls and the
// way to the middle. The maze itself (content/beit-midrash/93.json) comes from the sample page.

/** The side of a cell in the drawing's units. */
export const CELL = 20

const key = (c: number[]) => `${c[0]},${c[1]}`
const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]]

export function passages(edges: number[][]): (a: number[], b: number[]) => boolean {
  const open = new Set(edges.flatMap(([a, b, c, d]) => [`${a},${b}|${c},${d}`, `${c},${d}|${a},${b}`]))
  return (a, b) => open.has(`${key(a)}|${key(b)}`)
}

/** The shortest way from `from` to `to`, both ends included; empty when there is none. */
export function mazePath(edges: number[][], from: number[], to: number[]): number[][] {
  const joined = passages(edges)
  const came = new Map<string, number[] | null>([[key(from), null]])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]
    if (key(c) === key(to)) {
      const path: number[][] = []
      for (let at: number[] | null = c; at; at = came.get(key(at)) ?? null) path.unshift(at)
      return path
    }
    for (const [x, y] of STEPS) {
      const next = [c[0] + x, c[1] + y]
      if (joined(c, next) && !came.has(key(next))) {
        came.set(key(next), c)
        queue.push(next)
      }
    }
  }
  return []
}

/** The drawing of the walls: the outer square, and a wall between any two neighbours with no passage. */
export function wallPath(edges: number[][], size: number): string {
  const joined = passages(edges)
  const side = size * CELL
  let d = `M0 0h${side}v${side}h-${side}z`
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (x + 1 < size && !joined([x, y], [x + 1, y])) d += `M${(x + 1) * CELL} ${y * CELL}v${CELL}`
      if (y + 1 < size && !joined([x, y], [x, y + 1])) d += `M${x * CELL} ${(y + 1) * CELL}h${CELL}`
    }
  }
  return d
}

/** The middle of a cell, in the drawing's units. */
export const centre = (n: number): number => n * CELL + CELL / 2

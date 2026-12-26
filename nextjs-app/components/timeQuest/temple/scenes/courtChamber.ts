/**
 * The shell shared by the chambers in the corners of the Women's Court: forty
 * amot by forty, with no roof (Middot 2:5). Only those two facts are the
 * Mishnah's. The wall height, the thickness, the doorway and the side it is on,
 * the coping and the paving are illustration.
 *
 * The room is x -20..20, z -20..20; the walls stand just outside it.
 */
import type { Prim, Vec3 } from '../types'

export type Side = 'north' | 'south' | 'east' | 'west'

export const CHAMBER_SIZE: { lo: Vec3; hi: Vec3 } = { lo: [-20, 0, -20], hi: [20, 12, 20] }

const WALL_H = 12
const DOOR_HALF = 4
const DOOR_H = 8

/** A block of one wall: `a`..`b` runs along the wall, `out0`..`out1` outwards from the room's face. */
function onWall(side: Side, a: number, b: number, y0: number, y1: number, out0: number, out1: number, m: 'stone' | 'marble'): Prim {
  const s = side === 'north' || side === 'east' ? 1 : -1
  const p = s * (20 + out0)
  const q = s * (20 + out1)
  const [near, far] = [Math.min(p, q), Math.max(p, q)]
  return side === 'north' || side === 'south'
    ? { k: 'box', lo: [near, y0, a], hi: [far, y1, b], m }
    : { k: 'box', lo: [a, y0, near], hi: [b, y1, far], m }
}

export function courtChamber(door: Side): Prim[] {
  const prims: Prim[] = [{ k: 'box', lo: [-21, -0.5, -21], hi: [21, 0, 21], m: 'pave' }]
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    // The north and south walls also close the corners.
    const half = side === 'north' || side === 'south' ? 21 : 20
    if (side === door) {
      prims.push(
        onWall(side, -half, -DOOR_HALF, 0, WALL_H, 0, 1, 'stone'),
        onWall(side, DOOR_HALF, half, 0, WALL_H, 0, 1, 'stone'),
        onWall(side, -DOOR_HALF, DOOR_HALF, DOOR_H, WALL_H, 0, 1, 'stone'),
        onWall(side, -DOOR_HALF - 0.8, -DOOR_HALF, 0, DOOR_H, -0.25, 1.25, 'marble'),
        onWall(side, DOOR_HALF, DOOR_HALF + 0.8, 0, DOOR_H, -0.25, 1.25, 'marble'),
        onWall(side, -DOOR_HALF - 0.8, DOOR_HALF + 0.8, DOOR_H, DOOR_H + 0.8, -0.25, 1.25, 'marble'),
        // The court's paving seen through the doorway.
        onWall(side, -DOOR_HALF - 3, DOOR_HALF + 3, -0.5, -0.05, 1, 9, 'stone'),
      )
    } else {
      prims.push(onWall(side, -half, half, 0, WALL_H, 0, 1, 'stone'))
    }
    prims.push(onWall(side, -half, half, WALL_H, WALL_H + 0.6, -0.3, 1.3, 'marble'))
  }
  return prims
}

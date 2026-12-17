/**
 * The Beit Midrash (round 25): the shapes shared by the derivation
 * (beitMidrash.ts), the drawing (hallArt.ts, HallCanvas.tsx) and the panel.
 *
 * Bundle state is never stored. It is a pure function of the progress that
 * already exists (`done`, `found`, `met`), so a v1, v2 or v3 save shows what it
 * earned and there is no save version to migrate.
 *
 * NOTE for whoever derives from it: a station's HOST is "met" through
 * `progress.done` (his station index is below `done`), NOT through `met`.
 * `withMet` is called only for street sages, so `met` is not the whole truth.
 */
export type BundleId = 'foundation' | 'walls' | 'shelves' | 'lamp' | 'window' | 'roof'
export type HallPartId = 'cornerstone' | 'walls' | 'shelves' | 'lamp' | 'window' | 'roof'

export const BUNDLE_ORDER: BundleId[] = ['foundation', 'walls', 'shelves', 'lamp', 'window', 'roof']
export const BUNDLE_PART: Record<BundleId, HallPartId> = {
  foundation: 'cornerstone', walls: 'walls', shelves: 'shelves', lamp: 'lamp', window: 'window', roof: 'roof',
}
export const HALL_PART_ORDER: HallPartId[] = BUNDLE_ORDER.map(id => BUNDLE_PART[id])

export type TeachPair = [teacherId: string, studentId: string]

/** What the derivation needs from the server data: a plain value built from TimeStop[]. */
export interface HallWorld {
  /** In journey order; the index is what `progress.done` counts. */
  stations: { id: string; period: string; hostId: string; hostFeminine: boolean; locals: { id: string; feminine: boolean }[] }[]
  pairs: TeachPair[]
}

export interface BundleState {
  id: BundleId
  title: string
  /** One Hebrew sentence a first-grader can read. */
  rule: string
  /** Progress toward `need`, never above it. */
  have: number
  need: number
  done: boolean
  part: HallPartId
}

export interface HallState {
  bundles: BundleState[]
  built: Record<HallPartId, boolean>
  completed: number
  whole: boolean
}

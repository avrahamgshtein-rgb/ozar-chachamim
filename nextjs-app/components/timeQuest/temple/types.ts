/**
 * The Temple windows (round 32): the contract between a scene's data and the
 * 3D engine that draws it. Pure: no DOM, no three.js, no React.
 *
 * A window shows one place of the Temple at eye level. The child looks around
 * by dragging, walks by choosing a stand, opens a card by choosing a thing,
 * watches a service step by step, and answers a few questions at the end.
 *
 * Axes, in amot, the same in every scene: +x is north, +y is up, +z is east.
 * The Heichal is entered from the east, so walking in is walking towards -z,
 * and the north is then on the right hand.
 *
 * Every sentence about the place is a source's own words (a `Quote`), checked
 * by `validateScene` against data/time-quest-temple-sources.json. Our own words
 * are titles, labels, one framing `lead` per card and the questions.
 */
export type Vec3 = [number, number, number]

export type TempleSceneId =
  | 'heichal' | 'devir' | 'altar'
  | 'wood' | 'gazit' | 'moked'
  | 'nazir' | 'oil' | 'chashaim' | 'golah'

/** The engine's palette. A scene never names a colour. */
export type Mat =
  | 'stone' | 'marble' | 'pave' | 'plaster' | 'gold' | 'silver' | 'bronze'
  | 'wood' | 'cedar' | 'log' | 'linen' | 'curtain' | 'bread' | 'clay' | 'oil' | 'wine'
  | 'fire' | 'ember' | 'ash' | 'water' | 'dark' | 'wool' | 'rope'

/** `g` names a group a service step can show or hide (logs laid on the altar, a lit coal). Hidden groups start with `g` ending in '?'. */
export type Prim =
  | { k: 'box'; lo: Vec3; hi: Vec3; m: Mat; g?: string }
  /** A smooth slope filling the box `lo`..`hi`: its top rises from `lo`'s height to `hi`'s towards `up` (the altar's ramp has no steps). */
  | { k: 'slope'; lo: Vec3; hi: Vec3; m: Mat; up: 'x+' | 'x-' | 'z+' | 'z-'; g?: string }
  /** An upright cylinder (or cone, with `rTop`) standing on `at`. */
  | { k: 'cyl'; at: Vec3; r: number; h: number; m: Mat; rTop?: number; g?: string }
  /** A round bar from `a` to `b`, in any direction (a menorah's branch, a pole). */
  | { k: 'rod'; a: Vec3; b: Vec3; r: number; m: Mat; g?: string }
  /** A ball or, with three radii, an ellipsoid, centred on `at`. */
  | { k: 'ball'; at: Vec3; r: number | Vec3; m: Mat; g?: string }
  /**
   * Hanging cloth filling the box `lo`..`hi`, wide along x and thin along z, falling in soft pleats. `loop`: at that
   * end the lower part of the cloth is drawn back and fastened with a golden hook, which leaves a way through.
   */
  | { k: 'drape'; lo: Vec3; hi: Vec3; m: Mat; loop?: 'x-' | 'x+'; g?: string }
  /**
   * One of the two winged golden figures on the kaporet (Exodus 25:18-20), standing on `at`, turned along x to its
   * fellow, its wings spread upwards and over. An outline only: the wings veil it and no face is shown. `h` is its whole height.
   */
  | { k: 'cherub'; at: Vec3; h: number; look: 'x-' | 'x+'; m: Mat; g?: string }

/** `text`: the source with nikud and cantillation removed, one continuous run. `ref`: shown, in Hebrew. `src`: the entry's `ref` in the sources file. */
export interface Quote { text: string; ref: string; src: string }
/** `go`: a button on the card that opens another window. */
export interface TempleCard { id: string; title: string; lead?: string; quotes: Quote[]; go?: { place: TempleSceneId; label: string } }

/** Where the child may stand. `to`: the stands he can walk to from here. `look`: what the eyes face on arrival. */
/**
 * `lift` raises the eyes above the child's own height: a view the guide opens from above, never a place to stand.
 * `cut` names prim groups that are not drawn while the eyes are at this stand: a wall the drawing leaves open.
 */
export interface Stand { id: string; at: [number, number]; look: Vec3; label: string; to: string[]; lift?: number; cut?: string[] }

/** Something to learn about. `at`: where its name floats, and what the eyes turn to. */
export interface Thing { id: string; label: string; at: Vec3; card: string; stand?: string }

/** A flame. `group` lets a service step light or put out a set of flames together. */
export interface Flame { at: Vec3; size: number; light?: boolean; group?: string; off?: boolean }

/** The High Priest is two figures: `high-priest` in the eight golden garments, `high-priest-linen` in the four white ones of Yom Kippur. */
export type ActorKind = 'priest' | 'high-priest' | 'high-priest-linen' | 'levite' | 'elder' | 'lamb'
export type Pose = 'stand' | 'reach' | 'bow' | 'bless' | 'sit' | 'sleep' | 'kneel' | 'hold'
export type Carry =
  | 'none' | 'kuz' | 'teni' | 'pan' | 'spoon' | 'tray' | 'log' | 'cup' | 'torch'
  | 'trumpet' | 'cymbal' | 'harp' | 'keys' | 'bread' | 'flags'
  /** The coal pan (gold, with embers) in the right hand and the incense spoon in the left (Yoma 5:1); the spoon alone in the left. */
  | 'pan-spoon' | 'left-spoon'
  /** The coals inside the Heichal were in a pan of gold (Tamid 5:5). */
  | 'gold-pan'
  /** A stack of six loaves on two arms; a bowl of frankincense. */
  | 'loaves' | 'bazach'
export interface Actor { id: string; kind: ActorKind; at: Vec3; look: Vec3; pose?: Pose; carry?: Carry; hidden?: boolean }

/** `back`: he walks backwards, his face west to the Holy of Holies all the way (Yoma 53a; Rambam, Avodat Yom HaKippurim 4:1). `after`: seconds he waits before setting out. */
export interface Move { actor: string; to?: Vec3; via?: Vec3[]; pose?: Pose; carry?: Carry; look?: Vec3; hidden?: boolean; back?: boolean; after?: number }
export type Fx =
  | { k: 'flames'; group: string; on: boolean }
  | { k: 'group'; g: string; on: boolean }
  | { k: 'smoke'; at: Vec3; on: boolean }
export interface ServiceStep {
  id: string
  title: string
  quote: Quote
  moves: Move[]
  fx?: Fx[]
  /** What the eyes turn to while the step plays; and, if given, the stand to watch from. */
  look: Vec3
  stand?: string
}
export interface Service { id: string; title: string; steps: ServiceStep[] }

/** A question of ours; `quote` is the source sentence that answers it, shown after the answer. */
export interface QuizQuestion { q: string; options: string[]; answer: number; quote: Quote }

export interface TempleScene {
  id: TempleSceneId
  title: string
  /** One short line for the map. */
  blurb: string
  /** 'walk': a place an Israelite child could stand in. 'view': priests only; the guide opens a view and the child does not enter. */
  access: 'walk' | 'view'
  /** The first card. Its `lead` says the picture is an illustration and, for a 'view', that the child looks in and does not enter. */
  entry: TempleCard
  /** A roofed room lit by its own lamps and door, or an open court under the sky. */
  roof: boolean
  /** The walkable and visible extent, for the camera and for validation. */
  size: { lo: Vec3; hi: Vec3 }
  /** Eye height in amot. */
  eye: number
  prims: Prim[]
  flames: Flame[]
  things: Thing[]
  stands: Stand[]
  start: string
  actors: Actor[]
  services: Service[]
  cards: Record<string, TempleCard>
  quiz: QuizQuestion[]
}

/** What the engine tells the window every frame it moved: where each DOM label goes. */
export interface LabelSpot { id: string; kind: 'thing' | 'stand'; x: number; y: number; visible: boolean }

/** The engine, as the window sees it. Built by `createTempleEngine` in engine.ts. */
export interface TempleEngine {
  dispose(): void
  /** Walk to a stand (a glide; instant when calm). Resolves on arrival. */
  goTo(stand: string): Promise<void>
  currentStand(): string
  /** Turn the eyes to a point. */
  lookAt(p: Vec3): Promise<void>
  /** Put the actors, flames and groups in the state after step `index` (or before the first, with -1), instantly. */
  setServiceState(service: Service | null, index: number): void
  /** Play step `index` from the state before it. Resolves when its moves are done. */
  playStep(service: Service, index: number): Promise<void>
  setCalm(calm: boolean): void
}
export interface TempleEngineOptions {
  canvas: HTMLCanvasElement
  scene: TempleScene
  calm: boolean
  onLabels(spots: LabelSpot[]): void
  onStand(stand: string): void
}

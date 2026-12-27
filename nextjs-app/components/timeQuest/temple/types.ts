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
  | 'heichal' | 'altar'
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

/** `text`: the source with nikud and cantillation removed, one continuous run. `ref`: shown, in Hebrew. `src`: the entry's `ref` in the sources file. */
export interface Quote { text: string; ref: string; src: string }
export interface TempleCard { id: string; title: string; lead?: string; quotes: Quote[] }

/** Where the child may stand. `to`: the stands he can walk to from here. `look`: what the eyes face on arrival. */
/** `lift` raises the eyes above the child's own height: a view the guide opens from above, never a place to stand. */
export interface Stand { id: string; at: [number, number]; look: Vec3; label: string; to: string[]; lift?: number }

/** Something to learn about. `at`: where its name floats, and what the eyes turn to. */
export interface Thing { id: string; label: string; at: Vec3; card: string; stand?: string }

/** A flame. `group` lets a service step light or put out a set of flames together. */
export interface Flame { at: Vec3; size: number; light?: boolean; group?: string; off?: boolean }

export type ActorKind = 'priest' | 'levite' | 'elder' | 'lamb'
export type Pose = 'stand' | 'reach' | 'bow' | 'bless' | 'sit' | 'sleep' | 'kneel' | 'hold'
export type Carry =
  | 'none' | 'kuz' | 'teni' | 'pan' | 'spoon' | 'tray' | 'log' | 'cup' | 'torch'
  | 'trumpet' | 'cymbal' | 'harp' | 'keys' | 'bread' | 'flags'
export interface Actor { id: string; kind: ActorKind; at: Vec3; look: Vec3; pose?: Pose; carry?: Carry; hidden?: boolean }

export interface Move { actor: string; to?: Vec3; via?: Vec3[]; pose?: Pose; carry?: Carry; look?: Vec3; hidden?: boolean }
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

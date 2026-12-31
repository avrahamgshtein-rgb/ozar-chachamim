// The shape of content/beit-midrash/<sage id>.json (built by scripts/build_beit_midrash.py). Types only, so
// the client components of components/beitMidrash/ can name them without bundling the three files.

/** A segment of a paragraph. `voice` is whose words these are, `abbr` the expansion of an abbreviation. */
export interface Run {
  text: string
  bold?: boolean
  voice?: string
  abbr?: string
  mark?: boolean
  href?: string
}

/** The colour of a voice on the daf. */
export type Tone = 'amo' | 'ris' | 'ach'

export interface Voice {
  name: string
  sub: string
  tone: Tone
  /** The voice's own page on the site, when he has one. */
  sageId?: string
}

export interface Column {
  label: string
  paragraphs: Run[][]
}

export interface Step {
  title: string
  explain: string
  question: string
  voices: string[]
}

export interface MazeData {
  /** Cells on a side. */
  size: number
  /** The passages: [x1, y1, x2, y2] of two neighbouring cells with no wall between them. */
  edges: number[][]
  start: number[]
  goal: number[]
  label: string
  title: string
  intro: string
  padLabel: string
  directions: Record<string, string>
  ask: string
  back: string
  wall: string
  steps: string
  arrivedBefore: string
  arrivedAfter: string
  revealed: string
}

export interface Sugya {
  id: string
  tab: string
  title: string
  ref: string
  hint: string
  voiceOrder: string[]
  top: { label: string; runs: Run[] }
  side: Column
  main: Column
  steps: Step[]
  maze?: MazeData
}

export interface BeitMidrashSage {
  id: string
  title: string
  lead: string
  life: { when: string; what: string }[]
  shelfTitle: string
  books: { title: string; desc: string; open: boolean }[]
  voices: Record<string, Voice>
  sugyot: Sugya[]
  sources: Run[][]
}

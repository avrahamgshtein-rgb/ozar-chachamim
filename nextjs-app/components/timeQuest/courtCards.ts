/**
 * The Women's Court's cards (round 30): what the child reads at each place of
 * the court.
 *
 * Pure: no DOM, no React. Every sentence about the place is the Mishnah's own,
 * quoted verbatim (nikud and cantillation removed) from the text stored in
 * `data/time-quest-court-sources.json`, with its reference under it; a quote is
 * one continuous run of the source, so an elision is two quotes and never "…"
 * inside one. Our own words are only the titles, the labels and one framing
 * line, and they state no fact about the place: no number of lamp stands (the
 * Mishnah gives none) and never that the child lights the lamps (Sukkah 5:2:
 * young priests did). `tests/timeQuestCourtCards.test.ts` holds all of it.
 */

import type { TempleSceneId } from './temple/types'

export type CourtSpotKey = 'exit' | 'steps' | 'balcony' | 'lamp1' | 'lamp2' | 'lamp3' | 'lamp4' | 'nazir' | 'wood' | 'lepers' | 'oil'
export type CourtCardId = 'entry' | 'balcony' | 'steps' | 'nazir' | 'wood' | 'lepers' | 'oil' | 'lamps' | 'night'
/** The Court of Israel's cards (round 31); no id is also a Women's Court id, so `court:<id>` keys stay one each. */
export type AzaraCardId = 'azara' | 'ramp' | 'laver' | 'altar' | 'duchan' | 'heichal' | 'azaraNight'
export type SceneCardId = CourtCardId | AzaraCardId

/** `text` as shown: the source with nikud and cantillation removed. `ref` in Hebrew. */
export interface CourtQuote { text: string; ref: string }
export interface CourtCard { id: SceneCardId; title: string; lead?: string; quotes: CourtQuote[] }

const MIDDOT = 'משנה, מסכת מידות ב, ה'
const SUKKAH_2 = 'משנה, מסכת סוכה ה, ב'
const SUKKAH_3 = 'משנה, מסכת סוכה ה, ג'
const SUKKAH_4 = 'משנה, מסכת סוכה ה, ד'

export const COURT_CARDS: Record<CourtCardId, CourtCard> = {
  entry: {
    id: 'entry', title: 'עזרת הנשים',
    lead: 'הציור הוא איור שנבנה לפי המידות שבמשנה, ולא שחזור מדויק.',
    quotes: [{ text: 'עזרת הנשים היתה ארך מאה ושלשים וחמש, על רחב מאה ושלשים וחמש.', ref: MIDDOT }],
  },
  balcony: {
    id: 'balcony', title: 'הגזוזטרה',
    quotes: [
      { text: 'וחלקה היתה בראשונה, והקיפוה כצוצרה, שהנשים רואות מלמעלן, והאנשים מלמטן, כדי שלא יהו מערבין.', ref: MIDDOT },
    ],
  },
  steps: {
    id: 'steps', title: 'חמש עשרה המעלות',
    quotes: [
      { text: 'וחמש עשרה מעלות עולות מתוכה לעזרת ישראל, כנגד חמש עשרה מעלות שבתהלים, שעליהן הלוים אומרים בשיר.', ref: MIDDOT },
      { text: 'והלוים בכנורות ובנבלים ובמצלתים ובחצוצרות ובכלי שיר בלא מספר, על חמש עשרה מעלות היורדות מעזרת ישראל לעזרת נשים', ref: SUKKAH_4 },
    ],
  },
  nazir: {
    id: 'nazir', title: 'לשכת הנזירים',
    quotes: [{ text: 'דרומית מזרחית — היא היתה לשכת הנזירים, ששם הנזירין מבשלין את שלמיהן, ומגלחין את שערן, ומשלחים תחת הדוד.', ref: MIDDOT }],
  },
  wood: {
    id: 'wood', title: 'לשכת העצים',
    quotes: [{ text: 'מזרחית צפונית — היא היתה לשכת העצים, ששם הכהנים בעלי מומין מתליעין העצים; וכל עץ שנמצא בו תולעת, פסול מעל גבי המזבח.', ref: MIDDOT }],
  },
  lepers: {
    id: 'lepers', title: 'לשכת המצורעים',
    quotes: [{ text: 'צפונית מערבית — היא היתה לשכת המצרעים.', ref: MIDDOT }],
  },
  oil: {
    id: 'oil', title: 'לשכת בית שמניה',
    quotes: [
      { text: 'מערבית דרומית — אמר רבי אליעזר בן יעקב: שכחתי מה היתה משמשת.', ref: MIDDOT },
      { text: 'אבא שאול אומר: שם היו נותנין יין ושמן, היא היתה נקראת לשכת בית שמניה.', ref: MIDDOT },
    ],
  },
  lamps: {
    id: 'lamps', title: 'מנורות הזהב',
    quotes: [
      { text: 'במוצאי יום טוב הראשון של החג ירדו לעזרת נשים ומתקנין שם תקון גדול.', ref: SUKKAH_2 },
      { text: 'ומנורות של זהב היו שם, וארבעה ספלים של זהב בראשיהן', ref: SUKKAH_2 },
      { text: 'וארבעה ילדים מפרחי כהנה ובידיהם כדים של שמן', ref: SUKKAH_2 },
    ],
  },
  night: {
    id: 'night', title: 'שמחת בית השואבה',
    quotes: [{ text: 'ולא היתה חצר בירושלים שאינה מאירה מאור בית השואבה.', ref: SUKKAH_3 }],
  },
}

/**
 * The Court of Israel (round 31), under the same law: every sentence about the
 * place is the source's own (Middot 2:6, 3:1, 3:3, 3:6, 3:7, 4:6; Leviticus 6:6),
 * and only what the picture shows: the strip itself, the altar, its ramp, the
 * laver, the duchan, the Ulam's steps and opening and the Heichal. Nothing the
 * model lacks (no golden vine, no curtain). The entry card says once that the
 * picture is an illustration.
 */
const MIDDOT_2_6 = 'משנה, מסכת מידות ב, ו'
const MIDDOT_3_1 = 'משנה, מסכת מידות ג, א'
const MIDDOT_3_3 = 'משנה, מסכת מידות ג, ג'
const MIDDOT_3_6 = 'משנה, מסכת מידות ג, ו'
const MIDDOT_3_7 = 'משנה, מסכת מידות ג, ז'
const MIDDOT_4_6 = 'משנה, מסכת מידות ד, ו'
const LEVITICUS_6_6 = 'תורה, ספר ויקרא ו, ו'

export const AZARA_CARDS: Record<AzaraCardId, CourtCard> = {
  azara: {
    id: 'azara', title: 'עזרת ישראל',
    lead: 'הציור הוא איור שנבנה לפי המידות שבמשנה, ולא שחזור מדויק.',
    quotes: [{ text: 'עזרת ישראל היתה ארך מאה אמה ושלשים וחמש, על רחב אחת עשרה.', ref: MIDDOT_2_6 }],
  },
  ramp: {
    id: 'ramp', title: 'הכבש',
    quotes: [{ text: 'וכבש היה לדרומו של מזבח, שלשים ושתים על רחב שש עשרה', ref: MIDDOT_3_3 }],
  },
  laver: {
    id: 'laver', title: 'הכיור',
    quotes: [{ text: 'הכיור היה בין האולם ולמזבח, ומשוך כלפי הדרום.', ref: MIDDOT_3_6 }],
  },
  altar: {
    id: 'altar', title: 'המזבח',
    quotes: [{ text: 'המזבח היה שלשים ושתים על שלשים ושתים.', ref: MIDDOT_3_1 }],
  },
  duchan: {
    id: 'duchan', title: 'הדוכן',
    quotes: [{ text: 'רבי אליעזר בן יעקב אומר: מעלה היתה, וגבוהה אמה, והדוכן נתון עליה, ובה שלש מעלות של חצי חצי אמה', ref: MIDDOT_2_6 }],
  },
  heichal: {
    id: 'heichal', title: 'האולם וההיכל',
    quotes: [
      { text: 'ושתים עשרה מעלות היו שם', ref: MIDDOT_3_6 },
      { text: 'פתחו של אולם גבהו ארבעים אמה, ורחבו עשרים אמה.', ref: MIDDOT_3_7 },
      { text: 'וההיכל — מאה על מאה, על רום מאה', ref: MIDDOT_4_6 },
    ],
  },
  azaraNight: {
    id: 'azaraNight', title: 'אש התמיד',
    quotes: [{ text: 'אש תמיד תוקד על־המזבח לא תכבה', ref: LEVITICUS_6_6 }],
  },
}

/** Every card of both scenes, by id: what the sheet and the read-aloud look up. */
export const SCENE_CARDS: Record<SceneCardId, CourtCard> = { ...COURT_CARDS, ...AZARA_CARDS }

/** The card a place opens; the way out opens none. The four lamps share one card. */
export function cardForSpot(spot: CourtSpotKey): CourtCardId | null {
  switch (spot) {
    case 'exit': return null
    case 'lamp1': case 'lamp2': case 'lamp3': case 'lamp4': return 'lamps'
    default: return spot
  }
}

/** The in-world marker labels. */
export const COURT_SPOT_LABEL: Record<CourtSpotKey, string> = {
  exit: 'חזרה לרחוב',
  steps: 'חמש עשרה המעלות',
  balcony: 'הגזוזטרה',
  lamp1: 'המנורות', lamp2: 'המנורות', lamp3: 'המנורות', lamp4: 'המנורות',
  nazir: 'לשכת הנזירים',
  wood: 'לשכת העצים',
  lepers: 'לשכת המצורעים',
  oil: 'לשכת בית שמניה',
}

/** The Court of Israel's places: what each one opens, and its marker. The way down opens none. */
export function cardForAzaraSpot(spot: AzaraSpotKey): AzaraCardId | null {
  return spot === 'exit' ? null : spot
}
export type AzaraSpotKey = 'exit' | 'ramp' | 'laver' | 'altar' | 'duchan' | 'heichal'

/** The way up, on the Women's Court's steps card; the way down; and the altar card's turn to night (day: COURT_DAY_ACTION). */
export const AZARA_UP_LABEL = 'לעלות אל עזרת ישראל'
export const AZARA_DOWN_LABEL = 'לרדת אל עזרת הנשים'
export const AZARA_NIGHT_ACTION = 'לראות את המזבח בלילה'

export const AZARA_SPOT_LABEL: Record<AzaraSpotKey, string> = {
  exit: AZARA_DOWN_LABEL,
  ramp: 'הכבש',
  laver: 'הכיור',
  altar: 'המזבח',
  duchan: 'הדוכן',
  heichal: 'האולם וההיכל',
}

/** The ways into the Temple windows (round 32): the courts' button, and the extra action of five cards. */
export const TEMPLE_MAP_LABEL = '🕍 מפת המקדש'
export const TEMPLE_ACTIONS: Partial<Record<SceneCardId, { label: string; place: TempleSceneId }>> = {
  wood: { label: 'להיכנס אל לשכת העצים', place: 'wood' },
  nazir: { label: 'להיכנס אל לשכת הנזירים', place: 'nazir' },
  oil: { label: 'להיכנס אל לשכת בית שמניה', place: 'oil' },
  heichal: { label: 'להביט אל תוך ההיכל', place: 'heichal' },
  altar: { label: 'לראות את עבודת המזבח', place: 'altar' },
}

export const COURT_DOOR_LABEL = 'אל עזרת הנשים'
export const COURT_NIGHT_ACTION = 'לראות את העזרה בליל שמחת בית השואבה'
export const COURT_DAY_ACTION = 'חזרה ליום'

/**
 * Hebrew points and cantillation removed (U+0591-U+05C7), keeping the letters,
 * the maqaf (U+05BE), paseq (U+05C0), sof pasuq (U+05C3) and nun hafukha (U+05C6).
 */
export function stripNikud(s: string): string {
  return s.replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g, '')
}

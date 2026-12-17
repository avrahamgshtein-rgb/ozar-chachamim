import type { Region } from './types'

// ── Keyword → region mapping (shared by graph, map, filters) ──────────────
// Ported from the classic site's classifier — first match by position wins.
export const LOCATION_REGION_MAP: Array<[string, Region]> = [
  ['ירושלים', 'eretz-israel'], ['צפת', 'eretz-israel'], ['טבריה', 'eretz-israel'],
  ['ארץ ישראל', 'eretz-israel'], ['Israel', 'eretz-israel'], ['Jerusalem', 'eretz-israel'],
  ['Safed', 'eretz-israel'], ['Tiberias', 'eretz-israel'], ['Acre', 'eretz-israel'],
  ['חברון', 'eretz-israel'], ['עכו', 'eretz-israel'], ['יבנה', 'eretz-israel'],
  ['שילה', 'eretz-israel'], ['גליל', 'eretz-israel'], ['נתיבות', 'eretz-israel'],
  ['בני ברק', 'eretz-israel'], ['עזה', 'eretz-israel'],
  ['בבל', 'mizrach'], ['בגדד', 'mizrach'], ['בגדאד', 'mizrach'], ['פומבדית', 'mizrach'],
  ['סורא', 'mizrach'], ['Babylon', 'mizrach'], ['Iraq', 'mizrach'], ['Baghdad', 'mizrach'],
  ['פרס', 'mizrach'], ['Persia', 'mizrach'], ['עיראק', 'mizrach'], ['תימן', 'mizrach'],
  ['סוריה', 'mizrach'], ['דמשק', 'mizrach'], ['חלב', 'mizrach'], ['טורקי', 'mizrach'],
  ['איזמיר', 'mizrach'], ['קושטא', 'mizrach'], ['סלוניקי', 'mizrach'], ['יוון', 'mizrach'],
  ['נהרדעא', 'mizrach'],
  ['ספרד', 'sefarad'], ['קורדובה', 'sefarad'], ['טולדו', 'sefarad'], ['גרנדה', 'sefarad'],
  ['Spain', 'sefarad'], ['Cordoba', 'sefarad'], ['Toledo', 'sefarad'], ['Seville', 'sefarad'],
  ['פורטוגל', 'sefarad'], ['קטלוני', 'sefarad'], ['ברצלונה', 'sefarad'], ['גירונה', 'sefarad'],
  ['סרגוסה', 'sefarad'], ['אנדלוסי', 'sefarad'], ['ליסבון', 'sefarad'], ['אליסנה', 'sefarad'],
  ['לוסנה', 'sefarad'], ['גיברלטר', 'sefarad'], ['קסטילי', 'sefarad'],
  ['גרמניה', 'ashkenaz'], ['ורמייזא', 'ashkenaz'], ['מיינץ', 'ashkenaz'], ['שפירא', 'ashkenaz'],
  ['Germany', 'ashkenaz'], ['Worms', 'ashkenaz'], ['Mainz', 'ashkenaz'], ['Austria', 'ashkenaz'],
  ['אשכנז', 'ashkenaz'], ['וינה', 'ashkenaz'], ['פראג', 'ashkenaz'], ['רגנשבורג', 'ashkenaz'],
  ['וורמס', 'ashkenaz'], ['נוישטט', 'ashkenaz'], ['מגנצא', 'ashkenaz'], ['אוסטריה', 'ashkenaz'],
  ['בוהמי', 'ashkenaz'],
  ['צרפת', 'tsarfat'], ['פריז', 'tsarfat'], ['טרואה', 'tsarfat'],
  ['France', 'tsarfat'], ['Paris', 'tsarfat'], ['Troyes', 'tsarfat'],
  ['ויטרי', 'tsarfat'], ['שמפנ', 'tsarfat'],
  ['פרובנס', 'provence'], ['לוניל', 'provence'], ['מרסיי', 'provence'],
  ['Provence', 'provence'], ['Lunel', 'provence'],
  ['נרבונה', 'provence'], ['מונפליה', 'provence'], ['פרובאנס', 'provence'],
  ['איטליה', 'italy'], ['רומא', 'italy'], ['ונציה', 'italy'],
  ['פדובה', 'italy'], ['Italy', 'italy'], ['Rome', 'italy'],
  ['Venice', 'italy'], ['Padua', 'italy'],
  ['ונצי', 'italy'], ['ליוורנו', 'italy'], ['מנטובה', 'italy'], ['טראני', 'italy'], ['לונטשיץ', 'italy'],
  ['מודינה', 'italy'], ['אמיליה', 'italy'], ['פיזה', 'italy'], ['קרלסרוהה', 'ashkenaz'],
  ['מרוקו', 'north-africa'], ['מצרים', 'north-africa'], ['תוניסיה', 'north-africa'],
  ['פס', 'north-africa'], ['קהיר', 'north-africa'], ['Egypt', 'north-africa'],
  ['Morocco', 'north-africa'], ['Cairo', 'north-africa'], ['Fez', 'north-africa'],
  ['אלג', 'north-africa'], ['תוניס', 'north-africa'], ['לוב', 'north-africa'],
  ['טריפולי', 'north-africa'], ['פאס', 'north-africa'], ['תלמסאן', 'north-africa'],
  ['מגרב', 'north-africa'], ['קירואן', 'north-africa'], ['אלכסנדרי', 'north-africa'],
  ['פולין', 'east-europe'], ['ליטא', 'east-europe'], ['וילנה', 'east-europe'],
  ['קרקוב', 'east-europe'], ['לובלין', 'east-europe'], ['רוסיה', 'east-europe'],
  ['Poland', 'east-europe'], ['Lithuania', 'east-europe'], ['Vilna', 'east-europe'],
  ['גליציה', 'east-europe'], ['הונגרי', 'east-europe'], ['ורשה', 'east-europe'],
  ['בריסק', 'east-europe'], ['נובהרדוק', 'east-europe'], ['סלבודקה', 'east-europe'],
  ['וולוז', 'east-europe'], ['סוכטשוב', 'east-europe'], ['סלונים', 'east-europe'],
  // Prussia (Danzig, Königsberg, Thorn) was filed under east-europe only because 'רוסיה' sat inside פרוסיה; Shklov was
  // filed under north-africa because 'לוב' sat inside שקלוב. Both are now stated outright.
  ['פרוסיה', 'east-europe'], ['שקלוב', 'east-europe'],
  // Added with the owner's new episodes of October 2026: Komarno, Pinczow and Zhydachiv (Rabbi Yitzchak Isaac of Komarno), Grodno (also
  // spelled הורדנה, an alias of גרודנה) and Bethlehem (Rachel's grave; it also gives sage 535, whose place it is, her region).
  ['קומרנא', 'east-europe'], ['פינצ׳וב', 'east-europe'], ["פינצ'וב", 'east-europe'], ['זידיטשוב', 'east-europe'], ['בית לחם', 'eretz-israel'], ['הורדנה', 'east-europe'], ['גרודנה', 'east-europe'],
  // Added with the owner's 13 papers of 18 October 2026 on sages new to the site: Sens, Mahdia, Szydlowiec, Prostejov, Mikulov, Salamanca (new points)
  // and region keywords for places the gazetteer already held (Bursa, Adrianople, Poznan, Eisenstadt, Tunis).
  ['סנס', 'tsarfat'], ['בורסה', 'mizrach'], ['אדריאנופול', 'mizrach'], ['מהדיה', 'north-africa'], ['פוזנא', 'east-europe'], ['שידלובצא', 'east-europe'], ['פרוסניץ', 'ashkenaz'], ['אייזנשטט', 'ashkenaz'], ['ניקלשבורג', 'ashkenaz'], ['סלמנקה', 'sefarad'], ['טוניס', 'north-africa'],
  // North America (2026-11-01): every place of that continent the corpus's `location` texts hold (15 sages), both quote forms of ארה"ב.
  // Not included because no text holds them: Canada, Toronto, Montreal and 'אמריקה' (which would also mean South America).
  ['ארה"ב', 'north-america'], ['ארה״ב', 'north-america'], ['ארצות הברית', 'north-america'], ['ניו יורק', 'north-america'],
  ['ברונקס', 'north-america'], ['בולטימור', 'north-america'], ['בוסטון', 'north-america'],
  // 2026-11-02, with the refined American places (data/place-refinements-2026-11.json): Brooklyn (Kahane's and the Rayatz's place) and Lakewood,
  // New Jersey (Rabbi Aharon Kotler's yeshiva). Both forms of the geresh in the state's name.
  ['ברוקלין', 'north-america'], ['לייקווד', 'north-america'], ["ניו ג'רזי", 'north-america'], ['ניו ג׳רזי', 'north-america'],
  // Places phase 2b left without a region, by precedent: Frankfurt and Fulda beside Karlsruhe, Mainz and Worms (ashkenaz); Sarajevo beside
  // Salonika, Bursa and Greece (the Ottoman Balkans, mizrach). Amsterdam and London stay without one: the file files neither the Netherlands
  // nor England (no 'הולנד' / 'אנגליה' keyword), and a Western Europe region is out of scope.
  ['פרנקפורט', 'ashkenaz'], ['פולדא', 'ashkenaz'], ['סרייבו', 'mizrach'],
  // The podcast episodes of December 2026 brought eleven sages onto the roster (ids 705-715,
  // data/podcast-additions-2026-12.json). These are their places that the file did not file yet.
  // Checked on 2026-12-18: no sage already on the roster holds any of these words in his `location`,
  // so no existing sage changes region. Emmaus and Narash get no map point (no coordinate in a source
  // that was fetched), so their markers fall back to ארץ ישראל and to פומבדיתא.
  ['אמאוס', 'eretz-israel'], ['נרש', 'mizrach'], ['איזביצה', 'east-europe'], ['ווהלין', 'east-europe'], ['בוקרשט', 'east-europe'], ['רומניה', 'east-europe'], ['איליה', 'east-europe'],
  ['ישראל', 'eretz-israel'],
]

// A keyword counts only where it starts a word: at the start of the text, after a separator, or after a one- or
// two-letter Hebrew prefix (ב, ל, מ, ש, ה, ו, כ: "בפראג", "ומקהיר"). It used to match anywhere inside a word, so
// 'לוב' (Libya) was found in שידלוב and מיקולוב and 'פס' in any word holding פס. A keyword of three letters or fewer
// must also END the word (ירושלים, לוב, פס, עכו are whole names); a longer one may take a suffix, because many
// keywords are stems on purpose ('בוהמי' for בוהמיה, 'אלג' for אלג'יריה, 'הונגרי', 'קסטילי' ...).
const LETTER = /[A-Za-z\u05d0-\u05ea]/
const HEBREW_PREFIX = /^[ובלמשהכ]{1,2}$/

function wordStartOf(text: string, i: number): boolean {
  let j = i
  while (j > 0 && LETTER.test(text[j - 1])) j--
  const before = text.slice(j, i)
  return before === '' || HEBREW_PREFIX.test(before)
}

/** Index of the first place where `kw` stands in `text` as a word (see above), or -1. */
export function keywordIndex(text: string, kw: string): number {
  const whole = kw.length <= 3
  for (let i = text.indexOf(kw); i >= 0; i = text.indexOf(kw, i + 1)) {
    if (!wordStartOf(text, i)) continue
    if (whole && LETTER.test(text[i + kw.length] ?? ' ')) continue
    return i
  }
  return -1
}

export function locationToRegion(loc: string | undefined): Region | null {
  if (!loc) return null
  for (const [kw, region] of LOCATION_REGION_MAP) {
    if (keywordIndex(loc, kw) >= 0) return region
  }
  return null
}

// Ordered, unique region list from a free-text location
// ("צפת; מצרים" → ['eretz-israel','north-africa']) — powers two-tone migrants
export function regionsOf(loc: string | undefined): Region[] {
  if (!loc) return []
  const hits: Array<{ r: Region; i: number }> = []
  for (const [kw, region] of LOCATION_REGION_MAP) {
    const i = keywordIndex(loc, kw)
    if (i >= 0) hits.push({ r: region, i })
  }
  hits.sort((a, b) => a.i - b.i)
  const seen = new Set<Region>()
  const out: Region[] = []
  for (const h of hits) if (!seen.has(h.r)) { seen.add(h.r); out.push(h.r) }
  return out
}

// Connection type → color (matches the printed sages-table legend)
export const CONNECTION_TYPE_COLORS: Record<string, string> = {
  student:      '#3b82f6',
  teacher:      '#3b82f6',
  influence:    '#f59e0b',
  colleague:    '#22c55e',
  oppose:       '#ef4444',
  family:       '#a855f7',
  contemporary: '#14b8a6',
  predecessor:  '#64748b',
}

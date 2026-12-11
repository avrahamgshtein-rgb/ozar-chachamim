import { bookTies, type BookTie } from './questBookTie'
import type { RouteKey } from './kidsJourney'
import { ALL_PERIODS, ERA_LABELS, type Period, type Sage } from './types'
import { labelParts } from './displayName'
import { formatYearRangeFor } from './utils'

type Encounter = { id: string; scene: string; question: string; choices: [string, string, string]; correct: 0 | 1 | 2; note: string; art: 'camp' | 'hills' | 'city' | 'river' | 'study' }
export type TimeStop = Encounter & { period: Period; era: string; name: string; years: string; place: string; bio: string; feminine: boolean; book: Partial<Record<RouteKey, BookTie>> }

const STOPS: Record<Period, Encounter> = {
  patriarchs: {id:'448',scene:'אור באוהל',question:'מי בנה של שרה לפי ספר בראשית?',choices:['יעקב','יצחק','יוסף'],correct:1,note:'שרה ילדה את יצחק. ראו בראשית כ״א.',art:'camp'},
  exodus: {id:'629',scene:'שירה על שפת הים',question:'מה לקחה מרים בידה אחרי קריעת ים סוף?',choices:['תוף','שופר','כינור'],correct:0,note:'מרים לקחה תוף והנשים יצאו אחריה בתופים ובמחולות. ראו שמות ט״ו, כ׳.',art:'river'},
  judges: {id:'389',scene:'מתחת לתומר',question:'תחת איזה עץ ישבה דבורה לשפוט את ישראל?',choices:['אלון','זית','תומר'],correct:2,note:'המקרא מכנה את המקום ״תומר דבורה״. ראו שופטים ד׳, ה׳.',art:'hills'},
  kings: {id:'270',scene:'הספר שנמצא',question:'לאיזו נביאה פנו אנשי המלך יאשיהו בעקבות מציאת ספר התורה?',choices:['חולדה','חנה','מרים'],correct:0,note:'המשלחת פנתה לחולדה הנביאה. ראו מלכים ב׳ כ״ב, י״ד.',art:'city'},
  'second-temple': {id:'1',scene:'מגילה מירושלים',question:'מי תרגם את ספר בן סירא ליוונית, לפי ההקדמה לתרגום?',choices:['אחד מתלמידיו באלכסנדריה','נכדו','פילון האלכסנדרוני'],correct:1,note:'המתרגם מציג את עצמו כנכדו של בן סירא בהקדמתו היוונית.',art:'city'},
  tannaim: {id:'580',scene:'בית המדרש בציפורי',question:'עם עריכתו של איזה חיבור מזוהה רבי יהודה הנשיא?',choices:['השולחן ערוך','התלמוד הבבלי','המשנה'],correct:2,note:'רבי יהודה הנשיא מזוהה עם עריכת המשנה.',art:'study'},
  amoraim: {id:'704',scene:'אור על נהרות בבל',question:'לאיזה חיבור נקשרת פעילותו של רב אשי במתא מחסיא?',choices:['התלמוד הבבלי','משנה תורה','ספר בן סירא'],correct:0,note:'רב אשי נחשב לדמות מרכזית בגיבוש התלמוד הבבלי. אין פירוש הדבר שחיבר אותו לבדו.',art:'river'},
  geonim: {id:'344',scene:'מכתב בין ישיבות',question:'איזה חיבור נמנה עם כתביו של רב סעדיה גאון?',choices:['ספר הכוזרי','אמונות ודעות','מורה הנבוכים'],correct:1,note:'״אמונות ודעות״ הוא חיבורו הפילוסופי של רס״ג.',art:'study'},
  rishonim: {id:'600',scene:'כתבי יד בפוסטאט',question:'מי היה אביו של רבי אברהם בן מימון?',choices:['רבי משה בן מימון','רבנו בחיי בן אשר','רבי יהודה הלוי'],correct:0,note:'רבי אברהם היה בנו של רבי משה בן מימון, הרמב״ם.',art:'city'},
  acharonim: {id:'443',scene:'מדרגות האבן של צפת',question:'איזה ספר הלכה כתב רבי יוסף קארו?',choices:['משנה ברורה','קיצור שולחן ערוך','שולחן ערוך'],correct:2,note:'רבי יוסף קארו חיבר את ״בית יוסף״ ואת ״שולחן ערוך״.',art:'hills'},
  modern: {id:'134',scene:'דרך אל ירושלים',question:'איזה מספרי ההגות הבאים מבוסס על כתבי הרב קוק?',choices:['חובות הלבבות','אורות הקודש','מסילת ישרים'],correct:1,note:'״אורות הקודש״ נערך מכתבי הרב קוק בידי הרב דוד כהן, המכונה הנזיר.',art:'city'},
}

export function buildTimeQuest(getSage: (id: string) => Sage | null): TimeStop[] {
  return ALL_PERIODS.map(period => {
    const encounter = STOPS[period]
    const sage = getSage(encounter.id)
    if (!sage || sage.period !== period) throw new Error('Time Quest: invalid catalog reference ' + encounter.id + ' (' + period + ')')
    // Do not invent dates or identify the scene artwork as a documented place.
    const bio = sage.bio?.replace(/\s+/g,' ').trim() ?? ''
    const first = bio.match(/^.{1,255}?[.!?](?=\s|$)/)?.[0]
    return {
      ...encounter, period, era: ERA_LABELS[period].he, name: labelParts(sage.label).name,
      years: formatYearRangeFor('he', sage.birth_year, sage.death_year, sage.date_precision),
      place: sage.location ?? '',
      // The roster marks a woman with the whole tag נשים, and the game's Hebrew agrees
      // with her, as the rest of the site does.
      feminine: (sage.tags ?? []).includes('נשים'), book: bookTies(encounter.id, period, getSage), bio: first || (bio.length > 250 ? bio.slice(0,245).replace(/\s+\S*$/, '') + '…' : bio),
    }
  })
}

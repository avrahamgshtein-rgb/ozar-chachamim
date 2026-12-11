import type { Period } from '@/lib/types'
type Arc = { key:string;title:string;question:string;periods:Period[] }
export const ARCS: Arc[] = [
  {key:'origins',title:'הסיפור מתחיל',question:'איך נולדים עם והנהגה?',periods:['patriarchs','exodus','judges','kings']},
  {key:'learning',title:'מגילה ובית מדרש',question:'איך חכמה נקראת, נלמדת ונמסרת?',periods:['second-temple','tannaim','amoraim']},
  {key:'books',title:'ספרים בדרכים',question:'איך ידע עובר בין שפות וקהילות?',periods:['geonim','rishonim','acharonim']},
  {key:'renewal',title:'הכתבים חוזרים הביתה',question:'איך מהדורות וקוראים נותנים לטקסט חיים חדשים?',periods:['modern']},
]
export const arcFor=(period:Period)=>ARCS.find(a=>a.periods.includes(period)) ?? ARCS[0]

export const TRIALS: {title:string;order:Period[];shuffle:number[];note:string}[] = [
  { title:'מן האוהל אל בית המלוכה',order:['patriarchs','exodus','kings'],shuffle:[2,0,1],note:'בחלוקת המאגר תקופת האבות קודמת ליציאת מצרים; תקופת המלכים באה אחריהן.' },
  { title:'ממגילה למשנה ולתלמוד',order:['second-temple','tannaim','amoraim'],shuffle:[1,2,0],note:'בית שני, תקופת התנאים ותקופת האמוראים הן כותרות תקופה במאגר. תקופות סמוכות אינן מופרדות תמיד בשנה אחת.' },
  { title:'ישיבות ומחברים',order:['geonim','rishonim','acharonim'],shuffle:[2,0,1],note:'סידרתם לפי החלוקה המקובלת במאגר: גאונים, ראשונים ואחרונים.' },
]
export const trialMatches=(selected:Period[],order:Period[])=>selected.length===order.length&&selected.every((p,i)=>p===order[i])

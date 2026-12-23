// The words of the home page's front door (components/home/), in the site's three languages. No data imports.
// Names of places and features are the ones the site already uses for them (the header's menu, the Today,
// Six Steps and About pages); the sentences under the door cards are the door's own.
import type { Locale } from './types'

type T = Record<Locale, string>

/** Russian plural after a number: 1 мудрец, 2 мудреца, 5 мудрецов. */
function ruPlural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

export const HOME_TEXT = {
  /** The counts under the title: the number is drawn apart, this is the word under it. */
  countSages: {
    he: (n: number) => (n === 1 ? 'חכם' : 'חכמים'),
    en: (n: number) => (n === 1 ? 'sage' : 'sages'),
    ru: (n: number) => ruPlural(n, 'мудрец', 'мудреца', 'мудрецов'),
  },
  countResearch: {
    he: (n: number) => (n === 1 ? 'עבודת מחקר' : 'עבודות מחקר'),
    en: (n: number) => (n === 1 ? 'research paper' : 'research papers'),
    ru: (n: number) => ruPlural(n, 'исследование', 'исследования', 'исследований'),
  },
  countLinks: {
    he: (n: number) => (n === 1 ? 'קשר' : 'קשרים'),
    en: (n: number) => (n === 1 ? 'link' : 'links'),
    ru: (n: number) => ruPlural(n, 'связь', 'связи', 'связей'),
  },
  countsLabel: { he: 'המאגר במספרים', en: 'The archive in numbers', ru: 'Архив в цифрах' } satisfies T,

  noMatch: { he: 'לא נמצא חכם בשם הזה', en: 'No sage by that name', ru: 'Мудрец с таким именем не найден' } satisfies T,
  results: { he: 'תוצאות החיפוש', en: 'Search results', ru: 'Результаты поиска' } satisfies T,

  todayHeading: { he: 'היום באוצר חכמים', en: 'Today at Ozar Chachamim', ru: 'Сегодня в «Оцар Хахамим»' } satisfies T,
  hillula: { he: 'יום ההילולא', en: 'Hillula today', ru: 'День памяти сегодня' } satisfies T,
  daily: { he: 'חכם היום', en: 'Sage of the day', ru: 'Мудрец дня' } satisfies T,
  openPage: { he: 'לעמוד החכם', en: 'Open the page', ru: 'Открыть страницу' } satisfies T,
  todayLink: { he: 'עוד היום באוצר חכמים', en: 'More on today’s page', ru: 'Ещё на странице «Сегодня»' } satisfies T,

  facesHeading: { he: 'הדורות, פנים אל פנים', en: 'The generations, face to face', ru: 'Поколения лицом к лицу' } satisfies T,
  facesLine: {
    he: 'חכם אחד מכל תקופה. לחצו על פנים כדי להיכנס לעמוד.',
    en: 'One sage from each era. Tap a face to open the page.',
    ru: 'По одному мудрецу из каждой эпохи. Нажмите на лицо, чтобы открыть страницу.',
  } satisfies T,

  doorsHeading: { he: 'לאן נכנסים?', en: 'Where to?', ru: 'Куда пойти?' } satisfies T,
  tower: { he: 'מגדל הדורות', en: 'Tower of Generations', ru: 'Башня поколений' } satisfies T,
  towerLine: {
    he: 'כל החכמים בתלת־ממד: גובה הוא זמן, כיוון הוא ארץ.',
    en: 'Every sage in 3D: height is time, direction is region.',
    ru: 'Все мудрецы в 3D: высота — время, направление — страна.',
  } satisfies T,
  riddle: { he: 'חידת החכם', en: 'Sage Riddle', ru: 'Загадка мудреца' } satisfies T,
  riddleLine: {
    he: 'חכם נסתר אחד ביום, שישה ניחושים.',
    en: 'One hidden sage a day, six guesses.',
    ru: 'Один скрытый мудрец в день, шесть попыток.',
  } satisfies T,
  connect: { he: 'שישה צעדים', en: 'Six Steps', ru: 'Шесть шагов' } satisfies T,
  connectLine: {
    he: 'בחרו שני חכמים וגלו את שרשרת הקשרים שביניהם.',
    en: 'Pick two sages and find the chain of links between them.',
    ru: 'Выберите двух мудрецов и найдите цепочку связей между ними.',
  } satisfies T,
  /** Hebrew pages only (the game and the kids' track are Hebrew). */
  quest: 'שערי הזמן',
  questLine: 'משחק מסע בזמן: אחת־עשרה תחנות, משרה אמנו ועד הרב קוק.',
  kids: 'מסע לילדים',
  kidsLine: 'שאלתי, שירה והמסע בעקבות החכמים.',

  exploreHeading: { he: 'לחקור את המאגר כולו', en: 'Explore the whole archive', ru: 'Исследовать весь архив' } satisfies T,

  allSages: { he: 'כל החכמים', en: 'All sages', ru: 'Все мудрецы' } satisfies T,
  footerLabel: { he: 'קישורים נוספים', en: 'More links', ru: 'Другие ссылки' } satisfies T,
} as const

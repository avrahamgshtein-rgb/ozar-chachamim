// Demand measurement: what the site is used for, so a decision about an app, a paid assistant or a
// new feature rests on numbers. Cookie-free (Vercel Web Analytics), no account, no personal data: an
// event carries a name and a few coarse properties, never a question, a name or an id of a person.
//
// Page views, devices, countries, referrers and UTM tags (the installed app opens with
// utm_source=pwa) come from <Analytics /> itself. Custom events below need a Vercel plan that records
// them (Pro); on a plan that does not, track() is harmless and records nothing.
import { track as vercelTrack } from '@vercel/analytics'

/** The events the site sends. Keep this list short and the names stable: a chart is built on a name. */
export type AnalyticsEvent =
  | 'video_play'          // the visitor loaded a sage's YouTube video   { locale }
  | 'listen_load'         // ... or the Spotify player                    { locale }
  | 'chat_open'           // the assistant panel was opened               { locale }
  | 'chat_question'       // a question was sent                          { locale, mode: model|referral }
  | 'tab_view'            // a visualization tab was opened               { tab }
  | 'research_listen'     // the research was read aloud (first press)   { locale, lang }
  | 'today_share'         // the Today page was shared                   { locale, method: image|download|whatsapp|video|video_download }
  | 'tower_share'         // a sage or a path in the Tower of Generations was shared { locale, method: share|copy|image|download }
  | 'riddle_start'        // the first guess of the day in the sage riddle   { locale }
  | 'riddle_complete'     // ... and the game was won or lost              { locale, won, tries: 1..6 }
  | 'riddle_share'        // the riddle's result was shared                { locale, method: share|copy|whatsapp }
  | 'tower_road'          // the road to Sinai was flown in the tower      { locale, from: panel|link }
  | 'connect_path'        // the picker found a path between two sages     { locale, steps }
  | 'connect_fly'         // a path was flown in the tower                 { locale, from: picker|game|link }
  | 'chain_start'         // the first move of the day in the sage chain   { locale }
  | 'chain_complete'      // ... and the game was won or lost              { locale, won, steps, best }
  | 'chain_share'         // the chain's result was shared                 { locale, method: share|copy|whatsapp }
  | 'quiz_start'          // a quiz was started                           { locale, kind: sage|kids }
  | 'quiz_complete'       // ... and finished                             { locale, kind, score: 0..100, stars: 0..3 }
  | 'kids_station_done'   // a child stamped a station of the kids' journey { route: saltiel|shira }
  | 'kids_tour'           // the kids' journey flown in the tower (time machine) { route, stage: start|end }
  | 'kids_read'           // a part of a children's book was opened in the reader { book: saltiel|shira, part_kind }
  | 'kids_read_listen'    // ... and read aloud (first press)             { book }
  | 'music_toggle'        // the background music was turned on or off   { locale, state: on|off }
  | 'return_visit'        // the browser came back on another day        { visits: '2'..'10+' }
  | 'pwa_prompt_available' // the browser offered installation          {}
  | 'pwa_install_click'   // the visitor pressed "install as an app"      { platform }
  | 'pwa_install_choice'  // ... and answered the browser's prompt        { outcome: accepted|dismissed }
  | 'pwa_installed'       // the app was installed                        {}
  | 'pwa_open'            // the installed app was opened                 {}
  | 'numbers_open'        // the number gate of Gates of Time was opened  {}
  | 'numbers_solved'      // ... and a sum was answered right             { step: '1'..'7' }
  | 'quest_open'          // the game Gates of Time was opened            { locale }
  | 'quest_station'       // a station became the current one (once per station per page view) { period }
  | 'quest_meet'          // the card of a sage of the century opened for the first time { period }
  | 'quest_answer'        // the host's question or the time gate was answered, right or wrong { period, ok: yes|no, kind: host|gate|talk }
  | 'quest_finish'        // the whole journey was finished                { stations, met: '0-20'|'21-50'|'51-85'|'86+' }
  | 'quest_hall'          // the Beit Midrash card was opened                { state: open }
  | 'quest_bundle'        // a bundle was completed in play, never on load { bundle: foundation|walls|shelves|lamp|window|roof }
  | 'quest_voice'         // the game's read-aloud switch was turned       { state: on|off }
  | 'quest_daily'         // the day's guest was met for the first time today { streak: 1|2-3|4-7|8+ }
  | 'quest_court'         // a court of the Temple was entered, or its night was seen (once per entry) { stage: enter|azara|night }
  | 'quest_temple'        // the Temple windows: the map, a window, a service, the questions { stage: map|open|service|quiz, place: <scene id>|map }
  | 'quest_memory'        // the memory game was finished { pairs: 4|6|8, moves: best|good|more }
  | 'quest_talk'          // a character was asked something, or walked to from an answer { period, topic: <topic id>|walk, who: host|local }

type Props = Record<string, string | number | boolean | null>

/** Send one event. Never throws, never runs outside production, never blocks the interface. */
export function track(name: AnalyticsEvent, props?: Props): void {
  if (process.env.NODE_ENV !== 'production') return
  try {
    vercelTrack(name, props)
  } catch {
    // measurement must not break the page
  }
}

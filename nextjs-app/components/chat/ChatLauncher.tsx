'use client'

// The sage page's chat button, without the chat. Most readers never open the
// assistant, so the page draws only this button (the same one ChatWidget draws,
// in the same place) and fetches the widget's code when it is wanted: on the
// first press, or on an askAboutSage / askQuestion event ("שאלו על החכם" in the
// hero). Pointing at the button, touching it or focusing it starts the download,
// so the press itself rarely waits. Once loaded, the widget replaces the button
// and behaves exactly as when it was on the page from the start.
import { useCallback, useEffect, useState, type ComponentType } from 'react'
import type { ChatWidget as ChatWidgetComponent } from './ChatWidget'
import { askAboutSage, askQuestion, onAskAboutSage, onAskQuestion, type AskSubject } from './askAbout'
import type { Locale } from '@/lib/types'

type Widget = ComponentType<React.ComponentProps<typeof ChatWidgetComponent>>

/** What woke the widget up, to hand over once it has mounted and listens itself. */
type Handover = { kind: 'subject'; subject: AskSubject } | { kind: 'question'; text: string }

let loading: Promise<Widget> | null = null
/** The widget's chunk, fetched once per page whoever asks first. */
function loadWidget(): Promise<Widget> {
  loading ??= import('./ChatWidget').then(m => m.ChatWidget).catch(err => { loading = null; throw err })
  return loading
}

const S = {
  open: { he: 'שאל שאלה', en: 'Ask a question', ru: 'Задать вопрос' },
  title: { he: 'שאל את החכמים', en: 'Ask the sages', ru: 'Спросите мудрецов' },
} satisfies Record<string, Record<Locale, string>>

export function ChatLauncher({ locale, initialSubject, pageSageId }: {
  locale: Locale
  initialSubject?: AskSubject
  pageSageId?: string
}) {
  const [Widget, setWidget] = useState<Widget | null>(null)
  const [openAtStart, setOpenAtStart] = useState(false)
  const [handover, setHandover] = useState<Handover | null>(null)

  const load = useCallback(() => {
    loadWidget().then(W => setWidget(() => W)).catch(() => { /* offline: the button stays and can be pressed again */ })
  }, [])

  // Until the widget is here, its events are caught by the launcher, so a first "שאלו על החכם" is not lost.
  useEffect(() => {
    if (Widget) return
    const offSage = onAskAboutSage(subject => { setHandover({ kind: 'subject', subject }); load() })
    const offQuestion = onAskQuestion(text => { setHandover({ kind: 'question', text }); load() })
    return () => { offSage(); offQuestion() }
  }, [Widget, load])

  // The widget has mounted: its own listeners are in place (a child's effects run before its parent's), so the
  // event is sent again for it to handle as it always does.
  useEffect(() => {
    if (!Widget || !handover) return
    setHandover(null)
    if (handover.kind === 'subject') askAboutSage(handover.subject)
    else askQuestion(handover.text)
  }, [Widget, handover])

  if (Widget) {
    return <Widget locale={locale} placement="page" initialSubject={initialSubject} pageSageId={pageSageId} initialOpen={openAtStart} />
  }

  return (
    <button
      type="button"
      data-chat-launcher
      onClick={() => { setOpenAtStart(true); load() }}
      onPointerEnter={load}
      onTouchStart={load}
      onFocus={load}
      aria-label={S.open[locale]}
      title={S.title[locale]}
      aria-expanded={false}
      className="no-print fixed bottom-4 start-4 md:bottom-6 md:start-6 z-40 w-14 h-14 rounded-full glass border flex items-center justify-center shadow-gold-glow transition-all duration-200 hover:border-gold-400/60 hover:scale-105 active:scale-95 motion-reduce:hover:scale-100 border-gold-500/30"
    >
      <svg className="w-6 h-6 text-gold-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8-1.06 0-2.08-.163-3.02-.463L3 21l1.5-4.5C3.55 15.163 3 13.62 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    </button>
  )
}

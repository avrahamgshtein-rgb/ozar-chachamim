'use client'

import { useEffect, useRef, useState } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'

import { DIRECTIONS, GUIDE, START, nearby, onRelic, RetroWorld, type Facing, type Point } from './RetroWorld'

const KEY = 'ozar-time-quest-v1'

export function TimeQuest({stops}: {stops: TimeStop[]}) {
  const [ready,setReady]=useState(false)
  const [level,setLevel]=useState(0)
  const [done,setDone]=useState(0)
  const [player,setPlayer]=useState<Point>(START)
  const [facing,setFacing]=useState<Facing>('west')
  const [step,setStep]=useState(0)
  const [visited,setVisited]=useState(false)
  const [met,setMet]=useState(false)
  const [choice,setChoice]=useState<number|null>(null)
  const [finished,setFinished]=useState(false)
  const mapFocus=useRef<HTMLDivElement>(null)
  const summary=useRef<HTMLHeadingElement>(null)
  const task=useRef<HTMLHeadingElement>(null)
  const stop=stops[level]
  const passed=choice===stop.correct
  const close=nearby(player,GUIDE,2)

  useEffect(()=>{
    try {
      const raw=JSON.parse(localStorage.getItem(KEY) || '{}')
      if (Number.isInteger(raw.done) && raw.done>=0 && raw.done<=stops.length) {
        setDone(raw.done)
        setLevel(Math.min(raw.done,stops.length-1))
        setFinished(raw.done===stops.length)
      }
    } catch { /* Storage is optional. */ }
    setReady(true)
  },[stops.length])

  function remember(count:number) {
    setDone(count)
    try { localStorage.setItem(KEY,JSON.stringify({done:count})) } catch { /* Storage is optional. */ }
  }
  function move(delta:Point,face:Facing) {
    if (met) return
    const next:Point=[Math.max(1,Math.min(22,player[0]+delta[0])),Math.max(2,Math.min(12,player[1]+delta[1]))]
    if (nearby(next,GUIDE,0)) return
    setFacing(face); setPlayer(next); setStep(n=>n+1)
    if(onRelic(next)) setVisited(true)
  }
  function meet() {
    setPlayer([5,4]); setFacing('west'); setMet(true)
    requestAnimationFrame(()=>task.current?.focus())
  }
  function go(index:number) {
    setLevel(index); setMet(false); setChoice(null); setPlayer(START); setFacing('west'); setVisited(false); setStep(0); setFinished(false)
    requestAnimationFrame(()=>mapFocus.current?.focus())
  }
  function advance() {
    if (!passed) return
    if (level===stops.length-1) {
      setFinished(true)
      requestAnimationFrame(()=>summary.current?.focus())
    } else go(level+1)
  }

  return <div className={styles.quest} dir="rtl" lang="he">
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <div className={styles.eyebrow}><span className={styles.diamond} aria-hidden/> אוצר חכמים <span> / </span> משחק הרפתקה</div>
        <h1>שערי <em>הזמן</em></h1>
        <p>אחת־עשרה תקופות. בחרו שביל, פגשו דמות ופתחו את השער הבא.</p>
      </header>
      <div className={styles.counters}>
        <span>חותמות מסע <strong dir="ltr">{String(done).padStart(2,'0')} / {stops.length}</strong></span>
        <progress value={done} max={stops.length} aria-label="חותמות מסע"/>
        <button type="button" className={styles.reset} disabled={!ready||done===0} onClick={()=>{if(window.confirm('לאפס את חותמות המסע ולהתחיל מחדש?')){remember(0);go(0)}}}>איפוס</button>
      </div>
      {finished ? <section className={styles.win}>
        <div aria-hidden className={styles.emblem}>◆</div>
        <h2 ref={summary} tabIndex={-1}>כל שערי הזמן נפתחו!</h2>
        <p>אספתם {stops.length} חותמות. עכשיו אפשר לשוב לתחנה שאהבתם או להמשיך לגלות את המאגר.</p>
        <a className={styles.primary} href="/he/sages">כל החכמים באתר</a>
      </section> : <div className={styles.console}>
        <section className={styles.stage} aria-label="מפת התחנה">
          <div className={styles.screen} tabIndex={0} ref={mapFocus} aria-label="מפה: חצים לתנועה; אנטר לשיחה כשמתקרבים"
            onKeyDown={e=>{
              if(e.target!==e.currentTarget||!ready||met)return
              const dir=Object.hasOwn(DIRECTIONS,e.key)?DIRECTIONS[e.key]:undefined
              if(dir){e.preventDefault();move(dir.delta,dir.face)}
              else if(e.key==='Enter'&&close){e.preventDefault();meet()}
            }}>
            <RetroWorld stop={stop} index={level} player={player} facing={facing} step={step} visited={visited} near={close} />
          </div>
          <div className={styles.deck}>
            <div className={styles.dpad} dir="ltr" aria-label="כפתורי תנועה">
              {Object.entries(DIRECTIONS).map(([key,dir],i)=><button key={key} type="button" className={styles['arrow'+i]} disabled={met||!ready} aria-label={['למעלה','למטה','שמאלה','ימינה'][i]} onClick={()=>move(dir.delta,dir.face)}>{['↑','↓','←','→'][i]}</button>)}
            </div>
            <p aria-live="polite">{visited && !met ? 'אספתם רמז מהדרך. הוא מחכה ביומן המסע.' : close && !met ? 'הגעתם! לחצו אנטר או פתחו את המפגש.' : 'חצים לתנועה · אנטר ליד הדמות'}</p>
            {!met && <button type="button" className={styles.primary} disabled={!ready} onClick={meet}>{close?'פתיחת המפגש':'לגשת למפגש'}</button>}
          </div>
        </section>
        <section className={styles.panel} aria-label="יומן המסע">
          <p className={styles.micro}>יומן מסע · {stop.era}</p>
          {met ? <>
            <h2 tabIndex={-1} ref={task}>{stop.name}</h2>
            {Boolean(stop.years||stop.place) && <p className={styles.detail}>{[stop.years,stop.place].filter(Boolean).join(' · ')}</p>}
            <p>{stop.bio}</p>
            <a className={styles.source} href={`/he/sage/${encodeURIComponent(stop.id)}`}>כרטיס הדמות במאגר ←</a>
            <h3>{stop.question}</h3>
            {visited&&!passed&&<details className={styles.hint}><summary>הרמז שמצאתם בדרך</summary><p>{stop.note}</p></details>}
            <div className={styles.answers}>
              {stop.choices.map((answer,i)=><button type="button" key={answer} disabled={passed} data-result={choice===i?(passed?'correct':'retry'):undefined}
                onClick={()=>{setChoice(i);if(i===stop.correct)remember(Math.max(done,level+1))}}>{answer}</button>)}
            </div>
            <p role="status" className={styles.feedback}>{passed ? '✓ ' + stop.note : choice!==null ? 'עוד לא. קראו את השאלה ונסו שוב.' : ''}</p>
            {passed && <button type="button" className={styles.primary} onClick={advance}>{level===stops.length-1?'לסיום המסע':'לשער הבא ←'}</button>}
          </> : <>
            <h2>{stop.scene}</h2>
            <p>{visited ? 'הרמז שמצאתם: ' + stop.note : 'עקבו אחר השביל אל הדמות שמסומנת בזהב. אם תרצו רמז לחידה, חפשו את הסימן הזוהר במפה.'}</p>
            <div className={styles.mapKey}><span><i/> אתם</span><span><i/> דמות לפגישה</span></div>
          </>}
        </section>
      </div>}
      <nav className={styles.timeline} aria-label="תחנות לפי תקופות">
        <div className={styles.micro}>ציר הזמן</div>
        <ol>{stops.map((s,i)=><li key={s.id}><button type="button" aria-current={i===level&&!finished?'step':undefined} disabled={!ready||i>done} onClick={()=>go(i)}><b>{String(i+1).padStart(2,'0')}</b> {s.era}{i<done&&<span aria-label="הושלם"> ✓</span>}</button></li>)}</ol>
      </nav>
      <footer className={styles.foot}>העולמות המאוירים להמחשה. פרטי הדמויות והשיוך לתקופות לקוחים מכרטיסי אוצר חכמים. ההתקדמות נשמרת בדפדפן הזה בלבד.</footer>
    </div>
  </div>
}

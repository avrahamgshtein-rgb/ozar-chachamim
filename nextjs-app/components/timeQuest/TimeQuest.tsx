'use client'

import { useEffect, useRef, useState } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'

import { DIRECTIONS, GUIDE, LANDMARK, RELIC, START, nearby, onRelic, RetroWorld, type Facing, type Point } from './RetroWorld'

import { FIELD_NOTES } from './fieldNotes'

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
  const [noteSeen,setNoteSeen]=useState(false)
  const [auto,setAuto]=useState(false)
  const [journal,setJournal]=useState(false)
  const [discoveries,setDiscoveries]=useState<string[]>([])
  const pos=useRef<Point>(START)
  const travel=useRef<ReturnType<typeof setInterval>|null>(null)
  const noteHeading=useRef<HTMLHeadingElement>(null)
  const [choice,setChoice]=useState<number|null>(null)
  const [finished,setFinished]=useState(false)
  const mapFocus=useRef<HTMLDivElement>(null)
  const summary=useRef<HTMLHeadingElement>(null)
  const task=useRef<HTMLHeadingElement>(null)
  const stop=stops[level]
  const note=FIELD_NOTES[stop.period]
  const passed=choice===stop.correct
  const close=nearby(player,GUIDE,2)

  useEffect(()=>{
    try {
      const raw=JSON.parse(localStorage.getItem(KEY) || '{}')
      if(Array.isArray(raw.discoveries))setDiscoveries([...new Set(raw.discoveries.filter((id:unknown)=>typeof id==='string'&&stops.some(stop=>stop.id===id)))] as string[])
      if (Number.isInteger(raw.done) && raw.done>=0 && raw.done<=stops.length) {
        setDone(raw.done)
        setLevel(Math.min(raw.done,stops.length-1))
        setFinished(raw.done===stops.length)
      }
    } catch { /* Storage is optional. */ }
    setReady(true)
  },[stops])

  useEffect(()=>()=>{if(travel.current!==null)clearInterval(travel.current)},[])
  function stopWalk() {
    if(travel.current!==null)clearInterval(travel.current)
    travel.current=null
    setAuto(false)
  }
  function position(next:Point,face:Facing) {
    pos.current=next; setPlayer(next); setFacing(face); setStep(n=>n+1)
    if(onRelic(next))setVisited(true)
  }
  function walk(target:Point,onArrival:()=>void) {
    if(!ready||met)return
    stopWalk()
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      position(target,'west'); onArrival(); return
    }
    setAuto(true)
    travel.current=setInterval(()=>{
      const p=pos.current
      if(nearby(p,target,0)){stopWalk();onArrival();return}
      const dx=Math.sign(target[0]-p[0]), dy=Math.sign(target[1]-p[1])
      const h=dx!==0&&(dy===0||Math.abs(target[0]-p[0])>=Math.abs(target[1]-p[1]))
      position(h?[p[0]+dx,p[1]]:[p[0],p[1]+dy],h?(dx>0?'east':'west'):(dy>0?'south':'north'))
    },68)
  }
  function inspect() {
    setNoteSeen(true);setJournal(true)
    if(!discoveries.includes(stop.id)){const next=[...discoveries,stop.id];setDiscoveries(next);save(done,next)}
    requestAnimationFrame(()=>noteHeading.current?.focus())
  }

  function save(count:number,notes=discoveries) {
    try { localStorage.setItem(KEY,JSON.stringify({done:count,discoveries:notes})) } catch { /* Storage is optional. */ }
  }
  function remember(count:number) {setDone(count);save(count)}
  function move(delta:Point,face:Facing) {
    if (met) return
    stopWalk()
    const p=pos.current
    const next:Point=[Math.max(1,Math.min(22,p[0]+delta[0])),Math.max(2,Math.min(12,p[1]+delta[1]))]
    if (nearby(next,GUIDE,0)) return
    position(next,face)
  }
  function meet() {
    stopWalk();position([5,4],'west'); setMet(true);setJournal(false)
    requestAnimationFrame(()=>task.current?.focus())
  }
  function go(index:number) {
    stopWalk();pos.current=START;setLevel(index);setMet(false);setChoice(null);setPlayer(START);setFacing('west');setVisited(false);setNoteSeen(false);setJournal(false);setStep(0);setFinished(false)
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
        <div className={styles.marquee} aria-hidden><b>11</b><span>שערים למסע</span></div>
        <div className={styles.eyebrow}><span className={styles.diamond} aria-hidden/> אוצר חכמים <span> / </span> משחק הרפתקה</div>
        <h1>שערי <em>הזמן</em></h1>
        <p>אחת־עשרה תקופות. בחרו שביל, פגשו דמות ופתחו את השער הבא.</p>
      </header>
      <div className={styles.counters}>
        <span>חותמות מסע <strong dir="ltr">{String(done).padStart(2,'0')} / {stops.length}</strong></span>
        <progress value={done} max={stops.length} aria-label="חותמות מסע"/>
        <button type="button" className={styles.reset} disabled={!ready||(done===0&&discoveries.length===0)} onClick={()=>{if(window.confirm('לאפס את החותמות והגילויים ולהתחיל מחדש?')){setDone(0);setDiscoveries([]);save(0,[]);go(0)}}}>איפוס</button>
      </div>
      {finished ? <section className={styles.win}>
        <div aria-hidden className={styles.emblem}>◆</div>
        <h2 ref={summary} tabIndex={-1}>כל שערי הזמן נפתחו!</h2>
        <p>אספתם {stops.length} חותמות וגיליתם {discoveries.length} מתוך {stops.length} נקודות חקירה. אפשר לחזור לתחנות ולגלות את השאר.</p>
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
            <RetroWorld key={stop.period} stop={stop} index={level} player={player} facing={facing} step={step} visited={visited} near={close} canExplore={ready&&!met} noteSeen={noteSeen||discoveries.includes(stop.id)}
              onGuide={()=>walk([5,4],meet)} onClue={()=>walk(RELIC,()=>setVisited(true))} onLandmark={()=>walk(LANDMARK,inspect)} />
          </div>
          <div className={styles.deck}>
            <div className={styles.dpad} dir="ltr" aria-label="כפתורי תנועה">
              {Object.entries(DIRECTIONS).map(([key,dir],i)=><button key={key} type="button" className={styles['arrow'+i]} disabled={met||!ready} aria-label={['למעלה','למטה','שמאלה','ימינה'][i]} onClick={()=>move(dir.delta,dir.face)}>{['↑','↓','←','→'][i]}</button>)}
            </div>
            <p aria-live="polite">{auto ? 'בדרך…' : visited && !met ? 'אספתם רמז מהדרך. הוא מחכה ביומן המסע.' : 'הקישו על סמל במפה או השתמשו בחצים'}</p>
            {!met && <div className={styles.actions}><button type="button" className={styles.primary} disabled={!ready} onClick={meet}>{close?'פתיחת המפגש':'לגשת למפגש'}</button>
              <button type="button" className={styles.soft} onClick={()=>{setJournal(!journal);if(!journal)requestAnimationFrame(()=>noteHeading.current?.focus())}} aria-expanded={journal}>יומן חוקר</button></div>}
          </div>
        </section>
        <section className={styles.panel} aria-label="יומן המסע">
          <p className={styles.micro}>יומן מסע · {stop.era}</p>
          <div className={styles.chapter}><b dir="ltr">{String(level+1).padStart(2,'0')}</b><span>תחנה מתוך {stops.length}</span></div>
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
            <h2 tabIndex={-1} ref={noteHeading}>{journal?'יומן החוקר':stop.scene}</h2>
            {journal ? <>
              <p className={styles.exhibit}>✦ {note.name}</p>
              <p>{note.lens}</p>
              <p className={styles.compare}>{note.compare}</p>
              <a className={styles.source} href={`/he/sage/${note.id}`}>להמשך החקירה: {note.label} ←</a>
            </> : <>
              <p>המפה פתוחה. בחרו במפגש, חפשו רמז או גלו את הסיפור שמאחורי אחד המקומות באיור.</p>
              <ul className={styles.missions}>
                <li><button type="button" onClick={()=>walk([5,4],meet)}><b>!</b><span>מפגש עם דמות מהתקופה</span><span>←</span></button></li>
                <li><button type="button" onClick={()=>walk(LANDMARK,inspect)}><b>✦</b><span>{noteSeen||discoveries.includes(stop.id)?'חקרתם: ':''}{note.name}</span><span>←</span></button></li>
                <li>{visited ? <p className={styles.found}>✓ {stop.note}</p> : <button type="button" onClick={()=>walk(RELIC,()=>setVisited(true))}><b>◆</b><span>מציאת רמז לחידה</span><span>←</span></button>}</li>
              </ul>
            </>}
          </>}
        </section>
      </div>}
      <nav className={styles.timeline} aria-label="תחנות לפי תקופות">
        <div className={styles.micro}>ציר הזמן <span className={styles.totalNotes}>✦ {discoveries.length} / {stops.length} גילויים</span></div>
        <ol>{stops.map((s,i)=><li key={s.id}><button type="button" aria-current={i===level&&!finished?'step':undefined} disabled={!ready||i>done} onClick={()=>go(i)}><b>{String(i+1).padStart(2,'0')}</b> {s.era}{i<done&&<span aria-label="הושלם"> ✓</span>}</button></li>)}</ol>
      </nav>
      <footer className={styles.foot}>העולמות המאוירים להמחשה. פרטי הדמויות והשיוך לתקופות לקוחים מכרטיסי אוצר חכמים. ההתקדמות נשמרת בדפדפן הזה בלבד.</footer>
    </div>
  </div>
}

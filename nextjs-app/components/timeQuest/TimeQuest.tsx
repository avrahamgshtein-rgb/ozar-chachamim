'use client'

import { useEffect, useRef, useState } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'

import { RetroWorld } from './RetroWorld'
import { DIRECTIONS, TRAILS, closestFloor, directionFor, nearby, routeFloor, walkable, type Facing, type Point } from './routes'

import { readProgress } from './progress'
import { OrderTrial } from './OrderTrial'
import { ARCS, arcFor } from './chapters'
import { FIELD_NOTES, OBJECTS } from './fieldNotes'

const KEY = 'ozar-time-quest-v1'

export function TimeQuest({stops}: {stops: TimeStop[]}) {
  const [ready,setReady]=useState(false)
  const [level,setLevel]=useState(0)
  const [done,setDone]=useState(0)
  const [player,setPlayer]=useState<Point>(TRAILS[stops[0].period].start)
  const [facing,setFacing]=useState<Facing>('west')
  const [step,setStep]=useState(0)
  const [visited,setVisited]=useState(false)
  const [met,setMet]=useState(false)
  const [noteSeen,setNoteSeen]=useState(false)
  const [auto,setAuto]=useState(false)
  const [route,setRoute]=useState<Point[]>([])
  const [zoom,setZoom]=useState(false)
  const [journal,setJournal]=useState(false)
  const [discoveries,setDiscoveries]=useState<string[]>([])
  const [objects,setObjects]=useState<string[]>([])
  const [showObject,setShowObject]=useState(false)
  const pos=useRef<Point>(TRAILS[stops[0].period].start)
  const travel=useRef<ReturnType<typeof setInterval>|null>(null)
  const hold=useRef<ReturnType<typeof setInterval>|null>(null)
  const noteHeading=useRef<HTMLHeadingElement>(null)
  const [choice,setChoice]=useState<number|null>(null)
  const [finished,setFinished]=useState(false)
  const mapFocus=useRef<HTMLDivElement>(null)
  const summary=useRef<HTMLHeadingElement>(null)
  const task=useRef<HTMLHeadingElement>(null)
  const stop=stops[level]
  const arc=arcFor(stop.period)
  const note=FIELD_NOTES[stop.period]
  const object=OBJECTS[stop.period]
  const trail=TRAILS[stop.period]
  const passed=choice===stop.correct
  const close=nearby(player,trail.guide,2)

  useEffect(()=>{
    try {
      const raw=readProgress(JSON.parse(localStorage.getItem(KEY)||'{}'),stops.map(stop=>stop.id))
      setDiscoveries(raw.discoveries);setObjects(raw.objects);setDone(raw.done)
      setLevel(raw.current);pos.current=TRAILS[stops[raw.current].period].start;setPlayer(pos.current)
      setFinished(raw.finished)
    } catch { /* Storage is optional. */ }
    setReady(true)
  },[stops])

  useEffect(()=>{
    const release=()=>{if(hold.current!==null)clearInterval(hold.current);hold.current=null}
    window.addEventListener('blur',release)
    document.addEventListener('visibilitychange',release)
    return ()=>{if(travel.current!==null)clearInterval(travel.current);release();window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',release)}
  },[])
  function releaseHold(){if(hold.current!==null)clearInterval(hold.current);hold.current=null}
  function stopWalk() {
    if(travel.current!==null)clearInterval(travel.current)
    travel.current=null
    setAuto(false);setRoute([])
  }
  function position(next:Point,face:Facing) {
    pos.current=next; setPlayer(next); setFacing(face); setStep(n=>n+1)
    if(nearby(next,trail.clue,0))setVisited(true)
  }
  function walk(target:Point,onArrival:()=>void=()=>{}) {
    if(!ready||met)return
    releaseHold();stopWalk()
    const steps=routeFloor(trail,pos.current,closestFloor(trail,target))
    if(!steps.length)return
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      position(steps[steps.length-1],'west'); onArrival(); return
    }
    setAuto(true);setRoute(steps)
    let cursor=1
    travel.current=setInterval(()=>{
      if(cursor>=steps.length){stopWalk();onArrival();return}
      const p=pos.current,next=steps[cursor++]
      position(next,next[0]!==p[0]?(next[0]>p[0]?'east':'west'):(next[1]>p[1]?'south':'north'))
    },68)
  }
  function inspect() {
    setNoteSeen(true);setShowObject(false);setJournal(true)
    if(!discoveries.includes(stop.id)){const next=[...discoveries,stop.id];setDiscoveries(next);save(done,next)}
    requestAnimationFrame(()=>noteHeading.current?.focus())
  }

  function examineObject(){
    const next=objects.includes(stop.id)?objects:[...objects,stop.id]
    setObjects(next);save(done,discoveries,next);setShowObject(true);setJournal(true)
    requestAnimationFrame(()=>noteHeading.current?.focus())
  }
  function save(count:number,notes=discoveries,inventory=objects,current=level,completed=finished) {
    try { localStorage.setItem(KEY,JSON.stringify({done:count,discoveries:notes,objects:inventory,current,finished:completed})) } catch { /* Storage is optional. */ }
  }
  function remember(count:number) {setDone(count);save(count,discoveries,objects,Math.min(count,stops.length-1),count===stops.length)}
  function move(delta:Point,face:Facing) {
    if (met) return
    stopWalk()
    const p=pos.current
    const next:Point=[p[0]+delta[0],p[1]+delta[1]]
    if (!walkable(trail,next)) return
    position(next,face)
  }
  function meet() {
    releaseHold();stopWalk()
    const neighbor=Object.values(DIRECTIONS).map(d=>[trail.guide[0]+d.delta[0],trail.guide[1]+d.delta[1]] as Point).find(p=>walkable(trail,p)) ?? trail.guide
    position(neighbor,'west');setMet(true);setJournal(false)
    requestAnimationFrame(()=>task.current?.focus())
  }
  function go(index:number,reset=false) {
    if(!reset)save(done,discoveries,objects,index,false)
    releaseHold();stopWalk();pos.current=TRAILS[stops[index].period].start;setLevel(index);setMet(false);setChoice(null);setPlayer(pos.current);setFacing('west');setVisited(false);setNoteSeen(false);setShowObject(false);setJournal(false);setStep(0);setFinished(false)
    requestAnimationFrame(()=>mapFocus.current?.focus())
  }
  function advance() {
    if (!passed) return
    if (level===stops.length-1) {
      setFinished(true);save(stops.length,discoveries,objects,level,true)
      requestAnimationFrame(()=>summary.current?.focus())
    } else go(level+1)
  }

  return <div className={styles.quest} dir="rtl" lang="he">
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <div className={styles.marquee} aria-hidden><b>11</b><span>שערים למסע</span></div>
        <div className={styles.eyebrow}><span className={styles.diamond} aria-hidden/> אוצר חכמים <span> / </span> משחק הרפתקה</div>
        <h1>שערי <em>הזמן</em></h1>
        <p>אחת־עשרה תקופות, משרה ועד הרב קוק. צאו לדרך, מצאו פריטים ופתחו את שערי הזמן.</p>
      </header>
      <div className={styles.counters}>
        <span>חותמות מסע <strong dir="ltr">{String(done).padStart(2,'0')} / {stops.length}</strong></span>
        <progress value={done} max={stops.length} aria-label="חותמות מסע"/>
        <button type="button" className={styles.reset} disabled={!ready||(done===0&&discoveries.length===0&&objects.length===0)} onClick={()=>{if(window.confirm('לאפס את החותמות והגילויים ולהתחיל מחדש?')){setDone(0);setDiscoveries([]);setObjects([]);save(0,[],[],0,false);go(0,true)}}}>איפוס</button>
      </div>
      {finished ? <section className={styles.win}>
        <div aria-hidden className={styles.emblem}>◆</div>
        <h2 ref={summary} tabIndex={-1}>כל שערי הזמן נפתחו!</h2>
        <p>אספתם {stops.length} חותמות, {discoveries.length} נקודות חקירה ו־{objects.length} פריטים. אפשר לחזור לתחנות ולגלות את השאר.</p>
        <a className={styles.primary} href="/he/sages">כל החכמים באתר</a>
      </section> : <div className={styles.console}>
        <section className={styles.stage} aria-label="מפת התחנה">
          <div className={styles.screen} tabIndex={0} ref={mapFocus} aria-label="מפה: חצים לתנועה; אנטר לשיחה כשמתקרבים" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight W A S D Enter Escape"
            onKeyDown={e=>{
              if(e.target!==e.currentTarget||!ready||met)return
              const dir=directionFor(e.key)
              if(dir){e.preventDefault();move(dir.delta,dir.face)}
              else if(e.key==='Enter'&&close){e.preventDefault();meet()}
              else if(e.key==='Escape'){stopWalk()}
            }}>
            <RetroWorld key={stop.period} stop={stop} trail={trail} route={route} zoom={zoom} index={level} player={player} facing={facing} step={step} visited={visited} near={close} canExplore={ready&&!met} noteSeen={noteSeen||discoveries.includes(stop.id)} objectSeen={objects.includes(stop.id)}
              onFloor={p=>walk(p)} onGuide={()=>walk(trail.guide,meet)} onClue={()=>walk(trail.clue,()=>setVisited(true))} onLandmark={()=>walk(trail.exhibit,inspect)} onObject={()=>walk(trail.object,examineObject)} />
          </div>
          <div className={styles.deck}>
            <button type="button" title="שינוי קנה המידה של המפה" className={styles.zoom} aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{zoom?'מבט רחב':'מבט מקרוב'} <span aria-hidden>{zoom?'−':'+'}</span></button>
            <div className={styles.dpad} dir="ltr" aria-label="כפתורי תנועה">
              {Object.entries(DIRECTIONS).map(([key,dir],i)=><button key={key} type="button" className={styles['arrow'+i]} disabled={met||!ready} aria-label={['למעלה','למטה','שמאלה','ימינה'][i]} onPointerDown={e=>{if(e.pointerType==='mouse'&&e.button!==0)return;releaseHold();e.currentTarget.setPointerCapture(e.pointerId);move(dir.delta,dir.face);hold.current=setInterval(()=>move(dir.delta,dir.face),145)}}
                onPointerUp={releaseHold} onPointerCancel={releaseHold} onLostPointerCapture={releaseHold}
                onClick={e=>{if(e.detail===0)move(dir.delta,dir.face)}}>{['↑','↓','←','→'][i]}</button>)}
            </div>
            <p aria-live="polite">{auto ? 'בדרך…' : visited && !met ? 'אספתם רמז מהדרך. הוא מחכה ביומן המסע.' : 'הקישו על סמל במפה או השתמשו בחצים'}</p>
            {!met && <div className={styles.actions}><button type="button" className={styles.primary} disabled={!ready} onClick={meet}>{close?'פתיחת המפגש':'לגשת למפגש'}</button>
              <button type="button" className={styles.soft} onClick={()=>{setJournal(!journal);if(!journal)requestAnimationFrame(()=>noteHeading.current?.focus())}} aria-expanded={journal}>יומן חוקר</button></div>}
          </div>
        </section>
        <section className={styles.panel} aria-label="יומן המסע">
          <p className={styles.micro}>{arc.title} <span aria-hidden>·</span> {stop.era}</p>
          <p className={styles.chapterQuestion}>{arc.question}</p>
          <div className={styles.chapter}><b dir="ltr">{String(level+1).padStart(2,'0')}</b><span>תחנה מתוך {stops.length}</span></div>
          {met ? <>
            <button type="button" className={styles.backMap} onClick={()=>{setMet(false);setChoice(null);requestAnimationFrame(()=>mapFocus.current?.focus())}}>חזרה למפה</button>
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
              <div className={styles.journalTabs}>
                <button type="button" aria-pressed={!showObject} className={styles.soft} onClick={()=>setShowObject(false)}>נקודת עניין</button>
                {objects.includes(stop.id)&&<button type="button" aria-pressed={showObject} className={styles.soft} onClick={()=>setShowObject(true)}>פריט שנמצא</button>}
              </div>
              {showObject ? <><p className={styles.exhibit}>▧ {object.title}</p><p>{object.detail}</p></> : <>
              <p className={styles.exhibit}>✦ {note.name}</p>
              <p>{note.lens}</p>
              <p className={styles.compare}>{note.compare}</p>
              <a className={styles.source} href={`/he/sage/${note.id}`}>להמשך החקירה: {note.label} ←</a></>}
            </> : <>
              <p>המפה פתוחה. בחרו במפגש, חפשו רמז או גלו את הסיפור שמאחורי אחד המקומות באיור.</p>
              <ul className={styles.missions}>
                <li><button type="button" onClick={()=>walk(trail.guide,meet)}><b>!</b><span>מפגש עם דמות מהתקופה</span><span>←</span></button></li>
                <li><button type="button" onClick={()=>walk(trail.exhibit,inspect)}><b>✦</b><span>{noteSeen||discoveries.includes(stop.id)?'חקרתם: ':''}{note.name}</span><span>←</span></button></li>
                <li><button type="button" onClick={()=>walk(trail.object,examineObject)}><b>▧</b><span>{objects.includes(stop.id)?object.title:'פריט מהתקופה'}</span><span>←</span></button></li>
                <li>{visited ? <p className={styles.found}>✓ {stop.note}</p> : <button type="button" onClick={()=>walk(trail.clue,()=>setVisited(true))}><b>◆</b><span>מציאת רמז לחידה</span><span>←</span></button>}</li>
              </ul>
            </>}
          </>}
        </section>
      </div>}
      <nav className={styles.timeline} aria-label="תחנות לפי תקופות">
        <div className={styles.micro}>ציר הזמן <span className={styles.totalNotes}>✦ {discoveries.length+objects.length} / {stops.length*2} גילויים</span></div>
        <div className={styles.arcs}>
          {ARCS.map(group=><section key={group.key} className={styles.arc} data-active={arc.key===group.key}>
            <h2>{group.title}</h2>
            <ol>{stops.map((s,i)=>group.periods.includes(s.period)&&<li key={s.id}><button type="button" aria-current={i===level&&!finished?'step':undefined} disabled={!ready||i>done} onClick={()=>go(i)}><b>{String(i+1).padStart(2,'0')}</b> {s.era}{i<done&&<span aria-label="הושלם"> ✓</span>}</button></li>)}</ol>
          </section>)}
        </div>
      </nav>
      <OrderTrial stops={stops} />
      <footer className={styles.foot}><a className={styles.source} href="/he/sages">לכל כרטיסי החכמים במאגר ←</a><br/>העולמות המאוירים להמחשה. פרטי הדמויות והשיוך לתקופות לקוחים מכרטיסי אוצר חכמים. ההתקדמות נשמרת בדפדפן הזה בלבד.</footer>
    </div>
  </div>
}

'use client'

import { useEffect, useRef, useState } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'

type Point = [number, number]
const START: Point = [20,10]
const SAGE: Point = [4,4]
const KEY = 'ozar-time-quest-v1'
const same = (a: Point,b: Point) => a[0] === b[0] && a[1] === b[1]
const equal = (a: Point,b: Point) => Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]) <= 1
const HUES = [
  ['#364044','#797454','#e5b976','#eab88b'], ['#25384c','#37727a','#7ccdc7','#a1d3d3'],
  ['#253b3b','#42704c','#a6c783','#b0c383'], ['#34334f','#797aa4','#f5c996','#dcaac5'],
  ['#45413e','#926f53','#f0c780','#e8a77d'], ['#332e52','#766288','#ddb6ef','#c098d3'],
  ['#213b46','#3d7887','#73d7d4','#a0d3d0'], ['#302e49','#6c5887','#d7ace8','#aaafd9'],
  ['#41334a','#8a6275','#f7afa8','#edb088'], ['#223c47','#537682','#a1ded6','#a7c3a7'],
  ['#37364c','#7b7796','#eec68e','#babbdf'],
]
const MOVES: Record<string,Point> = { ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0] }

function Sprite({p, traveler=false, color}: {p:Point;traveler?:boolean;color:string}) {
  return <g transform={`translate(${p[0]*10},${p[1]*10})`}>
    <rect x="1" y="9" width="8" height="2" fill="#121429" opacity=".6"/>
    <path d="M2 9V6h1V2h1V1h3v1h1v4h1v3H7v2H6V9H4v2H3V9z" fill="#161528"/>
    <path d="M4 2h3v3H4z" fill="#ffcf9b"/>
    {traveler ? <path d="M3 2h5V1H6V0H4v1H3zM3 5h5v4H3z" fill={color}/> : <path d="M3 3V1h1V0h3v1h1v2H7V2H4v1zM3 5h5v4H3z" fill={color}/>}
    <path d="M5 4h1v1H5z" fill="#57363b"/>
    {!traveler && <path d="M8 6h2v3H8z" fill="#ffe2a0"/>}
  </g>
}

function Field({stop,index,player}: {stop:TimeStop;index:number;player:Point}) {
  const [base,mid,gold,light] = HUES[index % HUES.length]
  return <svg className={styles.map} viewBox="0 0 240 140" shapeRendering="crispEdges" aria-hidden="true">
    <rect width="240" height="140" fill={base}/>
    {Array.from({length:136},(_,i)=>{
      const x = (i*67)%240, y=(i*37)%140
      return <path key={i} d={`M${x} ${y}h${i%5+2}v2h-${i%5+2}z`} fill={i%3===0?gold:mid} opacity={i%3===0?.18:.47}/>
    })}
    {stop.art==='river' && <>
      <path d="M0 78h30v6h44v-6h49v-10h28v-8h30v-8h59v35h-38v8h-31v10h-59v8H68v-5H25v-5H0z" fill="#286579"/>
      {[10,28,46,65,86,103,132,155,174,196,211,223].map((x,i)=><path key={x} d={`M${x} ${(i<7?97:77)+(i%4)*-3}h9v1h-9z`} fill="#85dada" opacity=".66"/>)}
    </>}
    <path d="M40 43H21V57H31V66H184V106H212V116H174V76H25V70H14V39H40Z" fill={mid}/>
    <path d="M25 61h158v7H25zM177 66h7v43h-7zM181 104h29v6h-29z" fill={light} opacity=".17"/>
    <path d="M27 47h30v3H27zM194 114h31v3h-31z" fill="#1e1b2d" opacity=".65"/>
    {[[7,10],[27,99],[77,10],[116,107],[129,12],[204,17],[215,92],[80,94],[150,116],[7,117]].map(([x,y],i)=>{
      if (stop.art==='camp') return <g key={i} transform={`translate(${x},${y})`}>
        <path d="M0 15h4V10h3V5h3V1h4v4h3v5h3v5h4v5H0z" fill="#282538"/><path d="M3 15h4v-5h3V5h4v5h4v5h3v3H3z" fill={i%2?mid:gold}/><path d="M10 12h4v6h-4z" fill="#352839"/>
      </g>
      if ((stop.art==='city'||stop.art==='study') && (i%3!==1)) return <g key={i} transform={`translate(${x},${y})`}>
        <path d="M0 22V8h3V4h4V1h12v3h4v4h4v14z" fill="#242538"/><path d="M3 19V8h4V5h13v3h4v11z" fill={mid}/><path d="M6 7h15v2H6zM8 12h3v3H8zM17 12h3v3h-3z" fill={gold}/><path d="M12 14h4v5h-4z" fill="#35243b"/>
      </g>
      return <g key={i} transform={`translate(${x},${y})`}>
        <path d="M9 20v-4H4v-4H1V7h3V4h4V0h8v4h5v4h3v5h-4v4h-6v3z" fill={i%2?'#263f42':'#243439'}/>
        <path d="M5 8h4V4h8v4h4v4h-7v4h-3v-4H5z" fill={mid}/><path d="M10 5h4v2h-4z" fill={light}/>
      </g>
    })}
    <path d="M34 38V32h4v-3h14v3h4v6h-3v-3H37v3z" fill={gold}/>
    <path d="M43 28h4v-3h-4zm-3-4h3v-3h-3zm7 0h3v-3h-3z" fill="#fff2be"/>
    <Sprite p={SAGE} color={gold}/>
    <Sprite p={player} traveler color="#9bf7e5"/>
    <path d="M0 0h240v2H0zm0 138h240v2H0zM0 0h2v140H0zm238 0h2v140h-2z" fill="#171827"/>
  </svg>
}

export function TimeQuest({stops}: {stops: TimeStop[]}) {
  const [ready,setReady]=useState(false)
  const [level,setLevel]=useState(0)
  const [done,setDone]=useState(0)
  const [player,setPlayer]=useState<Point>(START)
  const [met,setMet]=useState(false)
  const [choice,setChoice]=useState<number|null>(null)
  const [finished,setFinished]=useState(false)
  const mapFocus=useRef<HTMLDivElement>(null)
  const summary=useRef<HTMLHeadingElement>(null)
  const task=useRef<HTMLHeadingElement>(null)
  const stop=stops[level]
  const passed=choice===stop.correct
  const close=equal(player,SAGE)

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
  function move(delta:Point) {
    if (met) return
    setPlayer(p=>{
      const next:Point=[Math.max(1,Math.min(22,p[0]+delta[0])),Math.max(1,Math.min(12,p[1]+delta[1]))]
      return same(next,SAGE)?p:next
    })
  }
  function meet() {
    setPlayer([5,4]); setMet(true)
    requestAnimationFrame(()=>task.current?.focus())
  }
  function go(index:number) {
    setLevel(index); setMet(false); setChoice(null); setPlayer(START); setFinished(false)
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
        <div className={styles.eyebrow}><span className={styles.diamond} aria-hidden/> אוצר חכמים <span> / </span> ארקייד היסטורי</div>
        <h1>שערי <em>הזמן</em></h1>
        <p>מהאוהל של שרה ועד ירושלים של הרב קוק. פגשו דמויות מהמאגר, פתרו את האתגרים ואספו חותמות לאורך הדורות.</p>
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
          <div className={styles.stageBar}><span>תחנה {level+1} / {stops.length}</span><span>{stop.era}</span></div>
          <div className={styles.screen} tabIndex={0} ref={mapFocus} aria-label="מפה: חצים לתנועה; אנטר לשיחה כשמתקרבים"
            onKeyDown={e=>{
              if(e.target!==e.currentTarget||!ready||met)return
              const delta=Object.hasOwn(MOVES,e.key)?MOVES[e.key]:undefined
              if(delta){e.preventDefault();move(delta)}
              else if(e.key==='Enter'&&close){e.preventDefault();meet()}
            }}>
            <Field stop={stop} index={level} player={player} />
          </div>
          <div className={styles.deck}>
            <div className={styles.dpad} dir="ltr" aria-label="כפתורי תנועה">
              {Object.entries(MOVES).map(([key,delta],i)=><button key={key} type="button" className={styles['arrow'+i]} disabled={met||!ready} aria-label={['למעלה','למטה','שמאלה','ימינה'][i]} onClick={()=>move(delta)}>{['↑','↓','←','→'][i]}</button>)}
            </div>
            <p>{close && !met ? 'הגעתם! לחצו על כפתור המפגש.' : 'זזים בחצים או בכפתורי המפה. אפשר גם לגשת ישר למפגש.'}</p>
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
            <div className={styles.answers}>
              {stop.choices.map((answer,i)=><button type="button" key={answer} disabled={passed} data-result={choice===i?(passed?'correct':'retry'):undefined}
                onClick={()=>{setChoice(i);if(i===stop.correct)remember(Math.max(done,level+1))}}>{answer}</button>)}
            </div>
            <p role="status" className={styles.feedback}>{passed ? '✓ ' + stop.note : choice!==null ? 'עוד לא. קראו את השאלה ונסו שוב.' : ''}</p>
            {passed && <button type="button" className={styles.primary} onClick={advance}>{level===stops.length-1?'לסיום המסע':'לשער הבא ←'}</button>}
          </> : <>
            <h2>{stop.scene}</h2>
            <p>הדמות מחכה ליד השער המואר. הגיעו אליה כדי לפתוח את יומן התקופה ואת החידה.</p>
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

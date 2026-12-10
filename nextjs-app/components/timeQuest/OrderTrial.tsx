'use client'
import { useState } from 'react'
import type { Period } from '@/lib/types'
import type { TimeStop } from '@/lib/timeQuest'
import { TRIALS, trialMatches } from './chapters'
import styles from './TimeQuest.module.css'

export function OrderTrial({stops}: {stops:TimeStop[]}) {
  const [active,setActive]=useState(0)
  const [chosen,setChosen]=useState<Period[]>([])
  const [check,setCheck]=useState(false)
  const trial=TRIALS[active], locked=check&&trialMatches(chosen,trial.order)
  const index=new Map(stops.map(s=>[s.period,s.era]))
  return <details id="time-trial" className={styles.orderQuest}>
    <summary>⧖ אתגר נוסף: סדרו את ציר הזמן</summary>
    <div className={styles.orderBody}>
      <p>בחרו תקופות לפי הסדר, מן המוקדמת אל המאוחרת. זה אתגר נפרד, ואפשר לחזור למסע בכל רגע.</p>
      <h3>{trial.title}</h3>
      <div className={styles.orderSlots} aria-label="הסדר שבחרתם">
        {trial.order.map((p,i)=><span key={p}><b>{i+1}</b> {chosen[i] ? index.get(chosen[i]) : 'עדיין ריק'}</span>)}
      </div>
      <div className={styles.orderOptions}>
        {trial.shuffle.map(i=>trial.order[i]).map(p=><button key={p} type="button" className={styles.soft} onClick={()=>{setCheck(false);setChosen(v=>[...v,p])}} disabled={chosen.includes(p)||locked}>{index.get(p)}</button>)}
      </div>
      <div className={styles.orderOptions}>
        <button type="button" className={styles.primary} disabled={chosen.length!==trial.order.length||locked} onClick={()=>setCheck(true)}>בדקו את הסדר</button>
        {!locked&&<button type="button" className={styles.soft} disabled={!chosen.length} onClick={()=>{setCheck(false);setChosen(v=>v.slice(0,-1))}}>לבטל בחירה אחרונה</button>}
        {locked&&<button type="button" className={styles.soft} onClick={()=>{setActive(n=>(n+1)%TRIALS.length);setChosen([]);setCheck(false)}}>לסיבוב הבא ←</button>}
      </div>
      <p className={styles.orderFeedback} aria-live="polite">{check?(locked ? '✓ '+trial.note : 'הסדר עוד לא מדויק. בטלו בחירות ונסו שוב.') : ''}</p>
    </div>
  </details>
}

import { useId } from 'react'
import type { TimeStop } from '@/lib/timeQuest'
import styles from './TimeQuest.module.css'

import { WIDTH, cameraOffset, type Point, type Facing, type Trail } from './routes'
const WORLD_STYLE=[
  {cloth:'#ba7745',veil:'#ead4a4',air:'#ffe7a6'},
  {cloth:'#367989',veil:'#c0ddd0',air:'#b7fee1'},
  {cloth:'#697a3e',veil:'#dfbf83',air:'#ffedab'},
  {cloth:'#99677b',veil:'#efb7a0',air:'#ffc59f'},
  {cloth:'#53757b',veil:'#e6c9a1',air:'#e9eec0'},
  {cloth:'#95518d',veil:'#e4c7aa',air:'#ffd1ef'},
  {cloth:'#906444',veil:'#deca9d',air:'#ffe3a6'},
  {cloth:'#66578a',veil:'#e8c899',air:'#f5d8ff'},
  {cloth:'#436f71',veil:'#dbbaa8',air:'#ffd7a3'},
  {cloth:'#576b97',veil:'#d7cbc2',air:'#d3e7ff'},
  {cloth:'#4c5363',veil:'#a8a8b3',air:'#ffe5ac'},
]
const sceneKeys=['tents','sea','orchard','hill-city','scroll-quarter','galilee','babylonia','geonim','fustat','safed','jerusalem']
const coordinates = ([x,y]:Point) => [x*10+5,y*10+5]
const pin = (p:Point) => {const [x,y]=coordinates(p);return {left:x/2.4+'%',top:y/1.35+'%'}}

function Figure({at,face,cape,step,guide=false,veil='#eed1a2'}: {at:Point;face:Facing;cape:string;step:number;guide?:boolean;veil?:string}) {
  const [x,y]=coordinates(at)
  const feet=step%2===0?0:2
  const profile=face==='west'||face==='east'
  return <g style={{transform:`translate(${x}px, ${y}px) scale(.82)`}} className={guide?undefined:styles.walker}>
    <ellipse cx="4" cy="2" rx="9" ry="3" fill="#171729" opacity=".47"/>
    <g transform={face==='east'?'scale(-1 1)':undefined}>
      <path d={`M-3-3h4v${5-feet}h-6v-2h2zm5 0h4v${3+feet}h-5v-2h1z`} fill="#2d2434"/>
      <path d="M-6-1v-5h1v-5h3v-3h6v3h2v3h2v6H5v2H-5v-1z" fill="#201d2f"/>
      <path d="M-4-1v-8h2v-3h6v3h2v7H4v2H-3v-1z" fill={cape}/>
      <path d="M-4-3v-6h2v6zm6 2v-7h2v5h2v1H4v1z" fill="#172c37" opacity=".38"/>
      <path d="M-4-9h8v1h-7v2h-1zM-3-2h7v1h-7z" fill="#f1cd89" opacity=".53"/>
      <path d="M-5-13v-7h2v-2h7v2h2v7H4v2h-7v-2z" fill="#372935"/>
      <path d="M-4-16v-3h7v2h2v4H3v2h-6v-2h-2v-3z" fill="#e8ac7a"/>
      <path d="M-3-17h5v2h1v2h-4v1h-2v-2h-2v-2h2z" fill="#ffc78b"/>
      <path d={guide?'M-5-16v-5h2v-2h8v2h2v7H5v-4H3v-2h-5v1h-1v3z':'M-5-17v-4h2v-2h8v2h2v3h-9v2z'} fill={guide?veil:'#544366'}/>
      <path d={guide?'M-4-20h9v1h-9zm8 4h2v3H4z':'M-3-21h7v1h-7z'} fill={guide?'#fff0c7':'#9c80a2'}/>
      {face==='north'
        ? <path d="M-4-17h9v5H3v1h-5v-2h-2z" fill={guide?'#a98470':'#46324a'}/>
        : <path d={profile?'M-4-16h2v1h-2zm0 3h2v1h-2z':'M-3-16h1v1h-1zm5 0h1v1H2zm-2 3h2v1H0z'} fill="#654342"/>}
      {guide
        ? <path d="M5-7h4v4H8v2H5v-1h1v-4H5z" fill="#fbdd93"/>
        : <path d="M4-9h4v7H7v1H4v-2H3v-5h1z" fill="#a96759"/>}
    </g>
  </g>
}
export function RetroWorld({stop,trail,route,zoom,index,player,facing,step,visited,near,onGuide,onClue,onLandmark,onObject,onFloor,canExplore,noteSeen,objectSeen}: {
  stop:TimeStop;trail:Trail;route:Point[];zoom:boolean;onFloor:(p:Point)=>void;index:number;player:Point;facing:Facing;step:number;visited:boolean;near:boolean;canExplore:boolean;noteSeen:boolean;onGuide:()=>void;onClue:()=>void;onLandmark:()=>void;onObject:()=>void;objectSeen:boolean
}) {
  const [gx,gy]=coordinates(trail.guide), [rx,ry]=coordinates(trail.clue)
  const [px,py]=coordinates(player)
  const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const palette=WORLD_STYLE[index % WORLD_STYLE.length]
  const factor=zoom?1.52:1
  const offset=cameraOffset(player,factor)
  return <div className={styles.world}>
  <div className={styles.surface} style={{transform:`translate(${offset[0]*100}%, ${offset[1]*100}%) scale(${factor})`}} onClick={e=>{
    if (!canExplore || (e.target as HTMLElement).closest('button')) return
    const r=e.currentTarget.getBoundingClientRect()
    onFloor([Math.floor((e.clientX-r.left)/r.width*WIDTH),Math.floor((e.clientY-r.top)/r.height*13.5)])
  }}>
    <div className={styles.parallax}>
      {/* Each texture is original, composed at the same overhead camera angle. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={stop.period} src={`/time-quest/retro-v2/${sceneKeys[index]}.webp`} draggable="false" alt="" fetchPriority={index===0?'high':'auto'} className={styles.worldArt}/>
    </div>
    <svg viewBox="0 0 240 135" preserveAspectRatio="none" className={styles.spriteLayer} aria-hidden="true">
      <defs><radialGradient id={uid}><stop stopColor="#ffffcd" stopOpacity=".68"/><stop offset="1" stopColor="#d1a143" stopOpacity="0"/></radialGradient></defs>
      {route.length>1&&<polyline points={route.map(p=>coordinates(p).join(',')).join(' ')} fill="none" stroke="#fff4c2" strokeWidth="1.35" opacity=".65" strokeDasharray="1.5 2.4" strokeLinejoin="round"/>}
      <g aria-hidden className={styles.air} fill={palette.air}>{[0,1,2,3,4,5,6].map(i=><circle key={i} cx={(index*9+i*37+14)%236} cy={(index*13+i*27+9)%120} r={i%2?.66:1.05} style={{animationDelay:`-${i*.8}s`}}/>)}</g>
      <ellipse cx={gx} cy={gy} rx={near?'21':'14'} ry={near?'13':'10'} fill={`url(#${uid})`}/>
      {!visited&&<g className={styles.relic} transform={`translate(${rx} ${ry})`}>
        <ellipse rx="7" ry="3" fill="#261c29" opacity=".42"/>
        <path d="M0-15l7 7-7 7-7-7z" fill="#241c29"/>
        <path d="M0-13l5 5-5 5-5-5z" fill="#ffe586"/>
        <path d="M0-11l3 3-3 3z" fill="#ffac59"/>
      </g>}
      {py<gy && <Figure at={player} face={facing} cape="#25a699" step={step}/>}
      <Figure at={trail.guide} face="south" cape={palette.cloth} veil={palette.veil} step={0} guide/>
      {py>=gy && <Figure at={player} face={facing} cape="#25a699" step={step}/>}
    </svg>
    {canExplore&&<div className={styles.markers}>
      <button type="button" className={styles.mapPin} style={pin(trail.guide)} onClick={onGuide} aria-label="ללכת אל הדמות"><span>!</span><span>מפגש</span></button>
      {!visited&&<button type="button" className={styles.mapPin} style={pin(trail.clue)} onClick={onClue} aria-label="לאסוף את הרמז"><span>◆</span><span>רמז</span></button>}
      {!objectSeen&&<button type="button" className={styles.mapPin} data-kind="object" style={pin(trail.object)} onClick={onObject} aria-label="לגלות פריט מהתקופה"><span>▧</span><span>פריט</span></button>}
      <button type="button" className={styles.mapPin} style={pin(trail.exhibit)} onClick={onLandmark} aria-label="לחקור נקודת עניין"><span>{noteSeen?'✓':'✦'}</span><span>לחקור</span></button>
    </div>}
    </div>
    <div aria-hidden className={styles.worldTop}>
      <span><i/> תחנה {String(index+1).padStart(2,'0')}</span>
      <span className={styles.location}>{stop.scene}</span>
    </div>
    <div aria-hidden className={styles.miniMap}>
      <span>מפת תחנה</span>
      <svg className={styles.miniTrack} viewBox="0 0 240 135">
        <polyline points={trail.line.map(p=>coordinates(p).join(',')).join(' ')} fill="none" stroke="#d5a563" strokeWidth="7" opacity=".55" />
        <circle cx={gx} cy={gy} r="9" fill="#ffce65"/>
        <circle cx={coordinates(trail.exhibit)[0]} cy={coordinates(trail.exhibit)[1]} r="6" fill={noteSeen?"#baff9d":"#e5a982"}/>
        {!visited&&<circle cx={rx} cy={ry} r="6" fill="#b38144"/>}
        <circle cx={px} cy={py} r="9" fill="#72f4d6" stroke="#102929" strokeWidth="3"/>
      </svg>
    </div>
  </div>
}

import type { Period } from '@/lib/types'

export type Point = [number,number]
export type Facing = 'north'|'south'|'west'|'east'
export type Trail = { name:string; start:Point; guide:Point; clue:Point; exhibit:Point; object:Point; line:Point[] }
export const WIDTH=24, HEIGHT=13
export const DIRECTIONS: Record<string,{delta:Point;face:Facing}> = {
  ArrowUp:{delta:[0,-1],face:'north'}, ArrowDown:{delta:[0,1],face:'south'},
  ArrowLeft:{delta:[-1,0],face:'west'}, ArrowRight:{delta:[1,0],face:'east'},
}
function make(name:string,line:Point[],clue:Point,exhibit:Point):Trail {
  const object=line.find(p=>p[0]>=8&&p[0]<=11) ?? line[2]
  return {name,line,guide:line[0],start:line[line.length-1],clue,exhibit,object}
}
// Authored against the illustrated roads, not a shared grid stamped over all eleven scenes.
export const TRAILS: Record<Period,Trail> = {
 patriarchs:make('שביל האוהלים',[[6,4],[6,5],[9,6],[12,8],[16,9],[20,10],[22,11]],[12,8],[17,9]),
 exodus:make('הדרך העולה מן החוף',[[6,4],[6,5],[8,6],[12,8],[16,9],[20,9],[22,11]],[12,8],[17,9]),
 judges:make('שביל התומר',[[7,3],[7,4],[10,6],[13,7],[17,8],[21,9],[22,10]],[12,7],[17,8]),
 kings:make('מעלה שער האבן',[[4,4],[6,4],[9,6],[13,8],[17,9],[21,10],[22,10]],[11,7],[17,9]),
 'second-temple':make('רחוב הסופרים',[[5,4],[7,5],[10,6],[13,7],[17,8],[21,10],[22,11]],[12,7],[17,8]),
 tannaim:make('דרך הפסיפס',[[7,4],[9,5],[12,6],[15,8],[18,9],[21,10],[22,10]],[12,6],[17,8]),
 amoraim:make('שביל התעלות',[[5,4],[3,5],[4,6],[8,7],[12,8],[17,9],[20,10],[21,11]],[11,8],[16,9]),
 geonim:make('סמטת הספרייה',[[6,4],[7,5],[10,6],[13,8],[16,9],[19,10],[22,11]],[12,7],[17,9]),
 rishonim:make('מעלה רציף פוסטאט',[[7,5],[9,6],[13,8],[16,9],[19,10],[22,11]],[12,7],[17,9]),
 acharonim:make('סמטת האבן הצפתית',[[4,4],[6,5],[10,7],[13,8],[17,9],[20,10],[22,12]],[12,8],[17,9]),
 modern:make('הדרך אל השכונה',[[6,4],[7,5],[11,7],[14,8],[18,9],[21,10],[22,11]],[12,7],[17,9]),
}
export const key = ([x,y]:Point)=>y*WIDTH+x
export const nearby=(a:Point,b:Point,r=1)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<=r
export function pathDistance(p:Point,line:Point[]) {
  let best=Infinity
  for(let i=1;i<line.length;i++){
    const [ax,ay]=line[i-1], [bx,by]=line[i], dx=bx-ax,dy=by-ay
    const t=Math.max(0,Math.min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/(dx*dx+dy*dy)))
    best=Math.min(best,Math.hypot(p[0]-ax-t*dx,p[1]-ay-t*dy))
  }
  return best
}
export function walkable(trail:Trail,p:Point){
  return p[0]>=1&&p[0]<WIDTH-1&&p[1]>=2&&p[1]<HEIGHT&&pathDistance(p,trail.line)<=1.28
}

export function routeFloor(trail:Trail,from:Point,target:Point):Point[] {
  if(!walkable(trail,from)||!walkable(trail,target))return []
  const queue=[from], path=new Map<number,Point|null>([[key(from),null]])
  for(let head=0;head<queue.length;head++){
    const p=queue[head]
    if(nearby(p,target,0)){
      const steps:Point[]=[]
      for(let here:Point|null=p; here; here=path.get(key(here))??null)steps.push(here)
      return steps.reverse()
    }
    const candidates=Object.values(DIRECTIONS).map(d=>[p[0]+d.delta[0],p[1]+d.delta[1]] as Point)
      .sort((a,b)=>pathDistance(a,trail.line)-pathDistance(b,trail.line))
    for(const next of candidates)if(walkable(trail,next)&&!path.has(key(next))) {
      path.set(key(next),p);queue.push(next)
    }
  }
  return []
}
export function closestFloor(trail:Trail,p:Point):Point {
  if(walkable(trail,p))return p
  let best=trail.start,d=Infinity
  for(let y=2;y<HEIGHT;y++)for(let x=1;x<WIDTH-1;x++){
    const next:Point=[x,y],candidate=Math.hypot(x-p[0],y-p[1])
    if(candidate<d&&walkable(trail,next)){best=next;d=candidate}
  }
  return best
}

export function cameraOffset(point:Point,zoom:number):Point {
  const normalized=[(point[0]+.5)/WIDTH,(point[1]+.5)/13.5]
  const clamp=(n:number)=>Math.max(1-zoom,Math.min(0,.5-n*zoom))
  return [clamp(normalized[0]),clamp(normalized[1])]
}

const ALIASES:Record<string,string>={w:'ArrowUp',s:'ArrowDown',a:'ArrowLeft',d:'ArrowRight'}
export function directionFor(keyName:string){
  const alias=ALIASES[keyName.toLowerCase()] ?? keyName
  return Object.hasOwn(DIRECTIONS,alias)?DIRECTIONS[alias]:undefined
}

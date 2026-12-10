export interface Progress { done:number; discoveries:string[]; objects:string[]; current:number; finished:boolean }
export function readProgress(raw:unknown,ids:string[]):Progress {
  const value=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>
  const len=ids.length
  const done=typeof value.done==='number'&&Number.isInteger(value.done)&&value.done>=0&&value.done<=len?value.done:0
  const allowed=new Set(ids)
  const validIds=(items:unknown)=>Array.isArray(items)?[...new Set(items.filter((id):id is string=>typeof id==='string'&&allowed.has(id)))]:[]
  const latest=Math.min(done,Math.max(0,len-1))
  const current=typeof value.current==='number'&&Number.isInteger(value.current)&&value.current>=0&&value.current<=latest?value.current:latest
  const finished=len>0&&done===len&&value.finished!==false
  return { done,current,finished,discoveries:validIds(value.discoveries),objects:validIds(value.objects) }
}

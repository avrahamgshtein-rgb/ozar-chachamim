import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readProgress } from '../components/timeQuest/progress'
import { ARCS, TRIALS, arcFor, trialMatches } from '../components/timeQuest/chapters'
import { ALL_PERIODS } from '../lib/types'
import { TRAILS, cameraOffset, directionFor, nearby, routeFloor, walkable } from '../components/timeQuest/routes'

test('each period has an authored walking corridor and reachable floor markers',()=>{
  assert.deepEqual(Object.keys(TRAILS),ALL_PERIODS)
  assert.equal(new Set(Object.values(TRAILS).map(t=>JSON.stringify(t.line))).size,11)
  for(const trail of Object.values(TRAILS)){
    for(const p of [...trail.line,trail.start,trail.guide,trail.clue,trail.exhibit,trail.object])assert.ok(walkable(trail,p),trail.name+': '+p)
    assert.equal(walkable(trail,[1,2]),false)
  }
})

test('route finder connects every destination without crossing walls',()=>{
 for(const t of Object.values(TRAILS))for(const from of [t.start,t.guide,t.exhibit])for(const target of [t.guide,t.clue,t.exhibit,t.object,t.start]){
  const route=routeFloor(t,from,target);assert.ok(route.length,t.name);assert.deepEqual(route.at(-1),target)
  route.forEach((p,i)=>{assert.ok(walkable(t,p));if(i)assert.ok(nearby(p,route[i-1]))})
 }
})

test('the follow camera never exposes blank borders or moves the wide view',()=>{
 for(const t of Object.values(TRAILS))for(const p of t.line){
  assert.deepEqual(cameraOffset(p,1),[0,0]);const offset=cameraOffset(p,1.52);assert.ok(offset.every(x=>x>=-.52&&x<=0))
 }
})

test('the four display arcs preserve the complete canonical order',()=>{
 assert.deepEqual(ARCS.flatMap(a=>a.periods),ALL_PERIODS)
 for(const period of ALL_PERIODS)assert.ok(arcFor(period).periods.includes(period))
})

test('chronology challenge validates complete answers and never offers ordered input',()=>{
 for(const t of TRIALS){
  assert.ok(trialMatches(t.order,t.order));assert.equal(trialMatches(t.order.slice(1),t.order),false)
  assert.equal(trialMatches(t.shuffle.map(i=>t.order[i]),t.order),false)
  assert.deepEqual([...t.order].sort((a,b)=>ALL_PERIODS.indexOf(a)-ALL_PERIODS.indexOf(b)),t.order)
 }
})

test('keyboard aliases and arrow keys produce the same directions',()=>{
 assert.deepEqual(directionFor('W'),directionFor('ArrowUp'));assert.deepEqual(directionFor('a'),directionFor('ArrowLeft'))
 assert.deepEqual(directionFor('d')?.delta,[1,0]);assert.equal(directionFor('constructor'),undefined)
})

test('saved checkpoints migrate old data and discard invalid or duplicate state',()=>{
 const ids=['448','629','389'];assert.equal(readProgress({done:2},ids).current,2)
 assert.deepEqual(readProgress({done:1,current:8,discoveries:['448','448','x'],objects:[null,'629']},ids),{done:1,current:1,finished:false,discoveries:['448'],objects:['629']})
 assert.equal(readProgress({done:3,current:0,finished:false},ids).finished,false);assert.equal(readProgress({done:3},ids).finished,true)
})

'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PokerTables,best}=require('../lib/poker-tables');
test('best of seven includes wheel straight and ignores suit for ties',()=>{
 const cards=[{rank:14,suit:'S'},{rank:2,suit:'H'},{rank:3,suit:'D'},{rank:4,suit:'C'},{rank:5,suit:'S'},{rank:11,suit:'H'},{rank:9,suit:'D'}];
 assert.deepEqual(best(cards).score,[4,5]);
});
for(const mode of ['holdem','seven']){
 test(mode+' private cards, checks, showdown and next hand',()=>{
  const g=new PokerTables(),a=g.create(mode,'A',false),b=g.join(a.room,'B',mode),r=g.find(a.room);
  assert.equal(g.state(r,a.token).players[1].cards.filter(Boolean).length,mode==='seven'?1:0);
  assert.throws(()=>g.move(a.room,b.token,'call',r.version));
  for(let j=0;j<20&&r.phase==='playing';j++){
   g.move(a.room,[a.token,b.token][r.turn],'call',r.version);
   assert.equal(r.players.reduce((n,p)=>n+p.chips,0)+r.pot,400);
  }
  assert.equal(r.phase,'result');
  assert.ok(g.state(r,a.token).players[1].cards.every(Boolean));
  assert.equal(r.result.hands[0].cards.length,5);
  const version=r.version;g.move(a.room,a.token,'next',version);
  assert.equal(r.hand,2);assert.throws(()=>g.move(a.room,b.token,'next',version));
 });
 test(mode+' raise cap and fold hides private cards',()=>{
  const g=new PokerTables(),a=g.create(mode,'A',false),b=g.join(a.room,'B',mode),r=g.find(a.room);
  g.move(a.room,a.token,'raise',r.version);g.move(a.room,b.token,'raise',r.version);
  assert.equal(g.legal(r,0).raise,0);
  g.move(a.room,a.token,'fold',r.version);assert.equal(r.phase,'result');
  assert.equal(r.players[0].chips+r.players[1].chips,400);
  assert.equal(g.state(r,a.token).players[1].cards.filter(Boolean).length,mode==='seven'?1:0);
 });
 test(mode+' computer opponent completes its turn',()=>{
  const g=new PokerTables(),a=g.create(mode,'A',true),r=g.find(a.room);
  for(let j=0;j<30&&r.phase==='playing';j++){assert.equal(r.turn,0);g.move(a.room,a.token,'call',r.version);}
  assert.equal(r.phase,'result');
 });
}

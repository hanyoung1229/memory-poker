'use strict';
const { randomBytes, randomInt } = require('node:crypto');
const { shuffle, scoreHand, compareScores } = require('./poker');
const STAGES = { holdem: ['프리플롭','플롭','턴','리버'], seven: ['3장','4장','5장','6장','7장'] };
const START=200, ANTE=5, RAISE=10, MAX_RAISES=2;
function best(cards) {
  if(cards.length<5) return null;
  let answer=null;
  for(let a=0;a<cards.length-4;a++) for(let b=a+1;b<cards.length-3;b++)
  for(let c=b+1;c<cards.length-2;c++) for(let d=c+1;d<cards.length-1;d++)
  for(let e=d+1;e<cards.length;e++){
    const chosen=[cards[a],cards[b],cards[c],cards[d],cards[e]], v=scoreHand(chosen);
    if(!answer||compareScores(v.score,answer.score)>0)answer={...v,cards:chosen};
  }
  return answer;
}
function player(name,bot=false){return {name:String(name||'플레이어').trim().slice(0,20)||'플레이어',bot,token:randomBytes(24).toString('hex'),chips:START,cards:[],bet:0};}
class PokerTables {
  constructor(){this.rooms=new Map();}
  sweep(){const cutoff=Date.now()-6*3600000;for(const [k,r] of this.rooms)if(r.lastTouched<cutoff)this.rooms.delete(k);}
  find(code){const r=this.rooms.get(String(code).toUpperCase());if(!r)throw Error('방을 찾을 수 없습니다.');return r;}
  seat(r,token){const i=r.players.findIndex(p=>!p.bot&&p.token===token);if(i<0)throw Error('방 참가 정보가 올바르지 않습니다.');return i;}
  create(mode,name,solo){
    if(!STAGES[mode])throw Error('게임 종류가 올바르지 않습니다.');
    this.sweep();if(this.rooms.size>=2000)throw Error('방이 너무 많습니다.');
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code;
    do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(this.rooms.has(code));
    const p=player(name), r={code,mode,players:[p],phase:'waiting',hand:0,version:0,dealer:1,pot:0,board:[],lastTouched:Date.now()};
    this.rooms.set(code,r);
    if(solo===true){r.players.push(player('컴퓨터',true));this.start(r);this.bot(r);}
    return {room:code,token:p.token};
  }
  join(code,name,mode){const r=this.find(code);if(r.mode!==mode||r.players.length!==1||r.phase!=='waiting')throw Error('참가할 수 없는 방입니다.');
    const p=player(name);r.players.push(p);this.start(r);return {room:r.code,token:p.token};
  }
  deal(r,n=1){for(let j=0;j<n;j++)for(const p of r.players)p.cards.push(r.deck.pop());}
  start(r){
    if(r.players.length!==2)throw Error('두 명이 필요합니다.');
    if(r.players.some(p=>p.chips===0))for(const p of r.players)p.chips=START;
    r.hand++;r.version++;r.dealer=1-r.dealer;r.stage=0;r.phase='playing';r.board=[];r.deck=shuffle();r.result=null;r.log=[];
    const ante=Math.min(ANTE,...r.players.map(p=>p.chips));
    r.pot=ante*2;for(const p of r.players){p.chips-=ante;p.cards=[];p.bet=0;}
    this.deal(r,r.mode==='holdem'?2:3);
    r.log.push('기본 칩 '+ante+'개씩');this.open(r);r.lastTouched=Date.now();
    if(r.players.some(p=>p.chips===0))this.runout(r);
  }
  open(r){r.turn=r.dealer;r.target=0;r.raises=0;r.acted=0;for(const p of r.players)p.bet=0;}
  reveal(r){r.stage++;if(r.mode==='holdem'){const n=r.stage===1?3:1;for(let i=0;i<n;i++)r.board.push(r.deck.pop());}else this.deal(r);}
  runout(r){while(r.stage<STAGES[r.mode].length-1)this.reveal(r);this.finish(r);}
  advance(r){if(r.stage===STAGES[r.mode].length-1)return this.finish(r);this.reveal(r);this.open(r);}
  cards(r,i){return r.mode==='holdem'?[...r.players[i].cards,...r.board]:r.players[i].cards;}
  legal(r,i){
    if(r.phase!=='playing'||r.turn!==i)return null;
    const p=r.players[i],o=r.players[1-i],due=r.target-p.bet,cap=Math.min(p.chips+p.bet,o.chips+o.bet);
    const to=Math.min(cap,r.target+RAISE);
    return {due,raise:r.raises<MAX_RAISES&&to>r.target?to-p.bet:0};
  }
  pay(r,p,n){p.chips-=n;p.bet+=n;r.pot+=n;}
  act(r,i,action){
    const l=this.legal(r,i);if(!l)throw Error('현재 행동할 차례가 아닙니다.');
    const p=r.players[i];
    if(action==='fold'){r.log.push(p.name+' 포기');return this.finish(r,1-i);}
    if(action==='raise'){
      if(!l.raise)throw Error('더 올릴 수 없습니다.');
      this.pay(r,p,l.raise);r.target=p.bet;r.raises++;r.acted=1;r.log.push(p.name+' 레이즈 '+l.raise);
    }else if(action==='call'){
      this.pay(r,p,l.due);r.acted++;r.log.push(p.name+(l.due?' 콜 '+l.due:' 체크'));
    }else throw Error('잘못된 행동입니다.');
    if(r.players.every(x=>x.bet===r.target)){
      if(r.players.some(x=>x.chips===0))return this.runout(r);
      if(r.acted>=2)return this.advance(r);
    }
    r.turn=1-i;
  }
  finish(r,foldWinner=null){
    let winners, hands=null;
    if(foldWinner!==null)winners=[foldWinner];
    else{hands=r.players.map((_,i)=>best(this.cards(r,i)));const cmp=compareScores(hands[0].score,hands[1].score);winners=cmp===0?[0,1]:[cmp>0?0:1];}
    const total=r.pot,share=Math.floor(total/winners.length);for(const i of winners)r.players[i].chips+=share;
    r.players[winners.includes(r.dealer)?r.dealer:winners[0]].chips+=total-share*winners.length;
    r.pot=0;r.phase='result';r.turn=null;r.result={winners,hands,total,fold:foldWinner!==null};
  }
  bot(r){
    let guard=0;
    while(r.phase==='playing'&&r.players[r.turn].bot&&guard++<30){
      const i=r.turn,l=this.legal(r,i),cards=this.cards(r,i),hand=best(cards),ranks=cards.map(c=>c.rank);
      const paired=new Set(ranks).size<ranks.length;
      const strong=hand?hand.category>=2:paired;
      const roll=randomInt(100);
      this.act(r,i,l.due&&!strong&&roll<18?'fold':l.raise&&roll<(strong?42:12)?'raise':'call');
    }
  }
  move(code,token,action,version){
    const r=this.find(code),i=this.seat(r,token);
    if(version!==r.version)throw Error('게임 상태가 변경되었습니다. 다시 시도하세요.');
    if(action==='next'){if(r.phase!=='result')throw Error('아직 진행 중입니다.');this.start(r);}
    else{this.act(r,i,action);r.version++;}
    r.lastTouched=Date.now();this.bot(r);return this.state(r,token);
  }
  state(r,token){
    const i=this.seat(r,token);const show=r.phase==='result'&&!r.result.fold;
    const players=r.players.map((p,j)=>({name:p.name,chips:p.chips,bet:p.bet,bot:p.bot,
      cards:p.cards.map((c,k)=>i===j||show||(r.mode==='seven'&&k>=2&&k<=5)?c:null),
      open:p.cards.map((_,k)=>r.mode==='seven'&&k>=2&&k<=5)}));
    return {code:r.code,mode:r.mode,you:i,players,phase:r.phase,hand:r.hand,version:r.version,turn:r.turn??null,pot:r.pot,board:r.board,
      stage:r.stage??0,stageName:STAGES[r.mode][r.stage??0],legal:this.legal(r,i),
      yourHand:r.phase==='waiting'?null:best(this.cards(r,i)),result:r.result||null,log:(r.log||[]).slice(-6)};
  }
}
module.exports={PokerTables,best};

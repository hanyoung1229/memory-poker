(()=>{'use strict';
const mode=location.pathname.split('/')[1]==='seven'?'seven':'holdem';
const title=mode==='seven'?'세븐포커':'텍사스 홀덤';
document.title=title+' | GAME CLUB';document.body.classList.toggle('seven',mode==='seven');
const $=id=>document.getElementById(id),app=$('app'),error=$('error');
$('title').textContent=title;
$('intro').textContent=mode==='seven'?'7장의 개인 카드 중 최고의 5장으로 승부하세요.':'개인 카드 2장과 공용 카드 5장으로 최고의 족보를 만드세요.';
$('rules').textContent=mode==='seven'?'세븐 카드 스터드 간편 규칙: 처음 3장(비공개 2장·공개 1장), 이후 4~6번째 카드는 공개, 7번째는 비공개. 각 단계마다 베팅합니다. 카드 선택·교환은 없습니다.':'프리플롭(개인 카드 2장), 플롭(공용 3장), 턴(1장), 리버(1장)마다 베팅합니다. 간편 규칙으로 블라인드 대신 기본 칩을 내고, 선행 플레이어는 판마다 교대합니다.';
let code=(location.pathname.match(/\/r\/([A-Z2-9]{6})\/?$/i)||[])[1]?.toUpperCase()||'',token='',state=null,busy=false,polling=false;
const key=c=>'gameclub:poker:'+mode+':'+c;
try{if(code)token=sessionStorage.getItem(key(code))||'';}catch{}
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const suits={S:'♠',H:'♥',D:'♦',C:'♣'}, ranks={11:'J',12:'Q',13:'K',14:'A'};
const card=(c,open=false,empty=false)=>empty?'<span class="card empty" aria-label="미공개 카드">·</span>':!c?'<span class="card back" aria-label="숨겨진 카드">♠</span>':'<span class="card '+(['H','D'].includes(c.suit)?'red ':'')+(open?'open':'')+'">'+(ranks[c.rank]||c.rank)+suits[c.suit]+'</span>';
const cards=(list,open=[],slots=0)=>'<div class="cards">'+list.map((c,i)=>card(c,open[i])).join('')+Array.from({length:Math.max(0,slots-list.length)},()=>card(null,false,true)).join('')+'</div>';
async function api(path,body){
 const res=await fetch('/api/poker/'+mode+'/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json();if(!res.ok)throw Error(data.error||'연결 오류');return data;
}
function lobby(){
 app.innerHTML='<section class="panel lobby"><label for="nickname">닉네임</label><input id="nickname" maxlength="20" placeholder="닉네임" value="플레이어"><div class="actions">'+(code?'<button class="primary" data-action="join">친구 방 '+esc(code)+' 참가</button><a href="/'+mode+'">새 게임</a>':'<button class="primary" data-action="solo">컴퓨터 대결</button><button data-action="create">친구 방 만들기</button>')+'</div>'+(!code?'<p class="muted">친구와 함께하려면 방을 만든 뒤 초대 링크를 공유하세요.</p>':'')+'</section>';
}
function remember(data){code=data.room;token=data.token;try{sessionStorage.setItem(key(code),token);}catch{}history.replaceState(null,'','/'+mode+'/r/'+code);}
function render(s){
 const me=s.players[s.you],other=s.players[1-s.you];
 if(s.phase==='waiting'){
 app.innerHTML='<section class="panel"><h2>친구를 기다리는 중</h2><p>방 코드 <strong>'+esc(code)+'</strong></p><input readonly id="invite" aria-label="초대 링크" value="'+esc(location.href)+'"><p><button class="primary" data-action="copy">초대 링크 복사</button></p><small>친구가 접속하면 자동으로 시작합니다.</small></section>';return;
 }
 const active=i=>s.phase==='playing'&&s.turn===i?' active':'';
 const player=(p,i,label)=>'<div class="player'+active(i)+'">'+esc(p.name)+' · '+label+' · '+p.chips+' 칩'+(s.phase==='playing'&&p.bet?' / 낸 칩 '+p.bet:'')+'</div>'+cards(p.cards,p.open,mode==='seven'?7:2);
 const l=s.legal,r=s.result;
 let result='';
 if(r){const won=r.winners.includes(s.you),tie=r.winners.length===2;result='<div class="result"><strong>'+(tie?'무승부':won?'승리!':'패배')+' · '+r.total+'칩'+(r.fold?' (포기)':'')+'</strong>'+(r.hands?'<p>나: '+esc(r.hands[s.you].name)+' / 상대: '+esc(r.hands[1-s.you].name)+'</p>'+cards(r.hands[s.you].cards):'')+'</div>';}
 app.innerHTML='<div class="panel table"><div class="row"><small>'+s.hand+'번째 판 · '+esc(s.stageName)+' · '+esc(code)+'</small></div>'+player(other,1-s.you,'상대')+(mode==='holdem'?'<small>공용 카드</small>'+cards(s.board,[],5):'<small>테두리 표시 = 공개 카드</small>')+'<div class="pot">POT '+s.pot+' 칩</div>'+player(me,s.you,'나')+(s.yourHand?'<small>현재 족보: '+esc(s.yourHand.name)+'</small>':'')+'<div class="status">'+(r?'승부 종료':l?'내 차례':'상대 차례')+'</div>'+result+'<div class="actions">'+(r?'<button class="primary" data-action="next">다음 판</button>':'<button class="primary" data-action="call" '+(!l?'disabled':'')+'>'+(l?.due?'콜 '+l.due:'체크')+'</button><button data-action="raise" '+(!l?.raise?'disabled':'')+'>레이즈'+(l?.raise?' '+l.raise:'')+'</button><button class="danger" data-action="fold" '+(!l?'disabled':'')+'>포기</button>')+'</div><div class="log">'+s.log.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div></div><p><a href="/'+mode+'">← 새 게임</a></p>';
}
function accept(s){if(state&&s.version<state.version)return;if(!state||state.version!==s.version||state.phase!==s.phase){state=s;render(s);}}
async function refresh(){if(!token||busy||polling)return;polling=true;const current=token;try{const s=await api(code+'/state');if(token===current&&!busy)accept(s);}catch(e){if(token===current&&!busy){error.textContent=e.message;if(/방을 찾을|참가 정보/.test(e.message)){token='';state=null;lobby();}}}finally{polling=false;}}
app.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]');if(!b||busy)return;const action=b.dataset.action;
 if(action==='copy'){try{await navigator.clipboard.writeText(location.href);error.textContent='초대 링크를 복사했습니다.';}catch{const inp=$('invite');inp.select();error.textContent='링크를 직접 복사해 주세요.';}return;}
 busy=true;b.disabled=true;error.textContent='';
 try{
  if(['solo','create','join'].includes(action)){
   const name=$('nickname').value;
   const data=await api(action==='join'?'join':'create',{name,room:code,solo:action==='solo'});
   remember(data);state=null;accept(await api(code+'/state'));
  }else if(state){accept(await api(code+'/move',{action,version:state.version}));}
 }catch(e){error.textContent=e.message;}finally{busy=false;if(b.isConnected)b.disabled=false;refresh();}
});
if(token){app.textContent='방에 연결 중…';refresh();}else lobby();
setInterval(refresh,1000);
})();

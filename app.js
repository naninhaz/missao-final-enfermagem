import {ALL_EXAMS,rankResults} from "./ranking.js?v=1";
import {createFriends} from "./amigos.js?v=3";
import {createSocialPhoto} from "./avatar-social.js?v=1";
import {createNotices} from "./avisos.js?v=2";
import {createDiscussions} from "./discussoes.js?v=2";
import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,updateProfile} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getDatabase,ref,get,runTransaction,serverTimestamp,update} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
const app=initializeApp({apiKey:"AIzaSyD06tZM pdu6jDS5d5UmQImekcCHGTJDkQ8".replace(" ",""),authDomain:"missao-final-enfermagem.firebaseapp.com",databaseURL:"https://missao-final-enfermagem-default-rtdb.firebaseio.com",projectId:"missao-final-enfermagem",appId:"1:995284267614:web:4ead7dbc7856822f897acf"});const auth=getAuth(app),db=getDatabase(app);let user=null,cache={historico:[],erros:[]};
const bank=window.BANCO_QUESTOES||[], names=Object.fromEntries(window.CATALOGO.modules.map(m=>[m.id,m.title]));
const $=id=>document.getElementById(id), load=()=>cache;
let type='estudo',questions=[],idx=0,selected=null,records=[],start=0,clock=null,previous='estudo',activeTheme='todos';
const palette=['#f3b6d2','#c5b6ee','#bbdcf3','#bde2d3','#f8d9b8'];const paths=['M3 7H15V18H3Z M15 11H19L22 15V18H15 M5 18A2 2 0 1 0 9 18 M16 18A2 2 0 1 0 20 18 M7 10V15 M4.5 12.5H9.5','M5 3V9A5 5 0 0 0 15 9V3 M3 3H7 M13 3H17 M10 14V17A4 4 0 0 0 18 17V13 M18 13A2 2 0 1 0 18 9A2 2 0 1 0 18 13','M12 21C9 18 2 13 2 8A5 5 0 0 1 12 6A5 5 0 0 1 22 8C22 13 15 18 12 21 M3 12H8L10 8L13 16L15 12H21','M5 19L17 7 M14 4L20 10 M17 2L22 7 M3 21L7 17 M8 12L12 16 M11 9L15 13','M8 3H16V7L19 10V21H5V10L8 7Z M5 14H19 M12 15V19 M10 17H14','M5 4H19V20H5Z M8 15H16 M12 4V1 M12 8V12','M12 4V20 M10 6C4 2 2 9 3 15C4 19 8 20 10 17Z M14 6C20 2 22 9 21 15C20 19 16 20 14 17Z','M8 3C8 8 4 8 4 13C4 19 8 21 12 21C18 21 21 16 19 11C17 7 13 11 13 3','M8 20V17C4 15 3 12 3 9C3 4 7 2 12 2C18 2 21 6 21 11L18 14V19H14V22 M8 8H9 M14 8H15','M5 5L19 19 M3 7A3 3 0 1 1 7 3L9 5L5 9Z M15 19L19 15L21 17A3 3 0 1 1 17 21Z'];function drawModules(){let shelf=$('shelf');shelf.replaceChildren();let term=$('searchmodules').value.toLowerCase();Object.entries(names).forEach(([key,name],i)=>{if(!name.toLowerCase().includes(term))return;let subject=$('subjectfilter').value;if(subject!=='all'&&window.CATALOGO.modules.find(m=>m.id===key)?.subject!==subject)return;let b=document.createElement('button');b.className='module';const cover=document.createElement('div');
    cover.className='cover';
    cover.style.backgroundColor=palette[i%palette.length];
    const volume=document.createElement('small');
    volume.textContent='VOL. '+String(i+1).padStart(2,'0')+' ✦';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',paths[i%paths.length]);
    svg.append(path);
    const title=document.createElement('strong');
    title.textContent=name;
    const series=document.createElement('small');
    series.textContent='♡ COLEÇÃO DE ESTUDOS';
    cover.append(volume,svg,title,series);
    const count=document.createElement('span');
    count.textContent=bank.filter(q=>q.tema===key).length+' questões';
    b.append(cover,count);b.type='button';b.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();activeTheme=key;previous='simulado';begin(shuffle(bank.filter(q=>q.tema===key)),'simulado')});shelf.append(b)})} $('subjectfilter').add(new Option('Todas as disciplinas','all'));for(let s of window.CATALOGO.subjects)$('subjectfilter').add(new Option(s.title,s.id));$('subjectfilter').addEventListener('change',drawModules);$('searchmodules').addEventListener('input',drawModules);drawModules();
function shuffle(a){let b=[...a];for(let i=b.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b}
$('brandhome').addEventListener('click',()=>{if(!user)return;if(!$('quiz').classList.contains('hidden')&&!confirm('Sair do simulado em andamento?'))return;clearInterval(clock);home()});const notices=createNotices({db,root:$('notices'),openFriends:peer=>showFriends(null,peer)});
const friends=createFriends({db,root:$('friends'),notices});
const socialPhoto=createSocialPhoto({db,ui:$,getPhoto:()=>cache.foto||''});
const socialPhotoRulesUrl=new URL('/social/status/v3.json',app.options.databaseURL);
fetch(socialPhotoRulesUrl,{cache:'no-store',credentials:'omit'}).then(async response=>{
  if(response.ok && await response.json()===null)socialPhoto.enable();
}).catch(()=>{});
let discussionsEnabled=false;
const discussions=createDiscussions({db,auth,ui:$,themes:names,updateAuthName:async (account,displayName)=>{
  await updateProfile(account,{displayName});
  if(friendsEnabled&&!discussionsEnabled)await friends.updateName(account);
}});
const discussionsRulesUrl=new URL('/social/status/v2.json',app.options.databaseURL);
fetch(discussionsRulesUrl,{cache:'no-store',credentials:'omit'}).then(async response=>{
  if(!response.ok || await response.json()!==null)return;
  discussionsEnabled=true;
  $('nav-discussion').hidden=false;
  discussions.setEnabled();
}).catch(()=>{});
function showDiscussions(){if(user&&discussionsEnabled)view('discussion');}

let friendsReturn='home', friendsScroll=0, friendsEnabled=false;
const friendRulesUrl=new URL('/social/status/v1.json',app.options.databaseURL);
fetch(friendRulesUrl,{cache:'no-store',credentials:'omit'}).then(async response=>{
  if(!response.ok || await response.json()!==null)return;
  friendsEnabled=true;
  $('nav-friends').hidden=false;
  $('quiz-friends').hidden=type==='simulado';
  if(user)void friends.start(user);
}).catch(()=>{});

function showFriends(from=null,peer=null){
  if(!user||!friendsEnabled)return;
  if($('friends').classList.contains('hidden')){
    friendsReturn=from||($('quiz').classList.contains('hidden')?'home':'quiz');
    friendsScroll=window.scrollY;
    $('friends-back').textContent=friendsReturn==='quiz'?'← Voltar à questão':'← Início';
    view('friends',peer);
  }else friends.show(peer);
}
function returnFromFriends(){
  if(friendsReturn==='quiz'){view('quiz');window.scrollTo(0,friendsScroll);return}
  home();
}
Object.assign(window,{showFriends,returnFromFriends,showDiscussions});
function view(id,peer){['home','config','quiz','results','stats','profile','friends','discussion'].forEach(x=>$(x).classList.toggle('hidden',x!==id));window.scrollTo(0,0);if(id==='friends')friends.show(peer);else friends.hide();if(id==='discussion')discussions.show();else discussions.hide()}
function home(){clearInterval(clock);friendsReturn='home';view('home');refresh()}
function drawProgress(){let hs=load().historico||[];let sum=hs.reduce((s,h)=>s+h.acertos,0);let badges=[['♡','Primeiro plantão','Concluir uma sessão',hs.length>0],['✦','Pulso firme','Somar 10 acertos',sum>=10],['✧','Dose perfeita','100% em simulado de DVA',hs.some(h=>h.tema==='dva'&&h.modo==='simulado'&&h.percent===100)],['✚','Curativo mágico','Concluir revisão de erros',hs.some(h=>h.tema==='erros')],['☆','Plantão em dia','Estudar em 3 dias distintos',new Set(hs.map(h=>h.data.split(',')[0])).size>=3],['♕','Sobrevivi à final','90% no simulado geral',hs.some(h=>h.tema==='todos'&&h.modo==='simulado'&&h.percent>=90)]];$('stickers').replaceChildren();for(let [icon,name,desc,earned] of badges){let d=document.createElement('div');d.className='sticker'+(earned?'':' locked');const symbol=document.createElement('div');
    symbol.className='symbol';
    symbol.textContent=icon;
    const title=document.createElement('b');
    title.textContent=name;
    const description=document.createElement('small');
    description.textContent=desc;
    const status=document.createElement('div');
    const indicator=document.createElement('small');
    indicator.textContent=earned?'♡ Conquistado':'Ainda bloqueado';
    status.append(indicator);
    d.append(symbol,title,description,status);$('stickers').append(d)}function bar(parent,label,value){let row=document.createElement('div');row.className='chartrow';let name=document.createElement('span');name.textContent=label;let track=document.createElement('div');track.className='charttrack';let fill=document.createElement('span');fill.style.width=(value||0)+'%';track.append(fill);let num=document.createElement('span');num.textContent=value===null?'—':value+'%';row.append(name,track,num);parent.append(row)}let chart=$('themechart');chart.replaceChildren();let topics=Object.entries(names).map(([key,name])=>{let rows=hs.filter(h=>h.tema===key),total=rows.reduce((s,h)=>s+h.total,0);return {key,name,total,count:rows.length,value:total?Math.round(100*rows.reduce((s,h)=>s+h.acertos,0)/total):null}});let done=topics.filter(t=>t.total).length;let intro=document.createElement('p');intro.className='topicintro';intro.textContent=done+' de '+topics.length+' assuntos praticados · toque em um assunto para estudar';chart.append(intro);let filters=document.createElement('div');filters.className='topicfilters';let grid=document.createElement('div');grid.className='topicgrid';let selected='all';function paint(){grid.replaceChildren();let items=topics.filter(t=>selected==='all'||(selected==='review'&&t.value!==null&&t.value<80)||(selected==='new'&&t.value===null)).sort((a,b)=>(a.value??101)-(b.value??101));if(!items.length){let p=document.createElement('p');p.className='topicintro';p.textContent='Nenhum assunto nesta categoria.';grid.append(p)}for(let t of items){let card=document.createElement('button');card.className='topiccard';card.type='button';let status=t.value===null?'new':t.value>=80?'good':t.value>=60?'mid':'low';card.dataset.status=status;let ring=document.createElement('div');ring.className='topicring';ring.style.setProperty('--progress',(t.value||0)+'%');let score=document.createElement('span');score.textContent=t.value===null?'—':t.value+'%';ring.append(score);let info=document.createElement('div');info.className='topicinfo';let title=document.createElement('strong');title.textContent=t.name;let state=document.createElement('small');state.textContent=t.value===null?'Não iniciado':t.value>=80?'Bom desempenho':t.value>=60?'Reforce o conteúdo':'Prioridade de revisão';let detail=document.createElement('small');detail.className='topicdetail';detail.textContent=t.count?t.count+' sessões · '+t.total+' respostas':'Comece a praticar';info.append(title,state,detail);let arrow=document.createElement('span');arrow.className='topicarrow';arrow.textContent='›';card.append(ring,info,arrow);card.onclick=()=>{openConfig('estudo');$('theme').value=t.key};grid.append(card)}}for(let [key,label] of [['all','Todos'],['review','Revisar'],['new','Não iniciados']]){let b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed',String(key===selected));b.onclick=()=>{selected=key;for(let child of filters.children)child.setAttribute('aria-pressed',String(child===b));paint()};filters.append(b)}chart.append(filters,grid);paint();let recent=$('recentchart');recent.replaceChildren();hs.slice(0,10).reverse().forEach((h,i)=>bar(recent,'Sessão '+(i+1),h.percent));if(!hs.length)recent.textContent='Conclua uma sessão para acompanhar sua evolução.';}
function refresh(){drawProgress();let hs=load().historico||[];let total=hs.reduce((s,h)=>s+h.total,0);$('accuracy').textContent=total?Math.round(100*hs.reduce((s,h)=>s+h.acertos,0)/total)+'%':'—';$('answered').textContent=total;$('attempts').textContent=hs.length;$('count').textContent=bank.length+' questões disponíveis';$('mistakeCount').textContent=(load().erros||[]).length+' questões para revisar'}
function openConfig(mode){type=mode;previous=mode;$('configTitle').textContent=mode==='estudo'?'Escolha o que estudar':'Prepare seu simulado';$('configDesc').textContent=mode==='estudo'?'Questões por tema, com correção após cada resposta.':'Escolha um tema ou o simulado geral de 40 questões.';const sel=$('theme');sel.replaceChildren();const opts=[['todos','Todos os assuntos'],...Object.entries(names)];opts.forEach(([id,name])=>{let o=document.createElement('option');o.value=id;o.textContent=name;sel.append(o)});view('config')}
function startConfigured(){activeTheme=$('theme').value;let pool=activeTheme==='todos'?bank:bank.filter(q=>q.tema===activeTheme);begin(type==='simulado'&&activeTheme==='todos'?shuffle([...shuffle(pool.filter(q=>q.dificuldade==='avancada')),...shuffle(pool.filter(q=>q.dificuldade!=='avancada'))].slice(0,40)):shuffle(pool),type)}
function begin(pool,mode){if(!pool.length){alert('Ainda não há questões neste grupo.');return}type=mode;questions=pool.map(q=>({...q,order:shuffle(q.opcoes.map((_,i)=>i))}));idx=0;records=[];selected=null;start=Date.now();clearInterval(clock);clock=setInterval(()=>{$('timer').textContent='Tempo '+formatTime()},1000);view('quiz');render()}
function formatTime(){const t=Math.floor((Date.now()-start)/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function renderClinical(q){document.getElementById('clinicalvisual')?.remove();if(q.visual){const figure=window.createQuestionVisual(q.visual);figure.id='clinicalvisual';$('question').after(figure);return}let m=q.monitor||q.infusao;if(!m)return;let d=document.createElement('div');d.id='clinicalvisual';d.className=q.monitor?'clinicalmonitor':'clinicalpump';let label=document.createElement('small');label.textContent=q.monitor?'MONITOR · CASO FICTÍCIO':'BOMBA · PRESCRIÇÃO SIMULADA';d.append(label);let grid=document.createElement('div');grid.className='clinicalvalues';let labels={fc:'FC · bpm',pa:'PA · mmHg',spo2:'SpO₂ · %',fr:'FR · irpm',pam:'PAM · mmHg',pic:'PIC · mmHg',med:'Medicamento',peso:'Peso',solucao:'Diluição',dose:'Dose prescrita'};for(let [key,value] of Object.entries(m)){let cell=document.createElement('div');let l=document.createElement('small');l.textContent=labels[key];let v=document.createElement('strong');v.textContent=value;cell.append(l,v);grid.append(cell)}d.append(grid);$('question').after(d)}function render(){selected=null;let q=questions[idx];$('quiz-friends').hidden=!friendsEnabled||type==='simulado';$('qmode').textContent=type==='simulado'?'SIMULADO':'MODO ESTUDO';$('timer').textContent='Tempo '+formatTime();$('bar').style.width=(idx/questions.length*100)+'%';$('qnum').textContent='Questão '+(idx+1)+' de '+questions.length;$('qtopic').textContent=(q.topico||names[q.tema]||'')+(q.source?' • Adaptada de concurso':'');$('question').textContent=q.enunciado;renderClinical(q);$('feedback').classList.add('hidden');$('next').disabled=true;$('next').textContent=idx===questions.length-1?'Finalizar e ver resultado →':'Próxima questão →';const box=$('answers');box.replaceChildren();q.order.forEach((original,i)=>{let btn=document.createElement('button');btn.className='choice';btn.textContent=String.fromCharCode(65+i)+') '+q.opcoes[original];btn.onclick=()=>choose(original);box.append(btn)})}
function choose(answer){if(selected!==null)return;selected=answer;let q=questions[idx],good=answer===q.correta;records.push({q,answer,good});[...$('answers').children].forEach((btn,i)=>{let option=q.order[i];btn.disabled=true;btn.classList.toggle('correct',option===q.correta);btn.classList.toggle('wrong',option===answer&&!good)});$('next').disabled=false;{let fb=$('feedback');fb.classList.remove('hidden');fb.textContent=(good?'✓ Acertou! ':'✕ Não foi dessa vez. ')+ 'Resposta correta: '+String.fromCharCode(65+q.order.indexOf(q.correta))+') '+q.opcoes[q.correta]+' — '+q.explicacao;appendQuestionSource(fb,q)}}
function nextQuestion(){if(selected===null)return;if(idx+1<questions.length){idx++;render()}else finish()}
async function finish(){ if(!user)return;const revision=authRevision;$('next').disabled=true;clearInterval(clock);let data=load(),right=records.filter(r=>r.good).length,percent=Math.round(right/records.length*100);data.historico=[{data:new Date().toLocaleString('pt-BR'),modo:type,tema:activeTheme,total:records.length,acertos:right,percent,tempo:formatTime()},...(data.historico||[])].slice(0,60);let missed=new Set(data.erros||[]);records.forEach(r=>{let id=bank.indexOf(r.q);if(id<0)id=bank.findIndex(q=>q.enunciado===r.q.enunciado);if(id>=0){if(r.good)missed.delete(id);else missed.add(id)}});data.erros=[...missed];try{const uid=user.uid;await runTransaction(ref(db,'users/'+uid),old=>{let v=old||{};let errors=new Set(v.erros||[]);records.forEach(r=>{let i=bank.findIndex(q=>q.enunciado===r.q.enunciado);if(i>=0){if(r.good)errors.delete(i);else errors.add(i)}});return {...v,historico:[data.historico[0],...(v.historico||[])].slice(0,200),erros:[...errors]}}).then(r=>{if(revision===authRevision)cache=r.snapshot.val()});if(revision!==authRevision)return;if(type==='simulado'){let tempo=Math.max(1,Math.round((Date.now()-start)/1000));let apelido=(user.displayName||'Estudante').slice(0,40);await runTransaction(ref(db,'rankings/'+activeTheme+'/'+uid),old=>!old||percent>old.nota||(percent===old.nota&&tempo<old.tempo)?{apelido,nota:percent,tempo}:undefined)}}catch(e){if(revision===authRevision)alert('Não foi possível sincronizar todos os resultados. Confira a conexão.');}if(revision!==authRevision)return;$('resultTitle').textContent=type==='simulado'?'Resultado do simulado':'Sessão concluída';$('score').textContent=percent+'%';$('resultDetail').textContent=right+' acertos em '+records.length+' questões • '+formatTime();let review=$('review');review.replaceChildren();let wrong=type==='simulado'?records:records.filter(r=>!r.good);let heading=document.createElement('h3');heading.textContent=wrong.length?'Gabarito comentado ('+wrong.length+')':'Parabéns! Você acertou todas.';review.append(heading);wrong.forEach((r,i)=>{let div=document.createElement('div');div.className='history';let b=document.createElement('b');b.className='case-review-stem';b.textContent=(i+1)+'. '+r.q.enunciado;let p=document.createElement('p');p.className='small';p.textContent='Resposta correta: '+r.q.opcoes[r.q.correta]+'. '+r.q.explicacao;div.append(b);if(r.q.visual)div.append(window.createQuestionVisual(r.q.visual));div.append(p);appendQuestionSource(div,r.q);review.append(div)});view('results')}
function retry(){if(previous==='erros')startMistakes();else openConfig(previous)}
function startMistakes(){let ids=load().erros||[];let pool=ids.map(i=>bank[i]).filter(Boolean);if(!pool.length){alert('Você ainda não tem erros registrados. Comece pelo modo estudo!');return}previous='erros';activeTheme='erros';begin(shuffle(pool),'estudo')}
let rankMode = 'collective';
let rankRequest = 0;
function rankTab(mode) {
  rankMode = mode;
  $('collective').classList.toggle('hidden',mode !== 'collective');
  $('personal').classList.toggle('hidden',mode !== 'personal');
  $('tabcollective').setAttribute('aria-pressed',String(mode === 'collective'));
  $('tabpersonal').setAttribute('aria-pressed',String(mode === 'personal'));
}
function rankTime(seconds) {
  return Math.floor(seconds / 60) + 'm ' + String(seconds % 60).padStart(2,'0') + 's';
}
function rankStart() {
  const scope = $('ranktheme').value;
  openConfig('simulado');
  $('theme').value = scope === ALL_EXAMS ? 'todos' : scope;
}
function rankNode(tag, className, content) {
  const element = document.createElement(tag);
  element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
function rankEmpty(parent,message) {
  const panel = rankNode('div','rankempty');
  const button = rankNode('button','primary','Fazer simulado');
  button.onclick = rankStart;
  panel.append(rankNode('p','',message),button);
  parent.replaceChildren(panel);
}
function exerciseName(theme) {
  return theme === 'todos' ? 'Simulado geral' : names[theme];
}
function renderRankRows(lead,rows,overall,uid) {
  lead.append(rankNode('h3','',rows.length === 1 ? '1 estudante' : rows.length + ' estudantes'));
  if (!overall && rows.length >= 3) {
    const podium = rankNode('div','podium');
    for (const index of [1,0,2]) {
      const row = rows[index];
      const positionStyle = index === 0 ? ' first' : index === 2 ? ' third' : '';
      const card = rankNode('div','podiumcard' + positionStyle);
      card.append(rankNode('small','',row.place + 'º lugar'),
        rankNode('div','rankavatar',row.apelido.slice(0,1).toUpperCase()),
        rankNode('strong','',row.apelido + (row.uid === uid ? ' (você)' : '')),
        rankNode('b','',row.nota + '%'),rankNode('small','',rankTime(row.tempo)));
      podium.append(card);
    }
    lead.append(podium);
  }
  for (const row of rows) {
    const isMe = row.uid === uid;
    const line = rankNode('div','rankline' + (isMe ? ' me' : ''));
    const avatar = rankNode('div','rankavatar',row.apelido.slice(0,1).toUpperCase());
    avatar.setAttribute('aria-hidden','true');
    const identity = rankNode('div','');
    identity.append(rankNode('strong','',row.apelido + (isMe ? ' · Você' : '')));
    if (overall) identity.append(rankNode('small','',exerciseName(row.theme)));
    const score = rankNode('div','rankscore',row.nota + '%');
    if (!overall) score.append(rankNode('small','',rankTime(row.tempo)));
    line.append(rankNode('span','place',row.place + 'º'),avatar,identity,score);
    lead.append(line);
  }
}
async function showStats() {
  if (!user) return;
  drawProgress();
  view('stats');
  rankTab(rankMode);
  const request = ++rankRequest;
  const uid = user.uid;
  const select = $('ranktheme');
  const exams = [['todos','Simulado geral'],...Object.entries(names)];
  const scopes = [[ALL_EXAMS,'Todos os simulados'],...exams];
  if (!select.options.length) {
    for (const [id,title] of scopes) select.add(new Option(title,id));
  }
  const scope = select.value;
  const overall = scope === ALL_EXAMS;
  $('rank-description').textContent = overall
    ? 'Melhor nota de cada estudante entre todos os simulados. Notas iguais dividem a posição.'
    : 'Melhor nota de cada estudante neste simulado. Empates: menor tempo.';
  const chips = $('rankchips');
  chips.replaceChildren();
  for (const [id,title] of scopes) {
    const button = rankNode('button','',title);
    button.setAttribute('aria-pressed',String(id === scope));
    button.onclick = () => { select.value = id; showStats(); };
    chips.append(button);
  }
  const entries = (load().historico || []).filter(item =>
    item.modo === 'simulado' && (overall || item.tema === scope));
  const metrics = [
    ['Recorde',entries.length ? Math.max(...entries.map(item => item.percent)) + '%' : '—'],
    ['Tentativas',entries.length],
    ['Minha posição','—']
  ];
  const summary = $('ranksummary');
  summary.replaceChildren(...metrics.map(([label,value]) => {
    const metric = rankNode('div','metric');
    metric.append(rankNode('b','',value),rankNode('small','',label));
    return metric;
  }));
  const history = $('history');
  history.replaceChildren();
  if (!entries.length) {
    rankEmpty(history,'Você ainda não concluiu um simulado neste filtro.');
  } else {
    entries.sort((a,b) => b.percent - a.percent || String(a.tempo).localeCompare(String(b.tempo)));
    entries.forEach((item,index) => {
      const entry = rankNode('div','history');
      const exam = overall && exerciseName(item.tema) ? exerciseName(item.tema) + ' · ' : '';
      entry.append(rankNode('b','',(index+1) + 'º · ' + item.percent + '%'),
        rankNode('p','small muted',exam + item.acertos + '/' + item.total + ' acertos · ' + item.tempo + ' · ' + item.data));
      history.append(entry);
    });
  }

  const lead = $('leaderboard');
  lead.textContent = 'Carregando classificação…';
  const themes = overall ? exams.map(([key]) => key) : [scope];
  const results = await Promise.allSettled(themes.map(async theme => {
    const snapshot = await get(ref(db,'rankings/' + theme));
    return {theme,scores:snapshot.val()};
  }));
  if (request !== rankRequest || user?.uid !== uid) return;
  const loaded = results.filter(result => result.status === 'fulfilled');
  if (!loaded.length) {
    lead.textContent = 'Não foi possível carregar o ranking. Use Atualizar para tentar novamente.';
    return;
  }
  lead.replaceChildren();
  const incomplete = loaded.length !== themes.length;
  if (incomplete) lead.append(rankNode('p','small muted','Alguns simulados não foram carregados. Use Atualizar para ver a classificação completa.'));
  const rows = rankResults(loaded.map(result => result.value),overall);
  const mine = rows.find(row => row.uid === uid);
  if (mine && !incomplete) summary.children[2].querySelector('b').textContent = mine.place + 'º';
  if (rows.length) renderRankRows(lead,rows,overall,uid);
  else if (!incomplete) rankEmpty(lead,'Ainda não há resultados neste filtro.');
}
function confirmExit(){if(confirm('Encerrar esta tentativa sem salvar a nota?'))home()}
const TERMS_VERSION = '2026-12-12';

async function login(create) {
  const message = $('authmsg');
  const submit = $('authsubmit');
  if (submit.disabled) return;
  const email = $('email').value.trim();
  const password = $('password').value;
  const nickname = $('nickname').value.trim();
  if (create && (!nickname || !$('accept-terms').checked)) {
    message.textContent = 'Informe seu nome e aceite os Termos de uso para criar a conta.';
    return;
  }
  message.textContent = 'Aguarde…';
  submit.disabled = true;
  $('authswitch').disabled = true;
  try {
    if (create) {
      const {user: account} = await createUserWithEmailAndPassword(auth,email,password);
      const username = updateProfile(account,{displayName:nickname.slice(0,40)});
      const acceptance = update(ref(db,'users/' + account.uid),{
        termosAceitos: {versao: TERMS_VERSION, aceitoEm: serverTimestamp()}
      });
      const [nameResult,termsResult] = await Promise.allSettled([username,acceptance]);
      if (auth.currentUser?.uid === account.uid) {
        if (nameResult.status === 'fulfilled' && friendsEnabled) void friends.updateName(account);
        if (termsResult.status === 'rejected') {
          $('account-notice').textContent = 'A conta foi criada, mas o registro do aceite não sincronizou. Escreva para baseadmin@gmail.com se precisar de ajuda.';
          $('account-notice').hidden = false;
        } else if (nameResult.status === 'rejected') {
          $('account-notice').textContent = 'A conta foi criada. Você pode atualizar seu nome em Meu perfil.';
          $('account-notice').hidden = false;
        }
      }
    } else {
      await signInWithEmailAndPassword(auth,email,password);
    }
    $('password').value = '';
    message.textContent = '';
  } catch (error) {
    const labels = {
      'auth/invalid-credential':'E-mail ou senha inválidos.',
      'auth/email-already-in-use':'Esse e-mail já tem uma conta. Use Fazer login.',
      'auth/weak-password':'Escolha uma senha com pelo menos seis caracteres.',
      'auth/too-many-requests':'Muitas tentativas. Aguarde um pouco antes de tentar novamente.',
      'auth/network-request-failed':'Falha de conexão. Confira a rede e tente novamente.'
    };
    message.textContent = labels[error.code] || 'Não foi possível acessar a conta. Tente novamente.';
  } finally {
    submit.disabled = false;
    $('authswitch').disabled = false;
  }
}
async function logout(){await friends.stop();await signOut(auth)}
let registering=false;function switchAuth(){registering=!registering;$('namefield').classList.toggle('hidden',!registering);$('nickname').required=registering;
  $('signup-terms').hidden=!registering;$('accept-terms').required=registering;$('accept-terms').checked=false;$('authtitle').textContent=registering?'Crie sua conta ♡':'Bem-vinda de volta ♡';$('authsubmit').textContent=registering?'Cadastrar':'Entrar';$('authswitchtext').textContent=registering?'Já tem uma conta?':'Ainda não tem conta?';$('authswitch').textContent=registering?'Fazer login':'Criar conta';$('password').autocomplete=registering?'new-password':'current-password';$('authmsg').textContent=''}$('authswitch').onclick=switchAuth;$('authform').onsubmit=e=>{e.preventDefault();login(registering)};function showProfile(){if(!user)return;drawProgress();$('profilestickers').replaceChildren(...Array.from($('stickers').children).map(x=>x.cloneNode(true)));$('profilename').textContent=discussions.showProfile()||user.displayName||'Estudante';$('profileemail').textContent=user.email||'';let photo=cache.foto||'';$('avatar').classList.toggle('hidden',!photo);$('avatarfallback').classList.toggle('hidden',!!photo);if(photo)$('avatar').src=photo;else $('avatar').removeAttribute('src');socialPhoto.redraw();view('profile')} $('photofile').onchange=async()=>{let f=$('photofile').files[0];if(!f||!user)return;let uid=user.uid;try{if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10000000)throw Error('Escolha uma imagem JPG, PNG ou WebP de até 10 MB.');let img=await createImageBitmap(f);let c=document.createElement('canvas');let scale=Math.min(1,320/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();let foto=c.toDataURL('image/jpeg',.8);await update(ref(db,'users/'+uid),{foto});if(user?.uid===uid){
  cache.foto=foto;
  if(!$('profile').classList.contains('hidden')){
    $('avatar').src=foto;$('avatar').classList.remove('hidden');$('avatarfallback').classList.add('hidden');socialPhoto.redraw();
  }
  $('photostatus').textContent='Foto salva ♡';
  try{await socialPhoto.refreshShared(uid,foto)}catch{if(user?.uid===uid)$('photostatus').textContent='Foto do perfil salva. A foto compartilhada ainda não foi atualizada.'}
}}catch(e){if(user?.uid===uid)$('photostatus').textContent=e.message}finally{$('photofile').value=''}};Object.assign(window,{rankTab,showProfile,login,logout,home,openConfig,startConfigured,startMistakes,showStats,confirmExit,nextQuestion,retry});
let authRevision = 0;
onAuthStateChanged(auth,async account=>{
  const revision = ++authRevision;
  user = account;
  $('account-notice').hidden = true;
  discussions.setUser(account);
  socialPhoto.setUser(account);
  if (account && friendsEnabled) void friends.start(account);
  else if (!account) void friends.stop();
  clearInterval(clock);
  cache = {historico:[],erros:[]};
  $('authbox').classList.toggle('hidden',!!account);
  $('account').classList.toggle('hidden',!account);
  if (!account) {
    ['home','config','quiz','results','stats','profile','friends','discussion'].forEach(id=>$(id).classList.add('hidden'));
    for (const id of ['profilename','profileemail','history','review','leaderboard','ranksummary','recentchart','themechart']) {
      $(id).replaceChildren();
    }
    $('avatar').removeAttribute('src');
    questions = [];
    records = [];
    selected = null;
    return;
  }
  try {
    const snapshot = await get(ref(db,'users/' + account.uid));
    if (revision !== authRevision) return;
    cache = snapshot.val() || cache;
    home();
  } catch (error) {
    if (revision !== authRevision) return;
    $('authbox').classList.remove('hidden');
    $('authmsg').textContent = 'Não foi possível carregar seus dados. Confira a conexão e tente novamente.';
  }
});
refresh();

const pageActions = {
  'profile': showProfile,
  'study': ()=>openConfig('estudo'),
  'quiz': ()=>openConfig('simulado'),
  'mistakes': startMistakes,
  'ranking': showStats,
  'home': home,
  'friends': ()=>showFriends(),
  'discussion': showDiscussions,
  'start': startConfigured,
  'exit': confirmExit,
  'friends-from-quiz': ()=>showFriends('quiz'),
  'next': nextQuestion,
  'retry': retry,
  'rank-collective': ()=>rankTab('collective'),
  'rank-personal': ()=>rankTab('personal'),
  'back-from-friends': returnFromFriends,
  'logout': logout,
};
for (const button of document.querySelectorAll('button[data-action]')) {
  button.addEventListener('click',pageActions[button.dataset.action]);
}
$('ranktheme').addEventListener('change',showStats);

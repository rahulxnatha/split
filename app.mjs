import {reviews,adjustmentForm,history} from './reviews.mjs?v=interface-4';
import {enhanceChoices,closeChoices} from './choices.mjs?v=1';
import {rememberedGroups,rememberGroup,roomHeader,mountWorkspace,addHomeGroups,updateGroupLists} from './workspace.mjs?v=3';
import {id,toPaise,equal,calculate,create,apply} from './core.mjs';
import {API} from './config.mjs';
const root=document.querySelector('#app'),header=document.querySelector('body>header'),loadingMarkup=root.innerHTML,homeHeader=header.innerHTML;
const fromURL=()=>new URLSearchParams(location.hash.slice(1)).get('trip');
let room=fromURL();
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const cash=a=>money.format(a/100), e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}},set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let identity=room?get('split.identity.'+room):null,t=null,editing=null,busy=false,local=!API,viewing='all',dirty=false,adjusting=null;
let pane='expenses',composer=false,ui=null,routeVersion=0,readController=null,roomPoll=null,createMode=false;
const tripCache=new Map(),hydrated=new Set();
let refreshing=false;
const names=()=>Object.fromEntries(t.people.map(p=>[p.id,p.name])),who=(data,uid)=>e(data[uid]??'Unknown');
async function request(op,data,signal,targetRoom=room){
 if(local){
  if(op==='create'){const trip=create(data.name,data.owner),rid=id();set('split.local.'+rid,trip);return {trip,room:rid,me:trip.host,key:trip.host};}
  const current=get('split.local.'+targetRoom);if(!current)throw Error('This device does not have that demo trip. Shared trips need a connected backend.');
  if(op==='read')return {trip:current};
  const uid=apply(current,identity?.me,op,data);current.version++;set('split.local.'+room,current);return {trip:current,me:uid??identity.me,key:uid??identity.key};
 }
 const url=new URL(API);
 if(op==='read')url.searchParams.set('room',targetRoom);
 const result=await fetch(url,op==='read'?{cache:'no-store',signal}:{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({room,key:identity?.key,op,data:t?.policyVersion===2?{...data,policyVersion:2,expectedVersion:t.version}:data})});
 const out=await result.json();if(!result.ok||out.error)throw Error(out.error??'Split could not connect.');return out;
}
function flash(msg){const el=document.querySelector('#message');if(el)el.textContent=msg;}
const demo=()=>local?'<p class="alert">Device-only mode. This version is not connected to shared storage; another phone cannot join this trip.</p>':'';
const footer='<footer><span>Split calculates reimbursements. No money is transferred by this website.</span><button type="button" id="install-split">Install as app</button></footer>';
function snapshot(){
 return dirty?[...root.querySelectorAll('#bill input,#bill select,#adjustment input,#adjustment select,#join input')].map(el=>({name:el.name,id:el.id,value:el.value,checked:el.checked,type:el.type})):[];
}
function restore(fields){
 if(!fields.length)return;
 for(const el of root.querySelectorAll('#bill input,#bill select,#adjustment input,#adjustment select,#join input')){
   const saved=fields.find(x=>el.type==='checkbox'&&el.name==='covered'?x.name===el.name&&x.value===el.value:el.id?x.id===el.id:x.name===el.name);
   if(!saved)continue;
   if(el.type==='checkbox') el.checked=saved.checked; else el.value=saved.value;
 }
 const unequal=root.querySelector('#unequal');
 if(unequal)root.querySelectorAll('.sharebox input[inputmode]').forEach(x=>x.hidden=!unequal.checked);
}
function layout(){
 if(room&&!t) return;
 const old=ui?.flow, top=old?.scrollTop??0, bottom=old?old.scrollHeight-old.clientHeight-top<42:true;
 const fields=snapshot();
 closeChoices(root);render();restore(fields);
 root.removeAttribute('aria-busy');
 if(room){
  if(pane==='reviews'&&!t.proposals?.length)pane='expenses';
  const me=t.people.find(p=>p.id===identity?.me), balance=me?calculate(t).people.find(p=>p.id===me.id):null;
  const balanceText=balance?(balance.net<0?'You owe':balance.net>0?'You’re owed':'Your balance'):'';
  roomHeader(header,{room,title:t.title,me:me?.name,count:t.people.length});
  if(balance){
    const label=balanceText+' '+cash(Math.abs(balance.net));
    header.querySelector('.room-more')?.insertAdjacentHTML('beforebegin','<button type="button" class="room-balance-chip" data-pane="settlement" aria-label="'+e(label+'. Open settlements')+'"><span class="room-balance-label">'+e(balanceText)+'</span><strong class="room-balance-amount">'+e(cash(Math.abs(balance.net)))+'</strong></button>');
  }
  ui=mountWorkspace({root,room,active:pane,count:t.proposals?.length??0,member:me,balance:balance?cash(Math.abs(balance.net)):null,balanceText,balanceDetail:balance?'You paid '+cash(balance.paid)+' · Your share '+cash(balance.share):'',viewForm:composer,local,organizer:me?.id===t.host});
  ui.flow.scrollTop=pane==='expenses'&&bottom?ui.flow.scrollHeight:top;
 }else{header.classList.remove('room-header');header.innerHTML=homeHeader;addHomeGroups(root);ui=null;}
 enhanceChoices(root);
}
function render(){
 if(!room){root.innerHTML=demo()+'<section class="hero"><div><p class="eyebrow">For flatmates, friends &amp; trips</p><h1>Split the bills.<br><em>Skip the maths.</em></h1><p class="lead">Log shared expenses, split them evenly or by custom amounts, and see who owes what and why.</p></div><form class="panel stack" id="create"><h2>Create a group</h2><div><label class="label" for="tripname">Group name</label><input id="tripname" name="name" placeholder="Flatmates or Goa weekend" maxlength="80" required></div><div><label class="label" for="owner">Your display name</label><input id="owner" name="owner" placeholder="Rahul" maxlength="40" required></div><div><button class="primary">Create group</button></div><p id="message" class="error" role="status"></p></form><aside class="sample" aria-label="Example settlement"><p class="eyebrow">Example settlement</p><div class="bar"><strong>Vik pays Asha</strong><span class="money">₹500</span></div><small>Asha covered dinner. ₹500 was Vik’s agreed share.</small></aside></section>'+footer;return;}
 const n=names(), me=identity?.me, organizer=me===t.host;
 const {people,transfers}=calculate(t);
 const my=people.find(p=>p.id===me);
 const scope=viewing==='me'&&me?transfers.filter(p=>p.from===me||p.to===me):transfers;
 const policy=t.policyVersion===2, proposals=t.proposals??[], locked=Boolean(t.settlementStarted||t.payments.length), revised=proposals.some(p=>p.kind==='revision'||p.kind==='void');
 const b=editing?(proposals.find(p=>p.billId===editing)?.after??t.bills.find(x=>x.id===editing)):null;
 const custom=b&&JSON.stringify(b.shares)!==JSON.stringify(equal(b.amount,b.shares.map(s=>s.person)));
 const billRows=t.bills.map(x=>'<article class="line room-bubble '+(x.payer===me?'room-bubble-self':'')+'"><div class="bar"><h3 class="cardname">'+e(x.title)+'</h3><b>'+cash(x.amount)+'</b></div><p class="muted">'+who(n,x.payer)+(x.adjusts?' credited · ':' paid · ')+x.shares.length+' '+(x.shares.length===1?'person':'people')+(x.place?' · '+e(x.place):'')+(x.when?' · '+e(x.when):'')+'</p><details><summary>Split details</summary>'+x.shares.map(s=>'<div class="bar"><span>'+who(n,s.person)+'</span><span>'+cash(s.amount)+'</span></div>').join('')+'</details>'+(me&&(x.author===me||organizer)&&!(policy?locked:t.payments.length)?'<div class="actions"><button data-action="edit" data-id="'+x.id+'">Edit</button><button class="danger" data-action="remove-bill" data-id="'+x.id+'">'+(policy?'Propose removal':'Remove')+'</button></div>':'')+(policy&&locked&&me&&(organizer||x.payer===me||x.shares.some(s=>s.person===me))?'<button data-action="adjust" data-id="'+e(x.id)+'">Propose adjustment</button>':'')+'</article>').join('');
 root.innerHTML='<p id="message" class="error" role="status"></p>'+
 (!my?'<form id="join" class="panel" aria-describedby="join-copy"><h2>'+((policy||!t.payments.length)?'Join to add an expense':'Join the group')+'</h2><p class="lead" id="join-copy">'+((policy||!t.payments.length)?'You’re viewing an invite. Enter your name to add your own expenses.':'Enter the name your group knows you by.')+'</p><label class="label" for="joinname">Your name</label><input id="joinname" name="name" placeholder="e.g. Asha" autocomplete="nickname" enterkeyhint="go" maxlength="40" required><div class="actions"><button class="primary">'+((policy||!t.payments.length)?'Join &amp; add expense':'Join group')+'</button></div></form>':'')+
 (policy?reviews({trip:t,names:n,me,cash,e}):'')+adjustmentForm(t.bills.find(x=>x.id===adjusting),t.people,e)+
 '<div class="cols workspace"><section class="panel" id="expenses"><h2>Expenses <span class="chip">'+t.bills.length+'</span></h2>'+
 (my&&(policy||!t.payments.length)?'<form id="bill" class="stack" aria-labelledby="bill-title"><h2 id="bill-title">'+(b?'Edit expense':'Add an expense')+'</h2><div><label class="label" for="title">What was it for?</label><input id="title" name="title" required maxlength="80" value="'+e(b?.title)+'" placeholder="Dinner, hotel, taxi…"></div><div><label class="label" for="place">Where? <small>(optional)</small></label><input id="place" name="place" maxlength="80" value="'+e(b?.place)+'" placeholder="Restaurant or location"></div><div class="cols"><div><label class="label" for="amount">Amount (₹)</label><input id="amount" name="amount" placeholder="0.00" inputmode="decimal" required value="'+e(b?String(b.amount/100):'')+'"></div><div><label class="label" for="payer">Who paid?</label><select id="payer" name="payer">'+t.people.map(p=>'<option value="'+p.id+'" '+(p.id===(b?.payer??me)?'selected':'')+'>'+e(p.name)+'</option>').join('')+'</select></div></div><fieldset><legend>Who did it cover?</legend><label class="split-mode"><span class="mode-copy"><strong>Enter custom amounts</strong><small>Off: split evenly among the selected people.</small></span><input id="unequal" class="split-toggle" type="checkbox" role="switch" '+(custom?'checked':'')+'></label><div class="sharebox">'+t.people.map(p=>{const s=b?.shares.find(x=>x.person===p.id);return '<label><input type="checkbox" name="covered" value="'+p.id+'" '+(!b||s?'checked':'')+'><span>'+e(p.name)+'</span><input aria-label="Amount for '+e(p.name)+'" name="amount_'+p.id+'" inputmode="decimal" value="'+e(s?String(s.amount/100):'')+'" '+(!custom?'hidden':'')+'></label>';}).join('')+'</div></fieldset><div class="actions"><button class="primary">'+(policy?(b?'Propose update':'Submit expense'):(b?'Save expense':'Add expense'))+'</button>'+(b?'<button type="button" data-action="cancel">Cancel edit</button>':'')+'</div></form><hr>':my?'<p class="lead">Expenses are locked while settlements are recorded.</p>':'')+
 (billRows||'<div class="room-empty"><span class="room-empty-icon" aria-hidden="true">÷</span><h3>No expenses yet</h3><p class="lead">'+(my?'Add a bill to start splitting costs.':'Join this group to add an expense.')+'</p></div>')+'</section><section class="panel" id="settlement"><div class="bar"><h2>Settle up</h2>'+(my?'<select style="width:auto" aria-label="Show settlement suggestions" id="view"><option value="all">Everyone</option><option value="me" '+(viewing==='me'?'selected':'')+'>Just me</option></select>':'')+'</div>'+
 (policy&&proposals.length?'<p class="lead">'+(revised?'Resolve pending edits before recording a payment.':proposals.length+' pending '+(proposals.length===1?'expense is':'expenses are')+' excluded from this settlement ('+cash(proposals.reduce((sum,p)=>sum+(p.after?.amount??0),0))+' proposed).')+'</p>':'')+
 (!scope.length?'<p class="lead">'+(t.bills.length?'Nothing to pay in this view.':'Add expenses to see who pays whom.')+'</p>':scope.map(p=>{
 const a=people.find(x=>x.id===p.from),b=people.find(x=>x.id===p.to);return '<article class="line"><div class="bar"><h3>'+who(n,p.from)+' pays '+who(n,p.to)+'</h3><b class="money">'+cash(p.amount)+'</b></div><details class="reason"><summary>Why this payment?</summary><p>'+who(n,p.from)+' had '+cash(p.remainingBefore)+' left to pay at this step. '+who(n,p.to)+' had '+cash(p.recipientBefore)+' left to receive. This payment covers the smaller amount and may replace payments between other members.</p><p><strong>'+who(n,p.from)+':</strong> '+cash(a.share)+' share, '+cash(a.paid)+' paid toward expenses'+(a.sent||a.received?' (before settlement payments)':'')+'.<br><strong>'+who(n,p.to)+':</strong> '+cash(b.paid)+' paid toward expenses, '+cash(b.share)+' share'+(b.sent||b.received?' (before settlement payments)':'')+'.</p><p><small>The ledger below shows the original bills and shares.</small></p></details>'+(my&&!revised&&[p.from,p.to,t.host].includes(me)?'<button data-action="pay" data-from="'+p.from+'" data-to="'+p.to+'" data-amount="'+p.amount+'">Mark as paid externally</button>':'')+'</article>';}).join(''))+
 '<details class="line"><summary>Ledger by person</summary>'+people.map(a=>'<details class="line"><summary>'+e(a.name)+' · '+(a.net<0?'owes ':a.net>0?'gets ':'settled ')+cash(Math.abs(a.net))+'</summary><p>Expense payments '+cash(a.paid)+' · Expense share '+cash(a.share)+' · Settlements sent '+cash(a.sent)+' · received '+cash(a.received)+'</p>'+a.details.map(d=>'<div class="bar"><span>'+e(d.title)+'</span><span>'+cash(d.amount)+'</span></div>').join('')+'</details>').join('')+'</details>'+
 (t.payments.length?'<h3>Recorded payments</h3>'+t.payments.map(p=>'<div class="line bar"><span>'+who(n,p.from)+' paid '+who(n,p.to)+' '+cash(p.amount)+'</span>'+(my&&[p.author,t.host].includes(me)?'<button data-action="undo-pay" data-id="'+p.id+'">Undo</button>':'')+'</div>').join(''):'')+(policy?history(t,n,cash,e):'')+'</section></div>'+footer;
}
async function commit(op,data){if(busy)return;busy=true;try{const out=await request(op,data);if(op==='create'){set('split.identity.'+out.room,{key:out.key,me:out.me});tripCache.set(out.room,out.trip);rememberGroup(out.room,out.trip.title);await navigate(out.room,{force:true,seed:out.trip});return;}if(op==='join'&&!data?.keepIdentity){identity={me:out.me,key:out.key};set('split.identity.'+room,identity);}t=out.trip;tripCache.set(room,t);rememberGroup(room,t.title);editing=null;adjusting=null;dirty=false;const joined=op==='join'&&!data?.keepIdentity;composer=joined&&(t.policyVersion===2||!t.payments.length);if(op.startsWith('propose-')&&t.proposals?.length)pane='reviews';else if(op==='join')pane='expenses';layout();if(joined)root.querySelector(composer?'#title':'[data-flow]')?.focus({preventScroll:true});flash(op==='bill'?'Expense saved.':op==='pay'?'Payment recorded.':op.startsWith('propose-')?'Proposal saved.':op.startsWith('review-')?'Review saved.':'');}catch(error){flash(error.message);}finally{busy=false;}}
root.addEventListener('submit',ev=>{ev.preventDefault();const f=new FormData(ev.target);if(ev.target.id==='create')return commit('create',Object.fromEntries(f));if(ev.target.id==='join')return commit('join',{name:f.get('name')});if(ev.target.id==='adjustment'){try{const debit=f.get('debit'),credit=f.get('credit');if(debit===credit)throw Error('Choose two different people.');const amount=toPaise(f.get('amount'));return commit('propose-adjustment',{title:'Adjustment: '+t.bills.find(b=>b.id===adjusting).title,payer:credit,amount,shares:[{person:debit,amount}],adjusts:adjusting,reason:f.get('reason')});}catch(e){flash(e.message);}return;}if(ev.target.id==='bill'){try{const amount=toPaise(f.get('amount')),covered=f.getAll('covered');if(!covered.length)throw Error('Choose at least one person.');const shares=document.querySelector('#unequal').checked?covered.map(person=>({person,amount:toPaise(f.get('amount_'+person))})):equal(amount,covered);if(shares.reduce((a,x)=>a+x.amount,0)!==amount)throw Error('Custom shares must add up to '+cash(amount)+'.');commit(t.policyVersion===2?'propose-bill':'bill',{id:editing,billId:editing,proposalId:t.proposals?.find(p=>p.billId===editing)?.id,title:f.get('title'),place:f.get('place'),amount,payer:f.get('payer'),shares});}catch(e){flash(e.message);}}});
root.addEventListener('input',ev=>{if(ev.target.closest('#bill,#adjustment,#join'))dirty=true;});
root.addEventListener('change',ev=>{if(ev.target.id==='unequal')root.querySelectorAll('.sharebox input[inputmode]').forEach(x=>x.hidden=!ev.target.checked);if(ev.target.id==='view'){viewing=ev.target.value;layout();document.querySelector('#view')?.focus({preventScroll:true});}});
root.addEventListener('click',async ev=>{const jump=ev.target.closest('button[data-jump]');if(jump){const section=document.getElementById(jump.dataset.jump);if(section){section.tabIndex=-1;section.focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return;}const btn=ev.target.closest('button[data-action]');if(!btn)return;const {action,id:row,from,to,amount}=btn.dataset;if(action==='retry-load'){void navigate(room,{force:true,historyMode:'none'});return;}if(action==='copy'){root.querySelector('#room-menu')?.close();try{await navigator.clipboard.writeText(location.href);flash('Invite link copied.');}catch{flash('Copy the address from your browser to share it.');}}else if(action==='edit'){if(dirty&&!confirm('Discard your unsaved changes and edit this expense?'))return;dirty=false;editing=row;pane='expenses';composer=true;layout();document.querySelector('#title')?.focus();}else if(action==='cancel'){editing=null;adjusting=null;dirty=false;composer=false;layout();}else if(action==='adjust'){if(dirty&&!confirm('Discard your unsaved changes and start an adjustment?'))return;dirty=false;editing=null;adjusting=row;pane='expenses';composer=false;layout();(document.querySelector('#adjustment .choice-trigger')??document.querySelector('#adjustment select'))?.focus();}else if(action==='add-local'){const name=prompt('Display name for this trip');if(name)await commit('join',{name,keepIdentity:true});}else if(action==='confirm-share'){await commit('review-bill',{proposalId:row,decision:'confirmed'});}
 else if(action==='dispute-share'){const reason=prompt('Why are you disputing this share? (Optional; visible to the trip.)','');if(reason!==null)await commit('review-bill',{proposalId:row,decision:'disputed',reason});}
 else if(action==='review-batch'){const proposalIds=t.proposals.filter(p=>p.required.includes(identity.me)&&!p.decisions[identity.me]).slice(0,36).map(p=>p.id);if(proposalIds.length&&confirm('Confirm your shares on these '+proposalIds.length+' proposals?'))await commit('review-batch',{proposalIds});}
 else if(action==='cancel-proposal'){if(confirm('Withdraw this proposal? A previously confirmed bill stays unchanged.'))await commit(action,{proposalId:row});}
 else if(action==='pay'){const pending=Boolean(t.proposals?.length);if(confirm(pending?'Record this external payment? Pending or disputed expenses are not included.':'Record this payment? Only continue if it already happened outside Split.'))await commit(action,{from,to,amount:Number(amount),acknowledgePending:pending});}
 else if(action==='remove-bill'&&t.policyVersion===2){const p=t.proposals?.find(p=>p.billId===row);if(confirm('Ask the affected people to approve removing this expense?'))await commit('propose-void',{billId:row,proposalId:p?.id});}else if(action==='undo-pay'||action==='remove-bill'){if(confirm(action==='undo-pay'?'Undo the payment record?':'Remove this expense?'))await commit(action,{id:row});}});

async function hydrateLegacy(){
 const groups=rememberedGroups().filter(x=>!x.known&&!hydrated.has(x.id)&&x.id!==room).slice(0,10);
 await Promise.all(groups.map(async g=>{
  hydrated.add(g.id);
  try{const identity=get('split.identity.'+g.id),{trip}=await request('read',undefined,undefined,g.id);
   if(trip.people.some(p=>p.id===identity?.me)){rememberGroup(g.id,trip.title,false);if(g.id!==room&&!tripCache.has(g.id))tripCache.set(g.id,trip);}
  }catch{}
 }));
 if(groups.length)updateGroupLists(root,room);
}
function urlFor(group){
 const url=new URL(location.href);url.hash=group?'trip='+encodeURIComponent(group):'';return url;
}
function updateFromRead(next,group,touch){
 const identityStillValid=next.people.some(p=>p.id===identity?.me);
 if(!identityStillValid)identity=null;
 if(identityStillValid)rememberGroup(group,next.title,touch);
 t=next;tripCache.set(group,next);layout();
}
async function navigate(group,{force=false,seed=null,historyMode='push',newGroup=false}={}){
 if(!force&&group===room&&!(newGroup&&!group)){root.querySelector('#room-menu')?.close();return;}
 if(!force&&busy){flash('Wait for the current update to finish.');return;}
 if(!force&&dirty&&!confirm('Switch groups and discard unsaved changes?'))return;
 root.querySelector('#room-menu')?.close();
 clearInterval(roomPoll);readController?.abort();closeChoices(root);
 const version=++routeVersion;
 if(historyMode==='push'&&fromURL()!==group)window.history.pushState(null,'',urlFor(group));
 else if(historyMode==='replace')window.history.replaceState(null,'',urlFor(group));
 room=group;refreshing=false;identity=room?get('split.identity.'+room):null;
 t=null;ui=null;pane='expenses';composer=false;editing=null;adjusting=null;dirty=false;viewing='all';createMode=newGroup;
 document.body.classList.toggle('room-mode',Boolean(room));
 document.body.classList.toggle('room-create',!room&&createMode);
 if(!room){layout();if(newGroup){document.querySelector('#tripname')?.focus();}void hydrateLegacy();return;}
 const cached=seed??tripCache.get(room);
 if(cached)updateFromRead(cached,group,true);
 else{root.setAttribute('aria-busy','true');root.innerHTML=loadingMarkup;roomHeader(header,{room,loading:true});}
 const ctl=new AbortController();readController=ctl;
 const timeout=setTimeout(()=>ctl.abort(),16000);
 try{
  if(!seed){
   const next=(await request('read',undefined,ctl.signal,group)).trip;
   if(version!==routeVersion)return;
   if(!t||(!dirty&&(t.version!==next.version||t.policyVersion!==next.policyVersion)))updateFromRead(next,group,true);
  }
  void hydrateLegacy();
 }catch(err){
  if(version!==routeVersion)return;
  if(t){flash('Couldn’t refresh this group. The last loaded expenses are shown.');}
  else{
   root.removeAttribute('aria-busy');roomHeader(header,{room,title:null});
   root.innerHTML='<section class="panel load-error"><h2>Couldn’t open this group</h2><p class="lead" role="status">'+e(err.name==='AbortError'?'The connection took too long. Try again.':err.message)+'</p><div class="actions"><button class="primary" data-action="retry-load">Try again</button><button type="button" data-room="">Your groups</button></div></section>';
  }
 }finally{
  clearTimeout(timeout);
  if(version===routeVersion&&t&&!local)roomPoll=setInterval(async()=>{
   if(version!==routeVersion||busy||document.hidden||dirty||editing||adjusting||composer||root.querySelector('dialog[open]'))return;
   try{
    const next=(await request('read',undefined,undefined,group)).trip;
    if(version!==routeVersion||busy||dirty||editing||adjusting||composer||root.querySelector('dialog[open]'))return;
    if(next.version!==t.version||next.policyVersion!==t.policyVersion)updateFromRead(next,group,false);
   }catch{}
  },9000);
 }
}
async function refreshNow(){
 if(!room||!t||busy||refreshing)return;
 if(editing||adjusting){flash('Finish or cancel your edit before refreshing.');return;}
 const version=routeVersion, group=room, focus=document.activeElement?.dataset.shell==='refresh';
 const control=header.querySelector('[data-shell=refresh]');
 const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),12000);
 refreshing=true;control?.setAttribute('aria-busy','true');
 try{
  const next=(await request('read',undefined,ctl.signal,group)).trip;
  if(version!==routeVersion||busy||editing||adjusting)return;
  updateFromRead(next,group,false);flash('Group up to date.');
  if(focus)header.querySelector('[data-shell=refresh]')?.focus({preventScroll:true});
 }catch{
  if(version===routeVersion)flash('Couldn’t refresh. Try again.');
 }finally{
  clearTimeout(timeout);
  if(version===routeVersion){refreshing=false;control?.removeAttribute('aria-busy');}
 }
}
function switchPane(next){
 if(!ui||pane===next)return;
 pane=next;closeChoices(root);ui.sync(pane,composer);
 ui.flow.scrollTop=pane==='expenses'?ui.flow.scrollHeight:0;
}
document.addEventListener('click',event=>{
 const g=event.target.closest('button[data-room]');
 if(g){void navigate(g.dataset.room||null,{newGroup:!g.dataset.room});return;}
 const pb=event.target.closest('button[data-pane]');
 if(pb){switchPane(pb.dataset.pane);if(pb.hidden)ui?.flow.focus({preventScroll:true});return;}
 const action=event.target.closest('button[data-shell]')?.dataset.shell;
 if(action==='refresh'){void refreshNow();return;}
 const menu=root.querySelector('#room-menu');
 if(action==='menu'&&menu&&!menu.open){menu.showModal();return;}
 if(action==='close'&&menu?.open){menu.close();return;}
 if(action==='compose'){
  if(composer&&pane==='expenses'){composer=false;closeChoices(root);ui?.sync(pane,composer);return;}
  composer=true;switchPane('expenses');ui?.sync(pane,composer);root.querySelector('#title')?.focus({preventScroll:true});
 }
});
function onAddress(){
 const next=fromURL();if(next===room)return;
 if(busy||(dirty&&!confirm('Switch groups and discard unsaved changes?'))){window.history.replaceState(null,'',urlFor(room));return;}
 void navigate(next,{force:true,historyMode:'none'});
}
window.addEventListener('popstate',onAddress);
window.addEventListener('hashchange',onAddress);
window.addEventListener('storage',event=>{if(event.key==='split.saved-groups.v1'||event.key?.startsWith('split.identity.'))updateGroupLists(root,room);});
await navigate(room,{force:true,historyMode:'none'});

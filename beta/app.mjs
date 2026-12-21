import {reviews,adjustmentForm,history} from './reviews.mjs?v=interface-4';
import {enhanceChoices,closeChoices} from './choices.mjs?v=1';
import {rememberedGroups,rememberGroup,addHomeGroups,updateGroupLists} from './workspace.mjs?v=3';
import {id,toPaise,equal,calculate,create,apply} from './core.mjs';
import {API} from './config.mjs';
import {cleanInviteUrl,getTicket,ticketMarkup,memberDialog} from './roster.mjs';
const root=document.querySelector('#app'),loadingMarkup=root.innerHTML;
const fromURL=()=>new URLSearchParams(location.hash.slice(1)).get('trip');
let room=fromURL();
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const cash=a=>money.format(a/100), e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}},set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let identity=room?get('split.beta.identity.'+room):null,t=null,editing=null,busy=false,local=!API,viewing='all',dirty=false,adjusting=null;
let routeVersion=0,readController=null,roomPoll=null;
const tripCache=new Map(),hydrated=new Set();
let refreshing=false,readyBeta=null,rosterOpen=false,ticket=getTicket(),ticketError='',rosterStatus='';
let rosterLinks={};
async function betaEndpoint(){
 if(!readyBeta){const probe=new URL(API);probe.search='';probe.hash='';
  readyBeta=fetch(probe,{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(async r=>{const data=await r.json();if(!r.ok||data.environment!=='beta'||data.rosterVersion!==2||!data.ready)throw Error('This endpoint is not an initialized Split beta server. Stable Split will not be used.');return new URL(probe);}).catch(err=>{readyBeta=null;throw err;});
 }
 return new URL(await readyBeta);
}
function checkLocalSave(){
 const k='split.beta.storage-check';try{localStorage.setItem(k,'1');localStorage.removeItem(k);}catch{throw Error('This browser cannot save your Split identity. Open the link in a regular browser tab.');}
}
function demoRoster(t,op,data){
 if(!['add-member','rename-member'].includes(op))return false;
 if(!identity?.me||!t.people.some(p=>p.id===identity.me))throw Error('Join before editing the roster.');
 const name=String(data?.name??'').trim();
 if(!name||name.length>40)throw Error('Use a name of 1–40 characters.');
 const excluding=op==='rename-member'?identity.me:null;
 if(t.people.some(p=>p.id!==excluding&&p.name.toLowerCase()===name.toLowerCase()))throw Error('That name is already used in this group.');
 if(op==='add-member'){
  if(t.host!==identity.me)throw Error('Only the group admin can add members.');
  if(t.people.length>=36)throw Error('This group has reached 36 people.');
  t.people.push({id:id(),name,invited:true});
 }else{t.people.find(p=>p.id===identity.me).name=name;}
 return true;
}
const names=()=>Object.fromEntries(t.people.map(p=>[p.id,p.name])),who=(data,uid)=>e(data[uid]??'Unknown');
async function request(op,data,signal,targetRoom=room){
 if(local){
  if(op==='create'){const trip={...create(data.name,data.owner),rosterVersion:2,environment:'beta'},rid=id();set('split.beta.local.'+rid,trip);return {trip,room:rid,me:trip.host,key:trip.host};}
  const current=get('split.beta.local.'+targetRoom);if(!current)throw Error('This device does not have that demo trip. Shared trips need a connected backend.');
  if(op==='read')return {trip:current};
  if(demoRoster(current,op,data)){current.version++;set('split.beta.local.'+room,current);return {trip:current,me:identity.me,key:identity.key};}
  const uid=apply(current,identity?.me,op,data);current.version++;set('split.beta.local.'+room,current);return {trip:current,me:uid??identity.me,key:uid??identity.key};
 }
 const url=await betaEndpoint();
 if(op==='read')url.searchParams.set('room',targetRoom);
 const result=await fetch(url,op==='read'?{cache:'no-store',signal}:{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({room,key:identity?.key,op,data:t?.policyVersion===2?{...data,policyVersion:2,expectedVersion:t.version}:data})});
 const out=await result.json();if(!result.ok||out.error)throw Error(out.error??'Split could not connect.');return out;
}
function flash(msg){const el=document.querySelector('#message');if(el)el.textContent=msg;}
const demo=()=>local?'<p class="alert">Beta demo · This browser only. Connect a separate beta backend to use personal invites and device links.</p>':'<p class="beta-banner">Split beta · Separate from live Split</p>';
const footer='<footer><span>Split calculates reimbursements. No money is transferred by this website.</span><a href="../">Open live Split</a></footer>';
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
 if(room&&!t)return;
 const fields=snapshot(), menuOpen=Boolean(root.querySelector('.dashboard-menu[open]'));
 closeChoices(root);render();restore(fields);root.removeAttribute('aria-busy');
 if(room){
   updateGroupLists(root,room);
   const menu=root.querySelector('.dashboard-menu');if(menu&&menuOpen)menu.open=true;
 }else{addHomeGroups(root);}
 enhanceChoices(root);
 syncRosterDialog();
}
function render(){
 if(!room){root.innerHTML=demo()+'<section class="hero"><div><p class="eyebrow">For flatmates, friends &amp; trips</p><h1>Split the bills.<br><em>Skip the maths.</em></h1><p class="lead">Log shared expenses, split them evenly or by custom amounts, and see who owes what and why.</p></div><form class="panel stack" id="create"><h2>Create a group</h2><div><label class="label" for="tripname">Group name</label><input id="tripname" name="name" placeholder="Flatmates or Goa weekend" maxlength="80" required></div><div><label class="label" for="owner">Your display name</label><input id="owner" name="owner" placeholder="Rahul" maxlength="40" required></div><div><button class="primary">Create group</button></div><p id="message" class="error" role="status"></p></form><aside class="sample" aria-label="Example settlement"><p class="eyebrow">Example settlement</p><div class="bar"><strong>Vik pays Asha</strong><span class="money">₹500</span></div><small>Asha covered dinner. ₹500 was Vik’s agreed share.</small></aside></section>'+footer;return;}
 if(ticket){root.innerHTML=demo()+'<section class="panel"><p class="eyebrow">Split beta</p><h1>'+e(t.title)+'</h1></section>'+ticketMarkup({ticket,t:local?{...t,rosterVersion:0}:t,identity,linkError:ticketError})+footer;return;}
 const n=names(), me=identity?.me, organizer=me===t.host;
 const {people,transfers}=calculate(t);
 const my=people.find(p=>p.id===me);
 const scope=viewing==='me'&&me?transfers.filter(p=>p.from===me||p.to===me):transfers;
 const policy=t.policyVersion===2, proposals=t.proposals??[], locked=Boolean(t.settlementStarted||t.payments.length), revised=proposals.some(p=>p.kind==='revision'||p.kind==='void');
 const b=editing?(proposals.find(p=>p.billId===editing)?.after??t.bills.find(x=>x.id===editing)):null;
 const custom=b&&JSON.stringify(b.shares)!==JSON.stringify(equal(b.amount,b.shares.map(s=>s.person)));
 const billRows=t.bills.slice().reverse().map(x=>'<article class="line"><div class="bar"><h3 class="cardname">'+e(x.title)+'</h3><b>'+cash(x.amount)+'</b></div><p class="muted">'+who(n,x.payer)+(x.adjusts?' credited · ':' paid · ')+x.shares.length+' '+(x.shares.length===1?'person':'people')+(x.place?' · '+e(x.place):'')+'</p><details><summary>Split details</summary>'+x.shares.map(s=>'<div class="bar"><span>'+who(n,s.person)+'</span><span>'+cash(s.amount)+'</span></div>').join('')+'</details>'+(me&&(x.author===me||organizer)&&!(policy?locked:t.payments.length)?'<div class="actions"><button data-action="edit" data-id="'+x.id+'">Edit</button><button class="danger" data-action="remove-bill" data-id="'+x.id+'">'+(policy?'Propose removal':'Remove')+'</button></div>':'')+(policy&&locked&&me&&(organizer||x.payer===me||x.shares.some(s=>s.person===me))?'<button data-action="adjust" data-id="'+e(x.id)+'">Propose adjustment</button>':'')+'</article>').join('');
 root.innerHTML=demo()+'<section class="group-head"><div class="bar"><p class="eyebrow">Group expenses</p><button type="button" class="button-link" data-room=""><span aria-hidden="true">+</span>&nbsp; New group</button></div><h1>'+e(t.title)+'</h1><div class="member">'+t.people.map(p=>'<span class="chip">'+e(p.name)+(me===p.id?' · You':'')+(p.id===t.host?' · Admin':p.invited?' · Not joined':'')+'</span>').join('')+'</div><div class="actions">'+(local&&organizer?'<button data-action="add-local">Add person to demo</button>':'')+(!local?'<button data-action="copy">Copy invite link</button><a class="button-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text='+encodeURIComponent('Join our Split beta group: '+cleanInviteUrl(room))+'">Share on WhatsApp</a>':'')+(t.rosterVersion===2&&my?'<button type="button" data-roster="open">Manage members</button>':'')+'<details class="dashboard-menu"><summary class="button-link">Group options</summary><div class="dashboard-pop"><button type="button" data-shell="refresh">Refresh group</button><small>Groups on this browser</small><div class="room-list" data-group-list></div></div></details>'+'</div>'+(!local?'<small>Anyone with the link can view and join. Share it only with your group.</small>':'')+'<p id="message" class="error" role="status"></p></section>'+
 (!my?'<form id="join" class="panel" aria-describedby="join-copy"><h2>'+((policy||!t.payments.length)?'Join to add an expense':'Join the group')+'</h2><p class="lead" id="join-copy">'+((policy||!t.payments.length)?'You’re viewing an invite. Enter your name to add your own expenses.':'Enter the name your group knows you by.')+'</p><label class="label" for="joinname">Your name</label><input id="joinname" name="name" placeholder="e.g. Asha" autocomplete="nickname" enterkeyhint="go" maxlength="40" required><div class="actions"><button class="primary">'+((policy||!t.payments.length)?'Join &amp; add expense':'Join group')+'</button></div></form>':'')+
 (my?'<section class="panel balance"><div class="bar"><div><p class="eyebrow">Your balance</p><h2>'+(my.net<0?'You owe':my.net>0?'You’re owed':'You’re square')+'</h2></div><b class="money">'+cash(Math.abs(my.net))+'</b></div><p class="muted">Paid '+cash(my.paid)+' · Your share '+cash(my.share)+(my.sent||my.received?' · Settlement payments applied':'')+'</p></section>':'')+
 (my?'<nav class="actions section-jumps" aria-label="Group sections"><button type="button" data-jump="expenses">Expenses</button>'+(policy&&proposals.length?'<button type="button" data-jump="reviews">Review expenses</button>':'')+'<button type="button" data-jump="settlement">Settle up</button></nav>':'')+(policy?reviews({trip:t,names:n,me,cash,e}):'')+adjustmentForm(t.bills.find(x=>x.id===adjusting),t.people,e)+
 '<div class="cols workspace"><section class="panel" id="expenses"><h2>Expenses <span class="chip">'+t.bills.length+'</span></h2>'+
 (my&&(policy||!t.payments.length)?'<form id="bill" class="stack"><div><label class="label" for="title">What was it for?</label><input id="title" name="title" required maxlength="80" value="'+e(b?.title)+'" placeholder="Dinner, hotel, taxi…"></div><div><label class="label" for="place">Where? <small>(optional)</small></label><input id="place" name="place" maxlength="80" value="'+e(b?.place)+'" placeholder="Restaurant or location"></div><div class="cols"><div><label class="label" for="amount">Amount (₹)</label><input id="amount" name="amount" placeholder="0.00" inputmode="decimal" required value="'+e(b?String(b.amount/100):'')+'"></div><div><label class="label" for="payer">Who paid?</label><select id="payer" name="payer">'+t.people.map(p=>'<option value="'+p.id+'" '+(p.id===(b?.payer??me)?'selected':'')+'>'+e(p.name)+'</option>').join('')+'</select></div></div><fieldset><legend>Who did it cover?</legend><label class="split-mode"><span class="mode-copy"><strong>Enter custom amounts</strong><small>Off: split evenly among the selected people.</small></span><input id="unequal" class="split-toggle" type="checkbox" role="switch" '+(custom?'checked':'')+'></label><div class="sharebox">'+t.people.map(p=>{const s=b?.shares.find(x=>x.person===p.id);return '<label><input type="checkbox" name="covered" value="'+p.id+'" '+(!b||s?'checked':'')+'><span>'+e(p.name)+'</span><input aria-label="Amount for '+e(p.name)+'" name="amount_'+p.id+'" inputmode="decimal" value="'+e(s?String(s.amount/100):'')+'" '+(!custom?'hidden':'')+'></label>';}).join('')+'</div></fieldset><div class="actions"><button class="primary">'+(policy?(b?'Propose update':'Submit expense'):(b?'Save expense':'Add expense'))+'</button>'+(b?'<button type="button" data-action="cancel">Cancel edit</button>':'')+'</div></form><hr>':my?'<p class="lead">Expenses are locked while settlements are recorded.</p>':'')+
 (billRows||'<p class="lead">No expenses yet.</p>')+'</section><section class="panel" id="settlement"><div class="bar"><h2>Settle up</h2>'+(my?'<select style="width:auto" aria-label="Show settlement suggestions" id="view"><option value="all">Everyone</option><option value="me" '+(viewing==='me'?'selected':'')+'>Just me</option></select>':'')+'</div>'+
 (policy&&proposals.length?'<p class="lead">'+(revised?'Resolve pending edits before recording a payment.':proposals.length+' pending '+(proposals.length===1?'expense is':'expenses are')+' excluded from this settlement ('+cash(proposals.reduce((sum,p)=>sum+(p.after?.amount??0),0))+' proposed).')+'</p>':'')+
 (!scope.length?'<p class="lead">'+(t.bills.length?'Nothing to pay in this view.':'Add expenses to see who pays whom.')+'</p>':scope.map(p=>{
 const a=people.find(x=>x.id===p.from),b=people.find(x=>x.id===p.to);return '<article class="line"><div class="bar"><h3>'+who(n,p.from)+' pays '+who(n,p.to)+'</h3><b class="money">'+cash(p.amount)+'</b></div><details class="reason"><summary>Why this payment?</summary><p>'+who(n,p.from)+' had '+cash(p.remainingBefore)+' left to pay at this step. '+who(n,p.to)+' had '+cash(p.recipientBefore)+' left to receive. This payment covers the smaller amount and may replace payments between other members.</p><p><strong>'+who(n,p.from)+':</strong> '+cash(a.share)+' share, '+cash(a.paid)+' paid toward expenses'+(a.sent||a.received?' (before settlement payments)':'')+'.<br><strong>'+who(n,p.to)+':</strong> '+cash(b.paid)+' paid toward expenses, '+cash(b.share)+' share'+(b.sent||b.received?' (before settlement payments)':'')+'.</p><p><small>The ledger below shows the original bills and shares.</small></p></details>'+(my&&!revised&&[p.from,p.to,t.host].includes(me)?'<button data-action="pay" data-from="'+p.from+'" data-to="'+p.to+'" data-amount="'+p.amount+'">Mark as paid externally</button>':'')+'</article>';}).join(''))+
 '<details class="line"><summary>Ledger by person</summary>'+people.map(a=>'<details class="line"><summary>'+e(a.name)+' · '+(a.net<0?'owes ':a.net>0?'gets ':'settled ')+cash(Math.abs(a.net))+'</summary><p>Expense payments '+cash(a.paid)+' · Expense share '+cash(a.share)+' · Settlements sent '+cash(a.sent)+' · received '+cash(a.received)+'</p>'+a.details.map(d=>'<div class="bar"><span>'+e(d.title)+'</span><span>'+cash(d.amount)+'</span></div>').join('')+'</details>').join('')+'</details>'+
 (t.payments.length?'<h3>Recorded payments</h3>'+t.payments.map(p=>'<div class="line bar"><span>'+who(n,p.from)+' paid '+who(n,p.to)+' '+cash(p.amount)+'</span>'+(my&&[p.author,t.host].includes(me)?'<button data-action="undo-pay" data-id="'+p.id+'">Undo</button>':'')+'</div>').join(''):'')+(policy?history(t,n,cash,e):'')+'</section></div>'+footer+memberDialog({t,identity,links:rosterLinks,status:rosterStatus,local});
}
async function commit(op,data){if(busy)return;busy=true;try{const out=await request(op,data);if(op==='create'){set('split.beta.identity.'+out.room,{key:out.key,me:out.me});tripCache.set(out.room,out.trip);rememberGroup(out.room,out.trip.title);await navigate(out.room,{force:true,seed:out.trip});return;}if(op==='join'&&!data?.keepIdentity){identity={me:out.me,key:out.key};set('split.beta.identity.'+room,identity);}t=out.trip;tripCache.set(room,t);rememberGroup(room,t.title);editing=null;adjusting=null;dirty=false;const joined=op==='join'&&!data?.keepIdentity;layout();if(joined){root.querySelector('#title')?.focus();}flash(op==='bill'?'Expense saved.':op==='pay'?'Payment recorded.':op.startsWith('propose-')?'Proposal saved.':op.startsWith('review-')?'Review saved.':'');}catch(error){flash(error.message);}finally{busy=false;}}
root.addEventListener('submit',ev=>{ev.preventDefault();const f=new FormData(ev.target);if(ev.target.id==='roster-add')return rosterAction('add-member',{name:f.get('name')});if(ev.target.id==='roster-name')return rosterAction('rename-member',{name:f.get('name')});if(ev.target.id==='create')return commit('create',Object.fromEntries(f));if(ev.target.id==='join')return commit('join',{name:f.get('name')});if(ev.target.id==='adjustment'){try{const debit=f.get('debit'),credit=f.get('credit');if(debit===credit)throw Error('Choose two different people.');const amount=toPaise(f.get('amount'));return commit('propose-adjustment',{title:'Adjustment: '+t.bills.find(b=>b.id===adjusting).title,payer:credit,amount,shares:[{person:debit,amount}],adjusts:adjusting,reason:f.get('reason')});}catch(e){flash(e.message);}return;}if(ev.target.id==='bill'){try{const amount=toPaise(f.get('amount')),covered=f.getAll('covered');if(!covered.length)throw Error('Choose at least one person.');const shares=document.querySelector('#unequal').checked?covered.map(person=>({person,amount:toPaise(f.get('amount_'+person))})):equal(amount,covered);if(shares.reduce((a,x)=>a+x.amount,0)!==amount)throw Error('Custom shares must add up to '+cash(amount)+'.');commit(t.policyVersion===2?'propose-bill':'bill',{id:editing,billId:editing,proposalId:t.proposals?.find(p=>p.billId===editing)?.id,title:f.get('title'),place:f.get('place'),amount,payer:f.get('payer'),shares});}catch(e){flash(e.message);}}});
root.addEventListener('input',ev=>{if(ev.target.closest('#bill,#adjustment,#join'))dirty=true;});
root.addEventListener('change',ev=>{if(ev.target.id==='unequal')root.querySelectorAll('.sharebox input[inputmode]').forEach(x=>x.hidden=!ev.target.checked);if(ev.target.id==='view'){viewing=ev.target.value;const old=root.querySelector('#settlement')?.getBoundingClientRect().top??0;layout();window.scrollBy(0,(root.querySelector('#settlement')?.getBoundingClientRect().top??0)-old);document.querySelector('#view')?.focus({preventScroll:true});}});
root.addEventListener('click',async ev=>{const jump=ev.target.closest('button[data-jump]');if(jump){const section=document.getElementById(jump.dataset.jump);if(section){section.tabIndex=-1;section.focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return;}const btn=ev.target.closest('button[data-action]');if(!btn)return;const {action,id:row,from,to,amount}=btn.dataset;if(action==='retry-load'){void navigate(room,{force:true,historyMode:'none'});return;}if(action==='copy'){root.querySelector('.dashboard-menu[open]')?.removeAttribute('open');try{await navigator.clipboard.writeText(cleanInviteUrl(room));flash('Invite link copied.');}catch{flash('Copy the address from your browser to share it.');}}else if(action==='edit'){if(dirty&&!confirm('Discard your unsaved changes and edit this expense?'))return;dirty=false;editing=row;layout();document.querySelector('#title')?.focus();}else if(action==='cancel'){editing=null;adjusting=null;dirty=false;layout();}else if(action==='adjust'){if(dirty&&!confirm('Discard your unsaved changes and start an adjustment?'))return;dirty=false;editing=null;adjusting=row;layout();(document.querySelector('#adjustment .choice-trigger')??document.querySelector('#adjustment select'))?.focus();}else if(action==='add-local'){const name=prompt('Display name for this trip');if(name)await commit('join',{name,keepIdentity:true});}else if(action==='confirm-share'){await commit('review-bill',{proposalId:row,decision:'confirmed'});}
 else if(action==='dispute-share'){const reason=prompt('Why are you disputing this share? (Optional; visible to the trip.)','');if(reason!==null)await commit('review-bill',{proposalId:row,decision:'disputed',reason});}
 else if(action==='review-batch'){const proposalIds=t.proposals.filter(p=>p.required.includes(identity.me)&&!p.decisions[identity.me]).slice(0,36).map(p=>p.id);if(proposalIds.length&&confirm('Confirm your shares on these '+proposalIds.length+' proposals?'))await commit('review-batch',{proposalIds});}
 else if(action==='cancel-proposal'){if(confirm('Withdraw this proposal? A previously confirmed bill stays unchanged.'))await commit(action,{proposalId:row});}
 else if(action==='pay'){const pending=Boolean(t.proposals?.length);if(confirm(pending?'Record this external payment? Pending or disputed expenses are not included.':'Record this payment? Only continue if it already happened outside Split.'))await commit(action,{from,to,amount:Number(amount),acknowledgePending:pending});}
 else if(action==='remove-bill'&&t.policyVersion===2){const p=t.proposals?.find(p=>p.billId===row);if(confirm('Ask the affected people to approve removing this expense?'))await commit('propose-void',{billId:row,proposalId:p?.id});}else if(action==='undo-pay'||action==='remove-bill'){if(confirm(action==='undo-pay'?'Undo the payment record?':'Remove this expense?'))await commit(action,{id:row});}});

async function hydrateLegacy(){
 const groups=rememberedGroups().filter(x=>!x.known&&!hydrated.has(x.id)&&x.id!==room).slice(0,10);
 await Promise.all(groups.map(async g=>{
  hydrated.add(g.id);
  try{const identity=get('split.beta.identity.'+g.id),{trip}=await request('read',undefined,undefined,g.id);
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
 if(!force&&group===room&&!(newGroup&&!group)){root.querySelector('.dashboard-menu[open]')?.removeAttribute('open');return;}
 if(!force&&busy){flash('Wait for the current update to finish.');return;}
 if(!force&&dirty&&!confirm('Switch groups and discard unsaved changes?'))return;
 root.querySelector('.dashboard-menu[open]')?.removeAttribute('open');
 clearInterval(roomPoll);readController?.abort();closeChoices(root);
 const version=++routeVersion;
 if(historyMode==='push'&&fromURL()!==group)window.history.pushState(null,'',urlFor(group));
 else if(historyMode==='replace')window.history.replaceState(null,'',urlFor(group));
 room=group;refreshing=false;ticket=historyMode==='none'?getTicket():null;ticketError='';rosterOpen=false;rosterStatus='';rosterLinks={};identity=room?get('split.beta.identity.'+room):null;
 t=null;editing=null;adjusting=null;dirty=false;viewing='all';
 if(!room){layout();if(newGroup){document.querySelector('#tripname')?.focus();}void hydrateLegacy();return;}
 const cached=seed??tripCache.get(room);
 if(cached)updateFromRead(cached,group,true);
 else{root.setAttribute('aria-busy','true');root.innerHTML=loadingMarkup;}
 const ctl=new AbortController();readController=ctl;
 const timeout=setTimeout(()=>ctl.abort(),16000);
 try{
  if(!seed){
   const next=(await request('read',undefined,ctl.signal,group)).trip;
   if(version!==routeVersion)return;
   if(!t||(!dirty&&(t.version!==next.version||t.policyVersion!==next.policyVersion||t.rosterVersion!==next.rosterVersion)))updateFromRead(next,group,true);
  }
  void hydrateLegacy();
 }catch(err){
  if(version!==routeVersion)return;
  if(t){flash('Couldn’t refresh this group. The last loaded expenses are shown.');}
  else{
   root.removeAttribute('aria-busy');
   root.innerHTML='<section class="panel load-error"><h2>Couldn’t open this group</h2><p class="lead" role="status">'+e(err.name==='AbortError'?'The connection took too long. Try again.':err.message)+'</p><div class="actions"><button class="primary" data-action="retry-load">Try again</button><button type="button" data-room="">Your groups</button></div></section>';
  }
 }finally{
  clearTimeout(timeout);
  if(version===routeVersion&&t&&!local)roomPoll=setInterval(async()=>{
   if(version!==routeVersion||busy||document.hidden||dirty||editing||adjusting||rosterOpen||root.querySelector('.dashboard-menu[open]')||root.querySelector('#bill,#join')?.contains(document.activeElement))return;
   try{
    const next=(await request('read',undefined,undefined,group)).trip;
    if(version!==routeVersion||busy||dirty||editing||adjusting||rosterOpen||root.querySelector('.dashboard-menu[open]')||root.querySelector('#bill,#join')?.contains(document.activeElement))return;
    if(next.version!==t.version||next.policyVersion!==t.policyVersion||next.rosterVersion!==t.rosterVersion)updateFromRead(next,group,false);
   }catch{}
  },9000);
 }
}
async function refreshNow(){
 if(!room||!t||busy||refreshing)return;
 if(editing||adjusting){flash('Finish or cancel your edit before refreshing.');return;}
 const version=routeVersion, group=room, focus=document.activeElement?.dataset.shell==='refresh';
 const control=root.querySelector('[data-shell=refresh]');
 const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),12000);
 refreshing=true;control?.setAttribute('aria-busy','true');
 try{
  const next=(await request('read',undefined,ctl.signal,group)).trip;
  if(version!==routeVersion||busy||editing||adjusting)return;
  updateFromRead(next,group,false);flash('Group up to date.');
  if(focus)root.querySelector('[data-shell=refresh]')?.focus({preventScroll:true});
 }catch{
  if(version===routeVersion)flash('Couldn’t refresh. Try again.');
 }finally{
  clearTimeout(timeout);
  if(version===routeVersion){refreshing=false;control?.removeAttribute('aria-busy');}
 }
}


function syncRosterDialog(){
 const dialog=root.querySelector('#group-members-dialog');
 if(!dialog)return;
 dialog.addEventListener('close',()=>{
  if(!dialog.isConnected||root.querySelector('#group-members-dialog')!==dialog)return;
  rosterOpen=false;rosterLinks={};rosterStatus='';
  dialog.querySelectorAll('.roster-link').forEach(section=>section.remove());
  const status=dialog.querySelector('#roster-error');if(status)status.textContent='';
 });
 if(rosterOpen&&!dialog.open)dialog.showModal();
}
function rosterMessage(message){
 const el=root.querySelector(ticket?'#ticket-error':'#roster-error');
 if(el)el.textContent=message;
}
async function rosterAction(op,data={}){
 if(busy||!room||!t)return;
 const redeem=op==='claim-member'||op==='redeem-device-link';
 if(t.rosterVersion!==2||(!redeem&&!identity?.key))return;
 if(redeem&&(local||!ticket||ticket.kind==='invalid'||t.people.some(person=>person.id===identity?.me)))return;
 const dialog=root.querySelector('#group-members-dialog');
 busy=true;dialog?.setAttribute('aria-busy','true');
 try{
  if(redeem)checkLocalSave();
  const out=await request(op,data);
  if(redeem){
   if(!out.me||!out.key)throw Error('Split beta did not return a member identity.');
   set('split.beta.identity.'+room,{me:out.me,key:out.key});identity={me:out.me,key:out.key};
   ticket=null;ticketError='';window.history.replaceState(null,'',cleanInviteUrl(room));rosterOpen=false;
  }
  if(out.inviteToken)rosterLinks.invite=cleanInviteUrl(room,'invite',out.inviteToken);
  if(out.deviceToken)rosterLinks.link=cleanInviteUrl(room,'link',out.deviceToken);
  rosterStatus=op==='rename-member'?'Display name saved.':op==='add-member'&&local?'Demo member added.':'';
  t=out.trip;tripCache.set(room,t);rememberGroup(room,t.title);layout();
  if(redeem&&op==='claim-member')root.querySelector('#title')?.focus();
 }catch(error){
  if(redeem)ticketError=error.message;
  rosterMessage(error.message);
 }finally{busy=false;dialog?.removeAttribute('aria-busy');}
}
async function rosterClick(action,button){
 if(busy)return;
 const dialog=root.querySelector('#group-members-dialog');
 if(action==='open'&&dialog){rosterOpen=true;dialog.showModal();return;}
 if(action==='done'){dialog?.close();return;}
 if(action==='link')return rosterAction('create-device-link');
 if(action==='reissue'&&confirm('Create a new personal invite? The previous link for this person will stop working.'))return rosterAction('reissue-member-invite',{memberId:button.dataset.memberId});
 if(action==='redeem'&&ticket)return rosterAction(ticket.kind==='invite'?'claim-member':'redeem-device-link',{token:ticket.token});
 if(action==='clear-ticket'){
  ticket=null;ticketError='';window.history.replaceState(null,'',cleanInviteUrl(room));layout();return;
 }
 if(action==='copy-invite'||action==='copy-link'){
  const kind=action.slice(5);
  if(!rosterLinks[kind])return;
  try{await navigator.clipboard.writeText(rosterLinks[kind]);rosterMessage('Private link copied.');}
  catch{const input=root.querySelector('#roster-link-'+kind);input?.focus();input?.select();rosterMessage('Copy the selected link. Share it only with the intended recipient.');}
 }
}

document.addEventListener('click',event=>{
 const rb=event.target.closest('button[data-roster]');if(rb){void rosterClick(rb.dataset.roster,rb);return;}
 const g=event.target.closest('button[data-room]');
 if(g){void navigate(g.dataset.room||null,{newGroup:!g.dataset.room});return;}
 if(event.target.closest('button[data-shell=refresh]')){void refreshNow();return;}
 const menu=root.querySelector('.dashboard-menu[open]');
 if(menu&&!menu.contains(event.target))menu.open=false;
});
function onAddress(){
 const next=fromURL(),incoming=getTicket();if(next===room&&incoming?.token===ticket?.token&&incoming?.kind===ticket?.kind)return;
 if(busy||(dirty&&!confirm('Switch groups and discard unsaved changes?'))){window.history.replaceState(null,'',urlFor(room));return;}
 void navigate(next,{force:true,historyMode:'none'});
}
window.addEventListener('popstate',onAddress);
window.addEventListener('hashchange',onAddress);
window.addEventListener('storage',event=>{if(event.key==='split.beta.saved-groups.v1'||event.key?.startsWith('split.beta.identity.'))updateGroupLists(root,room);});
await navigate(room,{force:true,historyMode:'none'});

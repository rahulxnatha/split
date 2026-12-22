import {reviews,adjustmentForm,history} from './reviews.mjs?v=auto-1';
import {currentChange,disputeButton,recentChanges,disputeDialog,hasDisputes} from './changes.mjs?v=1';
import {enhanceChoices,closeChoices} from './choices.mjs?v=1';
import {rememberedGroups,rememberGroup,addHomeGroups,updateGroupLists} from './workspace.mjs?v=3';
import {id,toPaise,equal,calculate,create,apply} from './core.mjs';
import {API} from './config.mjs';
import {cleanInviteUrl,getTicket,ticketMarkup,memberDialog} from './roster.mjs?v=live-2';
const root=document.querySelector('#app'),loadingMarkup=root.innerHTML,header=document.querySelector('body>header'),homeHeader=header.innerHTML;
const fromURL=()=>new URLSearchParams(location.hash.slice(1)).get('trip');
let room=fromURL();
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const cash=a=>money.format(a/100), e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}},set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let identity=room?get('split.identity.'+room):null,t=null,editing=null,busy=false,local=!API,viewing='all',dirty=false,adjusting=null;
let routeVersion=0,readController=null,roomPoll=null,renderedRoom=null;
const tripCache=new Map(),hydrated=new Set();
let refreshing=false,rosterOpen=false,ticket=getTicket(),ticketError='',rosterStatus='';
let rosterLinks={},disputeId=null,disputeError='',historyLimit=30;
let headlinePaused=false;
try{headlinePaused=sessionStorage.getItem('split.headline.paused')==='yes';}catch{}
function syncHeadline(){const button=root.querySelector('[data-headline-motion]'),h=root.querySelector('.split-headline');if(!button||!h)return;h.classList.toggle('headline-paused',headlinePaused);const label=headlinePaused?'Play headline animation':'Pause headline animation';button.textContent=headlinePaused?'▶':'Ⅱ';button.setAttribute('aria-label',label);button.title=label;}
function checkLocalSave(){
 const k='split.beta.storage-check';try{localStorage.setItem(k,'1');localStorage.removeItem(k);}catch{throw Error('This browser cannot save your Split identity. Open the link in a regular browser tab.');}
}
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
const groupFooter='<footer>Split calculates reimbursements. No money is transferred by this website.</footer>';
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
 const fields=snapshot(), menuOpen=Boolean(header.querySelector('.dashboard-menu[open]'));
 closeChoices(root);render();restore(fields);root.removeAttribute('aria-busy');
 if(room){
   updateGroupLists(room?header:root,room);
   const menu=header.querySelector('.dashboard-menu');if(menu&&menuOpen)menu.open=true;
 }else{header.innerHTML=homeHeader;header.classList.remove('group-sticky');addHomeGroups(root);syncHeadline();}
 enhanceChoices(root);
 syncRosterDialog();
 const dispute=root.querySelector('#applied-dispute-dialog');
 if(dispute){dispute.addEventListener('close',()=>{if(dispute.isConnected){disputeId=null;disputeError='';dispute.remove();}});if(!dispute.open)dispute.showModal();}
 if(room&&renderedRoom!==room){renderedRoom=room;root.classList.add('live-enter');setTimeout(()=>root.classList.remove('live-enter'),280);}
}

function groupHeader({title,me,count,admin,policy,proposals,hasMember,canManage,ticketOnly=false,organizer=false,changesAvailable=false,hasHistory=false}){
 header.classList.add('group-sticky');
 const subtitle=me?me+(admin?' · Admin':'')+' · '+count+' '+(count===1?'member':'members'):'Viewing invite';
 const share=encodeURIComponent('Join our group on Split: '+cleanInviteUrl(room));
 header.innerHTML='<div class="topbar live-topbar"><a class="brand live-logo" href="./" aria-label="Split home"><span class="icon" aria-hidden="true">÷</span></a><div class="live-room-title"><h1 title="'+e(title)+'">'+e(title)+'</h1><p title="'+e(subtitle)+'">'+e(subtitle)+'</p></div>'+
 (ticketOnly?'':'<div class="live-header-actions">'+(hasMember?'<button type="button" class="live-settle" data-jump="settlement">Settle up</button>':'')+'<details class="dashboard-menu live-menu"><summary class="button-link"><span>Options</span><span class="choice-chevron" aria-hidden="true"></span></summary><div class="dashboard-pop live-menu-pop">'+(canManage?'<button type="button" data-roster="open">Manage members</button>':'')+
 '<button type="button" data-room="">Create a new group</button><button type="button" data-shell="refresh">Refresh group</button>'+
 (hasMember?'<button type="button" data-jump="expenses">Go to expenses</button>':'')+
 (hasMember&&policy&&proposals?'<button type="button" data-jump="reviews">Review expenses ('+proposals+')</button>':'')+(changesAvailable?'<button type="button" data-jump="recent-changes">Recent edits and removals</button>':'')+(hasHistory?'<button type="button" data-jump="activity-history">Activity history</button>':'')+
 (!local?'<button type="button" data-action="copy">Copy invite link</button><a class="button-link" href="https://wa.me/?text='+share+'" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a><small>Anyone with the group link can view and join.</small>':'')+
 (local&&organizer?'<button type="button" data-action="add-local">Add person to demo</button>':'')+
 '<button type="button" id="install-split">Install as app</button><small>Groups on this browser</small><div class="room-list" data-group-list></div></div></details></div>')+'</div>';
}

// Allocate each remaining debtor balance to its underlying expense rows in paise.
// Credits (expenses paid and settlements sent) offset earlier debits first.
// Then allocate the remaining rows in exactly the same order as the settlement suggestions.
function settlementBreakdowns(trip,people,transfers,n){
 const ledgers=new Map(people.map(p=>[p.id,[]]));
 for(const bill of trip.bills){
  const ownShare=bill.shares.find(s=>s.person===bill.payer)?.amount??0;
  for(const {person,amount} of bill.shares){
   if(person!==bill.payer&&amount)ledgers.get(person).push({label:bill.title+(bill.place?' · '+bill.place:'')+' (paid by '+(n[bill.payer]??'Unknown')+')',amount});
  }
  if(bill.amount!==ownShare)ledgers.get(bill.payer).push({label:bill.title+' (paid '+cash(bill.amount)+', own share '+cash(ownShare)+')',amount:ownShare-bill.amount});
 }
 for(const payment of trip.payments){
  if(payment.amount){
   ledgers.get(payment.from).push({label:'Payment already sent to '+(n[payment.to]??'Unknown'),amount:-payment.amount});
   ledgers.get(payment.to).push({label:'Payment already received from '+(n[payment.from]??'Unknown'),amount:payment.amount});
  }
 }
 const outstanding=new Map();
 for(const [person,rows] of ledgers){
  let credits=rows.reduce((sum,row)=>sum+(row.amount<0?-row.amount:0),0);
  outstanding.set(person,rows.filter(row=>row.amount>0).map(row=>{
   const offset=Math.min(row.amount,credits);credits-=offset;
   return {...row,left:row.amount-offset};
  }).filter(row=>row.left>0));
 }
 return new Map(transfers.map(p=>{
  let remaining=p.amount;const parts=[];
  for(const row of outstanding.get(p.from)??[]){
   if(!remaining)break;
   const amount=Math.min(row.left,remaining);
   if(amount){parts.push({label:row.label,amount,original:row.amount});row.left-=amount;remaining-=amount;}
  }
  const debtor=people.find(a=>a.id===p.from),creditor=people.find(a=>a.id===p.to);
  return [p,{parts,ledger:ledgers.get(p.from),debtor,creditor,remaining}];
 }));
}
function settlementDetails(p,d,n,title,warning=''){
 const from=n[p.from]??'Unknown',to=n[p.to]??'Unknown';
 const partLabel=row=>row.label+(row.original!==row.amount?' (part of '+cash(row.original)+')':'');
 const rows=d.parts.map(row=>({label:partLabel(row),amount:row.amount}));
 const netting='Split balances the whole group, so the person receiving this payment may be different from the original payer of a bill.';
 const totals=from+' owes '+cash(-d.debtor.net)+' overall; '+to+' is owed '+cash(d.creditor.net)+' overall.';
 const before=from+' has '+cash(p.remainingBefore)+' left to pay; '+to+' has '+cash(p.recipientBefore)+' left to receive.';
 const other=d.debtor.net!==-p.amount||d.creditor.net!==p.amount;
 const applied=d.ledger.some(row=>row.amount<0)||rows.some((row,i)=>d.parts[i].original!==row.amount);
 const showLedger=applied||-d.debtor.net!==p.amount;
 const rowHtml=row=>'<div class="bar" style="align-items:baseline;gap:.65rem"><span style="min-width:0;overflow-wrap:anywhere">'+e(row.label)+'</span><strong style="flex-shrink:0">'+(row.amount<0?'−':'')+cash(Math.abs(row.amount))+'</strong></div>';
 const explanation='<details class="reason"><summary>Why this payment?</summary><p><strong>What makes up '+cash(p.amount)+'?</strong></p>'+rows.map(rowHtml).join('')+'<hr><div class="bar"><strong>Total to pay</strong><strong>'+cash(p.amount)+'</strong></div>'+(showLedger?'<details><summary>'+e(from)+'’s full expense and payment breakdown</summary>'+d.ledger.map(rowHtml).join('')+'<div class="bar"><strong>Overall amount owed</strong><strong>'+cash(-d.debtor.net)+'</strong></div><p><small>Amounts already paid reduce the outstanding shares; the remaining shares are allocated across suggested payments in order.</small></p></details>':'')+'<p>'+e(totals)+(other?' '+e(before):'')+'</p><p><small>'+e(netting)+'</small></p></details>';
 const message=['Split · '+title,from+' pays '+to+' '+cash(p.amount),'','Expense breakdown:',...rows.map(row=>'• '+row.label+': '+cash(row.amount)),'Total: '+cash(p.amount),...(showLedger?['','Full breakdown for '+from+':',...d.ledger.map(row=>'• '+row.label+': '+(row.amount<0?'−':'')+cash(Math.abs(row.amount))),'Overall amount owed: '+cash(-d.debtor.net)]:[]),'',totals,...(other?[before]:[]),netting,...(warning?['',warning]:[])].join('\n');
 return {explanation,message};
}

function render(){
 if(!room){root.innerHTML=demo()+'<section class="hero"><div><div class="headline-bar"><p class="eyebrow">For flatmates, friends &amp; trips</p><button type="button" class="headline-motion" data-headline-motion aria-label="Pause headline animation" title="Pause headline animation">Ⅱ</button></div><h1 class="split-headline"><span class="headline-stroke"><span class="headline-ink">Split the bills.</span></span><br><span class="headline-stroke"><em class="headline-ink">Skip the maths.</em></span></h1><p class="lead">Log shared expenses, split them evenly or by custom amounts, and see who owes what and why.</p></div><form class="panel stack" id="create"><h2>Create a group</h2><div><label class="label" for="tripname">Group name</label><input id="tripname" name="name" placeholder="Flatmates or Goa weekend" maxlength="80" required></div><div><label class="label" for="owner">Your display name</label><input id="owner" name="owner" placeholder="Rahul" maxlength="40" required></div><div><button class="primary">Create group</button></div><p id="message" class="error" role="status"></p></form><aside class="sample" aria-label="Example settlement"><p class="eyebrow">Example settlement</p><div class="bar"><strong>Vik pays Asha</strong><span class="money">₹500</span></div><small>Asha covered dinner. ₹500 was Vik’s agreed share.</small></aside></section>'+footer;return;}
 if(ticket){groupHeader({title:t.title,ticketOnly:true});root.innerHTML=demo()+ticketMarkup({ticket,t:local?{...t,rosterVersion:0}:t,identity,linkError:ticketError})+groupFooter;return;}
 const n=names(), me=identity?.me, organizer=me===t.host;
 const {people,transfers}=calculate(t);
 const my=people.find(p=>p.id===me);
 const scope=viewing==='me'&&me?transfers.filter(p=>p.from===me||p.to===me):transfers;
 const breakdowns=settlementBreakdowns(t,people,transfers,n);
 const policy=t.policyVersion===2, proposals=t.proposals??[], locked=Boolean(t.settlementStarted||t.payments.length), revised=proposals.some(p=>p.kind==='revision'||p.kind==='void');
 const auto=t.autoApplyVersion===1,blockedByDispute=auto&&hasDisputes(t),changes=auto?recentChanges(t,n,me,cash,e):'';
 const pendingNote=proposals.length?('<p class="muted">'+proposals.length+' '+(proposals.length===1?'expense change is':'expense changes are')+' still under review and not counted in this balance.</p>'):'';
 const waitingForBalance=!t.bills.length&&!t.payments.length&&proposals.length>0;
 const waitingLabel=proposals.length+' '+(proposals.length===1?'expense':'expenses')+(proposals.some(p=>p.appliedDispute||p.wasDisputed||Object.values(p.decisions||{}).some(d=>d.state==='disputed'))?' waiting for review':' waiting for confirmation');
 const balanceLabel=my?.net<0?'You need to pay':my?.net>0?'You should receive':!t.bills.length?'No expenses yet':'You don’t owe any money to anyone';
 const b=editing?(proposals.find(p=>p.billId===editing)?.after??t.bills.find(x=>x.id===editing)):null;
 const custom=b&&JSON.stringify(b.shares)!==JSON.stringify(equal(b.amount,b.shares.map(s=>s.person)));
 const billRows=t.bills.slice().reverse().map(x=>{const c=auto?currentChange(t,x.id):null;const canDispute=disputeButton(c,me,e);const changed=c?.kind==='revision';return '<article class="line'+(changed?' changed-expense':'')+'"><div class="bar"><h3 class="cardname">'+e(x.title)+(changed?' <span class="change-badge" data-kind="edited">Edited</span>':'')+'</h3><b>'+cash(x.amount)+'</b></div><p class="muted">'+who(n,x.payer)+(x.adjusts?' credited · ':' paid · ')+x.shares.length+' '+(x.shares.length===1?'person':'people')+(x.place?' · '+e(x.place):'')+'</p><details><summary>Split details</summary>'+x.shares.map(s=>'<div class="bar"><span>'+who(n,s.person)+'</span><span>'+cash(s.amount)+'</span></div>').join('')+'</details>'+(me&&(x.author===me||organizer)&&!(policy?locked:t.payments.length)?'<div class="actions"><button data-action="edit" data-id="'+x.id+'">Edit</button><button class="danger" data-action="remove-bill" data-id="'+x.id+'">'+(policy&&!auto?'Propose removal':'Remove')+'</button></div>':'')+(policy&&locked&&me&&(organizer||x.payer===me||x.shares.some(s=>s.person===me))?'<button data-action="adjust" data-id="'+e(x.id)+'">'+(auto?'Add adjustment':'Propose adjustment')+'</button>':'')+(canDispute?'<div class="actions">'+canDispute+'</div>':'')+'</article>';}).join('');
 groupHeader({title:t.title,me:my?.name,count:t.people.length,admin:organizer,policy,proposals:proposals.length,hasMember:Boolean(my),canManage:t.rosterVersion===2&&Boolean(my),organizer,changesAvailable:Boolean(changes),hasHistory:Boolean(t.audit?.length)});
 root.innerHTML=demo()+'<p id="message" class="error" role="status"></p>'+
 (!my?'<form id="join" class="panel" aria-describedby="join-copy"><h2>'+((policy||!t.payments.length)?'Join to add an expense':'Join the group')+'</h2><p class="lead" id="join-copy">'+((policy||!t.payments.length)?'You’re viewing an invite. Enter your name to add your own expenses.':'Enter the name your group knows you by.')+'</p><label class="label" for="joinname">Your name</label><input id="joinname" name="name" placeholder="e.g. Asha" autocomplete="nickname" enterkeyhint="go" maxlength="40" required><div class="actions"><button class="primary">'+((policy||!t.payments.length)?'Join &amp; add expense':'Join group')+'</button></div></form>':'')+
 (my?waitingForBalance?'<section class="panel balance"><p class="eyebrow">Your balance</p><h2>'+waitingLabel+'</h2><p class="muted">Split will show your balance after these expenses are reviewed.</p></section>':'<section class="panel balance"><div class="bar"><div><p class="eyebrow">Your balance</p><h2>'+balanceLabel+'</h2></div><b class="money">'+cash(Math.abs(my.net))+'</b></div><p class="muted">Paid '+cash(my.paid)+' · Your share '+cash(my.share)+(my.sent||my.received?' · Settlement payments applied':'')+'</p>'+pendingNote+'</section>':'')+
 changes+(policy?reviews({trip:t,names:n,me,cash,e}):'')+adjustmentForm(t.bills.find(x=>x.id===adjusting),t.people,e,auto)+
 '<div class="cols workspace"><section class="panel" id="expenses"><h2>Expenses <span class="chip">'+t.bills.length+'</span></h2>'+
 (my&&(policy||!t.payments.length)?'<form id="bill" class="stack"><div><label class="label" for="title">What was it for?</label><input id="title" name="title" required maxlength="80" value="'+e(b?.title)+'" placeholder="Dinner, hotel, taxi…"></div><div><label class="label" for="place">Where? <small>(optional)</small></label><input id="place" name="place" maxlength="80" value="'+e(b?.place)+'" placeholder="Restaurant or location"></div><div class="cols"><div><label class="label" for="amount">Amount (₹)</label><input id="amount" name="amount" placeholder="0.00" inputmode="decimal" required value="'+e(b?String(b.amount/100):'')+'"></div><div><label class="label" for="payer">Who paid?</label><select id="payer" name="payer">'+t.people.map(p=>'<option value="'+p.id+'" '+(p.id===(b?.payer??me)?'selected':'')+'>'+e(p.name)+'</option>').join('')+'</select></div></div><fieldset><legend>Who did it cover?</legend><label class="split-mode"><span class="mode-copy"><strong>Enter custom amounts</strong><small>Off: split evenly among the selected people.</small></span><input id="unequal" class="split-toggle" type="checkbox" role="switch" '+(custom?'checked':'')+'></label><div class="sharebox">'+t.people.map(p=>{const s=b?.shares.find(x=>x.person===p.id);return '<label><input type="checkbox" name="covered" value="'+p.id+'" '+(!b||s?'checked':'')+'><span>'+e(p.name)+'</span><input aria-label="Amount for '+e(p.name)+'" name="amount_'+p.id+'" inputmode="decimal" value="'+e(s?String(s.amount/100):'')+'" '+(!custom?'hidden':'')+'></label>';}).join('')+'</div></fieldset><div class="actions"><button class="primary">'+(policy?(b?(auto&&!proposals.some(p=>p.billId===b.id)?'Save changes':'Propose update'):(auto?'Add expense':'Submit expense')):(b?'Save expense':'Add expense'))+'</button>'+(b?'<button type="button" data-action="cancel">Cancel edit</button>':'')+'</div></form><hr>':my?'<p class="lead">Expenses are locked while settlements are recorded.</p>':'')+
 (billRows||'<p class="lead">No expenses yet.</p>')+'</section><section class="panel" id="settlement"><div class="bar"><h2>Settle up</h2>'+(my?'<select style="width:auto" aria-label="Show settlement suggestions" id="view"><option value="all">Everyone</option><option value="me" '+(viewing==='me'?'selected':'')+'>Just me</option></select>':'')+'</div>'+
 (blockedByDispute?'<p class="alert">A change is disputed. Resolve it before recording a new payment. Payments already recorded are unchanged.</p>':policy&&proposals.length?'<p class="lead">'+(revised?'Resolve pending edits before recording a payment.':proposals.length+' pending '+(proposals.length===1?'expense is':'expenses are')+' excluded from this settlement ('+cash(proposals.reduce((sum,p)=>sum+(p.after?.amount??0),0))+' proposed).')+'</p>':'')+
 (!scope.length?'<p class="lead">'+(t.bills.length?'Nothing to pay in this view.':proposals.length?'No payments to show yet. Expenses under review aren’t counted.':'Add expenses to see who pays whom.')+'</p>':scope.map(p=>{
 const d=breakdowns.get(p), warning=blockedByDispute||revised?'For review only: resolve disputed or pending changes before recording a payment.':proposals.length?'Pending expenses are not included.':'';const detail=settlementDetails(p,d,n,t.title,warning);return '<article class="line"><div class="bar"><h3>'+who(n,p.from)+' pays '+who(n,p.to)+'</h3><b class="money">'+cash(p.amount)+'</b></div>'+detail.explanation+(my?'<a class="button-link" style="display:flex;justify-content:center;margin:.65rem 0;text-align:center" href="https://wa.me/?text='+e(encodeURIComponent(detail.message))+'" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>':'')+(my&&!revised&&!blockedByDispute&&[p.from,p.to,t.host].includes(me)?'<button data-action="pay" data-from="'+p.from+'" data-to="'+p.to+'" data-amount="'+p.amount+'">Mark as paid externally</button>':'')+'</article>';}).join(''))+
 '<details class="line"><summary>Ledger by person</summary>'+people.map(a=>'<details class="line"><summary>'+e(a.name)+' · '+(a.net<0?'owes ':a.net>0?'gets ':'settled ')+cash(Math.abs(a.net))+'</summary><p>Expense payments '+cash(a.paid)+' · Expense share '+cash(a.share)+' · Settlements sent '+cash(a.sent)+' · received '+cash(a.received)+'</p>'+a.details.map(d=>'<div class="bar"><span>'+e(d.title)+'</span><span>'+cash(d.amount)+'</span></div>').join('')+'</details>').join('')+'</details>'+
 (t.payments.length?'<h3>Recorded payments</h3>'+t.payments.map(p=>'<div class="line bar"><span>'+who(n,p.from)+' paid '+who(n,p.to)+' '+cash(p.amount)+'</span>'+(my&&[p.author,t.host].includes(me)?'<button data-action="undo-pay" data-id="'+p.id+'">Undo</button>':'')+'</div>').join(''):'')+(policy?history(t,n,cash,e,historyLimit):'')+'</section></div>'+groupFooter+memberDialog({t,identity,links:rosterLinks,status:rosterStatus,local})+(disputeId?disputeDialog(t.autoChanges?.find(c=>c.id===disputeId),e,disputeError):'');
}
async function commit(op,data){if(busy)return;busy=true;try{const out=await request(op,data);if(op==='dispute-applied'){disputeId=null;disputeError='';}if(op==='create'){set('split.identity.'+out.room,{key:out.key,me:out.me});tripCache.set(out.room,out.trip);rememberGroup(out.room,out.trip.title);await navigate(out.room,{force:true,seed:out.trip});return;}if(op==='join'&&!data?.keepIdentity){identity={me:out.me,key:out.key};set('split.identity.'+room,identity);}t=out.trip;tripCache.set(room,t);rememberGroup(room,t.title);editing=null;adjusting=null;dirty=false;const joined=op==='join'&&!data?.keepIdentity;layout();if(joined){root.querySelector('#title')?.focus();}flash(op==='bill'?'Expense saved.':op==='pay'?'Payment recorded.':op==='dispute-applied'?'Dispute recorded.':out.appliedChangeId?(op==='propose-void'?'Expense removed.':'Expense change saved.'):op.startsWith('propose-')?'Proposal saved for review.':op.startsWith('review-')?'Review saved.':'');}catch(error){if(op==='dispute-applied'){disputeError=error.message;const hint=root.querySelector('#applied-dispute-error');if(hint)hint.textContent=error.message;}else flash(error.message);}finally{busy=false;}}
root.addEventListener('submit',ev=>{ev.preventDefault();const f=new FormData(ev.target);if(ev.target.id==='applied-dispute-form'){if(disputeId)return commit('dispute-applied',{changeId:disputeId,reason:f.get('reason')});return;}if(ev.target.id==='roster-add')return rosterAction('add-member',{name:f.get('name')});if(ev.target.id==='roster-name')return rosterAction('rename-member',{name:f.get('name')});if(ev.target.id==='create')return commit('create',Object.fromEntries(f));if(ev.target.id==='join')return commit('join',{name:f.get('name')});if(ev.target.id==='adjustment'){try{const debit=f.get('debit'),credit=f.get('credit');if(debit===credit)throw Error('Choose two different people.');const amount=toPaise(f.get('amount'));return commit('propose-adjustment',{title:'Adjustment: '+t.bills.find(b=>b.id===adjusting).title,payer:credit,amount,shares:[{person:debit,amount}],adjusts:adjusting,reason:f.get('reason')});}catch(e){flash(e.message);}return;}if(ev.target.id==='bill'){try{const amount=toPaise(f.get('amount')),covered=f.getAll('covered');if(!covered.length)throw Error('Choose at least one person.');const shares=document.querySelector('#unequal').checked?covered.map(person=>({person,amount:toPaise(f.get('amount_'+person))})):equal(amount,covered);if(shares.reduce((a,x)=>a+x.amount,0)!==amount)throw Error('Custom shares must add up to '+cash(amount)+'.');commit(t.policyVersion===2?'propose-bill':'bill',{id:editing,billId:editing,proposalId:t.proposals?.find(p=>p.billId===editing)?.id,title:f.get('title'),place:f.get('place'),amount,payer:f.get('payer'),shares});}catch(e){flash(e.message);}}});
root.addEventListener('input',ev=>{if(ev.target.closest('#bill,#adjustment,#join'))dirty=true;});
root.addEventListener('change',ev=>{if(ev.target.id==='unequal')root.querySelectorAll('.sharebox input[inputmode]').forEach(x=>x.hidden=!ev.target.checked);if(ev.target.id==='view'){viewing=ev.target.value;const old=root.querySelector('#settlement')?.getBoundingClientRect().top??0;layout();window.scrollBy(0,(root.querySelector('#settlement')?.getBoundingClientRect().top??0)-old);document.querySelector('#view')?.focus({preventScroll:true});}});
document.addEventListener('click',async ev=>{const jump=ev.target.closest('button[data-jump]');if(jump){header.querySelector('.dashboard-menu[open]')?.removeAttribute('open');const section=document.getElementById(jump.dataset.jump);if(section){if(section.tagName==='DETAILS')section.open=true;section.tabIndex=-1;section.focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return;}const btn=ev.target.closest('button[data-action]');if(!btn)return;const {action,id:row,from,to,amount}=btn.dataset;if(action==='show-more-history'){historyLimit+=40;layout();return;}if(action==='dispute-applied'){if(!busy){disputeId=row;disputeError='';layout();}return;}if(action==='close-applied-dispute'){root.querySelector('#applied-dispute-dialog')?.close();return;}if(action==='retry-load'){void navigate(room,{force:true,historyMode:'none'});return;}if(action==='copy'){header.querySelector('.dashboard-menu[open]')?.removeAttribute('open');try{await navigator.clipboard.writeText(cleanInviteUrl(room));flash('Invite link copied.');}catch{flash('Copy the address from your browser to share it.');}}else if(action==='edit'){if(dirty&&!confirm('Discard your unsaved changes and edit this expense?'))return;dirty=false;editing=row;layout();document.querySelector('#title')?.focus();}else if(action==='cancel'){editing=null;adjusting=null;dirty=false;layout();}else if(action==='adjust'){if(dirty&&!confirm('Discard your unsaved changes and start an adjustment?'))return;dirty=false;editing=null;adjusting=row;layout();(document.querySelector('#adjustment .choice-trigger')??document.querySelector('#adjustment select'))?.focus();}else if(action==='add-local'){const name=prompt('Display name for this trip');if(name)await commit('join',{name,keepIdentity:true});}else if(action==='confirm-share'){await commit('review-bill',{proposalId:row,decision:'confirmed'});}
 else if(action==='dispute-share'){const reason=prompt('Why are you disputing this share? (Optional; visible to the trip.)','');if(reason!==null)await commit('review-bill',{proposalId:row,decision:'disputed',reason});}
 else if(action==='review-batch'){const proposalIds=t.proposals.filter(p=>p.required.includes(identity.me)&&!p.decisions[identity.me]).slice(0,36).map(p=>p.id);if(proposalIds.length&&confirm('Confirm your shares on these '+proposalIds.length+' proposals?'))await commit('review-batch',{proposalIds});}
 else if(action==='cancel-proposal'){if(confirm('Withdraw this proposal? A previously confirmed bill stays unchanged.'))await commit(action,{proposalId:row});}
 else if(action==='pay'){const pending=Boolean(t.proposals?.length);if(confirm(pending?'Record this external payment? Pending or disputed expenses are not included.':'Record this payment? Only continue if it already happened outside Split.'))await commit(action,{from,to,amount:Number(amount),acknowledgePending:pending});}
 else if(action==='remove-bill'&&t.policyVersion===2){const p=t.proposals?.find(p=>p.billId===row);if(confirm(t.autoApplyVersion===1&&!p?'Remove this expense now? The deletion stays in the history and affected members can dispute it.':'Ask the affected people to approve removing this expense?'))await commit('propose-void',{billId:row,proposalId:p?.id});}else if(action==='undo-pay'||action==='remove-bill'){if(confirm(action==='undo-pay'?'Undo the payment record?':'Remove this expense?'))await commit(action,{id:row});}});

async function hydrateLegacy(){
 const groups=rememberedGroups().filter(x=>!x.known&&!hydrated.has(x.id)&&x.id!==room).slice(0,10);
 await Promise.all(groups.map(async g=>{
  hydrated.add(g.id);
  try{const identity=get('split.identity.'+g.id),{trip}=await request('read',undefined,undefined,g.id);
   if(trip.people.some(p=>p.id===identity?.me)){rememberGroup(g.id,trip.title,false);if(g.id!==room&&!tripCache.has(g.id))tripCache.set(g.id,trip);}
  }catch{}
 }));
 if(groups.length)updateGroupLists(room?header:root,room);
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
 if(!force&&group===room&&!(newGroup&&!group)){header.querySelector('.dashboard-menu[open]')?.removeAttribute('open');return;}
 if(!force&&busy){flash('Wait for the current update to finish.');return;}
 if(!force&&dirty&&!confirm('Switch groups and discard unsaved changes?'))return;
 header.querySelector('.dashboard-menu[open]')?.removeAttribute('open');
 clearInterval(roomPoll);readController?.abort();closeChoices(root);
 const version=++routeVersion;
 if(historyMode==='push'&&fromURL()!==group)window.history.pushState(null,'',urlFor(group));
 else if(historyMode==='replace')window.history.replaceState(null,'',urlFor(group));
 room=group;refreshing=false;ticket=historyMode==='none'?getTicket():null;ticketError='';rosterOpen=false;rosterStatus='';rosterLinks={};identity=room?get('split.identity.'+room):null;
 t=null;editing=null;adjusting=null;dirty=false;viewing='all';disputeId=null;disputeError='';historyLimit=30;
 if(!room){layout();if(newGroup){document.querySelector('#tripname')?.focus();}void hydrateLegacy();return;}
 header.classList.remove('group-sticky');header.innerHTML=homeHeader;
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
   root.removeAttribute('aria-busy');header.classList.remove('group-sticky');header.innerHTML=homeHeader;
   root.innerHTML='<section class="panel load-error"><h2>Couldn’t open this group</h2><p class="lead" role="status">'+e(err.name==='AbortError'?'The connection took too long. Try again.':err.message)+'</p><div class="actions"><button class="primary" data-action="retry-load">Try again</button><button type="button" data-room="">Your groups</button></div></section>';
  }
 }finally{
  clearTimeout(timeout);
  if(version===routeVersion&&t&&!local)roomPoll=setInterval(async()=>{
   if(version!==routeVersion||busy||document.hidden||dirty||editing||adjusting||rosterOpen||disputeId||header.querySelector('.dashboard-menu[open]')||root.querySelector('#bill,#join')?.contains(document.activeElement))return;
   try{
    const next=(await request('read',undefined,undefined,group)).trip;
    if(version!==routeVersion||busy||dirty||editing||adjusting||rosterOpen||disputeId||header.querySelector('.dashboard-menu[open]')||root.querySelector('#bill,#join')?.contains(document.activeElement))return;
    if(next.version!==t.version||next.policyVersion!==t.policyVersion||next.rosterVersion!==t.rosterVersion||next.autoApplyVersion!==t.autoApplyVersion)updateFromRead(next,group,false);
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
   set('split.identity.'+room,{me:out.me,key:out.key});identity={me:out.me,key:out.key};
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
 if(action==='open'&&dialog){header.querySelector('.dashboard-menu[open]')?.removeAttribute('open');rosterOpen=true;dialog.showModal();return;}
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
 if(event.target.closest('[data-headline-motion]')){headlinePaused=!headlinePaused;try{sessionStorage.setItem('split.headline.paused',headlinePaused?'yes':'no');}catch{}syncHeadline();return;}
 const rb=event.target.closest('button[data-roster]');if(rb){void rosterClick(rb.dataset.roster,rb);return;}
 const g=event.target.closest('button[data-room]');
 if(g){void navigate(g.dataset.room||null,{newGroup:!g.dataset.room});return;}
 if(event.target.closest('button[data-shell=refresh]')){void refreshNow();return;}
 const menu=header.querySelector('.dashboard-menu[open]');
 if(menu&&!menu.contains(event.target))menu.open=false;
});
header.addEventListener('keydown',event=>{
 if(event.key!=='Escape')return;
 const menu=event.target.closest('.live-menu[open]');
 if(!menu)return;
 event.preventDefault();
 menu.open=false;
 menu.querySelector('summary')?.focus();
});
function onAddress(){
 const next=fromURL(),incoming=getTicket();if(next===room&&incoming?.token===ticket?.token&&incoming?.kind===ticket?.kind)return;
 if(busy||(dirty&&!confirm('Switch groups and discard unsaved changes?'))){window.history.replaceState(null,'',urlFor(room));return;}
 void navigate(next,{force:true,historyMode:'none'});
}
window.addEventListener('popstate',onAddress);
window.addEventListener('hashchange',onAddress);
window.addEventListener('storage',event=>{if(event.key==='split.saved-groups.v1'||event.key?.startsWith('split.identity.'))updateGroupLists(room?header:root,room);});
await navigate(room,{force:true,historyMode:'none'});

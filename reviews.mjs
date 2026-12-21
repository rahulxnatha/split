export function reviews({trip,names,me,cash,e}){
 const proposals=trip.proposals||[], mine=proposals.filter(p=>p.required.includes(me)&&!p.decisions[me]);
 const amount=(b,u)=>b?.shares.find(s=>s.person===u)?.amount??0;
 const name=u=>e(names[u]??'Unknown');
 const tags={new:'New expense',revision:'Proposed edit',void:'Proposed removal',adjustment:'Adjustment'};
 return proposals.length?'<section class="panel" id="reviews"><div class="bar"><h2>Review expenses <span class="chip">'+proposals.length+'</span></h2>'+(mine.length?'<button data-action="review-batch">Confirm up to '+Math.min(mine.length,36)+' pending</button>':'')+'</div><p class="lead">Pending proposals do not count toward settlement. The last confirmed version still counts while an edit is under review.</p>'+proposals.map(p=>{
  const b=p.after??p.before,d=p.decisions[me],may=p.required.includes(me),manage=me&&(me===b.author||me===trip.host);
  return '<article class="line"><div class="bar"><h3>'+e(b.title)+'</h3><span class="chip">'+tags[p.kind]+'</span></div><small>Proposed by '+name(p.proposedBy)+'</small>'+
  (p.before?'<p>Confirmed: '+cash(p.before.amount)+' · '+name(p.before.payer)+'</p>':'')+
  (p.after?'<p>Proposed: '+cash(p.after.amount)+(p.after.adjusts?' credit to ':' paid by ')+name(p.after.payer)+(p.after.reason?' · '+e(p.after.reason):'')+'</p>':'<p>Proposed: remove from the ledger.</p>')+
  '<ul class="review-list">'+p.required.map(u=>{const d=p.decisions[u];return '<li><strong>'+name(u)+'</strong>: share '+(p.before?cash(amount(p.before,u))+' → ':'')+cash(amount(p.after,u))+' <span class="chip" data-state="'+(d?.state==='confirmed'?'confirmed':d?.state==='disputed'?'disputed':'pending')+'">'+(d?.state==='confirmed'?'Confirmed':d?.state==='disputed'?'Disputed':'Pending')+'</span>'+(d?.reason?' <small>'+e(d.reason)+'</small>':'')+'</li>';}).join('')+'</ul><div class="actions">'+
  (may&&d?.state!=='confirmed'?'<button class="primary" data-action="confirm-share" data-id="'+e(p.id)+'">Confirm my share</button>':'')+
  (may&&d?.state!=='disputed'?'<button class="danger" data-action="dispute-share" data-id="'+e(p.id)+'">Dispute</button>':'')+
  (manage&&p.after&&!p.after.adjusts?'<button data-action="edit" data-id="'+e(p.billId)+'">Edit proposal</button>':'')+
  (manage?'<button data-action="cancel-proposal" data-id="'+e(p.id)+'">Withdraw</button>':'')+'</div></article>';
 }).join('')+'</section>':'';
}
export function adjustmentForm(b,people,e,auto=false){
 if(!b)return '';
 const options='<option value="">Choose a person</option>'+people.map(p=>'<option value="'+e(p.id)+'">'+e(p.name)+'</option>').join('');
 return '<form id="adjustment" class="panel stack"><h2>Adjust '+e(b.title)+'</h2><p class="muted">Add the difference as a separate correction. This does not change the original bill or send money.</p><div><label class="label" for="adjust-credit">Who should receive the difference?</label><select id="adjust-credit" name="credit" required>'+options+'</select></div><div><label class="label" for="adjust-debit">Who should cover it?</label><select id="adjust-debit" name="debit" required>'+options+'</select></div><label>Difference (₹)<input name="amount" inputmode="decimal" required></label><label>Reason<input name="reason" maxlength="240" required></label><div class="actions"><button class="primary">'+(auto?'Add adjustment':'Propose adjustment')+'</button><button type="button" data-action="cancel">Cancel</button></div></form>';
}
export function history(trip,names,cash,e,limit=30){
 const events=(trip.audit||[]).slice().reverse();
 const labels={proposed:'proposed a change','share-confirmed':'confirmed their share',disputed:'disputed a share',superseded:'replaced a proposal',withdrawn:'withdrew a proposal','payment-recorded':'recorded a payment','payment-undone':'undid a payment'};
 const kinds={new:'added an expense',revision:'edited an expense',void:'removed an expense',adjustment:'added an adjustment'};
 const verb=x=>x.kind==='auto-applied'?(kinds[x.kindOfChange]??'applied a change'):x.kind==='applied-disputed'?'disputed an applied change':x.kind==='confirmed'?(x.kindOfChange==='revision'?'confirmed an edit':x.kindOfChange==='void'?'confirmed a removal':'confirmed a change'):(labels[x.kind]??x.kind);
 const at=x=>{const d=new Date(x.at??'');return Number.isNaN(d.valueOf())?'':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(d);};
 return events.length?'<details class="line" id="activity-history" '+(limit>30?'open':'')+'><summary>Activity history ('+events.length+')</summary>'+events.slice(0,limit).map(x=>'<div class="line"><b>'+e(x.actorName??names[x.actor]??'Member')+'</b> '+e(verb(x))+(x.after?.title||x.before?.title?' · '+e(x.after?.title??x.before?.title):'')+(x.before&&x.after?' · '+cash(x.before.amount)+' → '+cash(x.after.amount):x.after?.amount||x.before?.amount?' · '+cash(x.after?.amount??x.before?.amount):'')+'<br><small>'+e(at(x))+(x.reason?' · '+e(x.reason):'')+'</small></div>').join('')+(events.length>limit?'<button type="button" data-action="show-more-history">Show older events</button>':'')+'</details>':'';
}

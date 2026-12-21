const labels={new:'added',revision:'edited',void:'removed',adjustment:'adjusted'};
export const hasDisputes=t=>(t.proposals??[]).some(p=>p.appliedDispute||p.wasDisputed||Object.values(p.decisions??{}).some(d=>d?.state==='disputed'));
export function currentChange(t,billId){return (Array.isArray(t.autoChanges)?t.autoChanges:[]).find(c=>c.billId===billId)||null;}
export function disputeButton(c,me,e){
 return c&&me&&(c.required??[]).includes(me)?'<button class="danger applied-dispute" type="button" data-action="dispute-applied" data-id="'+e(c.id)+'">Dispute change</button>':'';
}
function delta(c,names,cash,e){
 const b=c.before,a=c.after;
 if(!a)return b?cash(b.amount)+' was removed from the ledger.':'Removed from the ledger.';
 if(!b)return cash(a.amount);
 const parts=[];
 if(b.title!==a.title)parts.push('“'+e(b.title)+'” → “'+e(a.title)+'”');
 if(b.amount!==a.amount)parts.push(cash(b.amount)+' → '+cash(a.amount));
 if(b.payer!==a.payer)parts.push('Payer: '+e(names[b.payer]??'Member')+' → '+e(names[a.payer]??'Member'));
 if(b.place!==a.place)parts.push('Location updated');
 if(JSON.stringify(b.shares)!==JSON.stringify(a.shares))parts.push('Shares updated');
 return parts.join(' · ')||'Details saved';
}
function timeText(s){const d=new Date(s??'');return Number.isNaN(d.valueOf())?'':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(d);}
export function recentChanges(t,names,me,cash,e){
 const visible=[], seen=new Set();
 for(const c of t.autoChanges??[]){
  if(!['revision','void'].includes(c.kind))continue;
  visible.push({...c,live:true});seen.add(c.id);
 }
 for(const event of (t.audit??[]).slice().reverse()){
  const kind=event.kindOfChange??event.changeKind??event.proposalKind??((event.kind==='confirmed'||event.kind==='auto-applied')&&event.before?(event.after?'revision':'void'):null);
  if(!['auto-applied','confirmed','applied-disputed','auto-disputed','dispute-applied'].includes(event.kind)||!['revision','void'].includes(kind))continue;
  const id=event.changeId??event.id;
  if(seen.has(id)&&!String(event.kind).includes('disput'))continue;
  visible.push({id,kind,before:event.before,after:event.after,proposedBy:event.actor,actorName:event.actorName,at:event.at,disputed:String(event.kind).includes('disput')});
 }
 if(!visible.length)return '';
 visible.sort((a,b)=>String(b.at??'').localeCompare(String(a.at??'')));
 const render=c=>{
  const style=c.kind==='void'?'removed':'edited',title=c.after?.title??c.before?.title??'Expense';
  const verb=c.disputed?(c.kind==='void'?'Removal disputed':'Edit disputed'):(c.kind==='void'?'Removed':'Edited');
  const who=e(c.actorName??names[c.proposedBy]??'Member'), when=timeText(c.at);
  return '<article class="change-entry" data-kind="'+style+'"><div><div class="change-title"><span class="change-badge" data-kind="'+style+'">'+verb+'</span><strong>'+e(title)+'</strong></div><p class="muted">'+who+' · '+delta(c,names,cash,e)+'</p>'+(when?'<small>'+e(when)+'</small>':'')+'</div>'+(c.live&&c.kind==='void'?disputeButton(c,me,e):'')+'</article>';
 };
 return '<section class="panel changes-panel" id="recent-changes"><div class="bar"><h2>Recent edits and removals</h2></div>'+visible.slice(0,3).map(render).join('')+(visible.length>3?'<details><summary>Earlier changes</summary>'+visible.slice(3).map(render).join('')+'</details>':'')+'</section>';
}
export function disputeDialog(c,e,error=''){
 if(!c)return '';
 const label=labels[c.kind]??'changed', title=e(c.after?.title??c.before?.title??'Expense');
 return '<dialog class="roster-dialog dispute-dialog" id="applied-dispute-dialog" aria-labelledby="applied-dispute-title"><h2 id="applied-dispute-title">Dispute this change</h2><p class="lead">'+title+' was '+label+'. This pauses new settlements until the dispute is resolved. Payments already recorded stay in the history.</p><form id="applied-dispute-form" class="stack"><div><label class="label" for="applied-dispute-reason">Reason <small>(visible to the group)</small></label><input name="reason" id="applied-dispute-reason" maxlength="240" required placeholder="What should be corrected?"></div><p class="error" id="applied-dispute-error" role="status">'+e(error)+'</p><div class="actions"><button class="primary" type="submit">Dispute change</button><button type="button" data-action="close-applied-dispute">Cancel</button></div></form></dialog>';
}

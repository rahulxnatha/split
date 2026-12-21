const KEY='split.beta.saved-groups.v1', PREFIX='split.beta.identity.';
const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
export function rememberedGroups(){
 const index=read(KEY), keys=[];
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(PREFIX)&&read(k)?.me)keys.push(k.slice(PREFIX.length));}}catch{}
 return keys.map((id,i)=>({id,title:typeof index?.[id]?.title==='string'?index[id].title:'Saved group '+(i+1),known:typeof index?.[id]?.title==='string',seen:Number(index?.[id]?.seen)||0})).sort((a,b)=>b.seen-a.seen);
}
export function rememberGroup(room,title,touch=true){
 if(!room||!read(PREFIX+room)?.me||typeof title!=='string')return;
 try{const old=read(KEY), index=Object.assign(Object.create(null),old&&typeof old==='object'?old:{});
 const seen=touch?Date.now():Number(index[room]?.seen)||0;
 if(index[room]?.title===title&&!touch)return;
 index[room]={title:title.slice(0,80),seen};localStorage.setItem(KEY,JSON.stringify(index));}catch{}
}
const safe=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const letters=s=>Array.from(String(s||'Split').trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]||'').join('').toUpperCase()).slice(0,3).join('');
const groupList=active=>rememberedGroups().map(g=>'<button type="button" class="room-entry" data-room="'+safe(g.id)+'" '+(active===g.id?'aria-current="page"':'')+'><span class="room-avatar" aria-hidden="true">'+safe(letters(g.title))+'</span><span class="room-entry-label">'+safe(g.title)+'</span>'+(active===g.id?'<span class="room-entry-dot" aria-hidden="true"></span>':'')+'</button>').join('');
const newGroup='<button type="button" class="room-new" data-room="">＋ New group</button>';
export function roomHeader(header,{room,title,me,count,balanceLabel='',loading=false}){
 header.classList.toggle('room-header', Boolean(room));
 if(!room)return;
 const sub=me?me+(count?' · '+count+' '+(count===1?'member':'members'):''):loading?'':title?(count+' '+(count===1?'member':'members')+' · Viewing invite'):'';
 header.innerHTML='<div class="topbar room-pill"><button class="room-brand" type="button" '+(loading?'disabled':'data-shell="menu" aria-haspopup="dialog"')+' aria-label="Switch groups"><span class="room-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6h14M5 12h14M5 18h14"/></svg></span></button><div class="room-title">'+(loading?'<span class="skeleton-bar" style="--w:9rem;--h:17px" aria-hidden="true"></span>':'<h1 title="'+safe(title)+'">'+safe(title||'Group unavailable')+'</h1>')+(sub?'<p title="'+safe(sub)+'"><span class="room-wide-meta">'+safe(sub)+'</span><span class="room-mobile-meta">'+safe(me&&balanceLabel?me+' · '+balanceLabel:sub)+'</span></p>':'')+'</div>'+(!loading&&title?'<button type="button" class="room-refresh" data-shell="refresh" aria-label="Refresh group" title="Refresh group"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 8.5A8.6 8.6 0 0 0 5.5 6L3 8.5m0 0V4m0 4.5h4.5M4 15.5A8.6 8.6 0 0 0 18.5 18l2.5-2.5m0 0V20m0-4.5h-4.5"/></svg></button><button type="button" class="room-more" data-shell="menu" aria-haspopup="dialog" aria-label="Group options"><span aria-hidden="true">···</span></button>':'')+'</div>';
}
export function updateGroupLists(root,room){
 root.querySelectorAll('[data-group-list]').forEach(el=>{
  el.innerHTML=groupList(room)||'<p class="muted group-list-empty">Groups you join on this browser will appear here.</p>';
 });
}
export function addHomeGroups(root){
 if(!rememberedGroups().length)return;
 const el=document.createElement('section');el.className='panel home-groups';
 el.innerHTML='<h2>Your groups</h2><p class="muted">On this browser</p><div class="room-list" data-group-list></div>';
 root.querySelector('footer')?.before(el);updateGroupLists(root,null);
}
export function mountWorkspace({root,room,active,count,member,balance,balanceText,balanceDetail,viewForm,local,organizer}){
 const expenses=root.querySelector('#expenses'), settle=root.querySelector('#settlement'), reviews=root.querySelector('#reviews'), join=root.querySelector('#join'), edit=root.querySelector('#adjustment'), bill=root.querySelector('#bill'), message=root.querySelector('#message');
 const dialogActions=local?(organizer?'<button type="button" data-action="add-local">Add person to demo</button>':''):'<button type="button" data-action="copy">Copy invite link</button><a class="button-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text='+encodeURIComponent('Join our group on Split: '+location.href)+'">Share on WhatsApp</a><small>Anyone with the link can view and join this group.</small>';
 const shell=document.createElement('div');shell.className='room-shell';
 shell.innerHTML='<aside class="room-rail" aria-label="Saved groups"><div class="bar"><h2>Groups</h2>'+newGroup+'</div><div class="room-list" data-group-list></div><small class="local-note">Groups joined on this browser</small></aside><section class="room-conversation" aria-label="Group workspace"><div class="room-flow" data-flow tabindex="0"></div><div class="room-composer" data-composer><div class="room-status" data-status></div><div class="room-form-slot" data-room-form></div><div class="room-submit-slot" data-room-submit></div><div class="room-dock"><nav class="room-views" aria-label="Group actions"><button class="room-return" type="button" data-pane="expenses" hidden><span aria-hidden="true">‹</span> Back to expenses</button><button class="room-settle" type="button" data-pane="settlement">Settle up</button>'+(count?'<button class="room-review" type="button" data-pane="reviews">'+(member?'Review':'Pending')+' <span class="room-count">'+count+'</span></button>':'')+'</nav>'+(bill?'<button type="button" class="primary room-add" data-shell="compose" aria-expanded="false" aria-controls="bill"><span aria-hidden="true">+</span> Add expense</button>':'')+'</div></div></section>';
 const dlg=document.createElement('dialog');dlg.id='room-menu';dlg.setAttribute('aria-labelledby','room-menu-label');dlg.innerHTML='<div class="bar"><h2 id="room-menu-label">Groups</h2><button type="button" data-shell="close" aria-label="Close group menu">Close</button></div><div class="room-list" data-group-list></div><div class="room-menu-actions">'+newGroup+dialogActions+'<button type="button" id="install-split">Install as app</button></div>';
 const nodes=[expenses,reviews,settle];const flow=shell.querySelector('[data-flow]'), form=shell.querySelector('[data-room-form]');
 if(bill){const rule=bill.nextElementSibling;if(rule?.tagName==='HR')rule.remove();form.append(bill);}
 if(join){join.querySelector('.primary')?.insertAdjacentHTML('afterend',newGroup);form.append(join);}
 if(edit)form.append(edit);
 const submit=shell.querySelector('[data-room-submit]');
 const pinActions=formElement=>{const actions=formElement?.querySelector(':scope>.actions');if(!actions)return null;actions.querySelectorAll('button').forEach(b=>b.setAttribute('form',formElement.id));submit.append(actions);return actions;};
 const billActions=pinActions(bill),adjustActions=pinActions(edit),joinActions=pinActions(join);
 if(joinActions)joinActions.classList.add('room-join-actions');
 if(!reviews){nodes[1]=document.createElement('section');nodes[1].id='reviews';nodes[1].className='panel';nodes[1].innerHTML='<h2>Review expenses</h2><p class="lead">Nothing waiting for review.</p>';}
 nodes.forEach(el=>{if(el){el.dataset.paneContent=el.id;flow.append(el);}});
 if(balance&&nodes[2]){
 const mini=document.createElement('div');mini.className='room-settle-balance';mini.innerHTML='<div><strong>'+safe(balanceText)+'</strong><small class="room-balance-detail">'+safe(balanceDetail)+'</small></div><strong>'+safe(balance)+'</strong>';nodes[2].prepend(mini);
 }
 if(message)shell.querySelector('[data-status]').append(message);
 if(local){const note=document.createElement('small');note.className='room-demo';note.textContent='Device-only demo';shell.querySelector('[data-status]').prepend(note);}
 root.replaceChildren(shell,dlg);
 updateGroupLists(root,room);
 const sync=(pane,composer)=>{
 root.querySelectorAll('.room-dock [data-pane]').forEach(b=>{b.hidden=b.dataset.pane==='expenses'?pane==='expenses':pane!=='expenses';});
 nodes.forEach(n=>{if(n)n.hidden=n.dataset.paneContent!==pane;});
 if(bill)bill.hidden=!composer||pane!=='expenses';
 if(edit)edit.hidden=pane!=='expenses';
 if(billActions)billActions.hidden=!composer||pane!=='expenses';
 if(adjustActions)adjustActions.hidden=pane!=='expenses';
 const add=root.querySelector('[data-shell=compose]');
 if(add){add.hidden=pane!=='expenses'||Boolean(edit);add.setAttribute('aria-expanded',String(Boolean(composer&&pane==='expenses')));add.innerHTML=composer&&pane==='expenses'?'Close form':'<span aria-hidden="true">+</span> Add expense';}
 };
 sync(active,viewForm);
 return {flow,sync};
}

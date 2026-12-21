const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const cleanInviteUrl=(group,kind=null,token=null)=>{
 const url=new URL(location.pathname,location.origin);
 const p=new URLSearchParams({trip:group});if(kind&&token)p.set(kind,token);
 url.hash=p.toString();return url.href;
};
export function getTicket(){
 const p=new URLSearchParams(location.hash.slice(1));
 const invite=p.getAll('invite'),link=p.getAll('link');
 if(!invite.length&&!link.length)return null;
 const token=(invite[0]||link[0]||'').toLowerCase();
 if(invite.length+link.length!==1||!/^[a-f0-9]{64}$/.test(token))return {kind:'invalid',token:''};
 return {kind:invite.length?'invite':'link',token};
}
export function ticketMarkup({ticket,t,identity,linkError}){
 const linked=t.people.find(p=>p.id===identity?.me);
 const disabled=ticket.kind==='invalid'||linked||t.rosterVersion!==2;
 const title=ticket.kind==='link'?'Link this device':'Accept personal invite';
 const write=ticket.kind==='link'
  ? 'Use the same Split membership on this device. Your other device will stay connected.'
  : 'This invite connects you to the member your admin already added. It won’t create a second member.';
 let note=write;
 if(linked)note='This browser already belongs to '+linked.name+' in this group. Open the link on a different browser or device.';
 else if(ticket.kind==='invalid')note='This link is incomplete or invalid. Ask for a new link.';
 else if(t.rosterVersion!==2)note='Personal invites and device linking aren’t available on this server yet.';
 const button=ticket.kind==='link'?'Link this device':'Accept invite';
 return '<section class="panel roster-ticket"><h2>'+esc(title)+'</h2><p class="lead">'+esc(note)+'</p><div class="actions">'+(!disabled?'<button type="button" class="primary" data-roster="redeem">'+esc(button)+'</button>':'')+'<button type="button" data-roster="clear-ticket">Back to group</button></div><p class="error" id="ticket-error" role="status">'+esc(linkError||'')+'</p></section>';
}
function showLink(kind,value){
 if(!value)return '';
 const isMember=kind==='invite';
 return '<div class="roster-link"><label class="label" for="roster-link-'+kind+'">'+(isMember?'Personal invite link':'Private device link')+'</label><input id="roster-link-'+kind+'" type="url" readonly spellcheck="false" autocomplete="off" value="'+esc(value)+'"><div class="actions"><button type="button" class="primary" data-roster="copy-'+kind+'">Copy '+(isMember?'invite':'device')+' link</button><small>'+(isMember?'Single-use · Valid for 7 days':'Single-use · Valid for 10 minutes')+'</small></div></div>';
}
export function memberDialog({t,identity,links,error,status,local=false}){
 const me=t.people.find(p=>p.id===identity?.me);
 if(t.rosterVersion!==2||!me)return '';
 const admin=t.host===me.id;
 const form=(id,label,field,placeholder,submit,value='')=>'<form id="'+id+'" class="roster-form"><label class="label" for="'+id+'-name">'+label+'</label><div class="roster-inputrow"><input type="text" id="'+id+'-name" name="'+field+'" autocomplete="off" placeholder="'+placeholder+'" maxlength="40" required value="'+esc(value)+'"><button class="primary" type="submit">'+submit+'</button></div></form>';
 return '<dialog class="roster-dialog" id="group-members-dialog" aria-labelledby="group-members-title"><div class="bar"><h2 id="group-members-title">Group members</h2><button type="button" data-roster="done">Close</button></div><p class="error" id="roster-error" role="status">'+esc(error||status||'')+'</p>'+
 '<ul class="roster-list">'+t.people.map(person=>'<li><span class="roster-person">'+esc(person.name)+'</span><span class="roster-tags">'+(person.id===t.host?'<span class="chip">Admin</span>':'')+(person.id===me.id?'<span class="chip">You</span>':'')+(person.invited?'<span class="chip">Not joined</span>':'')+'</span>'+(admin&&person.invited&&!local?'<button type="button" data-roster="reissue" data-member-id="'+esc(person.id)+'">New invite</button>':'')+'</li>').join('')+'</ul>'+
 (admin?'<section class="roster-area"><h3>Add someone to the group</h3><p class="muted">You can include them in an expense right away. They can review their share once they claim their invite.</p>'+form('roster-add','Member name','name','e.g. Asha',local?'Add demo member':'Create invite')+showLink('invite',links.invite)+'</section>':'')+
 '<section class="roster-area">'+form('roster-name','Your display name','name','Type your name','Save name',me.name)+'</section>'+
 '<section class="roster-area"><h3>Link another device</h3>'+ (local?'<p class="muted">Connect the separate beta backend to send personal invites or link a second device.</p>':'<p class="muted">Create a one-time link and open it on your other device. Keep it private.</p><button type="button" data-roster="link">'+(links.link?'Replace device link':'Create device link')+'</button>'+showLink('link',links.link))+'</section></dialog>';
}

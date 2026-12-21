export const id=()=>globalThis.crypto.randomUUID().replaceAll('-','');
export const clean=(s,n=80)=>typeof s==='string'?s.trim().slice(0,n):'';
export function toPaise(s){const v=String(s).trim();if(!/^\d{1,8}(\.\d{1,2})?$/.test(v))throw Error('Enter a valid amount, up to two decimal places.');const [a,b='']=v.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export function equal(total, names){const n=names.length;if(!n)throw Error('Choose at least one person.');return names.map((person,i)=>({person,amount:Math.floor(total/n)+(i<total%n?1:0)}));}
export function calculate(t){
 const p=Object.fromEntries(t.people.map(x=>[x.id,{id:x.id,name:x.name,paid:0,share:0,sent:0,received:0,details:[]}]));
 for(const b of t.bills){p[b.payer].paid+=b.amount;for(const s of b.shares){p[s.person].share+=s.amount;p[s.person].details.push({title:b.title,amount:s.amount});}}
 for(const a of t.payments){p[a.from].sent+=a.amount;p[a.to].received+=a.amount;}
 const people=Object.values(p);for(const a of people)a.net=a.paid-a.share+a.sent-a.received;
 const order=(a,b)=>b.left-a.left||a.id.localeCompare(b.id);
 let owe=people.filter(x=>x.net<0).map(x=>({id:x.id,left:-x.net})),get=people.filter(x=>x.net>0).map(x=>({id:x.id,left:x.net})),transfers=[];
 while(owe.length&&get.length){owe.sort(order);get.sort(order);const a=owe[0],b=get[0],amount=Math.min(a.left,b.left);transfers.push({from:a.id,to:b.id,amount,remainingBefore:a.left,recipientBefore:b.left});if(!(a.left-=amount))owe.shift();if(!(b.left-=amount))get.shift();}
 return {people,transfers};}
export function create(name,owner){name=clean(name);owner=clean(owner,40);if(!name||!owner)throw Error('Enter a trip name and your name.');const host=id();return {title:name,people:[{id:host,name:owner}],bills:[],payments:[],host,version:0};}
export function apply(t,actor,op,v={}){
 if(op==='join'){const name=clean(v.name,40);if(!name)throw Error('Enter your name.');if(t.people.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw Error('That name is already in use. Try your name with an initial.');if(t.people.length>=36)throw Error('This trip has reached 36 people.');const uid=id();t.people.push({id:uid,name});return uid;}
 if(!t.people.some(x=>x.id===actor))throw Error('Join this trip before editing.');
 if(op==='bill'){const title=clean(v.title),place=clean(v.place),payer=v.payer,amount=v.amount;const everyone=t.people.map(p=>p.id);if(!title||!everyone.includes(payer)||!Number.isSafeInteger(amount)||amount<1||amount>9999999999)throw Error('Check the expense name, amount and payer.');
 if(!Array.isArray(v.shares)||!v.shares.length||v.shares.length>everyone.length||new Set(v.shares.map(s=>s.person)).size!==v.shares.length||v.shares.some(s=>!everyone.includes(s.person)||!Number.isSafeInteger(s.amount)||s.amount<0)||v.shares.reduce((a,s)=>a+s.amount,0)!==amount)throw Error('The selected shares must add up to the full amount.');
 if(t.payments.length)throw Error('Remove recorded settlements before changing expenses.');
 const existing=t.bills.find(x=>x.id===v.id);if(v.id&&!existing)throw Error('This expense no longer exists.');if(existing&&existing.author!==actor&&actor!==t.host)throw Error('Only the author or organizer can edit this expense.');if(!existing&&t.bills.length>=500)throw Error('This trip has reached 500 expenses.');
 const bill={id:existing?.id??id(),title,place,payer,amount,shares:v.shares,author:existing?.author??actor,when:existing?.when??new Date().toISOString().slice(0,10)};if(existing)t.bills[t.bills.indexOf(existing)]=bill;else t.bills.push(bill);
 }else if(op==='remove-bill'){if(t.payments.length)throw Error('Remove recorded settlements before changing expenses.');const b=t.bills.find(b=>b.id===v.id);if(!b||b.author!==actor&&actor!==t.host)throw Error('Only the author or organizer can remove this expense.');t.bills=t.bills.filter(b=>b.id!==v.id);
 }else if(op==='pay'){const p=calculate(t).transfers.find(p=>p.from===v.from&&p.to===v.to&&p.amount===v.amount);if(!p||![p.from,p.to,t.host].includes(actor))throw Error('This suggestion changed or you are not a party to it. Refresh and try again.');t.payments.push({...p,id:id(),author:actor});
 }else if(op==='undo-pay'){const p=t.payments.find(p=>p.id===v.id);if(!p||![p.author,t.host].includes(actor))throw Error('Only the recorder or organizer can undo this payment.');t.payments=t.payments.filter(p=>p.id!==v.id);
 }else throw Error('Unknown action.');
}
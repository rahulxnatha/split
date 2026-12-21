const controllers = new WeakMap();
let sequence = 0;
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function avatar(name, small = false) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();
  const el = node('span', 'choice-avatar' + (small ? ' choice-avatar-small' : ''), initials);
  el.setAttribute('aria-hidden', 'true');
  return el;
}
export function closeChoices(root) {
  root.querySelectorAll('select').forEach(select => controllers.get(select)?.());
}
export function enhanceChoices(root) {
  if (typeof HTMLElement.prototype.showPopover !== 'function') return;
  root.querySelectorAll('select').forEach(select => {
    if (select.multiple || select.disabled || !select.options.length || controllers.has(select)) return;
    const options = [...select.options];
    const valid = options.map((option, index) => ({option,index})).filter(({option}) => !option.disabled && (!select.required || option.value));
    const single = valid.length === 1 && valid[0].option.selected;
    const person = select.id === 'payer' || select.name === 'credit' || select.name === 'debit';
    const label = select.getAttribute('aria-label') || select.labels?.[0]?.textContent.trim() || 'Choose an option';
    const wrap = node('div', 'choice-wrap' + (select.id === 'view' ? ' choice-compact' : ''));
    const trigger = node(single ? 'div' : 'button', 'choice-trigger' + (single ? ' choice-static' : ''));
    const menu = node('div','choice-menu');
    menu.id = 'split-list-' + (++sequence);
    menu.setAttribute('popover','manual');
    menu.setAttribute('role','listbox');
    menu.setAttribute('aria-label',label);
    const items = [];
    let listeners;
    const close = (restore = false) => {
      if (menu.matches(':popover-open')) menu.hidePopover();
      listeners?.abort();
      if (!single) trigger.setAttribute('aria-expanded','false');
      if (restore) trigger.focus({preventScroll:true});
    };
    const refresh = () => {
      const option = select.selectedOptions[0];
      const value = option?.textContent?.trim() || 'Choose an option';
      const textPart = node('span','choice-title',value);
      trigger.replaceChildren();
      if (person && option?.value) trigger.append(avatar(value));
      trigger.append(textPart);
      trigger.setAttribute('aria-label',label + ': ' + value);
      if (single) trigger.setAttribute('role','group');
      else {
        const icon = node('span','choice-chevron');
        icon.setAttribute('aria-hidden','true');
        trigger.append(icon);
      }
      items.forEach(({button,index}) => button.setAttribute('aria-selected', String(index === select.selectedIndex)));
      if (select.validity.valid) trigger.removeAttribute('aria-invalid');
    };
    controllers.set(select,close);
    select.after(wrap);
    wrap.append(trigger);
    select.classList.add('choice-native');
    select.setAttribute('tabindex','-1');
    select.setAttribute('aria-hidden','true');
    if (single) { refresh(); return; }
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-controls',menu.id);
    trigger.setAttribute('aria-expanded','false');
    wrap.append(menu);
    menu.append(node('div','choice-caption',label));
    const choose = index => {
      const previous = select.selectedIndex;
      select.selectedIndex = index;
      refresh();
      close(true);
      if (index !== previous) {
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
    };
    for (const {option,index} of valid) {
      const value = option.textContent.trim();
      const button = node('button','choice-option');
      button.type = 'button';button.tabIndex = -1;button.setAttribute('role','option');
      if (person) button.append(avatar(value,true));
      button.append(node('span','choice-title',value));
      const check = node('span','choice-check','✓');
      check.setAttribute('aria-hidden','true');
      button.append(check);
      button.addEventListener('click',()=>choose(index));
      menu.append(button);
      items.push({button,index,value});
    }
    const place = () => {
      const rect = trigger.getBoundingClientRect(), viewport = window.visualViewport;
      const x = viewport?.offsetLeft ?? 0, y = viewport?.offsetTop ?? 0;
      const vw = viewport?.width ?? document.documentElement.clientWidth, vh = viewport?.height ?? document.documentElement.clientHeight;
      const margin = 10, gap = 6, above = rect.top - y - margin, below = y + vh - rect.bottom - margin;
      const width = Math.min(Math.max(rect.width,172), vw - margin * 2);
      const useAbove = above > below && below < Math.min(menu.scrollHeight + gap, 260);
      const max = Math.min(330,Math.max(72,(useAbove ? above : below) - gap));
      const left = Math.max(x + margin, Math.min(rect.left, x + vw - width - margin));
      const top = useAbove ? rect.top - Math.min(menu.scrollHeight + 2,max) - gap : rect.bottom + gap;
      Object.assign(menu.style,{width:width+'px',maxHeight:max+'px',left:left+'px',top:Math.max(y+margin,top)+'px'});
    };
    const open = (last = false) => {
      if (!items.length || menu.matches(':popover-open')) return;
      menu.showPopover();place();
      trigger.setAttribute('aria-expanded','true');
      listeners?.abort();
      listeners = new AbortController();
      const {signal} = listeners;
      const reposition = event => { if (!(event.target instanceof Node) || !menu.contains(event.target)) place(); };
      window.addEventListener('resize',place,{signal});
      window.addEventListener('scroll',reposition,{capture:true,signal});
      window.visualViewport?.addEventListener('resize',place,{signal});
      document.addEventListener('focusin',event=>{if (!wrap.contains(event.target)) close();},{signal});
      document.addEventListener('pointerdown',event=>{if (!wrap.contains(event.target)) close();},{capture:true,signal});
      (items.find(item=>item.index === select.selectedIndex) ?? items.at(last ? -1 : 0))?.button.focus({preventScroll:true});
    };
    menu.addEventListener('toggle',event=>{
      if (event.newState === 'closed' && !menu.matches(':popover-open')) {
        listeners?.abort();trigger.setAttribute('aria-expanded','false');
      }
    });
    trigger.addEventListener('click',()=>menu.matches(':popover-open') ? close(true) : open());
    trigger.addEventListener('keydown',event=>{
      if (['ArrowDown','ArrowUp'].includes(event.key)) { event.preventDefault();open(event.key==='ArrowUp'); }
    });
    let keys='', lastKey=0;
    menu.addEventListener('keydown',event=>{
      const i = items.findIndex(item=>item.button === document.activeElement);
      let next;
      if (event.key==='Escape'){event.preventDefault();close(true);return;}
      if (event.key==='ArrowDown') next=Math.min(items.length-1,i+1);
      else if (event.key==='ArrowUp') next=Math.max(0,i-1);
      else if (event.key==='Home') next=0;
      else if (event.key==='End') next=items.length-1;
      else if (event.key.length===1 && event.key!==' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now=performance.now();const char=event.key.toLocaleLowerCase();
        keys=(now-lastKey < 550 ? keys : '')+char;lastKey=now;
        const ordered=items.slice(i+1).concat(items.slice(0,i+1));
        const item=ordered.find(entry=>entry.value.toLocaleLowerCase().startsWith(keys)) ?? ordered.find(entry=>entry.value.toLocaleLowerCase().startsWith(char));
        if(item) next=items.indexOf(item);
      }
      if (next!==undefined){event.preventDefault();items[next]?.button.focus({preventScroll:true});items[next]?.button.scrollIntoView({block:'nearest'});}
    });
    select.addEventListener('focus',()=>trigger.focus({preventScroll:true}));
    select.addEventListener('change',refresh);
    select.addEventListener('invalid',event=>{event.preventDefault();trigger.setAttribute('aria-invalid','true');trigger.focus();open();});
    refresh();
  });
}

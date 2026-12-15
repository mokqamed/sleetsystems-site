// Availability belongs to the New York schedule. Treat each YYYY-MM-DD as
// a calendar date even when the visitor's device is in another time zone.
const asDate=key=>new Date(key+'T00:00:00Z');
const monthLabel=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const dayLabel=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const monthOf=key=>key.slice(0,7);
export function monthDays(month) {
  const [year,number]=month.split('-').map(Number);
  const count=new Date(Date.UTC(year,number,0)).getUTCDate();
  return Array.from({length:count},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
}

export function availableDates(days,preferred) {
  const open=new Map(days.filter(day=>day.slots.some(time=>!time.busy)).map(day=>[day.key,day]));
  const keys=[...open.keys()].sort();
  const months=[...new Set(keys.map(monthOf))];
  return {open,keys,months,selected:open.has(preferred)?preferred:keys[0]};
}

export function createCalendar(panel,onSelect) {
  const grid=panel.querySelector('#days');
  const label=panel.querySelector('#month');
  const previous=panel.querySelector('#prev-month');
  const next=panel.querySelector('#next-month');
  const remembered=new Map();
  let dates,selected;

  function choose(key,focus=false) {
    const month=monthOf(key);
    const changed=!selected || monthOf(selected)!==month || !grid.childElementCount;
    selected=key;
    remembered.set(month,key);
    if(changed){
      const position=dates.months.indexOf(month);
      previous.disabled=position===0;
      next.disabled=position===dates.months.length-1;
      label.textContent=monthLabel.format(asDate(key));
      const buttons=monthDays(month).map((date,index)=>{
        const button=document.createElement('button');
        button.type='button';
        button.textContent=String(index+1);
        button.dataset.date=date;
        button.setAttribute('aria-label',dayLabel.format(asDate(date)));
        button.disabled=!dates.open.has(date);
        if(!index)button.style.gridColumnStart=String(asDate(date).getUTCDay()+1);
        button.addEventListener('click',()=>choose(date));
        return button;
      });
      grid.replaceChildren(...buttons);
    }
    for(const button of grid.children){
      const current=button.dataset.date===selected;
      button.setAttribute('aria-pressed',String(current));
      button.tabIndex=current?0:-1;
      if(current && focus)button.focus();
    }
    onSelect(dates.open.get(selected));
  }

  function moveMonth(delta) {
    const month=dates.months[dates.months.indexOf(monthOf(selected))+delta];
    if(month)choose(remembered.get(month)||dates.keys.find(key=>monthOf(key)===month),true);
  }
  previous.onclick=()=>moveMonth(-1);
  next.onclick=()=>moveMonth(1);
  grid.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    const {keys}=dates;
    const index=keys.indexOf(selected);
    let key;
    switch(event.key) {
      case 'ArrowLeft':key=keys[index-1];break;
      case 'ArrowRight':key=keys[index+1];break;
      case 'Home':key=keys.find(k=>monthOf(k)===monthOf(selected));break;
      case 'End':key=keys.filter(k=>monthOf(k)===monthOf(selected)).at(-1);break;
      case 'ArrowUp':
      case 'ArrowDown': {
        const date=asDate(selected), down=event.key==='ArrowDown';
        date.setUTCDate(date.getUTCDate()+(down?7:-7));
        const target=date.toISOString().slice(0,10);
        key=down ? keys.find(k=>k>=target) : keys.filter(k=>k<=target).at(-1);
        break;
      }
      default:return;
    }
    event.preventDefault();
    if(key)choose(key,true);
  });

  return function setDays(days,keepDate) {
    dates=availableDates(days,keepDate?selected:undefined);
    remembered.clear();
    grid.replaceChildren();
    panel.hidden=!dates.selected;
    if(dates.selected)choose(dates.selected);
    else {selected=undefined;onSelect(null)}
  };
}

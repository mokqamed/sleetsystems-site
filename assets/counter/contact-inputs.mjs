// Keep a leading US country code separate when pasting or autofilling.
// Never quietly turn an oversized or malformed value into a different number.
export function formatPhone(raw) {
  const cleaned=raw.trim();
  if(!/^(?:\+1)?[ ().\d-]*$/.test(cleaned))return raw;
  let digits=cleaned.replace(/\D/g,'');
  if(digits.length>11 || (digits.length===11 && digits[0]!=='1'))return raw;
  if(cleaned.startsWith('+1')&&digits.length<11)return raw;
  if(digits.length===11)digits=digits.slice(1);
  if(!digits)return '';
  let result='('+digits.slice(0,3);
  if(digits.length>=3)result+=') ';
  if(digits.length>3)result+=digits.slice(3,6);
  if(digits.length>6)result+='-'+digits.slice(6);
  return result;
}

export function bindPhone(field) {
  function format(event) {
    const raw=field.value;
    const value=formatPhone(raw);
    if(value!==raw){
      const cursor=field.selectionStart;
      const tail=raw.slice(cursor).replace(/\D/g,'').length;
      field.value=value;
      // Keep an edit in the middle anchored to the same digit, even across punctuation.
      let index=value.length, remaining=tail;
      while(index>0 && remaining>0){
        if(/\d/.test(value[--index]))remaining--;
      }
      if(event?.inputType==='deleteContentBackward'&&tail) {
        while(index>0 && /\D/.test(value[index-1]))index--;
      }
      field.setSelectionRange(index,index);
    }
    field.setCustomValidity(value && !/^\(\d{3}\) \d{3}-\d{4}$/.test(value)
      ? 'Enter a 10-digit US phone number with area code.' : '');
  }
  // Backspace over ") " and "-" should erase a digit, not reinsert punctuation forever.
  field.addEventListener('beforeinput',event=>{
    if(field.selectionStart!==field.selectionEnd||!event.cancelable)return;
    const pos=field.selectionStart;
    if(event.inputType==='deleteContentBackward'){
      const end=field.value.slice(0,pos).match(/\d\D+$/);
      if(end)field.setSelectionRange(end.index,pos);
    }else if(event.inputType==='deleteContentForward'){
      const start=field.value.slice(pos).match(/^\D+\d/);
      if(start)field.setSelectionRange(pos,pos+start[0].length);
    }
  });
  field.addEventListener('input',format);
  field.addEventListener('change',format);
  format();
}

// A single mailbox that the owner can also use for a follow-up.
export function contactEmail(value) {
  return typeof value==='string' && value.length<=180 && value.indexOf('@')<=64 &&
    /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
}

export function bindEmail(field,shortcut) {
  function refresh(){
    shortcut.hidden=field.value.includes('@');
    field.setCustomValidity(field.value && !contactEmail(field.value)
      ? 'Enter a full email address, like you@yourstore.com.' : '');
  }
  shortcut.addEventListener('click',()=>{
    field.focus();
    if(!field.value.includes('@')&&field.value.length<field.maxLength){
      field.value+='@';
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  field.addEventListener('input',refresh);
  field.addEventListener('change',refresh);
  refresh();
}

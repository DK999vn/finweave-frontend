import {useLayoutEffect,useRef,useState} from 'react';
import type {InputHTMLAttributes} from 'react';
import './planning.css';

export const moneyDigits = (value: string) => value.replace(/\s*VND\s*/gi, '').replace(/[.,\s₫đ]/g, '');
export const groupedMoney = (value: string) => value.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function MoneyInput({value,onValueChange,inputRef,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'type'>&{value:string;onValueChange:(value:string)=>void;inputRef?:(input:HTMLInputElement|null)=>void}){
 const ref=useRef<HTMLInputElement|null>(null);
 const [draft,setDraft]=useState<string|null>(null);
 const [cursor,setCursor]=useState<{digits:number;sequence:number}|null>(null);
 const composing=useRef(false);
 useLayoutEffect(()=>{
  if(!cursor||!ref.current||composing.current)return;
  const input=ref.current;let seen=0,pos=0;
  for(;pos<input.value.length&&seen<cursor.digits;pos++)if(/\d/.test(input.value[pos]))seen++;
  input.setSelectionRange(pos,pos);
 },[value,cursor]);
 const displayValue=draft!==null?draft:/^\d*$/.test(value)?groupedMoney(value):value;
 const normalize=(rawInput:string,caret:number|null)=>{
  const raw=moneyDigits(rawInput);
  if(!/^\d*$/.test(raw))return;
  const next=raw.replace(/^0+(?=\d)/,'');
  if(caret!==null&&caret<rawInput.length){
   const before=rawInput.slice(0,caret);
   setCursor(prev=>({digits:(before.match(/\d/g)||[]).length,sequence:(prev?.sequence??0)+1}));
  }else{
   setCursor(null);
  }
  onValueChange(next);
 };
 return <div className="money-input" title={/^\d{4,}$/.test(value)?`= ${groupedMoney(value)} ₫`:undefined}>
  <input
   {...props}
   ref={node=>{ref.current=node;inputRef?.(node);}}
   type="text"
   inputMode="numeric"
   value={displayValue}
   onBlur={e=>{composing.current=false;setDraft(null);setCursor(null);props.onBlur?.(e);}}
   onCompositionStart={e=>{composing.current=true;props.onCompositionStart?.(e);}}
   onCompositionEnd={e=>{composing.current=false;setDraft(null);normalize(e.currentTarget.value,null);props.onCompositionEnd?.(e);}}
   onKeyDown={e=>{
    props.onKeyDown?.(e);if(e.defaultPrevented||composing.current)return;
    const input=e.currentTarget,pos=input.selectionStart??0;
    if(pos!==input.selectionEnd)return;
    const index=e.key==='Backspace'&&input.value[pos-1]==='.'?pos-2:e.key==='Delete'&&input.value[pos]==='.'?pos+1:-1;
    if(index<0)return;
    e.preventDefault();
    const next=moneyDigits(input.value.slice(0,index)+input.value.slice(index+1)).replace(/^0+(?=\d)/,'');
    setCursor(previous=>({digits:(input.value.slice(0,index).match(/\d/g)||[]).length,sequence:(previous?.sequence??0)+1}));
    onValueChange(next);
   }}
   onChange={e=>{
    if(composing.current){setDraft(e.target.value);return;}
    normalize(e.target.value,e.target.selectionStart);
   }}
  />
  <span className="money-input-unit" aria-hidden="true">VND</span>
 </div>;
}

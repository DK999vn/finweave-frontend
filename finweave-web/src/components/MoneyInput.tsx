import {useRef,useState} from 'react';
import type {InputHTMLAttributes} from 'react';
import './planning.css';

export const moneyDigits=(value:string)=>value.replace(/\s*VND\s*/gi,'').replace(/[.,\s₫đ]/g,'');
export const groupedMoney=(value:string)=>value.replace(/^0+(?=\d)/,'').replace(/\B(?=(\d{3})+(?!\d))/g,'.');

export function MoneyInput({value,onValueChange,inputRef,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'type'>&{value:string;onValueChange:(value:string)=>void;inputRef?:(input:HTMLInputElement|null)=>void}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState<string|null>(null);
 const composing=useRef(false);
 const displayValue=draft!==null?draft:editing?value:/^\d*$/.test(value)?groupedMoney(value):value;
 const normalize=(rawInput:string)=>{
  const raw=moneyDigits(rawInput);
  if(!/^\d*$/.test(raw))return;
  onValueChange(raw.replace(/^0+(?=\d)/,''));
 };
 return <div className="money-input" title={/^\d{4,}$/.test(value)?`= ${groupedMoney(value)} ₫`:undefined}>
  <input
   {...props}
   ref={node=>{inputRef?.(node);}}
   type="text"
   inputMode="numeric"
   value={displayValue}
   onBlur={e=>{composing.current=false;setDraft(null);setEditing(false);props.onBlur?.(e);}}
   onCompositionStart={e=>{composing.current=true;setEditing(true);props.onCompositionStart?.(e);}}
   onCompositionEnd={e=>{composing.current=false;setDraft(null);normalize(e.currentTarget.value);props.onCompositionEnd?.(e);}}
   onChange={e=>{
    if(!editing)setEditing(true);
    if(composing.current){setDraft(e.target.value);return;}
    normalize(e.target.value);
   }}
  />
  <span className="money-input-unit" aria-hidden="true">VND</span>
 </div>;
}

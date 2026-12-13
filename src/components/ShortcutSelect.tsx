import {Children,isValidElement,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {ChangeEvent,KeyboardEvent,ReactElement,ReactNode,SelectHTMLAttributes} from 'react';
import {createPortal} from 'react-dom';
import {ChevronDown} from 'lucide-react';
import {useShortcuts} from '@/lib/shortcuts';

/**
 * Drop-in replacement for <select> with keyboard shortcuts that work while the list is open.
 *
 * A native <select> cannot do that: on Windows, once its list is open the key presses go to the
 * browser's own popup and never reach the page. This list is drawn by the app instead, so:
 * - the shortcut keys (1-9 by default, set in Settings) pick a choice whether the list is open or closed;
 * - typing letters searches ("sh" -> Shirt, Shorts), and the shortcut keys then pick from the matches;
 * - arrows, Enter, Escape, Tab and the mouse work as usual.
 * The props match <select>: value, onChange(e => e.target.value), required, disabled and <option> children.
 */
type Option={value:string;label:ReactNode;text:string;disabled:boolean};
const textOf=(node:ReactNode):string=>{if(node==null||typeof node==='boolean')return '';if(typeof node==='string'||typeof node==='number')return String(node);if(Array.isArray(node))return node.map(textOf).join('');if(isValidElement(node))return textOf((node.props as {children?:ReactNode}).children);return ''};
const norm=(s:string)=>s.toLocaleLowerCase().replace(/\s+/g,' ').trim();
/** Search order: names starting with the typed text, then a word starting with it, then anywhere. */
const rankOf=(text:string,query:string)=>{const t=norm(text),q=norm(query);return t.startsWith(q)?0:t.split(/[\s/(&-]+/).some(w=>w.startsWith(q))?1:2};

export function ShortcutSelect({children,value,onChange,onKeyDown,required,disabled,className='',id,name,...rest}:SelectHTMLAttributes<HTMLSelectElement>){
  const{shortcuts}=useShortcuts();
  const options=useMemo(()=>{const list:Option[]=[];const walk=(nodes:ReactNode)=>Children.forEach(nodes,child=>{if(!isValidElement(child))return;if(child.type==='option'){const p=(child as ReactElement<{value?:string|number;children?:ReactNode;disabled?:boolean}>).props;const label=p.children;list.push({value:String(p.value??textOf(label)),label,text:textOf(label),disabled:Boolean(p.disabled)})}else if(child.type==='optgroup')walk((child.props as {children?:ReactNode}).children)});walk(children);return list},[children]);
  const current=String(value??'');
  const selected=options.find(o=>o.value===current)??options[0];
  const[open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0),[rect,setRect]=useState<DOMRect>();
  const trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null),listId=useId();
  // Choices that can be picked: not disabled and not the empty "Choose..." placeholder.
  const pickable=options.filter(o=>!o.disabled&&o.value!=='');
  const visible=query?pickable.filter(o=>norm(o.text).includes(norm(query))).map((o,i)=>({o,i,rank:rankOf(o.text,query)})).sort((x,y)=>x.rank-y.rank||x.i-y.i).map(x=>x.o):pickable;
  const keyFor=(index:number)=>shortcuts[index];

  function choose(option:Option|undefined){
    if(!option||option.disabled)return;
    setOpen(false);setQuery('');trigger.current?.focus();
    if(option.value===current)return;
    const target={value:option.value,name:name??''};
    onChange?.({target,currentTarget:target,type:'change'} as unknown as ChangeEvent<HTMLSelectElement>);
  }
  function openMenu(initialQuery=''){
    if(disabled)return;
    setQuery(initialQuery);setRect(trigger.current?.getBoundingClientRect());
    const at=initialQuery?0:Math.max(0,pickable.findIndex(o=>o.value===current));setActive(at);setOpen(true);
  }
  function close(){setOpen(false);setQuery('')}

  function handleKey(event:KeyboardEvent<HTMLButtonElement>){
    onKeyDown?.(event as unknown as KeyboardEvent<HTMLSelectElement>);
    if(event.defaultPrevented||disabled||event.ctrlKey||event.metaKey||event.altKey)return;
    const key=event.key;
    const shortcut=key.length===1?shortcuts.findIndex(k=>k.toLocaleLowerCase()===key.toLocaleLowerCase()):-1;
    if(shortcut>=0){const list=open?visible:pickable;if(list[shortcut]){event.preventDefault();choose(list[shortcut]);return}}
    if(key==='ArrowDown'||key==='ArrowUp'){event.preventDefault();if(!open){openMenu();return}const step=key==='ArrowDown'?1:-1;setActive(a=>Math.min(Math.max(0,a+step),Math.max(0,visible.length-1)));return}
    if(key==='Enter'||(key===' '&&!query)){event.preventDefault();if(open)choose(visible[active]);else openMenu();return}
    if(key==='Escape'){if(open){event.preventDefault();event.stopPropagation();close()}return}
    if(key==='Tab'){if(open&&visible[active]&&query)choose(visible[active]);else close();return}
    if(key==='Backspace'){if(open){event.preventDefault();setQuery(q=>q.slice(0,-1));setActive(0)}return}
    if(key.length===1&&key!==' '||key===' '&&query){event.preventDefault();if(!open)openMenu(key);else{setQuery(q=>q+key);setActive(0)}}
  }

  // Close on outside click; keep the list attached to the field when the page or a modal scrolls.
  useEffect(()=>{if(!open)return;const down=(e:MouseEvent)=>{const t=e.target as Node;if(!trigger.current?.contains(t)&&!menu.current?.contains(t))close()};const move=(e:Event)=>{if(menu.current?.contains(e.target as Node))return;setRect(trigger.current?.getBoundingClientRect())};document.addEventListener('mousedown',down);window.addEventListener('scroll',move,true);window.addEventListener('resize',move);return()=>{document.removeEventListener('mousedown',down);window.removeEventListener('scroll',move,true);window.removeEventListener('resize',move)}},[open]);
  useLayoutEffect(()=>{if(open)menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:'nearest'})},[open,active,query]);

  const below=rect?window.innerHeight-rect.bottom:0,maxHeight=Math.min(340,Math.max(160,(below>260||!rect?below:rect.top)-16));
  const style=rect?{left:rect.left,minWidth:rect.width,maxWidth:Math.max(rect.width,420),...(below>260||rect.top<below?{top:rect.bottom+4}:{bottom:window.innerHeight-rect.top+4}),maxHeight}:undefined;
  const isPlaceholder=!selected||selected.value==='';

  return <div className={`select-field ${className}`}>
    {/* Hidden real <select> keeps form validation ("required") and the field's name working. */}
    <select tabIndex={-1} aria-hidden="true" className="select-native" name={name} required={required} disabled={disabled} value={current} onChange={()=>undefined} onFocus={()=>trigger.current?.focus()}>{options.map(o=><option key={o.value} value={o.value} disabled={o.disabled}>{o.text}</option>)}</select>
    <button ref={trigger} id={id} type="button" className={`input select-trigger${isPlaceholder?' placeholder':''}`} disabled={disabled} role="combobox" aria-expanded={open} aria-controls={listId} aria-label={rest['aria-label']} aria-activedescendant={open&&visible[active]?`${listId}-${active}`:undefined} onClick={()=>open?close():openMenu()} onKeyDown={handleKey}>
      <span className="select-value">{selected?.label}</span><ChevronDown size={16} className="select-chevron"/>
    </button>
    {open&&rect&&createPortal(<div ref={menu} className="select-menu" style={style} role="listbox" id={listId}>
      {query&&<div className="select-search">Search: <b>{query}</b><span>{visible.length} found · Backspace to edit</span></div>}
      {visible.length?visible.map((o,i)=>{const key=keyFor(i);return <div key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value===current} data-active={i===active} className={`select-option${i===active?' active':''}${o.value===current?' selected':''}`} onMouseEnter={()=>setActive(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}><span className="select-option-label">{o.label}</span>{key&&<kbd>{key}</kbd>}</div>}):<div className="select-empty">No match for “{query}”</div>}
    </div>,document.body)}
  </div>;
}

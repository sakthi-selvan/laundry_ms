import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bold,CheckCheck,ChevronLeft,ImagePlus,Italic,Megaphone,MoreVertical,Phone,Search,Send,Square,Strikethrough,Trash2,UserRound,UsersRound,Video,X} from 'lucide-react';
import type {CampaignStatus,Customer,ShopSettings,WhatsAppConnectionStatus} from '@shared/types';
import {BRAND} from '@shared/brand';
import {MARKETING_TEMPLATES,personalize,whatsappSpans} from '@shared/marketing';
import logoMark from '../../build/brand/logo-mark.png';
import {Button,Card,Modal,PageHeader} from '@/components/ui';
import {errorMessage} from '@/lib/utils';

/** Send an offer (image and/or text) on WhatsApp to all customers who allow updates, or to chosen ones. */
export function Marketing(){
  const[customers,setCustomers]=useState<Customer[]>([]),[settings,setSettings]=useState<ShopSettings>(),[wa,setWa]=useState<WhatsAppConnectionStatus>();
  const[text,setText]=useState(''),[image,setImage]=useState<{path:string;name:string;dataUrl:string}|null>(null);
  const[mode,setMode]=useState<'all'|'selected'>('all'),[picked,setPicked]=useState<Set<string>>(new Set()),[search,setSearch]=useState('');
  const[confirm,setConfirm]=useState(false),[status,setStatus]=useState<CampaignStatus>(),[error,setError]=useState('');
  const box=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{void Promise.all([window.laundry.customers.list(''),window.laundry.settings.get(),window.laundry.marketing.status()]).then(([c,s,st])=>{setCustomers(c);setSettings(s);if(st.total)setStatus(st)});const poll=()=>window.laundry.whatsappAutomation.status().then(setWa);void poll();const timer=setInterval(poll,4000);return()=>clearInterval(timer)},[]);
  // While sending, refresh progress every second.
  useEffect(()=>{if(!status?.running)return;const timer=setInterval(()=>window.laundry.marketing.status().then(setStatus),1000);return()=>clearInterval(timer)},[status?.running]);

  const allowed=useMemo(()=>customers.filter(c=>c.whatsappOptIn),[customers]);
  const recipients=mode==='all'?allowed:allowed.filter(c=>picked.has(c.id));
  const shown=customers.filter(c=>{const q=search.trim().toLowerCase();return !q||c.name.toLowerCase().includes(q)||c.mobile.includes(q)});
  const connected=wa?.state==='connected',shop=settings?.shopName||BRAND.name;
  const sample=recipients[0]?.name||'Priya';
  const canSend=connected&&!status?.running&&recipients.length>0&&(text.trim().length>0||!!image);
  const minutes=Math.max(1,Math.round(recipients.length*6.5/60));

  function insert(before:string,after=before){const el=box.current;if(!el)return;const s=el.selectionStart,e=el.selectionEnd,chosen=text.slice(s,e)||'text';const next=text.slice(0,s)+before+chosen+after+text.slice(e);setText(next);requestAnimationFrame(()=>{el.focus();el.setSelectionRange(s+before.length,s+before.length+chosen.length)})}
  function useTemplate(id:string){const t=MARKETING_TEMPLATES.find(x=>x.id===id)!;const lang=settings?.communicationLanguage??'en';setText(lang==='ta'?t.ta:lang==='both'?`${t.en}\n\n${t.ta}`:t.en)}
  async function chooseImage(){setError('');try{const img=await window.laundry.marketing.chooseImage();if(img)setImage(img)}catch(e){setError(errorMessage(e))}}
  async function send(){setError('');try{await window.laundry.marketing.send({to:mode==='all'?'all':[...picked],text,imagePath:image?.path});setConfirm(false);setStatus(await window.laundry.marketing.status())}catch(e){setConfirm(false);setError(errorMessage(e))}}
  const toggle=(id:string)=>setPicked(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n});

  return <><PageHeader title="Marketing" subtitle="Send offers and greetings on WhatsApp to all your customers or only the ones you choose."/>
    {!connected&&<div className="alert warning market-alert"><Megaphone size={17}/> WhatsApp is not connected, so messages cannot be sent yet. <Link to="/settings">Connect WhatsApp in Settings</Link></div>}
    {error&&<div className="alert error market-alert">{error}</div>}
    {status&&(status.running||status.finishedAt)&&<CampaignProgress status={status} onStop={async()=>setStatus(await window.laundry.marketing.cancel())} onClose={()=>setStatus(undefined)}/>}
    <div className="market-grid">
      <div className="market-left">
        <Card><div className="card-title"><div><h2>Message</h2><p>Add an image, text, or both</p></div></div>
          <div className="template-chips"><span>Start from:</span>{MARKETING_TEMPLATES.map(t=><button key={t.id} type="button" onClick={()=>useTemplate(t.id)}>{t.label}</button>)}</div>
          {image?<div className="market-image"><img src={image.dataUrl} alt=""/><div><strong>{image.name}</strong><div className="market-image-actions"><Button variant="secondary" onClick={chooseImage}><ImagePlus size={16}/> Change</Button><Button variant="ghost" onClick={()=>setImage(null)}><Trash2 size={16}/> Remove</Button></div></div></div>
            :<button type="button" className="market-image-drop" onClick={chooseImage}><ImagePlus size={26}/><strong>Add an image (optional)</strong><span>Poster or offer photo. JPG, PNG or WEBP up to 5 MB</span></button>}
          <div className="format-bar"><button type="button" title="Bold" onClick={()=>insert('*')}><Bold size={15}/></button><button type="button" title="Italic" onClick={()=>insert('_')}><Italic size={15}/></button><button type="button" title="Strikethrough (e.g. old price)" onClick={()=>insert('~')}><Strikethrough size={15}/></button><span/><button type="button" className="chip" onClick={()=>{const el=box.current,at=el?.selectionStart??text.length;setText(text.slice(0,at)+'{name}'+text.slice(at))}}>+ Customer name</button><button type="button" className="chip" onClick={()=>{const el=box.current,at=el?.selectionStart??text.length;setText(text.slice(0,at)+'{shop}'+text.slice(at))}}>+ Shop name</button></div>
          <textarea ref={box} className="input market-text" value={text} onChange={e=>setText(e.target.value)} placeholder={'Type your offer…\n\nExample: Hi {name}, *Diwali Special* – 20% off on dry cleaning at {shop}!'} rows={9}/>
          <div className="market-hint"><span>{'{name}'} becomes each customer's first name. *bold* _italic_ ~strike~</span><span>{text.length}/4000</span></div>
        </Card>
        <Card><div className="card-title"><div><h2>Send to</h2><p>Only customers who allow WhatsApp updates receive offers</p></div><UsersRound/></div>
          <div className="audience"><label className={mode==='all'?'active':''}><input type="radio" checked={mode==='all'} onChange={()=>setMode('all')}/><div><strong>All customers</strong><span>{allowed.length} customers allow WhatsApp updates</span></div></label><label className={mode==='selected'?'active':''}><input type="radio" checked={mode==='selected'} onChange={()=>setMode('selected')}/><div><strong>Selected customers</strong><span>{picked.size} chosen</span></div></label></div>
          {mode==='selected'&&<div className="pick-list"><div className="pick-tools"><div className="pick-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or number"/></div><button type="button" onClick={()=>setPicked(new Set([...picked,...shown.filter(c=>c.whatsappOptIn).map(c=>c.id)]))}>Select all</button><button type="button" onClick={()=>setPicked(new Set())}>Clear</button></div>
            <div className="pick-rows">{shown.length?shown.map(c=><label key={c.id} className={c.whatsappOptIn?'':'off'}><input type="checkbox" disabled={!c.whatsappOptIn} checked={picked.has(c.id)} onChange={()=>toggle(c.id)}/><span className="pick-name">{c.name}</span><span className="pick-phone">{c.mobile}</span>{!c.whatsappOptIn&&<span className="pick-note">No WhatsApp updates</span>}</label>):<div className="pick-empty">{customers.length?'No customers match':'No customers yet'}</div>}</div></div>}
          <div className="send-row"><Button disabled={!canSend} onClick={()=>setConfirm(true)}><Send size={16}/> Send to {recipients.length} {recipients.length===1?'customer':'customers'}</Button>{!connected&&<small>Connect WhatsApp to send</small>}</div>
        </Card>
      </div>
      <div className="market-right"><div className="preview-label">Preview on the customer's phone</div><PhonePreview text={personalize(text,sample,shop)} image={image?.dataUrl} shop={shop} logo={logoMark}/><small className="preview-note">Shown for “{sample.split(' ')[0]}”. Each customer sees their own name.</small></div>
    </div>
    {confirm&&<Modal title="Send this message?" onClose={()=>setConfirm(false)} width="460px"><div className="confirm-body"><p>This sends {image&&text.trim()?'the image and message':image?'the image':'the message'} on WhatsApp to <strong>{recipients.length} {recipients.length===1?'customer':'customers'}</strong>. It takes about {minutes} {minutes===1?'minute':'minutes'}; messages go one at a time so WhatsApp does not block the number.</p><p>Keep the app open and WhatsApp connected until it finishes. You can stop it at any time.</p><div className="confirm-actions"><Button variant="ghost" onClick={()=>setConfirm(false)}>Cancel</Button><Button onClick={send}><Send size={16}/> Send now</Button></div></div></Modal>}
  </>;
}

function CampaignProgress({status,onStop,onClose}:{status:CampaignStatus;onStop:()=>void;onClose:()=>void}){
  const done=status.sent+status.failed,pct=status.total?Math.round(done/status.total*100):0;
  return <Card className="campaign"><div className="campaign-head"><div><strong>{status.running?`Sending… ${done} of ${status.total}`:status.stoppedReason?'Sending stopped':'Sent'}</strong><span>{status.sent} delivered to WhatsApp{status.failed?` · ${status.failed} not sent`:''}{status.stoppedReason?` · ${status.stoppedReason}`:''}</span></div>{status.running?<Button variant="secondary" onClick={onStop}><Square size={14}/> Stop</Button>:<button className="icon-close" onClick={onClose} title="Close"><X size={18}/></button>}</div>
    <div className="campaign-bar"><div style={{width:`${pct}%`}}/></div>
    {!status.running&&status.failures.length>0&&<details><summary>Show the {status.failures.length} not sent</summary><ul>{status.failures.map((f,i)=><li key={i}><b>{f.name}</b> {f.phone.slice(-10)} — {f.reason}</li>)}</ul></details>}{!status.running&&<Link className="campaign-results-link" to="/messages">See full results and resend to failed customers →</Link>}
  </Card>;
}

/** A WhatsApp-style phone screen showing the message as the customer will see it. */
function PhonePreview({text,image,shop,logo}:{text:string;image?:string;shop:string;logo:string}){
  const time=new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
  const empty=!text.trim()&&!image;
  return <div className="phone"><div className="phone-notch"/><div className="phone-status"><span>{time}</span><span>▮▮▮ 4G ▰</span></div>
    <div className="wa-head"><ChevronLeft size={20}/><img src={logo} alt=""/><div><strong>{shop}</strong><span>online</span></div><Video size={18}/><Phone size={17}/><MoreVertical size={18}/></div>
    <div className="wa-chat"><div className="wa-day">Today</div>
      {empty?<div className="wa-empty"><UserRound size={28}/><span>Your message will appear here as you type</span></div>
        :<div className={`wa-bubble${image?' has-image':''}`}>{image&&<img src={image} alt=""/>}{text.trim()&&<div className="wa-text">{whatsappSpans(text).map((s,i)=>{const style={fontWeight:s.bold?700:undefined,fontStyle:s.italic?'italic':undefined,textDecoration:s.strike?'line-through':undefined,fontFamily:s.mono?'Consolas,monospace':undefined};return <span key={i} style={style}>{s.text}</span>})}</div>}<div className="wa-meta">{time} <CheckCheck size={15}/></div></div>}
    </div>
    <div className="wa-input"><div>Message</div><span>🎤</span></div></div>;
}

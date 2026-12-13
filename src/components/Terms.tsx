import {useState} from 'react';
import {FileText,ShieldAlert} from 'lucide-react';
import {TERMS,TERMS_ACCEPTANCE,TERMS_DATE,TERMS_VERSION} from '@shared/terms';
import {Button,Modal} from './ui';

/** The full Terms & Conditions in a scrollable dialog. */
export function TermsDialog({onClose}:{onClose:()=>void}){
  return <Modal title="Terms & Conditions" onClose={onClose} width="760px"><div className="terms-body">
    <p className="terms-meta">Version {TERMS_VERSION} · {TERMS_DATE}</p>
    <div className="terms-accept"><ShieldAlert size={18}/><span>{TERMS_ACCEPTANCE}</span></div>
    {TERMS.map(section=><section key={section.title} className={section.title.startsWith('3.')||section.title.startsWith('6.')?'terms-key':''}><h3>{section.title}</h3><ul>{section.points.map((p,i)=><li key={i}>{p}</li>)}</ul></section>)}
    <div className="terms-actions"><Button onClick={onClose}>Close</Button></div>
  </div></Modal>;
}

/** A link that opens the terms; used on the login screen. */
export function TermsLink({label='Terms & Conditions'}:{label?:string}){
  const[open,setOpen]=useState(false);
  return <><button type="button" className="terms-link" onClick={()=>setOpen(true)}>{label}</button>{open&&<TermsDialog onClose={()=>setOpen(false)}/>}</>;
}

/** Summary card in Settings. */
export function TermsCard(){
  const[open,setOpen]=useState(false);
  return <section className="card terms-card"><div className="card-title"><div><h2>Terms & Conditions</h2><p>Version {TERMS_VERSION} · {TERMS_DATE}</p></div><Button variant="secondary" onClick={()=>setOpen(true)}><FileText size={16}/> Read full terms</Button></div>
    <ul className="terms-summary">
      <li><b>Made for you:</b> this software was developed purely for your shop, based on your instructions, and is provided as it is.</li>
      <li><b>WhatsApp / Meta:</b> it is not the official WhatsApp Business API. If WhatsApp or Meta suspends or bans your number, or takes any action or case against you, the developer is <b>not responsible</b>.</li>
      <li><b>Your responsibility:</b> the messages you send, customer permission, your data, backups, prices, bills and taxes.</li>
      <li><b>No refunds:</b> payments for the software, changes or renewals are not refundable in any situation.</li>
    </ul>
    <p className="terms-agree">{TERMS_ACCEPTANCE}</p>
    {open&&<TermsDialog onClose={()=>setOpen(false)}/>}
  </section>;
}

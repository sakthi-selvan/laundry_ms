import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,Plus,Search,WalletCards} from 'lucide-react';
import type {OrderSummary,Payment,PaymentMethod} from '@shared/types';
import {Badge,Button,Card,Empty,Field,Input,Modal,PageHeader} from '@/components/ui';
import {date,dateTime,errorMessage,money} from '@/lib/utils';

type Row=Payment&{orderNumber:string;customerName:string;tagCode?:string;mobile?:string};
const METHODS:Array<[PaymentMethod,string]>=[['cash','Cash'],['upi','UPI'],['card','Card'],['other','Other']];
const STATUS:Record<string,string>={received:'Received',ready:'Ready',collected:'Collected'};

/** Phone numbers are matched on their last 10 digits, so "+91 98765 43210" finds 9876543210. */
const digitsOf=(text:string)=>text.replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'');

/**
 * Ranks unpaid orders against what was typed: exact tag code first, then tag code starting with it,
 * then phone number, then customer name or order number.
 */
export function findOrders(orders:OrderSummary[],query:string){
  const q=query.trim().toLowerCase().replace(/^#/,'');if(!q)return orders;
  const digits=digitsOf(q);
  const score=(o:OrderSummary)=>{
    if(o.tagCode===q)return 0;
    if(/^\d+$/.test(q)&&o.tagCode.startsWith(q))return 1;
    if(digits.length>=3&&o.mobile.includes(digits))return 2;
    const name=o.customerName.toLowerCase();
    if(name.startsWith(q)||name.split(/\s+/).some(w=>w.startsWith(q)))return 3;
    if(name.includes(q)||(q.length>=4&&o.orderNumber.toLowerCase().includes(q)))return 4;
    return 9;
  };
  return orders.map(o=>[score(o),o] as const).filter(([s])=>s<9).sort((a,b)=>a[0]-b[0]).map(([,o])=>o);
}

export function Payments(){
  const[rows,setRows]=useState<Row[]>([]),[orders,setOrders]=useState<OrderSummary[]>([]),[modal,setModal]=useState(false),[historySearch,setHistorySearch]=useState(''),[notice,setNotice]=useState('');
  const load=()=>Promise.all([window.laundry.payments.list(historySearch.trim()?{search:historySearch.trim()}:{}),window.laundry.orders.list({unpaid:'1',limit:'5000'})]).then(([p,o])=>{setRows(p);setOrders(o)});
  useEffect(()=>{const timer=setTimeout(load,150);return()=>clearTimeout(timer)},[historySearch]);
  const total=rows.reduce((s,p)=>s+p.amount,0);
  return <><PageHeader title="Payments" subtitle="Record collections without overwriting payment history." actions={<Button onClick={()=>setModal(true)}><Plus size={17}/> Add payment</Button>}/>
    {notice&&<div className="alert success pay-notice" onClick={()=>setNotice('')}>{notice}</div>}
    <Card><div className="toolbar"><div className="search-box"><Search size={18}/><Input value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder="Search payments by tag code, phone, name or UPI reference"/></div><span className="record-count">{rows.length} payments · {money(total)}</span></div>
      {rows.length?<div className="table-wrap"><table><thead><tr><th>Date & time</th><th>Tag</th><th>Order</th><th>Customer</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead><tbody>{rows.map(p=><tr key={p.id}><td>{dateTime(p.createdAt)}</td><td>{p.tagCode&&<span className="tag-chip">{p.tagCode}</span>}</td><td><strong>{p.orderNumber}</strong></td><td>{p.customerName}{p.mobile&&<small className="cell-sub">{p.mobile}</small>}</td><td><Badge tone="blue">{p.method.toUpperCase()}</Badge></td><td>{p.reference||'—'}</td><td><strong>{money(p.amount)}</strong></td></tr>)}</tbody></table></div>
        :<Empty title={historySearch.trim()?'No payments match':'No payments recorded'} description={historySearch.trim()?'Try a different tag code, phone number or name.':'Advance and balance payments will appear here.'}/>}
    </Card>
    {modal&&<RecordPayment orders={orders} onClose={()=>setModal(false)} onSaved={message=>{setModal(false);setNotice(message);void load()}}/>}
  </>;
}

/** Step 1: find the order (tag code, phone, name, or browse all unpaid). Step 2: enter the amount. */
function RecordPayment({orders,onClose,onSaved}:{orders:OrderSummary[];onClose:()=>void;onSaved:(message:string)=>void}){
  const[query,setQuery]=useState(''),[active,setActive]=useState(0),[order,setOrder]=useState<OrderSummary>();
  const[amount,setAmount]=useState(0),[method,setMethod]=useState<PaymentMethod>('cash'),[reference,setReference]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const list=useRef<HTMLDivElement>(null);
  const matches=useMemo(()=>findOrders(orders,query),[orders,query]);
  const dueTotal=orders.reduce((s,o)=>s+o.balance,0);
  useEffect(()=>setActive(0),[query]);
  useEffect(()=>{list.current?.querySelector('.pay-pick.active')?.scrollIntoView({block:'nearest'})},[active]);
  const pick=(o:OrderSummary)=>{setOrder(o);setAmount(o.balance);setError('')};
  async function save(e:React.FormEvent){e.preventDefault();if(!order)return;setBusy(true);setError('');try{const saved=await window.laundry.payments.add({orderId:order.id,amount,method,reference});onSaved(`${money(amount)} saved for tag ${order.tagCode} (${order.customerName}).${saved.orderCollected?' Fully paid, so the order is now marked Collected.':` ${money(order.balance-amount)} still due.`}`)}catch(caught){setError(errorMessage(caught))}finally{setBusy(false)}}
  return <Modal title="Record payment" onClose={onClose} width="640px"><div className="pay-modal">
    {!order?<>
      <div className="pay-search"><Search size={18}/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Type tag code, phone number or customer name"
        onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setActive(a=>Math.min(a+1,matches.length-1))}else if(e.key==='ArrowUp'){e.preventDefault();setActive(a=>Math.max(a-1,0))}else if(e.key==='Enter'&&matches[active]){e.preventDefault();pick(matches[active])}}}/></div>
      <div className="pay-count">{query.trim()?`${matches.length} of ${orders.length} unpaid orders match`:`All ${orders.length} unpaid orders · ${money(dueTotal)} due · newest first`}<span>↑ ↓ to move · Enter to choose</span></div>
      <div className="pay-list" ref={list}>{matches.length?matches.map((o,i)=><button type="button" key={o.id} className={`pay-pick${i===active?' active':''}`} onMouseEnter={()=>setActive(i)} onClick={()=>pick(o)}>
        <span className="tag-chip">{o.tagCode}</span>
        <div className="pay-who"><strong>{o.customerName}</strong><small>{o.mobile} · {o.orderNumber} · {date(o.receivedAt)}</small></div>
        <Badge tone={o.status==='ready'?'purple':o.status==='collected'?'green':'blue'}>{STATUS[o.status]??o.status}</Badge>
        <div className="pay-due"><small>Due</small><strong>{money(o.balance)}</strong></div>
      </button>):<div className="pay-empty">{orders.length?`No unpaid order matches “${query.trim()}”. Check the tag code or number.`:'Every order is fully paid.'}</div>}</div>
    </>:<form className="form-stack" onSubmit={save}>
      <div className="pay-chosen"><span className="tag-chip">{order.tagCode}</span><div className="pay-who"><strong>{order.customerName}</strong><small>{order.mobile} · {order.orderNumber} · {order.itemCount} {order.itemCount===1?'item':'items'}</small></div><Button type="button" variant="ghost" onClick={()=>setOrder(undefined)}><ArrowLeft size={15}/> Change</Button></div>
      <div className="pay-figures"><div><span>Bill</span><strong>{money(order.total)}</strong></div><div><span>Paid</span><strong>{money(order.paid)}</strong></div><div className="due"><span>Balance due</span><strong>{money(order.balance)}</strong></div></div>
      <div className="form-grid"><Field label="Amount"><Input autoFocus required type="number" min="0.01" max={order.balance} step="0.01" value={amount} onChange={e=>setAmount(Number(e.target.value))}/></Field>
        <Field label="Method"><div className="method-chips">{METHODS.map(([key,label])=><button type="button" key={key} className={method===key?'active':''} onClick={()=>setMethod(key)}>{label}</button>)}</div></Field></div>
      {amount>=order.balance&&order.status!=='collected'&&<div className="pay-full">Full payment: the order will be marked <b>Collected</b>.</div>}
      {amount<order.balance&&amount>0&&<div className="pay-part">Part payment: {money(order.balance-amount)} will still be due. <button type="button" onClick={()=>setAmount(order.balance)}>Take full {money(order.balance)}</button></div>}
      <Field label="Reference (optional)"><Input value={reference} onChange={e=>setReference(e.target.value)} placeholder="UPI ref, card slip…"/></Field>
      {error&&<div className="alert error">{error}</div>}
      <div className="modal-actions"><Button variant="secondary" type="button" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy||!(amount>0)}><WalletCards size={16}/> Save {money(amount||0)}</Button></div>
    </form>}
  </div></Modal>;
}

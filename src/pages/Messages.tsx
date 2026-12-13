import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {CircleAlert,CircleCheck,Clock3,Megaphone,RefreshCw,Search,Send} from 'lucide-react';
import type {CampaignRecord,MessageRecord,MessageSummary,WhatsAppConnectionStatus} from '@shared/types';
import {Badge,Button,Card,Empty,Input,PageHeader} from '@/components/ui';
import {dateTime,errorMessage} from '@/lib/utils';

type Status=''|'sent'|'failed'|'queued';type Kind=''|'order'|'marketing';
const RANGES=[['today','Today'],['7','Last 7 days'],['30','Last 30 days']] as const;
type Range=typeof RANGES[number][0];
export const MESSAGE_LABELS:Record<string,string>={confirmation:'Order received',ready:'Ready for collection',reminder:'Collection reminder',marketing:'Marketing'};
const STATUS_BADGE:Record<string,[string,string]>={sent:['Sent','green'],failed:['Failed','red'],queued:['Waiting','amber']};

/** Start of the chosen period, in the same ISO format the database stores. */
export function rangeStart(range:Range,now=new Date()){const d=new Date(now);d.setHours(0,0,0,0);if(range!=='today')d.setDate(d.getDate()-(Number(range)-1));return d.toISOString()}

/** What to show in the Details column for one message. */
export function messageDetail(m:Pick<MessageRecord,'status'|'error'|'sentAt'>,connected:boolean){
  if(m.status==='sent')return m.sentAt?`Delivered to WhatsApp at ${dateTime(m.sentAt)}`:'Delivered to WhatsApp';
  if(m.status==='queued')return connected?'Sending…':'Waiting for WhatsApp to connect';
  return m.error||'Failed';
}

export function Messages(){
  const[range,setRange]=useState<Range>('today'),[status,setStatus]=useState<Status>(''),[kind,setKind]=useState<Kind>(''),[search,setSearch]=useState('');
  const[summary,setSummary]=useState<MessageSummary>(),[rows,setRows]=useState<MessageRecord[]>([]),[campaigns,setCampaigns]=useState<CampaignRecord[]>([]);
  const[wa,setWa]=useState<WhatsAppConnectionStatus>(),[busy,setBusy]=useState(''),[notice,setNotice]=useState<{tone:'success'|'error';text:string}>();
  const connected=wa?.state==='connected';
  const load=useCallback(async()=>{const from=rangeStart(range);const[s,h,c]=await Promise.all([window.laundry.messages.summary(from),window.laundry.messages.history({from:status==='queued'?undefined:from,status:status||undefined,kind:kind||undefined,search:search.trim()||undefined}),window.laundry.marketing.history()]);setSummary(s);setRows(h);setCampaigns(c)},[range,status,kind,search]);
  useEffect(()=>{const first=setTimeout(()=>void load(),150),timer=setInterval(()=>void load(),5000);return()=>{clearTimeout(first);clearInterval(timer)}},[load]);
  useEffect(()=>{void window.laundry.whatsappAutomation.status().then(setWa);return window.laundry.whatsappAutomation.onStatus(s=>{setWa(s);void load()})},[load]);
  const show=(next:Status,nextKind:Kind)=>{setStatus(next);setKind(nextKind)};
  async function retry(m:MessageRecord){setBusy(m.id);setNotice(undefined);try{await window.laundry.messages.retry(m.id);await load();setNotice({tone:'success',text:connected?`Sent again to ${m.customerName}. Check its status in the list.`:`Queued for ${m.customerName}. It will send when WhatsApp connects.`})}catch(caught){setNotice({tone:'error',text:errorMessage(caught)})}finally{setBusy('')}}
  async function resend(c:CampaignRecord){setBusy(c.id);setNotice(undefined);try{const r=await window.laundry.marketing.resend(c.id);setNotice({tone:'success',text:`Sending again to ${r.total} customer${r.total===1?'':'s'}. Follow it on the Marketing page.`});await load()}catch(caught){setNotice({tone:'error',text:errorMessage(caught)})}finally{setBusy('')}}
  const cards:Array<[string,number,typeof Send,string,Status,Kind]>=summary?[['Order messages sent',summary.orderSent,CircleCheck,'green','sent','order'],['Order messages failed',summary.orderFailed,CircleAlert,'red','failed','order'],['Waiting to send',summary.waiting,Clock3,'amber','queued','order'],['Marketing sent',summary.marketingSent,Megaphone,'blue','sent','marketing'],['Marketing failed',summary.marketingFailed,CircleAlert,'red','failed','marketing']]:[];
  return <><PageHeader title="WhatsApp messages" subtitle="See every message the shop sent, which failed and why, and send failed ones again." actions={<div className="range-chips">{RANGES.map(([key,label])=><button key={key} type="button" className={range===key?'active':''} onClick={()=>setRange(key)}>{label}</button>)}</div>}/>
    <div className={`wa-banner ${wa?.state??'disconnected'}`}><span className="wa-dot"/><div><strong>{connected?`WhatsApp connected${wa?.account?` · +${wa.account}`:''}`:wa?.state==='qr'?'WhatsApp is waiting for the QR code to be scanned':wa?.state==='connecting'?'Connecting to WhatsApp…':'WhatsApp is not connected'}</strong><small>{wa?.message||'Messages wait in the queue until WhatsApp connects.'}{!connected&&summary?.waiting?` · ${summary.waiting} message${summary.waiting===1?'':'s'} waiting`:''}</small></div>{!connected&&<Link className="button secondary" to="/settings">Open WhatsApp settings</Link>}</div>
    {notice&&<div className={`alert ${notice.tone}`}>{notice.text}</div>}
    <div className="metric-grid msg-metrics">{cards.map(([label,value,Icon,tone,s,k])=><button type="button" key={label} className={`card metric-card msg-metric${status===s&&kind===k?' selected':''}`} onClick={()=>status===s&&kind===k?show('',''):show(s,k)}><div className={`metric-icon ${tone}`}><Icon size={20}/></div><div><span>{label}</span><strong>{value}</strong></div></button>)}</div>
    <Card><div className="toolbar"><div className="search-box"><Search size={18}/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by tag code, customer name or phone"/></div>
      <div className="range-chips">{([['','All'],['sent','Sent'],['failed','Failed'],['queued','Waiting']] as Array<[Status,string]>).map(([key,label])=><button key={label} type="button" className={status===key?'active':''} onClick={()=>setStatus(key)}>{label}</button>)}</div>
      <div className="range-chips">{([['','Order + marketing'],['order','Order'],['marketing','Marketing']] as Array<[Kind,string]>).map(([key,label])=><button key={label} type="button" className={kind===key?'active':''} onClick={()=>setKind(key)}>{label}</button>)}</div>
      <span className="record-count">{rows.length} messages</span></div>
      {rows.length?<div className="table-wrap"><table><thead><tr><th>Time</th><th>Customer</th><th>Message</th><th>Status</th><th>Details</th><th></th></tr></thead><tbody>{rows.map(m=>{const[label,tone]=STATUS_BADGE[m.status]??[m.status,'neutral'];return <tr key={m.id}>
        <td>{dateTime(m.createdAt)}</td>
        <td>{m.customerName}<small className="cell-sub">{m.phone}</small></td>
        <td>{m.tagCode&&<span className="tag-chip small">{m.tagCode}</span>} {MESSAGE_LABELS[m.type]??m.type}{m.kind==='order'&&<small className="cell-sub">{m.source==='auto'?'Sent automatically':'Sent by staff'}</small>}</td>
        <td><Badge tone={tone}>{label}</Badge></td>
        <td className={`msg-detail ${m.status}`}>{messageDetail(m,connected)}</td>
        <td className="msg-actions">{m.kind==='order'&&m.status==='failed'&&<Button variant="secondary" disabled={busy===m.id} onClick={()=>retry(m)}><RefreshCw size={14}/> Retry</Button>}{m.orderId&&<Link className="button ghost" to={`/orders?id=${m.orderId}`}>Order</Link>}</td>
      </tr>})}</tbody></table></div>
      :<Empty title="No messages here" description={status||kind||search?'Nothing matches these filters. Try All, or a longer period.':'Messages the shop sends on WhatsApp will appear here.'}/>}
    </Card>
    <Card className="campaign-history"><div className="card-title"><div><h2>Marketing campaigns</h2><p>Every campaign with how many customers it reached.</p></div><Link className="button secondary" to="/marketing"><Megaphone size={15}/> New campaign</Link></div>
      {campaigns.length?<div className="table-wrap"><table><thead><tr><th>Started</th><th>Message</th><th>Customers</th><th>Sent</th><th>Failed</th><th>Result</th><th></th></tr></thead><tbody>{campaigns.map(c=>{const running=!c.finishedAt,notReached=c.failed;return <tr key={c.id}>
        <td>{dateTime(c.startedAt)}</td>
        <td className="campaign-text">{c.imageName&&<Badge tone="purple">Picture</Badge>} {c.message.trim()?c.message.slice(0,90)+(c.message.length>90?'…':''):<i>Picture only</i>}</td>
        <td>{c.total}</td><td><strong className="ok">{c.sent}</strong></td><td><strong className={c.failed?'bad':''}>{c.failed}</strong></td>
        <td>{running?<Badge tone="amber">Sending… {c.sent+c.failed}/{c.total}</Badge>:c.stoppedReason?<span className="muted">{c.stoppedReason}</span>:<Badge tone={c.failed?'amber':'green'}>{c.failed?'Finished with failures':'All sent'}</Badge>}</td>
        <td>{!running&&notReached>0&&<Button variant="secondary" disabled={busy===c.id||!connected} title={connected?'':'Connect WhatsApp first'} onClick={()=>resend(c)}><Send size={14}/> Resend to {notReached} failed</Button>}</td>
      </tr>})}</tbody></table></div>:<Empty title="No campaigns yet" description="Campaigns sent from the Marketing page appear here with their results."/>}
    </Card>
  </>;
}

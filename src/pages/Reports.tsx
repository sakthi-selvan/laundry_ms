import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {AlertTriangle,CalendarDays,ChevronLeft,ChevronRight,Clock,Crown,Download,IndianRupee,PackageCheck,Repeat,Shirt,ShoppingBag,TrendingDown,TrendingUp,UserPlus,Users,Wallet} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,Cell,ComposedChart,Line,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import type {AnalyticsData} from '@shared/types';
import {daysBetween,periodLabel,periodRange,shiftAnchor,todayKey,type ReportPeriod} from '@shared/report-period';
import {Badge,Button,Card,Empty,Field,Input,PageHeader} from '@/components/ui';
import {money} from '@/lib/utils';

const PERIODS:Array<[ReportPeriod,string]>=[['day','Daily'],['week','Weekly'],['month','Monthly'],['year','Yearly'],['custom','Custom']];
const per:{[k in ReportPeriod]:string}={day:'yesterday',week:'last week',month:'last month',year:'last year',custom:'previous period'};
const longDate=(key:string)=>new Date(`${key}T12:00:00`).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
const count=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`;

/** Change against the previous period: green up / red down, or "new" when there was nothing before. */
function Change({now,before,label,invert=false}:{now:number;before:number;label:string;invert?:boolean}){
  if(!before&&!now)return <small className="change flat">No change vs {label}</small>;
  if(!before)return <small className="change up">New vs {label}</small>;
  const pct=Math.round((now-before)/before*100),good=invert?pct<0:pct>0;
  if(pct===0)return <small className="change flat">Same as {label}</small>;
  return <small className={`change ${good?'up':'down'}`}>{pct>0?<TrendingUp size={13}/>:<TrendingDown size={13}/>} {Math.abs(pct)}% vs {label}</small>;
}
function Kpi({icon,label,value,children,tone='blue'}:{icon:ReactNode;label:string;value:ReactNode;children?:ReactNode;tone?:string}){return <Card className="metric-card kpi"><div className={`metric-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong>{children}</div></Card>}
function Insight({icon,title,value,detail,tone}:{icon:ReactNode;title:string;value:ReactNode;detail:ReactNode;tone:string}){return <div className={`insight ${tone}`}><div className="insight-icon">{icon}</div><div><span>{title}</span><strong>{value}</strong><small>{detail}</small></div></div>}

export function Reports(){
  const[period,setPeriod]=useState<ReportPeriod>('day'),[anchor,setAnchor]=useState(todayKey()),[custom,setCustom]=useState(()=>({from:periodRange('month',todayKey()).from,to:todayKey()})),[data,setData]=useState<AnalyticsData>(),[error,setError]=useState('');
  const range=useMemo(()=>period==='custom'?custom:periodRange(period,anchor),[period,anchor,custom]);
  useEffect(()=>{if(range.from>range.to)return;setError('');window.laundry.analytics({period,...range}).then(setData).catch(e=>setError(String(e?.message||e)))},[period,range.from,range.to]);
  const atToday=period!=='custom'&&range.to>=todayKey();
  const t=data?.totals,p=data?.previous,cmp=per[period];
  const unit=data?.trendBy==='hour'?'hour':data?.trendBy==='month'?'month':'day';
  const peakColor=(h:number)=>h===data?.peakHour?.hour?'#8cc63f':h===data?.slowHour?.hour?'#f97066':'#0b4fc4';

  return <><PageHeader title="Reports" subtitle="Sales, customers and busy times for any day, week, month or year." actions={<><Button variant="secondary" onClick={()=>window.laundry.exportReport({format:'pdf',...range,period})}><Download size={16}/> PDF</Button><Button onClick={()=>window.laundry.exportReport({format:'xlsx',...range,period})}><Download size={16}/> Excel</Button></>}/>
  <Card className="report-bar">
    <div className="period-tabs">{PERIODS.map(([key,label])=><button key={key} className={period===key?'active':''} onClick={()=>{setPeriod(key);if(key!=='custom')setAnchor(todayKey())}}>{label}</button>)}</div>
    {period==='custom'?<div className="report-filters"><Field label="From"><Input type="date" max={custom.to} value={custom.from} onChange={e=>setCustom(c=>({...c,from:e.target.value}))}/></Field><Field label="To"><Input type="date" min={custom.from} value={custom.to} onChange={e=>setCustom(c=>({...c,to:e.target.value}))}/></Field></div>
    :<div className="period-nav"><Button variant="secondary" onClick={()=>setAnchor(a=>shiftAnchor(period,a,-1))} title="Previous"><ChevronLeft size={18}/></Button><label className="period-label"><CalendarDays size={17}/><strong>{periodLabel(period,range.from,range.to)}</strong><input type="date" value={anchor} max={todayKey()} onChange={e=>e.target.value&&setAnchor(e.target.value)} aria-label="Pick a date"/></label><Button variant="secondary" disabled={atToday} onClick={()=>setAnchor(a=>shiftAnchor(period,a,1))} title="Next"><ChevronRight size={18}/></Button>{!atToday&&<Button variant="ghost" onClick={()=>setAnchor(todayKey())}>Back to {period==='day'?'today':`this ${period}`}</Button>}</div>}
  </Card>
  {error&&<div className="alert error">{error}</div>}
  {data&&t&&p&&<>
    <div className="metric-grid report kpis">
      <Kpi icon={<IndianRupee size={20}/>} label="Sales" value={money(t.sales)}><Change now={t.sales} before={p.sales} label={cmp}/></Kpi>
      <Kpi icon={<ShoppingBag size={20}/>} label="Orders" value={t.orders} tone="purple"><Change now={t.orders} before={p.orders} label={cmp}/></Kpi>
      <Kpi icon={<Users size={20}/>} label="Customers" value={t.customers} tone="green"><Change now={t.customers} before={p.customers} label={cmp}/></Kpi>
      <Kpi icon={<Wallet size={20}/>} label="Average bill" value={money(t.avgBill)} tone="amber"><Change now={t.avgBill} before={p.avgBill} label={cmp}/></Kpi>
      <Kpi icon={<PackageCheck size={20}/>} label="Collected" value={money(t.collected)} tone="green"><small className="change flat">Cash, UPI and card received</small></Kpi>
      <Kpi icon={<AlertTriangle size={20}/>} label="Unpaid on these orders" value={money(t.outstanding)} tone="red"><small className="change flat">Discounts given {money(t.discount)}</small></Kpi>
      <Kpi icon={<Shirt size={20}/>} label="Garments" value={`${t.pieces} pcs${t.kg?` + ${t.kg} kg`:''}`} tone="purple"><small className="change flat">{t.orders?`${(t.pieces/t.orders).toFixed(1)} pieces per order`:'—'}</small></Kpi>
      <Kpi icon={<UserPlus size={20}/>} label="New / returning" value={`${t.newCustomers} / ${t.returningCustomers}`} tone="blue"><small className="change flat">{t.customers?`${Math.round(t.returningCustomers/t.customers*100)}% came back`:'—'}</small></Kpi>
    </div>

    <div className="insight-grid">
      <Insight tone="good" icon={<Clock size={19}/>} title="Peak time" value={data.peakHour?.range||'—'} detail={data.peakHour?`${count(data.peakHour.orders,'order')} · ${money(data.peakHour.sales)}`:'No orders yet'}/>
      <Insight tone="bad" icon={<Clock size={19}/>} title="Slowest time" value={data.slowHour?.range||'—'} detail={data.slowHour?`${count(data.slowHour.orders,'order')} · ${money(data.slowHour.sales)} (within opening hours)`:'Needs orders in two or more hours'}/>
      {period==='day'?<>
        <Insight tone="info" icon={<Users size={19}/>} title="Customers today" value={`${t.customers}`} detail={`${t.newCustomers} new · ${t.returningCustomers} returning`}/>
        <Insight tone="info" icon={<AlertTriangle size={19}/>} title="Needs attention now" value={`${data.attention.readyCount} ready to collect`} detail={`${money(data.attention.readyBalance)} still to collect · ${data.attention.overdueCount} overdue orders`}/>
      </>:<>
        <Insight tone="good" icon={<TrendingUp size={19}/>} title="Best day" value={data.bestDay&&data.bestDay.sales>0?longDate(data.bestDay.date):'—'} detail={data.bestDay&&data.bestDay.sales>0?`${money(data.bestDay.sales)} · ${count(data.bestDay.orders,'order')} · ${count(data.bestDay.customers,'customer')}`:'No sales yet'}/>
        <Insight tone="bad" icon={<TrendingDown size={19}/>} title="Slowest day" value={data.slowestDay?longDate(data.slowestDay.date):'—'} detail={data.slowestDay?`${money(data.slowestDay.sales)} · ${count(data.slowestDay.orders,'order')}`:'—'}/>
      </>}
      {period!=='day'&&<Insight tone="info" icon={<Users size={19}/>} title={`Average per day (${data.days} days)`} value={`${data.perDay.customers} customers`} detail={`${money(data.perDay.sales)} sales · ${data.perDay.orders} orders a day`}/>}
      {period!=='day'&&<Insight tone="info" icon={<AlertTriangle size={19}/>} title="Needs attention now" value={`${data.attention.readyCount} ready to collect`} detail={`${money(data.attention.readyBalance)} still to collect · ${data.attention.overdueCount} overdue`}/>}
    </div>

    <div className="report-grid">
      <Card className="chart-card wide"><div className="card-title"><div><h2>Sales and customers by {unit}</h2><p>Bars: sales · Line: number of customers</p></div></div>
        {t.orders?<div className="chart tall"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data.trend}><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" fontSize={12}/><YAxis yAxisId="s" axisLine={false} tickLine={false} fontSize={12} tickFormatter={v=>`₹${Number(v)>=1000?`${Math.round(Number(v)/100)/10}k`:v}`}/><YAxis yAxisId="c" orientation="right" axisLine={false} tickLine={false} allowDecimals={false} fontSize={12}/><Tooltip formatter={(v,name)=>name==='Sales'||name==='Collected'?money(Number(v)):v}/><Bar yAxisId="s" name="Sales" dataKey="sales" fill="#0b4fc4" radius={[5,5,0,0]}/><Line yAxisId="c" name="Customers" dataKey="customers" stroke="#8cc63f" strokeWidth={2.5} dot={{r:3}}/><Line yAxisId="c" name="Orders" dataKey="orders" stroke="#13c6ef" strokeWidth={1.5} strokeDasharray="4 3" dot={false}/></ComposedChart></ResponsiveContainer></div>:<Empty title="No orders in this period" description="Pick another day or period with the arrows above."/>}
      </Card>
      <Card className="chart-card"><div className="card-title"><div><h2>Busy hours</h2><p>Orders taken per hour · <b className="legend good">peak</b> <b className="legend bad">slowest</b></p></div></div>
        {data.hours.length?<div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.hours}><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={11}/><YAxis axisLine={false} tickLine={false} allowDecimals={false} fontSize={12}/><Tooltip formatter={(v,name)=>name==='Orders'?v:money(Number(v))}/><Bar name="Orders" dataKey="orders" radius={[5,5,0,0]}>{data.hours.map(h=><Cell key={h.hour} fill={peakColor(h.hour)}/>)}</Bar></BarChart></ResponsiveContainer></div>:<Empty title="No orders yet" description="Busy hours appear once orders come in."/>}
      </Card>
      



      
      <Card><div className="card-title"><div><h2>Services</h2><p>By sales</p></div></div><div className="rank-list">{data.services.length?data.services.map((x,i)=><div key={x.name}><span className="rank">{i+1}</span><div><strong>{x.name}</strong><small>{[x.pieces?`${x.pieces} pcs`:'',x.kg?`${x.kg} kg`:''].filter(Boolean).join(' + ')} · {t.sales?Math.round(x.sales/t.sales*100):0}% of sales</small></div><b>{money(x.sales)}</b></div>):<span className="muted">No services yet</span>}</div></Card>
      <Card><div className="card-title"><div><h2>Payments received</h2><p>By method</p></div></div><div className="rank-list">{data.payments.length?data.payments.map((x,i)=><div key={x.method}><span className="rank">{i+1}</span><div><strong>{x.method.toUpperCase()}</strong><small>{count(x.count,'payment')} · {t.collected?Math.round(x.amount/t.collected*100):0}%</small></div><b>{money(x.amount)}</b></div>):<span className="muted">No payments yet</span>}{t.cancelled>0&&<div className="cancel-note"><AlertTriangle size={15}/> {count(t.cancelled,'order')} cancelled ({money(t.cancelledValue)}), not counted in sales</div>}</div></Card>
      {(period!=='day'&&daysBetween(range.from,range.to)>=7)?<Card className="chart-card"><div className="card-title"><div><h2>Day of the week</h2><p>Average sales on each weekday</p></div></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.weekdays}><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="day" axisLine={false} tickLine={false} fontSize={12}/><YAxis axisLine={false} tickLine={false} fontSize={12}/><Tooltip formatter={(v,name)=>name==='Orders'?v:money(Number(v))}/><Bar name="Average sales" dataKey="avgSales" fill="#13c6ef" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></Card>:<Card key="garments"><div className="card-title"><div><h2>Top garments</h2><p>By sales</p></div></div><div className="rank-list">{data.items.length?data.items.map((x,i)=><div key={x.name}><span className="rank">{i+1}</span><div><strong>{x.name}</strong><small>{[x.pieces?`${x.pieces} pcs`:'',x.kg?`${x.kg} kg`:''].filter(Boolean).join(' + ')}</small></div><b>{money(x.sales)}</b></div>):<span className="muted">No garments yet</span>}</div></Card>}
      <Card className="wide"><div className="card-title"><div><h2>Customers and their sales</h2><p>{data.customersTotal?`${count(data.customersTotal,'customer')} in this period, highest spend first`:'No customers in this period'}</p></div><Crown/></div>
        {data.customers.length?<div className="table-wrap"><table><thead><tr><th>#</th><th>Customer</th><th>Orders</th><th>Sales</th><th>Unpaid</th><th>Last visit</th><th/></tr></thead><tbody>{data.customers.map((c,i)=><tr key={c.id}><td>{i+1}</td><td><strong>{c.name}</strong><small>{c.mobile}</small></td><td>{c.orders}</td><td><strong>{money(c.sales)}</strong></td><td className={c.balance>0?'negative':''}>{money(c.balance)}</td><td>{new Date(c.lastVisit).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</td><td>{c.isNew?<Badge tone="green">New</Badge>:<Badge tone="blue"><Repeat size={11}/> Returning</Badge>}</td></tr>)}</tbody></table>{data.customersTotal>data.customers.length&&<p className="table-note">Showing the top {data.customers.length}. Export to Excel for everyone.</p>}</div>:<Empty title="No customers" description="Customers appear here when they place orders."/>}
      </Card>
      {(period!=='day'&&daysBetween(range.from,range.to)>=7)&&<Card className="full garments"><div className="card-title"><div><h2>Top garments</h2><p>By sales</p></div></div><div className="rank-list">{data.items.length?data.items.map((x,i)=><div key={x.name}><span className="rank">{i+1}</span><div><strong>{x.name}</strong><small>{[x.pieces?`${x.pieces} pcs`:'',x.kg?`${x.kg} kg`:''].filter(Boolean).join(' + ')}</small></div><b>{money(x.sales)}</b></div>):<span className="muted">No garments yet</span>}</div></Card>}
    </div>
  </>}
  </>;
}

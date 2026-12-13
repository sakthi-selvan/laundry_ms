import {useEffect,useRef,useState} from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, PlusCircle, ClipboardList, Users, WalletCards, Tags, ChartNoAxesCombined, Settings, ShieldCheck, Bell, Search, Lock, Megaphone, MessageSquareText } from 'lucide-react';
import type {OrderSummary} from '@shared/types';
import { BRAND } from '../../shared/brand';
import logoBanner from '../../build/brand/logo-banner.png';
import {useI18n} from '@/lib/i18n';
import {money} from '@/lib/utils';
import {ExpiryCountdown,initials,useAuth} from './AuthGate';
import {ErrorBoundary} from './ErrorHandling';
const items=[['/','Dashboard',LayoutDashboard],['/orders/new','New Order',PlusCircle],['/orders','All Orders',ClipboardList],['/customers','Customers',Users],['/payments','Payments',WalletCards],['/prices','Price Management',Tags],['/reports','Reports',ChartNoAxesCombined],['/marketing','Marketing',Megaphone],['/messages','Messages',MessageSquareText],['/settings','Settings',Settings],['/admin','Admin Panel',ShieldCheck]] as const;

export function Layout(){const{t}=useI18n(),{licence,lock}=useAuth();return <div className="app-shell"><aside className="sidebar"><div className="brand brand-banner"><img src={logoBanner} alt={BRAND.name}/></div><nav>{items.map(([to,label,Icon])=><NavLink key={to} to={to} end={to==='/'||to==='/orders'} className={({isActive})=>isActive?'active':''}><Icon size={19}/><span>{t(label)}</span></NavLink>)}</nav><div className="sidebar-foot"><div className="status-dot"/><div><strong>{t('Local database')}</strong><span>{t('Stored securely on this PC')}</span></div></div></aside><main><header className="topbar"><TopSearch/><div className="top-actions"><ReadyBell/><div className="avatar">{initials(BRAND.owner)}</div><div className="user"><strong>{BRAND.owner}</strong>{licence&&<ExpiryCountdown licence={licence}/>}</div><button className="lock-button" title="Lock the app" onClick={lock}><Lock size={17}/></button></div></header><div className="content"><ErrorBoundary key={location.hash}><Outlet/></ErrorBoundary></div></main></div>}

/** Search from any page: tag code, order number, customer name or phone. Enter opens the full list in All Orders. */
function TopSearch(){
  const nav=useNavigate(),[q,setQ]=useState(''),[rows,setRows]=useState<OrderSummary[]>([]),[open,setOpen]=useState(false),[active,setActive]=useState(0),box=useRef<HTMLDivElement>(null);
  useEffect(()=>{const term=q.trim();if(!term){setRows([]);return}const timer=setTimeout(()=>window.laundry.orders.list({search:term,limit:'6'}).then(r=>{setRows(r);setActive(0)}),150);return()=>clearTimeout(timer)},[q]);
  useEffect(()=>{const down=(e:MouseEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('mousedown',down);return()=>document.removeEventListener('mousedown',down)},[]);
  const go=(path:string)=>{setOpen(false);setQ('');nav(path)};
  const all=()=>q.trim()&&go(`/orders?q=${encodeURIComponent(q.trim())}`);
  return <div className="top-search" ref={box}><Search size={17}/><input value={q} placeholder="Search tag code, order, customer or phone…" onFocus={()=>setOpen(true)} onChange={e=>{setQ(e.target.value);setOpen(true)}} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setActive(a=>Math.min(a+1,rows.length))}else if(e.key==='ArrowUp'){e.preventDefault();setActive(a=>Math.max(a-1,0))}else if(e.key==='Enter'){e.preventDefault();if(rows[active])go(`/orders?id=${rows[active].id}`);else all()}else if(e.key==='Escape'){setOpen(false);(e.target as HTMLInputElement).blur()}}}/>
    {open&&q.trim()&&<div className="top-search-results">{rows.length?rows.map((o,i)=><button key={o.id} className={i===active?'active':''} onMouseEnter={()=>setActive(i)} onClick={()=>go(`/orders?id=${o.id}`)}><span className="tag-chip">{o.tagCode}</span><div><strong>{o.customerName}</strong><small>{o.orderNumber} · {o.mobile}</small></div><b>{money(o.total)}</b></button>):<div className="top-search-empty">No orders match “{q.trim()}”</div>}<button className={`see-all${active===rows.length?' active':''}`} onClick={all}>See all results in All Orders ↵</button></div>}
  </div>;
}

/** Bell: how many orders are ready and waiting to be collected. */
function ReadyBell(){
  const nav=useNavigate(),[count,setCount]=useState(0);
  useEffect(()=>{const load=()=>window.laundry.orders.list({status:'ready'}).then(r=>setCount(r.length));void load();const timer=setInterval(load,60000);return()=>clearInterval(timer)},[]);
  return <button className="bell" title={`${count} orders ready to collect`} onClick={()=>nav('/orders?status=ready')}><Bell size={19}/>{count>0&&<span className="bell-count">{count>99?'99+':count}</span>}</button>;
}

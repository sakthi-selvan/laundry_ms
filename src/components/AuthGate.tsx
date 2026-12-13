import {createContext,useContext,useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {KeyRound,LockKeyhole,ShieldAlert} from 'lucide-react';
import type {LicenseInfo} from '@shared/types';
import {BRAND} from '@shared/brand';
import logoBanner from '../../build/brand/logo-banner.png';
import {Button,Field,Input} from './ui';
import {errorMessage} from '@/lib/utils';
import {TermsLink} from './Terms';

/**
 * The app opens locked. Staff unlock it with the shop password (2547, checked in the main process).
 * When the yearly licence has run out it stays locked until it is renewed with the admin password.
 */
type Auth={licence?:LicenseInfo;lock:()=>void;refresh:()=>Promise<void>};
const AuthContext=createContext<Auth>({lock:()=>{},refresh:async()=>{}});
export const useAuth=()=>useContext(AuthContext);

export function AuthGate({children}:{children:ReactNode}){
  const[unlocked,setUnlocked]=useState(false),[licence,setLicence]=useState<LicenseInfo>();
  const refresh=async()=>{const res=await window.laundry.auth.unlock('');setLicence(res.licence)};
  useEffect(()=>{void refresh()},[]);
  // Lock as soon as the licence runs out while the app is open.
  useEffect(()=>{if(!unlocked||!licence?.expiresAt)return;const ms=new Date(licence.expiresAt).getTime()-Date.now();if(ms<=0){setUnlocked(false);return}const timer=setTimeout(()=>{setUnlocked(false);void refresh()},Math.min(ms,2**31-1));return()=>clearTimeout(timer)},[unlocked,licence?.expiresAt]);
  if(!unlocked)return <LockScreen licence={licence} onUnlocked={l=>{setLicence(l);setUnlocked(true)}} onRenewed={setLicence}/>;
  return <AuthContext.Provider value={{licence,lock:()=>setUnlocked(false),refresh}}>{children}</AuthContext.Provider>;
}

function LockScreen({licence,onUnlocked,onRenewed}:{licence?:LicenseInfo;onUnlocked:(l:LicenseInfo)=>void;onRenewed:(l:LicenseInfo)=>void}){
  const[password,setPassword]=useState(''),[admin,setAdmin]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[renewed,setRenewed]=useState('');
  const expired=licence?.status==='expired';
  async function unlock(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const res=await window.laundry.auth.unlock(password);if(res.ok)onUnlocked(res.licence);else{setError(!res.passwordOk?'Wrong password. Try again.':res.licence.status==='clock'?'The computer date looks wrong. See below.':'The licence has expired. Ask the administrator to renew it below.');setPassword('');onRenewed(res.licence)}}finally{setBusy(false)}}
  async function renew(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const l=await window.laundry.auth.renew({adminPassword:admin});onRenewed(l);setAdmin('');setRenewed(`Licence renewed until ${new Date(l.expiresAt!).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}. Enter the shop password to continue.`)}catch(caught){setError(errorMessage(caught))}finally{setBusy(false)}}
  async function resetClock(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const l=await window.laundry.auth.resetClock(admin);onRenewed(l);setAdmin('');setRenewed('Date accepted. Enter the shop password to continue.')}catch(caught){setError(errorMessage(caught))}finally{setBusy(false)}}
  async function checkAgain(){setError('');const res=await window.laundry.auth.unlock('');onRenewed(res.licence);if(res.licence.status==='clock')setError('The date is still earlier than before. Correct it in Windows first.')}
  const long=(iso?:string|null)=>iso?new Date(iso).toLocaleString('en-IN',{day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'}):'';
  return <div className="lock-screen"><div className="lock-card">
    <img className="lock-banner" src={logoBanner} alt={BRAND.name}/>
    <div className="lock-body">
      <div className="lock-user"><div className="avatar big">{initials(BRAND.owner)}</div><div><strong>{BRAND.owner}</strong><span>{licence?<ExpiryCountdown licence={licence}/>:'Checking licence…'}</span></div></div>
      {licence?.status==='clock'?<form className="form-stack" onSubmit={resetClock}>
        <div className="alert error"><ShieldAlert size={16}/> <span>This computer's date is <b>{long(new Date().toISOString())}</b>, but the app was last used on <b>{long(licence.lastSeenAt)}</b>. Set the correct date and time in Windows, then press Check again.</span></div>
        <Button type="button" variant="secondary" className="full" onClick={checkAgain}>Check again</Button>
        <Field label="If today's date above is correct, the administrator can accept it"><Input type="password" value={admin} onChange={e=>setAdmin(e.target.value)} placeholder="Admin password"/></Field>
        {error&&<div className="alert error">{error}</div>}
        <Button type="submit" className="full" disabled={busy||!admin}><KeyRound size={17}/> Accept this date</Button>
      </form>:expired?<form className="form-stack" onSubmit={renew}>
        <div className="alert error"><ShieldAlert size={16}/> The licence expired on {new Date(licence!.expiresAt!).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}. The administrator can renew it for one more year.</div>
        <Field label="Admin password"><Input autoFocus type="password" value={admin} onChange={e=>setAdmin(e.target.value)} placeholder="Admin password"/></Field>
        {error&&<div className="alert error">{error}</div>}
        <Button type="submit" className="full" disabled={busy||!admin}><KeyRound size={17}/> Renew for 1 year</Button>
      </form>:<form className="form-stack" onSubmit={unlock}>
        {renewed&&<div className="alert success">{renewed}</div>}
        <Field label="Password"><Input autoFocus type="password" inputMode="numeric" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter password"/></Field>
        {error&&<div className="alert error">{error}</div>}
        <Button type="submit" className="full" disabled={busy||!password}><LockKeyhole size={17}/> Unlock</Button>
      </form>}
      <p className="lock-terms">By unlocking and using this software you agree to the <TermsLink/>.</p>
    </div>
  </div></div>;
}

export const initials=(name:string)=>name.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase();

/** Live time left on the licence: "Licence: 364d 05:12:33 left". */
export function ExpiryCountdown({licence}:{licence:LicenseInfo}){
  const[now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
  if(licence.status==='clock')return <span className="expiry expired">Check the computer date</span>;if(!licence.expiresAt)return <span className="expiry">No licence</span>;
  const ms=new Date(licence.expiresAt).getTime()-now;
  if(ms<=0)return <span className="expiry expired">Licence expired</span>;
  const s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60,p=(n:number)=>String(n).padStart(2,'0');
  return <span className={`expiry${d<30?' soon':''}`} title={`Licence valid until ${new Date(licence.expiresAt).toLocaleString('en-IN')}`}>Licence: {d}d {p(h)}:{p(m)}:{p(sec)} left</span>;
}

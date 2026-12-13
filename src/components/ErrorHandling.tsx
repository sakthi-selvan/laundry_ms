import {Component,useEffect,useState,type ErrorInfo,type ReactNode} from 'react';
import {useRouteError} from 'react-router-dom';
import {CircleAlert,RotateCcw,X} from 'lucide-react';
import {errorMessage} from '@/lib/utils';

/** Errors that came back from the main process were already logged there. */
const fromMainProcess=(raw:string)=>raw.startsWith('Error invoking remote method');
const report=(where:string,error:unknown)=>{const raw=error instanceof Error?`${error.message}\n${error.stack??''}`:String(error);if(!fromMainProcess(raw))void window.laundry?.app?.logError(where,raw).catch(()=>undefined)};

/** Shown instead of a blank screen when a page fails to draw. */
function CrashScreen({error,onRetry}:{error:unknown;onRetry:()=>void}){
  return <div className="crash-screen"><CircleAlert size={34}/><h2>This screen stopped working</h2><p>Your saved orders, customers and payments are safe. The problem was written to the error log.</p><code>{errorMessage(error)}</code><div className="crash-actions"><button type="button" className="button primary" onClick={onRetry}><RotateCcw size={16}/> Try again</button><button type="button" className="button secondary" onClick={()=>{location.hash='#/';location.reload()}}>Go to Dashboard</button></div></div>;
}

export class ErrorBoundary extends Component<{children:ReactNode},{error:unknown}>{
  state={error:null as unknown};
  static getDerivedStateFromError(error:unknown){return {error}}
  componentDidCatch(error:unknown,info:ErrorInfo){report('Screen crashed',`${error instanceof Error?error.stack??error.message:String(error)}\n${info.componentStack??''}`)}
  render(){return this.state.error?<CrashScreen error={this.state.error} onRetry={()=>this.setState({error:null})}/>:this.props.children}
}

/** Used by the router when a page throws while loading or drawing. */
export function RouteError(){const error=useRouteError();useEffect(()=>report('Page error',error),[error]);return <CrashScreen error={error} onRetry={()=>location.reload()}/>}

type Toast={id:number;text:string};
let nextId=1;
/**
 * Safety net for every action on every page: anything that fails without the page handling it
 * (a button whose action throws, a failed print, WhatsApp, backup, export…) shows up here as a
 * readable message instead of silently doing nothing.
 */
export function ErrorToasts(){
  const[toasts,setToasts]=useState<Toast[]>([]);
  useEffect(()=>{
    const add=(error:unknown)=>{const text=friendly(error);if(!text)return;const id=nextId++;setToasts(t=>t.some(x=>x.text===text)?t:[...t.slice(-3),{id,text}]);setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),12000)};
    const onRejection=(event:PromiseRejectionEvent)=>{event.preventDefault();report('Action failed',event.reason);add(event.reason)};
    const onError=(event:ErrorEvent)=>{if(!event.error&&/ResizeObserver/.test(event.message))return;report('Script error',event.error??event.message);add(event.error??event.message)};
    window.addEventListener('unhandledrejection',onRejection);window.addEventListener('error',onError);
    const off=window.laundry?.app?.onError(message=>add(message));
    return()=>{window.removeEventListener('unhandledrejection',onRejection);window.removeEventListener('error',onError);off?.()};
  },[]);
  if(!toasts.length)return null;
  return <div className="error-toasts" role="alert">{toasts.map(t=><div key={t.id} className="error-toast"><CircleAlert size={18}/><div><strong>Something went wrong</strong><span>{t.text}</span></div><button type="button" aria-label="Close" onClick={()=>setToasts(all=>all.filter(x=>x.id!==t.id))}><X size={15}/></button></div>)}</div>;
}

/** Turns technical failures into something a shop counter can act on. */
export function friendly(error:unknown){
  const text=errorMessage(error).trim();
  if(!text||/^(AbortError|The user aborted)/.test(text))return '';
  if(/cancel(l)?ed/i.test(text)&&/print/i.test(text))return '';
  if(/printer|print/i.test(text))return `${/^printing failed/i.test(text)?text:`Printing failed: ${text}`}. Check that the printer is switched on, connected and has paper, then try again.`;
  if(/EBUSY|EPERM|EACCES/.test(text))return `${text}. The file may be open in another program (for example Excel). Close it and try again.`;
  if(/ENOSPC/.test(text))return 'The disk is full. Free some space and try again.';
  if(/ENOENT/.test(text))return `${text}. The file or folder could not be found.`;
  if(/WhatsApp/i.test(text))return `${text}. Check the WhatsApp connection in Settings.`;
  return text;
}

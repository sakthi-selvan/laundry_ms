import {useState} from 'react';
import {CheckCircle2,Download,FileSpreadsheet,TriangleAlert,Upload} from 'lucide-react';
import type {DataKind,ImportPreview} from '@shared/types';
import {Button,Modal} from './ui';
import {errorMessage,money} from '@/lib/utils';

/**
 * Export and Import buttons for a page header. Import opens the file, shows what will be added and
 * which rows have problems, and saves only after the user confirms.
 */
export function DataTransfer({kind,onImported,range}:{kind:DataKind;onImported:()=>void;range?:{from?:string;to?:string}}){
  const[preview,setPreview]=useState<ImportPreview>(),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const noun=kind==='customers'?'customers':'orders';
  async function exportAll(){setError('');try{const r=await window.laundry.data.export({kind,...range});if(r){setMessage(`Exported ${r.count} ${noun} to ${r.file}`);setOpen(true);setPreview(undefined)}}catch(e){setError(errorMessage(e));setOpen(true)}}
  async function choose(){setBusy(true);setError('');setMessage('');try{const p=await window.laundry.data.importRead(kind);if(p){setPreview(p);setOpen(true)}}catch(e){setError(errorMessage(e));setOpen(true)}finally{setBusy(false)}}
  async function commit(){if(!preview)return;setBusy(true);setError('');try{const r=await window.laundry.data.importCommit(preview.token);setMessage(kind==='customers'?`Added ${r.added} customers.${r.existing?` ${r.existing} were already in the app.`:''}`:`Added ${r.added} orders${r.customersAdded?` and ${r.customersAdded} new customers`:''}.`);setPreview(undefined);onImported()}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
  async function template(){const r=await window.laundry.data.template(kind);if(r)setMessage(`Template saved to ${r.file}. Fill it in, then choose Import.`)}
  const close=()=>{setOpen(false);setPreview(undefined);setMessage('');setError('')};
  const heads=kind==='customers'?['Name','WhatsApp','Address','Updates']:['Date','Customer','WhatsApp','Items','Total'];
  return <>
    <Button variant="secondary" onClick={exportAll} title={`Save all ${noun} to an Excel file`}><Download size={16}/> Export</Button>
    <Button variant="secondary" onClick={()=>{setOpen(true);setPreview(undefined);setMessage('');setError('')}} title={`Add existing ${noun} from Excel or CSV`}><Upload size={16}/> Import</Button>
    {open&&<Modal title={`Import ${noun}`} onClose={close} width="760px"><div className="import-box">
      {message&&<div className="alert success"><CheckCircle2 size={16}/> {message}</div>}
      {error&&<div className="alert error">{error}</div>}
      {!preview?<>
        <p className="import-help">{kind==='customers'?'Add existing customers from an Excel (.xlsx) or CSV file. Needed columns: Name and WhatsApp number. Address and "WhatsApp updates" (Yes/No) are optional. Numbers already in the app are skipped.':'Add past orders from an Excel (.xlsx) or CSV file, one row per garment line. Needed columns: Date, Customer, WhatsApp, Item, Service, Qty and Rate. Rows with the same Order ref become one order. New customers are added automatically, and every order gets a new tag code.'}</p>
        <div className="import-actions"><Button onClick={choose} disabled={busy}><FileSpreadsheet size={16}/> Choose file…</Button><Button variant="ghost" onClick={template}><Download size={16}/> Download template</Button></div>
      </>:<>
        <div className="import-summary"><strong>{preview.file}</strong><span>{preview.ready} {noun} ready to add{kind==='customers'?(preview.alreadyThere?` · ${preview.alreadyThere} already in the app (skipped)`:''):` · ${preview.lines} lines · ${money(preview.total??0)}${preview.newCustomers?` · ${preview.newCustomers} new customers`:''}`}</span></div>
        {preview.preview.length>0&&<div className="table-wrap import-table"><table><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{preview.preview.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{kind==='orders'&&j===4?money(Number(c)):c}</td>)}</tr>)}</tbody></table>{preview.ready>preview.preview.length&&<small>…and {preview.ready-preview.preview.length} more</small>}</div>}
        {preview.problems.length>0&&<div className="import-problems"><div className="alert error"><TriangleAlert size={16}/> {preview.problems.length} {preview.problems.length===1?'row was':'rows were'} left out. {kind==='customers'?'Fix them and import the file again; customers already added are skipped.':'Fix them in a new file with only those orders, so nothing is added twice.'}</div><ul>{preview.problems.slice(0,30).map((p,i)=><li key={i}><b>Row {p.row}</b> {p.reason}</li>)}{preview.problems.length>30&&<li>…and {preview.problems.length-30} more</li>}</ul></div>}
        <div className="import-actions"><Button onClick={commit} disabled={busy||!preview.ready}><Upload size={16}/> Add {preview.ready} {noun}</Button><Button variant="ghost" onClick={()=>setPreview(undefined)}>Choose another file</Button></div>
      </>}
    </div></Modal>}
  </>;
}

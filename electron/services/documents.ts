import PDFDocument from 'pdfkit';
import {createWriteStream,existsSync} from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import type {OrderDetail,ReportData,ShopSettings} from '../../shared/types.js';
import {createUpiUri} from './upi.js';
import {logoPathFor} from './brand-assets.js';

const inr=(value:number)=>`Rs. ${value.toFixed(2)}`;
const contactLine=(settings:ShopSettings)=>[settings.phone,settings.companyEmail].filter(Boolean).join('  |  ');
const tamilFontPath=()=>[path.join(process.cwd(),'build','NotoSansTamil.ttf'),path.join(process.resourcesPath||'','build','NotoSansTamil.ttf'),path.join(process.resourcesPath||'','app.asar','build','NotoSansTamil.ttf')].find(existsSync);
function drawLogo(doc:PDFKit.PDFDocument,settings:ShopSettings,size:number){const logo=logoPathFor(settings);if(!logo)return false;try{doc.image(logo,(doc.page.width-size)/2,doc.y,{fit:[size,size*.7],align:'center'});doc.y+=size*.72+5;return true}catch{return false}}
function drawCompanyHeader(doc:PDFKit.PDFDocument,settings:ShopSettings,thermal=false,tamil=false){drawLogo(doc,settings,thermal?65:80);doc.font(tamil?'Tamil':'Helvetica-Bold').fontSize(thermal?15:21).fillColor('#001549').text(settings.shopName,{align:'center'});doc.font(tamil?'Tamil':'Helvetica').fontSize(thermal?7.5:9).fillColor('#4f5b6d');if(settings.address)doc.text(settings.address,{align:'center'});if(contactLine(settings))doc.text(contactLine(settings),{align:'center'});if(settings.gstNumber)doc.font(tamil?'Tamil':'Helvetica-Bold').text(`GSTIN: ${settings.gstNumber}`,{align:'center'});doc.moveDown(.6).strokeColor('#b9c2d0').moveTo(doc.page.margins.left,doc.y).lineTo(doc.page.width-doc.page.margins.right,doc.y).stroke().moveDown(.7)}

export { createReceipt } from './receipt-layout.js';

export async function createReportPdf(file:string,report:ReportData,settings:ShopSettings){
  const doc=new PDFDocument({size:'A4',margin:42}),stream=createWriteStream(file);doc.pipe(stream);drawCompanyHeader(doc,settings);doc.fillColor('#001549').font('Helvetica-Bold').fontSize(16).text('SALES REPORT',{align:'center'}).font('Helvetica').fontSize(9).fillColor('#667085').text(`${report.from} to ${report.to}`,{align:'center'}).moveDown();
  const metrics=[['Orders',report.orders],['Revenue',inr(report.revenue)],['Collected',inr(report.collected)],['Outstanding',inr(report.outstanding)]];const boxWidth=125,startX=(doc.page.width-boxWidth*4)/2,y=doc.y;metrics.forEach(([name,value],index)=>{const x=startX+index*boxWidth;doc.roundedRect(x,y,115,52,6).fill('#eef5ff');doc.fillColor('#667085').fontSize(8).text(String(name),x+10,y+10,{width:95}).fillColor('#0b4fc4').font('Helvetica-Bold').fontSize(12).text(String(value),x+10,y+27,{width:95}).font('Helvetica')});doc.y=y+70;doc.fillColor('#001549').font('Helvetica-Bold').fontSize(11).text('Service summary').moveDown(.5);doc.font('Helvetica').fontSize(9);for(const item of report.byService){const rowY=doc.y;doc.fillColor('#344054').text(item.name,48,rowY,{width:250}).text(String(item.quantity),310,rowY,{width:70,align:'right'}).font('Helvetica-Bold').text(inr(item.revenue),400,rowY,{width:140,align:'right'}).font('Helvetica');doc.y=rowY+20;doc.strokeColor('#e5e9f0').moveTo(48,doc.y-3).lineTo(540,doc.y-3).stroke()}doc.end();await new Promise<void>((resolve,reject)=>stream.on('finish',resolve).on('error',reject));
}

import type { OrderDetail, ShopSettings } from '../../shared/types.js';

export type WhatsAppMessageType='confirmation'|'ready'|'reminder';
export function buildWhatsAppMessage(order:OrderDetail,settings:ShopSettings,type:WhatsAppMessageType){
  const items=order.items.map(i=>`${i.itemName} ${i.quantity}${i.billingMode==='weight'?'kg':' pcs'} (${i.serviceName})`).join(', ');
  const delivery=new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN');
  const tag=order.tagCode;
  const quoteEn=tag?`\nPlease mention tag code ${tag} when you ask about this order.`:'';
  const quoteTa=tag?`\nஇந்த ஆர்டர் பற்றி கேட்கும்போது டேக் எண் ${tag} ஐ குறிப்பிடவும்.`:'';
  const tagEn=tag?`Tag code: ${tag}\n`:'',tagTa=tag?`டேக் எண்: ${tag}\n`:'';
  const en={confirmation:`Hello ${order.customerName},\n\nYour laundry order has been received successfully.\n${tagEn}Order ID: ${order.orderNumber}\nItems: ${items}\nTotal: ₹${order.total.toFixed(2)}\nDelivery: ${delivery}\n${quoteEn}\n\nThank you for choosing ${settings.shopName}.`,ready:`Hello ${order.customerName},\n\nYour laundry order is ready for collection.\n${tagEn}Order ID: ${order.orderNumber}\n\nPlease visit our shop to collect your clothes.${quoteEn}\n\nThank you.`,reminder:`Hello ${order.customerName},\n\nPayment reminder for your laundry order.\n${tagEn}Order ID: ${order.orderNumber}\nTotal: ₹${order.total.toFixed(2)}\nPaid: ₹${order.paid.toFixed(2)}\nBalance: ₹${order.balance.toFixed(2)}\n\nThank you.`};
  const ta={confirmation:`வணக்கம் ${order.customerName},\n\nஉங்கள் சலவை ஆர்டர் பெறப்பட்டது.\n${tagTa}ஆர்டர் எண்: ${order.orderNumber}\nதுணிகள்: ${items}\nமொத்த தொகை: ₹${order.total.toFixed(2)}\nவிநியோக தேதி: ${delivery}\n${quoteTa}\n\n${settings.shopName}-ஐ தேர்ந்தெடுத்ததற்கு நன்றி.`,ready:`வணக்கம் ${order.customerName},\n\nஉங்கள் சலவை ஆர்டர் தயாராக உள்ளது.\n${tagTa}ஆர்டர் எண்: ${order.orderNumber}\n\nதுணிகளை பெற்றுக்கொள்ள எங்கள் கடைக்கு வரவும்.${quoteTa}\n\nநன்றி.`,reminder:`வணக்கம் ${order.customerName},\n\nஉங்கள் சலவை ஆர்டருக்கான கட்டண நினைவூட்டல்.\n${tagTa}ஆர்டர் எண்: ${order.orderNumber}\nமொத்த தொகை: ₹${order.total.toFixed(2)}\nசெலுத்தியது: ₹${order.paid.toFixed(2)}\nமீதித் தொகை: ₹${order.balance.toFixed(2)}\n\nநன்றி.`};
  return settings.communicationLanguage==='ta'?ta[type]:settings.communicationLanguage==='both'?`${ta[type]}\n\n----------------\n\n${en[type]}`:en[type];
}

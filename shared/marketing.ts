/**
 * Marketing messages: personalising, WhatsApp-style formatting for the preview, and starter templates.
 * {name} in a message becomes each customer's first name; {shop} becomes the shop name.
 */
export function personalize(text: string, customerName: string, shopName: string) {
  const first = customerName.trim().split(/\s+/)[0] || 'there';
  return text.replace(/\{name\}/gi, first).replace(/\{shop\}/gi, shopName);
}

export type Span = { text: string; bold?: boolean; italic?: boolean; strike?: boolean; mono?: boolean };

/** Splits text the way WhatsApp formats it: *bold*, _italic_, ~strike~, ```mono```. Markers must hug the words. */
export function whatsappSpans(text: string): Span[] {
  const spans: Span[] = [];
  const pattern = /```([\s\S]+?)```|\*(\S(?:[^*\n]*\S)?)\*|_(\S(?:[^_\n]*\S)?)_|~(\S(?:[^~\n]*\S)?)~/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const at = m.index ?? 0;
    const before = text[at - 1], after = text[at + m[0].length];
    // WhatsApp only formats when the marker is not glued to other letters (e.g. not in snake_case_words).
    if ((before && /[\p{L}\p{N}]/u.test(before)) || (after && /[\p{L}\p{N}]/u.test(after))) continue;
    if (at > last) spans.push({ text: text.slice(last, at) });
    if (m[1] !== undefined) spans.push({ text: m[1], mono: true });
    else if (m[2] !== undefined) spans.push({ text: m[2], bold: true });
    else if (m[3] !== undefined) spans.push({ text: m[3], italic: true });
    else spans.push({ text: m[4], strike: true });
    last = at + m[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
}

export interface MarketingTemplate { id: string; label: string; en: string; ta: string; }
export const MARKETING_TEMPLATES: MarketingTemplate[] = [
  { id: 'diwali', label: 'Diwali special', en: '🪔 *Diwali Special Offer!* 🪔\n\nHi {name}, make your festive clothes shine at {shop}.\n\n✨ *20% OFF* on Dry Cleaning & Saree Polish\n📅 Valid till Diwali\n\nDrop in today! Happy Diwali 🎆', ta: '🪔 *தீபாவளி சிறப்பு சலுகை!* 🪔\n\nவணக்கம் {name}, உங்கள் பண்டிகை ஆடைகளை {shop}-ல் பளிச்சிட வையுங்கள்.\n\n✨ டிரை கிளீனிங் & சேலை பாலிஷ் *20% தள்ளுபடி*\n📅 தீபாவளி வரை மட்டும்\n\nஇன்றே வாருங்கள்! இனிய தீபாவளி வாழ்த்துகள் 🎆' },
  { id: 'pongal', label: 'Pongal offer', en: '🌾 *Pongal Offer* 🌾\n\nHi {name}! Fresh clothes for a fresh harvest.\n\n👕 *Flat ₹50 OFF* on bills above ₹500\n\nHappy Pongal from {shop}! 🎉', ta: '🌾 *பொங்கல் சலுகை* 🌾\n\nவணக்கம் {name}! புதிய அறுவடைக்கு புதிய பளபளப்பு.\n\n👕 ₹500-க்கு மேல் பில்லுக்கு *₹50 தள்ளுபடி*\n\n{shop} சார்பில் இனிய பொங்கல் வாழ்த்துகள்! 🎉' },
  { id: 'wedding', label: 'Wedding season', en: '💍 *Wedding Season Care*\n\nHi {name}, silk sarees, sherwanis and lehengas need expert care.\n\n✅ Gentle dry cleaning\n✅ Steam ironing & polish\n\nBook with {shop} today.', ta: '💍 *திருமண சீசன் சிறப்பு*\n\nவணக்கம் {name}, பட்டுச் சேலை, ஷெர்வானி, லெஹங்கா – நிபுணர் பராமரிப்பு தேவை.\n\n✅ மென்மையான டிரை கிளீனிங்\n✅ ஸ்டீம் அயர்னிங் & பாலிஷ்\n\nஇன்றே {shop}-ல் புக் செய்யுங்கள்.' },
  { id: 'weekend', label: 'Weekend offer', en: '🧺 *Weekend Offer*\n\nHi {name}! This Saturday & Sunday only:\n\n👔 *10% OFF* on all laundry\n\nSee you at {shop}!', ta: '🧺 *வார இறுதி சலுகை*\n\nவணக்கம் {name}! இந்த சனி & ஞாயிறு மட்டும்:\n\n👔 அனைத்து லாண்டரிக்கும் *10% தள்ளுபடி*\n\n{shop}-ல் சந்திப்போம்!' },
  { id: 'thanks', label: 'Thank you', en: '🙏 Hi {name}, thank you for choosing {shop}!\n\nWe look forward to serving you again. ✨', ta: '🙏 வணக்கம் {name}, {shop}-ஐ தேர்ந்தெடுத்ததற்கு நன்றி!\n\nமீண்டும் உங்களுக்கு சேவை செய்ய காத்திருக்கிறோம். ✨' },
];

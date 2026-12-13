/**
 * Terms & Conditions shown in Settings and from the login screen.
 * Bump TERMS_VERSION and TERMS_DATE whenever the wording changes.
 */
export const TERMS_VERSION = '1.0';
export const TERMS_DATE = '13 December 2026';

export const TERMS_ACCEPTANCE = 'By installing, opening or using this software you confirm that you have read and agree to these Terms & Conditions. If you do not agree, do not use the software and uninstall it.';

export interface TermsSection { title: string; points: string[]; }

export const TERMS: TermsSection[] = [
  {
    title: '1. Agreement to these terms',
    points: [
      'These terms are between you (the shop owner and anyone who uses this software at your shop) and the developer who built this software for you.',
      'Using the software in any way, including logging in, creating orders, recording payments or sending WhatsApp messages, means you have agreed to these terms and this policy.',
      'If you do not agree, stop using the software and uninstall it.',
    ],
  },
  {
    title: '2. Software made for you, on your instructions',
    points: [
      'This software was developed purely for your shop, based on your own instructions and requirements. The features, messages, prices and workflows work the way you asked for them.',
      'The software is provided "as is" and "as available". The developer does not promise that it will be free of errors, work without interruption, or suit any purpose other than what you asked for.',
      'You are responsible for checking that the software does what you need before relying on it.',
    ],
  },
  {
    title: '3. WhatsApp and Meta: we are not responsible',
    points: [
      'WhatsApp messaging in this software works by linking your WhatsApp number as a linked device. It is NOT the official WhatsApp Business API, and the software and the developer are not connected with, approved by or endorsed by WhatsApp or Meta Platforms, Inc.',
      'WhatsApp or Meta may at any time limit, temporarily block, or permanently suspend or ban your WhatsApp number, or change WhatsApp so that automatic or marketing messages stop working. This can happen without warning.',
      'You alone decide which messages are sent, to whom and how often. You are solely responsible for getting your customers\' permission, honouring requests to stop messages, and following WhatsApp\'s Terms of Service, WhatsApp Business Policy, Meta\'s policies and all applicable laws.',
      'The developer is NOT responsible, and will not be liable, for any suspension, ban or restriction of your WhatsApp number or account; any loss of your number, chats, contacts, customers or business; or any complaint, legal notice, case, claim, penalty or proceeding brought by WhatsApp, Meta, your customers, any government authority or anyone else arising from your use of WhatsApp through this software.',
      'You agree to bear all such consequences yourself, and to protect the developer from (indemnify the developer against) any claim, cost or loss arising from how you used WhatsApp or the software.',
    ],
  },
  {
    title: '4. Your data and backups',
    points: [
      'All orders, customers, payments and settings are stored only on your computer, in the data folder shown in Settings. The developer does not receive or keep a copy.',
      'You are responsible for taking regular backups, keeping the computer safe (passwords, antivirus, physical security), and protecting your customers\' personal information as required by law, including the Digital Personal Data Protection Act, 2023.',
      'The developer is not responsible for any loss or damage to data caused by hardware failure, viruses, power failure, deletion, a wrong date or time on the computer, or any other cause.',
    ],
  },
  {
    title: '5. Bills, prices and taxes',
    points: [
      'You are responsible for checking that prices, discounts, GST details, bills, reports and totals are correct before you rely on them or give them to customers or tax authorities.',
      'The developer is not responsible for any tax, accounting or billing error, or for any penalty arising from it.',
    ],
  },
  {
    title: '6. No refunds',
    points: [
      'All amounts paid for developing, installing, customising, licensing or renewing this software are final and non-refundable once the software or update has been delivered.',
      'No refund will be given in any situation, including if your WhatsApp number is suspended or banned, if WhatsApp, Meta, Windows, your printer or any other third-party service changes or stops working, or if you stop using the software.',
    ],
  },
  {
    title: '7. Licence',
    points: [
      'You may use this software for your own shop until the licence end date shown in the app. Renewal is subject to the developer\'s terms at that time.',
      'You may not sell, share, copy, rent, modify, reverse-engineer or give this software to anyone else without the developer\'s written permission.',
    ],
  },
  {
    title: '8. Third-party services',
    points: [
      'The software depends on things outside the developer\'s control, such as WhatsApp, Meta, Windows, your internet connection, printers and the computer\'s date and time. The developer is not responsible if any of these fail, change or stop working.',
    ],
  },
  {
    title: '9. Limit of liability',
    points: [
      'To the fullest extent allowed by law, the developer will not be liable for any direct, indirect, incidental, special or consequential loss, including loss of business, profit, revenue, customers, data, goodwill or reputation, arising from the use of or inability to use the software.',
      'If any liability cannot be excluded by law, the developer\'s total liability is limited to the amount you paid for the software in the twelve (12) months before the claim.',
    ],
  },
  {
    title: '10. Changes, support and governing law',
    points: [
      'Support and future changes are provided only as separately agreed. These terms may be updated in a new version of the software; continuing to use the software after an update means you accept the updated terms.',
      'These terms are governed by the laws of India. Any dispute is subject to the exclusive jurisdiction of the courts at Tiruppur, Tamil Nadu.',
    ],
  },
];

/** Plain-text version, for copying or printing. */
export function termsText() {
  return [`Terms & Conditions (version ${TERMS_VERSION}, ${TERMS_DATE})`, '', TERMS_ACCEPTANCE, '', ...TERMS.flatMap(s => [s.title, ...s.points.map(p => `• ${p}`), ''])].join('\n');
}

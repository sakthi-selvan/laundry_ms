/**
 * Smart Dry Live Studio branding. Everything shop-specific that ships pre-configured lives here:
 * the UI theme, receipts, the Excel export and the first-run settings all read from this file.
 * Company details come from the shop's GST registration certificate (REG-06).
 */
export const BRAND = {
  name: 'Smart Dry Live Studio',
  owner: 'Senthura Pandian',
  tagline: 'Smart Cleaning, Better Living',
  gstin: '33ASRPM4469Q1ZQ',
  address: '694/1, Dharapuram Tiruppur Road, Chandrapuram, Puthur Pirivu, K Chettipalayam, Tiruppur, Tamil Nadu - 641604',
  receiptFooter: 'Thank you for choosing Smart Dry Live Studio! Smart Cleaning, Better Living.',
  colors: {
    navy: '#001549', // logo background, sidebar
    navyLight: '#002776',
    blue: '#0b4fc4', // primary buttons, links, highlights
    blueDark: '#083a96',
    cyan: '#13c6ef', // logo swoosh
    lime: '#8cc63f', // "Live" in the logo
    tint: '#e8f1ff',
  },
} as const;

/** Values the first app versions shipped as defaults. A stored value still equal to one of these was never customised, so it is safe to replace with the brand value. */
export const GENERIC_DEFAULTS = {
  shopName: 'Laundry Desk',
  address: 'Your shop address',
  gstNumber: '',
  upiPayeeName: 'Laundry Desk',
  receiptFooter: 'Thank you for choosing us!',
} as const;

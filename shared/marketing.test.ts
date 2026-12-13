import { describe, expect, it } from 'vitest';
import { personalize, whatsappSpans } from './marketing.js';

describe('marketing messages', () => {
  it('fills in the first name and shop', () => {
    expect(personalize('Hi {name}, visit {shop}', 'Arun Kumar', 'Smart Dry')).toBe('Hi Arun, visit Smart Dry');
    expect(personalize('Hi {NAME}', '  ', 'X')).toBe('Hi there');
  });
  it('formats like WhatsApp', () => {
    expect(whatsappSpans('Get *20% OFF* on _all_ ~old~ ```CODE```')).toEqual([
      { text: 'Get ' }, { text: '20% OFF', bold: true }, { text: ' on ' }, { text: 'all', italic: true }, { text: ' ' }, { text: 'old', strike: true }, { text: ' ' }, { text: 'CODE', mono: true },
    ]);
  });
  it('leaves markers inside words and loose stars alone', () => {
    expect(whatsappSpans('file_name_here and 5 * 3 * 2')).toEqual([{ text: 'file_name_here and 5 * 3 * 2' }]);
  });
});

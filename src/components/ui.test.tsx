import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {Select} from './ui';

describe('shortcut Select',()=>{
  it('shows the chosen option and keeps a hidden real select for form validation',()=>{
    const html=renderToStaticMarkup(<Select value="upi" onChange={()=>{}} required><option value="">Choose</option><option value="cash">Cash</option><option value="upi">UPI</option></Select>);
    expect(html).toContain('<span class="select-value">UPI</span>');
    expect(html).toContain('required=""');
    expect(html).toContain('<option value="cash">Cash</option>');
    expect(html).not.toContain('[1]');
  });
  it('shows the placeholder when nothing is chosen',()=>{
    const html=renderToStaticMarkup(<Select value="" onChange={()=>{}}><option value="">Choose item</option><option value="a">Shirt</option></Select>);
    expect(html).toContain('select-trigger placeholder');
    expect(html).toContain('Choose item');
  });
});

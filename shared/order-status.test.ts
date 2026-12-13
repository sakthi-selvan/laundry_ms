import { describe, expect, it } from 'vitest';
import { allowedStatuses, statusChangeProblem } from './order-status.js';

describe('order status changes', () => {
  it('lets open orders be cancelled with a reason', () => {
    expect(statusChangeProblem('received', 'cancelled', { balance: 100 }, 'Wrong entry')).toBeNull();
    expect(statusChangeProblem('ready', 'cancelled', { balance: 0 }, 'Duplicate order')).toBeNull();
    expect(statusChangeProblem('received', 'cancelled', { balance: 100 }, '  ')).toBe('Give a reason for cancelling');
  });
  it('does not cancel a collected order', () => {
    expect(allowedStatuses('collected')).toEqual(['collected', 'ready']);
    expect(statusChangeProblem('collected', 'cancelled', { balance: 0 }, 'x')).toBe('A collected order cannot be cancelled');
    expect(statusChangeProblem('collected', 'ready', { balance: 0 })).toBeNull();
  });
  it('reopens a cancelled order only as received', () => {
    expect(allowedStatuses('cancelled')).toEqual(['cancelled', 'received']);
    expect(statusChangeProblem('cancelled', 'received', { balance: 50 })).toBeNull();
    expect(statusChangeProblem('cancelled', 'collected', { balance: 0 })).toBe('A cancelled order can only be reopened as Received');
  });
  it('still needs full payment before collection', () => {
    expect(statusChangeProblem('ready', 'collected', { balance: 20 })).toMatch('remaining balance');
  });
});

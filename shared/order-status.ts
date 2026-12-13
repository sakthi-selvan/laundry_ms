import type { OrderStatus } from './types.js';

/**
 * Which status changes an order allows.
 * - Received and Ready can move to any status.
 * - Collected can only go back to Ready (to undo a mistaken "collected"); it cannot be cancelled.
 * - Cancelled can only be reopened as Received.
 */
export function allowedStatuses(current: OrderStatus): OrderStatus[] {
  switch (current) {
    case 'collected': return ['collected', 'ready'];
    case 'cancelled': return ['cancelled', 'received'];
    default: return ['received', 'ready', 'collected', 'cancelled'];
  }
}

export const CANCEL_REASONS = ['Customer changed their mind', 'Wrong entry', 'Duplicate order', 'Customer did not bring the clothes', 'Cannot be cleaned'];

/** Why a status change is not allowed, or null when it is. */
export function statusChangeProblem(current: OrderStatus, next: OrderStatus, order: { balance: number }, reason?: string): string | null {
  if (current === next) return current === 'collected' ? 'Order is already collected' : null;
  if (!allowedStatuses(current).includes(next)) {
    if (current === 'collected' && next === 'cancelled') return 'A collected order cannot be cancelled';
    if (current === 'cancelled') return 'A cancelled order can only be reopened as Received';
    return `An order cannot go from ${current} to ${next}`;
  }
  if (next === 'collected' && order.balance > 0) return 'Collect the remaining balance before marking this order collected';
  if (next === 'cancelled' && !reason?.trim()) return 'Give a reason for cancelling';
  return null;
}

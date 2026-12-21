import type { ProjectBook, ProjectItem, ProjectPayment, Transaction } from '../types/ledger';
import { createId, getNowTimeString } from './format';
import { getItemPaidCents } from './projects';

export type PaymentInput = ProjectPayment & { accountId?: string; categoryId?: string };

export function linkedIds(item: ProjectItem): string[] {
  if (!item.payments) return item.linkedTransactionId ? [item.linkedTransactionId] : [];
  return item.payments.flatMap(p => p.linkedTransactionId ? [p.linkedTransactionId] : []);
}

export function findLinkedItem(projects: ProjectBook[], id: string) {
  for (const project of projects) {
    const item = project.items.find(i => linkedIds(i).includes(id));
    if (item) return { project, item };
  }
}

// No writes on load. A legacy transaction may have been corrected independently.
export function readPayments(item: ProjectItem, transactions: Transaction[]): PaymentInput[] {
  const amountCents = getItemPaidCents(item);
  const payments = item.payments ?? (amountCents || item.linkedTransactionId ? [{
    id: item.id, amountCents, date: item.date, linkedTransactionId: item.linkedTransactionId,
  }] : []);
  return payments.map(p => {
    const tx = p.linkedTransactionId && transactions.find(t => t.id === p.linkedTransactionId);
    if (!tx) return { ...p, linkedTransactionId: undefined };
    return { ...p, amountCents: tx.amountCents, date: tx.date, accountId: tx.accountId, categoryId: tx.categoryId };
  });
}

export function reconcilePayments(
  project: ProjectBook, item: ProjectItem, inputs: PaymentInput[], transactions: Transaction[],
) {
  const existing = project.items.find(i => i.id === item.id);
  const remaining = new Set(existing ? linkedIds(existing) : []);
  const upserts: Transaction[] = [];
  let paid = 0;
  if (!Number.isSafeInteger(item.amountCents) || item.amountCents <= 0) throw new Error('请检查总价');
  const payments = inputs.map(({ id, amountCents, date, linkedTransactionId, accountId, categoryId }) => {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || !date) throw new Error('请检查付款金额和日期');
    paid += amountCents;
    if (paid > item.amountCents) throw new Error('累计付款不能超过总价');
    const payment: ProjectPayment = { id, amountCents, date };
    if (!accountId) return payment;
    if (!categoryId) throw new Error('请选择付款分类');
    if (linkedTransactionId && !remaining.delete(linkedTransactionId)) throw new Error('付款关联异常，请重新打开');
    const old = linkedTransactionId ? transactions.find(t => t.id === linkedTransactionId) : undefined;
    if (linkedTransactionId && old?.type !== 'expense') throw new Error('关联账单有变动，请先核对');
    payment.linkedTransactionId = old?.id ?? createId('tx');
    // Preserve existing date, time and user notes when editing unrelated fields.
    const note = existing && old && existing.name === item.name && existing.note === item.note && existing.vendor === item.vendor
      ? old.note
      : [`[${project.name}] ${item.name}`, item.vendor, item.note].filter(Boolean).join(' · ').slice(0, 80);
    if (!old || old.amountCents !== amountCents || old.date !== date || old.accountId !== accountId ||
        old.categoryId !== categoryId || old.note !== note) {
      upserts.push({
        id: payment.linkedTransactionId, type: 'expense', amountCents, categoryId, accountId, date, note,
        time: old?.time ?? getNowTimeString(), createdAt: old?.createdAt ?? item.updatedAt, updatedAt: item.updatedAt,
      });
    }
    return payment;
  });
  const saved: ProjectItem = {
    ...item, payments, linkedTransactionId: undefined, paidCents: paid,
    status: paid === 0 ? 'pending' : paid === item.amountCents ? 'paid' : 'deposit',
  };
  return { item: saved, upserts, deletes: [...remaining] };
}

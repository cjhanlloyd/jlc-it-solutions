// Manage page, Orders: the requests customers sent, with a status filter, Call / Message buttons and a CSV download.
import React from 'react';
import { Alert, peso } from '../invitations/kit';
import { OFFLINE, ghostBtn, postJson, type Api, type Msg } from '../invitations/features/shared';
import { ORDER_STATUSES, dialOf, usesSummary } from '../../shared/promo-pages.ts';

type Order = { id: number; reference: string; name: string; phone: string; items: { name: string; qty: number }[]; discount: number; promoCode: string | null; total: number; fulfilment: string; address: string; date: string | null; time: string | null; party: number | null; notes: string; status: string; created: string };
const LABEL: Record<string, string> = { new: 'New', confirmed: 'Confirmed', paid: 'Paid', completed: 'Completed', cancelled: 'Cancelled' };

export default function OrdersTab({ api, slug }: { api: Api; slug: string }) {
  const [orders, setOrders] = React.useState<Order[] | null>(null);
  const [promo, setPromo] = React.useState<{ code: string; maxUses?: number } | null>(null);
  const [filter, setFilter] = React.useState('all');
  const [msg, setMsg] = React.useState<Msg | null>(null);

  React.useEffect(() => {
    api('/orders').then(async (r) => {
      if (!r.ok) return setMsg({ kind: 'error', text: 'Could not load your orders.' });
      const body = await r.json();
      setOrders(body.orders); setPromo(body.promoCode);
    }).catch(() => setMsg({ kind: 'error', text: OFFLINE }));
  }, [api]);

  async function setStatus(o: Order, status: string) {
    try {
      const res = await postJson(api, `/orders/${o.id}/status`, { status });
      if (res.ok) { setOrders((l) => l!.map((x) => (x.id === o.id ? { ...x, status } : x))); setMsg(null); }
      else setMsg({ kind: 'error', text: (await res.json().catch(() => ({}))).error || 'Could not change the status.' });
    } catch { setMsg({ kind: 'error', text: OFFLINE }); }
  }
  async function csv() {
    const res = await api('/orders.csv').catch(() => null);
    if (!res?.ok) return setMsg({ kind: 'error', text: 'Could not download the orders. Please try again.' });
    const url = URL.createObjectURL(await res.blob());
    Object.assign(document.createElement('a'), { href: url, download: `orders-${slug}.csv` }).click();
    URL.revokeObjectURL(url);
  }

  if (!orders) return <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8">{msg ? <Alert>{msg.text}</Alert> : <p className="text-sm text-slate-600">Loading orders…</p>}</section>;
  const shown = filter === 'all' ? orders : orders.filter((o) => o.status === filter);
  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-4" aria-labelledby="ord-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="ord-h" className="text-lg font-extrabold text-slate-900 font-display">Orders <span className="text-sm font-normal text-slate-600">· {orders.length}</span></h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm font-semibold text-slate-800">Show
            <select className="ml-2 min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
            </select>
          </label>
          <button type="button" className={ghostBtn} disabled={!orders.length} onClick={csv}>Download CSV</button>
        </div>
      </div>
      {promo && <p className="text-sm font-semibold text-slate-800">{usesSummary(promo, orders)}</p>}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {shown.length === 0 ? <p className="text-sm text-slate-600">{orders.length ? 'No orders with that status.' : 'No orders yet. They will appear here as customers send them.'}</p> : (
        <ul className="space-y-3">
          {shown.map((o) => (
            <li key={o.id} className="space-y-2 rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold text-slate-900">{o.reference} · {o.name}</p>
                <p className="text-sm text-slate-600">{new Date(o.created.replace(' ', 'T') + 'Z').toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </div>
              <p className="text-sm text-slate-800">{o.items.map((l) => `${l.qty} x ${l.name}`).join(', ')}</p>
              <p className="text-sm text-slate-800">
                {peso(o.total)}{o.discount > 0 ? ` (after ${peso(o.discount)} off)` : ''} · {LABEL_F[o.fulfilment] ?? o.fulfilment}
                {o.address && ` · ${o.address}`}{o.date && ` · ${o.date}`}{o.time && ` · ${o.time}`}{o.party ? ` · party of ${o.party}` : ''}
              </p>
              <p className="text-sm text-slate-800">Phone: {o.phone}</p>
              {o.notes && <p className="whitespace-pre-line text-sm text-slate-700">Notes: {o.notes}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm font-semibold text-slate-800">Status
                  <select className="ml-2 min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm" value={o.status} onChange={(e) => setStatus(o, e.target.value)}>
                    {ORDER_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                  </select>
                </label>
                <a className={ghostBtn} href={`tel:${dialOf(o.phone)}`}>Call<span className="sr-only"> {o.name}</span></a>
                <a className={ghostBtn} href={`sms:${dialOf(o.phone)}`}>Message<span className="sr-only"> {o.name}</span></a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
const LABEL_F: Record<string, string> = { delivery: 'Delivery', pickup: 'Pickup', reserve: 'Reservation' };

// Manage page, Insights: views, taps, orders and conversion from our own counts, plus a per-day list.
import React from 'react';
import { Alert } from '../invitations/kit';
import { OFFLINE, type Api } from '../invitations/features/shared';

type Insights = { totals: { views: number; taps: number; orders: number; requested: number; conversion: number }; days: { day: string; views: number; orders: number }[]; items: { itemId: number; name: string; taps: number; qty: number }[] };

export default function InsightsTab({ api, premium }: { api: Api; premium: boolean }) {
  const [d, setD] = React.useState<Insights | null>(null);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    api('/insights').then(async (r) => r.ok ? setD(await r.json()) : setError('Could not load your insights.')).catch(() => setError(OFFLINE));
  }, [api]);
  if (!d) return <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8">{error ? <Alert>{error}</Alert> : <p className="text-sm text-slate-600">Loading insights…</p>}</section>;
  const t = d.totals;
  const stats: [string, string][] = [['Page views', String(t.views)], ['Product taps', String(t.taps)], ['Orders', String(t.orders)], ['Requests received', String(t.requested)], ['Conversion', `${(t.conversion * 100).toFixed(1)}%`]];
  const days = d.days.filter((x) => x.views || x.orders).reverse();
  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-6" aria-labelledby="ins-h">
      <h2 id="ins-h" className="text-lg font-extrabold text-slate-900 font-display">Insights</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([k, v]) => <div key={k} className="rounded-2xl border border-slate-200 p-3"><dt className="text-xs font-semibold text-slate-700">{k}</dt><dd className="text-2xl font-extrabold text-slate-900">{v}</dd></div>)}
      </dl>
      <p className="text-xs text-slate-600">Conversion is orders divided by page views. Cancelled orders are not counted as orders.</p>
      <div>
        <h3 className="mb-2 text-base font-bold text-slate-900">Last 30 days</h3>
        {days.length === 0 ? <p className="text-sm text-slate-600">Nothing yet. Share your link to start getting visits.</p> : (
          <table className="w-full text-left text-sm"><thead className="text-xs text-slate-700"><tr><th className="py-1 pr-4">Day</th><th className="py-1 pr-4">Views</th><th className="py-1">Orders</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{days.map((x) => <tr key={x.day}><td className="py-1 pr-4">{x.day}</td><td className="py-1 pr-4">{x.views}</td><td className="py-1">{x.orders}</td></tr>)}</tbody></table>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-base font-bold text-slate-900">By product</h3>
        {!premium ? <p className="text-sm text-slate-600">Insights by product come with the Premium package.</p> : d.items.length === 0 ? <p className="text-sm text-slate-600">No products yet.</p> : (
          <table className="w-full text-left text-sm"><thead className="text-xs text-slate-700"><tr><th className="py-1 pr-4">Product</th><th className="py-1 pr-4">Taps</th><th className="py-1">Quantity ordered</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{d.items.map((x) => <tr key={x.itemId}><td className="py-1 pr-4 break-words">{x.name}</td><td className="py-1 pr-4">{x.taps}</td><td className="py-1">{x.qty}</td></tr>)}</tbody></table>
        )}
      </div>
    </section>
  );
}

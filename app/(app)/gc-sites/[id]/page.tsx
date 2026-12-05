import Link from 'next/link'
import { notFound } from 'next/navigation'
import { gcSiteData } from '@/lib/queries'
import { money, workDates } from '@/lib/money'
import { StatusPill } from '@/components/ui'
import { GcList } from '@/components/gc-list'
import { GcNotes } from './notes'

export const dynamic = 'force-dynamic'

/** Объект для управляющей компании: из чего сложилась сумма (база, раскопки,
 *  материалы), заметки по объекту и возмещаемые покупки с чеками. */
function Line({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <div className="flex items-baseline justify-between gap-3"><span className="text-[var(--muted)]">{label}</span><span className="num" style={tone ? { color: tone } : undefined}>{value}</span></div>
}

export default async function GcSite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await gcSiteData(id); if (!d) notFound()
  const { site: s } = d
  const dates = workDates(s)
  const cents = s.materials % 1 !== 0
  return (
    <div className="lg:max-w-[720px]">
      <Link href="/gc-sites" className="flex min-h-11 items-center text-sm text-[var(--muted)]">‹ Sites</Link>
      <div className="mt-1.5 flex items-center justify-between gap-2.5">
        <div className="display min-w-0 text-[30px]">{s.name}</div>
        <StatusPill status={s.status} size="md" />
      </div>
      <div className="mt-0.5 text-[13px] text-[var(--muted)]">{[s.address, dates && `Work ${dates}`].filter(Boolean).join(' · ') || '—'}</div>

      <div className="panel mt-[18px] p-[22px]">
        <div className="label">Total</div>
        <div className="num mt-2 text-[36px]">{s.total == null ? '—' : money(s.total, cents)}</div>
        <div className="mt-[18px] flex flex-col gap-2 border-t border-white/7 pt-4 text-[14px]">
          <Line label="Base price" value={s.base == null ? '—' : money(s.base)} />
          {s.trenchFeet != null && <Line label={`Trench ${s.trenchFeet} ft × ${money(s.trenchRate ?? 0)}`} value={money(s.trench)} />}
          <Line label={`Materials (reimbursable${s.purchases ? `, ${s.purchases} ${s.purchases === 1 ? 'receipt' : 'receipts'}` : ''})`} value={money(s.materials, true)} tone="var(--reimb)" />
          {s.materials > 0 && (
            <div className="flex justify-between text-[12px] text-[var(--dim)]">
              <span>materials paid back {money(s.materialsPaid, true)}</span>
              <span>outstanding {money(s.materialsOpen, true)}</span>
            </div>
          )}
        </div>
      </div>

      <GcNotes notes={d.notes} />

      <div className="mt-[26px] flex items-baseline justify-between px-0.5">
        <div className="tag">Materials · receipts</div>
        {d.items.length > 0 && <Link href={`/gc/${s.id}`} className="text-[12px] text-[var(--muted)] underline">full report &amp; CSV</Link>}
      </div>
      <GcList items={d.items.map(e => ({
        id: e.id, vendor: e.vendor || e.category, date: e.spent_on, amount: e.amount,
        src: e.receipt_path ? `/api/file?path=${encodeURIComponent(e.receipt_path)}` : null,
        reimbursed: !!e.reimbursed_on, note: e.note, kind: e.kind,
      }))} />
      {!d.items.length && (
        <div className="mt-2 px-0.5 text-[12px] text-[var(--muted)]">Most materials are bought for several sites at once — see <Link href="/materials" className="underline">Materials</Link>.</div>
      )}
    </div>
  )
}

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { gcSiteData } from '@/lib/queries'
import { money, workDates } from '@/lib/money'
import { StatusPill } from '@/components/ui'
import { GcList } from '@/components/gc-list'
import { GcNotes } from './notes'

export const dynamic = 'force-dynamic'

/** Объект для управляющей компании: цена и из чего она сложилась, заметки,
 *  которые владелец отметил «видно GC», и возмещаемые покупки с чеками. */
export default async function GcSite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await gcSiteData(id); if (!d) notFound()
  const { site: s } = d
  const dates = workDates(s)
  const trench = s.trenchFeet ? s.trenchFeet * (s.trenchRate ?? 0) : 0
  return (
    <div className="lg:max-w-[720px]">
      <Link href="/gc-sites" className="flex min-h-11 items-center text-sm text-[var(--muted)]">‹ Sites</Link>
      <div className="mt-1.5 flex items-center justify-between gap-2.5">
        <div className="display min-w-0 text-[30px]">{s.name}</div>
        <StatusPill status={s.status} size="md" />
      </div>
      <div className="mt-0.5 text-[13px] text-[var(--muted)]">{[s.address, dates && `Work ${dates}`].filter(Boolean).join(' · ') || '—'}</div>

      <div className="panel mt-[18px] p-[22px]">
        <div className="label">Price</div>
        <div className="num mt-2 text-[36px]">{s.price == null ? '—' : money(s.price)}</div>
        {s.price != null && (
          <div className="mt-[18px] flex flex-col gap-2 border-t border-white/7 pt-4 text-[14px]">
            <div className="flex items-baseline justify-between"><span className="text-[var(--muted)]">Base price</span><span className="num">{money(s.base ?? 0)}</span></div>
            {trench > 0 && (
              <div className="flex items-baseline justify-between"><span className="text-[var(--muted)]">Trenching {s.trenchFeet} ft × {money(s.trenchRate ?? 0)}</span><span className="num">{money(trench)}</span></div>
            )}
          </div>
        )}
      </div>

      <GcNotes notes={d.notes} />

      <div className="mt-[26px] flex items-baseline justify-between px-0.5">
        <div className="tag">Reimbursable purchases</div>
        {d.items.length > 0 && <div className="num text-[15px] text-[var(--reimb)]">{money(d.total, true)}</div>}
      </div>
      {d.items.length > 0 && (
        <div className="mt-1.5 px-0.5 text-[12px] text-[var(--muted)]">
          {d.outstanding > 0 ? `${money(d.outstanding, true)} still to reimburse` : 'All paid back'}
          {' · '}<Link href={`/gc/${s.id}`} className="underline">full report &amp; CSV</Link>
        </div>
      )}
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

import Link from 'next/link'
import { gcSitesData } from '@/lib/queries'
import { money, workDates } from '@/lib/money'
import { StatusPill } from '@/components/ui'

export const dynamic = 'force-dynamic'

/**
 * Объекты глазами управляющей компании: что сделано, когда и за сколько.
 * Только чтение. Ни прибыли, ни зарплат, ни прихода — данные идут из
 * gcSitesData(), где наружу выпускается белый список полей.
 */
export default async function GcSites() {
  const { sites, totals, loose } = await gcSitesData()
  const done = sites.filter(s => s.status === 'done' || s.status === 'invoiced' || s.status === 'paid').length
  return (
    <div className="lg:max-w-[720px]">
      <div className="display mt-1.5 text-[30px]">Sites</div>
      <div className="mt-1 text-[13px] text-[var(--muted)]">
        {sites.length} {sites.length === 1 ? 'site' : 'sites'} · {done} done{sites.length - done ? ` · ${sites.length - done} in progress` : ''}
      </div>

      <div className="panel mt-[18px] px-[22px] py-5">
        <div className="label">Total, all sites</div>
        <div className="num mt-2 text-[36px]">{money(totals.total, totals.materials % 1 !== 0)}</div>
        <div className="mt-[16px] flex flex-col gap-1.5 border-t border-white/7 pt-3.5 text-[13px]">
          <div className="flex justify-between"><span className="text-[var(--muted)]">Work (base + trenching)</span><span className="num">{money(totals.work)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--muted)]">Materials on sites</span><span className="num text-[var(--reimb)]">{money(totals.materials, true)}</span></div>
          {totals.materials > 0 && (
            <div className="flex justify-between text-[12px]"><span className="text-[var(--dim)]">paid back {money(totals.paid, true)}</span><span className="text-[var(--dim)]">outstanding {money(totals.open, true)}</span></div>
          )}
        </div>
        {loose.count > 0 && (
          <div className="mt-3 text-[12px] leading-snug text-[var(--muted)]">
            Plus {money(loose.total, true)} of materials bought for several sites at once ({loose.count} purchases{loose.open ? `, ${money(loose.open, true)} outstanding` : ''}) — see <Link href="/materials" className="underline">Materials</Link>.
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        {sites.map(s => {
          const dates = workDates(s)
          const parts = [
            s.base != null ? `Base ${money(s.base)}` : 'Base —',
            s.trenchFeet ? `${s.trenchFeet} ft × ${money(s.trenchRate ?? 0)}` : null,
            s.materials ? `materials ${money(s.materials, true)}` : null,
          ].filter(Boolean)
          return (
            <Link key={s.id} href={`/gc-sites/${s.id}`} className="panel block p-[18px]">
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0 truncate text-base font-medium">{s.name}</div>
                <StatusPill status={s.status} />
              </div>
              <div className="mt-0.5 text-[13px] text-[var(--muted)]">{[s.address, dates].filter(Boolean).join(' · ') || '—'}</div>
              <div className="mt-3.5 flex items-end justify-between gap-4">
                <div className="min-w-0 text-[12px] leading-snug text-[var(--muted)]">{parts.join(' + ')}</div>
                <div className="num flex-none text-lg">{s.total == null ? <span className="text-[var(--dim)]">—</span> : money(s.total, s.materials % 1 !== 0)}</div>
              </div>
            </Link>
          )
        })}
        {!sites.length && <div className="row px-4 py-6 text-center text-sm text-[var(--muted)]">No sites yet.</div>}
      </div>
    </div>
  )
}

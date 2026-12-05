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
  const { sites, total } = await gcSitesData()
  const done = sites.filter(s => s.status === 'done' || s.status === 'invoiced' || s.status === 'paid').length
  return (
    <div className="lg:max-w-[720px]">
      <div className="display mt-1.5 text-[30px]">Sites</div>
      <div className="mt-1 text-[13px] text-[var(--muted)]">
        {sites.length} {sites.length === 1 ? 'site' : 'sites'} · {done} done{sites.length - done ? ` · ${sites.length - done} in progress` : ''}
      </div>

      <div className="panel mt-[18px] px-[22px] py-5">
        <div className="label">Total price</div>
        <div className="num mt-2 text-[36px]">{money(total)}</div>
        <div className="mt-1.5 text-[13px] text-[var(--muted)]">Base price plus trenching per foot, all sites. Materials are billed separately.</div>
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        {sites.map(s => {
          const dates = workDates(s)
          return (
            <Link key={s.id} href={`/gc-sites/${s.id}`} className="panel block p-[18px]">
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0 truncate text-base font-medium">{s.name}</div>
                <StatusPill status={s.status} />
              </div>
              <div className="mt-0.5 text-[13px] text-[var(--muted)]">{[s.address, dates].filter(Boolean).join(' · ') || '—'}</div>
              <div className="mt-3.5 flex items-end justify-between gap-4">
                <div className="min-w-0 text-[12px] text-[var(--muted)]">
                  {s.trenchFeet ? `${money(s.base ?? 0)} + ${s.trenchFeet} ft × ${money(s.trenchRate ?? 0)}` : s.price != null ? 'Base price' : 'Price not set'}
                </div>
                <div className="num flex-none text-lg">{s.price == null ? <span className="text-[var(--dim)]">—</span> : money(s.price)}</div>
              </div>
            </Link>
          )
        })}
        {!sites.length && <div className="row px-4 py-6 text-center text-sm text-[var(--muted)]">No sites yet.</div>}
      </div>
    </div>
  )
}

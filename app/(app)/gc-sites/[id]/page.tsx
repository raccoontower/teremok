import Link from 'next/link'
import { notFound } from 'next/navigation'
import { gcSiteData } from '@/lib/queries'
import { money, workDates } from '@/lib/money'
import { StatusPill } from '@/components/ui'
import { GcNotes } from './notes'

export const dynamic = 'force-dynamic'

/** Объект для управляющей компании: из чего сложилась сумма (база +
 *  раскопки) и заметки. Материалы выставляются общей кучей — на /materials. */
function Line({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <div className="flex items-baseline justify-between gap-3"><span className="text-[var(--muted)]">{label}</span><span className="num" style={tone ? { color: tone } : undefined}>{value}</span></div>
}

export default async function GcSite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await gcSiteData(id); if (!d) notFound()
  const { site: s } = d
  const dates = workDates(s)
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
        <div className="num mt-2 text-[36px]">{s.total == null ? '—' : money(s.total)}</div>
        <div className="mt-[18px] flex flex-col gap-2 border-t border-white/7 pt-4 text-[14px]">
          <Line label="Base price" value={s.base == null ? '—' : money(s.base)} />
          {s.trenchFeet != null && <Line label={`Trench ${s.trenchFeet} ft × ${money(s.trenchRate ?? 0)}`} value={money(s.trench)} />}
        </div>
      </div>

      <GcNotes notes={d.notes} />

      <div className="mt-[26px] px-0.5 text-[12px] text-[var(--muted)]">Materials are billed together for all sites — see <Link href="/materials" className="underline">Materials</Link>.</div>
    </div>
  )
}

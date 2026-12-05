import { db } from '@/lib/db'

/** Отдаёт файл из приватного бакета receipts. Доступ закрыт proxy.ts,
 *  поэтому картинки можно вставлять обычным <img src="/api/file?path=…">.
 *
 *  Управляющей компании — только то, что ей и так показывают: чеки
 *  возмещаемых покупок и фото заметок объектов, скрытых от неё (gc_hidden)
 *  не считая. Пути со случайным uuid угадать трудно, но чек своей покупки не
 *  должен открываться даже по пересланной ссылке. */
export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get('path') || ''
  if (!/^[\w\-./]+$/.test(path) || path.includes('..')) return new Response('bad path', { status: 400 })
  const c = db()
  if (req.headers.get('x-role') === 'gc') {
    const [{ data: e }, { data: n }] = await Promise.all([
      c.from('expenses').select('id').eq('receipt_path', path).eq('kind', 'reimbursable').limit(1),
      c.from('site_notes').select('site_id, sites(*)').eq('photo_path', path).limit(5),
    ])
    const okNote = ((n || []) as unknown as { sites: { gc_hidden?: boolean } | null }[]).some(x => x.sites && !x.sites.gc_hidden)
    if (!e?.length && !okNote) return new Response('forbidden', { status: 403 })
  }
  const { data, error } = await c.storage.from('receipts').download(path)
  if (error || !data) return new Response('not found', { status: 404 })
  return new Response(data, { headers: { 'Content-Type': data.type || 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } })
}

import { headers } from 'next/headers'
import { Shell } from '@/components/shell'

// Роль приходит заголовком из proxy.ts. Навигация по ней — не защита (права
// проверяет proxy), а чтобы GC не видел вкладок, которые всё равно закроются.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const role = (await headers()).get('x-role') || 'owner'
  return <Shell role={role}>{children}</Shell>
}

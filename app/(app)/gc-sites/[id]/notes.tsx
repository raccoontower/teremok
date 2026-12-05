'use client'
import { useState } from 'react'
import type { GcNote } from '@/lib/queries'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** Заметки по объекту для GC — только чтение, только отмеченные владельцем. */
export function GcNotes({ notes }: { notes: GcNote[] }) {
  const [zoom, setZoom] = useState<string | null>(null)
  return (
    <>
      <div className="tag mx-0.5 mb-2.5 mt-[26px]">Site notes</div>
      <div className="flex flex-col gap-2">
        {notes.map(n => (
          <div key={n.id} className="row flex items-start gap-3 px-3.5 py-3">
            {n.photo_path && (
              <button onClick={() => setZoom(n.photo_path)} className="h-[56px] w-[46px] flex-none overflow-hidden p-0" aria-label="photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/file?path=${encodeURIComponent(n.photo_path)}`} alt="" className="thumb h-full w-full" loading="lazy" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <div className="mono text-[10px] uppercase tracking-[.14em] text-[var(--muted)]">{when(n.created_at)}</div>
              <div className="mt-1 whitespace-pre-wrap text-[15px] leading-snug">{n.body}</div>
            </div>
          </div>
        ))}
        {!notes.length && <div className="row px-4 py-4 text-sm text-[var(--muted)]">No notes for this site.</div>}
      </div>
      {zoom && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[rgba(4,6,9,.97)] p-[18px]" onClick={() => setZoom(null)}>
          <div className="flex justify-end"><button className="h-11 w-11 border border-white/12">✕</button></div>
          <div className="mt-3 min-h-0 flex-1 overflow-auto border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/file?path=${encodeURIComponent(zoom)}`} alt="" className="mx-auto max-w-full" />
          </div>
        </div>
      )}
    </>
  )
}

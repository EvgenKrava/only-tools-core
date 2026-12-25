import { useCallback, useEffect, useState } from 'react'
import { api } from './auth'

export interface Snapshot {
  generatedAt: string
  currency: string
  budget: number
  cost: {
    monthToDate: number
    forecast: number | null
    lastMonth: number
    byApp: Record<string, { monthToDate: number; lastMonth: number }>
    daily: { date: string; amount: number }[]
  }
  apps: { id: string; name: string; users: number | null; legacyUsers: number | null; invocations7d: number; errors7d: number; invocations30d: number; daily: number[] }[]
  people?: {
    since: string | null
    byApp: Record<string, { came: number; started: number; returned: number; couldReturn: number }>
  } | null
  /** Visits per site, counted by hit.js. */
  sites?: { id: string; name: string; host: string; since: string | null; people7d: number; peoplePrev7d: number; people30d: number; opens30d: number; events30d?: Record<string, number> }[] | null
}

export interface Stats { snap: Snapshot | null; error: string; note: string; busy: boolean; refresh: () => void }

/** The daily numbers, loaded once and shared by the overview and the app pages. */
export function useSnapshot(): Stats {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { api<Snapshot>('/stats').then(setSnap).catch((e) => setError((e as Error).message)) }, [])
  const refresh = useCallback(async () => {
    setBusy(true); setNote('')
    try { setSnap(await api<Snapshot>('/stats/refresh', { method: 'POST' })) } catch (e) { setNote((e as Error).message) } finally { setBusy(false) }
  }, [])
  return { snap, error, note, busy, refresh }
}

export const usd = (n: number) => `$${n.toFixed(2)}`

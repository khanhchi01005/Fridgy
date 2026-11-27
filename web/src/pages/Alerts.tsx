import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, shortDate } from '../lib'
import { useRoom } from '../session'
import { Page } from '../components/layout'
import { cx, EmptyState, ErrorBox, Spinner } from '../components/ui'
import { IconBell, IconClock, IconLeaf, IconMoney } from '../components/icons'

interface Alert {
  id: string
  type: 'red' | 'yellow' | 'blue' | 'green'
  title: string
  body: string
  recipeId?: number
  itemId?: number
}
interface AlertsData {
  alerts: Alert[]
  challenge: { date: string; discarded: number; ok: boolean }[]
  streak: number
  today: string
}

const SEEN_KEY = 'tlc_seen_alerts'
const readSeen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')
  } catch {
    return []
  }
}

export function useAlerts() {
  const { room, roomPath } = useRoom()
  return useQuery({ queryKey: ['alerts', room.id], queryFn: () => api<AlertsData>(roomPath('/alerts')) })
}

/** Chấm đỏ trên chuông khi có thông báo đỏ/vàng/xanh dương chưa xem. */
export function useAlertsDot() {
  const { user } = useRoom()
  const q = useAlerts()
  const seen = new Set(readSeen())
  return !!q.data?.alerts.some((a) => a.type !== 'green' && !seen.has(`${user.id}:${a.id}`))
}

const style = {
  red: { box: 'border-l-danger', icon: 'bg-danger-bg text-danger', I: IconClock },
  yellow: { box: 'border-l-warn', icon: 'bg-warn-bg text-warn-ink', I: IconClock },
  blue: { box: 'border-l-info', icon: 'bg-info-bg text-info', I: IconMoney },
  green: { box: 'border-l-brand', icon: 'bg-brand-light text-brand', I: IconLeaf },
}

export function AlertsPage() {
  const { user } = useRoom()
  const nav = useNavigate()
  const q = useAlerts()

  useEffect(() => {
    if (!q.data) return
    try {
      const ids = new Set(readSeen())
      q.data.alerts.forEach((a) => ids.add(`${user.id}:${a.id}`))
      localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-200)))
    } catch {
      /* bỏ qua */
    }
  }, [q.data, user.id])

  return (
    <Page title="Thông báo" back="/home">
      {q.isLoading && <Spinner />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && q.data.alerts.length === 0 && <EmptyState emoji="🔔" text="Chưa có thông báo nào." />}
      <div className="space-y-2">
        {q.data?.alerts.map((a) => {
          const st = style[a.type]
          const clickable = !!a.recipeId || !!a.itemId
          return (
            <button
              key={a.id}
              disabled={!clickable}
              onClick={() => (a.recipeId ? nav(`/cook/${a.recipeId}?eaters=${user.id}&meal=dinner`) : nav('/fridge?filter=expiring'))}
              className={cx('flex w-full items-start gap-3 rounded-card border border-l-4 border-line bg-white p-3 text-left', st.box, clickable && 'active:bg-page')}
            >
              <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', st.icon)}>
                <st.I size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-ink">{a.title}</span>
                <span className={cx('mt-0.5 block text-cap', a.recipeId ? 'font-semibold text-brand-dark' : 'text-muted')}>
                  {a.body}
                  {a.recipeId && ' →'}
                </span>
                {a.type === 'green' && q.data && (
                  <span className="mt-2 flex gap-1">
                    {q.data.challenge.map((d) => (
                      <span key={d.date} className="flex flex-1 flex-col items-center gap-1">
                        <span className={cx('h-2 w-full rounded-full', d.ok ? 'bg-brand' : 'bg-danger')} title={d.discarded ? `${d.discarded} món bị bỏ` : 'Không lãng phí'} />
                        <span className="text-[10px] text-muted">{shortDate(d.date)}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
      {q.data && (
        <div className="mt-5 flex items-center gap-3 rounded-card border border-line bg-white p-3">
          <IconBell size={20} className="text-muted" />
          <div className="flex-1">
            <div className="text-body font-semibold text-ink">Nhắc trước 1 ngày · 07:30 sáng</div>
            <div className="text-cap text-muted">Cài đặt nhắc hạn sử dụng (bản demo)</div>
          </div>
          <span className="h-6 w-10 rounded-full bg-brand p-0.5">
            <span className="block h-5 w-5 translate-x-4 rounded-full bg-white" />
          </span>
        </div>
      )}
    </Page>
  )
}

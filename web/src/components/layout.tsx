import { ReactNode, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { api, shortDate } from '../lib'
import { useSession } from '../session'
import { IconBack, IconCart, IconCook, IconFridge, IconHome, IconMoney, IconSwap } from './icons'
import { Avatar, Button, cx, Sheet, toast } from './ui'

export function Logo({ size = 36, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <rect x="14" y="6" width="36" height="52" rx="8" fill="#2E9E6A" />
        <rect x="14" y="26" width="36" height="3" fill="#1F6E4A" />
        <rect x="20" y="14" width="3" height="7" rx="1.5" fill="#fff" />
        <rect x="20" y="34" width="3" height="10" rx="1.5" fill="#fff" />
        <path d="M40 40c0-8 6-13 14-13 0 8-5 14-14 13z" fill="#7CC24E" />
      </svg>
      {withText && (
        <span className="text-[20px] font-bold tracking-tight text-brand-dark">
          Frid<span className="text-brand">gy</span>
        </span>
      )}
    </span>
  )
}

const tabs = [
  { to: '/home', label: 'Trang chủ', icon: IconHome },
  { to: '/fridge', label: 'Tủ lạnh', icon: IconFridge },
  { to: '/cook', label: 'Nấu gì', icon: IconCook },
  { to: '/split', label: 'Chia tiền', icon: IconMoney },
  { to: '/shopping', label: 'Đi chợ', icon: IconCart },
]

export function TabBar() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-[74px] items-stretch">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) => cx('flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-brand' : 'text-muted')}
          >
            {({ isActive }) => (
              <>
                <span className={cx('flex h-8 w-12 items-center justify-center rounded-full', isActive && 'bg-brand-light')}>
                  <t.icon size={22} />
                </span>
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function Page({ title, back, right, children, tabs: showTabs = true, fab }: { title: ReactNode; back?: boolean | string; right?: ReactNode; children: ReactNode; tabs?: boolean; fab?: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="mx-auto min-h-screen w-full max-w-[480px] bg-page">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-white px-2">
        {back ? (
          <button onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))} className="rounded-full p-2 text-ink active:bg-page" aria-label="Quay lại">
            <IconBack size={22} />
          </button>
        ) : (
          <span className="w-2" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-title font-bold text-ink">{title}</h1>
        <div className="flex items-center gap-1 pr-1">{right}</div>
      </header>
      <main className={cx('px-4 pt-4', showTabs ? 'pb-[110px]' : 'pb-10')}>{children}</main>
      {fab}
      {showTabs && <TabBar />}
    </div>
  )
}

/** Nút đổi tài khoản nhanh + điều khiển ngày demo (chỉ bật khi DEMO_MODE). */
export function DemoSwitcher() {
  const s = useSession()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  if (!s.config?.demoMode) return null

  const switchTo = async (id: number) => {
    const r = await api<{ token: string; user: { isAdmin: boolean; name: string } }>(`/auth/demo/${id}`, { method: 'POST' })
    s.login(r.token)
    setOpen(false)
    toast(`Đã chuyển sang tài khoản ${r.user.name}`)
    nav(r.user.isAdmin ? '/admin/recipes' : '/home')
  }
  const setDate = async (offset: number | null) => {
    await api('/demo/date', { body: offset === null ? { date: '' } : { offset } })
    await qc.invalidateQueries()
  }
  const reset = async () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    setConfirmReset(false)
    setBusy(true)
    try {
      await api('/demo/reset', { method: 'POST' })
      const me = s.config?.demoUsers?.find((u) => u.email === s.user?.email)
      if (me) await switchTo(me.id)
      await qc.invalidateQueries()
      toast('Đã reset dữ liệu demo')
    } finally {
      setBusy(false)
      setOpen(false)
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-9 items-center gap-1 rounded-full bg-warn-bg px-2.5 text-cap font-semibold text-warn-ink" aria-label="Đổi tài khoản demo">
        <IconSwap size={16} />
        Demo
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chế độ demo">
        <p className="mb-2 text-cap font-medium text-muted">Đổi tài khoản nhanh</p>
        <div className="grid grid-cols-2 gap-2">
          {s.config.demoUsers?.map((u) => (
            <button
              key={u.id}
              onClick={() => switchTo(u.id)}
              className={cx('flex items-center gap-2 rounded-btn border p-2.5 text-left', u.email === s.user?.email ? 'border-brand bg-brand-light' : 'border-line bg-white')}
            >
              <Avatar name={u.name} color={u.avatarColor} size={30} />
              <span className="min-w-0">
                <span className="block text-body font-semibold text-ink">{u.name}</span>
                <span className="block truncate text-[11px] text-muted">{u.email}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="mb-2 mt-5 text-cap font-medium text-muted">Ngày demo: {shortDate(s.config.today)}</p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setDate(-1)}>
            − 1 ngày
          </Button>
          <Button variant="outline" className="flex-1" onClick={() => setDate(null)}>
            Mặc định
          </Button>
          <Button variant="outline" className="flex-1" onClick={() => setDate(1)}>
            + 1 ngày
          </Button>
        </div>
        <Button variant="danger" block className="mb-2 mt-5" disabled={busy} onClick={reset}>
          {busy ? 'Đang reset…' : confirmReset ? 'Bấm lần nữa để xác nhận reset' : 'Reset dữ liệu về trước demo'}
        </Button>
      </Sheet>
    </>
  )
}

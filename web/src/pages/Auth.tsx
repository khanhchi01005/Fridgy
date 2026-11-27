import { FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError, User } from '../lib'
import { useSession } from '../session'
import { Logo, Page } from '../components/layout'
import { Avatar, Button, Card, EmptyState, Field, inputCls } from '../components/ui'
import { IconUsers } from '../components/icons'

export function LoginPage() {
  const s = useSession()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (s.loggedIn) return <Navigate to={s.user?.isAdmin ? '/admin/recipes' : '/home'} replace />

  const done = (token: string, user: User) => {
    s.login(token)
    nav(user.isAdmin ? '/admin/recipes' : '/home', { replace: true })
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const r = await api<{ token: string; user: User }>('/auth/login', { body: { email, password } })
      done(r.token, r.user)
    } catch (err) {
      setError((err as ApiError).message)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }
  const demo = async (id: number) => {
    const r = await api<{ token: string; user: User }>(`/auth/demo/${id}`, { method: 'POST' })
    done(r.token, r.user)
  }
  const sample = s.config?.demoUsers?.filter((u) => !u.isAdmin) ?? []
  const admin = s.config?.demoUsers?.find((u) => u.isAdmin)

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-page px-5 pb-10 pt-12">
      <div className="mb-8 flex flex-col items-center text-center">
        <Logo size={64} withText={false} />
        <div className="mt-3 text-[26px] font-bold tracking-tight text-brand-dark">
          Frid<span className="text-brand">gy</span>
        </div>
        <p className="mt-1 text-body text-muted">Tủ lạnh chung, bữa ăn chung, tiền chợ minh bạch</p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email">
          <input className={inputCls} type="email" autoComplete="email" placeholder="ban@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Mật khẩu" error={error}>
          <input className={inputCls} type="password" autoComplete="current-password" placeholder="••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" block disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
      <Link to="/join" className="mt-4 text-center text-body font-semibold text-brand-dark">
        Tham gia phòng bằng mã mời
      </Link>

      {s.config?.demoMode && sample.length > 0 && (
        <div className="mt-8">
          <div className="mb-2 flex items-center gap-2 text-cap text-muted">
            <span className="h-px flex-1 bg-line" />
            Chế độ demo · tài khoản mẫu
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {sample.map((u) => (
              <button key={u.id} onClick={() => demo(u.id)} className="flex flex-col items-center gap-1.5 rounded-card border border-line bg-white py-3 active:bg-brand-light">
                <Avatar name={u.name} color={u.avatarColor} size={40} />
                <span className="text-cap font-semibold text-ink">{u.name}</span>
              </button>
            ))}
          </div>
          {admin && (
            <button onClick={() => demo(admin.id)} className="mt-3 w-full text-center text-cap text-muted underline">
              Vào trang quản trị Kho món
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Tham gia phòng bằng mã mời: nếu chưa đăng nhập thì tạo tài khoản luôn. */
export function JoinPage() {
  const s = useSession()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [code, setCode] = useState(params.get('code') ?? '')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (!s.loggedIn) {
        const r = await api<{ token: string }>('/auth/register', { body: { name, email, password } })
        s.login(r.token)
      }
      const room = await api<{ id: number }>('/rooms/join', { body: { code } })
      s.selectRoom(room.id)
      await qc.invalidateQueries({ queryKey: ['me'] })
      nav('/home', { replace: true })
    } catch (err) {
      setError((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title="Tham gia phòng" back tabs={false}>
      <form onSubmit={submit} className="space-y-3">
        <Card className="space-y-3">
          <Field label="Mã mời" hint="Mã có dạng TLC-XXX, xin từ bạn cùng phòng" error={error.includes('phòng') ? error : undefined}>
            <input className={inputCls + ' uppercase tracking-wider'} placeholder="TLC-302" value={code} onChange={(e) => setCode(e.target.value)} required />
          </Field>
        </Card>
        {!s.loggedIn && (
          <Card className="space-y-3">
            <p className="text-cap text-muted">Tạo tài khoản mới để vào phòng</p>
            <Field label="Tên hiển thị">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="Email">
              <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Mật khẩu" hint="Tối thiểu 6 ký tự">
              <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </Field>
          </Card>
        )}
        {error && !error.includes('phòng') && <p className="text-cap text-danger">{error}</p>}
        <Button type="submit" block disabled={busy}>
          {busy ? 'Đang vào phòng…' : 'Vào phòng'}
        </Button>
      </form>
    </Page>
  )
}

export function NewRoomPage() {
  const s = useSession()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [created, setCreated] = useState<{ id: number; inviteCode: string } | null>(null)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const r = await api<{ id: number; inviteCode: string }>('/rooms', { body: { name } })
      setCreated(r)
      s.selectRoom(r.id)
      await qc.invalidateQueries({ queryKey: ['me'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <Page title="Tạo phòng mới" back tabs={false}>
      {created ? (
        <Card className="text-center">
          <p className="text-body text-muted">Phòng đã được tạo. Gửi mã này cho bạn cùng phòng:</p>
          <p className="my-3 text-[28px] font-bold tracking-widest text-brand-dark">{created.inviteCode}</p>
          <Button block onClick={() => nav('/home', { replace: true })}>
            Vào Trang chủ
          </Button>
        </Card>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Tên phòng" error={error}>
            <input className={inputCls} placeholder="Ví dụ: Phòng 302 – Nhà trọ Cầu Giấy" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Button type="submit" block>
            Tạo phòng và sinh mã mời
          </Button>
        </form>
      )}
    </Page>
  )
}

/** Trạng thái rỗng: người dùng chưa có phòng nào. */
export function NoRoomPage() {
  const s = useSession()
  const nav = useNavigate()
  return (
    <Page title="Chào mừng" tabs={false} right={<button className="px-2 text-cap text-muted" onClick={() => { s.logout(); nav('/login') }}>Đăng xuất</button>}>
      <EmptyState
        emoji="🏠"
        text={`Xin chào ${s.user?.name ?? ''}! Bạn chưa ở phòng nào. Tạo phòng mới hoặc nhập mã mời từ bạn cùng phòng.`}
        action={
          <div className="flex w-full flex-col gap-2">
            <Button block onClick={() => nav('/rooms/new')}>
              <IconUsers size={18} /> Tạo phòng mới
            </Button>
            <Button block variant="secondary" onClick={() => nav('/join')}>
              Nhập mã mời
            </Button>
          </div>
        }
      />
    </Page>
  )
}

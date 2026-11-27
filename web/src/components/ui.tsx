import { ButtonHTMLAttributes, ReactNode, useEffect, useState } from 'react'
import { BmiCategory, Dish, Eater, Expiry, FridgeItem, Member, Reason, vnd } from '../lib'
import { IconClose, IconClock, IconShield } from './icons'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

// ---------- Avatar ----------
export function Avatar({ name, color, size = 32, ring, dim }: { name: string; color: string; size?: number; ring?: boolean; dim?: boolean }) {
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white', ring && 'ring-2 ring-white', dim && 'opacity-35')}
      style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}
      title={name}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

export function AvatarStack({ members, size = 30 }: { members: Member[]; size?: number }) {
  return (
    <div className="flex -space-x-2">
      {members.map((m) => (
        <Avatar key={m.id} name={m.name} color={m.color} size={size} ring />
      ))}
    </div>
  )
}

// ---------- Chip ----------
type Tone = 'green' | 'red' | 'yellow' | 'blue' | 'gray' | 'purple'
const toneCls: Record<Tone, string> = {
  green: 'bg-brand-light text-brand-dark',
  red: 'bg-danger-bg text-danger',
  yellow: 'bg-warn-bg text-warn-ink',
  blue: 'bg-info-bg text-info',
  gray: 'bg-[#EEF2EF] text-muted',
  purple: 'bg-[#F0EBFA] text-[#6A4FB5]',
}
export function Chip({ tone = 'green', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-btn px-2 py-0.5 text-cap font-medium', toneCls[tone], className)}>{children}</span>
}

export function ReasonChip({ r }: { r: Reason }) {
  return <Chip tone={r.level === 'gray' ? 'gray' : r.level}>{r.text}</Chip>
}

// ---------- ExpiryBadge ----------
const dot: Record<Expiry['level'], string> = { expired: 'bg-danger', red: 'bg-danger', yellow: 'bg-warn', green: 'bg-brand' }
const txt: Record<Expiry['level'], string> = { expired: 'text-danger', red: 'text-danger', yellow: 'text-warn-ink', green: 'text-muted' }
export function ExpiryBadge({ e }: { e: Expiry }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-cap font-medium', txt[e.level])}>
      <span className={cx('h-2 w-2 rounded-full', dot[e.level])} />
      {e.label}
    </span>
  )
}

// ---------- ItemRow ----------
export function ItemRow({ item, owner, onClick }: { item: FridgeItem; owner?: Member; onClick?: () => void }) {
  const lvl = item.expiry.level
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-card border border-line bg-white p-3 text-left active:bg-page">
      <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl', lvl === 'red' || lvl === 'expired' ? 'bg-danger-bg' : lvl === 'yellow' ? 'bg-warn-bg' : 'bg-brand-light')}>
        {item.icon || '🛒'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold text-ink">{item.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-cap text-muted">{item.quantityText}</span>
          <ExpiryBadge e={item.expiry} />
        </span>
      </span>
      {owner ? (
        <span className="flex shrink-0 flex-col items-center gap-0.5">
          <Avatar name={owner.name} color={owner.color} size={26} />
          <span className="text-[10px] text-muted">Riêng</span>
        </span>
      ) : (
        <Chip>Chung</Chip>
      )}
    </button>
  )
}

// ---------- SummaryCard ----------
export function SummaryCard({ icon, tone, label, value, desc, onClick, valueClass }: { icon: ReactNode; tone: Tone; label: string; value: ReactNode; desc: string; onClick?: () => void; valueClass?: string }) {
  return (
    <button onClick={onClick} className="flex min-w-0 flex-col items-start rounded-card border border-line bg-white p-3 text-left active:bg-page">
      <span className={cx('mb-2 flex h-8 w-8 items-center justify-center rounded-lg', toneCls[tone])}>{icon}</span>
      <span className="text-cap text-muted">{label}</span>
      <span className={cx('mt-0.5 w-full truncate text-[18px] font-bold leading-6 text-ink', valueClass)}>{value}</span>
      <span className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted">{desc}</span>
    </button>
  )
}

// ---------- DishCard ----------
export function DishCard({ dish, eaters, onClick, compact }: { dish: Dish; eaters?: Eater[]; onClick?: () => void; compact?: boolean }) {
  const used = dish.ingredients.filter((i) => !i.staple)
  const urgent = dish.reasons.some((r) => r.level === 'red')
  return (
    <button onClick={onClick} className={cx('w-full overflow-hidden rounded-card border bg-white text-left active:bg-page', urgent ? 'border-[#F1C4C2]' : 'border-line')}>
      <div className="flex gap-3 p-3">
        <span className={cx('flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl text-[40px]', urgent ? 'bg-danger-bg' : 'bg-brand-light')}>
          {dish.imageUrl ? <img src={dish.imageUrl} alt="" className="h-full w-full rounded-xl object-cover" /> : dish.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-card font-bold text-ink">{dish.name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-cap text-muted">
            <span className="inline-flex items-center gap-1">
              <IconClock size={13} />
              {dish.minutes} phút
            </span>
            <span>·</span>
            <span>{vnd(dish.costPerServing)}/suất</span>
            <span>·</span>
            <span>{dish.kcalPerServing} kcal</span>
          </div>
          {!compact && (
            <div className="mt-1 text-cap text-muted">
              Dùng:{' '}
              {used.map((i, idx) => (
                <span key={i.catalogId} className={i.available ? (i.near ? 'font-medium text-danger' : 'text-brand-dark') : 'text-muted line-through decoration-1'}>
                  {i.name.toLowerCase()}
                  {idx < used.length - 1 ? ', ' : ''}
                </span>
              ))}
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {dish.reasons.map((r) => (
              <ReasonChip key={r.text} r={r} />
            ))}
          </div>
        </div>
      </div>
      {eaters && eaters.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-[#FAFCFB] px-3 py-2">
          {eaters.map((e) => (
            <span key={e.id} className="inline-flex items-center gap-1.5 text-cap text-ink">
              <Avatar name={e.name} color={e.color} size={18} />
              {e.name} <b className="font-semibold">~{e.kcal} kcal</b>
            </span>
          ))}
        </div>
      )}
    </button>
  )
}

// ---------- MoneyRow ----------
export function MoneyRow({ m, paid, balance, isMe }: { m: Member; paid: number; balance: number; isMe?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Avatar name={m.name} color={m.color} size={36} />
      <div className="min-w-0 flex-1">
        <div className="text-body font-semibold text-ink">
          {m.name}
          {isMe && <span className="font-normal text-muted"> (bạn)</span>}
        </div>
        <div className="text-cap text-muted">Đã trả {vnd(paid)}</div>
      </div>
      <div className={cx('text-right text-card font-bold', balance > 0 ? 'text-brand' : balance < 0 ? 'text-danger' : 'text-muted')}>
        {vnd(balance, true)}
        <div className="text-[11px] font-normal text-muted">{balance > 0 ? 'được nhận' : balance < 0 ? 'cần trả' : 'đã cân bằng'}</div>
      </div>
    </div>
  )
}

// ---------- BmiScale ----------
export function BmiScale({ bmi }: { bmi: number }) {
  // Thang hiển thị 15 → 35.
  const min = 15,
    max = 35
  const pos = Math.min(100, Math.max(0, ((bmi - min) / (max - min)) * 100))
  const seg = [
    { to: 18.5, c: '#5AA9E6', l: 'Thiếu cân' },
    { to: 25, c: '#2E9E6A', l: 'Bình thường' },
    { to: 30, c: '#E0A100', l: 'Thừa cân' },
    { to: 35, c: '#D9534F', l: 'Béo phì' },
  ]
  let prev = min
  return (
    <div className="pt-4">
      <div className="relative">
        <div className="absolute -top-4 -translate-x-1/2 text-[12px] leading-none text-ink" style={{ left: `${pos}%` }}>
          ▼
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full">
          {seg.map((s) => {
            const w = ((s.to - prev) / (max - min)) * 100
            prev = s.to
            return <div key={s.l} style={{ width: `${w}%`, background: s.c }} />
          })}
        </div>
      </div>
      <div className="mt-1.5 flex text-[10px] text-muted">
        {(() => {
          let p = min
          return seg.map((s) => {
            const w = ((s.to - p) / (max - min)) * 100
            p = s.to
            return (
              <span key={s.l} style={{ width: `${w}%` }} className="truncate text-center">
                {s.l}
              </span>
            )
          })
        })()}
      </div>
    </div>
  )
}

export const bmiTone: Record<BmiCategory, Tone> = { underweight: 'blue', normal: 'green', overweight: 'yellow', obese: 'red' }

// ---------- PrivacyNote ----------
export function PrivacyNote({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-card bg-info-bg px-3 py-2.5 text-cap text-[#2B5C9E]">
      <IconShield size={18} className="mt-px shrink-0" />
      <span>
        <b className="font-semibold">Thông tin này chỉ mình bạn xem được.</b> {children ?? 'Bạn cùng phòng chỉ thấy khẩu phần gợi ý, không thấy BMI, cân nặng hay mục tiêu của bạn.'}
      </span>
    </div>
  )
}

// ---------- EmptyState ----------
export function EmptyState({ emoji, text, action }: { emoji: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line bg-white px-6 py-10 text-center">
      <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-brand-light text-[40px]">{emoji}</div>
      <p className="mb-4 max-w-[260px] text-body text-muted">{text}</p>
      {action}
    </div>
  )
}

// ---------- Button ----------
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
const btnCls: Record<BtnVariant, string> = {
  primary: 'bg-brand text-white active:bg-brand-dark disabled:bg-[#9FCFB7]',
  secondary: 'bg-brand-light text-brand-dark active:bg-[#D3EBDD]',
  ghost: 'text-brand-dark active:bg-brand-light',
  danger: 'bg-danger-bg text-danger active:bg-[#F6D3D1]',
  outline: 'border border-line bg-white text-ink active:bg-page',
}
export function Button({ variant = 'primary', block, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; block?: boolean }) {
  return (
    <button
      {...p}
      className={cx('inline-flex min-h-[44px] items-center justify-center gap-2 rounded-btn px-4 text-body font-semibold transition-colors disabled:cursor-not-allowed', btnCls[variant], block && 'w-full', className)}
    />
  )
}

// ---------- Form ----------
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-cap font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-cap text-danger">{error}</span> : hint ? <span className="mt-1 block text-cap text-muted">{hint}</span> : null}
    </label>
  )
}

export const inputCls =
  'w-full min-h-[44px] rounded-btn border border-line bg-white px-3 text-body text-ink outline-none placeholder:text-[#A4B0AA] focus:border-brand focus:ring-2 focus:ring-brand/15'

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; disabled?: boolean }[] }) {
  return (
    <div className="flex rounded-btn bg-[#E9EFEB] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-[36px] flex-1 rounded-lg px-2 text-cap font-semibold transition-colors disabled:opacity-40',
            value === o.value ? 'bg-white text-brand-dark shadow-sm' : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function FilterChip({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx('whitespace-nowrap rounded-btn border px-3 py-1.5 text-cap font-medium', active ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink')}
    >
      {children}
    </button>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-card border border-line bg-white p-4', className)}>{children}</div>
}

// ---------- Sheet & Modal ----------
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/35 animate-[fade_.15s_ease-out]" onClick={onClose} />
      <div className="relative max-h-[88vh] w-full max-w-[480px] overflow-y-auto rounded-t-[20px] bg-white pb-[max(16px,env(safe-area-inset-bottom))] animate-[up_.2s_ease-out]">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-4 py-3">
          <span className="text-card font-bold text-ink">{title}</span>
          <button onClick={onClose} className="-mr-2 rounded-full p-2 text-muted active:bg-page" aria-label="Đóng">
            <IconClose size={20} />
          </button>
        </div>
        <div className="px-4 pt-4">{children}</div>
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
      <div className="absolute inset-0 bg-black/35" onClick={onClose} />
      <div className="relative w-full max-w-[360px] rounded-[18px] bg-white p-5 animate-[pop_.15s_ease-out]">
        <div className="mb-3 flex items-start justify-between gap-3">
          <span className="text-card font-bold text-ink">{title}</span>
          <button onClick={onClose} className="-mr-2 -mt-1 rounded-full p-1.5 text-muted active:bg-page" aria-label="Đóng">
            <IconClose size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ---------- Toast ----------
let pushToast: (msg: string) => void = () => {}
export const toast = (msg: string) => pushToast(msg)

export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: number | undefined
    pushToast = (m) => {
      setMsg(m)
      window.clearTimeout(t)
      t = window.setTimeout(() => setMsg(null), 3200)
    }
    return () => window.clearTimeout(t)
  }, [])
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[92px] z-[60] flex justify-center px-6">
      <div className="max-w-[440px] rounded-btn bg-ink/90 px-4 py-2.5 text-center text-body text-white shadow-lg animate-[pop_.15s_ease-out]">{msg}</div>
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-muted">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-brand-light border-t-brand" />
      {label && <span className="text-body">{label}</span>}
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  return <div className="rounded-card bg-danger-bg px-3 py-2.5 text-body text-danger">{(error as Error)?.message ?? 'Có lỗi xảy ra'}</div>
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between">
      <h2 className="text-card font-bold text-ink">{children}</h2>
      {right}
    </div>
  )
}

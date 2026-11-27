import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, Dish, Eater, Meal, mealLabel, Menu, shortDate, vnd } from '../lib'
import { useRoom, useSession } from '../session'
import { Page } from '../components/layout'
import { Avatar, Button, Card, cx, DishCard, ErrorBox, ReasonChip, SectionTitle, Segmented, Spinner, toast } from '../components/ui'
import { IconCheck, IconClock, IconRefresh, IconUsers } from '../components/icons'
import { useMembers } from './Fridge'

interface SugResult {
  menu: Menu | null
  remaining: number
  limit: number
}

function mealNow(): Meal {
  const h = new Date().getHours()
  return h < 10 ? 'breakfast' : h < 14 ? 'lunch' : 'dinner'
}

const detailUrl = (d: Dish, m: Menu) => `/cook/${d.id}?eaters=${m.eaters.map((e) => e.id).join(',')}&meal=${m.meal}&k=${m.menuKcal}`

export function CookPage() {
  const { roomPath, room, user } = useRoom()
  const { hasHealth } = useSession()
  const nav = useNavigate()
  const qc = useQueryClient()
  const members = useMembers()
  const [meal, setMeal] = useState<Meal>(mealNow())
  const [eaters, setEaters] = useState<number[]>([user.id])
  const [result, setResult] = useState<SugResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>('')

  // Mở lại kết quả đã có trong ngày (không tính lượt).
  const last = useQuery({ queryKey: ['suggest-last', room.id, user.id], queryFn: () => api<SugResult>(roomPath('/suggestions/last')) })
  useEffect(() => {
    if (last.data && !result) {
      setResult(last.data)
      if (last.data.menu) {
        setMeal(last.data.menu.meal)
        setEaters(last.data.menu.eaters.map((e) => e.id))
      }
    }
  }, [last.data, result])

  const run = async (refresh = false) => {
    setBusy(true)
    setError('')
    try {
      const r = await api<SugResult>(roomPath('/suggestions'), { body: { meal, eaterIds: eaters, refresh } })
      setResult(r)
      qc.setQueryData(['suggest-last', room.id, user.id], r)
    } catch (e) {
      const err = e as ApiError
      setError(err.message)
      if (err.data?.remaining !== undefined) setResult((x) => (x ? { ...x, remaining: err.data.remaining } : x))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: number) => {
    if (id === user.id) return
    setEaters((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))
  }

  const menu = result?.menu
  const stale = !!menu && (menu.meal !== meal || [...menu.eaters.map((e) => e.id)].sort().join() !== [...eaters].sort().join())
  const noneComplete = !!menu && menu.dishes.length > 0 && menu.dishes.every((d) => !d.complete)
  const noProfile = menu?.eaters.filter((e) => !e.hasProfile && !e.isMe) ?? []

  const addMissing = async () => {
    if (!menu) return
    const names = new Set<string>()
    menu.dishes.forEach((d) => d.ingredients.filter((i) => !i.available && i.required).forEach((i) => names.add(i.name)))
    for (const n of names) await api(roomPath('/shopping'), { body: { name: n, quantity: '' } })
    await qc.invalidateQueries({ queryKey: ['shopping'] })
    toast(`Đã thêm ${names.size} nguyên liệu vào danh sách đi chợ`)
  }

  return (
    <Page title="Nấu gì hôm nay?">
      {!hasHealth && (
        <button onClick={() => nav('/profile/health')} className="mb-3 flex w-full items-center gap-3 rounded-card border border-[#BFD8F5] bg-info-bg p-3 text-left">
          <span className="text-2xl">🩺</span>
          <span className="flex-1">
            <span className="block text-body font-semibold text-ink">Tạo hồ sơ BMI để có khẩu phần riêng</span>
            <span className="block text-cap text-muted">Bạn vẫn xem được gợi ý với mức mặc định 2.000 kcal/ngày</span>
          </span>
          <span className="text-cap font-semibold text-info">Tạo →</span>
        </button>
      )}

      <Card>
        <span className="mb-1.5 block text-cap font-medium text-ink">Bữa</span>
        <Segmented value={meal} onChange={setMeal} options={(['breakfast', 'lunch', 'dinner'] as Meal[]).map((m) => ({ value: m, label: { breakfast: 'Sáng', lunch: 'Trưa', dinner: 'Tối' }[m] }))} />
        <span className="mb-1.5 mt-3 flex items-center gap-1 text-cap font-medium text-ink">
          <IconUsers size={15} /> Ăn cùng ai? <span className="font-normal text-muted">(bấm để bật/tắt)</span>
        </span>
        <div className="flex flex-wrap gap-3">
          {members.map((m) => {
            const on = eaters.includes(m.id)
            return (
              <button key={m.id} onClick={() => toggle(m.id)} className="flex flex-col items-center gap-1">
                <span className={cx('relative rounded-full p-0.5', on ? 'ring-2 ring-brand' : '')}>
                  <Avatar name={m.name} color={m.color} size={40} dim={!on} />
                  {on && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-white">
                      <IconCheck size={11} strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className={cx('text-cap', on ? 'font-semibold text-ink' : 'text-muted')}>{m.id === user.id ? 'Bạn' : m.name}</span>
              </button>
            )
          })}
        </div>
        <Button block className="mt-4" onClick={() => run(false)} disabled={busy}>
          {busy ? 'Đang chọn món…' : menu && !stale ? 'Xem lại gợi ý' : 'Gợi ý 3 món'}
        </Button>
      </Card>

      {error && <div className="mt-3"><ErrorBox error={{ message: error }} /></div>}
      {(last.isLoading || busy) && <Spinner />}

      {menu && !busy && (
        <>
          <SectionTitle right={<span className="text-cap text-muted">{mealLabel[menu.meal]} · {menu.eaters.length} người</span>}>Gợi ý cho bạn</SectionTitle>
          {stale && <p className="mb-2 text-cap text-warn-ink">Bạn vừa đổi bữa hoặc người ăn – bấm “Gợi ý 3 món” để cập nhật.</p>}
          {noneComplete && (
            <div className="mb-2 rounded-card border border-line bg-white p-3">
              <p className="text-body text-ink">Tủ chưa đủ nguyên liệu cho món nào. Đây là 3 món thiếu ít nguyên liệu nhất:</p>
              <Button variant="secondary" block className="mt-2" onClick={addMissing}>
                Thêm phần thiếu vào danh sách đi chợ
              </Button>
            </div>
          )}
          <div className="space-y-2">
            {menu.dishes.map((d) => (
              <DishCard key={d.id} dish={d} eaters={menu.eaters} onClick={() => nav(detailUrl(d, menu))} />
            ))}
          </div>
          {noProfile.length > 0 && (
            <p className="mt-2 text-cap text-muted">{noProfile.map((e) => e.name).join(', ')} chưa có hồ sơ – dùng mức mặc định 2.000 kcal/ngày.</p>
          )}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-cap text-muted">
              Còn <b className="text-ink">{result!.remaining}/{result!.limit}</b> lượt gợi ý hôm nay
            </span>
            <Button variant="ghost" className="!min-h-[36px] !px-2" onClick={() => run(true)} disabled={result!.remaining <= 0 || stale}>
              <IconRefresh size={16} /> Đổi gợi ý khác
            </Button>
          </div>
          <p className="mt-2 rounded-btn bg-[#EEF2EF] px-3 py-2 text-cap text-muted">Calo là ước tính, chỉ mang tính tham khảo. Thực đơn {menu.menuKcal} kcal/suất chuẩn.</p>
        </>
      )}
    </Page>
  )
}

interface Detail {
  dish: Dish
  steps: string[]
  meal: Meal
  eaters: Eater[]
  menuKcal: number
  totalServings: number
  totalCost: number
}

export function RecipePage() {
  const { recipeId } = useParams()
  const [params] = useSearchParams()
  const { room, roomPath } = useRoom()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [cooking, setCooking] = useState(false)
  const qs = `room=${room.id}&eaters=${params.get('eaters') ?? ''}&meal=${params.get('meal') ?? 'dinner'}&k=${params.get('k') ?? ''}`
  const q = useQuery({ queryKey: ['recipe', recipeId, qs], queryFn: () => api<Detail>(`/recipes/${recipeId}?${qs}`) })

  const cook = async () => {
    if (!q.data) return
    setCooking(true)
    try {
      const r = await api<{ message: string }>(roomPath('/cook'), {
        body: { recipeId: q.data.dish.id, eaterIds: q.data.eaters.map((e) => e.id), meal: q.data.meal, menuKcal: q.data.menuKcal },
      })
      await qc.invalidateQueries()
      toast(r.message)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setCooking(false)
    }
  }

  if (q.isLoading) return <Page title="Chi tiết món" back tabs={false}><Spinner /></Page>
  if (q.error || !q.data) return <Page title="Chi tiết món" back tabs={false}><ErrorBox error={q.error} /></Page>
  const { dish, eaters, steps } = q.data
  const ings = dish.ingredients.filter((i) => !i.staple)
  const missing = ings.filter((i) => !i.available).length

  return (
    <Page title="Chi tiết món" back tabs={false}>
      <div className="overflow-hidden rounded-card border border-line bg-white">
        <div className="flex h-36 items-center justify-center bg-gradient-to-br from-brand-light to-[#F3FAF6] text-[72px]">
          {dish.imageUrl ? <img src={dish.imageUrl} alt="" className="h-full w-full object-cover" /> : dish.icon}
        </div>
        <div className="p-4">
          <h2 className="text-[20px] font-bold leading-7 text-ink">{dish.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-cap text-muted">
            <span className="inline-flex items-center gap-1"><IconUsers size={14} /> {eaters.length} người ăn</span>
            <span className="inline-flex items-center gap-1"><IconClock size={14} /> {dish.minutes} phút</span>
            <span>Tổng ~{vnd(q.data.totalCost)}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {dish.reasons.map((r) => (
              <ReasonChip key={r.text} r={r} />
            ))}
          </div>
        </div>
      </div>

      <SectionTitle right={<span className="text-cap text-muted">{mealLabel[q.data.meal]}</span>}>Khẩu phần theo từng người</SectionTitle>
      <div className="divide-y divide-line rounded-card border border-line bg-white px-3">
        {eaters.map((e) => (
          <div key={e.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={e.name} color={e.color} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-ink">
                {e.name}
                {e.isMe && <span className="font-normal text-muted"> (bạn)</span>}
              </div>
              <div className="text-cap text-muted">{e.portion}</div>
              {e.isMe && e.target && <div className="text-[11px] text-brand-dark">Mục tiêu của bạn ~{e.target.toLocaleString('vi-VN')} kcal/ngày</div>}
              {!e.hasProfile && <div className="text-[11px] text-muted">Chưa có hồ sơ · mức mặc định</div>}
            </div>
            <div className="text-right">
              <div className="text-card font-bold text-ink">~{e.kcal}</div>
              <div className="text-[11px] text-muted">kcal cả bữa</div>
            </div>
          </div>
        ))}
      </div>

      <SectionTitle right={<span className="text-cap text-muted">Nấu {q.data.totalServings.toLocaleString('vi-VN')} suất</span>}>Nguyên liệu</SectionTitle>
      <div className="divide-y divide-line rounded-card border border-line bg-white px-3">
        {ings.map((i) => (
          <div key={i.catalogId} className="flex items-center gap-3 py-2.5">
            <span className={cx('flex h-9 w-9 items-center justify-center rounded-lg text-lg', i.available ? 'bg-brand-light' : 'bg-[#EEF2EF] grayscale')}>{i.icon}</span>
            <div className="min-w-0 flex-1">
              <div className={cx('text-body font-semibold', i.available ? 'text-ink' : 'text-muted')}>
                {i.name} {!i.required && <span className="text-cap font-normal text-muted">(tùy chọn)</span>}
              </div>
              <div className={cx('text-cap', i.available ? (i.near ? 'text-danger' : 'text-brand-dark') : 'text-muted')}>
                {i.available ? `Có trong tủ${i.expiresOn ? ` · HSD ${shortDate(i.expiresOn)}` : ''}` : 'Thiếu – sẽ thêm vào danh sách đi chợ'}
              </div>
            </div>
            <span className="text-cap font-medium text-ink">{i.amountText}</span>
          </div>
        ))}
      </div>

      <SectionTitle>Các bước nấu</SectionTitle>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-card border border-line bg-white p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-cap font-bold text-white">{i + 1}</span>
            <span className="text-body text-ink">{s}</span>
          </li>
        ))}
      </ol>

      <div className="h-24" />
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <Button block onClick={cook} disabled={cooking}>
          {cooking ? 'Đang cập nhật tủ…' : 'Nấu món này'}
        </Button>
        <button className="mt-1 w-full py-1 text-cap text-muted" onClick={() => nav('/shopping')}>
          {missing > 0 ? `${missing} nguyên liệu thiếu sẽ vào danh sách đi chợ` : 'Đủ nguyên liệu trong tủ'}
        </button>
      </div>
    </Page>
  )
}

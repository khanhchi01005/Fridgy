import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ShoppingItem, vnd } from '../lib'
import { useRoom } from '../session'
import { Page } from '../components/layout'
import { Button, Chip, cx, EmptyState, ErrorBox, inputCls, Modal, SectionTitle, Spinner, toast } from '../components/ui'
import { IconCheck, IconPlus } from '../components/icons'

interface Partner {
  id: string
  name: string
  eta: string
  total: number
  count: number
}

export function ShoppingPage() {
  const { roomPath, room } = useRoom()
  const qc = useQueryClient()
  const nav = useNavigate()
  const q = useQuery({ queryKey: ['shopping', room.id], queryFn: () => api<{ items: ShoppingItem[]; partners: Partner[] }>(roomPath('/shopping')) })
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [order, setOrder] = useState<Partner | null>(null)
  const [busy, setBusy] = useState(false)

  const toggle = async (it: ShoppingItem) => {
    qc.setQueryData(['shopping', room.id], (d: any) => d && { ...d, items: d.items.map((x: ShoppingItem) => (x.id === it.id ? { ...x, bought: !x.bought } : x)) })
    await api(roomPath(`/shopping/${it.id}`), { method: 'PATCH', body: { bought: !it.bought } })
    qc.invalidateQueries({ queryKey: ['shopping', room.id] })
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    await api(roomPath('/shopping'), { body: { name, quantity: qty } })
    setName('')
    setQty('')
    qc.invalidateQueries({ queryKey: ['shopping', room.id] })
  }
  const place = async () => {
    if (!order) return
    setBusy(true)
    try {
      const r = await api<{ count: number; expense: { amount: number } }>(roomPath('/orders'), { body: { partnerId: order.id } })
      await qc.invalidateQueries()
      setOrder(null)
      toast(`Đã đặt ${r.count} món qua ${order.name} · Ghi ${vnd(r.expense.amount)} vào Chia tiền`)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const items = q.data?.items ?? []
  const pending = items.filter((i) => !i.bought)

  return (
    <Page title="Đi chợ">
      <div className="rounded-card bg-brand-light px-3 py-2.5 text-cap text-brand-dark">🪄 Tự tạo từ món đã chọn và đồ sắp hết trong tủ. Mọi người trong phòng cùng thấy danh sách này.</div>
      {q.isLoading && <Spinner />}
      {q.error && <ErrorBox error={q.error} />}

      <SectionTitle right={<span className="text-cap text-muted">{pending.length} món cần mua</span>}>Danh sách chung</SectionTitle>
      {q.data && items.length === 0 ? (
        <EmptyState emoji="🛒" text="Danh sách đi chợ đang trống. Chọn một món ở tab Nấu gì để tự thêm nguyên liệu còn thiếu." action={<Button onClick={() => nav('/cook')}>Mở Nấu gì</Button>} />
      ) : (
        <div className="divide-y divide-line rounded-card border border-line bg-white px-3">
          {items.map((it) => (
            <button key={it.id} onClick={() => toggle(it)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2', it.bought ? 'border-brand bg-brand text-white' : 'border-line')}>
                {it.bought && <IconCheck size={16} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cx('block text-body font-semibold', it.bought ? 'text-muted line-through' : 'text-ink')}>
                  {it.name} {it.quantity && <span className="font-normal text-muted">· {it.quantity}</span>}
                </span>
              </span>
              <Chip tone={it.source.startsWith('Món') ? 'green' : it.source.startsWith('Sắp') ? 'yellow' : 'gray'}>{it.source}</Chip>
            </button>
          ))}
          <form onSubmit={add} className="flex items-center gap-2 py-2.5">
            <input className={inputCls + ' flex-1'} placeholder="Thêm món…" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={inputCls + ' !w-20'} placeholder="SL" value={qty} onChange={(e) => setQty(e.target.value)} />
            <button type="submit" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-brand text-white" aria-label="Thêm">
              <IconPlus size={20} />
            </button>
          </form>
        </div>
      )}

      <SectionTitle right={<Chip tone="gray">Giả lập</Chip>}>Đặt online qua đối tác</SectionTitle>
      <div className="space-y-2">
        {q.data?.partners.map((p, i) => (
          <div key={p.id} className="flex items-center gap-3 rounded-card border border-line bg-white p-3">
            <span className={cx('flex h-11 w-11 items-center justify-center rounded-xl text-xl', i === 0 ? 'bg-brand-light' : 'bg-info-bg')}>{i === 0 ? '🛵' : '🚚'}</span>
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-ink">{p.name}</div>
              <div className="text-cap text-muted">{p.eta}</div>
              <div className="text-body font-bold text-ink">{vnd(p.total)}</div>
            </div>
            <Button className="!min-h-[38px] !px-3" disabled={p.count === 0} onClick={() => setOrder(p)}>
              Đặt {p.count} món
            </Button>
          </div>
        ))}
      </div>

      <Modal open={!!order} onClose={() => setOrder(null)} title={`Đặt qua ${order?.name}`}>
        {order && (
          <>
            <ul className="mb-3 space-y-1 text-body text-ink">
              {pending.map((i) => (
                <li key={i.id}>• {i.name} {i.quantity && <span className="text-muted">({i.quantity})</span>}</li>
              ))}
            </ul>
            <div className="flex items-center justify-between rounded-btn bg-page px-3 py-2">
              <span className="text-body text-muted">Tổng · {order.eta.toLowerCase()}</span>
              <span className="text-card font-bold text-ink">{vnd(order.total)}</span>
            </div>
            <p className="mt-2 text-cap text-muted">Bạn là người trả. Khoản chi sẽ được chia đều cho cả phòng và các món được đánh dấu đã mua.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setOrder(null)}>
                Hủy
              </Button>
              <Button onClick={place} disabled={busy}>
                {busy ? 'Đang đặt…' : 'Xác nhận đặt'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </Page>
  )
}

import { FormEvent, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { api, dateTime, Expense, Member, Settlement, vnd } from '../lib'
import { useRoom } from '../session'
import { Page } from '../components/layout'
import { Avatar, Button, Chip, cx, ErrorBox, Field, inputCls, Modal, MoneyRow, SectionTitle, Segmented, Sheet, Spinner, toast } from '../components/ui'
import { IconLock, IconPlus, IconQr } from '../components/icons'
import { useMembers } from './Fridge'

interface Balances {
  month: number
  total: number
  perPerson?: number
  members: (Member & { paid: number; balance: number })[]
  transfers: { from: number; to: number; amount: number }[]
}

export function SplitPage() {
  const { roomPath, room, user } = useRoom()
  const qc = useQueryClient()
  const members = useMembers()
  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members])
  const bal = useQuery({ queryKey: ['balances', room.id], queryFn: () => api<Balances>(roomPath('/balances')) })
  const hist = useQuery({ queryKey: ['expenses', room.id], queryFn: () => api<{ expenses: Expense[]; settlements: Settlement[] }>(roomPath('/expenses')) })
  const [qr, setQr] = useState<{ from: number; to: number; amount: number } | null>(null)
  const [add, setAdd] = useState(false)
  const [premium, setPremium] = useState(false)

  const settle = async (t: { from: number; to: number; amount: number }) => {
    await api(roomPath('/settlements'), { body: t })
    await qc.invalidateQueries()
    toast(`Đã ghi nhận ${byId[t.from]?.name} trả ${byId[t.to]?.name} ${vnd(t.amount)}`)
  }

  const history = useMemo(() => {
    const rows: { key: string; at: string; node: JSX.Element }[] = []
    hist.data?.expenses.forEach((e) => {
      const payer = byId[e.payerId]
      const mine = e.shares.find((s) => s.userId === user.id)?.amount ?? 0
      rows.push({
        key: 'e' + e.id,
        at: e.createdAt,
        node: (
          <div className="flex items-center gap-3 py-2.5">
            {payer && <Avatar name={payer.name} color={payer.color} size={32} />}
            <div className="min-w-0 flex-1">
              <div className="truncate text-body font-semibold text-ink">{e.description}</div>
              <div className="text-cap text-muted">
                {payer?.name} trả · {dateTime(e.createdAt)}
                {e.source === 'receipt' && ' · 🧾 hóa đơn'}
                {e.source === 'order' && ' · 🛵 đặt online'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-body font-bold text-ink">{vnd(e.amount)}</div>
              {mine > 0 && <div className="text-[11px] text-muted">phần bạn {vnd(mine)}</div>}
            </div>
          </div>
        ),
      })
    })
    hist.data?.settlements.forEach((s) =>
      rows.push({
        key: 's' + s.id,
        at: s.createdAt,
        node: (
          <div className="flex items-center gap-3 py-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-light text-brand">✓</span>
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-ink">
                {byId[s.fromUser]?.name} → {byId[s.toUser]?.name}
              </div>
              <div className="text-cap text-muted">Đã thanh toán · {dateTime(s.createdAt)}</div>
            </div>
            <div className="text-body font-bold text-brand">{vnd(s.amount)}</div>
          </div>
        ),
      }),
    )
    return rows.sort((a, b) => b.at.localeCompare(a.at))
  }, [hist.data, byId, user.id])

  return (
    <Page
      title="Chia tiền"
      right={
        <button onClick={() => setPremium(true)} className="flex items-center gap-1 rounded-btn border border-line px-2.5 py-1.5 text-cap font-semibold text-muted">
          <IconLock size={14} /> Báo cáo (Premium)
        </button>
      }
    >
      {bal.isLoading && <Spinner />}
      {bal.error && <ErrorBox error={bal.error} />}
      {bal.data && (
        <>
          <div className="rounded-card bg-brand-dark p-4 text-white">
            <div className="text-cap text-white/80">Tháng {bal.data.month} · Tổng chi tiêu ăn uống</div>
            <div className="mt-1 text-[30px] font-bold leading-9">{vnd(bal.data.total)}</div>
            {bal.data.perPerson !== undefined && <div className="mt-1 text-body text-white/90">Mỗi người {vnd(bal.data.perPerson)}</div>}
          </div>

          <div className="mt-3 divide-y divide-line rounded-card border border-line bg-white px-3">
            {bal.data.members.map((m) => (
              <MoneyRow key={m.id} m={m} paid={m.paid} balance={m.balance} isMe={m.id === user.id} />
            ))}
          </div>

          <SectionTitle>Cách trả gọn nhất ({bal.data.transfers.length} lượt chuyển)</SectionTitle>
          {bal.data.transfers.length === 0 ? (
            <p className="rounded-card border border-line bg-white p-3 text-body text-muted">🎉 Mọi người đã cân bằng, không ai nợ ai.</p>
          ) : (
            <div className="space-y-2">
              {bal.data.transfers.map((t) => {
                const f = byId[t.from],
                  to = byId[t.to]
                if (!f || !to) return null
                return (
                  <div key={`${t.from}-${t.to}`} className={cx('rounded-card border bg-white p-3', t.from === user.id ? 'border-[#F1C4C2]' : 'border-line')}>
                    <div className="flex items-center gap-2">
                      <Avatar name={f.name} color={f.color} size={28} />
                      <span className="text-body font-semibold text-ink">{f.name}</span>
                      <span className="text-muted">→</span>
                      <Avatar name={to.name} color={to.color} size={28} />
                      <span className="text-body font-semibold text-ink">{to.name}</span>
                      <span className="ml-auto text-card font-bold text-danger">{vnd(t.amount)}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Button variant="outline" className="!min-h-[38px]" onClick={() => setQr(t)}>
                        <IconQr size={16} /> QR chuyển
                      </Button>
                      <Button variant="secondary" className="!min-h-[38px]" onClick={() => settle(t)}>
                        Đã trả
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      <SectionTitle
        right={
          <Button variant="ghost" className="!min-h-[32px] !px-2" onClick={() => setAdd(true)}>
            <IconPlus size={16} /> Thêm khoản chi
          </Button>
        }
      >
        Lịch sử
      </SectionTitle>
      <div className="divide-y divide-line rounded-card border border-line bg-white px-3">
        {history.length === 0 && <p className="py-4 text-center text-body text-muted">Chưa có khoản chi nào</p>}
        {history.map((h) => (
          <div key={h.key}>{h.node}</div>
        ))}
      </div>

      <Modal open={!!qr} onClose={() => setQr(null)} title="Mã QR chuyển khoản">
        {qr && (
          <div className="flex flex-col items-center text-center">
            <div className="rounded-card border border-line p-3">
              <QRCodeSVG value={`TLC|${room.inviteCode}|${byId[qr.from]?.name}->${byId[qr.to]?.name}|${qr.amount}`} size={180} />
            </div>
            <p className="mt-3 text-body text-ink">
              {byId[qr.from]?.name} chuyển cho <b>{byId[qr.to]?.name}</b>
            </p>
            <p className="text-[26px] font-bold text-danger">{vnd(qr.amount)}</p>
            <p className="text-cap text-muted">Ảnh QR minh họa (bản demo)</p>
            <Button
              block
              className="mt-3"
              onClick={() => {
                settle(qr)
                setQr(null)
              }}
            >
              Đã chuyển xong
            </Button>
          </div>
        )}
      </Modal>
      <Modal open={premium} onClose={() => setPremium(false)} title="Báo cáo chi tiêu (Premium)">
        <p className="text-body text-muted">Biểu đồ chi tiêu theo tháng, theo người và xuất file Excel có trong gói Premium. Tính năng này chưa có trong bản demo.</p>
      </Modal>
      <AddExpenseSheet open={add} onClose={() => setAdd(false)} members={members} />
    </Page>
  )
}

function AddExpenseSheet({ open, onClose, members }: { open: boolean; onClose: () => void; members: Member[] }) {
  const { roomPath, user } = useRoom()
  const qc = useQueryClient()
  const [desc, setDesc] = useState('')
  const [amount, setAmount] = useState('')
  const [payer, setPayer] = useState(user.id)
  const [mode, setMode] = useState<'equal' | 'custom'>('equal')
  const [parts, setParts] = useState<number[]>(members.map((m) => m.id))
  const [custom, setCustom] = useState<Record<number, string>>({})
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState('')

  const amt = Number(amount.replace(/\D/g, '')) || 0
  const activeParts = parts.length ? parts : members.map((m) => m.id)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    try {
      let receiptUrl = ''
      if (file) {
        // Lưu ảnh hóa đơn (bỏ qua kết quả nhận diện).
        const fd = new FormData()
        fd.append('file', file)
        receiptUrl = (await api<{ receiptUrl: string }>(roomPath('/receipts'), { form: fd })).receiptUrl
      }
      const shares = Object.fromEntries(Object.entries(custom).map(([k, v]) => [k, Number(v.replace(/\D/g, '')) || 0]))
      await api(roomPath('/expenses'), { body: { description: desc, amount: amt, payerId: payer, mode, participants: activeParts, shares, receiptUrl } })
      await qc.invalidateQueries()
      toast('Đã thêm khoản chi')
      setDesc('')
      setAmount('')
      setCustom({})
      setFile(null)
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Thêm khoản chi">
      <form onSubmit={submit} className="space-y-3 pb-2">
        <Field label="Mô tả">
          <input className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ví dụ: Đi chợ cuối tuần" required />
        </Field>
        <Field label="Số tiền (đ)">
          <input className={inputCls} inputMode="numeric" value={amt ? amt.toLocaleString('vi-VN') : amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" required />
        </Field>
        <div>
          <span className="mb-1 block text-cap font-medium text-ink">Người trả</span>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <button type="button" key={m.id} onClick={() => setPayer(m.id)} className={cx('flex items-center gap-1.5 rounded-btn border px-2 py-1.5', payer === m.id ? 'border-brand bg-brand-light' : 'border-line')}>
                <Avatar name={m.name} color={m.color} size={22} />
                <span className="text-cap font-semibold">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1 block text-cap font-medium text-ink">Cách chia</span>
          <Segmented value={mode} onChange={setMode} options={[{ value: 'equal', label: 'Chia đều' }, { value: 'custom', label: 'Theo phần' }]} />
        </div>
        <div className="space-y-1.5">
          <span className="block text-cap font-medium text-ink">Chia cho ai</span>
          {members.map((m) => {
            const on = activeParts.includes(m.id)
            return (
              <div key={m.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => mode === 'equal' && setParts(on ? activeParts.filter((x) => x !== m.id) : [...activeParts, m.id])}
                  className={cx('flex flex-1 items-center gap-2 rounded-btn border px-2 py-1.5 text-left', mode === 'custom' || on ? 'border-brand bg-brand-light' : 'border-line opacity-60')}
                >
                  <Avatar name={m.name} color={m.color} size={24} />
                  <span className="flex-1 text-body">{m.name}</span>
                  {mode === 'equal' && on && <span className="text-cap text-muted">{amt ? vnd(Math.floor(amt / activeParts.length / 1000) * 1000) : ''}</span>}
                </button>
                {mode === 'custom' && (
                  <input className={inputCls + ' !w-32'} inputMode="numeric" placeholder="0" value={custom[m.id] ?? ''} onChange={(e) => setCustom({ ...custom, [m.id]: e.target.value })} />
                )}
              </div>
            )
          })}
        </div>
        <Field label="Ảnh hóa đơn (tùy chọn)">
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-cap text-muted file:mr-3 file:rounded-btn file:border-0 file:bg-brand-light file:px-3 file:py-2 file:text-cap file:font-semibold file:text-brand-dark" />
        </Field>
        {err && <p className="text-cap text-danger">{err}</p>}
        <Button type="submit" block>
          Lưu khoản chi
        </Button>
        <p className="text-center text-[11px] text-muted">
          <Chip tone="gray">Chia đều</Chip> làm tròn đến 1.000đ, phần dư dồn cho người trả
        </p>
      </form>
    </Sheet>
  )
}

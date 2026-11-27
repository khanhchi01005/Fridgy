import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, api, CatalogItem, Compartment, compartmentLabel, vnd } from '../lib'
import { useRoom, useSession } from '../session'
import { Page } from '../components/layout'
import { Button, Card, cx, Field, inputCls, Segmented, Spinner, toast } from '../components/ui'
import { IconCamera, IconCheck } from '../components/icons'
import { OwnerPicker, useMembers } from './Fridge'

interface RecItem {
  name: string
  catalogId: number | null
  quantity: number
  unit: string
  price: number
  expiresOn: string
  compartment: Compartment
  icon: string
  ownerId: number | null
  selected: boolean
}

export function FridgeAddPage() {
  const [tab, setTab] = useState<'receipt' | 'quick'>('receipt')
  return (
    <Page title="Thêm đồ" back="/fridge" tabs={false}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'receipt', label: '📷  Chụp hóa đơn' },
          { value: 'quick', label: '✍️  Nhập nhanh' },
        ]}
      />
      <div className="mt-4">{tab === 'receipt' ? <ReceiptTab /> : <QuickTab />}</div>
    </Page>
  )
}

/** Vẽ một ảnh hóa đơn mẫu để demo khi không có ảnh thật. */
function sampleReceiptBlob(): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = 480
  c.height = 720
  const g = c.getContext('2d')!
  g.fillStyle = '#fffdf6'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#222'
  g.font = 'bold 26px monospace'
  g.textAlign = 'center'
  g.fillText('SIÊU THỊ MINI 24H', 240, 60)
  g.font = '16px monospace'
  g.fillText('HÓA ĐƠN BÁN LẺ', 240, 90)
  g.textAlign = 'left'
  const rows: [string, string][] = [
    ['Thit ba chi 300g', '45.000'],
    ['Trung ga 10 qua', '35.000'],
    ['Ca chua 1kg', '25.000'],
    ['Sua chua loc 4', '20.000'],
    ['Toi', '15.000'],
    ['Gao ST25 3kg', '90.000'],
    ['Dau an 1L', '70.000'],
    ['Banh mi 4 o', '20.000'],
  ]
  let y = 150
  for (const [n, p] of rows) {
    g.fillText(n, 40, y)
    g.textAlign = 'right'
    g.fillText(p, 440, y)
    g.textAlign = 'left'
    y += 44
  }
  g.fillRect(40, y, 400, 2)
  g.font = 'bold 20px monospace'
  g.fillText('TONG CONG', 40, y + 40)
  g.textAlign = 'right'
  g.fillText('320.000', 440, y + 40)
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'))
}

function ReceiptTab() {
  const { roomPath, user } = useRoom()
  const qc = useQueryClient()
  const nav = useNavigate()
  const members = useMembers()
  const fileRef = useRef<HTMLInputElement>(null)
  const [stage, setStage] = useState<'pick' | 'scanning' | 'review'>('pick')
  const [preview, setPreview] = useState<string | null>(null)
  const [items, setItems] = useState<RecItem[]>([])
  const [receiptUrl, setReceiptUrl] = useState('')
  const [source, setSource] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const upload = async (blob: Blob, name: string) => {
    setPreview(URL.createObjectURL(blob))
    setStage('scanning')
    const fd = new FormData()
    fd.append('file', blob, name)
    try {
      const [r] = await Promise.all([
        api<{ receiptUrl: string; items: Omit<RecItem, 'ownerId' | 'selected'>[]; source: string }>(roomPath('/receipts'), { form: fd }),
        new Promise((res) => setTimeout(res, 1400)),
      ])
      setItems(r.items.map((i) => ({ ...i, ownerId: null, selected: true })))
      setReceiptUrl(r.receiptUrl)
      setSource(r.source)
      setStage('review')
    } catch (e) {
      toast((e as Error).message)
      setStage('pick')
    }
  }

  const n = members.length || 1
  const selected = items.filter((i) => i.selected)
  const shared = selected.filter((i) => i.ownerId === null).reduce((s, i) => s + i.price, 0)
  const total = selected.reduce((s, i) => s + i.price, 0)
  const each = Math.floor(shared / n / 1000) * 1000

  const update = (idx: number, patch: Partial<RecItem>) => setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, ...patch } : it)))

  const save = async () => {
    setSaving(true)
    try {
      const r = await api<{ created: number; sharedAmount: number }>(roomPath('/receipts/confirm'), { body: { receiptUrl, items } })
      await qc.invalidateQueries()
      toast(`Đã thêm ${r.created} món vào tủ${r.sharedAmount ? ` · Ghi ${vnd(r.sharedAmount)} vào Chia tiền` : ''}`)
      nav('/fridge')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (stage === 'pick')
    return (
      <div>
        <button
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center rounded-card border-2 border-dashed border-[#B9DCC8] bg-white px-6 py-10 text-center active:bg-brand-light"
        >
          <span className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-brand-light text-brand">
            <IconCamera size={32} />
          </span>
          <span className="text-card font-bold text-ink">Chụp hoặc chọn ảnh hóa đơn</span>
          <span className="mt-1 text-cap text-muted">Hệ thống tự nhận diện món, giá và gợi ý hạn dùng</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) upload(f, f.name)
            e.target.value = ''
          }}
        />
        <Button variant="secondary" block className="mt-3" onClick={async () => upload(await sampleReceiptBlob(), 'hoa-don-mau.png')}>
          Dùng ảnh hóa đơn mẫu
        </Button>
        <p className="mt-3 text-center text-cap text-muted">Sau khi nhận diện, bạn có thể sửa từng món trước khi lưu.</p>
      </div>
    )

  if (stage === 'scanning')
    return (
      <div className="flex flex-col items-center">
        {preview && (
          <div className="relative mb-2 h-56 w-40 overflow-hidden rounded-xl border border-line">
            <img src={preview} alt="Hóa đơn" className="h-full w-full object-cover" />
            <div className="absolute inset-x-0 h-1 animate-[scan_1.2s_ease-in-out_infinite] bg-brand shadow-[0_0_12px_#2E9E6A]" />
          </div>
        )}
        <Spinner label="Đang nhận diện hóa đơn…" />
      </div>
    )

  return (
    <div className="pb-48">
      <div className="mb-3 flex items-center gap-3">
        {preview && <img src={preview} alt="" className="h-14 w-10 rounded-md border border-line object-cover" />}
        <div className="flex-1">
          <div className="text-card font-bold text-ink">Nhận diện được {items.length} món</div>
          <div className="text-cap text-muted">
            Tổng hóa đơn {vnd(items.reduce((s, i) => s + i.price, 0))} · {source === 'ai' ? 'Đọc bằng AI' : 'Kết quả mẫu'}
          </div>
        </div>
        <button className="text-cap font-semibold text-brand-dark" onClick={() => setStage('pick')}>
          Chụp lại
        </button>
      </div>
      <div className="space-y-2">
        {items.map((it, idx) => (
          <div key={idx} className={cx('rounded-card border bg-white p-3', it.selected ? 'border-line' : 'border-line opacity-55')}>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => update(idx, { selected: !it.selected })}
                className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2', it.selected ? 'border-brand bg-brand text-white' : 'border-line bg-white')}
                aria-label="Chọn"
              >
                {it.selected && <IconCheck size={16} />}
              </button>
              <span className="text-xl">{it.icon || '🛒'}</span>
              <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{it.name}</span>
              <span className="text-body font-semibold text-ink">{vnd(it.price)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-[34px]">
              <label className="flex items-center gap-1 text-cap text-muted">
                HSD
                <input type="date" value={it.expiresOn} onChange={(e) => update(idx, { expiresOn: e.target.value })} className="rounded-md border border-line px-1.5 py-1 text-cap text-ink" />
              </label>
              <OwnerPicker owner={it.ownerId} setOwner={(o) => update(idx, { ownerId: o })} members={members} meId={user.id} compact />
            </div>
          </div>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="mb-2 rounded-btn bg-warn-bg px-3 py-2 text-cap text-warn-ink">
          <b className="font-semibold">Chia tiền:</b> {vnd(shared)} đồ chung ÷ {n} = {vnd(each)}/người
          {total > shared && <span className="block text-[11px] opacity-80">Đồ riêng {vnd(total - shared)} không ghi vào Chia tiền</span>}
        </div>
        <Button block onClick={save} disabled={saving || selected.length === 0}>
          {saving ? 'Đang lưu…' : 'Lưu vào tủ & ghi vào Chia tiền'}
        </Button>
      </div>
    </div>
  )
}

function QuickTab() {
  const { roomPath, user } = useRoom()
  const { config } = useSession()
  const today = config?.today ?? new Date().toISOString().slice(0, 10)
  const qc = useQueryClient()
  const nav = useNavigate()
  const members = useMembers()
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: () => api<CatalogItem[]>('/catalog') })
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [unit, setUnit] = useState('')
  const [comp, setComp] = useState<Compartment>('fridge')
  const [exp, setExp] = useState(addDays(today, 7))
  const [owner, setOwner] = useState<number | null>(null)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)

  const match = useMemo(() => catalog.data?.find((c) => c.name.toLowerCase() === name.trim().toLowerCase()), [catalog.data, name])
  useEffect(() => {
    if (match) {
      setUnit(match.unit)
      setComp(match.compartment)
      setExp(addDays(today, match.defaultDays))
    }
  }, [match, today])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api(roomPath('/items'), {
        body: { name, catalogId: match?.id, quantity: Number(qty.replace(',', '.')) || 1, unit, compartment: comp, expiresOn: exp, ownerId: owner, price: Number(price.replace(/\D/g, '')) || 0 },
      })
      await qc.invalidateQueries()
      toast(`Đã thêm “${name}” vào tủ`)
      nav('/fridge')
    } catch (err) {
      toast((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <Card className="space-y-3">
        <Field label="Tên món" hint={match ? `Theo danh mục: hạn dùng mặc định ${match.defaultDays} ngày` : 'Gõ để chọn từ danh mục thực phẩm'}>
          <input className={inputCls} list="catalog-list" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Cà chua" required />
          <datalist id="catalog-list">
            {catalog.data?.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số lượng">
            <input className={inputCls} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Field label="Đơn vị">
            <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="quả, g, hộp…" />
          </Field>
        </div>
        <div>
          <span className="mb-1 block text-cap font-medium text-ink">Ngăn</span>
          <Segmented value={comp} onChange={setComp} options={(['fridge', 'freezer', 'dry'] as Compartment[]).map((c) => ({ value: c, label: compartmentLabel[c] }))} />
        </div>
        <Field label="Hạn dùng">
          <input className={inputCls} type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
        </Field>
        <div>
          <span className="mb-1 block text-cap font-medium text-ink">Nhãn</span>
          <OwnerPicker owner={owner} setOwner={setOwner} members={members} meId={user.id} />
        </div>
        <Field label="Giá (không bắt buộc)" hint="Đồ chung có giá sẽ được ghi vào Chia tiền, chia đều cả phòng">
          <input className={inputCls} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0đ" />
        </Field>
      </Card>
      <Button type="submit" block className="mt-4" disabled={busy}>
        Thêm vào tủ
      </Button>
    </form>
  )
}

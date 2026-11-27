import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, Compartment, compartmentLabel, FridgeItem, Member, shortDate } from '../lib'
import { useRoom } from '../session'
import { Page } from '../components/layout'
import { Avatar, Button, cx, EmptyState, ErrorBox, ExpiryBadge, Field, FilterChip, inputCls, ItemRow, Segmented, Sheet, Spinner, toast } from '../components/ui'
import { IconPlus } from '../components/icons'
import { useHome } from './Home'

type Filter = 'all' | 'shared' | 'mine' | 'expiring'

export function useMembers(): Member[] {
  return useHome().data?.members ?? []
}

export function FridgePage() {
  const { roomPath, room, user } = useRoom()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') as Filter) || 'all'
  const [comp, setComp] = useState<'all' | Compartment>('all')
  const [edit, setEdit] = useState<FridgeItem | null>(null)
  const members = useMembers()

  const q = useQuery({
    queryKey: ['items', room.id, comp, filter],
    queryFn: () => api<{ items: FridgeItem[]; today: string }>(roomPath(`/items?compartment=${comp}&filter=${filter}`)),
  })
  const setFilter = (f: Filter) => setParams(f === 'all' ? {} : { filter: f }, { replace: true })
  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members])

  return (
    <Page
      title="Tủ lạnh"
      fab={
        <button
          onClick={() => nav('/fridge/add')}
          className="fixed bottom-[92px] right-[max(16px,calc(50vw-224px))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-[0_6px_18px_rgba(46,158,106,.4)] active:bg-brand-dark"
          aria-label="Thêm đồ"
        >
          <IconPlus size={28} />
        </button>
      }
    >
      <Segmented
        value={comp}
        onChange={setComp}
        options={[
          { value: 'all', label: 'Tất cả' },
          { value: 'fridge', label: 'Ngăn mát' },
          { value: 'freezer', label: 'Ngăn đá' },
          { value: 'dry', label: 'Đồ khô' },
        ]}
      />
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>Tất cả</FilterChip>
        <FilterChip active={filter === 'shared'} onClick={() => setFilter('shared')}>Đồ chung</FilterChip>
        <FilterChip active={filter === 'mine'} onClick={() => setFilter('mine')}>Đồ riêng của tôi</FilterChip>
        <FilterChip active={filter === 'expiring'} onClick={() => setFilter('expiring')}>Sắp hết hạn</FilterChip>
      </div>

      <div className="mt-3 space-y-2">
        {q.isLoading && <Spinner />}
        {q.error && <ErrorBox error={q.error} />}
        {q.data && q.data.items.length === 0 &&
          (filter === 'all' && comp === 'all' ? (
            <EmptyState emoji="🧊" text="Tủ đang trống – thêm đồ sau lần đi chợ đầu tiên" action={<Button onClick={() => nav('/fridge/add')}>Thêm đồ</Button>} />
          ) : (
            <EmptyState emoji="🔍" text="Không có món nào khớp bộ lọc này." />
          ))}
        {q.data?.items.map((it) => (
          <ItemRow key={it.id} item={it} owner={it.ownerId ? byId[it.ownerId] : undefined} onClick={() => setEdit(it)} />
        ))}
      </div>
      {q.data && q.data.items.length > 0 && <p className="mt-3 text-center text-cap text-muted">{q.data.items.length} món · hạn dùng gần nhất lên đầu</p>}

      <EditSheet item={edit} onClose={() => setEdit(null)} members={members} meId={user.id} />
    </Page>
  )
}

function EditSheet({ item, onClose, members, meId }: { item: FridgeItem | null; onClose: () => void; members: Member[]; meId: number }) {
  const qc = useQueryClient()
  const [qty, setQty] = useState('')
  const [exp, setExp] = useState('')
  const [comp, setComp] = useState<Compartment>('fridge')
  const [owner, setOwner] = useState<number | null>(null)

  useEffect(() => {
    if (item) {
      setQty(String(item.quantity))
      setExp(item.expiresOn)
      setComp(item.compartment)
      setOwner(item.ownerId)
    }
  }, [item])

  const m = useMutation({
    mutationFn: (body: any) => api(`/items/${item!.id}`, { method: 'PATCH', body }),
    onSuccess: (_d, body) => {
      qc.invalidateQueries()
      toast(body.status === 'used_up' ? `Đã đánh dấu “${item!.name}” dùng hết` : body.status === 'discarded' ? `Đã bỏ “${item!.name}”` : 'Đã lưu thay đổi')
      onClose()
    },
    onError: (e) => toast((e as Error).message),
  })
  if (!item) return null
  const save = () =>
    m.mutate({ quantity: Number(qty.replace(',', '.')) || 0, expiresOn: exp, compartment: comp, shared: owner === null, ownerId: owner ?? undefined })

  return (
    <Sheet open={!!item} onClose={onClose} title={`${item.icon} ${item.name}`}>
      <div className="mb-3 flex items-center justify-between rounded-btn bg-page px-3 py-2">
        <ExpiryBadge e={item.expiry} />
        <span className="text-cap text-muted">Mua ngày {shortDate(item.boughtOn)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Số lượng (${item.unit})`}>
          <input className={inputCls} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Hạn dùng">
          <input className={inputCls} type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <span className="mb-1 block text-cap font-medium text-ink">Ngăn</span>
        <Segmented value={comp} onChange={setComp} options={(['fridge', 'freezer', 'dry'] as Compartment[]).map((c) => ({ value: c, label: compartmentLabel[c] }))} />
      </div>
      <div className="mt-3">
        <span className="mb-1 block text-cap font-medium text-ink">Nhãn</span>
        <OwnerPicker owner={owner} setOwner={setOwner} members={members} meId={meId} />
      </div>
      <Button block className="mt-4" onClick={save} disabled={m.isPending}>
        Lưu thay đổi
      </Button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => m.mutate({ status: 'used_up' })} disabled={m.isPending}>
          Đã dùng hết
        </Button>
        <Button variant="danger" onClick={() => m.mutate({ status: 'discarded' })} disabled={m.isPending}>
          Đã bỏ
        </Button>
      </div>
      <p className="mb-2 mt-2 text-center text-[11px] text-muted">“Đã bỏ” được tính vào thử thách Tuần không lãng phí</p>
    </Sheet>
  )
}

/** Chọn nhãn Chung / Riêng (+ chủ đồ). */
export function OwnerPicker({ owner, setOwner, members, meId, compact }: { owner: number | null; setOwner: (o: number | null) => void; members: Member[]; meId: number; compact?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOwner(null)}
        className={cx('rounded-btn px-2.5 py-1 text-cap font-semibold', owner === null ? 'bg-brand text-white' : 'bg-brand-light text-brand-dark')}
      >
        Chung
      </button>
      <button
        type="button"
        onClick={() => setOwner(owner ?? meId)}
        className={cx('rounded-btn px-2.5 py-1 text-cap font-semibold', owner !== null ? 'bg-[#6A4FB5] text-white' : 'bg-[#F0EBFA] text-[#6A4FB5]')}
      >
        Riêng
      </button>
      {owner !== null && (
        <span className="ml-1 flex items-center gap-1">
          {!compact && <span className="text-cap text-muted">của</span>}
          {members.map((m) => (
            <button type="button" key={m.id} onClick={() => setOwner(m.id)} className="rounded-full" aria-label={m.name} title={m.name}>
              <Avatar name={m.name} color={m.color} size={compact ? 22 : 28} dim={owner !== m.id} />
            </button>
          ))}
        </span>
      )}
    </div>
  )
}

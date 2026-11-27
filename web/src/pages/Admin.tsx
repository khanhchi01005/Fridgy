import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, vnd } from '../lib'
import { useSession } from '../session'
import { Logo } from '../components/layout'
import { Avatar, Button, Chip, cx, ErrorBox, Field, inputCls, Spinner, toast } from '../components/ui'
import { IconBook, IconChart, IconClose, IconPlus, IconSearch, IconUsers } from '../components/icons'

interface AdminIng {
  catalogId: number
  amount: number
  unit: string
  required: boolean
  isMain: boolean
  catalog: { name: string }
}
interface AdminRecipe {
  id: number
  name: string
  icon: string
  imageUrl: string
  minutes: number
  costPerServing: number
  kcalPerServing: number
  meals: string
  steps: string
  status: 'approved' | 'pending' | 'needs_fix'
  source: string
  portionLabel: string
  portionPerServing: number
  ingredients: AdminIng[]
}

const statusChip = {
  approved: <Chip tone="green">Đã duyệt</Chip>,
  pending: <Chip tone="yellow">Chờ duyệt</Chip>,
  needs_fix: <Chip tone="red">Cần sửa</Chip>,
}

export function AdminRecipesPage() {
  const s = useSession()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<AdminRecipe | 'new' | null>(null)
  const list = useQuery({ queryKey: ['admin-recipes'], queryFn: () => api<AdminRecipe[]>('/admin/recipes') })
  const rows = useMemo(() => (list.data ?? []).filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase())), [list.data, q])

  return (
    <div className="flex min-h-screen bg-page">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-brand-dark p-4 text-white md:flex">
        <div className="mb-6 rounded-btn bg-white px-2 py-1.5">
          <Logo size={28} />
        </div>
        <nav className="space-y-1 text-body">
          <span className="flex items-center gap-2 rounded-btn bg-white/15 px-3 py-2 font-semibold">
            <IconBook size={18} /> Kho món
          </span>
          <span className="flex items-center gap-2 rounded-btn px-3 py-2 text-white/60">
            <IconUsers size={18} /> Người dùng
          </span>
          <span className="flex items-center gap-2 rounded-btn px-3 py-2 text-white/60">
            <IconChart size={18} /> Thống kê
          </span>
        </nav>
        <div className="mt-auto text-cap text-white/60">Quản trị Fridgy</div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center gap-3 border-b border-line bg-white px-4">
          <h1 className="text-title font-bold text-ink">Kho món</h1>
          <div className="relative ml-auto hidden max-w-xs flex-1 sm:block">
            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={inputCls + ' !min-h-[38px] pl-9'} placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {s.user && <Avatar name={s.user.name} color={s.user.avatarColor} size={30} />}
          <button
            className="text-cap text-muted"
            onClick={() => {
              s.logout()
              nav('/login')
            }}
          >
            Đăng xuất
          </button>
        </header>

        <main className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <input className={inputCls + ' !min-h-[38px] sm:hidden'} placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} />
            <p className="hidden text-body text-muted sm:block">Chỉ món “Đã duyệt” được dùng cho gợi ý món (F4).</p>
            <Button className="ml-auto shrink-0 !min-h-[38px]" onClick={() => setEditing('new')}>
              <IconPlus size={18} /> Thêm món
            </Button>
          </div>
          {list.isLoading && <Spinner />}
          {list.error && <ErrorBox error={list.error} />}
          {list.data && (
            <div className="overflow-x-auto rounded-card border border-line bg-white">
              <table className="w-full min-w-[760px] text-left text-body">
                <thead className="bg-[#F0F5F2] text-cap font-semibold text-muted">
                  <tr>
                    <th className="px-3 py-2.5">Tên món</th>
                    <th className="px-3 py-2.5">Nguyên liệu chính</th>
                    <th className="px-3 py-2.5 text-right">kcal/suất</th>
                    <th className="px-3 py-2.5 text-right">Chi phí</th>
                    <th className="px-3 py-2.5">Nguồn</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.id} onClick={() => setEditing(r)} className="cursor-pointer hover:bg-page">
                      <td className="px-3 py-2.5 font-semibold text-ink">
                        <span className="mr-2">{r.icon}</span>
                        {r.name}
                      </td>
                      <td className="px-3 py-2.5 text-muted">
                        {r.ingredients
                          .filter((i) => i.required)
                          .map((i) => i.catalog.name.toLowerCase())
                          .join(', ')}
                      </td>
                      <td className="px-3 py-2.5 text-right">{r.kcalPerServing || '—'}</td>
                      <td className="px-3 py-2.5 text-right">{vnd(r.costPerServing)}</td>
                      <td className="px-3 py-2.5 text-muted">{r.source}</td>
                      <td className="px-3 py-2.5">{statusChip[r.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
      {editing && <RecipeForm recipe={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

interface IngRow {
  name: string
  amount: string
  unit: string
  required: boolean
  isMain: boolean
}

function RecipeForm({ recipe, onClose }: { recipe: AdminRecipe | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    name: '',
    icon: '🍽️',
    imageUrl: '',
    minutes: '20',
    cost: '',
    kcal: '',
    meals: ['lunch', 'dinner'] as string[],
    steps: '',
    status: 'pending' as AdminRecipe['status'],
    source: 'Quản trị viên',
    portionLabel: '',
    portionPer: '',
  })
  const [ings, setIngs] = useState<IngRow[]>([{ name: '', amount: '', unit: '', required: true, isMain: true }])
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!recipe) return
    setF({
      name: recipe.name,
      icon: recipe.icon,
      imageUrl: recipe.imageUrl,
      minutes: String(recipe.minutes),
      cost: String(recipe.costPerServing),
      kcal: String(recipe.kcalPerServing),
      meals: recipe.meals.split(','),
      steps: recipe.steps,
      status: recipe.status,
      source: recipe.source,
      portionLabel: recipe.portionLabel,
      portionPer: recipe.portionPerServing ? String(recipe.portionPerServing) : '',
    })
    setIngs(recipe.ingredients.map((i) => ({ name: i.catalog.name, amount: String(i.amount), unit: i.unit, required: i.required, isMain: i.isMain })))
  }, [recipe])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    const body = {
      name: f.name,
      icon: f.icon,
      imageUrl: f.imageUrl,
      minutes: Number(f.minutes) || 0,
      costPerServing: Number(f.cost.replace(/\D/g, '')) || 0,
      kcalPerServing: Number(f.kcal) || 0,
      meals: f.meals,
      steps: f.steps.split('\n'),
      status: f.status,
      source: f.source,
      portionLabel: f.portionLabel,
      portionPerServing: Number(f.portionPer.replace(',', '.')) || 0,
      ingredients: ings.filter((i) => i.name.trim()).map((i) => ({ ...i, amount: Number(i.amount.replace(',', '.')) || 0 })),
    }
    try {
      await api(recipe ? `/admin/recipes/${recipe.id}` : '/admin/recipes', { method: recipe ? 'PUT' : 'POST', body })
      await qc.invalidateQueries({ queryKey: ['admin-recipes'] })
      toast(recipe ? 'Đã cập nhật món' : 'Đã thêm món mới')
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const setIng = (i: number, p: Partial<IngRow>) => setIngs((a) => a.map((x, j) => (j === i ? { ...x, ...p } : p.isMain ? { ...x, isMain: false } : x)))

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <form onSubmit={submit} className="relative flex h-full w-full max-w-[560px] flex-col bg-white">
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <span className="text-card font-bold">{recipe ? 'Sửa món' : 'Thêm món'}</span>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-muted" aria-label="Đóng">
            <IconClose size={20} />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-[72px_1fr] gap-3">
            <Field label="Biểu tượng">
              <input className={inputCls + ' text-center text-xl'} value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} />
            </Field>
            <Field label="Tên món">
              <input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
            </Field>
          </div>
          <Field label="Ảnh (URL, tùy chọn)">
            <input className={inputCls} value={f.imageUrl} onChange={(e) => setF({ ...f, imageUrl: e.target.value })} placeholder="https://…" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Thời gian (phút)">
              <input className={inputCls} inputMode="numeric" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} />
            </Field>
            <Field label="Chi phí/suất (đ)">
              <input className={inputCls} inputMode="numeric" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} />
            </Field>
            <Field label="kcal/suất">
              <input className={inputCls} inputMode="numeric" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value })} />
            </Field>
          </div>
          <div>
            <span className="mb-1 block text-cap font-medium">Bữa</span>
            <div className="flex gap-2">
              {[
                ['breakfast', 'Sáng'],
                ['lunch', 'Trưa'],
                ['dinner', 'Tối'],
              ].map(([v, l]) => {
                const on = f.meals.includes(v)
                return (
                  <button
                    type="button"
                    key={v}
                    onClick={() => setF({ ...f, meals: on ? f.meals.filter((m) => m !== v) : [...f.meals, v] })}
                    className={cx('rounded-btn border px-3 py-1.5 text-cap font-semibold', on ? 'border-brand bg-brand-light text-brand-dark' : 'border-line text-muted')}
                  >
                    {l}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-cap font-medium">Nguyên liệu (định lượng cho 1 suất)</span>
            <div className="space-y-2">
              {ings.map((g, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-btn border border-line p-2">
                  <input className={inputCls + ' !min-h-[36px] min-w-[120px] flex-1'} placeholder="Tên" value={g.name} onChange={(e) => setIng(i, { name: e.target.value })} />
                  <input className={inputCls + ' !min-h-[36px] !w-20'} placeholder="SL" value={g.amount} onChange={(e) => setIng(i, { amount: e.target.value })} />
                  <input className={inputCls + ' !min-h-[36px] !w-20'} placeholder="Đơn vị" value={g.unit} onChange={(e) => setIng(i, { unit: e.target.value })} />
                  <label className="flex items-center gap-1 text-cap">
                    <input type="checkbox" checked={g.required} onChange={(e) => setIng(i, { required: e.target.checked })} /> Bắt buộc
                  </label>
                  <label className="flex items-center gap-1 text-cap">
                    <input type="radio" checked={g.isMain} onChange={() => setIng(i, { isMain: true })} /> Chính
                  </label>
                  <button type="button" className="text-muted" onClick={() => setIngs(ings.filter((_, j) => j !== i))} aria-label="Xóa">
                    <IconClose size={16} />
                  </button>
                </div>
              ))}
              <Button type="button" variant="secondary" className="!min-h-[36px]" onClick={() => setIngs([...ings, { name: '', amount: '', unit: '', required: true, isMain: false }])}>
                <IconPlus size={16} /> Thêm nguyên liệu
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mô tả khẩu phần" hint="Ví dụ: miếng đậu">
              <input className={inputCls} value={f.portionLabel} onChange={(e) => setF({ ...f, portionLabel: e.target.value })} />
            </Field>
            <Field label="Số lượng mỗi suất">
              <input className={inputCls} value={f.portionPer} onChange={(e) => setF({ ...f, portionPer: e.target.value })} />
            </Field>
          </div>
          <Field label="Các bước nấu (mỗi dòng một bước)">
            <textarea className={inputCls + ' min-h-[110px] py-2'} value={f.steps} onChange={(e) => setF({ ...f, steps: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Trạng thái">
              <select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as AdminRecipe['status'] })}>
                <option value="approved">Đã duyệt</option>
                <option value="pending">Chờ duyệt</option>
                <option value="needs_fix">Cần sửa</option>
              </select>
            </Field>
            <Field label="Nguồn">
              <input className={inputCls} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} />
            </Field>
          </div>
          {err && <p className="text-cap text-danger">{err}</p>}
        </div>
        <div className="flex gap-2 border-t border-line p-4">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" className="flex-1">
            Lưu món
          </Button>
        </div>
      </form>
    </div>
  )
}

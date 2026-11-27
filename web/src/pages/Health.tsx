import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { activityLevels, api, bmiLabel, computeHealth, HealthComputed, HealthProfile, num } from '../lib'
import { useSession } from '../session'
import { Page } from '../components/layout'
import { BmiScale, bmiTone, Button, Card, Chip, cx, Field, inputCls, Modal, PrivacyNote, Segmented, Spinner, toast } from '../components/ui'

const empty: HealthProfile = { heightCm: 0, weightKg: 0, age: 0, sex: 'female', activityLevel: 2, goal: 'maintain' }

export function HealthPage() {
  const s = useSession()
  const qc = useQueryClient()
  const nav = useNavigate()
  const q = useQuery({ queryKey: ['health', s.user?.id], queryFn: () => api<{ profile: HealthProfile | null; computed: HealthComputed | null }>('/me/health') })
  const [p, setP] = useState<HealthProfile>(empty)
  const [txt, setTxt] = useState({ h: '', w: '', a: '' })
  const [confirmDel, setConfirmDel] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (q.data?.profile) {
      setP(q.data.profile)
      setTxt({ h: String(q.data.profile.heightCm), w: String(q.data.profile.weightKg), a: String(q.data.profile.age) })
    }
  }, [q.data])

  const setNum = (k: 'h' | 'w' | 'a', v: string) => {
    setTxt((t) => ({ ...t, [k]: v }))
    const n = Number(v.replace(',', '.')) || 0
    setP((x) => ({ ...x, ...(k === 'h' ? { heightCm: n } : k === 'w' ? { weightKg: n } : { age: Math.round(n) }) }))
  }

  const c = computeHealth(p)
  const under = !!c && c.bmi < 18.5
  useEffect(() => {
    if (under && p.goal === 'lose') setP((x) => ({ ...x, goal: 'maintain' }))
  }, [under, p.goal])

  const save = async () => {
    setBusy(true)
    try {
      await api('/me/health', { method: 'PUT', body: p })
      await qc.invalidateQueries()
      toast('Đã lưu hồ sơ sức khỏe')
      nav(-1)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const del = async () => {
    await api('/me/health', { method: 'DELETE' })
    setConfirmDel(false)
    setP(empty)
    setTxt({ h: '', w: '', a: '' })
    await qc.invalidateQueries()
    toast('Đã xóa dữ liệu sức khỏe')
  }

  return (
    <Page
      title="Hồ sơ sức khỏe"
      back
      tabs={false}
      right={
        <button
          className="px-2 text-cap font-medium text-muted"
          onClick={() => {
            s.logout()
            nav('/login')
          }}
        >
          Đăng xuất
        </button>
      }
    >
      <PrivacyNote />
      {q.isLoading ? (
        <Spinner />
      ) : (
        <>
          <Card className="mt-3 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Field label="Chiều cao (cm)">
                <input className={inputCls} inputMode="decimal" value={txt.h} onChange={(e) => setNum('h', e.target.value)} placeholder="158" />
              </Field>
              <Field label="Cân nặng (kg)">
                <input className={inputCls} inputMode="decimal" value={txt.w} onChange={(e) => setNum('w', e.target.value)} placeholder="52" />
              </Field>
              <Field label="Tuổi">
                <input className={inputCls} inputMode="numeric" value={txt.a} onChange={(e) => setNum('a', e.target.value)} placeholder="20" />
              </Field>
            </div>
            <div>
              <span className="mb-1 block text-cap font-medium text-ink">Giới tính</span>
              <Segmented value={p.sex} onChange={(v) => setP({ ...p, sex: v })} options={[{ value: 'female', label: 'Nữ' }, { value: 'male', label: 'Nam' }]} />
            </div>
            <div>
              <span className="mb-1 block text-cap font-medium text-ink">Mức vận động</span>
              <div className="space-y-1.5">
                {activityLevels.map((a, i) => (
                  <button
                    key={a.k}
                    type="button"
                    onClick={() => setP({ ...p, activityLevel: i + 1 })}
                    className={cx('flex w-full items-center justify-between rounded-btn border px-3 py-2 text-left', p.activityLevel === i + 1 ? 'border-brand bg-brand-light' : 'border-line bg-white')}
                  >
                    <span>
                      <span className="block text-body font-semibold text-ink">{a.label}</span>
                      <span className="block text-[11px] text-muted">{a.hint}</span>
                    </span>
                    <span className="text-cap text-muted">×{num(a.k, a.k === 1.2 || a.k === 1.9 ? 1 : a.k === 1.55 ? 2 : 3)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-cap font-medium text-ink">Mục tiêu</span>
              <Segmented
                value={p.goal}
                onChange={(v) => setP({ ...p, goal: v })}
                options={[
                  { value: 'maintain', label: 'Giữ cân' },
                  { value: 'gain', label: 'Tăng cân' },
                  { value: 'lose', label: 'Giảm cân nhẹ', disabled: under },
                ]}
              />
              {under && <p className="mt-1.5 rounded-btn bg-info-bg px-3 py-2 text-cap text-[#2B5C9E]">BMI của bạn dưới 18,5 nên không chọn được giảm cân. Gợi ý: giữ cân hoặc tăng cân nhẹ.</p>}
            </div>
          </Card>

          {c && (
            <Card className="mt-3">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-cap text-muted">Chỉ số BMI</div>
                  <div className="text-[40px] font-bold leading-[44px] text-ink">{num(c.bmi, 1)}</div>
                </div>
                <Chip tone={bmiTone[c.category]} className="mb-2 !text-body">
                  {bmiLabel[c.category]}
                </Chip>
              </div>
              <BmiScale bmi={c.bmi} />
              <div className="mt-4 rounded-btn bg-brand-light px-3 py-2.5 text-body text-brand-dark">
                <div>
                  Nhu cầu ước tính <b>~{num(c.tdee)} kcal/ngày</b> <span className="text-cap opacity-80">(BMR ~{num(c.bmr)})</span>
                </div>
                <div className="mt-0.5">
                  Mục tiêu <b>~{num(c.target)} kcal/ngày</b>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-muted">Công thức Mifflin–St Jeor, phân loại BMI theo WHO. Chỉ mang tính tham khảo.</p>
            </Card>
          )}

          <Button block className="mt-4" onClick={save} disabled={busy || !c}>
            Lưu hồ sơ
          </Button>
          {q.data?.profile && (
            <Button variant="ghost" block className="mt-2 !text-danger" onClick={() => setConfirmDel(true)}>
              Xóa dữ liệu sức khỏe
            </Button>
          )}
        </>
      )}
      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title="Xóa dữ liệu sức khỏe?">
        <p className="text-body text-muted">Chiều cao, cân nặng, tuổi và mục tiêu sẽ bị xóa vĩnh viễn. Gợi ý món sẽ dùng mức mặc định 2.000 kcal/ngày.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setConfirmDel(false)}>
            Hủy
          </Button>
          <Button variant="danger" onClick={del}>
            Xóa
          </Button>
        </div>
      </Modal>
    </Page>
  )
}

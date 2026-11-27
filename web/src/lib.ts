// API client, kiểu dữ liệu và hàm định dạng dùng chung.

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

const TOKEN_KEY = 'tlc_token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
  }
}

export class ApiError extends Error {
  status: number
  data: any
  constructor(status: number, message: string, data: any) {
    super(message)
    this.status = status
    this.data = data
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (opts.form) body = opts.form
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  const res = await fetch(`${API_BASE}/api${path}`, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body })
  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null)
      if (!location.pathname.startsWith('/login')) location.href = '/login'
    }
    throw new ApiError(res.status, data?.error ?? 'Có lỗi xảy ra, thử lại sau', data)
  }
  return data as T
}

export const assetUrl = (p: string) => (p.startsWith('/api') ? API_BASE + p : p)

// ---------- Kiểu dữ liệu ----------

export interface User {
  id: number
  name: string
  email: string
  avatarColor: string
  isAdmin: boolean
}
export interface Room {
  id: number
  name: string
  inviteCode: string
}
export interface Member {
  id: number
  name: string
  color: string
}
export interface Expiry {
  days: number
  level: 'expired' | 'red' | 'yellow' | 'green'
  label: string
}
export interface FridgeItem {
  id: number
  roomId: number
  catalogId: number | null
  name: string
  quantity: number
  unit: string
  compartment: Compartment
  boughtOn: string
  expiresOn: string
  ownerId: number | null
  status: string
  price: number
  icon: string
  expiry: Expiry
  quantityText: string
}
export type Compartment = 'fridge' | 'freezer' | 'dry'
export interface CatalogItem {
  id: number
  name: string
  aliases: string
  defaultDays: number
  compartment: Compartment
  unit: string
  icon: string
}
export interface Reason {
  text: string
  level: 'red' | 'yellow' | 'green' | 'gray'
}
export interface DishIngredient {
  catalogId: number
  name: string
  icon: string
  required: boolean
  available: boolean
  near: boolean
  days: number
  expiresOn?: string
  amount: number
  unit: string
  amountText: string
  staple: boolean
}
export interface Dish {
  id: number
  name: string
  icon: string
  imageUrl: string
  minutes: number
  costPerServing: number
  kcalPerServing: number
  score: number
  complete: boolean
  missingRequired: number
  reasons: Reason[]
  ingredients: DishIngredient[]
}
export interface Eater {
  id: number
  name: string
  color: string
  kcal: number
  servings: number
  hasProfile: boolean
  target?: number
  portion?: string
  isMe: boolean
}
export interface Menu {
  meal: Meal
  menuKcal: number
  eaters: Eater[]
  dishes: Dish[]
}
export type Meal = 'breakfast' | 'lunch' | 'dinner'
export interface Expense {
  id: number
  payerId: number
  description: string
  amount: number
  source: 'manual' | 'receipt' | 'order'
  receiptUrl: string
  createdAt: string
  shares: { userId: number; amount: number }[]
}
export interface Settlement {
  id: number
  fromUser: number
  toUser: number
  amount: number
  createdAt: string
}
export interface ShoppingItem {
  id: number
  name: string
  quantity: string
  source: string
  addedBy: number
  bought: boolean
}
export interface HealthProfile {
  heightCm: number
  weightKg: number
  age: number
  sex: 'male' | 'female'
  activityLevel: number
  goal: 'maintain' | 'gain' | 'lose'
}
export interface HealthComputed {
  bmi: number
  category: BmiCategory
  bmr: number
  tdee: number
  target: number
}
export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese'

// ---------- Định dạng ----------

export function vnd(n: number, signed = false): string {
  const abs = Math.abs(Math.round(n)).toLocaleString('vi-VN')
  const sign = n < 0 ? '−' : signed && n > 0 ? '+' : ''
  return `${sign}${abs}đ`
}

export const num = (n: number, digits = 0) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const mealLabel: Record<Meal, string> = { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối' }

export const compartmentLabel: Record<Compartment, string> = { fridge: 'Ngăn mát', freezer: 'Ngăn đá', dry: 'Đồ khô' }

export function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y ? `${d}/${m}` : iso
}

export function dateTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} · ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
}

export function expiryOf(today: string, expiresOn: string): Expiry {
  const d = daysBetween(today, expiresOn)
  if (d < 0) return { days: d, level: 'expired', label: 'Đã hết hạn' }
  if (d === 0) return { days: d, level: 'red', label: 'Hết hạn hôm nay' }
  if (d === 1) return { days: d, level: 'red', label: 'Hết hạn ngày mai' }
  if (d <= 3) return { days: d, level: 'yellow', label: `Còn ${d} ngày` }
  return { days: d, level: 'green', label: `Còn ${d} ngày` }
}

// ---------- Công thức BMI (bản sao của backend, chỉ để xem trước khi gõ) ----------

export const activityLevels = [
  { k: 1.2, label: 'Ít vận động', hint: 'Ngồi nhiều, hầu như không tập' },
  { k: 1.375, label: 'Vận động nhẹ', hint: 'Đi bộ, tập nhẹ 1–3 buổi/tuần' },
  { k: 1.55, label: 'Vận động vừa', hint: 'Tập 3–5 buổi/tuần' },
  { k: 1.725, label: 'Vận động nhiều', hint: 'Tập 6–7 buổi/tuần' },
  { k: 1.9, label: 'Rất nhiều', hint: 'Lao động nặng hoặc tập 2 lần/ngày' },
]

export const bmiLabel: Record<BmiCategory, string> = {
  underweight: 'Thiếu cân',
  normal: 'Bình thường',
  overweight: 'Thừa cân',
  obese: 'Béo phì',
}

export function computeHealth(p: HealthProfile): HealthComputed | null {
  if (!(p.heightCm > 0 && p.weightKg > 0 && p.age > 0)) return null
  const h = p.heightCm / 100
  const bmi = p.weightKg / (h * h)
  const category: BmiCategory = bmi < 18.5 ? 'underweight' : bmi < 25 ? 'normal' : bmi < 30 ? 'overweight' : 'obese'
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161)
  const tdee = bmr * (activityLevels[p.activityLevel - 1]?.k ?? 1.375)
  let target = tdee
  if (p.goal === 'gain') target = tdee + 300
  if (p.goal === 'lose' && bmi >= 18.5) target = Math.max(tdee - 300, bmr)
  return { bmi: Math.round(bmi * 10) / 10, category, bmr: Math.round(bmr), tdee: Math.round(tdee), target: Math.round(target) }
}

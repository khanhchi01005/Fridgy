// Ghi video demo Fridgy: điện thoại bên trái, ghi chú tính năng bên phải.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const require = createRequire('C:/Users/kchi/.vscode/extensions/danielsanmedium.dscodegpt-3.24.84/standalone/')
const { chromium } = require('patchright')

const APP = 'http://localhost:8080'
const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))
const OUT = path.join(DIR, 'out')
fs.mkdirSync(OUT, { recursive: true })

// Reset dữ liệu về trước demo.
{
  const r = await fetch(`${APP}/api/auth/demo/1`, { method: 'POST' }).then((x) => x.json())
  await fetch(`${APP}/api/demo/date`, { method: 'POST', headers: { Authorization: `Bearer ${r.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '' }) })
  await fetch(`${APP}/api/demo/reset`, { method: 'POST', headers: { Authorization: `Bearer ${r.token}` } })
}

const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/kchi/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe' })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: OUT, size: { width: 1280, height: 800 } } })
const page = await context.newPage()
await page.goto(pathToFileURL(path.join(DIR, 'stage.html')).href)
await page.waitForTimeout(800)

const pe = (fn, arg) => page.evaluate(fn, arg, undefined, false)
const app = page.frameLocator('#app')
const frame = () => page.frame({ name: 'app' })
const wait = (ms) => page.waitForTimeout(ms)
const step = (i, code, title, who) => pe(([i, c, t, w]) => window.setStep(i, c, t, w), [i, code, title, who])
const note = async (html, ms = 2600) => {
  await pe((h) => window.addNote(h), html)
  await wait(ms)
}

async function point(loc) {
  loc = loc.first()
  await loc.scrollIntoViewIfNeeded()
  await wait(250)
  const b = await loc.boundingBox()
  if (!b) return
  await pe(([x, y]) => window.moveCursor(x, y), [b.x + b.width / 2, b.y + b.height / 2])
  await wait(850)
}
async function click(loc, after = 1200) {
  loc = loc.first()
  await loc.waitFor({ state: 'visible', timeout: 15000 })
  await point(loc)
  await pe(() => window.pressCursor(true))
  await wait(160)
  await loc.click()
  await pe(() => window.pressCursor(false))
  await wait(after)
}
async function type(loc, text) {
  await click(loc, 300)
  await loc.fill('')
  await loc.pressSequentially(text, { delay: 140 })
  await wait(500)
}
async function scrollTo(y, ms = 1400) {
  await frame().evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y)
  await wait(ms)
}
const scrollBottom = (ms) => frame().evaluate(() => document.body.scrollHeight).then((h) => scrollTo(h, ms))
const btn = (name) => app.getByRole('button', { name })
const text = (t) => app.getByText(t)

async function demoSwitch(name) {
  await click(btn('Đổi tài khoản demo'))
  await click(app.getByRole('button', { name: new RegExp(`^${name.charAt(0)} ${name}`) }), 1800)
}

// ---------------- Mở đầu ----------------
await pe((u) => (document.getElementById('app').src = u), `${APP}/login`)
await wait(4500)
await pe(() => window.intro(false))
await wait(1200)

// ---------------- 1. Đăng nhập (F1) ----------------
await step(0, 'F1', 'Đăng nhập & Phòng chung', '')
await note('Đăng nhập bằng <b>email + mật khẩu</b>, hoặc chọn nhanh <b>tài khoản mẫu</b> ở chế độ demo')
await note('Có liên kết <b>“Tham gia phòng bằng mã mời”</b> cho người mới', 2000)
await click(app.getByRole('button', { name: /^M Minh$/ }), 2200)
await step(0, 'F1', 'Trang chủ phòng 302', 'Minh')
await note('Thẻ xanh: tên phòng, <b>4 thành viên</b>, mã mời <b>TLC-302</b>')
await point(text('Sắp hết hạn'))
await note('Thẻ tóm tắt: <span class="num">3 món sắp hết hạn</span> · 8 món trong tủ · Minh đang được nợ 525.000đ', 3200)
await point(text('Gợi ý cho bữa tiếp theo'))
await note('Khối <b>“Gợi ý cho bữa tiếp theo”</b> lấy từ kết quả F4 của người đang đăng nhập', 2600)
await click(btn('Mời bạn'), 1500)
await note('Nút <b>“+ Mời bạn”</b> hiện mã mời và <b>ảnh QR</b> để bạn cùng phòng quét', 3000)
await click(btn('Đóng'), 1000)

// ---------------- 2. Hóa đơn (F2 + F6) ----------------
await step(1, 'F2 + F6', 'Thêm đồ bằng hóa đơn', 'Minh')
await click(app.getByRole('link', { name: 'Tủ lạnh' }), 1800)
await note('Tab <b>Tủ lạnh</b>: lọc theo ngăn & chung/riêng, <b>hạn dùng gần nhất lên đầu</b>')
await note('Màu cảnh báo: <span class="num">đỏ</span> hết hạn trong 1 ngày, <span style="color:#B58500;font-weight:700">vàng</span> còn 2–3 ngày', 2800)
await click(btn('Thêm đồ'), 1500)
await note('Thêm đồ → <b>Chụp hóa đơn</b> (hoặc Nhập nhanh từ danh mục thực phẩm)', 2200)
await click(text('Dùng ảnh hóa đơn mẫu'), 600)
await note('Tải ảnh hóa đơn → hệ thống <b>nhận diện</b> món, giá và gợi ý hạn dùng', 1800)
await text('Nhận diện được').waitFor({ timeout: 15000 })
await wait(800)
await note('Nhận diện được <b>8 món</b>, tổng <span class="ok">320.000đ</span> — hạn dùng sửa được từng dòng', 3000)
const yog = app.locator('div.rounded-card', { hasText: 'Sữa chua (lốc 4)' })
await click(yog.getByRole('button', { name: 'Riêng' }), 1500)
await note('Đánh dấu <b>lốc sữa chua 20.000đ</b> là <b>đồ riêng của Minh</b>', 2400)
await point(text('Chia tiền:'))
await note('Hộp vàng tự tính: <b>300.000đ đồ chung ÷ 4 = 75.000đ/người</b> — đồ riêng không bị chia', 3200)
await click(btn('Lưu vào tủ & ghi vào Chia tiền'), 2200)
await note('Tủ có thêm <b>8 món</b>; Chia tiền có khoản <b>300.000đ chia 4</b>', 2600)
await click(app.getByRole('link', { name: 'Chia tiền' }), 1600)
await scrollBottom(1600)
await point(text('Hóa đơn đi chợ (8 món)'))
await note('Khoản chi mới <b>“Hóa đơn đi chợ (8 món)” 300.000đ</b>, người trả: Minh', 3000)
await scrollTo(0, 800)

// ---------------- 3. Nhắc hạn (F3) ----------------
await step(2, 'F3', 'Nhắc hạn sử dụng', 'Minh')
await note('Đổi tài khoản nhanh sang <b>Lan</b> — chỉ bật ở chế độ demo, không cần đăng xuất', 1800)
await click(app.getByRole('link', { name: 'Trang chủ' }), 1500)
await demoSwitch('Lan')
await step(2, 'F3', 'Nhắc hạn sử dụng', 'Lan')
await click(btn('Thông báo'), 1800)
await note('Thông báo <b>sinh từ dữ liệu</b> tại “ngày demo” (có công tắc tua thời gian)', 2400)
await point(text('Rau muống sẽ hết hạn vào ngày mai'))
await note('<span class="num">“Rau muống sẽ hết hạn vào ngày mai”</span> — kèm món nấu được: <b>Rau muống xào tỏi</b>', 3400)
await point(text('Minh thêm khoản chi'))
await note('Xanh dương: khoản chi mới liên quan đến mình · Xanh lá: thử thách <b>“Tuần không lãng phí”</b> (F8)', 3400)

// ---------------- 4. Hồ sơ BMI (F4) ----------------
await step(3, 'F4', 'Hồ sơ BMI của Lan', 'Lan')
await click(app.getByRole('button', { name: 'Quay lại' }), 1200)
await click(btn('Hồ sơ sức khỏe'), 1600)
await point(text('Thông tin này chỉ mình bạn xem được.'))
await note('<b>“Thông tin này chỉ mình bạn xem được”</b> — người khác không bao giờ thấy BMI, cân nặng hay mục tiêu', 3400)
await type(app.getByPlaceholder('158'), '158')
await type(app.getByPlaceholder('52'), '52')
await type(app.getByPlaceholder('20'), '20')
await note('Nhập: <b>158 cm · 52 kg · 20 tuổi · nữ · vận động nhẹ</b>', 1800)
await click(btn('Giảm cân nhẹ'), 1200)
await scrollTo(560, 1600)
await note('BMI <span class="ok">20,8 – Bình thường</span>, thang 4 đoạn màu và mũi tên vị trí', 3000)
await note('Nhu cầu <b>~1.714 kcal/ngày</b> (BMR ~1.247) · Mục tiêu giảm cân nhẹ <b>~1.414 kcal/ngày</b>', 3400)
await note('Kết quả cập nhật ngay khi gõ; BMI dưới 18,5 sẽ khóa lựa chọn “Giảm cân nhẹ”', 2400)
await click(btn('Lưu hồ sơ'), 1800)

// ---------------- 5. Gợi ý món (F4 + F5) ----------------
await step(4, 'F4', 'Gợi ý món theo tủ lạnh & BMI', 'Lan')
await click(app.getByRole('link', { name: 'Nấu gì' }), 1600)
await click(btn('Tối'), 900)
await note('Chọn <b>bữa tối</b>, bấm avatar để chọn <b>ăn cùng Tuấn</b>', 1200)
await click(app.getByRole('button', { name: /^T Tuấn$/ }), 1000)
await click(btn('Gợi ý 3 món'), 2000)
await note('3 món — món dùng đồ <span class="num">sắp hết hạn</span> có chip đỏ và <b>đứng đầu</b>', 3000)
await note('Thứ tự theo điểm: Rau muống xào tỏi (13) · Đậu phụ sốt cà chua (11) · Canh trứng cà chua (6)', 3200)
await scrollTo(420, 1500)
await note('Mỗi món ghi <b>kcal từng người</b>: Lan ~382 · Tuấn ~617 — gói miễn phí còn <b>2/3 lượt</b> hôm nay', 3200)
await scrollTo(250, 900)
await click(text('Đậu phụ sốt cà chua'), 2000)
await step(4, 'F4 + F5', 'Chi tiết món: Đậu phụ sốt cà chua', 'Lan')
await scrollTo(260, 1500)
await note('<b>Khẩu phần riêng</b>: Lan ~382 kcal (0,75 suất · 2 miếng đậu) · Tuấn ~617 kcal (1 suất · 3 miếng đậu)', 3600)
await note('Mục tiêu kcal chỉ hiện ở <b>dòng của chính Lan</b>, không lộ của Tuấn', 2600)
await scrollTo(560, 1500)
await note('Nguyên liệu: <span class="ok">có trong tủ</span> (kèm hạn dùng) hoặc <b>thiếu</b> (hành lá)', 3000)
await click(btn('Nấu món này'), 400)
await text('Đã trừ').waitFor({ timeout: 10000 })
await note('Bấm <b>“Nấu món này”</b>: đậu phụ & cà chua bị <b>trừ khỏi tủ</b>, hành lá vào <b>danh sách đi chợ</b>', 3600)

// ---------------- 6. Chia tiền (F6) ----------------
await step(5, 'F6', 'Chia tiền chợ', 'Lan')
await click(app.getByRole('button', { name: 'Quay lại' }), 1200)
await click(app.getByRole('link', { name: 'Chia tiền' }), 1800)
await note('Tổng tháng <b>1.800.000đ</b>, mỗi người <b>450.000đ</b>', 2800)
await note('Số dư: Minh <span class="ok">+750.000đ</span> · Lan <span class="num">−50.000đ</span> · Tuấn <span class="num">−250.000đ</span> · Hà <span class="num">−450.000đ</span>', 3600)
await scrollTo(420, 1500)
await note('<b>Cách trả gọn nhất: 3 lượt chuyển</b> (Hà → Minh 450k, Tuấn → Minh 250k, Lan → Minh 50k)', 3600)
await note('Mỗi dòng có <b>“QR chuyển”</b> và <b>“Đã trả”</b> — số dư cập nhật ngay', 2600)
await scrollTo(0, 800)

// ---------------- 7. Đi chợ (F5 + F7) ----------------
await step(6, 'F5 + F7', 'Đi chợ chung & đặt online', 'Lan')
await click(app.getByRole('link', { name: 'Đi chợ' }), 1800)
await point(text('Hành lá'))
await note('Danh sách có <b>hành lá</b> vừa thêm, nguồn <b>“Món: Đậu phụ sốt cà chua”</b>', 3200)
await note('Tick để đánh dấu đã mua, ô thêm tay ở cuối danh sách', 2200)
await scrollBottom(1400)
await note('Khối <b>“Đặt online qua đối tác”</b> (giả lập) — 2 đối tác, giá và thời gian giao', 2600)
await click(btn(/Đặt 5 món/), 1600)
await note('Xác nhận đặt qua <b>Đối tác A: 172.000đ</b>', 2200)
await click(btn('Xác nhận đặt'), 2200)
await note('Tạo khoản chi (người trả: Lan, chia đều cả phòng) và <b>đánh dấu các món đã mua</b>', 2800)
await click(app.getByRole('link', { name: 'Chia tiền' }), 1800)
await note('Quay lại Chia tiền: tổng thành <b>1.972.000đ</b>, số dư <b>cập nhật ngay</b>', 3200)
await scrollBottom(1600)
await point(text('Đặt online qua Đối tác A'))
await note('Khoản chi mới <b>“Đặt online qua Đối tác A (5 món)”</b> trong lịch sử', 2800)

// ---------------- 8. Kết (A1) ----------------
await step(7, 'A1', 'Trang admin – Kho món', 'Admin')
await scrollTo(0, 600)
await click(app.getByRole('link', { name: 'Trang chủ' }), 1200)
await pe(() => window.wide(true))
await wait(900)
await demoSwitch('Admin')
await note('Bố cục desktop: sidebar xanh đậm, ô tìm kiếm, <b>bảng món</b>', 2800)
await note('Mỗi món: nguyên liệu chính, kcal/suất, chi phí, nguồn, trạng thái <b>Đã duyệt / Chờ duyệt / Cần sửa</b>', 3200)
await click(text('Salad dưa chuột trứng'), 1800)
await note('Form thêm/sửa món — <b>chỉ món “Đã duyệt”</b> được F4 dùng để gợi ý', 3200)
await click(app.getByRole('button', { name: 'Hủy' }), 1200)

await step(7, 'F1', 'Quay về Trang chủ', 'Lan')
await frame().evaluate(() => localStorage.removeItem('tlc_token'))
await pe((u) => (document.getElementById('app').src = u), `${APP}/login`)
await pe(() => window.wide(false))
await wait(1800)
await click(app.getByRole('button', { name: /^L Lan$/ }), 2200)
await point(text('Trong tủ'))
await note('Số món trong tủ đã cập nhật theo các thao tác vừa làm', 2800)
await point(text('Được nợ'))
await note('Lan từ <span class="num">nợ 50.000đ</span> thành <span class="ok">được nợ 79.000đ</span> sau khi trả tiền đặt chợ online', 3600)
await pe(() => window.hideCursor())
await wait(1500)

await pe(() => window.intro(true, 'Cảm ơn đã theo dõi!', 'Fridgy · Demo F1–F8 & A1', 'Mọi phép tính (hạn dùng, BMI, khẩu phần, chia tiền) đều làm ở backend bằng công thức cố định'))
await wait(4500)

const video = page.video()
await context.close()
await browser.close()
const src = await video.path()
const dst = path.join(OUT, 'Fridgy-demo.webm')
fs.renameSync(src, dst)
console.log('VIDEO', dst)

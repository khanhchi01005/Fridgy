import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { api, Dish, mealLabel, Meal, Member, Menu, Room, vnd } from '../lib'
import { useRoom } from '../session'
import { DemoSwitcher, Page } from '../components/layout'
import { Avatar, AvatarStack, Button, DishCard, ErrorBox, Modal, SectionTitle, Spinner, SummaryCard } from '../components/ui'
import { IconBell, IconFridge, IconMoney, IconPlus } from '../components/icons'
import { useAlertsDot } from './Alerts'

interface HomeData {
  room: Room
  members: Member[]
  itemCount: number
  expiringCount: number
  myBalance: number
  meal: Meal
  suggestion: Dish | null
  menu: Menu
}

export function useHome() {
  const { roomPath, room } = useRoom()
  return useQuery({ queryKey: ['home', room.id], queryFn: () => api<HomeData>(roomPath('/home')) })
}

export function HomePage() {
  const { user } = useRoom()
  const nav = useNavigate()
  const home = useHome()
  const [invite, setInvite] = useState(false)
  const dot = useAlertsDot()

  const right = (
    <>
      <DemoSwitcher />
      <button onClick={() => nav('/alerts')} className="relative rounded-full p-2 text-ink active:bg-page" aria-label="Thông báo">
        <IconBell size={22} />
        {dot && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-danger" />}
      </button>
      <button onClick={() => nav('/profile/health')} aria-label="Hồ sơ sức khỏe" className="rounded-full p-0.5">
        <Avatar name={user.name} color={user.avatarColor} size={32} />
      </button>
    </>
  )

  if (home.isLoading) return <Page title="Trang chủ" right={right}><Spinner /></Page>
  if (home.error || !home.data) return <Page title="Trang chủ" right={right}><ErrorBox error={home.error} /></Page>
  const d = home.data
  const bal = d.myBalance

  return (
    <Page title={`Chào ${user.name} 👋`} right={right}>
      <div className="rounded-card bg-gradient-to-br from-brand to-brand-dark p-4 text-white">
        <div className="text-[17px] font-bold leading-6">{d.room.name}</div>
        <div className="mt-0.5 text-cap text-white/85">
          {d.members.length} thành viên · Mã mời <b className="font-semibold tracking-wide">{d.room.inviteCode}</b>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <AvatarStack members={d.members} size={34} />
          <button onClick={() => setInvite(true)} className="flex items-center gap-1 rounded-btn bg-white/20 px-3 py-2 text-cap font-semibold active:bg-white/30">
            <IconPlus size={16} /> Mời bạn
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <SummaryCard
          tone="red"
          icon={<span className="text-[16px]">⏰</span>}
          label="Sắp hết hạn"
          value={`${d.expiringCount} món`}
          desc="Trong 3 ngày tới"
          valueClass={d.expiringCount > 0 ? 'text-danger' : undefined}
          onClick={() => nav('/fridge?filter=expiring')}
        />
        <SummaryCard tone="green" icon={<IconFridge size={18} />} label="Trong tủ" value={`${d.itemCount} món`} desc="Chung và riêng" onClick={() => nav('/fridge')} />
        <SummaryCard
          tone={bal < 0 ? 'red' : 'green'}
          icon={<IconMoney size={18} />}
          label={bal < 0 ? 'Bạn đang nợ' : 'Được nợ'}
          value={vnd(Math.abs(bal))}
          valueClass={bal < 0 ? 'text-danger' : bal > 0 ? 'text-brand' : undefined}
          desc={bal === 0 ? 'Đã cân bằng' : 'Xem cách trả gọn nhất'}
          onClick={() => nav('/split')}
        />
      </div>

      <SectionTitle right={<span className="text-cap text-muted">{mealLabel[d.meal]}</span>}>Gợi ý cho bữa tiếp theo</SectionTitle>
      {d.suggestion ? (
        <>
          <DishCard
            dish={d.suggestion}
            eaters={d.menu.eaters}
            onClick={() => nav(`/cook/${d.suggestion!.id}?eaters=${user.id}&meal=${d.meal}&k=${d.menu.menuKcal}`)}
          />
          <Button variant="secondary" block className="mt-2" onClick={() => nav('/cook')}>
            Xem 3 món gợi ý
          </Button>
        </>
      ) : (
        <p className="text-body text-muted">Chưa có món phù hợp. <Link to="/cook" className="font-semibold text-brand-dark">Mở Nấu gì</Link></p>
      )}

      <Modal open={invite} onClose={() => setInvite(false)} title="Mời bạn vào phòng">
        <div className="flex flex-col items-center text-center">
          <div className="rounded-card border border-line bg-white p-3">
            <QRCodeSVG value={`${location.origin}/join?code=${d.room.inviteCode}`} size={168} fgColor="#1F6E4A" />
          </div>
          <p className="mt-3 text-cap text-muted">Quét mã hoặc nhập mã mời</p>
          <p className="text-[26px] font-bold tracking-widest text-brand-dark">{d.room.inviteCode}</p>
          <Button
            variant="secondary"
            block
            className="mt-3"
            onClick={() => {
              navigator.clipboard?.writeText(d.room.inviteCode).catch(() => {})
              setInvite(false)
            }}
          >
            Sao chép mã
          </Button>
        </div>
      </Modal>
    </Page>
  )
}

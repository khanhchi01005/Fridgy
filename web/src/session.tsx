import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getToken, Room, setToken, User } from './lib'

interface Config {
  demoMode: boolean
  today: string
  demoUsers?: User[]
}

interface Session {
  config?: Config
  user?: User
  rooms: Room[]
  room?: Room
  hasHealth: boolean
  loading: boolean
  loggedIn: boolean
  login: (token: string) => void
  logout: () => void
  selectRoom: (id: number) => void
  refresh: () => void
}

const Ctx = createContext<Session | null>(null)
const ROOM_KEY = 'tlc_room'

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [token, setTok] = useState<string | null>(getToken())
  const [roomId, setRoomId] = useState<number | null>(() => {
    try {
      return Number(localStorage.getItem(ROOM_KEY)) || null
    } catch {
      return null
    }
  })

  const config = useQuery({ queryKey: ['config'], queryFn: () => api<Config>('/config') })
  const me = useQuery({
    queryKey: ['me', token],
    queryFn: () => api<{ user: User; rooms: Room[]; hasHealth: boolean }>('/me'),
    enabled: !!token,
  })

  const rooms = me.data?.rooms ?? []
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0]

  useEffect(() => {
    if (room && room.id !== roomId) setRoomId(room.id)
  }, [room, roomId])

  const value = useMemo<Session>(
    () => ({
      config: config.data,
      user: me.data?.user,
      rooms,
      room,
      hasHealth: !!me.data?.hasHealth,
      loading: config.isLoading || (!!token && me.isLoading),
      loggedIn: !!token && !!me.data,
      login: (t) => {
        setToken(t)
        qc.clear()
        setTok(t)
      },
      logout: () => {
        setToken(null)
        qc.clear()
        setTok(null)
      },
      selectRoom: (id) => {
        try {
          localStorage.setItem(ROOM_KEY, String(id))
        } catch {
          /* bỏ qua */
        }
        setRoomId(id)
      },
      refresh: () => {
        qc.invalidateQueries()
      },
    }),
    [config.data, config.isLoading, me.data, me.isLoading, token, rooms, room, qc],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession() {
  const s = useContext(Ctx)
  if (!s) throw new Error('SessionProvider missing')
  return s
}

/** Thành viên đang đăng nhập + phòng hiện tại (chỉ dùng trong trang đã yêu cầu phòng). */
export function useRoom() {
  const s = useSession()
  return { ...s, room: s.room!, user: s.user!, roomPath: (p: string) => `/rooms/${s.room!.id}${p}` }
}

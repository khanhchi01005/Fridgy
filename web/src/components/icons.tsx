import { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

function base({ size = 22, ...p }: P, children: React.ReactNode) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      {children}
    </svg>
  )
}

export const IconHome = (p: P) => base(p, <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>)
export const IconFridge = (p: P) => base(p, <><rect x="5" y="2.5" width="14" height="19" rx="2.5" /><path d="M5 10h14M8.5 5.5v2M8.5 13v3" /></>)
export const IconCook = (p: P) => base(p, <><path d="M4 11h16v1a8 8 0 0 1-16 0z" /><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3" /></>)
export const IconMoney = (p: P) => base(p, <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>)
export const IconCart = (p: P) => base(p, <><path d="M3 4h2l2.4 11h10.2L20 7.5H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>)
export const IconBell = (p: P) => base(p, <><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>)
export const IconBack = (p: P) => base(p, <path d="M15 5 8 12l7 7" />)
export const IconPlus = (p: P) => base(p, <path d="M12 5v14M5 12h14" />)
export const IconClose = (p: P) => base(p, <path d="M6 6l12 12M18 6 6 18" />)
export const IconSwap = (p: P) => base(p, <><path d="M7 4 3.5 7.5 7 11" /><path d="M3.5 7.5H17" /><path d="M17 13l3.5 3.5L17 20" /><path d="M20.5 16.5H7" /></>)
export const IconLock = (p: P) => base(p, <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>)
export const IconQr = (p: P) => base(p, <><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="3.5" y="14" width="6.5" height="6.5" rx="1" /><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M18.5 14h2" /></>)
export const IconCamera = (p: P) => base(p, <><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" /></>)
export const IconCheck = (p: P) => base(p, <path d="m5 12.5 4.5 4.5L19 7.5" />)
export const IconSearch = (p: P) => base(p, <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>)
export const IconClock = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>)
export const IconShield = (p: P) => base(p, <><path d="M12 3 5 6v5.5c0 4.5 3 7.8 7 9.5 4-1.7 7-5 7-9.5V6z" /><path d="m9 12 2 2 4-4" /></>)
export const IconLeaf = (p: P) => base(p, <><path d="M5 19c0-9 6-14 15-14 0 9-5.5 14-14 14" /><path d="M5 19c3-4 6-6.5 9.5-8" /></>)
export const IconBook = (p: P) => base(p, <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v15H5.5A1.5 1.5 0 0 0 4 20.5z" /><path d="M4 20.5V5.5M8 8h7" /></>)
export const IconChart = (p: P) => base(p, <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />)
export const IconUsers = (p: P) => base(p, <><circle cx="9" cy="8" r="3.2" /><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.6c2.3.2 4 1.7 4.5 4.4" /></>)
export const IconRefresh = (p: P) => base(p, <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>)

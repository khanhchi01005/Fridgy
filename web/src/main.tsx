import React, { ReactNode } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { SessionProvider, useSession } from './session'
import { Spinner, ToastHost } from './components/ui'
import { JoinPage, LoginPage, NewRoomPage, NoRoomPage } from './pages/Auth'
import { HomePage } from './pages/Home'
import { FridgePage } from './pages/Fridge'
import { FridgeAddPage } from './pages/FridgeAdd'
import { AlertsPage } from './pages/Alerts'
import { HealthPage } from './pages/Health'
import { CookPage, RecipePage } from './pages/Cook'
import { SplitPage } from './pages/Split'
import { ShoppingPage } from './pages/Shopping'
import { AdminRecipesPage } from './pages/Admin'

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 5_000 } } })

function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page">
      <Spinner />
    </div>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const s = useSession()
  if (s.loading) return <Loading />
  if (!s.loggedIn) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequireRoom({ children }: { children: ReactNode }) {
  const s = useSession()
  if (s.loading) return <Loading />
  if (!s.loggedIn) return <Navigate to="/login" replace />
  if (s.user?.isAdmin && !s.room) return <Navigate to="/admin/recipes" replace />
  if (!s.room) return <Navigate to="/rooms" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const s = useSession()
  if (s.loading) return <Loading />
  if (!s.loggedIn) return <Navigate to="/login" replace />
  if (!s.user?.isAdmin) return <Navigate to="/home" replace />
  return <>{children}</>
}

const room = (el: ReactNode) => <RequireRoom>{el}</RequireRoom>

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/join" element={<JoinPage />} />
      <Route path="/rooms" element={<RequireAuth><NoRoomPage /></RequireAuth>} />
      <Route path="/rooms/new" element={<RequireAuth><NewRoomPage /></RequireAuth>} />
      <Route path="/home" element={room(<HomePage />)} />
      <Route path="/fridge" element={room(<FridgePage />)} />
      <Route path="/fridge/add" element={room(<FridgeAddPage />)} />
      <Route path="/alerts" element={room(<AlertsPage />)} />
      <Route path="/profile/health" element={<RequireAuth><HealthPage /></RequireAuth>} />
      <Route path="/cook" element={room(<CookPage />)} />
      <Route path="/cook/:recipeId" element={room(<RecipePage />)} />
      <Route path="/split" element={room(<SplitPage />)} />
      <Route path="/shopping" element={room(<ShoppingPage />)} />
      <Route path="/admin/recipes" element={<RequireAdmin><AdminRecipesPage /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <SessionProvider>
          <App />
          <ToastHost />
        </SessionProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)

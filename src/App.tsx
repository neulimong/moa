// ============================================================
// App.tsx — 모아 라우터 설정
// 변경: /savings/:id/edit 라우트 추가
// ============================================================

import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

import Layout                from './components/layout/Layout'
import Home                  from './pages/Home'
import Expense               from './pages/Expense'
import Settings              from './pages/Settings'
import SavingsInvestmentForm from './pages/SavingsInvestmentForm'
import Login                 from './pages/Login'
import Onboarding            from './pages/Onboarding'
import AccountSettings       from './pages/AccountSettings'
import CategorySettings      from './pages/CategorySettings'
import FinanceStructure      from './pages/FinanceStructure'
import AccountDetail         from './pages/AccountDetail'
import LoanManagement        from './pages/LoanManagement'

function PrivateRoute({ session, children }: { session: Session | null; children: React.ReactNode }) {
  const location = useLocation()
  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  return <>{children}</>
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 1. 현재 세션 가져오기
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      checkOnboardingStatus(session)
    })

    // 2. 로그인/로그아웃 상태 변경 감지
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      checkOnboardingStatus(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  // 온보딩 완료 여부 확인 로직 (user_metadata 활용)
  const checkOnboardingStatus = async (currentSession: Session | null) => {
    if (!currentSession) {
      setLoading(false)
      return
    }
    
    // 유저 메타데이터에서 온보딩 완료 기록 확인
    const isOnboarded = currentSession.user.user_metadata?.is_onboarded

    // 아직 온보딩을 안 했고, 현재 온보딩 페이지가 아니라면 강제 이동
    if (!isOnboarded && !window.location.pathname.startsWith('/onboarding')) {
      window.location.href = '/onboarding'
    }
    
    setLoading(false)
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50"><div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin"></div></div>
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login"      element={session ? <Navigate to="/" replace /> : <Login />} />
        
        {/* 보호된 라우트들 */}
        <Route path="/onboarding" element={<PrivateRoute session={session}><Onboarding /></PrivateRoute>} />
        
        <Route element={<Layout />}>
          <Route path="/"        element={<PrivateRoute session={session}><Home /></PrivateRoute>} />
          <Route path="/expense" element={<PrivateRoute session={session}><Expense /></PrivateRoute>} />
          <Route path="/savings" element={<PrivateRoute session={session}><FinanceStructure /></PrivateRoute>} />
          <Route path="/savings/:id" element={<PrivateRoute session={session}><AccountDetail /></PrivateRoute>} />
          <Route path="/savings/new"      element={<PrivateRoute session={session}><SavingsInvestmentForm /></PrivateRoute>} />
          <Route path="/savings/:id/edit" element={<PrivateRoute session={session}><SavingsInvestmentForm /></PrivateRoute>} />
          <Route path="/settings"             element={<PrivateRoute session={session}><Settings /></PrivateRoute>} />
          <Route path="/settings/accounts"    element={<PrivateRoute session={session}><AccountSettings /></PrivateRoute>} />
          <Route path="/settings/loans"       element={<PrivateRoute session={session}><LoanManagement /></PrivateRoute>} />
          <Route path="/settings/categories"  element={<PrivateRoute session={session}><CategorySettings /></PrivateRoute>} />
        </Route>
        
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

// ============================================================
// Layout.tsx — 하단 네비 포함 공통 레이아웃
// 변경: 하단 탭 아이콘 실제 아이콘으로 교체 (Tabler Icons)
// ============================================================

import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { Home, PieChart, Receipt, User, Target, PiggyBank, TrendingUp, CreditCard, Plus } from 'lucide-react'

const TABS = [
  { path: '/',         label: '홈',   icon: Home      },
  { path: '/savings',  label: '재정구조', icon: PieChart },
  { path: '/expense',  label: '생활비', icon: Receipt   },
  { path: '/settings', label: '마이', icon: User      },
]

export default function Layout() {
  const location = useLocation()
  const navigate = useNavigate()
  const [showFabSheet, setShowFabSheet] = useState(false)

  const isExpense = location.pathname === '/expense'

  return (
    <>
      {/* 페이지 콘텐츠 */}
      <div className="relative min-h-screen max-w-md mx-auto">
        <main className="pb-20">
          <Outlet />
        </main>
      </div>



      {/* 하단 탭 네비게이션 */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-gray-100 z-40">
        <div className="grid grid-cols-4">
          {TABS.map(tab => {
            const isActive = location.pathname === tab.path
            return (
              <button
                key={tab.path}
                onClick={() => navigate(tab.path)}
                className={`flex flex-col items-center justify-center py-3 gap-1 transition-colors ${
                  isActive ? 'text-brand-dark' : 'text-gray-400 hover:text-gray-600'
                }`}
              >
                <tab.icon
                  className={`w-[26px] h-[26px] ${isActive ? 'text-brand-dark stroke-[2.5px]' : 'text-gray-400 stroke-2'}`}
                  aria-hidden="true"
                />
                <span className={`text-[11px] ${isActive ? 'font-medium text-brand-dark' : 'text-gray-400'}`}>
                  {tab.label}
                </span>
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}

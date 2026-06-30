// ============================================================
// Home.tsx — 모아 홈 화면
// 변경: BudgetCard 레이아웃 정리 / FixedTimeline showAll 토글 / 간격 조정
// ============================================================

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  calcMonthlySummary,
  calcFixedTimeline,
  getCurrentWeek,
  formatKRW,
  calcPercent,
  type MonthlySummaryResult,
  type TimelineItem,
} from '../lib/calc'
import FinanceImg from '../assets/finance-structure.png'
import TransferImg from '../assets/transfer-plan.png'

export default function Home() {
  const navigate    = useNavigate()
  const today       = new Date()
  const month       = today.getMonth() + 1
  const todayDate   = today.getDate()
  const currentWeek = getCurrentWeek(todayDate)

  const [summary,     setSummary]     = useState<MonthlySummaryResult | null>(null)
  const [timeline,    setTimeline]    = useState<TimelineItem[]>([])
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [hasSetup,    setHasSetup]    = useState(true)
  const [loading,     setLoading]     = useState(true)
  const [sheet,       setSheet]       = useState<'income' | 'fixed' | 'saving' | null>(null)
  const [incomeItems, setIncomeItems] = useState<{ name: string; amount: number; day_of_month: number }[]>([])
  const [fixedItems,  setFixedItems]  = useState<{ name: string; amount: number; account: string; day_of_month: number }[]>([])
  const [savingItems, setSavingItems] = useState<{ name: string; amount: number }[]>([])

  const [refreshKey, setRefreshKey] = useState(0)
  const [budgetId, setBudgetId] = useState<string | null>(null)
  const [nickname, setNickname] = useState('고객')
  const [targetSavingsRate, setTargetSavingsRate] = useState(0.5)
  const [transferPlans, setTransferPlans] = useState<{ accountName: string; amount: number }[]>([])

  useEffect(() => {
    const fetchHomeData = async () => {
      setLoading(true)
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          setLoading(false)
          return
        }

        setNickname(user.user_metadata?.nickname || user.user_metadata?.name || '고객')
        setTargetSavingsRate(user.user_metadata?.target_savings_rate || 0.5)

        const currentYear = today.getFullYear()
        const [
          { data: incomes },
          { data: fixed },
          { data: budgets },
          { data: accounts },
          { data: expenses },
          { data: goals }
        ] = await Promise.all([
          supabase.from('income_items').select('*').eq('user_id', user.id).eq('year', currentYear).eq('month', month),
          supabase.from('fixed_expenses').select('*').eq('user_id', user.id).eq('year', currentYear).eq('month', month),
          supabase.from('variable_budgets').select('*').eq('user_id', user.id).eq('year', currentYear).eq('month', month),
          supabase.from('accounts').select('*').eq('user_id', user.id),
          // 이번 달 1일 이후 지출 내역
          supabase.from('expenses').select('*').eq('user_id', user.id).gte('date', `${currentYear}-${String(month).padStart(2, '0')}-01`),
          supabase.from('goals').select('*').eq('user_id', user.id)
        ])

        const incItems = incomes || []
        const fxItems = fixed || []
        const accs = accounts || []
        const expItems = expenses || []
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const gls = goals || []
        const vb = budgets?.[0]?.amount || 0
        setBudgetId(budgets?.[0]?.id || null)

        setIncomeItems(incItems.map(inc => ({ name: inc.name, amount: inc.amount, day_of_month: inc.day_of_month })))
        setFixedItems(fxItems.map(f => ({ name: f.name, amount: f.amount, account: '', day_of_month: f.day_of_month })))

        const savingsAccs = accs.filter(a => a.type === 'saving' || a.type === 'investment')
        setSavingItems(savingsAccs.map(s => ({ name: s.nickname || s.bank, amount: s.amount || 0 })))

         
        setSummary(calcMonthlySummary(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          incItems as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          fxItems as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          savingsAccs as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expItems as any,
          vb,
          currentWeek
        ))

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setTimeline(calcFixedTimeline(fxItems.map(f => ({...f, account: ''})) as any, todayDate))

        const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const formatAcc = (a: any) => a.bank + (a.nickname ? ` · ${a.nickname}` : '')
        const pAccs = accs.filter(a => a.type === 'income' || a.type === 'expense')
        
        const tPlans = pAccs.map(acc => {
          const accLabel = formatAcc(acc)
          let total = 0
          savingsAccs.forEach(s => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const linked = localLinks[s.id] || (s.linked_account_id ? formatAcc(accs.find((x: any) => x.id === s.linked_account_id)) : (s.account || ''))
            if (linked === accLabel) total += (s.amount || 0)
          })
          fxItems.forEach(f => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const linked = localLinks[f.id] || (f.linked_account_id ? formatAcc(accs.find((x: any) => x.id === f.linked_account_id)) : (f.account || ''))
            if (linked === accLabel) total += (f.amount || 0)
          })
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ;(budgets || []).forEach((b: any) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const linked = localLinks[b.id] || (b.linked_account_id ? formatAcc(accs.find((x: any) => x.id === b.linked_account_id)) : (b.account || ''))
            if (linked === accLabel) total += (b.amount || 0)
          })
          return { accountName: accLabel, amount: total }
        }).filter(p => p.amount > 0)
        
        setTransferPlans(tPlans)

        // 설정 여부는 예산, 수입, 고정지출, 통장 중 하나라도 등록되어 있으면 완료된 것으로 봅니다.
        setHasSetup(vb > 0 || incItems.length > 0 || fxItems.length > 0 || accs.length > 0)
      } catch (e) {
        console.error('홈 데이터 로딩 에러:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchHomeData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, month, todayDate])

  if (loading)   return <HomeLoading />
  // if (!hasSetup) return <NoSetupBanner onSetup={() => navigate('/savings')} month={month} />
  return (
    <div className="flex flex-col gap-2.5 pb-24 px-4 pt-4 max-w-md mx-auto">

      {/* 헤더 */}
      <div className="flex items-center justify-between px-2 mb-1.5 relative h-10">
        <p className="text-2xl font-black text-gray-400 tracking-tighter leading-none w-12">moa</p>
        <div className="w-12 h-full"></div>
      </div>

      {/* ① 이번 달 저축 (순서 변경됨: 1번) */}
      {summary && (
        <MainSavingsCard
          summary={summary}
          month={month}
          targetSavingsRate={targetSavingsRate}
          nickname={nickname}
          onInputClick={() => navigate('/savings')}
          onSetupClick={() => navigate('/savings', { state: { tab: '재정구조' } })}
        />
      )}

      {/* ② 이번 달 재정구조 요약 */}
      {summary && (
        <FinanceStructureCard
          summary={summary}
          onSetupClick={() => navigate('/savings')}
          onExpenseClick={() => navigate('/expense')}
        />
      )}

      {/* ③ 2열 숏컷 메뉴 */}
      <div className="grid grid-cols-2 gap-3">
        <button 
          className="bg-white rounded-2xl p-4 h-[84px] shadow-card flex flex-col justify-center items-start relative hover:bg-gray-50 active:scale-95 transition-all text-left overflow-hidden group"
          onClick={() => navigate('/savings', { state: { tab: '재정구조' } })}
        >
          <div className="absolute top-4 -right-4 w-28 h-28 bg-cyan-100/70 blur-2xl rounded-full pointer-events-none transition-transform group-hover:scale-110"></div>
          <span className="text-[15px] font-bold text-gray-800 leading-snug z-10 relative">내 재정 구조<br/>확인하기</span>
          <img src={FinanceImg} alt="" className="absolute bottom-[2px] right-[6px] w-20 h-20 opacity-30 object-contain pointer-events-none" />
        </button>

        <button 
          className="bg-white rounded-2xl p-4 h-[84px] shadow-card flex flex-col justify-center items-start relative hover:bg-gray-50 active:scale-95 transition-all text-left overflow-hidden group"
          onClick={() => navigate('/savings', { state: { tab: '이체 플랜' } })}
        >
          <div className="absolute top-4 -right-4 w-28 h-28 bg-cyan-100/70 blur-2xl rounded-full pointer-events-none transition-transform group-hover:scale-110"></div>
          <span className="text-[15px] font-bold text-gray-800 leading-snug z-10 relative">내 이체 플랜<br/>확인하기</span>
          <img src={TransferImg} alt="" className="absolute -bottom-3 -right-2 w-24 h-24 opacity-30 object-contain pointer-events-none -scale-x-100" />
        </button>
      </div>

      {/* 이체 플랜 요약 카드 */}
      <TransferPlanCard plans={transferPlans} />

      {/* ④ 고정지출 타임라인 */}
      <FixedTimeline timeline={timeline} onSetupClick={() => navigate('/savings', { state: { openTab: 'out', openAddFixed: true } })} />

      {/* 바텀시트 */}
      {sheet === 'income' && (
        <BottomSheet
          title="수입"
          total={summary?.totalIncome ?? 0}
          items={incomeItems.map(i => ({ name: i.name, sub: `${i.day_of_month}일 입금`, amount: i.amount }))}
          onClose={() => setSheet(null)}
          onEdit={() => { setSheet(null); navigate('/savings') }}
        />
      )}
      {sheet === 'fixed' && (
        <BottomSheet
          title="고정 지출"
          total={summary?.totalFixed ?? 0}
          items={fixedItems.map(i => ({ name: i.name, sub: `${i.day_of_month}일${i.account ? ` · ${i.account}` : ''}`, amount: i.amount }))}
          onClose={() => setSheet(null)}
          onEdit={() => { setSheet(null); navigate('/savings') }}
        />
      )}
      {sheet === 'saving' && (
        <BottomSheet
          title="저축"
          total={summary?.totalSaving ?? 0}
          items={savingItems.map(i => ({ name: i.name, amount: i.amount }))}
          onClose={() => setSheet(null)}
          onEdit={() => { setSheet(null); navigate('/savings') }}
        />
      )}
    </div>
  )
}

// ─────────────────────────────────────────────
// MainSavingsCard (이번 달 저축)
// ─────────────────────────────────────────────

function MainSavingsCard({
  summary, month, targetSavingsRate, nickname, onInputClick, onSetupClick
}: {
  summary: MonthlySummaryResult
  month: number
  targetSavingsRate: number
  nickname: string
  onInputClick: () => void
  onSetupClick: () => void
}) {
  const { totalSaving, totalIncome } = summary
  
  const pSav = totalIncome > 0 ? Math.round((totalSaving / totalIncome) * 100) : 0
  const targetPct = Math.round(targetSavingsRate * 100)

  if (totalSaving === 0 && totalIncome === 0) {
    return (
      <div className="bg-white rounded-2xl p-4 shadow-card mb-3">
        <div className="flex items-center gap-1.5 mb-2">
          <p className="text-base font-bold text-gray-900">이번 달 저축</p>
        </div>
        <div className="text-center py-5">
          <p className="text-gray-500 mb-4 text-sm font-medium">아직 설정되지 않았어요.</p>
          <button
            onClick={onSetupClick}
            className="w-full py-3.5 text-sm font-semibold bg-brand-light text-brand-dark rounded-xl hover:opacity-80 transition-opacity"
          >
            재정구조 설정하기
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl py-4 px-6 shadow-lg relative flex flex-col items-center justify-center text-center bg-gradient-to-tl from-[#38BDF8] via-[#818CF8] to-[#6366F1] overflow-hidden mb-3 w-full">
      {/* 장식용 원형 패턴 */}
      <div className="absolute -right-4 -top-8 w-32 h-32 rounded-full bg-white/10 blur-xl"></div>
      <div className="absolute -bottom-8 -left-8 w-28 h-28 rounded-full bg-black/10 blur-2xl"></div>

      <div className="relative z-10 flex flex-col items-center w-full">
        <p className="text-[17px] font-semibold text-white tracking-wide">
          {nickname}의 {month}월 저축현황
        </p>
        
        <div className="flex items-center justify-center mt-1 mb-1.5 gap-1.5">
          <svg className="w-7 h-7 drop-shadow-sm relative bottom-[1px]" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="18" cy="18" r="16" fill="#FBBF24" stroke="#D97706" strokeWidth="2" />
            <circle cx="18" cy="18" r="11" fill="#FCD34D" stroke="#D97706" strokeWidth="1" />
            <rect x="13.5" y="11" width="9" height="2" fill="#D97706" rx="0.5" />
            <rect x="13.5" y="23" width="9" height="2" fill="#D97706" rx="0.5" />
            <rect x="14.5" y="13" width="1.5" height="10" fill="#D97706" />
            <rect x="17.25" y="13" width="1.5" height="10" fill="#D97706" />
            <rect x="20" y="13" width="1.5" height="10" fill="#D97706" />
          </svg>
          <div className="flex items-baseline">
            <p className="text-[32px] font-bold tracking-tight text-white leading-none drop-shadow-sm">
              {totalSaving.toLocaleString()}
            </p>
            <span className="text-[18px] font-semibold text-white drop-shadow-sm ml-0.5 relative bottom-[2px]">원</span>
          </div>
        </div>

        {/* 심플하고 세련된 저축률 프로그레스 바 */}
        <div className="w-full mt-2 mb-2.5">
          <div className="h-[5px] w-full bg-black/15 rounded-full overflow-hidden shadow-inner">
            <div 
              className="h-full bg-white rounded-full transition-all duration-1000 ease-out" 
              style={{ width: `${Math.min(100, (pSav / (targetPct || 100)) * 100)}%` }} 
            />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-white/80 mt-1.5 px-0.5">
            <span>현재 저축률 {pSav}%</span>
            <span>목표 저축률 {targetPct}%</span>
          </div>
        </div>

        <button
          onClick={onInputClick}
          className="px-5 py-2.5 text-[13px] font-bold bg-white text-brand rounded-full shadow-sm hover:bg-gray-50 active:scale-95 transition-transform"
        >
          저축 추가하기
        </button>
      </div>
    </div>
  )
}

function FinanceStructureCard({
  summary,
  onSetupClick,
  onExpenseClick
}: {
  summary: MonthlySummaryResult
  onSetupClick: () => void
  onExpenseClick: () => void
}) {
  const navigate = useNavigate()
  const { totalIncome, totalFixed, totalSaving, variableBudget, totalVariableSpent } = summary

  const incForPct = totalIncome || 1;
  const pSav = totalIncome > 0 ? Math.round((totalSaving / totalIncome) * 100) : 0;
  const pFix = totalIncome > 0 ? Math.round((totalFixed / totalIncome) * 100) : 0;
  const pLiv = totalIncome > 0 ? Math.round((variableBudget / totalIncome) * 100) : 0;
  const rawRem = totalIncome > 0 ? 100 - pSav - pFix - pLiv : 0;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const pRem = Math.max(0, rawRem);



  return (
    <div className="flex flex-col gap-3">
      {/* Card 1: 수입 */}
      <div className="bg-white rounded-2xl p-5 shadow-card relative">
        <div className="flex justify-between items-center">
          <div className="flex flex-col">
            <p className="text-[12px] text-gray-500 font-medium mb-0.5 tracking-wide">이번 달 수입</p>
            <p className="text-[19px] font-semibold text-gray-900 tracking-tight leading-none">
              {totalIncome.toLocaleString()}원
            </p>
          </div>
          <button
            onClick={onSetupClick}
            className="px-3 py-1.5 text-[12px] font-semibold bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 active:scale-95 transition-all shrink-0"
          >
            +수입 추가
          </button>
        </div>
      </div>

      {/* Card 2: 남은 생활비 */}
      <div className="bg-white rounded-2xl p-5 shadow-card relative">
        <div className="flex justify-between items-center">
          <div className="flex flex-col">
            <p className="text-[12px] text-gray-500 font-medium mb-0.5 tracking-wide">남은 생활비</p>
            {variableBudget > 0 && (
              <div className="flex items-baseline gap-0.5 mt-0.5">
                <p className="text-[19px] font-semibold text-gray-900 tracking-tight leading-none">
                  {(variableBudget - totalVariableSpent).toLocaleString()}원
                </p>
                <span className="text-[12px] text-gray-400 font-medium relative bottom-[1px]">/ {variableBudget.toLocaleString()}원</span>
              </div>
            )}
          </div>
          
          {variableBudget === 0 ? (
            <button 
              onClick={() => navigate('/savings', { state: { tab: '재정구조', scrollTo: 'variable-budgets-card' } })} 
              className="text-[14px] font-medium text-brand hover:text-brand-dark transition-colors tracking-tight shrink-0"
            >
              생활비 예산을 설정해주세요 ➔
            </button>
          ) : (
            <button
              onClick={onExpenseClick}
              className="px-3 py-1.5 text-[12px] font-semibold bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 active:scale-95 transition-all shrink-0"
            >
              +지출 입력
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// SpareMoneyCard (여유 자금)
// ─────────────────────────────────────────────

function SpareMoneyCard({ amount, nickname, onAction, disabled }: { amount: number, nickname: string, onAction: (target: string) => void, disabled?: boolean }) {
  if (amount <= 0) return null

  return (
    <div className={`bg-white rounded-2xl pt-5 shadow-card overflow-hidden ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div className="px-5 mb-4">
        <p className="text-[16px] font-semibold text-gray-900 leading-snug text-center">
          {nickname}님, 이번 달 남은 돈 <span className="text-brand-dark">{amount.toLocaleString()}원</span>은<br />
          어떻게 정리할까요?
        </p>
      </div>
      
      <div className="h-[1px] bg-gray-100 w-full"></div>
      
      <div className="flex items-center justify-between divide-x divide-gray-100">
        <button onClick={() => onAction('savings-card')} className="flex-1 flex justify-center py-3.5 text-[14px] font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50 active:bg-gray-100 transition-all">
          저축투자로
        </button>
        <button onClick={() => onAction('variable-budgets-card')} className="flex-1 flex justify-center py-3.5 text-[14px] font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50 active:bg-gray-100 transition-all">
          생활비로
        </button>
        <button onClick={() => onAction('emergency-card')} className="flex-1 flex justify-center py-3.5 text-[14px] font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50 active:bg-gray-100 transition-all">
          비상금으로
        </button>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// FixedTimeline — showAll 토글 추가
// ─────────────────────────────────────────────

function FixedTimeline({ timeline, onSetupClick }: { timeline: TimelineItem[], onSetupClick: () => void }) {
  const [showAll, setShowAll] = useState(false)

  if (timeline.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-5 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <p className="text-[12px] text-gray-500 font-medium tracking-wide">고정 지출 타임라인</p>
        </div>
        <div className="text-center py-5">
          <p className="text-gray-500 mb-4 text-sm font-medium">등록된 일정이 없어요.</p>
          <button
            onClick={onSetupClick}
            className="w-full py-3.5 text-sm font-medium bg-brand-light text-brand-dark rounded-xl hover:opacity-80 transition-opacity"
          >
            고정지출 등록하기
          </button>
        </div>
      </div>
    )
  }

  const visibleTimeline = showAll ? timeline : timeline.filter(t => !t.isPast)

  return (
    <div className="bg-white rounded-2xl p-5 shadow-card">
      <div 
        className="flex items-center justify-between mb-3 cursor-pointer select-none"
        onClick={() => setShowAll(!showAll)}
      >
        <p className="text-[12px] text-gray-500 font-medium tracking-wide">고정 지출 타임라인</p>
        <svg 
          className={`w-4 h-4 text-gray-400 transition-transform duration-300 ${showAll ? 'rotate-180' : ''}`} 
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {visibleTimeline.length > 0 && (
        <div className="flex flex-col gap-1.5 -mx-3 mt-1">
          {visibleTimeline.map(item => (
            <div
              key={item.id}
              className={`flex justify-between items-center rounded-xl px-3 py-3 transition-opacity ${
                item.isNext ? 'bg-blue-50' : item.isPast ? 'opacity-35' : ''
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`text-[13px] w-8 tabular-nums tracking-tight font-medium`} style={item.isNext ? { color: '#2752C8' } : { color: '#9CA3AF' }}>
                  {item.day_of_month}일
                </span>
                <span className={`text-sm font-medium`} style={item.isNext ? { color: '#1E3A8A' } : { color: '#374151' }}>
                  {item.name}
                </span>
                {item.account && (
                  <span className="text-xs text-gray-400 hidden sm:inline">{item.account}</span>
                )}
              </div>
              <span className={`text-sm tabular-nums font-medium`} style={item.isNext ? { color: '#1E3A8A' } : { color: '#4B5563' }}>
                {formatKRW(item.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}


// ─────────────────────────────────────────────
// TransferPlanCard (이체 플랜 요약)
// ─────────────────────────────────────────────

function TransferPlanCard({ plans }: { plans: { accountName: string; amount: number }[] }) {
  if (plans.length === 0) return null

  return (
    <div className="bg-white rounded-2xl p-5 shadow-card">
      <p className="text-[12px] text-gray-500 font-medium mb-2.5 tracking-wide">이체 플랜</p>
      <div className="divide-y divide-gray-100">
        {plans.map((plan, idx) => (
          <div key={idx} className="flex items-center gap-1.5 py-3.5 first:pt-2 last:pb-1">
            <div className="w-8 h-8 rounded-xl bg-[#B6D7A8] flex items-center justify-center shrink-0 shadow-sm">
              <span className="text-white font-black text-lg tracking-tighter leading-none mb-0.5">m</span>
            </div>
            <div className="flex flex-col">
              <p className="text-[13px] font-medium text-gray-800 leading-none mb-0.5">{plan.accountName}</p>
              <p className="text-[18px] font-extrabold text-gray-900 tabular-nums leading-none tracking-tight">{plan.amount.toLocaleString()}원</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}


// ─────────────────────────────────────────────
// BottomSheet
// ─────────────────────────────────────────────

function BottomSheet({ title, total, items, onClose, onEdit }: {
  title: string
  total: number
  items: { name: string; sub?: string; amount: number }[]
  onClose: () => void
  onEdit: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      style={{ background: 'rgba(0,0,0,0.3)' }}
      onClick={onClose}
    >
      <div className="bg-white rounded-t-2xl w-full max-w-md pb-8" onClick={e => e.stopPropagation()}>
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-gray-200 rounded-full" />
        </div>
        <div className="flex justify-between items-center px-5 py-3 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">{title}</p>
          <p className="text-sm font-medium text-gray-900 tabular-nums">{formatKRW(total)}</p>
        </div>
        <div className="flex flex-col px-5 py-3 gap-3">
          {items.map((item, i) => (
            <div key={i} className="flex justify-between items-center">
              <div>
                <p className="text-sm text-gray-800">{item.name}</p>
                {item.sub && <p className="text-xs text-gray-400 mt-0.5">{item.sub}</p>}
              </div>
              <p className="text-sm text-gray-700 tabular-nums">{formatKRW(item.amount)}</p>
            </div>
          ))}
        </div>
        <div className="px-5 pt-2">
          <button onClick={onEdit} className="w-full py-3 text-sm text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50">
            수정하기 →
          </button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────
// 로딩 / 빈 상태
// ─────────────────────────────────────────────

function HomeLoading() {
  return (
    <div className="flex flex-col gap-2.5 pb-24 px-4 pt-4 max-w-md mx-auto">
      {[1, 2, 3].map(i => <div key={i} className="bg-gray-100 rounded-2xl h-32 animate-pulse" />)}
    </div>
  )
}

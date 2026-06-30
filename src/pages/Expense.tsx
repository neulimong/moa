// ============================================================
// Expense.tsx — 지출 탭
// 변경: 도넛 차트 + 카테고리 리스트 / 주차 날짜 요일 버튼
//       인라인 수정 폼 (삭제 버튼 포함)
// ============================================================

import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  calcWeeklyExpenses,
  getCurrentWeek,
  formatKRW,
  calcPercent,
  type ExpenseItem,
} from '../lib/calc'
import AmountBottomSheet from '../components/ui/AmountBottomSheet'
import { getCatColor, getCatBg } from '../lib/colors'

const DEFAULT_CATEGORIES = ['식비', '라이프', '교통', '생활용품', '기타']



const DAYS = ['일', '월', '화', '수', '목', '금', '토']

function getWeekDates(year: number, month: number, week: number): Date[] {
  const dates: Date[] = []
  const startDate = (week - 1) * 7 + 1
  for (let i = 0; i < 7; i++) {
    const d = new Date(year, month - 1, startDate + i)
    if (d.getMonth() === month - 1) dates.push(d)
  }
  return dates
}

function toDateString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function getCalendarDates(year: number, month: number) {
  const dates: (number | null)[] = []
  const firstDay = new Date(year, month - 1, 1).getDay()
  const lastDate = new Date(year, month, 0).getDate()
  
  for (let i = 0; i < firstDay; i++) dates.push(null)
  for (let i = 1; i <= lastDate; i++) dates.push(i)
  
  const remainder = dates.length % 7
  if (remainder !== 0) {
    for (let i = 0; i < 7 - remainder; i++) dates.push(null)
  }
  return dates
}


// ─────────────────────────────────────────────
// 메인 컴포넌트
// ─────────────────────────────────────────────

function CategorySelect({ value, onChange, categories }: { value: string, onChange: (val: string) => void, categories: string[] }) {
  const [isOpen, setIsOpen] = useState(false)
  
  return (
    <div className="relative flex-1">
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm flex items-center justify-between cursor-pointer"
      >
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCatBg(value)}`}>{value}</span>
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </div>
      
      {isOpen && (
        <>
          <div className="absolute z-50 top-full mt-1 left-0 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden flex flex-col max-h-48 overflow-y-auto">
            {categories.map(c => (
              <button
                key={c}
                onClick={(e) => { e.preventDefault(); onChange(c); setIsOpen(false) }}
                className="flex items-center px-3 py-2 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-b-0 text-left"
              >
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCatBg(c)}`}>{c}</span>
              </button>
            ))}
          </div>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
        </>
      )}
    </div>
  )
}

export default function Expense() {
  const navigate = useNavigate()
  const today       = new Date()
  const [viewMode, setViewMode] = useState<'weekly'|'monthly'>('monthly')
  const [monthlyDate, setMonthlyDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [reportDate, setReportDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  
  const activeDate  = viewMode === 'monthly' ? monthlyDate : reportDate
  const year        = activeDate.getFullYear()
  const month       = activeDate.getMonth() + 1
  const todayDate   = today.getDate()
  const currentWeek = getCurrentWeek(todayDate)

  const [expenses,  setExpenses]  = useState<ExpenseItem[]>([])
  const [variableBudget, setVariableBudget] = useState(0)
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES)
  const [showCatPopup, setShowCatPopup] = useState(false)
  const [toast,     setToast]     = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // 추가 폼
  const [showForm,    setShowForm]    = useState(false)
  const [newDate,     setNewDate]     = useState(toDateString(today))
  const [newCategory, setNewCategory] = useState(DEFAULT_CATEGORIES[0])
  const [newAmount,   setNewAmount]   = useState('')
  const [newMemo,     setNewMemo]     = useState('')
  const [newIsEmergency, setNewIsEmergency] = useState(false)

  // 수정 폼
  const [editId,       setEditId]       = useState<string | null>(null)
  const [editDate,     setEditDate]     = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editAmount,   setEditAmount]   = useState('')
  const [editMemo,     setEditMemo]     = useState('')
  const [editIsEmergency, setEditIsEmergency] = useState(false)

  // 아코디언
  const [openWeeks, setOpenWeeks] = useState<Record<number, boolean>>({})

  // 바텀시트
  const [isNewAmountSheetOpen, setIsNewAmountSheetOpen] = useState(false)
  const [isEditAmountSheetOpen, setIsEditAmountSheetOpen] = useState(false)

  // 삭제 확인 모달
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

  useEffect(() => {
    async function fetchData() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const lastDay = new Date(year, month, 0).getDate()
      const [ { data: exp }, { data: bud }, { data: cats } ] = await Promise.all([
        supabase.from('expenses').select('*').eq('user_id', user.id).gte('date', `${year}-${String(month).padStart(2, '0')}-01`).lte('date', `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`),
        supabase.from('variable_budgets').select('amount').eq('user_id', user.id).eq('year', year).eq('month', month).maybeSingle(),
        supabase.from('user_categories').select('name').eq('user_id', user.id).order('sort_order')
      ])

      if (exp) setExpenses(exp as ExpenseItem[])
      if (bud) setVariableBudget(bud.amount)
      if (cats && cats.length > 0) {
        const catNames = cats.map(c => c.name)
        setCategories(catNames)
        setNewCategory(catNames[0])
      }
    }
    fetchData()
  }, [year, month])

  function showToastMessage(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 2500)
  }

  async function handleAdd() {
    if (isSubmitting) return
    const amt = parseInt(newAmount.replace(/,/g, '')) || 0
    if (amt <= 0) return
    setIsSubmitting(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setIsSubmitting(false); return }

    const finalMemo = newIsEmergency ? `[비상금] ${newMemo.trim()}`.trim() : newMemo.trim();

    const newItem = {
      user_id: user.id,
      date: newDate,
      category: newCategory,
      amount: amt,
      memo: finalMemo,
    }
    const { data, error } = await supabase.from('expenses').insert(newItem).select().single()
    if (error) {
      console.error('Supabase insert error:', error)
      alert(`[DB 에러 확인용]\n메시지: ${error.message}\n상세: ${error.details}\n힌트: ${error.hint}`)
      showToastMessage('저장 중 오류가 발생했습니다.')
      setIsSubmitting(false)
      return
    }
    if (data) {
      setExpenses([...expenses, data as ExpenseItem])
      setNewAmount(''); setNewMemo('')

      // 비상금에서 쓴 지출이면 잔액에서 자동 차감
      if (newIsEmergency) {
        const currentBalance = user.user_metadata?.emergency_balance ?? 0
        const newBalance = Math.max(0, currentBalance - amt)
        await supabase.auth.updateUser({ data: { emergency_balance: newBalance } })
      }

      setNewIsEmergency(false)
      setShowForm(false)
      showToastMessage(newIsEmergency ? '🛡️ 비상금에서 차감됐어요' : '지출이 추가되었어요')
    }
    setIsSubmitting(false)
  }

  function handleEditStart(item: ExpenseItem) {
    setEditId(item.id)
    setEditDate(item.date)
    setEditCategory(item.category)
    setEditAmount(item.amount.toLocaleString('ko-KR'))
    
    const isEmergency = !!item.memo?.startsWith('[비상금]')
    setEditIsEmergency(isEmergency)
    setEditMemo(isEmergency ? (item.memo || '').replace(/^\[비상금\]\s*/, '') : (item.memo || ''))
    setShowForm(false)
  }

  async function handleEditSave() {
    const amt = parseInt(editAmount.replace(/,/g, '')) || 0
    if (amt <= 0 || !editId) return
    
    const finalMemo = editIsEmergency ? `[비상금] ${editMemo.trim()}`.trim() : editMemo.trim();
    const updates = { date: editDate, category: editCategory, amount: amt, memo: finalMemo }
    const { error } = await supabase.from('expenses').update(updates).eq('id', editId)
    
    if (!error) {
      const oldItem = expenses.find(e => e.id === editId);
      if (oldItem) {
        const oldIsEmergency = oldItem.memo?.startsWith('[비상금]');
        const oldAmt = oldIsEmergency ? oldItem.amount : 0;
        const newAmt = editIsEmergency ? amt : 0;
        const diff = newAmt - oldAmt;
        if (diff !== 0) {
          const { data: { user } } = await supabase.auth.getUser()
          if (user) {
            const currentBalance = user.user_metadata?.emergency_balance ?? 0
            const newBalance = Math.max(0, currentBalance - diff)
            await supabase.auth.updateUser({ data: { emergency_balance: newBalance } })
          }
        }
      }

      setExpenses(expenses.map(e => e.id === editId ? { ...e, ...updates } : e))
      setEditId(null)
      showToastMessage('수정되었어요')
    }
  }

  function handleDelete(id: string) {
    setDeleteTargetId(id)
    setEditId(null)
  }

  async function confirmDelete() {
    if (!deleteTargetId) return
    const { error } = await supabase.from('expenses').delete().eq('id', deleteTargetId)
    if (!error) {
      setExpenses(expenses.filter(e => e.id !== deleteTargetId))
      setDeleteTargetId(null)
      showToastMessage('삭제되었어요')
    }
  }

  function toggleWeek(week: number) {
    setOpenWeeks(prev => ({ ...prev, [week]: !prev[week] }))
  }

  // 계산
  const result = calcWeeklyExpenses(expenses, variableBudget, currentWeek)
  const pct    = calcPercent(result.totalVariableSpent, variableBudget)

  // 카테고리별 합계
  const catTotals = useMemo(() => {
    const totals: Record<string, number> = {}
    categories.forEach(c => { totals[c] = 0 })
    expenses.forEach(e => { totals[e.category] = (totals[e.category] || 0) + e.amount })
    return totals
  }, [expenses, categories])

  const totalSpent = Object.values(catTotals).reduce((a, b) => a + b, 0)

  // 도넛용 데이터 (금액 내림차순)
  const donutData = categories
    .map(c => ({ category: c, amount: catTotals[c] || 0 }))
    .filter(d => d.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  // 주차별 그룹핑
  const groupedByWeek = useMemo(() => {
    const groups: Record<number, ExpenseItem[]> = {}
    expenses.forEach(e => {
      const wk = getCurrentWeek(new Date(e.date).getDate())
      if (!groups[wk]) groups[wk] = []
      groups[wk].push(e)
    })
    return Object.keys(groups).map(Number).sort((a, b) => b - a).map(wk => {
      const items = [...groups[wk]].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      return { week: wk, items, total: items.reduce((s, e) => s + e.amount, 0) }
    })
  }, [expenses])

  const weekDates = useMemo(() => getWeekDates(year, month, currentWeek), [year, month, currentWeek])

  const datesWithExpense = useMemo(() => {
    const set = new Set<string>()
    expenses.forEach(e => set.add(e.date))
    return set
  }, [expenses])

  const calendarDates = useMemo(() => getCalendarDates(year, month), [year, month])

  return (
    <div className="flex flex-col pb-24 max-w-md mx-auto relative">
      {/* 헤더 */}
      <div className="flex items-center justify-between px-6 pt-4 mb-8 relative h-10">
        <div className="w-8"></div>
        <div className="absolute left-1/2 -translate-x-1/2">
          <div className="inline-flex bg-gray-100 rounded-full p-1 gap-1">
            <button
              onClick={() => setViewMode('monthly')}
              className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${viewMode === 'monthly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              월간
            </button>
            <button
              onClick={() => setViewMode('weekly')}
              className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${viewMode === 'weekly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              리포트
            </button>
          </div>
        </div>
        <button 
          onClick={() => navigate('/settings/categories')}
          className="p-1 text-gray-400 hover:text-gray-600 transition-colors z-10"
          aria-label="카테고리 관리"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>




      {viewMode === 'weekly' ? (
        <>
          {/* 리포트 월 선택기 */}
          <div className="px-4 mb-3">
            <div className="bg-white rounded-2xl px-5 py-4 shadow-card flex items-center justify-between">
              <button onClick={() => setReportDate(new Date(year, month - 2, 1))} className="p-1 text-gray-400 hover:bg-gray-50 rounded-full transition-colors -ml-1">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
              </button>
              <p className="text-lg font-bold text-gray-900 tracking-tight">
                {year}년 {month}월
              </p>
              <button onClick={() => setReportDate(new Date(year, month, 1))} className="p-1 text-gray-400 hover:bg-gray-50 rounded-full transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
          </div>

          {/* 카테고리별 지출 (인라인) */}
          {totalSpent > 0 && (
            <div className="px-4 mb-3">
              <div className="bg-white rounded-2xl p-4 shadow-card">
                <div className="flex justify-between items-center mb-3">
                  <p className="text-base font-semibold text-gray-900">카테고리별 지출</p>
                  <p className="text-sm font-bold text-gray-900 tabular-nums">{formatKRW(totalSpent)}</p>
                </div>

                <div className="flex h-2.5 rounded-full overflow-hidden gap-px mb-3">
                  {donutData.map(d => (
                    <div key={d.category} style={{ flex: d.amount, background: getCatColor(d.category) }} />
                  ))}
                </div>
                
                <div className="flex flex-col">
                  {donutData.map(d => {
                    const pctVal = Math.round((d.amount / totalSpent) * 100)
                    return (
                      <div key={d.category} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-b-0">
                        <div className="flex items-center gap-3">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: getCatColor(d.category) }} />
                          <span className="text-sm text-gray-800">{d.category}</span>
                          <span className="text-xs text-gray-400">{pctVal}%</span>
                        </div>
                        <span className="text-sm font-medium text-gray-900 tabular-nums">{formatKRW(d.amount)}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* 월간 캘린더 */}
          <div className="px-4 mb-3">
            <div className="bg-white rounded-2xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-4">
                <button onClick={() => setMonthlyDate(new Date(year, month - 2, 1))} className="p-1 text-gray-400 hover:bg-gray-50 rounded-full transition-colors -ml-1">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <p className="text-lg font-bold text-gray-900 tracking-tight">
                  {year}년 {month}월
                </p>
                <button onClick={() => setMonthlyDate(new Date(year, month, 1))} className="p-1 text-gray-400 hover:bg-gray-50 rounded-full transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center mb-2">
                {DAYS.map(day => (
                  <span key={day} className="text-[10px] font-medium text-gray-400">{day}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center">
                {calendarDates.map((d, i) => {
                  if (d === null) return <div key={i} className="py-2" />
                  const ds = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                  const hasExpense = datesWithExpense.has(ds)
                  const isToday = ds === toDateString(today)
                  const isSel = ds === newDate
                  return (
                    <button 
                      key={i} 
                      onClick={() => setNewDate(ds)}
                      className={`py-2 relative flex flex-col items-center justify-center rounded-lg transition-colors ${isSel ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
                    >
                      <span className={`text-sm ${isToday && !isSel ? 'text-brand font-bold' : isSel ? 'text-gray-900 font-bold' : 'text-gray-700'}`}>{d}</span>
                      <div className={`w-1 h-1 rounded-full mt-0.5 ${hasExpense ? 'bg-red-400' : 'bg-transparent'}`} />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* 하단 생활비 요약 */}
          <div className="px-4 mb-3">
            <div className="bg-white rounded-2xl px-4 py-3.5 shadow-card flex justify-between items-center text-[13px] font-medium text-gray-500">
              <span>생활비 예산 <span className="text-gray-900">{formatKRW(variableBudget)}</span></span>
              <span>사용 <span className="text-red-400">{formatKRW(result.totalVariableSpent)}</span></span>
              <span>
                {result.isOverBudget ? '초과 ' : '잔액 '}
                <span className={result.isOverBudget ? "text-red-400" : "text-blue-500"}>{formatKRW(Math.abs(result.variableRemaining))}</span>
              </span>
            </div>
          </div>
        </>
      )}

      {/* 지출 추가 버튼 / 폼 */}
      {viewMode === 'monthly' && (
      <div className="px-4 mb-4 flex flex-col gap-3">
        {!showForm ? (
          <button
            onClick={() => { setShowForm(true); setEditId(null) }}
            className="w-full py-3.5 bg-brand-light text-brand-dark text-sm font-medium rounded-xl border border-brand-light hover:opacity-80 transition-all"
          >
            + 지출 추가
          </button>
        ) : (
          <div className="bg-white border border-brand rounded-2xl p-4 shadow-sm">
            <p className="text-sm font-medium text-gray-900 mb-4">지출 추가</p>

            {/* 날짜 선택 영역 */}
            <>
              <p className="text-xs text-gray-400 mb-2">선택 날짜</p>
              <div className="mb-4 text-sm font-medium text-gray-900 bg-gray-50 rounded-xl px-3 py-3 border border-gray-100 flex items-center justify-center">
                {(() => {
                  const nd = new Date(newDate)
                  return `${nd.getFullYear()}년 ${String(nd.getMonth() + 1).padStart(2, '0')}월 ${String(nd.getDate()).padStart(2, '0')}일(${DAYS[nd.getDay()]})`
                })()}
              </div>
            </>

            {/* 카테고리 + 금액 */}
            <div className="flex gap-2 mb-3">
              <div className="flex-1">
                <label className="text-xs text-gray-400 mb-1 block">카테고리</label>
                <CategorySelect value={newCategory} onChange={setNewCategory} categories={categories} />
              </div>
              <div className="flex-[1.4]">
                <label className="text-xs text-gray-400 mb-1 block">금액</label>
                <div 
                  onClick={() => setIsNewAmountSheetOpen(true)}
                  className={`relative w-full border rounded-xl px-3 py-2.5 text-sm cursor-pointer tabular-nums flex items-center justify-between ${
                    newAmount ? 'bg-white border-brand-light0 text-gray-900' : 'bg-gray-50 border-gray-200 text-gray-400'
                  }`}
                >
                  <span>{newAmount ? `${newAmount}원` : '0원'}</span>
                  <span className="text-brand text-xs font-semibold">입력</span>
                </div>
              </div>
            </div>

            {/* 메모 */}
            <input
              type="text"
              placeholder="메모 (선택사항)"
              value={newMemo}
              onChange={e => setNewMemo(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-brand mb-3"
            />

            {/* 비상금에서 썼어요 토글 */}
            <button
              type="button"
              onClick={() => setNewIsEmergency(!newIsEmergency)}
              className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl border mb-3 transition-colors ${
                newIsEmergency
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-gray-200 bg-gray-50'
              }`}
            >
              <div className={`w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center transition-colors shrink-0 ${
                newIsEmergency ? 'bg-amber-400 border-amber-400' : 'bg-white border-gray-300'
              }`}>
                {newIsEmergency && (
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </div>
              <div className="text-left">
                <p className={`text-[13px] font-semibold ${newIsEmergency ? 'text-amber-700' : 'text-gray-600'}`}>
                  🛡️ 비상금에서 쓴 지출이에요
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">이번 달 생활비 예산에서 빠지지 않아요</p>
              </div>
            </button>

            <div className="flex gap-2">
              <button onClick={() => setShowForm(false)} className="flex-1 py-2.5 text-sm text-gray-500 rounded-xl border border-gray-200">취소</button>
              <button onClick={handleAdd} disabled={!newAmount || isSubmitting} className="flex-1 py-2.5 text-sm font-medium text-white bg-brand rounded-xl disabled:opacity-40">
                {isSubmitting ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        )}

        {/* 선택 날짜 지출 내역 리스트 */}
        {(() => {
          const selectedItems = expenses.filter(e => e.date === newDate)
          if (selectedItems.length === 0) return null

          const total = selectedItems.reduce((acc, item) => acc + item.amount, 0)
          const nd = new Date(newDate)
          const dateStr = `${nd.getMonth() + 1}월 ${nd.getDate()}일 (${DAYS[nd.getDay()]})`

          return (
            <div className="bg-white rounded-2xl overflow-hidden shadow-card animate-fade-in">
              <div className="flex justify-between items-center px-4 pt-4 pb-2">
                <span className="text-sm font-semibold text-gray-900">{dateStr}</span>
                <span className="text-sm font-semibold text-gray-900 tabular-nums">{formatKRW(total)}</span>
              </div>
              <div className="border-t border-gray-200" />
              <div className="flex flex-col px-4 pt-1 pb-3">
                {selectedItems.map(item => {
                  const isEditing = editId === item.id;
                  const itemWeek = getCurrentWeek(new Date(item.date).getDate());
                  const groupDates = getWeekDates(new Date(item.date).getFullYear(), new Date(item.date).getMonth() + 1, itemWeek);
                  
                  return (
                    <div key={item.id} className="flex flex-col">
                      <div className={`flex justify-between items-center py-2 ${isEditing ? 'bg-gray-50 border-l-2 border-brand px-2 -mx-2 mt-1' : 'border-b border-gray-50 last:border-b-0'}`}>
                        <div className="flex items-center gap-3">
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${getCatBg(item.category)}`}>
                            {item.category}
                          </span>
                          {item.memo && <span className="text-sm text-gray-700">{item.memo}</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 tabular-nums">{formatKRW(item.amount)}</span>
                          {!isEditing && (
                            <button
                              onClick={() => handleEditStart(item)}
                              className="text-xs text-brand-dark border border-brand-light px-2 py-0.5 rounded-md hover:bg-brand-light transition-colors"
                            >
                              수정
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 인라인 수정 폼 */}
                      {isEditing && (
                        <div className="bg-gray-50 border-t border-gray-100 border-l-2 border-brand px-2 -mx-2 pt-3 pb-4 mb-2">
                          {/* 날짜 선택 영역 */}
                          <>
                            <p className="text-xs text-gray-400 mb-2">선택 날짜</p>
                            <div className="mb-4 text-sm font-medium text-gray-900 bg-gray-50 rounded-xl px-3 py-3 border border-gray-100 flex items-center justify-center">
                              {(() => {
                                const nd = new Date(editDate || item.date)
                                return `${nd.getFullYear()}년 ${String(nd.getMonth() + 1).padStart(2, '0')}월 ${String(nd.getDate()).padStart(2, '0')}일(${DAYS[nd.getDay()]})`
                              })()}
                            </div>
                          </>

                          {/* 카테고리 + 금액 */}
                          <div className="flex gap-2 mb-2">
                            <div className="flex-1">
                              <CategorySelect value={editCategory} onChange={setEditCategory} categories={categories} />
                            </div>
                            <div className="flex-[1.4] relative">
                              <div 
                                onClick={() => setIsEditAmountSheetOpen(true)}
                                className={`relative w-full border rounded-xl px-3 py-2 text-sm cursor-pointer tabular-nums flex items-center justify-between ${
                                  editAmount ? 'bg-white border-brand-light0 text-gray-900' : 'bg-gray-50 border-gray-200 text-gray-400'
                                }`}
                              >
                                <span>{editAmount ? `${editAmount}원` : '0원'}</span>
                                <span className="text-brand text-xs font-semibold">입력</span>
                              </div>
                            </div>
                          </div>

                          {/* 메모 */}
                          <input
                            type="text"
                            placeholder="메모 (선택사항)"
                            value={editMemo}
                            onChange={e => setEditMemo(e.target.value)}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-brand mb-3"
                          />

                          {/* 비상금 토글 */}
                          <button
                            type="button"
                            onClick={() => setEditIsEmergency(!editIsEmergency)}
                            className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl border mb-3 transition-colors ${
                              editIsEmergency
                                ? 'border-amber-300 bg-amber-50'
                                : 'border-gray-200 bg-gray-50'
                            }`}
                          >
                            <div className={`w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center transition-colors shrink-0 ${
                              editIsEmergency ? 'bg-amber-400 border-amber-400' : 'bg-white border-gray-300'
                            }`}>
                              {editIsEmergency && (
                                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </div>
                            <div className="text-left">
                              <p className={`text-[13px] font-semibold ${editIsEmergency ? 'text-amber-700' : 'text-gray-600'}`}>
                                🛡️ 비상금에서 쓴 지출이에요
                              </p>
                              <p className="text-[11px] text-gray-400 mt-0.5">이번 달 생활비 예산에서 빠지지 않아요</p>
                            </div>
                          </button>

                          {/* 버튼 — 삭제 / 취소 / 저장 */}
                          <div className="flex gap-2">
                            <button onClick={() => handleDelete(item.id)} className="flex-1 py-2 text-sm text-red-400 border border-red-200 rounded-xl hover:bg-red-50 transition-colors">삭제</button>
                            <button onClick={() => setEditId(null)} className="flex-1 py-2 text-sm text-gray-500 border border-gray-200 rounded-xl bg-white hover:bg-gray-50 transition-colors">취소</button>
                            <button onClick={handleEditSave} className="flex-[1.5] py-2 text-sm font-medium text-white bg-brand rounded-xl hover:bg-brand-dark transition-colors">저장</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })()}
      </div>
      )}

      {/* 주차별 리스트 */}
      {viewMode === 'weekly' && (
        <div className="px-4 flex flex-col gap-3">
        {groupedByWeek.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-sm text-gray-400">아직 입력된 지출이 없어요</p>
          </div>
        ) : (
          groupedByWeek.map(group => {
            const isOpen     = openWeeks[group.week] || false
            const groupDates = getWeekDates(year, month, group.week)

            return (
              <div key={group.week} className="bg-white rounded-2xl shadow-card relative">
                <button
                  onClick={() => toggleWeek(group.week)}
                  className="w-full flex justify-between items-center px-4 py-3.5 bg-gray-50 hover:bg-gray-100 transition-colors rounded-t-2xl"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{month}월 {group.week}주차</span>
                    <span className="text-sm font-medium text-gray-600 tabular-nums">{formatKRW(group.total)}</span>
                  </div>
                  <span className="text-gray-400 text-xs">{isOpen ? '▾' : '▸'}</span>
                </button>

                {isOpen && (
                  <div>
                    {group.items.map(item => {
                      const d         = new Date(item.date)
                      const mmdd      = `${d.getMonth() + 1}/${d.getDate()}`
                      const isEditing = editId === item.id

                      return (
                        <div key={item.id}>
                          {/* 항목 행 */}
                          <div className={`flex justify-between items-center px-4 py-2.5 border-t border-gray-50 ${isEditing ? 'bg-gray-50 border-l-2 border-brand' : ''}`}>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400 w-8 tabular-nums">{mmdd}</span>
                              <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${getCatBg(item.category)}`}>
                                {item.category}
                              </span>
                              {item.memo && <span className="text-sm text-gray-700">{item.memo}</span>}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-gray-900 tabular-nums">{formatKRW(item.amount)}</span>
                              {!isEditing && (
                                <button
                                  onClick={() => handleEditStart(item)}
                                  className="text-xs text-brand-dark border border-brand-light px-2 py-0.5 rounded-md hover:bg-brand-light"
                                >
                                  수정
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 인라인 수정 폼 */}
                          {isEditing && (
                            <div className="bg-gray-50 border-t border-gray-100 border-l-2 border-brand px-4 pt-3 pb-4">
                              {/* 날짜 선택 영역 */}
                              <>
                                <p className="text-xs text-gray-400 mb-2">선택 날짜</p>
                                <div className="mb-4 text-sm font-medium text-gray-900 bg-gray-50 rounded-xl px-3 py-3 border border-gray-100 flex items-center justify-center">
                                  {(() => {
                                    const nd = new Date(editDate || item.date)
                                    return `${nd.getFullYear()}년 ${String(nd.getMonth() + 1).padStart(2, '0')}월 ${String(nd.getDate()).padStart(2, '0')}일(${DAYS[nd.getDay()]})`
                                  })()}
                                </div>
                              </>

                              {/* 카테고리 + 금액 */}
                              <div className="flex gap-2 mb-2">
                                <div className="flex-1">
                                  <CategorySelect value={editCategory} onChange={setEditCategory} categories={categories} />
                                </div>
                                <div className="flex-[1.4] relative">
                                  <div 
                                    onClick={() => setIsEditAmountSheetOpen(true)}
                                    className={`relative w-full border rounded-xl px-3 py-2 text-sm cursor-pointer tabular-nums flex items-center justify-between ${
                                      editAmount ? 'bg-white border-brand-light0 text-gray-900' : 'bg-gray-50 border-gray-200 text-gray-400'
                                    }`}
                                  >
                                    <span>{editAmount ? `${editAmount}원` : '0원'}</span>
                                    <span className="text-brand text-xs font-semibold">입력</span>
                                  </div>
                                </div>
                              </div>

                              {/* 메모 */}
                              <input
                                type="text"
                                placeholder="메모 (선택사항)"
                                value={editMemo}
                                onChange={e => setEditMemo(e.target.value)}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-brand mb-3"
                              />

                              {/* 비상금 토글 */}
                              <button
                                type="button"
                                onClick={() => setEditIsEmergency(!editIsEmergency)}
                                className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl border mb-3 transition-colors ${
                                  editIsEmergency
                                    ? 'border-amber-300 bg-amber-50'
                                    : 'border-gray-200 bg-gray-50'
                                }`}
                              >
                                <div className={`w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center transition-colors shrink-0 ${
                                  editIsEmergency ? 'bg-amber-400 border-amber-400' : 'bg-white border-gray-300'
                                }`}>
                                  {editIsEmergency && (
                                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                    </svg>
                                  )}
                                </div>
                                <div className="text-left">
                                  <p className={`text-[13px] font-semibold ${editIsEmergency ? 'text-amber-700' : 'text-gray-600'}`}>
                                    🛡️ 비상금에서 쓴 지출이에요
                                  </p>
                                  <p className="text-[11px] text-gray-400 mt-0.5">이번 달 생활비 예산에서 빠지지 않아요</p>
                                </div>
                              </button>

                              {/* 버튼 — 삭제 / 취소 / 저장 */}
                              <div className="flex gap-2">
                                <button onClick={() => handleDelete(item.id)} className="flex-1 py-2 text-sm text-red-400 border border-red-200 rounded-xl hover:bg-red-50">삭제</button>
                                <button onClick={() => setEditId(null)} className="flex-1 py-2 text-sm text-gray-500 border border-gray-200 rounded-xl bg-white">취소</button>
                                <button onClick={handleEditSave} className="flex-[1.5] py-2 text-sm font-medium text-white bg-brand rounded-xl">저장</button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })
        )}
        </div>
      )}

      {/* 삭제 확인 모달 */}
      {deleteTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setDeleteTargetId(null)}>
          <div className="bg-white rounded-2xl w-full max-w-[320px] p-6" onClick={e => e.stopPropagation()}>
            <p className="text-base font-medium text-gray-900 mb-1">지출 삭제</p>
            <p className="text-sm text-gray-500 mb-6">삭제하면 복구할 수 없어요.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteTargetId(null)} className="flex-1 py-3 bg-gray-100 text-gray-600 rounded-xl text-sm">취소</button>
              <button onClick={confirmDelete} className="flex-1 py-3 bg-red-500 text-white rounded-xl text-sm font-medium">삭제하기</button>
            </div>
          </div>
        </div>
      )}

      {/* 토스트 */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-sm px-4 py-2 rounded-xl z-50">
          {toast}
        </div>
      )}

      {/* 바텀시트 */}
      <AmountBottomSheet
        isOpen={isNewAmountSheetOpen}
        onClose={() => setIsNewAmountSheetOpen(false)}
        onConfirm={(val) => setNewAmount(val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','))}
        initialAmount={newAmount ? parseInt(newAmount.replace(/,/g, '')) : 0}
        title="금액 입력"
      />
      <AmountBottomSheet
        isOpen={isEditAmountSheetOpen}
        onClose={() => setIsEditAmountSheetOpen(false)}
        onConfirm={(val) => setEditAmount(val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','))}
        initialAmount={editAmount ? parseInt(editAmount.replace(/,/g, '')) : 0}
        title="수정할 금액 입력"
      />
    </div>
  )
}

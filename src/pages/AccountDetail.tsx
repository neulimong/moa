// ============================================================
// AccountDetail.tsx — 저축/투자/대출 상세 화면 (전체 화면)
// ============================================================

import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { formatKRW } from '../lib/calc'

function calculateProgress(startDate: string, dueDate: string | null) {
  if (!startDate) return { monthsAccumulated: 0, dDay: null }
  const start = new Date(startDate)
  if (isNaN(start.getTime())) return { monthsAccumulated: 0, dDay: null }

  const today = new Date()
  let monthsAccumulated =
    (today.getFullYear() - start.getFullYear()) * 12 +
    (today.getMonth() - start.getMonth()) + 1
  if (monthsAccumulated < 0) monthsAccumulated = 0
  let dDay: string | null = null
  if (dueDate) {
    const due = new Date(dueDate)
    if (!isNaN(due.getTime())) {
      const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
      dDay = diffDays > 0 ? `D-${diffDays}` : `D+${Math.abs(diffDays)}`
    }
  }
  return { monthsAccumulated, dDay }
}

export default function AccountDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [account, setAccount] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchAccount() {
      if (!id) return
      const { data } = await supabase.from('accounts').select('*').eq('id', id).single()
      if (data) {
        setAccount(data)
      }
      setLoading(false)
    }
    fetchAccount()
  }, [id])

  if (loading) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
    </div>
  }

  if (!account) {
    return <div className="min-h-screen bg-gray-50 p-6 flex flex-col items-center justify-center">
      <p className="text-gray-500 mb-4">계좌를 찾을 수 없습니다.</p>
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-brand text-white rounded-xl">뒤로 가기</button>
    </div>
  }

  const { monthsAccumulated } = calculateProgress(account.start_date || '', null)
  const isLoan = account.type === 'loan'
  const accumulated = isLoan ? (account.current_balance || 0) : ((account.amount || 0) * monthsAccumulated)

  // 가상의 납입/상환 기록 생성 (가입일로부터 매달 1번씩) - 저축/투자만
  const records = []
  if (!isLoan && account.start_date && monthsAccumulated > 0) {
    const start = new Date(account.start_date)
    let currentBalance = 0
    for (let i = 0; i < monthsAccumulated; i++) {
      const recordDate = new Date(start.getFullYear(), start.getMonth() + i, start.getDate() || 1)
      currentBalance += (account.amount || 0)
      records.unshift({
        date: recordDate,
        amount: account.amount || 0,
        balance: currentBalance
      })
    }
  }

  const name = account.nickname || account.bank

  return (
    <div className="min-h-screen bg-white flex flex-col max-w-md mx-auto">
      {/* 상단 컬러 섹션 */}
      <div className="bg-[#AEE4E5] pb-8 relative rounded-b-3xl">
        {/* 헤더 */}
        <header className="px-5 py-4 flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="text-gray-800 p-1" aria-label="뒤로">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">{name}</h1>
          <button onClick={() => navigate(`/savings/${account.id}/edit`)} className="text-gray-800 p-1" aria-label="설정">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </header>

        {/* 상세 정보 요약 (상단) */}
        <div className="px-6 pt-2 pb-6 flex flex-col items-center justify-center gap-1 opacity-80 text-sm text-gray-700">
          {account.bank && <span>{account.bank} {account.number ? `**** ${account.number}` : ''}</span>}
          {!isLoan && account.start_date && <span>가입일: {account.start_date}</span>}
          {!isLoan && account.due_date && <span>만기일: {account.due_date}</span>}
          {account.debit_account && <span>출금: {account.debit_account} (매월 {account.debit_day}일)</span>}
        </div>

        {/* 누적 금액 */}
        <div className="text-center mt-2 mb-8">
          <h2 className="text-4xl font-bold text-gray-900 tabular-nums">
            {formatKRW(accumulated)}
          </h2>
        </div>

        {/* 버튼 영역 */}
        <div className="flex justify-center px-6 gap-3 w-full">
          <button 
            className="flex-1 max-w-[160px] py-3.5 bg-white/40 hover:bg-white/50 text-gray-900 font-medium rounded-xl transition-colors backdrop-blur-sm"
          >
            {isLoan ? '상환 기록' : '채우기'}
          </button>
          {!isLoan && (
            <button 
              className="flex-1 max-w-[160px] py-3.5 bg-white/40 hover:bg-white/50 text-gray-900 font-medium rounded-xl transition-colors backdrop-blur-sm"
            >
              꺼내기
            </button>
          )}
        </div>
      </div>

      {/* 하단 기록 섹션 */}
      <div className="flex-1 bg-white px-5 py-6 overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span className="text-xs text-gray-500">최신순</span>
        </div>

        <div className="flex flex-col">
          {records.length > 0 ? records.map((rec, idx) => (
            <div key={idx} className="flex justify-between items-center py-4 border-b border-gray-50 last:border-b-0">
              <span className="text-sm text-gray-500">
                {String(rec.date.getMonth() + 1).padStart(2, '0')}.{String(rec.date.getDate()).padStart(2, '0')}
              </span>
              <div className="text-right">
                <p className={`text-base font-bold tabular-nums ${isLoan ? 'text-red-500' : 'text-gray-900'}`}>
                  {isLoan ? '-' : '+'}{formatKRW(rec.amount)}
                </p>
                <p className="text-xs text-gray-400 tabular-nums">
                  {formatKRW(rec.balance)}
                </p>
              </div>
            </div>
          )) : (
            <div className="py-10 text-center text-sm text-gray-400 flex flex-col items-center">
              <span className="text-2xl mb-2">📄</span>
              {isLoan ? '아직 기록된 상환 내역이 없습니다.' : '아직 납입 기록이 없습니다.'}
            </div>
          )}
        </div>
      </div>
      


    </div>
  )
}

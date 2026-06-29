// ============================================================
// SavingsInvestmentForm.tsx — 저축·대출 항목 추가 / 수정
// 수정: 상단 탭 제거 (URL/props로 타입 결정)
//       수정 모드에서 기존 데이터 초기값 세팅
//       저장 버튼 fixed 처리
// ============================================================

import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { formatKRW, formatKoreanMoney } from '../lib/calc'
import { supabase } from '../lib/supabase'

type AccountType = 'saving' | 'investment' | 'loan'

interface DepositAccount {
  id: string
  name: string
}

export default function SavingsInvestmentForm() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const today = new Date()

  const isEdit = id !== undefined

  // 타입 결정: 수정이면 해당 항목 타입, 추가면 URL 파라미터
  const defaultType: AccountType =
    searchParams.get('type') === 'loan'
      ? 'loan'
      : searchParams.get('type') === 'investment'
        ? 'investment'
        : 'saving'

  const [type, setType] = useState<AccountType>(defaultType)
  const [name, setName] = useState('')
  const [monthlyAmount, setMonthlyAmount] = useState('')
  const [currentBalance, setCurrentBalance] = useState('')
  const [debitAccountId, setDebitAccountId] = useState('')
  const [debitDay, setDebitDay] = useState('')
  const [loading, setLoading] = useState(isEdit)

  const [isAccountLinked, setIsAccountLinked] = useState(false)

  const [depositAccounts, setDepositAccounts] = useState<DepositAccount[]>([])
  const [showBalanceInfo, setShowBalanceInfo] = useState(false)

  // 수정 모드: 기존 데이터 불러와서 초기값 세팅
  useEffect(() => {
    fetchData()
  }, [isEdit, id])

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 입출금 통장 목록 불러오기
    const { data: deps } = await supabase
      .from('accounts')
      .select('id, bank, nickname')
      .eq('user_id', user.id)
      .eq('type', 'deposit')
      
    if (deps) {
      setDepositAccounts(deps.map(d => ({ id: d.id, name: d.nickname || d.bank })))
    }

    if (isEdit && id) {
      const { data: item } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', id)
        .single()
        
      if (item) {
        setType(item.type as AccountType)
        setName(item.nickname || item.bank || '')
        setMonthlyAmount(String(item.amount || ''))
        setCurrentBalance(String(item.current_balance || ''))
      }
    }
    setLoading(false)
  }

  const handleSave = async () => {
    if (!name.trim() || !monthlyAmount) { alert('필수 항목을 모두 입력해주세요.'); return }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = {
      user_id: user.id,
      type,
      bank: name,
      nickname: name,
      amount: parseInt(monthlyAmount) || null,
      current_balance: parseInt(currentBalance) || 0,
    }

    if (isEdit && id) {
      await supabase.from('accounts').update(payload).eq('id', id)
    } else {
      await supabase.from('accounts').insert(payload)
    }
    
    navigate('/savings')
  }



  const typeLabel: Record<AccountType, string> = {
    saving: '저축',
    investment: '투자',
    loan: '대출',
  }
  const nameLabel = type === 'loan' ? '대출명' : type === 'saving' ? '적금 / 예금명' : '투자 종목명'
  const amountLabel = type === 'loan' ? '월 상환액' : '월 납입액'
  const balanceLabel = type === 'loan' ? '남은 대출금' : '현재 잔액'
  const namePH = type === 'saving' ? '예: 청년적금' : type === 'investment' ? '예: 월 ETF 투자' : '예: 전세자금대출'

  if (loading) return (
    <div className="flex flex-col gap-3 px-4 pt-4 pb-24 max-w-md mx-auto">
      <div className="bg-gray-100 rounded-2xl h-48 animate-pulse" />
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-md mx-auto">

      {/* 헤더 */}
      <header className="bg-white px-5 py-4 flex items-center justify-between border-b border-gray-100">
        <button onClick={() => navigate(-1)} className="text-gray-400 p-1" aria-label="뒤로">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex items-center justify-center">
          <h1 className="text-base font-medium text-gray-900">
            {isEdit ? `${typeLabel[type]} 수정` : `${typeLabel[type]} 추가`}
          </h1>
        </div>
        <div className="w-8" />
      </header>

      {/* 스크롤 영역 */}
      <div className="flex-1 overflow-y-auto p-5 pb-28">
        <div className="space-y-6">

          {/* 항목명 */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">{nameLabel}</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={namePH}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

          {/* 월 납입액 */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 block">{amountLabel}</label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={monthlyAmount ? Number(monthlyAmount).toLocaleString() : ''}
                onChange={e => {
                  const rawValue = e.target.value.replace(/,/g, '');
                  if (!isNaN(Number(rawValue))) {
                    setMonthlyAmount(rawValue);
                  }
                }}
                placeholder="예: 300,000"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:ring-1 focus:ring-brand pr-10"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm">원</span>
            </div>
            {monthlyAmount && Number(monthlyAmount) > 0 && (
              <p className="text-xs text-brand-dark mt-1 text-right">{formatKoreanMoney(Number(monthlyAmount))}</p>
            )}
          </div>

          {/* 현재 잔액 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <label className="text-sm font-medium text-gray-700 block">{balanceLabel}</label>
              <button 
                type="button"
                onClick={() => setShowBalanceInfo(!showBalanceInfo)}
                className="w-4 h-4 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center text-[10px] font-bold hover:bg-gray-300"
              >
                i
              </button>
            </div>
            {showBalanceInfo && (
              <div className="bg-brand-light0 text-brand-dark text-xs p-3.5 rounded-xl mb-3 leading-relaxed shadow-sm">
                <span className="font-bold block mb-1">지금까지 납입한 원금을 입력해 주세요!</span>
                • 출금 통장을 연결하면 매월 출금일에 자동으로 모여요.<br/>
                • 통장을 연결하지 않아도 원할 때마다 직접 채울 수 있어요.
              </div>
            )}
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={currentBalance ? Number(currentBalance).toLocaleString() : ''}
                onChange={e => {
                  const rawValue = e.target.value.replace(/,/g, '');
                  if (!isNaN(Number(rawValue))) {
                    setCurrentBalance(rawValue);
                  }
                }}
                placeholder="예: 3,000,000"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:ring-1 focus:ring-brand pr-10"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm">원</span>
            </div>
            {currentBalance && Number(currentBalance) > 0 && (
              <p className="text-xs text-brand-dark mt-1 text-right">{formatKoreanMoney(Number(currentBalance))}</p>
            )}
          </div>




          {/* 출금 통장 연결 폼 */}
          <div className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">출금일</label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={debitDay}
                    onChange={e => setDebitDay(e.target.value)}
                    placeholder="15"
                    className="w-full bg-white border border-gray-200 rounded-xl pl-3 pr-6 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:ring-1 focus:ring-brand"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 text-sm">일</span>
                </div>
              </div>

              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-1">출금 통장</label>
                <select
                  value={debitAccountId}
                  onChange={e => {
                    if (e.target.value === 'ADD_NEW') {
                      navigate('/settings/accounts')
                    } else {
                      setDebitAccountId(e.target.value)
                    }
                  }}
                  className="w-full bg-white border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand-light0 p-3 outline-none"
                >
                  <option value="">선택</option>
                  {depositAccounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.name}</option>
                  ))}
                  <option value="ADD_NEW">+ 새 통장 추가하기</option>
                </select>
              </div>
          </div>

        </div>
      </div>

      {/* 저장 버튼 — fixed (네비게이션 바 위로 띄움) */}
      <div className="fixed bottom-[72px] left-0 right-0 max-w-md mx-auto p-5 bg-white border-t border-gray-100 z-30">
        <button
          onClick={handleSave}
          className="w-full bg-brand text-white font-medium py-3.5 rounded-xl hover:bg-brand-dark transition-colors"
        >
          {isEdit ? '수정 완료' : '저장하기'}
        </button>
      </div>

    </div>
  )
}

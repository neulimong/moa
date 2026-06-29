import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { formatKRW } from '../lib/calc'
import { BANK_LIST } from './AccountSettings'

interface LoanItem {
  id: string
  type: string
  nickname: string
  current_balance: number | ''
  amount: number | ''
  start_date: string
  bank: string
  number: string // 'is_fixed:true' 여부 저장
}

export default function LoanManagement() {
  const navigate = useNavigate()
  const [loans, setLoans] = useState<LoanItem[]>([])
  const [depositAccounts, setDepositAccounts] = useState<{id:string, name:string}[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchLoans()
  }, [])

  async function fetchLoans() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const [loanRes, depRes] = await Promise.all([
      supabase.from('accounts').select('*').eq('user_id', user.id).eq('type', 'loan').order('created_at'),
      supabase.from('accounts').select('id, bank, nickname').eq('user_id', user.id).eq('type', 'deposit')
    ])
    
    if (loanRes.data && loanRes.data.length > 0) {
      setLoans(loanRes.data.map(d => ({
        id: d.id,
        type: d.type,
        nickname: d.nickname || '',
        current_balance: d.current_balance || '',
        amount: d.amount || '',
        start_date: d.start_date || '',
        bank: d.bank || '',
        number: d.number || ''
      })))
    } else {
      setLoans([])
    }

    if (depRes.data) {
      setDepositAccounts(depRes.data.map(d => ({ id: d.id, name: d.nickname || d.bank })))
    }
    
    setLoading(false)
  }

  // Form State
  const [isBottomSheetOpen, setIsBottomSheetOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  
  const [nickname, setNickname] = useState('')
  const [currentBalance, setCurrentBalance] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [startDate, setStartDate] = useState('')
  const [bank, setBank] = useState('')
  const [isFixed, setIsFixed] = useState(true)
  
  const [isAccountLinked, setIsAccountLinked] = useState(false)
  
  const [isSaving, setIsSaving] = useState(false)

  // 새 통장 추가 바텀시트 상태
  const [isAccountSheetOpen, setIsAccountSheetOpen] = useState(false)
  const [newAccountType, setNewAccountType] = useState('deposit')
  const [newBank, setNewBank] = useState('')
  const [newNickname, setNewNickname] = useState('')
  const [isSavingAccount, setIsSavingAccount] = useState(false)
  const [isBankSelectorOpen, setIsBankSelectorOpen] = useState(false)
  const [isCustomBank, setIsCustomBank] = useState(false)

  function openAccountSheet() {
    setNewAccountType('deposit')
    setNewBank('')
    setNewNickname('')
    setIsCustomBank(false)
    setIsAccountSheetOpen(true)
  }

  function closeAccountSheet() {
    setIsAccountSheetOpen(false)
  }

  async function handleAddAccount() {
    if (!newBank.trim()) {
      alert('은행명을 입력해주세요.')
      return
    }
    
    setIsSavingAccount(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setIsSavingAccount(false)
      return
    }
    
    const payload = {
      user_id: user.id,
      type: newAccountType,
      bank: newBank.trim(),
      nickname: newNickname.trim() || null,
      amount: 0,
      current_balance: 0,
    }
    
    await supabase.from('accounts').insert(payload)
    await fetchLoans()
    setIsSavingAccount(false)
    closeAccountSheet()
    
    // 새로 추가한 통장으로 바로 선택되도록 처리
    setBank(newNickname.trim() || newBank.trim())
  }

  const isEditMode = !!editId

  function openAddSheet() {
    setEditId(null)
    setNickname('')
    setCurrentBalance('')
    setAmount('')
    setStartDate('')
    setBank('')
    setIsAccountLinked(true)
    setIsFixed(true)
    setIsBottomSheetOpen(true)
  }

  function openEditSheet(acc: LoanItem) {
    setEditId(acc.id)
    setNickname(acc.nickname)
    setCurrentBalance(acc.current_balance ? acc.current_balance.toString() : '')
    setAmount(acc.amount ? acc.amount.toString() : '')
    setStartDate(acc.start_date ? new Date(acc.start_date).getDate().toString() : '')
    setBank(acc.bank)
    setIsAccountLinked(!!acc.bank)
    setIsFixed(acc.number === 'is_fixed:true')
    setIsBottomSheetOpen(true)
  }

  function closeSheet() {
    setIsBottomSheetOpen(false)
  }

  async function handleSave() {
    if (!nickname.trim()) {
      alert('대출 이름을 입력해주세요.')
      return
    }

    setIsSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setIsSaving(false)
      return
    }

    // 상환일(start_date) 처리 (일자만 받아서 임의의 년/월로 세팅. 여기서는 현재 년/월을 기준)
    const today = new Date()
    let finalStartDate = null
    if (startDate) {
      const day = parseInt(startDate)
      if (!isNaN(day) && day >= 1 && day <= 31) {
        finalStartDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      }
    }

    const payload = {
      user_id: user.id,
      type: 'loan',
      nickname: nickname.trim(),
      current_balance: currentBalance ? parseInt(currentBalance.replace(/,/g, '')) : null,
      amount: amount ? parseInt(amount.replace(/,/g, '')) : null,
      start_date: finalStartDate,
      bank: bank.trim(),
      number: isFixed ? 'is_fixed:true' : '',
      color: 'bg-indigo-200' // 대출 컬러 기본값
    }

    if (isEditMode) {
      await supabase.from('accounts').update(payload).eq('id', editId)
    } else {
      await supabase.from('accounts').insert(payload)
    }
    
    await fetchLoans()
    setIsSaving(false)
    closeSheet()
  }

  async function handleDelete() {
    if (!window.confirm('이 대출 항목을 삭제할까요?')) return
    setIsSaving(true)
    await supabase.from('accounts').delete().eq('id', editId)
    await fetchLoans()
    setIsSaving(false)
    closeSheet()
  }

  function handleNumberInput(val: string, setter: (s: string) => void) {
    const num = val.replace(/[^0-9]/g, '')
    if (num) {
      setter(parseInt(num).toLocaleString())
    } else {
      setter('')
    }
  }

  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto bg-gray-50 relative">
      {/* Header */}
      <div className="bg-white px-4 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="text-gray-600 p-1 -ml-1">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">대출 관리</h1>
        </div>
        <button 
          onClick={openAddSheet} 
          className="text-sm font-semibold text-brand-dark bg-brand-light px-3 py-1.5 rounded-lg hover:bg-brand transition-colors hover:text-white"
        >
          + 대출 추가
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 pb-20">
        {loading ? (
          <div className="flex justify-center pt-10"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin"></div></div>
        ) : (
          <div className="flex flex-col gap-4">
            {loans.length > 0 ? (
              loans.map(loan => {
                const dayStr = loan.start_date ? new Date(loan.start_date).getDate() + '일' : '-'
                const isFixedLabel = loan.number === 'is_fixed:true'
                
                return (
                  <div key={loan.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="p-5">
                      <div className="flex justify-between items-start mb-4">
                        <h2 className="text-lg font-bold text-gray-900">{loan.nickname}</h2>
                        <button 
                          onClick={() => openEditSheet(loan)}
                          className="text-xs font-medium text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg hover:bg-gray-200 transition-colors"
                        >
                          수정
                        </button>
                      </div>
                      
                      <div className="flex flex-col gap-3">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-gray-500">남은 금액</span>
                          <span className="font-semibold text-gray-900">{formatKRW(loan.current_balance as number)}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-gray-500">매월 상환금</span>
                          <span className="font-semibold text-brand-dark">{formatKRW(loan.amount as number)}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-gray-500">출금통장 / 상환일</span>
                          <span className="text-gray-900">{loan.bank || '미지정'} / 매월 {dayStr}</span>
                        </div>
                      </div>
                    </div>
                    
                    {/* 고정지출 뱃지 영역 */}
                    <div className="bg-gray-50 px-5 py-3 border-t border-gray-100 flex items-center justify-between">
                      <span className="text-xs font-medium text-gray-500">고정지출 연동</span>
                      {isFixedLabel ? (
                        <span className="text-xs font-bold text-teal-600 bg-teal-50 px-2 py-1 rounded-full flex items-center gap-1">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                          포함됨
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-gray-400 bg-gray-200 px-2 py-1 rounded-full">미포함</span>
                      )}
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="bg-white rounded-2xl py-12 flex flex-col items-center justify-center gap-3 border border-gray-100 shadow-sm mt-4">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-2">
                  <span className="text-2xl">🏦</span>
                </div>
                <p className="text-gray-500 font-medium">등록된 대출이 없습니다</p>
                <p className="text-sm text-gray-400 text-center px-8">대출을 등록하고 매월 상환액을<br/>고정지출에서 관리해보세요.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Sheet Overlay */}
      {isBottomSheetOpen && (
        <div className="fixed inset-0 z-50 flex justify-center items-end bg-black/40 backdrop-blur-sm animate-fade-in">
          <div
            className="w-full max-w-md bg-white rounded-t-3xl shadow-xl flex flex-col max-h-[90vh] animate-slide-up"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-12 h-1.5 bg-gray-200 rounded-full"></div>
            </div>

            <div className="px-5 pb-3 flex justify-between items-center border-b border-gray-100 mt-1">
              <h2 className="text-lg font-bold text-gray-900">
                {isEditMode ? '대출 정보 수정' : '새 대출 추가'}
              </h2>
              <button onClick={closeSheet} className="text-gray-400 p-1 -mr-1">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 flex flex-col gap-5">
              
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-gray-700">대출 이름 <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  placeholder="예: 신용대출, 전세자금대출"
                  value={nickname}
                  onChange={e => setNickname(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3.5 text-sm outline-none focus:border-brand focus:bg-white transition-colors"
                />
              </div>

              <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="text-sm font-semibold text-gray-700">현재 남은 금액 <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="5,000,000"
                      value={currentBalance}
                      onChange={e => handleNumberInput(e.target.value, setCurrentBalance)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-4 pr-8 py-3.5 text-sm outline-none focus:border-brand focus:bg-white transition-colors font-medium tabular-nums"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm">원</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="text-sm font-semibold text-brand">매월 상환금 <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="150,000"
                      value={amount}
                      onChange={e => handleNumberInput(e.target.value, setAmount)}
                      className="w-full bg-brand-light border border-brand-light0 rounded-xl pl-4 pr-8 py-3.5 text-sm outline-none focus:ring-1 focus:ring-brand text-brand-dark transition-colors font-bold tabular-nums placeholder:text-teal-600/40"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-brand-dark/70 text-sm">원</span>
                  </div>
                </div>
              </div>

              {/* 출금 통장 연결 폼 */}
              <div>
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 flex gap-2">
                     <div className="flex-[4]">
                       <label className="text-xs font-medium text-gray-600 block mb-1.5">출금 통장</label>
                       <div className="relative">
                         <select
                           value={bank}
                           onChange={e => setBank(e.target.value)}
                           className="w-full bg-white border border-gray-200 rounded-xl pl-3 pr-8 py-2.5 text-sm text-gray-900 outline-none focus:ring-1 focus:ring-brand appearance-none"
                         >
                           <option value="">선택</option>
                           {depositAccounts.map(acc => (
                             <option key={acc.id} value={acc.name}>{acc.name}</option>
                           ))}
                         </select>
                         <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                         </div>
                       </div>
                     </div>
                     
                     <div className="flex-[3]">
                       <label className="text-xs font-medium text-gray-600 block mb-1.5">출금일</label>
                       <div className="relative">
                         <select
                           value={startDate}
                           onChange={e => setStartDate(e.target.value)}
                           className="w-full bg-white border border-gray-200 rounded-xl pl-3 pr-8 py-2.5 text-sm text-gray-900 outline-none focus:ring-1 focus:ring-brand appearance-none"
                         >
                           <option value="">일</option>
                           {Array.from({length: 31}, (_, i) => (
                             <option key={i+1} value={i+1}>{i+1}일</option>
                           ))}
                         </select>
                         <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                         </div>
                       </div>
                     </div>

                     <div className="flex items-end">
                       <button 
                         onClick={(e) => { e.preventDefault(); openAccountSheet() }}
                         className="h-[42px] px-3 text-sm font-medium text-brand-dark bg-brand-light rounded-xl hover:bg-teal-100 border border-brand-light0 whitespace-nowrap"
                       >
                         추가 +
                       </button>
                     </div>
                  </div>
              </div>

              <div className="mt-2 bg-gray-50 border border-gray-100 rounded-xl p-4 cursor-pointer" onClick={() => setIsFixed(!isFixed)}>
                <label className="flex items-center gap-3 cursor-pointer">
                  <div className={`w-6 h-6 rounded flex items-center justify-center border transition-colors ${isFixed ? 'bg-brand border-brand' : 'bg-white border-gray-300'}`}>
                    {isFixed && (
                      <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-gray-900">월 상환금을 고정지출에 포함하기</p>
                    <p className="text-xs text-gray-500 mt-0.5">내 재정 구조 &gt; 고정지출 항목에 자동으로 표시됩니다</p>
                  </div>
                </label>
              </div>

              <div className="pt-2 pb-6 flex flex-col gap-3 mt-4">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="w-full py-4 bg-brand hover:bg-brand-dark text-white rounded-xl font-bold text-base transition-colors shadow-md"
                >
                  {isSaving ? '저장 중...' : '저장하기'}
                </button>

                {isEditMode && (
                  <button
                    onClick={handleDelete}
                    disabled={isSaving}
                    className="w-full py-3.5 text-gray-500 font-medium text-sm hover:bg-red-50 hover:text-red-500 rounded-xl transition-colors border border-transparent hover:border-red-100"
                  >
                    이 대출 삭제하기
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* 바텀시트 모달 (통장 추가) */}
      {isAccountSheetOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/40 z-[80] transition-opacity animate-fade-in" 
            onClick={closeAccountSheet} 
          />
          <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-3xl z-[90] p-5 transform transition-transform duration-300 animate-slide-up max-h-[90vh] overflow-y-auto pb-safe">
            <div className="w-12 h-1.5 bg-gray-200 rounded-full mx-auto mb-4" />
            
            <div className="flex justify-between items-center mb-6 px-2">
              <h3 className="text-lg font-bold text-gray-900">새 통장 연결하기</h3>
              <button onClick={closeAccountSheet} className="text-gray-400 p-1 -mr-1 hover:text-gray-600">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-4 mb-8 px-2">
              <div className="flex gap-2">
                <div className="w-1/3">
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">통장 종류</label>
                  <select
                    value={newAccountType}
                    onChange={e => setNewAccountType(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand transition-colors block p-3.5 outline-none"
                  >
                    <option value="deposit">수입</option>
                    <option value="saving">생활비</option>
                    <option value="investment">비상금</option>
                    <option value="loan">저축</option>
                    <option value="etc">기타</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">은행명 <span className="text-red-500">*</span></label>
                  {!isCustomBank ? (
                    <button
                      type="button"
                      onClick={() => setIsBankSelectorOpen(true)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3.5 text-left outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all text-gray-900 flex justify-between items-center"
                    >
                      {newBank ? (
                        <div className="flex items-center gap-2">
                          {(() => {
                            const bInfo = BANK_LIST.find(b => b.name === newBank)
                            if (bInfo && bInfo.icon) {
                              return <img src={`https://static.toss.im/icons/png/4x/icon-bank-${bInfo.icon}.png`} alt="" className="w-5 h-5 rounded-full object-contain bg-white shadow-sm" />
                            }
                            return null
                          })()}
                          <span className="text-sm font-medium">{newBank}</span>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">예: 신한은행</span>
                      )}
                      <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="은행 이름을 입력하세요"
                        value={newBank}
                        onChange={e => setNewBank(e.target.value)}
                        className="flex-1 bg-white border border-gray-200 rounded-xl p-3.5 text-sm text-gray-900 outline-none focus:border-brand transition-all"
                        autoFocus
                      />
                      <button 
                        onClick={() => {
                          setIsCustomBank(false)
                          setNewBank('')
                        }} 
                        className="px-3 py-3.5 text-sm font-medium text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200"
                      >
                        취소
                      </button>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex flex-col gap-1.5 mt-1">
                <label className="block text-sm font-semibold text-gray-700">별명 (선택)</label>
                <input 
                  type="text" 
                  value={newNickname}
                  onChange={(e) => setNewNickname(e.target.value)}
                  placeholder="예: 생활비" 
                  className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand focus:bg-white transition-colors block p-3.5 outline-none"
                />
              </div>

              <div className="pt-6 flex flex-col gap-3">
                <button
                  onClick={handleAddAccount}
                  disabled={isSavingAccount || !newBank.trim()}
                  className="w-full py-4 bg-brand hover:bg-brand-dark text-white rounded-xl font-bold text-base transition-colors disabled:opacity-50 shadow-md"
                >
                  {isSavingAccount ? '추가 중...' : '이 통장 추가하기'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 은행 선택기 (통장 추가 내부 모달) */}
      {isBankSelectorOpen && (
        <div className="fixed inset-0 bg-white z-[100] flex flex-col animate-slide-up max-w-md mx-auto">
          <div className="px-4 py-4 flex items-center border-b border-gray-100">
            <button onClick={() => setIsBankSelectorOpen(false)} className="text-gray-600 p-1 -ml-1">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h3 className="text-lg font-bold text-gray-900 ml-2">은행 선택</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto p-5 pb-safe">
            <div className="grid grid-cols-3 gap-3">
              {BANK_LIST.map(b => (
                <button
                  key={b.name}
                  onClick={() => {
                    setNewBank(b.name)
                    setIsCustomBank(false)
                    setIsBankSelectorOpen(false)
                  }}
                  className="flex flex-col items-center justify-center p-3 rounded-2xl border border-gray-100 hover:border-brand hover:bg-brand-light0 transition-all gap-2"
                >
                  <img src={`https://static.toss.im/icons/png/4x/icon-bank-${b.icon}.png`} alt="" className="w-10 h-10 object-contain drop-shadow-sm" />
                  <span className="text-xs font-medium text-gray-700">{b.name}</span>
                </button>
              ))}
              
              <button
                onClick={() => {
                  setNewBank('')
                  setIsCustomBank(true)
                  setIsBankSelectorOpen(false)
                }}
                className="flex flex-col items-center justify-center p-3 rounded-2xl border border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-all gap-2"
              >
                <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                  <span className="text-gray-400 text-lg">+</span>
                </div>
                <span className="text-xs font-medium text-gray-500">직접 입력</span>
              </button>
            </div>
          </div>
        </div>
      )}
      
      <style>{`
        @keyframes slide-up {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-slide-up { animation: slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
        .animate-fade-in { animation: fade-in 0.2s ease-out; }
      `}</style>
    </div>
  )
}

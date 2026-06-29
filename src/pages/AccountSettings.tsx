import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { type AccountType } from '../lib/calc'

// ─────────────────────────────────────────────
// Type
// ─────────────────────────────────────────────

interface AccountItem {
  id: string
  type: AccountType
  bank: string
  number: string
  nickname: string
  color?: string
  start_date?: string
  due_date?: string | null
  current_balance?: number | ''
  amount?: number | ''
}

const PASTEL_COLORS = [
  'bg-red-200',
  'bg-orange-200',
  'bg-yellow-200',
  'bg-lime-200',
  'bg-teal-200',
  'bg-sky-200',
  'bg-blue-200',
  'bg-indigo-200',
  'bg-purple-200',
  'bg-fuchsia-200'
]

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  income: '수입',
  expense: '생활비',
  emergency: '비상금',
  saving: '예적금(구버전)',
  investment: '저축',
  loan: '대출(구버전)',
  etc: '기타',
  deposit: '입출금(구버전)'
}

const ACCOUNT_GROUPS = [
  { id: 'income', title: '수입 통장', types: ['income', 'deposit'] },
  { id: 'expense', title: '생활비 통장', types: ['expense'] },
  { id: 'emergency', title: '비상금 통장', types: ['emergency'] },
  { id: 'saving_investment', title: '저축', types: ['saving', 'investment', 'loan'] },
  { id: 'etc', title: '기타 통장', types: ['etc'] },
]

export const BANK_LIST = [
  // 주요 은행
  { name: '신한은행', icon: 'shinhan', short: '신한', color: 'bg-blue-600', text: 'text-white' },
  { name: '국민은행', icon: 'kb', short: '국민', color: 'bg-yellow-500', text: 'text-gray-900' },
  { name: '농협은행', icon: 'nh', short: '농협', color: 'bg-green-600', text: 'text-white' },
  { name: '우리은행', icon: 'woori', short: '우리', color: 'bg-blue-500', text: 'text-white' },
  { name: '하나은행', icon: 'hana', short: '하나', color: 'bg-teal-600', text: 'text-white' },
  { name: '기업은행', icon: 'ibk', short: '기업', color: 'bg-blue-700', text: 'text-white' },
  
  // 인터넷 뱅크
  { name: '카카오뱅크', icon: 'kakao', short: '카카오', color: 'bg-yellow-400', text: 'text-gray-900' },
  { name: '토스뱅크', icon: 'toss', short: '토스', color: 'bg-blue-500', text: 'text-white' },
  { name: '케이뱅크', icon: 'kbank', short: '케이', color: 'bg-slate-800', text: 'text-white' },
  
  // 특수/지방/기타 은행
  { name: '새마을금고', icon: 'mg', short: '새마을', color: 'bg-green-500', text: 'text-white' },
  { name: '우체국', icon: 'postoffice', short: '우체국', color: 'bg-red-500', text: 'text-white' },
  { name: '수협은행', icon: 'sh', short: '수협', color: 'bg-blue-600', text: 'text-white' },
  { name: '신협', icon: 'cu', short: '신협', color: 'bg-blue-800', text: 'text-white' },
  { name: 'SC제일은행', icon: 'sc', short: 'SC', color: 'bg-green-600', text: 'text-white' },
  { name: '씨티은행', icon: 'citi', short: '씨티', color: 'bg-blue-500', text: 'text-white' },
  { name: '산업은행', icon: 'kdb', short: '산업', color: 'bg-blue-600', text: 'text-white' },
  
  // 증권사
  { name: '삼성증권', icon: 'samsung', short: '삼성', color: 'bg-blue-700', text: 'text-white' },
  { name: '미래에셋증권', icon: 'miraeasset', short: '미래', color: 'bg-orange-500', text: 'text-white' },
  { name: '토스증권', icon: 'toss', short: '토증', color: 'bg-blue-500', text: 'text-white' },

  { name: '직접입력', icon: '', short: '기타', color: 'bg-gray-200', text: 'text-gray-700' }
]

export default function AccountSettings() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState<AccountItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAccounts()
  }, [])

  async function fetchAccounts() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase.from('accounts').select('*').eq('user_id', user.id).order('created_at')
    
    if (data && data.length > 0) {
      setAccounts(data.map(d => ({
        id: d.id,
        type: d.type as AccountType,
        bank: d.bank,
        number: d.number || '',
        nickname: d.nickname || '',
        color: d.color,
        start_date: d.start_date || '',
        due_date: d.due_date,
        current_balance: d.current_balance || '',
        amount: d.amount || ''
      })))
    } else {
      setAccounts([])
    }
    setLoading(false)
  }

  // Form State
  const [isBottomSheetOpen, setIsBottomSheetOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [type, setType] = useState<AccountType>('income')
  const [bank, setBank] = useState('')
  const [nickname, setNickname] = useState('')
  const [color, setColor] = useState('bg-red-200')
  const [startDate, setStartDate] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [amount, setAmount] = useState<number | ''>('')
  const [currentBalance, setCurrentBalance] = useState<number | ''>('')
  const [isSaving, setIsSaving] = useState(false)
  const [isBankSelectorOpen, setIsBankSelectorOpen] = useState(false)
  const [isCustomBank, setIsCustomBank] = useState(false)

  const isEditMode = !!editId


  // Handlers
  function openAddSheet() {
    setEditId(null)
    setType('income')
    setBank('')
    setIsCustomBank(false)
    setNickname('')
    setColor('bg-red-200')
    setStartDate('')
    setDueDate('')
    setAmount('')
    setCurrentBalance('')
    setIsBottomSheetOpen(true)
  }

  function openEditSheet(acc: AccountItem) {
    setEditId(acc.id)
    setType(acc.type)
    setBank(acc.bank)
    setIsCustomBank(!BANK_LIST.some(b => b.name === acc.bank) && acc.bank !== '')
    setNickname(acc.nickname)
    setColor(acc.color || TYPE_STYLES[acc.type] || 'bg-gray-200')
    setStartDate(acc.start_date || '')
    setDueDate(acc.due_date || '')
    setAmount(acc.amount || '')
    setCurrentBalance(acc.current_balance || '')
    setIsBottomSheetOpen(true)
  }

  function closeSheet() {
    setIsBottomSheetOpen(false)
  }

  async function handleSave() {
    if (!nickname.trim()) {
      alert('별명은 필수입니다.')
      return
    }
    if (!bank.trim()) {
      alert('금융기관은 필수입니다.')
      return
    }

    let finalNickname = nickname.trim()

    const bInfo = BANK_LIST.find(b => b.name === bank)
    const shortBank = bInfo ? bInfo.short : bank.replace('은행', '')
    
    // 기존에 붙어있던 은행 이름이 있다면 제거 (중복 방지)
    let cleanNickname = finalNickname
    BANK_LIST.forEach(b => {
      const suffix = ` (${b.short})`
      if (cleanNickname.endsWith(suffix)) {
        cleanNickname = cleanNickname.slice(0, -suffix.length)
      }
    })
    
    finalNickname = `${cleanNickname} (${shortBank})`

    setIsSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setIsSaving(false)
      return
    }

    const payload = {
      user_id: user.id,
      type,
      bank: bank.trim(),
      nickname: finalNickname,
      color,
      start_date: startDate || null,
      due_date: dueDate || null,
      amount: amount === '' ? null : amount,
      current_balance: currentBalance === '' ? null : currentBalance
    }

    if (isEditMode) {
      await supabase.from('accounts').update(payload).eq('id', editId)
    } else {
      await supabase.from('accounts').insert(payload)
    }
    
    await fetchAccounts()
    setIsSaving(false)
    closeSheet()
  }

  async function handleDelete() {
    if (!window.confirm('이 통장 등록을 삭제할까요?')) return
    setIsSaving(true)
    await supabase.from('accounts').delete().eq('id', editId)
    await fetchAccounts()
    setIsSaving(false)
    closeSheet()
  }

  const TYPE_STYLES: Record<string, string> = {
    income: 'bg-red-200',
    expense: 'bg-orange-200',
    emergency: 'bg-yellow-200',
    deposit: 'bg-red-200',
    saving: 'bg-lime-200',
    investment: 'bg-blue-200',
    loan: 'bg-indigo-200',
    etc: 'bg-teal-200'
  }

  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto bg-white relative">
      {/* Header */}
      <div className="bg-white px-4 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="text-gray-600 p-1">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">이체 플랜</h1>
        </div>
        <button 
          onClick={openAddSheet} 
          className="text-sm font-semibold text-brand-dark bg-brand-light px-3 py-1.5 rounded-lg hover:bg-teal-100 transition-colors"
        >
          + 추가
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-2 pb-10">
        {loading ? (
          <div className="flex justify-center pt-10"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin"></div></div>
        ) : (
          <div className="flex flex-col gap-6 pb-4">
            <div className="flex flex-col gap-2">
              <div className="bg-white flex flex-col rounded-t-none rounded-b-2xl shadow-sm border border-gray-200 border-t-[3px] border-t-gray-300 overflow-hidden">
                {accounts.length > 0 ? (
                  accounts.map((acc, index) => (
                    <div 
                      key={acc.id}
                      onClick={() => openEditSheet(acc)}
                      className={`px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors ${
                        index !== accounts.length - 1 ? 'border-b border-gray-100' : ''
                      }`}
                    >
                      <span className="text-sm font-semibold text-gray-900">{acc.nickname || '내 통장'}</span>
                      
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center gap-1">
                          {(() => {
                            const bInfo = BANK_LIST.find(b => b.name === acc.bank)
                            if (bInfo && bInfo.icon) {
                              return (
                                <div className="w-3.5 h-3.5 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0 border border-gray-100 bg-white">
                                  <img src={`https://static.toss.im/icons/png/4x/icon-bank-${bInfo.icon}.png`} alt="" className="w-full h-full object-contain" />
                                </div>
                              )
                            }
                            return null
                          })()}
                          <span className="text-xs font-medium text-gray-500">
                            {(() => {
                              const bInfo = BANK_LIST.find(b => b.name === acc.bank)
                              return bInfo ? bInfo.short : (acc.bank || '금융기관 연결 필요')
                            })()}
                          </span>
                        </div>
                        
                        {acc.current_balance ? (
                          <span className="text-[15px] font-bold text-gray-900 ml-1">{acc.current_balance.toLocaleString()}원</span>
                        ) : null}
                        <svg className="w-4 h-4 text-gray-400 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                      </div>
                    </div>
                  ))
                ) : (
                  <button
                    onClick={() => {
                      openAddSheet()
                      setType('deposit')
                    }}
                    className="w-full py-6 flex flex-col items-center justify-center gap-2 hover:bg-gray-50 transition-colors"
                  >
                    <span className="text-sm text-gray-400 font-medium">아직 등록된 목록이 없어요</span>
                    <span className="text-sm text-brand font-semibold px-3 py-1 bg-white rounded-lg border border-gray-200 shadow-sm">+ 등록하기</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sheet Overlay */}
      {isBottomSheetOpen && (
        <div className="fixed inset-0 z-50 flex justify-center items-end bg-black/30 backdrop-blur-sm animate-fade-in">
          <div
            className="w-full max-w-md bg-white rounded-t-3xl shadow-xl flex flex-col max-h-[90vh] animate-slide-up"
            style={{ animation: 'slide-up 0.3s ease-out' }}
          >
            {/* Handle for drag (visual only) */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-12 h-1.5 bg-gray-200 rounded-full"></div>
            </div>

            <div className="px-5 pb-4 flex justify-between items-center border-b border-gray-100 mt-2">
              <h2 className="text-lg font-semibold text-gray-900">
                {isEditMode ? '통장 수정' : '통장 추가'}
              </h2>
              <button onClick={closeSheet} className="text-gray-400 p-1">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 flex flex-col gap-6">

              {/* Category Segment */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">통장/카드</label>
                <div className="flex p-1 bg-gray-100 rounded-xl gap-1">
                  <button
                    onClick={() => setType('deposit')}
                    className={`flex-1 py-2 text-[13px] font-medium rounded-lg transition-colors ${
                      type === 'deposit'
                        ? 'bg-white text-brand shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    통장
                  </button>
                  <button
                    onClick={() => setType('etc')}
                    className={`flex-1 py-2 text-[13px] font-medium rounded-lg transition-colors ${
                      type === 'etc'
                        ? 'bg-white text-brand shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    카드
                  </button>
                </div>
              </div>

              {/* Nickname Input & Asset Type */}
              <div className="flex gap-4">
                <div className="flex flex-col gap-2 flex-1">
                  <label className="text-sm font-medium text-gray-700 flex items-center">
                    별명
                  </label>
                  <input
                    type="text"
                    placeholder="예: 내 주거래 월급통장, 커플 데이트 통장"
                    value={nickname}
                    onChange={e => setNickname(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white transition-colors"
                  />
                </div>
                
                {(type === 'saving' || type === 'investment' || type === 'loan') && (
                  <div className="flex flex-col gap-2 w-[120px]">
                    <label className="text-sm font-medium text-gray-700">자산 종류</label>
                    <div className="flex bg-gray-100 rounded-xl p-1 h-[46px]">
                      <button
                        onClick={() => setType('saving')}
                        className={`flex-1 text-sm font-medium rounded-lg transition-colors ${type === 'saving' ? 'bg-brand text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                      >
                        저축
                      </button>
                      <button
                        onClick={() => setType('investment')}
                        className={`flex-1 text-sm font-medium rounded-lg transition-colors ${type === 'investment' ? 'bg-brand text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                      >
                        투자
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bank Input */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700">금융기관</label>
                {!isCustomBank ? (
                  <button
                    type="button"
                    onClick={() => setIsBankSelectorOpen(true)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-left outline-none focus:border-brand focus:bg-white transition-colors text-gray-900 flex justify-between items-center"
                  >
                    {bank ? (
                      <div className="flex items-center gap-2">
                        {(() => {
                          const bInfo = BANK_LIST.find(b => b.name === bank)
                          if (bInfo && bInfo.icon) {
                            return <img src={`https://static.toss.im/icons/png/4x/icon-bank-${bInfo.icon}.png`} alt="" className="w-5 h-5 rounded-full object-contain bg-white shadow-sm" />
                          }
                          return null
                        })()}
                        <span>{(() => {
                          const bInfo = BANK_LIST.find(b => b.name === bank)
                          return bInfo ? bInfo.short : bank
                        })()}</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">금융기관을 선택하세요</span>
                    )}
                    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="금융기관 이름을 입력하세요"
                      value={bank}
                      onChange={e => setBank(e.target.value)}
                      className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:bg-white transition-colors"
                      autoFocus
                    />
                    <button 
                      onClick={() => {
                        setIsCustomBank(false)
                        setBank('')
                      }} 
                      className="px-3 py-3 text-sm font-medium text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200"
                    >
                      취소
                    </button>
                  </div>
                )}
              </div>

              {/* Color Palette removed as it's no longer used */}



              <div className="pt-4 flex flex-col gap-3">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="w-full py-3.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-medium text-base transition-colors"
                >
                  {isSaving ? '저장 중...' : (isEditMode ? '변경사항 저장' : '추가하기')}
                </button>

                {isEditMode && (
                  <button
                    onClick={handleDelete}
                    disabled={isSaving}
                    className="w-full py-3 text-red-500 font-medium text-sm hover:bg-red-50 rounded-xl transition-colors"
                  >
                    이 통장 등록 삭제하기
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bank Selector Modal */}
      {isBankSelectorOpen && (
        <div className="fixed inset-0 z-[60] flex justify-center items-end bg-black/40 backdrop-blur-sm animate-fade-in">
          <div
            className="w-full max-w-md bg-white rounded-t-3xl shadow-xl flex flex-col h-[50vh] animate-slide-up"
            style={{ animation: 'slide-up 0.3s ease-out' }}
          >
            <div className="px-5 py-4 flex justify-between items-center border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900">금융기관 선택</h2>
              <button onClick={() => setIsBankSelectorOpen(false)} className="text-gray-400 p-1">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-6">
              <div className="grid grid-cols-2 gap-x-4 gap-y-6">
                {BANK_LIST.map(b => (
                  <button
                    key={b.name}
                    onClick={() => {
                      if (b.name === '직접입력') {
                        setIsCustomBank(true)
                        setBank('')
                      } else {
                        setBank(b.name)
                      }
                      setIsBankSelectorOpen(false)
                    }}
                    className="flex items-center gap-3 text-left group"
                  >
                    <div className={`w-8 h-8 rounded-full ${b.icon ? 'bg-white' : b.color} flex items-center justify-center shadow-sm overflow-hidden border border-gray-100 group-hover:scale-105 transition-transform`}>
                      {b.icon ? (
                        <img 
                          src={`https://static.toss.im/icons/png/4x/icon-bank-${b.icon}.png`} 
                          alt={b.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className={`text-[10px] font-bold ${b.text}`}>{b.short}</span>
                      )}
                    </div>
                    <span className="text-sm font-medium text-gray-700">{b.short}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline styles for basic animations if not handled by tailwind config */}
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

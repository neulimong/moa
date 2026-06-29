import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatKRW } from '../lib/calc'
import { supabase } from '../lib/supabase'
import AmountBottomSheet from '../components/ui/AmountBottomSheet'
import { DayPickerBottomSheet } from '../components/ui/DateBottomSheet'

type ItemInput = { id: string, name: string, amount: number | '', transferDate?: number | null }
type IrregularIncome = { amount: number | '' }

export default function Onboarding() {
  const navigate = useNavigate()
  // Step 0: 닉네임, 1: 수입, 2: 저축, 3: 목표 저축률
  const [step, setStep] = useState(0)

  // Step 1 탭: 'regular' | 'irregular'
  const [incomeTab, setIncomeTab] = useState<'regular' | 'irregular'>('regular')

  // Form State
  const [nickname, setNickname] = useState('')
  const [incomes, setIncomes] = useState<ItemInput[]>([{ id: '1', name: '', amount: '', transferDate: null }])
  const [irregularIncome, setIrregularIncome] = useState<IrregularIncome>({ amount: '' })
  const [savings, setSavings] = useState<ItemInput[]>([{ id: '1', name: '', amount: '', transferDate: null }])
  
  // Step 3
  const [targetRate, setTargetRate] = useState<number | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Amount BottomSheet State
  const [bsType, setBsType] = useState<'none' | 'income' | 'saving' | 'irregular'>('none')
  const [bsTargetId, setBsTargetId] = useState<string | null>(null)

  // Day BottomSheet State
  const [dayBsType, setDayBsType] = useState<'none' | 'income' | 'saving'>('none')
  const [dayBsTargetId, setDayBsTargetId] = useState<string | null>(null)

  const handleNext = () => setStep(prev => prev + 1)
  const handlePrev = () => setStep(prev => Math.max(0, prev - 1))

  const addIncome = () => setIncomes([...incomes, { id: Date.now().toString(), name: '', amount: '', transferDate: null }])
  const addSaving = () => setSavings([...savings, { id: Date.now().toString(), name: '', amount: '', transferDate: null }])

  const updateIncome = (id: string, field: keyof ItemInput, value: any) => {
    setIncomes(incomes.map(i => i.id === id ? { ...i, [field]: value } : i))
  }
  const updateSaving = (id: string, field: keyof ItemInput, value: any) => {
    setSavings(savings.map(i => i.id === id ? { ...i, [field]: value } : i))
  }

  const removeIncome = (id: string) => setIncomes(incomes.filter(i => i.id !== id))
  const removeSaving = (id: string) => setSavings(savings.filter(i => i.id !== id))

  const openAmountSheet = (type: 'income' | 'saving' | 'irregular', id?: string) => {
    setBsType(type)
    setBsTargetId(id || null)
  }

  const openDaySheet = (type: 'income' | 'saving', id: string) => {
    setDayBsType(type)
    setDayBsTargetId(id)
  }

  const handleFinish = async () => {
    if (targetRate === null || isSubmitting) return
    setIsSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const now = new Date()
      const year = now.getFullYear()
      const month = now.getMonth() + 1

      // 1. 정기 수입 저장
      for (const item of incomes) {
        if (typeof item.amount === 'number' && item.amount > 0 && item.name) {
          const { data, error } = await supabase.from('income_items').insert({
            user_id: user.id,
            year,
            month,
            name: item.name,
            amount: item.amount,
            day_of_month: item.transferDate || 1
          }).select().single()
          
          if (error) throw error

          if (data) {
            const localRecurring = JSON.parse(localStorage.getItem('tempRecurringItems') || '{}')
            localRecurring[data.id] = !!item.transferDate && item.transferDate > 0
            localStorage.setItem('tempRecurringItems', JSON.stringify(localRecurring))
          }
        }
      }

      // 1-2. 비정기 수입 저장
      if (typeof irregularIncome.amount === 'number' && irregularIncome.amount > 0) {
        await supabase.from('income_items').insert({
          user_id: user.id,
          year,
          month,
          name: '비정기 수입',
          amount: irregularIncome.amount,
          day_of_month: 1
        })
      }

      // 2. 저축 저장
      for (const item of savings) {
        if (typeof item.amount === 'number' && item.amount > 0 && item.name) {
          const { data, error } = await supabase.from('accounts').insert({
            user_id: user.id,
            type: 'saving',
            bank: item.name,
            nickname: '',
            amount: item.amount,
            due_date: item.transferDate ? `${year}-${String(month).padStart(2, '0')}-${String(Math.min(item.transferDate, new Date(year, month, 0).getDate())).padStart(2, '0')}` : null
          }).select().single()

          if (error) throw error

          if (data) {
            const localRecurring = JSON.parse(localStorage.getItem('tempRecurringItems') || '{}')
            localRecurring[data.id] = !!item.transferDate && item.transferDate > 0
            localStorage.setItem('tempRecurringItems', JSON.stringify(localRecurring))
          }
        }
      }

      // 온보딩 완료 처리 및 목표 저축률 저장
      await supabase.auth.updateUser({
        data: { 
          is_onboarded: true, 
          nickname: nickname,
          target_savings_rate: targetRate
        }
      })
      
      await supabase.auth.refreshSession()
      window.location.href = '/'

    } catch (e: any) {
      console.error('온보딩 데이터 저장 중 오류:', e)
      alert(`데이터 저장 중 오류가 발생했습니다: ${e.message || e}`)
      setIsSubmitting(false)
    }
  }

  const totalIncome = incomes.reduce((acc, curr) => acc + (typeof curr.amount === 'number' ? curr.amount : 0), 0)
    + (typeof irregularIncome.amount === 'number' ? irregularIncome.amount : 0)
  const totalSaving = savings.reduce((acc, curr) => acc + (typeof curr.amount === 'number' ? curr.amount : 0), 0)
  const currentRate = totalIncome > 0 ? Math.floor((totalSaving / totalIncome) * 100) : 0

  const TARGET_OPTIONS = [
    { label: '🌱 천천히', rate: 0.2 },
    { label: '🌿 열심히', rate: 0.35 },
    { label: '🌳 모아답게', rate: 0.5 },
  ]

  const isStep1Valid = incomes.some(i => i.name && typeof i.amount === 'number' && i.amount > 0)
    || (typeof irregularIncome.amount === 'number' && irregularIncome.amount > 0)

  const activeAmount = () => {
    if (bsType === 'income') return incomes.find(i => i.id === bsTargetId)?.amount || 0
    if (bsType === 'saving') return savings.find(i => i.id === bsTargetId)?.amount || 0
    if (bsType === 'irregular') return irregularIncome.amount || 0
    return 0
  }

  const activeDayValue = () => {
    if (dayBsType === 'income') return incomes.find(i => i.id === dayBsTargetId)?.transferDate || 1
    if (dayBsType === 'saving') return savings.find(i => i.id === dayBsTargetId)?.transferDate || 1
    return 1
  }

  return (
    <div className={`flex flex-col min-h-screen max-w-md mx-auto pb-24 relative transition-colors duration-500 ${step === 3 ? 'bg-[#f6f5ff]' : 'bg-gray-50'}`}>
      {/* Header */}
      <div className={`flex items-center px-4 h-14 ${step === 3 ? 'bg-transparent' : 'bg-white border-b border-gray-100'}`}>
        {step > 0 && (
          <button onClick={handlePrev} className="p-2 -ml-2 text-gray-500 text-lg">
            ←
          </button>
        )}
        {step < 3 && <p className="font-semibold text-gray-900 ml-2">모아 시작하기</p>}
      </div>

      {/* Progress */}
      {step < 3 && (
        <div className="h-1 w-full bg-gray-200">
          <div className="h-1 bg-brand transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} />
        </div>
      )}

      <div className={`flex-1 p-5 overflow-y-auto ${step === 3 ? 'flex flex-col justify-center' : ''}`}>
        
        {/* Step 0: 닉네임 */}
        {step === 0 && (
          <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div>
              <p className="text-xl font-bold text-gray-900 mb-1">어떻게 불러드릴까요?</p>
              <p className="text-sm text-gray-500">모아에서 사용할 이름을 알려주세요</p>
            </div>
            <div className="mt-4">
              <input
                type="text"
                value={nickname}
                onChange={e => setNickname(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl p-4 text-gray-900 outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all font-medium text-lg"
                placeholder="예: 모아짱"
                autoFocus
              />
            </div>
          </div>
        )}

        {/* Step 1: 수입 입력 */}
        {step === 1 && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <p className="text-xl font-bold text-gray-900 mb-1">한 달 수입을 알려주세요.</p>
            </div>

            {/* 정기 / 비정기 탭 */}
            <div className="flex bg-gray-100 rounded-xl p-1 gap-1">
              <button
                onClick={() => setIncomeTab('regular')}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                  incomeTab === 'regular'
                    ? 'bg-white text-brand shadow-sm'
                    : 'text-gray-500'
                }`}
              >
                정기수입
              </button>
              <button
                onClick={() => setIncomeTab('irregular')}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                  incomeTab === 'irregular'
                    ? 'bg-white text-brand shadow-sm'
                    : 'text-gray-500'
                }`}
              >
                비정기수입
              </button>
            </div>

            {/* 정기수입 탭 */}
            {incomeTab === 'regular' && (
              <div className="flex flex-col gap-4">
                {incomes.map((item) => (
                  <div key={item.id} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col gap-0 relative shadow-sm">
                    {incomes.length > 1 && (
                      <button onClick={() => removeIncome(item.id)} className="absolute top-3 right-3 text-gray-400 hover:text-red-500">
                        ✕
                      </button>
                    )}

                    {/* 수입 항목명 */}
                    <div className="py-2">
                      <label className="text-xs font-medium text-gray-400 mb-1 block">수입 항목명</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={e => updateIncome(item.id, 'name', e.target.value)}
                        placeholder="예: 월급"
                        className="w-full text-base font-medium text-brand outline-none placeholder:text-gray-300"
                      />
                    </div>
                    <div className="h-[1px] bg-gray-100" />

                    {/* 금액 */}
                    <div
                      className="py-2 cursor-pointer"
                      onClick={() => openAmountSheet('income', item.id)}
                    >
                      <label className="text-xs font-medium text-gray-400 mb-1 block">금액</label>
                      <div className="flex items-center gap-1">
                        <span className={`text-base font-medium ${item.amount ? 'text-brand' : 'text-gray-300'}`}>
                          {item.amount ? (item.amount as number).toLocaleString() : '0'}
                        </span>
                        <span className={`text-base font-medium ${item.amount ? 'text-brand' : 'text-gray-300'}`}>원</span>
                      </div>
                    </div>
                    <div className="h-[1px] bg-gray-100" />

                    {/* 입금일(선택) */}
                    <div
                      className="py-2 cursor-pointer"
                      onClick={() => openDaySheet('income', item.id)}
                    >
                      <label className="text-xs font-medium text-gray-400 mb-1 block">입금일(선택)</label>
                      <div className="flex items-center gap-1">
                        <span className={`text-base font-medium ${item.transferDate ? 'text-brand' : 'text-gray-300'}`}>
                          {item.transferDate ? `${item.transferDate}일` : '선택'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}

                <button onClick={addIncome} className="w-full py-4 rounded-xl border border-dashed border-gray-300 text-gray-500 font-medium hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5 text-sm">
                  <span>+</span> 수입 추가하기
                </button>
              </div>
            )}

            {/* 비정기수입 탭 */}
            {incomeTab === 'irregular' && (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-gray-500">한 달 평균 금액을 적어주세요.</p>
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                  <div
                    className="py-2 cursor-pointer"
                    onClick={() => openAmountSheet('irregular')}
                  >
                    <label className="text-xs font-medium text-gray-400 mb-1 block">금액</label>
                    <div className="flex items-center gap-1">
                      <span className={`text-base font-medium ${irregularIncome.amount ? 'text-brand' : 'text-gray-300'}`}>
                        {irregularIncome.amount ? (irregularIncome.amount as number).toLocaleString() : '0'}
                      </span>
                      <span className={`text-base font-medium ${irregularIncome.amount ? 'text-brand' : 'text-gray-300'}`}>원</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 2: 저축 입력 */}
        {step === 2 && (
          <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <p className="text-xl font-bold text-gray-900 mb-1">현재 저축은 얼마나 하고 계신가요?</p>
              <p className="text-sm text-gray-500">없다면 비워두고 넘어가도 좋아요.</p>
            </div>

            <div className="flex flex-col gap-4 mt-2">
              {savings.map((item) => (
                <div key={item.id} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col gap-0 relative shadow-sm">
                  {savings.length > 1 && (
                    <button onClick={() => removeSaving(item.id)} className="absolute top-3 right-3 text-gray-400 hover:text-red-500">
                      ✕
                    </button>
                  )}

                  {/* 저축 항목명 */}
                  <div className="py-2">
                    <label className="text-xs font-medium text-gray-400 mb-1 block">저축 항목명</label>
                    <input
                      type="text"
                      value={item.name}
                      onChange={e => updateSaving(item.id, 'name', e.target.value)}
                      placeholder="예: 청년희망적금"
                      className="w-full text-base font-medium text-brand outline-none placeholder:text-gray-300"
                    />
                  </div>
                  <div className="h-[1px] bg-gray-100" />

                  {/* 금액 */}
                  <div
                    className="py-2 cursor-pointer"
                    onClick={() => openAmountSheet('saving', item.id)}
                  >
                    <label className="text-xs font-medium text-gray-400 mb-1 block">금액</label>
                    <div className="flex items-center gap-1">
                      <span className={`text-base font-medium ${item.amount ? 'text-brand' : 'text-gray-300'}`}>
                        {item.amount ? (item.amount as number).toLocaleString() : '0'}
                      </span>
                      <span className={`text-base font-medium ${item.amount ? 'text-brand' : 'text-gray-300'}`}>원</span>
                    </div>
                  </div>
                  <div className="h-[1px] bg-gray-100" />

                  {/* 출금일(선택) */}
                  <div
                    className="py-2 cursor-pointer"
                    onClick={() => openDaySheet('saving', item.id)}
                  >
                    <label className="text-xs font-medium text-gray-400 mb-1 block">출금일(선택)</label>
                    <div className="flex items-center gap-1">
                      <span className={`text-base font-medium ${item.transferDate ? 'text-brand' : 'text-gray-300'}`}>
                        {item.transferDate ? `${item.transferDate}일` : '선택'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              
              <button onClick={addSaving} className="w-full py-4 rounded-xl border border-dashed border-gray-300 text-gray-500 font-medium hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5 text-sm">
                <span>+</span> 저축 추가하기
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 목표 저축률 선택 */}
        {step === 3 && (
          <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500 w-full">

            {/* 상단 카드 영역 */}
            <div className="w-full relative mt-0 pt-[70px]">
              {/* 캐릭터 장식 (카드 뒤로 배치) */}
              <img 
                src="/moamong.png" 
                alt="Moa Character" 
                className="absolute -top-[20px] right-5 w-28 object-contain z-0 drop-shadow-md animate-in fade-in zoom-in duration-500 delay-200"
              />
              
              {/* 흰색 카드 본체 */}
              <div className="w-full rounded-3xl bg-white border border-gray-100 shadow-sm relative z-10 pt-7 pb-6 px-4">
                <div className="flex flex-col items-center text-center">
                  {/* 닉네임 + 현재 저축률 */}
                  <p className="text-gray-800 text-[18px] font-bold mb-2">
                    {nickname}님의 현재 저축률
                  </p>
                  <p className="text-brand font-extrabold text-[40px] tracking-tight mb-4">
                    {currentRate}<span className="text-2xl text-brand/80">%</span>
                  </p>

                  {/* 구분선 */}
                  <div className="w-full h-[1px] bg-gray-200 mb-5" />

                  {/* 배지 (Pill) */}
                  <div className="bg-[#f4f3ff] rounded-full px-4 py-2 flex items-center justify-center gap-1.5 mb-4 w-fit mx-auto">
                    <span className="text-yellow-400 text-[13px]">💡</span>
                    <p className="text-brand font-semibold text-[12px] break-keep text-center leading-relaxed">
                      월 수입 {formatKRW(totalIncome)} 기준,<br />{formatKRW(totalSaving)} 저축 중이에요
                    </p>
                  </div>

                  {/* 하단 텍스트 */}
                  <p className="text-gray-400 text-[12px] font-medium break-keep text-center">
                    나에게 맞는 페이스로 목표 저축률을 선택해주세요.
                  </p>
                </div>
              </div>
            </div>

            {/* 저축 목표 선택 */}
            <div className="w-full">
              <p className="text-sm font-semibold text-gray-500 mb-2 px-1">저축 목표 선택</p>
              <div className="flex flex-col gap-2">
                {TARGET_OPTIONS.map((opt) => {
                  const isSelected = targetRate === opt.rate
                  const emoji = opt.rate === 0.2 ? '🌱' : opt.rate === 0.35 ? '🌿' : '🌳'
                  const label = opt.rate === 0.2 ? '천천히' : opt.rate === 0.35 ? '열심히' : '모아답게'
                  return (
                    <button
                      key={opt.label}
                      onClick={() => setTargetRate(opt.rate)}
                      className={`w-full flex items-center justify-between rounded-2xl px-4 py-2.5 transition-all border ${
                        isSelected
                          ? 'bg-brand/5 border-brand shadow-sm'
                          : 'bg-white border-gray-100 shadow-sm hover:border-brand/30'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{emoji}</span>
                        <div className="text-left">
                          <p className={`font-bold text-[15px] ${isSelected ? 'text-brand' : 'text-gray-800'}`}>
                            {label}
                          </p>
                          <p className={`text-[13px] mt-0.5 ${isSelected ? 'text-brand/70' : 'text-gray-400'}`}>
                            월 {formatKRW(totalIncome * opt.rate)} 저축
                          </p>
                        </div>
                      </div>
                      <span className={`text-xl font-bold tracking-tight ${isSelected ? 'text-brand' : 'text-gray-700'}`}>
                        {opt.rate * 100}%
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div 
        className={`fixed bottom-0 left-0 right-0 p-4 max-w-md mx-auto z-10 transition-colors duration-500 ${step === 3 ? 'bg-[#f6f5ff]' : 'bg-white border-t border-gray-100'}`}
        style={{ borderTop: step === 3 ? 'none' : undefined, boxShadow: step === 3 ? 'none' : undefined }}
      >
        {step < 3 ? (
          <div className="flex gap-3">
            {step > 0 && (
              <button onClick={handlePrev} className="w-1/3 py-3.5 bg-gray-100 text-gray-600 rounded-xl font-medium text-sm hover:bg-gray-200 transition-colors">
                이전
              </button>
            )}
            <button
              onClick={handleNext}
              disabled={
                (step === 0 && !nickname) ||
                (step === 1 && !isStep1Valid)
              }
              className={`flex-1 py-3.5 bg-brand text-white rounded-xl font-medium text-sm disabled:opacity-50 hover:bg-brand-dark transition-colors shadow-sm`}
            >
              다음
            </button>
          </div>
        ) : (
          <button
            onClick={handleFinish}
            disabled={targetRate === null || isSubmitting}
            className="w-full py-3.5 bg-brand text-white rounded-xl font-bold text-base hover:bg-brand-dark transition-colors shadow-md disabled:opacity-50 active:scale-[0.98]"
          >
            {isSubmitting ? '시작하는 중...' : '모아 시작하기'}
          </button>
        )}
      </div>

      {/* Amount Bottom Sheet */}
      <AmountBottomSheet
        isOpen={bsType !== 'none'}
        onClose={() => { setBsType('none'); setBsTargetId(null) }}
        initialAmount={activeAmount()}
        title={
          bsType === 'income' ? '입금 금액 입력'
          : bsType === 'saving' ? '저축 금액 입력'
          : '비정기 수입 금액 입력'
        }
        onConfirm={(val) => {
          if (bsType === 'income' && bsTargetId) updateIncome(bsTargetId, 'amount', val)
          if (bsType === 'saving' && bsTargetId) updateSaving(bsTargetId, 'amount', val)
          if (bsType === 'irregular') setIrregularIncome({ amount: val })
          setBsType('none')
          setBsTargetId(null)
        }}
      />

      {/* Day Picker Bottom Sheet (세로스크롤 1~31일) */}
      <DayPickerBottomSheet
        isOpen={dayBsType !== 'none'}
        onClose={() => { setDayBsType('none'); setDayBsTargetId(null) }}
        initialDay={activeDayValue() as number}
        title={dayBsType === 'income' ? '입금일 선택' : '출금일 선택'}
        subtitle={dayBsType === 'income' ? '입금일' : '출금일'}
        onConfirm={(val) => {
          if (dayBsType === 'income' && dayBsTargetId) updateIncome(dayBsTargetId, 'transferDate', val)
          if (dayBsType === 'saving' && dayBsTargetId) updateSaving(dayBsTargetId, 'transferDate', val)
          setDayBsType('none')
          setDayBsTargetId(null)
        }}
      />
    </div>
  )
}
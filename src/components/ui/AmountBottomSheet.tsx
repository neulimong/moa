import { useState, useEffect } from 'react'
import BottomSheet from './BottomSheet'

interface AmountBottomSheetProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (amount: number) => void
  initialAmount?: number
  title?: string
  description?: string
}

const formatKoreanMoney = (amount: number) => {
  if (!amount) return '0원'
  const EOK = 100000000
  const MAN = 10000
  let result = ''
  let remaining = amount
  
  if (remaining >= EOK) {
    result += Math.floor(remaining / EOK) + '억 '
    remaining %= EOK
  }
  if (remaining >= MAN) {
    result += Math.floor(remaining / MAN) + '만 '
    remaining %= MAN
  }
  if (remaining > 0) {
    result += remaining.toLocaleString()
  }
  
  return result.trim() + '원'
}

export default function AmountBottomSheet({ 
  isOpen, 
  onClose, 
  onConfirm, 
  initialAmount = 0,
  title = "금액 입력",
  description,
}: AmountBottomSheetProps) {
  const [amount, setAmount] = useState<number>(initialAmount)

  // 열릴 때마다 초기값 세팅
  useEffect(() => {
    if (isOpen) {
      setAmount(initialAmount)
    }
  }, [isOpen, initialAmount])

  const handleNumberClick = (num: number) => {
    setAmount(prev => {
      const nextStr = prev.toString() + num.toString()
      return Number(nextStr) > 9999999999 ? prev : Number(nextStr)
    })
  }

  const handleDoubleZeroClick = () => {
    setAmount(prev => {
      if (prev === 0) return 0
      const nextStr = prev.toString() + '00'
      return Number(nextStr) > 9999999999 ? prev : Number(nextStr)
    })
  }

  const handleBackspace = () => {
    setAmount(prev => {
      const str = prev.toString()
      return str.length > 1 ? Number(str.slice(0, -1)) : 0
    })
  }

  const handleQuickAdd = (addValue: number) => {
    setAmount(prev => prev + addValue)
  }

  // 키보드 입력 지원
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        const num = Number(e.key)
        setAmount(prev => {
          const nextStr = prev.toString() + num.toString()
          return Number(nextStr) > 9999999999 ? prev : Number(nextStr)
        })
      } else if (e.key === 'Backspace') {
        setAmount(prev => {
          const str = prev.toString()
          return str.length > 1 ? Number(str.slice(0, -1)) : 0
        })
      } else if (e.key === 'Enter') {
        onConfirm(amount)
        onClose()
      } else if (e.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, amount, onConfirm, onClose])

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={title}>
      {description && (
        <p className="text-[13px] text-gray-500 mb-4 whitespace-pre-line leading-relaxed">{description}</p>
      )}
      {/* 금액 표시 영역 */}
      <div className="mb-3 flex flex-col items-end gap-1.5">
        <div className="w-full bg-gray-50 border border-gray-200 rounded-xl p-4 flex justify-between items-center">
          <div className="flex-1 text-right text-2xl font-bold text-gray-900 overflow-hidden text-ellipsis whitespace-nowrap">
            {amount.toLocaleString('ko-KR')} <span className="text-lg text-gray-500 font-medium ml-1">원</span>
          </div>
          {amount > 0 && (
            <button 
              onClick={() => setAmount(0)}
              className="ml-3 p-1 bg-gray-200 hover:bg-gray-300 rounded-full text-gray-500 transition-colors shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
        <div className="h-5 pr-2">
          {amount > 0 && (
            <span className="text-brand font-medium text-sm">
              {formatKoreanMoney(amount)}
            </span>
          )}
        </div>
      </div>

      {/* 빠른 추가 버튼 */}
      <div className="grid grid-cols-5 gap-2 mb-3">
        <button onClick={() => handleQuickAdd(10000)} className="py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">+1만</button>
        <button onClick={() => handleQuickAdd(50000)} className="py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">+5만</button>
        <button onClick={() => handleQuickAdd(100000)} className="py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">+10만</button>
        <button onClick={() => handleQuickAdd(500000)} className="py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">+50만</button>
        <button onClick={() => handleQuickAdd(1000000)} className="py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium text-gray-700 transition-colors">+100만</button>
      </div>

      {/* 키패드 */}
      <div className="grid grid-cols-3 gap-y-1 gap-x-2 mb-4">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
          <button 
            key={num} 
            onClick={() => handleNumberClick(num)}
            className="py-2.5 text-2xl font-medium text-gray-800 active:bg-gray-100 rounded-xl transition-colors"
          >
            {num}
          </button>
        ))}
        {/* 00버튼/0버튼/지우기 */}
        <button 
          onClick={handleDoubleZeroClick}
          className="py-2.5 text-2xl font-medium text-gray-800 active:bg-gray-100 rounded-xl transition-colors"
        >
          00
        </button>
        <button 
          onClick={() => handleNumberClick(0)}
          className="py-2.5 text-2xl font-medium text-gray-800 active:bg-gray-100 rounded-xl transition-colors"
        >
          0
        </button>
        <button 
          onClick={handleBackspace}
          className="py-2.5 text-gray-500 active:bg-gray-100 rounded-xl transition-colors flex items-center justify-center"
        >
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414 6.414a2 2 0 001.414.586H19a2 2 0 002-2V7a2 2 0 00-2-2h-8.172a2 2 0 00-1.414.586L3 12z" />
          </svg>
        </button>
      </div>

      {/* 확인 버튼 */}
      <button 
        onClick={() => {
          onConfirm(amount)
          onClose()
        }}
        className="w-full bg-brand hover:bg-brand-dark text-white font-bold py-4 rounded-xl transition-colors text-lg"
      >
        입력완료
      </button>
    </BottomSheet>
  )
}

import { useState, useEffect } from 'react'
import BottomSheet from './BottomSheet'
import WheelPicker, { type WheelOption } from './WheelPicker'

// 1. 단일 일(Day) 선택 바텀시트
interface DayPickerBottomSheetProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (day: number) => void
  initialDay?: number
  title?: string
  subtitle?: string
}

export function DayPickerBottomSheet({
  isOpen,
  onClose,
  onConfirm,
  initialDay = 0,
  title = "매월 이체희망일 선택",
  subtitle = "매월 이체일"
}: DayPickerBottomSheetProps) {
  const [day, setDay] = useState(initialDay || 0)

  useEffect(() => {
    if (isOpen) setDay(initialDay || 0)
  }, [isOpen, initialDay])

  const dayOptions: WheelOption[] = [
    ...Array.from({ length: 31 }, (_, i) => ({
      value: i + 1,
      label: `${i + 1} 일`
    })),
    { value: 0, label: '선택 안 함' }
  ]

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={title}>
      <div className="flex items-center justify-between mb-8 px-4">
        <span className="text-gray-800 font-medium whitespace-nowrap mr-8">{subtitle}</span>
        <div className="flex-1 w-full max-w-[150px] relative">
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-11 bg-gray-100 rounded-xl -z-10" />
          <WheelPicker 
            options={dayOptions}
            value={day}
            onChange={(val) => setDay(Number(val))}
          />
        </div>
      </div>
      <button 
        onClick={() => {
          onConfirm(day)
          onClose()
        }}
        className="w-full bg-brand hover:bg-brand-dark text-white font-bold py-4 rounded-xl transition-colors text-lg"
      >
        확인
      </button>
    </BottomSheet>
  )
}


// 2. 년/월/일 선택 바텀시트
interface FullDateBottomSheetProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (dateStr: string) => void
  initialDate?: string // YYYY-MM-DD
  title?: string
}

export function FullDateBottomSheet({
  isOpen,
  onClose,
  onConfirm,
  initialDate,
  title = "가입일 선택"
}: FullDateBottomSheetProps) {
  const currentYear = new Date().getFullYear()
  
  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(1)
  const [day, setDay] = useState(1)

  useEffect(() => {
    if (isOpen) {
      if (initialDate) {
        const [y, m, d] = initialDate.split('-').map(Number)
        setYear(y || currentYear)
        setMonth(m || 1)
        setDay(d || 1)
      } else {
        const now = new Date()
        setYear(now.getFullYear())
        setMonth(now.getMonth() + 1)
        setDay(now.getDate())
      }
    }
  }, [isOpen, initialDate, currentYear])

  const yearOptions: WheelOption[] = Array.from({ length: 20 }, (_, i) => ({
    value: currentYear - 10 + i,
    label: `${currentYear - 10 + i} 년`
  }))
  const monthOptions: WheelOption[] = Array.from({ length: 12 }, (_, i) => ({
    value: i + 1,
    label: `${i + 1} 월`
  }))
  
  // 선택된 달에 따른 최대 일수 계산
  const daysInMonth = new Date(year, month, 0).getDate()
  const dayOptions: WheelOption[] = Array.from({ length: daysInMonth }, (_, i) => ({
    value: i + 1,
    label: `${i + 1} 일`
  }))

  // 월이나 연도가 바뀔 때 일이 초과되지 않게 보정
  useEffect(() => {
    if (day > daysInMonth) setDay(daysInMonth)
  }, [daysInMonth, day])

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={title}>
      <div className="flex items-center justify-between gap-2 mb-8 relative">
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-11 bg-gray-100 rounded-xl -z-10" />
        <div className="flex-1">
          <WheelPicker options={yearOptions} value={year} onChange={(val) => setYear(Number(val))} />
        </div>
        <div className="flex-1">
          <WheelPicker options={monthOptions} value={month} onChange={(val) => setMonth(Number(val))} />
        </div>
        <div className="flex-1">
          <WheelPicker options={dayOptions} value={day} onChange={(val) => setDay(Number(val))} />
        </div>
      </div>
      <div className="flex gap-3">
        <button 
          onClick={() => {
            const now = new Date()
            setYear(now.getFullYear())
            setMonth(now.getMonth() + 1)
            setDay(now.getDate())
          }}
          className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-4 rounded-xl transition-colors text-lg"
        >
          오늘
        </button>
        <button 
          onClick={() => {
            const formattedDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            onConfirm(formattedDate)
            onClose()
          }}
          className="flex-[2] bg-brand hover:bg-brand-dark text-white font-bold py-4 rounded-xl transition-colors text-lg"
        >
          확인
        </button>
      </div>
    </BottomSheet>
  )
}

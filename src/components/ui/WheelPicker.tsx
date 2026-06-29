import { useRef, useEffect, useState, type UIEvent } from 'react'

export interface WheelOption {
  value: number | string
  label: string
}

interface WheelPickerProps {
  options: WheelOption[]
  value: number | string
  onChange: (value: number | string) => void
}

const ITEM_HEIGHT = 44 // px, Tailwind h-11 = 44px
const VISIBLE_ITEMS = 5 // 홀수 권장

export default function WheelPicker({ options, value, onChange }: WheelPickerProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)

  // 부모로부터 받은 value에 해당하는 인덱스 찾기
  useEffect(() => {
    const idx = options.findIndex(opt => opt.value === value)
    if (idx !== -1) setSelectedIndex(idx)
  }, [value, options])

  // 초기 스크롤 위치 설정 및 외부에서 value가 강제로 변경됐을 때 스크롤 동기화
  useEffect(() => {
    if (scrollRef.current) {
      const targetScroll = selectedIndex * ITEM_HEIGHT
      // 현재 스크롤과 타겟 스크롤이 다르면 이동
      if (Math.abs(scrollRef.current.scrollTop - targetScroll) > 1) {
        scrollRef.current.scrollTop = targetScroll
      }
    }
  }, [selectedIndex])

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const y = e.currentTarget.scrollTop
    const newIndex = Math.round(y / ITEM_HEIGHT)
    
    if (newIndex >= 0 && newIndex < options.length) {
      // onChange는 스크롤이 끝난 시점(또는 사용자가 멈춘 시점)에 호출하는 것이 이상적이나,
      // 간단한 구현을 위해 값이 바뀔 때 즉시 state를 업데이트하고 debounce 처리된 onChange를 부르는 것도 방법임.
      // 여기서는 빠릿한 반응을 위해 상태만 바꾸고, 실제 확정은 버튼 등에서 하도록 할 수도 있으나, 
      // 즉시 onChange를 부르겠습니다.
      if (options[newIndex].value !== value) {
        onChange(options[newIndex].value)
      }
    }
  }

  // 상/하단 여백 계산 (가운데 오게 하기 위해)
  const paddingHeight = ((VISIBLE_ITEMS - 1) / 2) * ITEM_HEIGHT

  return (
    <div 
      className="relative w-full overflow-hidden" 
      style={{ height: ITEM_HEIGHT * VISIBLE_ITEMS }}
    >
      {/* 선택 영역 하이라이트 배경 (가운데 줄) */}
      <div 
        className="absolute w-full bg-gray-100 rounded-lg pointer-events-none"
        style={{ 
          top: paddingHeight, 
          height: ITEM_HEIGHT,
          zIndex: 0 
        }}
      />
      
      {/* 스크롤 영역 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="absolute inset-0 overflow-y-auto snap-y snap-mandatory no-scrollbar"
        style={{ 
          paddingTop: paddingHeight, 
          paddingBottom: paddingHeight,
          // scroll behavior smooth는 프로그래밍적 이동 시 자연스럽게, 
          // 하지만 사용자 스크롤 시 간섭이 있을 수 있으므로 CSS에는 빼고 snap만 유지
        }}
      >
        {options.map((opt, i) => {
          const isSelected = i === selectedIndex
          return (
            <div
              key={opt.value}
              className={`flex items-center justify-center w-full snap-center transition-colors duration-200 cursor-pointer ${
                isSelected ? 'text-gray-900 font-bold' : 'text-gray-400 font-medium'
              }`}
              style={{ height: ITEM_HEIGHT, zIndex: 10, position: 'relative' }}
              onClick={() => {
                // 클릭하면 해당 위치로 스크롤 이동 유도
                if (scrollRef.current) {
                  scrollRef.current.scrollTo({ top: i * ITEM_HEIGHT, behavior: 'smooth' })
                }
              }}
            >
              {opt.label}
            </div>
          )
        })}
      </div>
    </div>
  )
}

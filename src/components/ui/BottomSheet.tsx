import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface BottomSheetProps {
  isOpen: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
}

export default function BottomSheet({ isOpen, onClose, title, children }: BottomSheetProps) {
  const [isRendered, setIsRendered] = useState(isOpen)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true)
      // 약간의 지연 후 애니메이션 적용
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setIsVisible(true))
      })
      document.body.style.overflow = 'hidden'
    } else {
      setIsVisible(false)
      const timer = setTimeout(() => setIsRendered(false), 300) // transition duration
      document.body.style.overflow = ''
      return () => clearTimeout(timer)
    }
    
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  if (!isRendered) return null

  const content = (
    <div className="fixed inset-0 z-[100] flex flex-col justify-end">
      {/* 백그라운드 오버레이 */}
      <div 
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
      />
      
      {/* 바텀시트 본체 */}
      <div 
        className={`relative bg-white w-full max-w-md mx-auto rounded-t-2xl shadow-xl transition-transform duration-300 ease-out transform ${isVisible ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* 상단 핸들러 & 타이틀 */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1 -mr-1 text-gray-400 hover:text-gray-600 rounded-full transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* 내용 */}
        <div className="px-5 pb-5">
          {children}
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}

// ============================================================
// Login.tsx — 로그인 화면
// ============================================================

import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleGoogleLogin() {
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    })
    
    if (error) {
      setError(error.message)
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden max-w-md mx-auto bg-gradient-to-b from-[#b2e5ff] via-[#f4fbff] to-white scrollbar-hide">
      {/* 3D Illustration & Text Area */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 pt-12 pb-6">
        <img 
          src="/moneymany.png" 
          alt="Wallet and Coins" 
          className="w-full max-w-[280px] max-h-[35vh] object-contain animate-in zoom-in-95 duration-1000 mb-6"
        />
        
        <div className="flex flex-col items-center">
          <h1 className="text-2xl font-bold text-gray-900 leading-tight mb-4 tracking-tight break-keep text-center">
            복잡한 가계부 대신,<br />한눈에 보이는 재정구조.
          </h1>
          <p className="text-base text-gray-500 font-medium leading-relaxed break-keep text-center mb-2">
            쉽게 시작하는 2030 재정관리
          </p>
          <p className="text-lg text-gray-500 font-medium leading-relaxed break-keep text-center">
            모을수록 든든하게 <span className="text-brand font-bold">moa</span>
          </p>
        </div>
      </div>

      {/* Button Area */}
      <div className="px-8 pb-16">
        <div className="flex flex-col gap-3">
          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-4 bg-white border border-gray-200 text-gray-800 text-base font-semibold rounded-full hover:bg-gray-50 flex items-center justify-center gap-3 transition-colors shadow-sm disabled:opacity-50"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            {loading ? '로그인 중...' : 'Google로 시작하기'}
          </button>
          {error && <p className="text-xs text-red-500 text-center">{error}</p>}
        </div>
      </div>
    </div>
  )
}

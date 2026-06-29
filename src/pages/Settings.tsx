import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { User } from '@supabase/supabase-js'
import { formatKoreanMoney } from '../lib/calc'

export default function Settings() {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  
  // 프로필 편집 상태
  const [isEditing, setIsEditing] = useState(false)
  const [editNickname, setEditNickname] = useState('')
  const [uploading, setUploading] = useState(false)
  
  // 목표 저축률 상태
  const [targetSavingsRate, setTargetSavingsRate] = useState<number | null>(null)
  const [isTargetRateModalOpen, setIsTargetRateModalOpen] = useState(false)
  
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user)
      if (user) {
        setEditNickname(user.user_metadata?.nickname || user.user_metadata?.full_name || '고객')
        setTargetSavingsRate(user.user_metadata?.target_savings_rate || 0.5)
      }
    })
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  // 프로필 사진 업로드
  async function handleAvatarUpload(event: React.ChangeEvent<HTMLInputElement>) {
    try {
      setUploading(true)
      if (!event.target.files || event.target.files.length === 0) {
        return
      }

      const file = event.target.files[0]
      const fileExt = file.name.split('.').pop()
      const fileName = `${user?.id}-${Math.random()}.${fileExt}`
      const filePath = `${fileName}`

      // Supabase Storage 'avatars' 버킷에 업로드
      let { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file)

      if (uploadError) throw uploadError

      // 퍼블릭 URL 가져오기
      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath)
      
      // 유저 메타데이터(custom_avatar_url) 업데이트
      const { data: updateData, error: updateError } = await supabase.auth.updateUser({
        data: { custom_avatar_url: data.publicUrl }
      })

      if (updateError) throw updateError

      if (updateData.user) {
        setUser(updateData.user)
      }
      
    } catch (error: any) {
      alert('사진 업로드 중 오류가 발생했습니다: ' + error.message)
      console.error(error)
    } finally {
      setUploading(false)
    }
  }

  // 이름 저장
  async function handleSaveProfile() {
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { nickname: editNickname }
      })

      if (error) throw error

      if (data.user) {
        setUser(data.user)
      }
      setIsEditing(false)
    } catch (error: any) {
      alert('이름 저장 중 오류가 발생했습니다: ' + error.message)
      console.error(error)
    }
  }

  const menuItems = [
    {
      label: '목표 저축률 설정',
      desc:  `현재 목표: ${(targetSavingsRate || 0.5) * 100}%`,
      action: () => setIsTargetRateModalOpen(true),
    },
  ]

  const TARGET_OPTIONS = [
    { label: '🌱 천천히', rate: 0.2 },
    { label: '🌿 열심히', rate: 0.35 },
    { label: '🌳 모아답게', rate: 0.5 },
  ]

  async function handleUpdateTargetRate(rate: number) {
    try {
      const { error } = await supabase.auth.updateUser({
        data: { target_savings_rate: rate }
      })
      if (error) throw error
      setTargetSavingsRate(rate)
      setIsTargetRateModalOpen(false)
      alert('목표 저축률이 변경되었습니다! 🎉')
    } catch (e: any) {
      alert('목표 저축률 변경 중 오류가 발생했습니다.')
      console.error(e)
    }
  }

  const nickname = user?.user_metadata?.nickname || user?.user_metadata?.full_name || '고객'
  const email = user?.email || ''
  const avatarUrl = user?.user_metadata?.custom_avatar_url || user?.user_metadata?.avatar_url

  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto px-4 pt-4 pb-24 bg-gray-50">
      {/* 헤더 */}
      <div className="flex items-center justify-between px-2 h-10 mb-4">
        <p className="text-2xl font-bold text-gray-900 tracking-tight leading-none">마이</p>
      </div>

      {/* Profile Section */}
      <div className="bg-white rounded-2xl p-5 shadow-card mb-4">
        <div className="flex items-center gap-4">
          <div 
            className="relative w-16 h-16 bg-brand-light rounded-full flex items-center justify-center text-3xl flex-shrink-0 cursor-pointer overflow-hidden border border-gray-100"
            onClick={() => isEditing && fileInputRef.current?.click()}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              '🙂'
            )}
            
            {/* 편집 모드일 때 사진 변경 오버레이 */}
            {isEditing && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                {uploading ? (
                  <span className="text-white text-xs">업로드중...</span>
                ) : (
                  <span className="text-white text-xs">사진변경</span>
                )}
              </div>
            )}
            
            {/* 숨겨진 파일 입력 필드 */}
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleAvatarUpload}
              accept="image/*"
              className="hidden"
              disabled={uploading}
            />
          </div>
          
          <div className="flex flex-col flex-1 overflow-hidden justify-center">
            {isEditing ? (
              <input
                type="text"
                value={editNickname}
                onChange={(e) => setEditNickname(e.target.value)}
                className="w-full text-lg font-bold text-gray-900 border-b border-gray-300 focus:border-brand focus:outline-none bg-transparent px-1 py-0.5"
                placeholder="이름을 입력하세요"
                autoFocus
              />
            ) : (
              <p className="text-lg font-bold text-gray-900 truncate">{nickname}</p>
            )}
            <p className="text-sm text-gray-400 truncate mt-0.5">{email}</p>
          </div>

          <div className="flex-shrink-0 ml-2">
            {isEditing ? (
              <button 
                onClick={handleSaveProfile}
                className="px-3 py-1.5 bg-brand text-white text-sm font-medium rounded-lg hover:bg-brand-dark"
              >
                저장
              </button>
            ) : (
              <button 
                onClick={() => setIsEditing(true)}
                className="px-3 py-1.5 bg-gray-100 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-200"
              >
                수정
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 mb-6">

        {menuItems.map((item) => (
          <button
            key={item.label}
            onClick={item.action}
            className="flex justify-between items-center bg-white rounded-2xl px-5 py-4 shadow-card hover:bg-gray-50 text-left transition-colors"
          >
            <div>
              <p className="text-base font-medium text-gray-900">{item.label}</p>
              <p className="text-sm text-gray-400 mt-1">{item.desc}</p>
            </div>
            <span className="text-gray-300 text-lg">→</span>
          </button>
        ))}
      </div>

      <div className="mt-auto pt-8">
        <button
          onClick={handleLogout}
          className="w-full py-3.5 text-sm font-medium text-gray-400 rounded-2xl hover:bg-gray-50 transition-colors bg-white shadow-card"
        >
          로그아웃
        </button>
      </div>

      {/* 목표 저축률 설정 모달 */}
      {isTargetRateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md rounded-t-[32px] p-6 pb-12 animate-slide-up">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-900">목표 저축률 설정</h2>
              <button onClick={() => setIsTargetRateModalOpen(false)} className="p-2 text-gray-400 hover:text-gray-600">
                ✕
              </button>
            </div>
            
            <div className="flex flex-col gap-3">
              {TARGET_OPTIONS.map((opt) => {
                const isSelected = targetSavingsRate === opt.rate
                return (
                  <button
                    key={opt.label}
                    onClick={() => handleUpdateTargetRate(opt.rate)}
                    className={`w-full text-left rounded-2xl p-4 transition-all border-2 ${
                      isSelected 
                        ? 'bg-brand/5 border-brand shadow-[0_0_0_4px_rgba(79,70,229,0.1)]' 
                        : 'bg-white border-transparent shadow-sm hover:shadow-md border border-gray-100'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className={`text-lg font-bold ${isSelected ? 'text-brand' : 'text-gray-900'}`}>
                        {opt.label}
                      </span>
                      <span className={`text-lg font-bold ${isSelected ? 'text-brand' : 'text-gray-400'}`}>
                        {opt.rate * 100}%
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// CategorySettings.tsx — 카테고리 관리
// 변경: Supabase 미연결 시 기본 5개 Mock fallback 처리
// ============================================================

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable'
import { getCatBg, getCatColor, COLOR_PALETTE, saveLocalCatColor } from '../lib/colors'


const DEFAULT_CATEGORIES = ['식비', '라이프', '교통', '생활용품', '기타']

interface Category {
  id: string
  name: string
  sort_order: number
}

function mockDefaultCategories(): Category[] {
  return DEFAULT_CATEGORIES.map((name, i) => ({
    id: `default-${i}`,
    name,
    sort_order: i,
  }))
}

function SortableCategoryItem({ cat, editId, editValue, setEditValue, editColor, setEditColor, handleEditSave, setEditId, handleDelete }: any) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cat.id })

  const style = {
    transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
    transition,
    zIndex: isDragging ? 10 : 1,
    opacity: isDragging ? 0.8 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className={`flex items-center gap-3 bg-white rounded-2xl px-4 py-3.5 shadow-card ${isDragging ? 'ring-2 ring-brand' : ''}`}>
      {editId === cat.id ? (
        <div className="flex-1 flex flex-col gap-2">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <input
                value={editValue}
                onChange={e => setEditValue(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleEditSave()}
                autoFocus
                className="w-full text-sm text-gray-800 bg-gray-50 rounded-xl pl-3 pr-16 py-2 outline-none focus:border-brand border border-gray-200"
              />
              {editValue.trim() && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none max-w-[80px] overflow-hidden">
                  <span className={`block truncate text-xs font-medium px-2 py-0.5 rounded-full ${COLOR_PALETTE.find(p => p.color === editColor)?.bg}`}>
                    {editValue.trim()}
                  </span>
                </div>
              )}
            </div>
            <button onClick={handleEditSave} className="text-sm text-brand-dark font-medium px-3 py-2 bg-brand-light rounded-xl hover:bg-teal-100">저장</button>
            {cat.name !== '기타' && (
              <button onClick={() => handleDelete(cat.id)} className="text-sm text-red-500 font-medium px-3 py-2 bg-red-50 rounded-xl hover:bg-red-100">삭제</button>
            )}
            <button onClick={() => setEditId(null)} className="text-sm text-gray-400 px-2 py-2">취소</button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 mt-1 scrollbar-hide">
            {COLOR_PALETTE.map(p => (
              <button
                key={p.color}
                onClick={() => setEditColor(p.color)}
                className={`w-6 h-6 rounded-full flex-shrink-0 border-2 ${editColor === p.color ? 'border-gray-800' : 'border-transparent'}`}
                style={{ backgroundColor: p.color }}
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1">
            <span className={`text-sm font-medium px-2.5 py-1 rounded-full ${getCatBg(cat.name)}`}>
              {cat.name}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => { setEditId(cat.id); setEditValue(cat.name); setEditColor(getCatColor(cat.name)) }}
              className="text-gray-400 hover:text-gray-600 p-2 transition-colors"
              aria-label="수정"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button 
              className="text-gray-300 hover:text-gray-500 p-2 cursor-grab transition-colors touch-none" 
              aria-label="순서 변경"
              {...attributes}
              {...listeners}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default function CategorySettings() {
  const navigate = useNavigate()
  const [categories,   setCategories]   = useState<Category[]>([])
  const [loading,      setLoading]      = useState(true)
  const [newCategory,  setNewCategory]  = useState('')
  const [editId,       setEditId]       = useState<string | null>(null)
  const [editValue,    setEditValue]    = useState('')
  const [editColor,    setEditColor]    = useState(COLOR_PALETTE[0].color)
  const [useMock,      setUseMock]      = useState(false)
  const [newColor,     setNewColor]     = useState(COLOR_PALETTE[0].color)

  useEffect(() => { fetchCategories() }, [])

  async function fetchCategories() {
    setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('no user')

      const { data, error } = await supabase
        .from('user_categories')
        .select('*')
        .eq('user_id', user.id)
        .order('sort_order')

      if (error) throw error

      if (!data || data.length === 0) {
        await initDefaultCategories(user.id)
        fetchCategories()
        return
      }

      setCategories(data)
      setUseMock(false)
    } catch {
      // Supabase 미연결 → Mock fallback
      setCategories(mockDefaultCategories())
      setUseMock(true)
    }
    setLoading(false)
  }

  async function initDefaultCategories(uid: string) {
    await supabase.from('user_categories').insert(
      DEFAULT_CATEGORIES.map((name, i) => ({ user_id: uid, name, sort_order: i }))
    )
  }

  async function handleAdd() {
    const trimmed = newCategory.trim()
    if (!trimmed) return
    if (categories.some(c => c.name === trimmed)) return

    if (useMock) {
      setCategories([...categories, { id: `mock-${Date.now()}`, name: trimmed, sort_order: categories.length }])
      saveLocalCatColor(trimmed, newColor)
      setNewCategory('')
      setNewColor(COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)].color)
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('user_categories')
      .insert({ user_id: user.id, name: trimmed, sort_order: categories.length })
      .select().single()
    if (data) {
      setCategories([...categories, data])
      saveLocalCatColor(trimmed, newColor)
    }
    setNewCategory('')
    setNewColor(COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)].color)
  }

  async function handleDelete(id: string) {
    const cat = categories.find(c => c.id === id)
    if (cat?.name === '기타') return

    if (useMock) {
      setCategories(categories.filter(c => c.id !== id))
      return
    }
    await supabase.from('user_categories').delete().eq('id', id)
    setCategories(categories.filter(c => c.id !== id))
  }

  async function handleEditSave() {
    if (!editId) return
    const trimmed = editValue.trim()
    if (!trimmed) { setEditId(null); return }

    if (useMock) {
      setCategories(categories.map(c => c.id === editId ? { ...c, name: trimmed } : c))
      saveLocalCatColor(trimmed, editColor)
      setEditId(null)
      return
    }
    await supabase.from('user_categories').update({ name: trimmed }).eq('id', editId)
    setCategories(categories.map(c => c.id === editId ? { ...c, name: trimmed } : c))
    saveLocalCatColor(trimmed, editColor)
    setEditId(null)
  }

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) return

    if (active.id !== over.id) {
      const oldIndex = categories.findIndex(c => c.id === active.id)
      const newIndex = categories.findIndex(c => c.id === over.id)
      const newCats = arrayMove(categories, oldIndex, newIndex)
      const updatedCats = newCats.map((c, i) => ({ ...c, sort_order: i }))
      setCategories(updatedCats)

      if (!useMock) {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const updates = updatedCats.map(c => ({ id: c.id, user_id: user.id, name: c.name, sort_order: c.sort_order }))
          await supabase.from('user_categories').upsert(updates)
        }
      }
    }
  }

  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto bg-gray-50 pb-8">

      {/* 헤더 */}
      <div className="bg-white px-4 py-4 border-b border-gray-100 flex items-center sticky top-0 z-10">
        <button onClick={() => navigate(-1)} className="mr-3 text-gray-400 p-1" aria-label="뒤로">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="text-lg font-medium text-gray-900">카테고리 관리</h1>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="px-5 py-20 flex justify-center">
            <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="flex flex-col px-4 py-4 gap-2">
            <DndContext 
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext 
                items={categories.map(c => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {categories.map(cat => (
                  <SortableCategoryItem 
                    key={cat.id} 
                    cat={cat} 
                    editId={editId}
                    editValue={editValue}
                    setEditValue={setEditValue}
                    editColor={editColor}
                    setEditColor={setEditColor}
                    handleEditSave={handleEditSave}
                    setEditId={setEditId}
                    handleDelete={handleDelete}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        )}
      </div>

      {/* 새 카테고리 추가 — 하단 고정 */}
      <div className="px-4 pt-4 pb-6 bg-white border-t border-gray-100">
        <p className="text-xs font-medium text-gray-500 mb-2">새 카테고리 추가</p>
        <div className="flex gap-2 mb-3">
          <div className="flex-1 relative">
            <input
              type="text"
              placeholder="카테고리 이름 입력"
              value={newCategory}
              onChange={e => setNewCategory(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              className="w-full border border-gray-200 bg-gray-50 rounded-xl pl-4 pr-20 py-3 text-sm placeholder-gray-300 outline-none focus:border-brand"
            />
            {newCategory.trim() && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none max-w-[100px] overflow-hidden">
                <span className={`block truncate text-xs font-medium px-2.5 py-1 rounded-full ${COLOR_PALETTE.find(p => p.color === newColor)?.bg}`}>
                  {newCategory.trim()}
                </span>
              </div>
            )}
          </div>
          <button onClick={handleAdd} className="px-5 py-3 bg-brand text-white text-sm rounded-xl font-medium hover:bg-brand-dark transition-colors">
            추가
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          {COLOR_PALETTE.map(p => (
            <button
              key={p.color}
              onClick={() => setNewColor(p.color)}
              className={`w-7 h-7 rounded-full flex-shrink-0 border-2 ${newColor === p.color ? 'border-gray-800' : 'border-transparent'} transition-all`}
              style={{ backgroundColor: p.color }}
            />
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-2 text-center">기타 카테고리는 삭제할 수 없어요</p>
      </div>

    </div>
  )
}

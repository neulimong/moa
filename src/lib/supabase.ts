// ============================================================
// lib/supabase.ts — Supabase 클라이언트 초기화
// src/lib/supabase.ts 위치에 저장
// ============================================================

import { createClient } from '@supabase/supabase-js'

const supabaseUrl  = import.meta.env.VITE_SUPABASE_URL  as string || 'https://dummy.supabase.co'
const supabaseKey  = import.meta.env.VITE_SUPABASE_ANON_KEY as string || 'dummy'

export const supabase = createClient(supabaseUrl, supabaseKey)

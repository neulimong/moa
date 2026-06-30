import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { formatAccountName, formatKoreanMoney, type Account, type AccountType } from '../lib/calc'
import { supabase } from '../lib/supabase'
import { ConfirmModal } from '../components/ui/ConfirmModal'
import { BANK_LIST } from './AccountSettings'
import AmountBottomSheet from '../components/ui/AmountBottomSheet'
import { DayPickerBottomSheet } from '../components/ui/DateBottomSheet'

const calcDueDate = (startDate: string, durationYears: number | null) => {
  if (!startDate || durationYears === null) return null
  const date = new Date(startDate)
  date.setFullYear(date.getFullYear() + durationYears)
  return date.toISOString().split('T')[0]
}

const formatDateKR = (dateStr: string) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const weekDay = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]
  return `${year}년 ${month}월 ${day}일(${weekDay})`
}

const getTodayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const splitIconAndText = (text: string) => {
  if (!text) return { icon: null, rest: '' };
  
  const firstSpaceIdx = text.indexOf(' ');
  if (firstSpaceIdx > 0 && firstSpaceIdx <= 3) {
    const possibleIcon = text.substring(0, firstSpaceIdx);
    if (!/[가-힣a-zA-Z0-9]/.test(possibleIcon)) {
      return { icon: possibleIcon, rest: text.substring(firstSpaceIdx + 1) };
    }
  }

  const match = text.match(/^([\p{Emoji_Presentation}\p{Extended_Pictographic}]+)\s*(.*)$/u);
  if (match) {
    return { icon: match[1], rest: match[2] };
  }

  return { icon: null, rest: text };
}

const getChosung = (str: string) => {
  const CHOSUNG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  let result = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i) - 44032;
    if (code > -1 && code < 11172) {
      result += CHOSUNG[Math.floor(code / 588)];
    } else {
      result += str.charAt(i);
    }
  }
  return result;
}

const matchSearch = (target: string, query: string) => {
  if (!query) return true;
  const isChosungOnly = /^[ㄱ-ㅎ\s]+$/.test(query);
  if (isChosungOnly) {
    return getChosung(target).includes(query);
  }
  return target.toLowerCase().includes(query.toLowerCase());
}

const FIXED_CATEGORIES = [
  { name: '교통비', icon: '🚌', color: 'bg-[#FFF3E0]' },
  { name: '공과금', icon: '🧾', color: 'bg-[#E8F5E9]' },
  { name: '보험비', icon: '🛡️', color: 'bg-[#E3F2FD]' },
  { name: '구독료', icon: '📺', color: 'bg-[#FFEBEE]' },
  { name: '취미', icon: '🎮', color: 'bg-[#F3E5F5]' },
  { name: '렌탈료', icon: '💧', color: 'bg-[#E0F7FA]' },
  { name: '통신비', icon: '📱', color: 'bg-[#FFFDE7]' },
  { name: '월세', icon: '🏠', color: 'bg-[#E8EAF6]' },
  { name: '대출', icon: '🏦', color: 'bg-[#FCE4EC]' },
  { name: '이자', icon: '💸', color: 'bg-[#E8F5E9]' },
  { name: '할부금', icon: '💳', color: 'bg-[#E0F2F1]' },
  { name: '+추가', icon: '➕', color: 'bg-gray-100' },
]

export default function FinanceStructure() {
  const navigate = useNavigate()
  const location = useLocation()
  
  const [structure, setStructure] = useState({
    incomes: [] as any[],
    fixedExpenses: [] as any[],
    savings: [] as any[],
    variableBudgets: [] as any[]
  })
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'재정구조'|'이체 플랜'>('재정구조')
  const [nickname, setNickname] = useState('고객')
  const [targetSavingsRate, setTargetSavingsRate] = useState<number>(0.5)

  // Transfer Plan Onboarding states
  const [planStep, setPlanStep] = useState<'s0'|'s1'|'s2'|'s3'|'s4'>('s4')
  const [onboardingBank, setOnboardingBank] = useState('')
  const [onboardingNick, setOnboardingNick] = useState('')
  const [onboardingType, setOnboardingType] = useState<'income'|'expense'>('income')
  const [selectedPlanItems, setSelectedPlanItems] = useState<{id: string, category: string}[]>([])
  const [isSubmittingPlan, setIsSubmittingPlan] = useState(false)
  const [isPlanEditMode, setIsPlanEditMode] = useState(false)
  const [deletePlanTarget, setDeletePlanTarget] = useState<string | null>(null)

  // 비상금 상태
  const [emergencyBalance, setEmergencyBalance] = useState(0)
  const [emergencyGoal, setEmergencyGoal] = useState<number | null>(null)
  const [showEmergencyBalanceSheet, setShowEmergencyBalanceSheet] = useState(false)
  const [showEmergencyGoalSheet, setShowEmergencyGoalSheet] = useState(false)
  const [showEmergencyAddSheet, setShowEmergencyAddSheet] = useState(false)
  const [showEmergencySourceSheet, setShowEmergencySourceSheet] = useState(false)
  const [emergencyAddSource, setEmergencyAddSource] = useState<'income' | 'extra'>('extra')
  const [isFirstEmergencyVisit, setIsFirstEmergencyVisit] = useState(false)

  // 항목명 추천 관련 상태
  const [recentNames, setRecentNames] = useState<Record<string, string[]>>({
    incomes: [],
    fixedExpenses: [],
    savings: [],
    variableBudgets: []
  })
  const [isNameFocused, setIsNameFocused] = useState(false)
  const [currentDate, setCurrentDate] = useState(() => {
    const d = new Date()
    return { year: d.getFullYear(), month: d.getMonth() + 1 }
  })

  useEffect(() => {
    const stored = localStorage.getItem('recentItemNames')
    if (stored) {
      try {
        setRecentNames(JSON.parse(stored))
      } catch (e) {}
    }
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    fetchData()
    if (location.state?.openAddFixed) {
      setTimeout(() => openAddItemSheet('fixedExpenses'), 100)
    }
    
    if (location.state?.tab) {
      setActiveTab(location.state.tab as any)
    } else {
      const searchParams = new URLSearchParams(location.search)
      const tabParam = searchParams.get('tab')
      if (tabParam === '재정구조' || tabParam === '이체 플랜') {
        setActiveTab(tabParam as any)
      }
    }

    if (location.state?.scrollTo) {
      setTimeout(() => {
        const el = document.getElementById(location.state.scrollTo)
        if (el) {
          const y = el.getBoundingClientRect().top + window.pageYOffset - 80
          window.scrollTo({ top: y, behavior: 'smooth' })
        }
      }, 300)
    }
  }, [location.state, location.search, currentDate])

  async function fetchData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setNickname(user.user_metadata?.nickname || user.user_metadata?.name || user.user_metadata?.full_name || '고객')
    setTargetSavingsRate(user.user_metadata?.target_savings_rate || 0.5)
    const storedBalance = user.user_metadata?.emergency_balance ?? -1
    const storedGoal = user.user_metadata?.emergency_goal ?? null
    setEmergencyGoal(storedGoal)
    if (storedBalance === -1) {
      setIsFirstEmergencyVisit(true)
      setEmergencyBalance(0)
    } else {
      setEmergencyBalance(storedBalance)
      setIsFirstEmergencyVisit(false)
    }

    const year = currentDate.year
    const month = currentDate.month

    const [accData, inc, fix, varb] = await Promise.all([
      supabase.from('accounts').select('*').eq('user_id', user.id),
      supabase.from('income_items').select('*').eq('user_id', user.id).eq('year', year).eq('month', month),
      supabase.from('fixed_expenses').select('*').eq('user_id', user.id).eq('year', year).eq('month', month),
      supabase.from('variable_budgets').select('*').eq('user_id', user.id).eq('year', year).eq('month', month),
    ])

    const accs = (accData.data || []).map(a => ({
      id: a.id,
      type: a.type as AccountType,
      bank: a.bank,
      number: a.number || '',
      nickname: a.nickname || '',
      amount: a.amount || 0,
      current_balance: a.current_balance || 0,
      start_date: a.start_date,
      due_date: a.due_date,
    }))

    setAccounts(accs)
    if (accs.filter(a => a.type === 'income' || a.type === 'expense').length === 0) {
      setPlanStep('s0')
    }

    const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
    let changed = false
    const activeLabels = new Set(accs.map(a => a.bank + (a.nickname ? ` · ${a.nickname}` : '')))
    for (const [itemId, linkedAcc] of Object.entries(localLinks)) {
      if (!activeLabels.has(linkedAcc as string)) {
        delete localLinks[itemId]
        changed = true
      }
    }
    if (changed) {
      localStorage.setItem('transfer_plans', JSON.stringify(localLinks))
    }

    // 임시 로컬 저장소 값 가져오기 (Supabase 연결 전 UI 테스트용)
    const localRecurring = JSON.parse(localStorage.getItem('tempRecurringItems') || '{}')

    const mapAccountToItem = (a: any) => {
      let durationMode: '1' | '3' | '5' | 'none' | 'custom' | null = null
      let customDuration: number | '' = ''
      if (!a.due_date) {
        durationMode = 'none'
      } else if (a.start_date && a.due_date) {
        const sd = new Date(a.start_date)
        const ed = new Date(a.due_date)
        const diffYears = Math.round((ed.getTime() - sd.getTime()) / (1000 * 60 * 60 * 24 * 365))
        if (diffYears === 1) durationMode = '1'
        else if (diffYears === 3) durationMode = '3'
        else if (diffYears === 5) durationMode = '5'
        else {
          durationMode = 'custom'
          customDuration = diffYears
        }
      }

      return {
        id: a.id,
        name: a.nickname || a.bank,
        bank: a.bank,
        amount: a.amount || 0,
        current_balance: a.current_balance || 0,
        account: localLinks[a.id] || '',
        type: a.type,
        day_of_month: a.due_date ? parseInt(a.due_date.split('-')[2], 10) : 1,
        start_date: a.start_date || getTodayStr(),
        durationMode,
        customDuration,
        is_recurring: localRecurring[a.id] ?? a.is_recurring ?? false,
      }
    }

    const savingsFromAccounts = accs
      .filter(a => a.type === 'saving' || a.type === 'investment')
      .map(mapAccountToItem)

    const emergenciesFromAccounts = accs
      .filter(a => a.type === 'emergency')
      .map(mapAccountToItem)

    // linked_account_id to account label
    const mapItems = (items: any[]) => items.map(item => {
      const linkedAcc = item.linked_account_id ? accs.find(a => a.id === item.linked_account_id) : null
      return {
        ...item,
        account: localLinks[item.id] || (linkedAcc ? formatAccountName(linkedAcc) : (item.account || '')),
        is_recurring: localRecurring[item.id] ?? item.is_recurring ?? false
      }
    })

    const loanFixedExpenses = accs
      .filter(a => a.type === 'loan' && a.number === 'is_fixed:true')
      .map(a => {
        const dayStr = a.start_date ? new Date(a.start_date).getDate() : 1
        return {
          id: `loan_${a.id}`,
          name: `[대출 상환] ${a.nickname || a.bank || ''}`.trim(),
          amount: a.amount || 0,
          account: a.bank || '',
          day_of_month: dayStr,
          is_loan: true
        }
      })

    setStructure({
      incomes: mapItems(inc.data || []),
      fixedExpenses: [...mapItems(fix.data || []), ...loanFixedExpenses],
      savings: savingsFromAccounts,
      variableBudgets: mapItems(varb.data || [])
    })
    setLoading(false)
  }

  const confirmDeletePlanAccount = async () => {
    if (!deletePlanTarget) return
    
    const accToDelete = accounts.find(a => a.id === deletePlanTarget)
    if (accToDelete) {
      const accLabel = accToDelete.bank + (accToDelete.nickname ? ` · ${accToDelete.nickname}` : '')
      
      const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
      let changed = false
      for (const [itemId, linkedAcc] of Object.entries(localLinks)) {
        if (linkedAcc === accLabel) {
          delete localLinks[itemId]
          changed = true
        }
      }
      if (changed) {
        localStorage.setItem('transfer_plans', JSON.stringify(localLinks))
      }
    }
    
    await supabase.from('accounts').delete().eq('id', deletePlanTarget)
    await fetchData()
    setDeletePlanTarget(null)
  }

  const handleUnlinkItem = async (item: any) => {
    if (!window.confirm(`'${item.name}' 항목의 연결을 해제하시겠습니까?`)) return
    
    const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
    if (localLinks[item.id]) {
      delete localLinks[item.id]
      localStorage.setItem('transfer_plans', JSON.stringify(localLinks))
    }
    
    await fetchData()
  }

  const handleRenameAccount = async (acc: any, oldLabel: string, newLabel: string) => {
    await supabase.from('accounts').update({ bank: newLabel, nickname: '' }).eq('id', acc.id)
    
    const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
    let changed = false
    for (const [itemId, linkedAcc] of Object.entries(localLinks)) {
      if (linkedAcc === oldLabel) {
        localLinks[itemId] = newLabel
        changed = true
      }
    }
    if (changed) {
      localStorage.setItem('transfer_plans', JSON.stringify(localLinks))
    }
    
    await fetchData()
  }

  // ==========================================
  // 통장 추가 모달 상태
  // ==========================================
  const [isAccountSheetOpen, setIsAccountSheetOpen] = useState(false)
  const [newType, setNewType] = useState<AccountType>('deposit')
  const [newBank, setNewBank] = useState('')
  const [newNickname, setNewNickname] = useState('')
  const [newAmount, setNewAmount] = useState('')
  const [newCurrentBalance, setNewCurrentBalance] = useState('')
  const [newStartDate, setNewStartDate] = useState('')
  const [newDueDate, setNewDueDate] = useState('')
  const [isSavingAccount, setIsSavingAccount] = useState(false)
  const [isBankSelectorOpen, setIsBankSelectorOpen] = useState(false)
  const [isCustomBank, setIsCustomBank] = useState(false)

  function openAccountSheet() {
    setIsAccountSheetOpen(true)
  }
  function closeAccountSheet() {
    setIsAccountSheetOpen(false)
    setNewType('deposit')
    setNewBank('')
    setIsCustomBank(false)
    setNewNickname('')
    setNewAmount('')
    setNewCurrentBalance('')
    setNewStartDate('')
    setNewDueDate('')
  }
  function handleAmountInput(val: string, setter: (v: string) => void) {
    setter(val.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ','))
  }

  async function handleAddAccount() {
    if (!newBank.trim()) return
    setIsSavingAccount(true)
    
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const payload = {
      user_id: user.id,
      type: newType,
      bank: newBank.trim(),
      nickname: newNickname.trim() || null,
      amount: newAmount ? parseInt(newAmount.replace(/,/g, '')) : null,
      current_balance: newCurrentBalance ? parseInt(newCurrentBalance.replace(/,/g, '')) : null,
      start_date: newStartDate || null,
      due_date: newDueDate || null
    }

    const { data, error } = await supabase.from('accounts').insert(payload).select().single()
    
    setIsSavingAccount(false)
    if (!error && data) {
      const newAcc: Account = {
        id: data.id,
        type: data.type as AccountType,
        bank: data.bank,
        number: data.number || '',
        nickname: data.nickname || '',
        amount: data.amount || 0,
        current_balance: data.current_balance || 0,
        start_date: data.start_date,
        due_date: data.due_date
      }
      setAccounts(prev => [...prev, newAcc])
      setItemAccount(formatAccountName(newAcc))
      closeAccountSheet()
    }
  }

  // ==========================================
  // 항목(Item) 바텀시트 상태
  // ==========================================
  const [isItemSheetOpen, setIsItemSheetOpen] = useState(false)
  const [itemCategory, setItemCategory] = useState<keyof typeof structure>('incomes')
  const [itemEditId, setItemEditId] = useState<string | null>(null)
  const [itemSelectedCategory, setItemSelectedCategory] = useState<string | null>(null)
  
  const [itemAssetType, setItemAssetType] = useState<AccountType>('saving')
  const [itemName, setItemName] = useState('')
  const [itemAmount, setItemAmount] = useState('')
  const [itemIsRecurring, setItemIsRecurring] = useState(false)
  const [itemCurrentBalance, setItemCurrentBalance] = useState('')
  const [itemAccount, setItemAccount] = useState('')
  const [itemDay, setItemDay] = useState<number>(15)
  const [itemStartDate, setItemStartDate] = useState('')
  const [itemDurationMode, setItemDurationMode] = useState<'1' | '3' | '5' | 'none' | 'custom'>('none')
  const [itemCustomDuration, setItemCustomDuration] = useState('')
  const [isAccountLinked, setIsAccountLinked] = useState(false)
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [isAmountSheetOpen, setIsAmountSheetOpen] = useState(false)
  const [isBalanceSheetOpen, setIsBalanceSheetOpen] = useState(false)
  const [isDaySheetOpen, setIsDaySheetOpen] = useState(false)
  
  const [isEditMode, setIsEditMode] = useState(false)
  
  // 삭제 확인 모달
  const [deleteTarget, setDeleteTarget] = useState<{ category: keyof typeof structure; id: string } | null>(null)

  const [activeDetailCategory, setActiveDetailCategory] = useState<keyof typeof structure | null>(null)

  function openAddItemSheet(defaultCategory: keyof typeof structure = 'incomes') {
    setItemEditId(null)
    setItemCategory(defaultCategory)
    setItemSelectedCategory(null)
    setItemAssetType('saving')
    setItemName('')
    setItemAmount('')
    setItemCurrentBalance('')
    setItemAccount('')
    setIsAccountLinked(true)
    setItemDay(15)
    setItemStartDate(getTodayStr())
    setItemDurationMode('none')
    setItemCustomDuration('')
    setIsAccountDropdownOpen(false)
    setItemIsRecurring(false)
    setIsItemSheetOpen(true)
  }

  function openEditItemSheet(category: keyof typeof structure, item: any) {
    setItemEditId(item.id)
    setItemCategory(category)
    setItemAssetType(item.type || 'saving')

    let parsedName = item.name || ''
    let parsedCat = null
    if (category === 'fixedExpenses') {
      const match = FIXED_CATEGORIES.find(c => parsedName.startsWith(c.icon + ' '))
      if (match) {
        parsedCat = match.name
        parsedName = parsedName.replace(new RegExp(`^${match.icon} `), '')
      }
    } else if (category === 'incomes') {
      parsedName = parsedName.replace(/^(💵|💰) /, '')
    } else if (category === 'savings') {
      parsedName = parsedName.replace(/^(📈|🐖|💵|💰) /, '')
    } else if (category === 'variableBudgets') {
      parsedName = parsedName.replace(/^💳 /, '')
    } else if (category === 'emergencies') {
      parsedName = parsedName.replace(/^🚨 /, '')
    }
    setItemName(parsedName)
    setItemSelectedCategory(parsedCat)
    setItemAmount(item.amount ? item.amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '')
    setItemCurrentBalance(item.current_balance ? item.current_balance.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '')
    setItemAccount(item.account || '')
    setIsAccountLinked(!!item.account)
    setItemDay(item.day_of_month || 1)
    setItemStartDate(item.start_date || getTodayStr())
    setItemDurationMode(item.durationMode || 'none')
    setItemCustomDuration(item.customDuration ? item.customDuration.toString() : '')
    setIsAccountDropdownOpen(false)
    setItemIsRecurring(item.is_recurring || false)
    setIsItemSheetOpen(true)
  }

  function closeItemSheet() {
    setIsItemSheetOpen(false)
  }

  async function handleSaveItem() {
    let finalItemName = itemName.trim()
    if (!finalItemName && itemCategory !== 'variableBudgets') return // 생활비는 이름 필수아님
    if (itemCategory === 'variableBudgets' && !finalItemName) {
      finalItemName = '생활비 예산'
      setItemName(finalItemName)
    }

    if (itemCategory === 'fixedExpenses' && itemSelectedCategory) {
      const match = FIXED_CATEGORIES.find(c => c.name === itemSelectedCategory)
      if (match && !finalItemName.startsWith(match.icon)) {
        finalItemName = `${match.icon} ${finalItemName.replace(new RegExp(`^${match.icon} `), '')}`
      }
    } else if (itemCategory === 'incomes') {
      finalItemName = `💵 ${finalItemName.replace(/^(💵|💰) /, '')}`
    } else if (itemCategory === 'savings') {
      finalItemName = `💰 ${finalItemName.replace(/^(📈|🐖|💵|💰) /, '')}`
    } else if (itemCategory === 'variableBudgets') {
      if (!finalItemName.startsWith('💳 ')) finalItemName = `💳 ${finalItemName}`
    }

    setIsSavingItem(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    
    const numAmount = itemAmount ? parseInt(itemAmount.replace(/,/g, '')) : null
    const accId = (accounts.find(a => formatAccountName(a) === itemAccount)?.id) || null

    try {
      let savedItemId = itemEditId

      if (itemCategory === 'incomes') {
        const payload = { user_id: user.id, year, month, name: finalItemName, amount: numAmount, day_of_month: itemDay, linked_account_id: accId }
        if (itemEditId) {
          await supabase.from('income_items').update(payload).eq('id', itemEditId)
        } else {
          const res = await supabase.from('income_items').insert(payload).select().single()
          if (res.data) savedItemId = res.data.id
        }
      } else if (itemCategory === 'fixedExpenses') {
        const payload = { user_id: user.id, year, month, name: finalItemName, amount: numAmount, day_of_month: itemDay, linked_account_id: accId }
        if (itemEditId) {
          await supabase.from('fixed_expenses').update(payload).eq('id', itemEditId)
        } else {
          const res = await supabase.from('fixed_expenses').insert(payload).select().single()
          if (res.data) savedItemId = res.data.id
        }
      } else if (itemCategory === 'variableBudgets') {
        const payload = { user_id: user.id, year, month, name: finalItemName, amount: numAmount, linked_account_id: accId }
        if (itemEditId) await supabase.from('variable_budgets').update(payload).eq('id', itemEditId)
        else await supabase.from('variable_budgets').insert(payload)
      } else if (itemCategory === 'savings') {
        const numCurrentBalance = itemCurrentBalance ? parseInt(itemCurrentBalance.replace(/,/g, '')) : null
        const payload: any = { user_id: user.id, type: itemAssetType, bank: finalItemName, nickname: finalItemName, amount: numAmount, current_balance: numCurrentBalance }
        if (itemDay) payload.due_date = `2026-06-${String(itemDay).padStart(2, '0')}`
        if (itemEditId) {
          await supabase.from('accounts').update(payload).eq('id', itemEditId)
        } else {
          const res = await supabase.from('accounts').insert(payload).select().single()
          if (res.data) savedItemId = res.data.id
        }
      }
      
      // Supabase 연결 전 UI 테스트를 위한 로컬 저장
      if (itemCategory !== 'variableBudgets') {
        const targetId = savedItemId || 'temp_' + Date.now()
        const localRecurring = JSON.parse(localStorage.getItem('tempRecurringItems') || '{}')
        localRecurring[targetId] = itemIsRecurring
        localStorage.setItem('tempRecurringItems', JSON.stringify(localRecurring))
      }

      // 추천 항목에 추가
      const strippedName = splitIconAndText(finalItemName).rest.trim()
      if (strippedName) {
        const currentList = recentNames[itemCategory] || []
        const updatedCat = [strippedName, ...currentList.filter((n: string) => n !== strippedName)].slice(0, 20)
        const newRecent = { ...recentNames, [itemCategory]: updatedCat }
        setRecentNames(newRecent)
        localStorage.setItem('recentItemNames', JSON.stringify(newRecent))
      }

      await fetchData()
      closeItemSheet()
    } catch (e) {
      console.error(e)
    } finally {
      setIsSavingItem(false)
    }
  }

  async function handleDeleteItem() {
    if (!deleteTarget) return
    setIsSavingItem(true)
    
    try {
      const table = deleteTarget.category === 'incomes' ? 'income_items'
                  : deleteTarget.category === 'fixedExpenses' ? 'fixed_expenses'
                  : deleteTarget.category === 'variableBudgets' ? 'variable_budgets'
                  : 'accounts'
                  
      await supabase.from(table).delete().eq('id', deleteTarget.id)
      await fetchData()
      
      // 만약 바텀시트에서 수정 중 삭제를 누른 경우라면 바텀시트도 닫기
      if (itemEditId === deleteTarget.id) {
        closeItemSheet()
      }
    } catch (e) {
      console.error(e)
    } finally {
      setIsSavingItem(false)
      setDeleteTarget(null)
    }
  }

  // ==========================================
  // Render
  // ==========================================

  // ==========================================
  // 비상금 헬퍼
  // ==========================================
  async function saveEmergencyData(balance: number, goal: number | null) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.auth.updateUser({
      data: {
        emergency_balance: balance,
        emergency_goal: goal,
      }
    })
  }

  async function handleAddEmergency(amount: number) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const newBalance = emergencyBalance + amount
    await supabase.auth.updateUser({
      data: { emergency_balance: newBalance }
    })
    setEmergencyBalance(newBalance)
    
    if (emergencyAddSource === 'income') {
      const today = new Date()
      const dString = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`
      
      const payload: any = { 
        user_id: user.id, 
        type: 'saving', 
        bank: '비상금', 
        nickname: '[단건] 비상금 추가', 
        amount: amount, 
        current_balance: 0,
        start_date: dString,
        due_date: dString
      }
      
      const res = await supabase.from('accounts').insert(payload).select().single()
      
      if (res.data) {
        const localRecurring = JSON.parse(localStorage.getItem('tempRecurringItems') || '{}')
        localRecurring[res.data.id] = false
        localStorage.setItem('tempRecurringItems', JSON.stringify(localRecurring))
        
        // 로컬 상태 즉각 갱신
        setAccounts(prev => [...prev, {
          id: res.data.id,
          type: 'saving',
          bank: '비상금',
          number: '',
          nickname: '[단건] 비상금 추가',
          amount: amount,
          current_balance: 0,
          start_date: dString,
          due_date: dString
        }])
      }
    }
    
    setShowEmergencyAddSheet(false)
  }

  function renderEmergencyCard() {
    const totalIncome = structure.incomes.reduce((s: number, i: any) => s + (i.amount || 0), 0)
    const goalAmount = emergencyGoal !== null ? emergencyGoal : totalIncome
    const currentBalance = emergencyBalance
    const pct = goalAmount > 0 ? Math.min(Math.round((currentBalance / goalAmount) * 100), 100) : 0
    const isComplete = currentBalance >= goalAmount && goalAmount > 0
    const isGoalManual = emergencyGoal !== null
    const hasSetBalance = !isFirstEmergencyVisit

    return (
      <div id="emergency-card" className="bg-white rounded-2xl overflow-hidden shadow-card">
        {/* 헤더 */}
        <div className="flex justify-between items-center px-4 py-[13px] border-b border-gray-100">
          <span className="text-[14px] font-bold tracking-wide text-gray-800 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
            비상금
          </span>
          {hasSetBalance && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowEmergencyBalanceSheet(true)}
                className="text-[12px] font-semibold text-gray-400 hover:text-gray-600 transition-colors"
              >
                잔액 수정
              </button>
              <button
                onClick={() => setShowEmergencyGoalSheet(true)}
                className="text-[12px] font-semibold text-gray-400 hover:text-gray-600 transition-colors"
              >
                목표 수정
              </button>
            </div>
          )}
        </div>

        {/* 최초 미설정 상태 */}
        {!hasSetBalance ? (
          <div className="px-4 py-5">
            <div className="flex items-start gap-3 bg-amber-50 rounded-xl p-3.5 mb-4 border border-amber-100">
              <span className="text-[18px] mt-0.5">💡</span>
              <div>
                <p className="text-[13px] font-bold text-amber-800 mb-0.5">비상금은 월급만큼 모아두세요!</p>
                <p className="text-[12px] text-amber-700 leading-relaxed">예상치 못한 지출에 대비하는 가장 기본적인 재테크예요. 지금 비상금이 얼마나 있는지 알려주세요.</p>
              </div>
            </div>
            <button
              onClick={() => setShowEmergencyBalanceSheet(true)}
              className="w-full flex items-center justify-center gap-1.5 py-3.5 bg-amber-400 rounded-xl hover:bg-amber-500 transition-colors"
            >
              <span className="text-[13px] font-bold text-white">현재 비상금 잔액 입력하기</span>
            </button>
          </div>
        ) : (
          <>
            {/* 게이지 영역 */}
            <div className="px-4 py-4">
              {isComplete ? (
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-[15px] font-extrabold text-amber-500">🎉 비상금 완성!</span>
                </div>
              ) : (
                <div className="flex justify-between items-end mb-1.5">
                  <span className="text-[12px] text-gray-400 font-medium">
                    목표 {goalAmount > 0 ? goalAmount.toLocaleString() : '-'}원 {isGoalManual ? '(직접 설정)' : '(월급 기준)'}
                  </span>
                  <span className="text-[12px] font-bold text-amber-500">{pct}%</span>
                </div>
              )}

              {/* 프로그레스 바 */}
              <div className="bg-gray-100 rounded-full h-2 mb-3 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${isComplete ? 'bg-amber-400' : 'bg-amber-300'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* 현재 잔액 */}
              <div className="flex justify-between text-[13px]">
                <span className="text-gray-500 font-medium">현재 잔액</span>
                <span className="font-bold text-gray-900">{currentBalance.toLocaleString()}원</span>
              </div>

              {isComplete && !isGoalManual && (
                <p className="text-[11px] text-gray-400 mt-2">목표를 더 높이고 싶다면 [목표 수정]을 눌러요!</p>
              )}
            </div>

            {/* 추가 버튼 */}
            <div className="px-4 pb-4 pt-2">
              <button
                onClick={() => setShowEmergencySourceSheet(true)}
                className="w-full flex items-center justify-center gap-1.5 py-3.5 bg-white border-[1.5px] border-dashed border-gray-300 rounded-xl hover:border-amber-400 hover:bg-amber-50/50 transition-colors"
              >
                <div className="text-amber-500 flex items-center justify-center text-[16px] leading-none pb-[1px]">+</div>
                <span className="text-[13px] font-bold text-amber-500">비상금 채우기</span>
              </button>
            </div>
          </>
        )}
      </div>
    )
  }
  function renderEditableBox(title: string, list: any[], category: keyof typeof structure, color: 'blue' | 'red') {
    const currentTotalIncome = structure.incomes.reduce((s, i) => s + (i.amount || 0), 0)
    const totalAmount = list.reduce((sum, item) => sum + (item.amount || 0), 0);
    const incForPct = currentTotalIncome || 1;
    const totalColorClass = color === 'blue' ? 'text-brand' : 'text-rose-500';
    const cardId = category === 'variableBudgets' ? 'variable-budgets-card' : `${category}-card`;

    return (
      <div id={cardId} className="bg-white rounded-2xl overflow-hidden shadow-card">
        <div className="flex justify-between items-center px-4 py-[13px] border-b border-gray-100">
          <span className="text-[14px] font-bold tracking-wide text-gray-800 flex items-center gap-1.5">
            {title === '수입' && <span className="w-2.5 h-2.5 rounded-full bg-blue-800"></span>}
            {title === '저축' && <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>}
            {title === '고정지출' && <span className="w-2.5 h-2.5 rounded-full bg-blue-400"></span>}
            {title === '생활비' && <span className="w-2.5 h-2.5 rounded-full bg-blue-200"></span>}
            {title === '비상금' && <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>}
            {title}
          </span>
          <span className="text-[14px] font-bold text-gray-800">{totalAmount.toLocaleString()}원</span>
        </div>
        
        <div>
          {list.length > 0 ? (
            list.map(item => {
              const itemPct = category === 'incomes' ? null : Math.round(((item.amount || 0) / incForPct) * 100);
              let { icon, rest } = splitIconAndText(item.name || '');
              if (!icon) {
                if (category === 'incomes') icon = '💵';
                else if (category === 'savings') icon = '💰';
                else if (category === 'variableBudgets') icon = '💳';
                else if (category === 'fixedExpenses') {
                  const match = FIXED_CATEGORIES.find(c => c.name === rest);
                  icon = match ? match.icon : '🧾';
                }
              }
              return (
              <div key={item.id} className="flex justify-between items-center px-4 py-[13px] border-b border-gray-100 last:border-b-0 group">
                <div className="flex items-center gap-1.5 max-w-[65%]">
                  {icon && (
                    <span className="text-[18px] shrink-0 leading-none">{icon}</span>
                  )}
                  <div className="flex flex-col gap-0">
                    <span className="text-[14px] leading-tight font-medium text-gray-900 truncate flex items-center gap-1.5">

                      {rest}
                      {/* 수정/삭제 버튼 */}
                      {item.is_loan ? (
                        <button
                          onClick={() => {
                            window.alert('이 항목은 [대출 관리]에서 관리됩니다. 마이 탭 > 대출 관리 메뉴를 이용해주세요.')
                            navigate('/settings/loans')
                          }}
                          className="p-0.5 text-gray-300 hover:text-gray-500 transition-colors shrink-0"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                          </svg>
                        </button>
                      ) : (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button onClick={() => openEditItemSheet(category, item)} className="p-0.5 text-gray-300 hover:text-gray-500 transition-colors" aria-label="수정">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                          <button onClick={() => setDeleteTarget({ category: category, id: item.id })} className="p-0.5 text-red-300 hover:text-red-500 transition-colors" aria-label="삭제">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(item.is_recurring || category === 'fixedExpenses') && item.name !== '비정기 수입' && (
                        <span className="bg-gray-100 text-gray-800 px-1.5 py-[2px] rounded-[4px] text-[10px] font-medium leading-none">매월 반복</span>
                      )}
                      {category !== 'variableBudgets' && item.name !== '비정기 수입' && (
                        <span className="text-[11px] text-gray-800 truncate">
                          {(item.is_recurring || category === 'fixedExpenses') 
                            ? `· ${item.day_of_month || 1}일` 
                            : `${item.day_of_month || 1}일`}
                        </span>
                      )}
                      {category === 'variableBudgets' && (
                        <span className="text-[11px] text-gray-800 truncate">이번 달 목표 한도</span>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="text-right shrink-0">
                  <p className="font-medium text-gray-900 text-[14px]">{item.amount?.toLocaleString() || 0}원</p>
                </div>
              </div>
            )})
          ) : (
            <div className="py-6 text-center text-[13px] text-gray-400">
              내역 없음
            </div>
          )}
        </div>

        {!(category === 'variableBudgets' && list.length >= 1) && (
          <div className="px-4 pb-4 pt-2">
            <button 
              onClick={() => openAddItemSheet(category)}
              className="w-full flex items-center justify-center gap-1.5 py-3.5 bg-white border-[1.5px] border-dashed border-gray-300 rounded-xl hover:border-brand hover:bg-brand/5 transition-colors"
            >
              <div className="text-brand flex items-center justify-center text-[16px] leading-none pb-[1px]">+</div>
              <span className="text-[13px] font-bold text-brand">{title} 추가</span>
            </button>
          </div>
        )}
      </div>
    )
  }

  const totalIncome = structure.incomes.reduce((s, i) => s + (i.amount || 0), 0)
  const totalFixed = structure.fixedExpenses.reduce((s, i) => s + (i.amount || 0), 0)
  const totalSavings = structure.savings.reduce((s, i) => s + (i.amount || 0), 0)
  const totalVariable = structure.variableBudgets.reduce((s, i) => s + (i.amount || 0), 0)
  const remaining = totalIncome - totalFixed - totalSavings - totalVariable

  const getRecommendations = () => {
    const fromStructure = (structure[itemCategory as keyof typeof structure] || [])
      .map((item: any) => splitIconAndText(item.name || '').rest.trim())
      .filter(Boolean)
    
    const fromRecent = recentNames[itemCategory] || []
    const combined = Array.from(new Set([...fromStructure, ...fromRecent]))
    
    if (!itemName.trim()) return combined.slice(0, 5)
    
    return combined.filter((rec: string) => matchSearch(rec, itemName.trim())).slice(0, 5)
  }
  const filteredRecommendations = getRecommendations()

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 max-w-md mx-auto pb-20 pt-4">

      {loading ? (
        <div className="flex-1 flex justify-center items-center">
          <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : (
      <div className="px-4 flex flex-col gap-2 pb-10">
        
        {/* 광고 배너 영역 */}
        <div className="bg-blue-50 rounded-2xl p-4 flex justify-between items-center relative overflow-hidden cursor-pointer shadow-sm border border-blue-100 mt-2">
          <div className="relative z-10">
            <p className="text-blue-900 font-bold text-[15px] mb-1 leading-tight tracking-tight">청년미래적금<br />6월 신청 오픈</p>
            <p className="text-blue-700 text-[13px] flex items-center gap-1">지금 바로 확인하기 <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg></p>
          </div>
          <div className="text-4xl relative z-10 opacity-90 drop-shadow-sm">🏢</div>
          <div className="absolute -right-4 -bottom-4 text-6xl opacity-10 pointer-events-none">✨</div>
        </div>

        {/* 탭 네비게이션 */}
        <div className="flex w-full mt-3 border-b border-gray-200">
          {['재정구조', '이체 플랜'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`flex-1 py-3.5 text-[15px] font-bold text-center transition-colors relative ${
                activeTab === tab
                  ? 'text-brand-dark'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              {tab}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 w-full h-[3px] bg-brand-dark rounded-t-full" />
              )}
            </button>
          ))}
        </div>

        {activeTab === '재정구조' && (
          <div className="pt-4 animate-fade-in">
        <div className="flex justify-between items-center mb-1 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900 tracking-tight">
              {currentDate.month}월 재정구조
            </h2>
          </div>
        </div>
        <p className="text-[12px] text-gray-500 px-1 mb-4">이번 달 내 예산 계획표예요. 내게 딱 맞게 설계해 보세요.</p>

        {/* 진행률 리스트 카드 (원형 그래프 삭제됨) */}
        {totalIncome > 0 && (
          <div className="mb-6 animate-fade-in">


            {(() => {
              const pSav = Math.round((totalSavings / totalIncome) * 100) || 0
              const pFix = Math.round((totalFixed / totalIncome) * 100) || 0
              const pLiv = Math.round((totalVariable / totalIncome) * 100) || 0
              const rem = Math.max(0, totalIncome - totalSavings - totalFixed - totalVariable)
              const pRem = Math.round((rem / totalIncome) * 100) || 0
              return (
                <div className="bg-white rounded-2xl p-4 shadow-card flex flex-col justify-center gap-3.5">
                  <h3 className="text-[14px] font-bold text-gray-900 mb-1">한 눈에 요약</h3>
                  {/* 수입 */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[12px] text-gray-700 font-medium">
                        <span className="w-2 h-2 rounded-full bg-blue-800" />
                        수입
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-[11px] text-gray-400">100%</span>
                        <span className="text-[13px] font-bold text-gray-800 tabular-nums">{totalIncome.toLocaleString()}원</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
                      <div className="h-full bg-blue-800 transition-all rounded-full" style={{ width: `100%` }} />
                    </div>
                  </div>
                  {/* 저축 */ }
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[12px] text-gray-700 font-medium">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        저축
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-[11px] text-gray-400">{pSav}%</span>
                        <span className="text-[13px] font-bold text-gray-800 tabular-nums">{totalSavings.toLocaleString()}원</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
                      <div className="h-full bg-blue-600 transition-all rounded-full" style={{ width: `${pSav}%` }} />
                    </div>
                  </div>
                  {/* 고정지출 */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[12px] text-gray-700 font-medium">
                        <span className="w-2 h-2 rounded-full bg-blue-400" />
                        고정지출
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-[11px] text-gray-400">{pFix}%</span>
                        <span className="text-[13px] font-bold text-gray-800 tabular-nums">{totalFixed.toLocaleString()}원</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
                      <div className="h-full bg-blue-400 transition-all rounded-full" style={{ width: `${pFix}%` }} />
                    </div>
                  </div>
                  {/* 생활비 */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[12px] text-gray-700 font-medium">
                        <span className="w-2 h-2 rounded-full bg-blue-200" />
                        생활비
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-[11px] text-gray-400">{pLiv}%</span>
                        <span className="text-[13px] font-bold text-gray-800 tabular-nums">{totalVariable.toLocaleString()}원</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
                      <div className="h-full bg-blue-200 transition-all rounded-full" style={{ width: `${pLiv}%` }} />
                    </div>
                  </div>
                  {/* 남은 돈 */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-end">
                      <div className="flex items-center gap-1.5 text-[12px] text-gray-700 font-medium">
                        <span className="w-2 h-2 rounded-full bg-gray-200" />
                        남은 돈
                      </div>
                      <div className="flex items-end gap-1.5">
                        <span className="text-[11px] text-gray-400">{pRem}%</span>
                        <span className="text-[13px] font-bold text-gray-800 tabular-nums">{rem.toLocaleString()}원</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
                      <div className="h-full bg-gray-200 transition-all rounded-full" style={{ width: `${pRem}%` }} />
                    </div>
                  </div>
                </div>
              )
            })()}
          </div>
        )}



        {/* 재정구조 리스트 */}
        <div className="flex flex-col gap-2.5 animate-fade-in">
          {renderEditableBox('수입', structure.incomes, 'incomes', 'blue')}
          {renderEditableBox('저축', structure.savings, 'savings', 'red')}
          {renderEditableBox('고정지출', structure.fixedExpenses, 'fixedExpenses', 'red')}
          {renderEditableBox('생활비', structure.variableBudgets, 'variableBudgets', 'red')}
          {renderEmergencyCard()}


        </div>
        </div>
        )}

        {activeTab === '이체 플랜' && (
          <div className="animate-fade-in pt-4">
            {planStep === 's0' && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-8 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50/50 mx-auto flex items-center justify-center text-3xl mb-4">💸</div>
                  <h2 className="text-[19px] font-bold text-gray-900 leading-snug mb-2">내 돈, 어디서<br/>어디로 가는지 알아요?</h2>
                  <p className="text-[13px] text-gray-500 leading-relaxed mb-6">월급 통장에서 저축·고정지출이<br/>어떻게 빠져나가는지 한눈에 정리해드려요</p>
                  
                  <div className="text-left flex flex-col gap-2.5 mb-6">
                    <div className="flex items-center gap-3 bg-gray-50 p-3.5 rounded-xl">
                      <div className="w-6 h-6 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shrink-0">1</div>
                      <div>
                        <p className="text-[13px] font-bold text-gray-900">수입 통장 등록</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">월급이 들어오는 통장 이름만 입력해요</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 bg-gray-50 p-3.5 rounded-xl">
                      <div className="w-6 h-6 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shrink-0">2</div>
                      <div>
                        <p className="text-[13px] font-bold text-gray-900">빠져나가는 항목 연결</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">재정구조에 등록한 항목을 골라요</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 bg-gray-50 p-3.5 rounded-xl">
                      <div className="w-6 h-6 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shrink-0">3</div>
                      <div>
                        <p className="text-[13px] font-bold text-gray-900">내 돈 흐름도 완성</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">카드·통장 추가해서 더 세밀하게</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[#FFF4E6] rounded-xl p-3.5 flex gap-2.5 items-start mb-4 border border-[#FFE8CC] text-left">
                    <span className="text-[14px]">💡</span>
                    <p className="text-[12px] text-[#D97706] font-bold leading-relaxed tracking-tight">잠깐! 이체 플랜은 재정구조 항목을 가져와요.<br/>먼저 재정구조를 모두 입력하고 시작해주세요.</p>
                  </div>
                  
                  <button onClick={() => setPlanStep('s1')} className="w-full py-3.5 bg-brand text-white rounded-xl font-bold shadow-sm hover:bg-brand-dark transition-colors">시작하기</button>
                </div>
              </div>
            )}

            {planStep === 's1' && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-slide-up">
                <div className="p-5 pb-0 flex justify-between items-center mb-4">
                  <button onClick={() => setPlanStep(accounts.filter(a => a.type === 'income' || a.type === 'expense').length > 0 ? 's4' : 's0')} className="text-gray-400 p-1 -ml-1"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg></button>
                  <div className="flex gap-1.5">
                    <div className="w-5 h-1.5 rounded-full bg-brand"></div>
                    <div className="w-5 h-1.5 rounded-full bg-gray-100"></div>
                  </div>
                  <div className="w-5"></div>
                </div>
                
                <div className="px-5 pb-4">
                  <h2 className="text-[18px] font-bold text-gray-900 leading-snug mb-1.5">
                    수입이 들어오는<br/>통장을 알려주세요
                  </h2>
                  <p className="text-[12px] text-gray-500">
                    통장 별명을 입력해요
                  </p>
                </div>

                <div className="mx-4 mb-4 rounded-xl border border-gray-100 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden">
                  <div className="flex items-center px-4 py-4">
                    <span className="w-16 text-[12px] font-medium text-gray-500 shrink-0">별명</span>
                    <input 
                      autoFocus 
                      value={onboardingBank} 
                      onChange={e => setOnboardingBank(e.target.value)} 
                      placeholder="예) 월급통장, 주통장" 
                      className="flex-1 text-[15px] font-bold text-gray-900 placeholder-gray-300 outline-none" 
                    />
                  </div>
                </div>

                <div className="px-4 pb-5 flex flex-col gap-2">
                  <button 
                    disabled={!onboardingBank.trim()}
                    onClick={() => {
                      setOnboardingType('income')
                      setOnboardingNick('')
                      setSelectedPlanItems([])
                      setPlanStep('s2')
                    }}
                    className="w-full py-3.5 bg-brand text-white rounded-xl font-medium shadow-sm disabled:bg-gray-200 disabled:text-gray-400 transition-colors"
                  >
                    다음
                  </button>
                  <button 
                    onClick={() => {
                      setOnboardingBank('')
                      setOnboardingNick('')
                      setPlanStep(accounts.filter(a => a.type === 'income' || a.type === 'expense').length > 0 ? 's4' : 's0')
                    }}
                    className="w-full py-3.5 bg-white text-gray-500 rounded-xl font-medium border border-gray-200 hover:bg-gray-50 transition-colors"
                  >
                    건너뛰기
                  </button>
                </div>
              </div>
            )}

            {planStep === 's3' && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-slide-up">
                <div className="p-5 pb-0 flex justify-between items-center mb-4">
                  <button onClick={() => setPlanStep('s4')} className="text-gray-400 p-1 -ml-1"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg></button>
                  <div className="flex gap-1.5">
                    <div className="w-5 h-1.5 rounded-full bg-brand"></div>
                    <div className="w-5 h-1.5 rounded-full bg-gray-100"></div>
                  </div>
                  <div className="w-5"></div>
                </div>
                
                <div className="px-5 pb-4">
                  <h2 className="text-[18px] font-bold text-gray-900 leading-snug mb-1.5">추가할 통장이나<br/>카드를 입력해요</h2>
                  <p className="text-[12px] text-gray-500">자동이체, 결제카드 등 빠져나가는 곳이면 뭐든요</p>
                </div>

                <div className="mx-4 mb-5 rounded-xl border border-gray-100 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden">
                  <div className="flex items-center px-4 py-4">
                    <span className="w-16 text-[12px] font-medium text-gray-500 shrink-0">별명</span>
                    <input autoFocus value={onboardingBank} onChange={e => setOnboardingBank(e.target.value)} placeholder="예) 코웨이카드, 생활비카드" className="flex-1 text-[15px] font-bold text-gray-900 placeholder-gray-300 outline-none" />
                  </div>
                </div>

                <div className="px-4 pb-5 flex flex-col gap-2">
                  <button 
                    disabled={!onboardingBank.trim()}
                    onClick={() => {
                      setOnboardingType('expense')
                      setSelectedPlanItems([])
                      setPlanStep('s2')
                    }}
                    className="w-full py-3.5 bg-brand text-white rounded-xl font-medium shadow-sm disabled:bg-gray-200 disabled:text-gray-400 transition-colors"
                  >
                    다음
                  </button>
                  <button onClick={() => setPlanStep('s4')} className="w-full py-3 bg-white border border-gray-200 text-gray-500 rounded-xl font-medium hover:bg-gray-50 transition-colors">건너뛰기</button>
                </div>
              </div>
            )}

            {planStep === 's2' && (() => {
              const allItems = [
                ...structure.savings.map(s => ({...s, cat: '저축', catKey: 'savings', color: '#4B6FE4'})),
                ...structure.fixedExpenses.map(f => ({...f, cat: '고정지출', catKey: 'fixed_expenses', color: '#C05A4E'})),
                ...structure.variableBudgets.map(v => ({...v, cat: '생활비', catKey: 'variable_budgets', color: '#888780'})),
              ]
              
              const grouped = allItems.reduce((acc, curr) => {
                if (!acc[curr.cat]) acc[curr.cat] = []
                acc[curr.cat].push(curr)
                return acc
              }, {} as any)

              const handleToggleItem = (id: string, catKey: string) => {
                setSelectedPlanItems(prev => {
                  const existing = prev.find(p => p.id === id)
                  if (existing) return prev.filter(p => p.id !== id)
                  return [...prev, { id, category: catKey }]
                })
              }

              const handleComplete = async () => {
                if (isSubmittingPlan) return
                setIsSubmittingPlan(true)
                try {
                  const { data: { user } } = await supabase.auth.getUser()
                  if (!user) return
                  
                  const formatName = onboardingBank + (onboardingNick ? ` · ${onboardingNick}` : '')
                  
                  const existingAcc = accounts.find(a => a.bank === onboardingBank && (a.nickname || '') === onboardingNick && a.type === onboardingType)
                  
                  let isSuccess = true
                  let targetAccId = existingAcc?.id
                  
                  if (!existingAcc) {
                    const { data: newAcc, error } = await supabase.from('accounts').insert({
                      user_id: user.id,
                      type: onboardingType,
                      bank: onboardingBank,
                      nickname: onboardingNick,
                    }).select().single()
                    if (error) {
                      isSuccess = false
                    } else {
                      targetAccId = newAcc.id
                    }
                  }

                  if (isSuccess) {
                    // 데이터베이스에 연결 정보 저장 (다음 달 복사 시 연동을 위해)
                    if (targetAccId && selectedPlanItems.length > 0) {
                      const dbUpdates = selectedPlanItems
                        .filter(item => item.category !== 'savings') // 저축은 accounts 테이블을 쓰므로 제외
                        .map(item => supabase.from(item.category).update({ linked_account_id: targetAccId }).eq('id', item.id))
                      if (dbUpdates.length > 0) {
                        await Promise.all(dbUpdates)
                      }
                    }

                    const localLinks = JSON.parse(localStorage.getItem('transfer_plans') || '{}')
                    
                    for (const [itemId, linkedAcc] of Object.entries(localLinks)) {
                      if (linkedAcc === formatName) {
                        delete localLinks[itemId]
                      }
                    }

                    if (selectedPlanItems.length > 0) {
                      for (const item of selectedPlanItems) {
                        localLinks[item.id] = formatName
                      }
                    }
                    localStorage.setItem('transfer_plans', JSON.stringify(localLinks))
                    
                    await fetchData()
                  }
                  
                  setPlanStep('s4')
                } finally {
                  setIsSubmittingPlan(false)
                }
              }

              return (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-slide-up">
                  <div className="p-5 pb-0 flex justify-between items-center mb-4">
                    <button onClick={() => {
                      const existingAcc = accounts.find(a => a.bank === onboardingBank && (a.nickname || '') === onboardingNick && a.type === onboardingType)
                      if (existingAcc) setPlanStep('s4')
                      else setPlanStep(onboardingType === 'income' ? 's1' : 's3')
                    }} className="text-gray-400 p-1 -ml-1"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg></button>
                    <div className="flex gap-1.5">
                      <div className="w-5 h-1.5 rounded-full bg-brand"></div>
                      <div className="w-5 h-1.5 rounded-full bg-brand"></div>
                    </div>
                    <div className="w-5"></div>
                  </div>
                  
                  <div className="px-5 pb-4">
                    <p className="text-[13px] font-bold text-brand mb-1">{onboardingBank}{onboardingNick ? ` · ${onboardingNick}` : ''}</p>
                    <h2 className="text-[18px] font-bold text-gray-900 leading-snug mb-1.5">이 통장에서 빠져나가는<br/>항목을 골라주세요</h2>
                    <p className="text-[12px] text-gray-500">재정구조에 등록된 항목이에요. 해당하는 것만 선택해요.</p>
                  </div>

                  <div className="mx-4 mb-5 rounded-xl border border-gray-100 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden">
                    {Object.keys(grouped).map((catName, idx) => (
                      <div key={catName}>
                        <div className="bg-gray-50/80 px-4 py-2.5 border-y border-gray-100 first:border-t-0">
                          <p className="text-[11px] font-bold tracking-wide text-gray-500">{catName}</p>
                        </div>
                        {grouped[catName].map((item: any) => {
                          const isAlreadyLinked = !!item.account && item.account !== (onboardingBank + (onboardingNick ? ` · ${onboardingNick}` : ''))
                          const isSelected = selectedPlanItems.some(p => p.id === item.id)
                          return (
                            <div 
                              key={item.id} 
                              onClick={() => !isAlreadyLinked && handleToggleItem(item.id, item.catKey)}
                              className={`flex items-center justify-between px-4 py-3.5 border-b border-gray-100 last:border-b-0 transition-colors ${isAlreadyLinked ? 'opacity-40 bg-gray-50/50 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'} ${isSelected ? 'bg-brand/5' : ''}`}
                            >
                              <div className="flex items-center gap-3">
                                <div>
                                  <p className="text-[14px] font-bold text-gray-900">{item.name}</p>
                                  <p className="text-[12px] text-gray-500 mt-0.5">
                                    {isAlreadyLinked ? `이미 연결됨: ${item.account}` : `${item.amount.toLocaleString()}원`}
                                  </p>
                                </div>
                              </div>
                              <div className={`w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center transition-colors ${isSelected ? 'bg-brand border-brand' : 'bg-white border-gray-200'}`}>
                                {isSelected && <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ))}
                  </div>

                  <div className="px-4 pb-5">
                    <button disabled={isSubmittingPlan} onClick={handleComplete} className="w-full py-3.5 bg-brand text-white rounded-xl font-medium shadow-sm hover:bg-brand-dark disabled:bg-brand/50 transition-colors">
                      {isSubmittingPlan ? '처리중...' : '완료'}
                    </button>
                  </div>
                </div>
              )
            })()}

            {planStep === 's4' && (() => {
              const allItems = [
                ...structure.savings.map(s => ({...s, cat: '저축', color: '#4B6FE4'})),
                ...structure.fixedExpenses.map(f => ({...f, cat: '고정지출', color: '#C05A4E'})),
                ...structure.variableBudgets.map(v => ({...v, cat: '생활비', color: '#888780'})),
              ]

              return (
                <div className="animate-fade-in">
                  <div className="flex justify-between items-center mb-1 px-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-gray-900 tracking-tight">
                        {currentDate.month}월 이체플랜
                      </h2>
                    </div>
                  </div>
                  <div className="px-1 mb-5">
                    <p className="text-[12px] text-gray-500">내 돈이 이렇게 흘러가요. 재정구조가 바뀌면 자동으로 업데이트돼요.</p>
                  </div>

                  <div className="flex justify-end px-1 mb-3">
                    <button onClick={() => setIsPlanEditMode(!isPlanEditMode)} className={`text-[13px] font-bold hover:underline ${isPlanEditMode ? 'text-gray-600' : 'text-brand'}`}>
                      {isPlanEditMode ? '완료' : '편집'}
                    </button>
                  </div>
                  <div className="flex flex-col gap-3 mb-4">
                    {(() => {
                      const planAccounts = accounts.filter(acc => acc.type === 'income' || acc.type === 'expense')
                      return planAccounts.length > 0 ? planAccounts.map(acc => {
                        const accLabel = acc.bank + (acc.nickname ? ` · ${acc.nickname}` : '')
                      const linkedItems = allItems.filter(i => i.account === accLabel)
                      const totalOutgoing = linkedItems.reduce((sum, item) => sum + item.amount, 0)
                      const linkedIncomes = structure.incomes.filter(i => i.account === accLabel)
                      const totalIncomeForAcc = linkedIncomes.reduce((sum, item) => sum + item.amount, 0)

                      return (
                        <div key={acc.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                          <div className="px-4 py-4 flex justify-between items-start border-b border-gray-100">
                            <div className="flex items-center gap-3 flex-1 mr-4">
                              <div className="w-8 h-8 rounded-xl bg-[#B6D7A8] flex items-center justify-center shrink-0 shadow-sm">
                                <span className="text-white font-black text-lg tracking-tighter leading-none mb-0.5">m</span>
                              </div>
                              <div className="flex flex-col flex-1 justify-center">
                                {isPlanEditMode ? (
                                  <input 
                                    type="text"
                                    defaultValue={accLabel}
                                    onBlur={(e) => {
                                      const newName = e.target.value.trim()
                                      if (newName && newName !== accLabel) {
                                        handleRenameAccount(acc, accLabel, newName)
                                      } else {
                                        e.target.value = accLabel
                                      }
                                    }}
                                    className="text-[13px] font-bold text-gray-900 bg-gray-50 border border-gray-200 rounded px-2 py-1 w-full outline-none focus:border-brand transition-colors"
                                  />
                                ) : (
                                  <>
                                    <p className="text-[12px] font-medium text-gray-800 leading-none mb-0.5">{accLabel}</p>
                                    <p className="text-[16px] font-extrabold text-gray-900 tabular-nums leading-none tracking-tight">
                                      {totalOutgoing.toLocaleString()}원
                                    </p>
                                  </>
                                )}
                              </div>
                            </div>
                            {isPlanEditMode && (
                              <div className="flex items-center gap-4 pr-1 h-10">
                                <button onClick={() => {
                                  setOnboardingBank(acc.bank)
                                  setOnboardingNick(acc.nickname || '')
                                  setOnboardingType(acc.type === 'income' ? 'income' : 'expense')
                                  setSelectedPlanItems(linkedItems.map(i => ({ id: i.id, category: i.catKey || '' })))
                                  setIsPlanEditMode(false)
                                  setPlanStep('s2')
                                }} className="text-[24px] font-medium text-brand hover:opacity-70 transition-opacity leading-none pb-1">+</button>
                                <button onClick={() => setDeletePlanTarget(acc.id)} className="text-[20px] font-bold text-rose-500 hover:opacity-70 transition-opacity leading-none">×</button>
                              </div>
                            )}
                          </div>
                          
                          <div className="flex flex-col">
                            {linkedItems.length > 0 ? linkedItems.map(item => (
                              <div key={item.id} className="flex justify-between items-center px-4 py-3.5 border-b border-gray-50 last:border-0">
                                <div className="flex items-center gap-2">
                                    {isPlanEditMode && (
                                      <button onClick={() => handleUnlinkItem(item)} className="w-4 h-4 rounded-full bg-gray-300 text-white flex items-center justify-center shrink-0 hover:bg-gray-400 shadow-sm mr-1">
                                        <span className="w-2 h-[1.5px] bg-white rounded-full"></span>
                                      </button>
                                    )}
                                    <span className="text-[13px] text-gray-700 font-semibold pl-1">{item.name}</span>
                                  </div>
                                  <span className="text-[13px] font-bold text-gray-800">{item.amount.toLocaleString()}원</span>
                              </div>
                            )) : (
                              <div className="px-4 py-5 text-center">
                                <p className="text-[12px] font-medium text-gray-400">선택한 항목이 없어요</p>
                              </div>
                            )}
                          </div>


                        </div>
                      )
                    }) : (
                      <div className="text-center py-10 bg-white rounded-2xl border border-gray-200">
                        <p className="text-[13px] font-medium text-gray-500">아직 등록된 통장이 없어요</p>
                      </div>
                    )
                    })()}
                  </div>

                  <button 
                    onClick={() => {
                      setOnboardingBank('')
                      setOnboardingNick('')
                      setPlanStep('s3')
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-4 bg-white border-[1.5px] border-dashed border-gray-300 rounded-2xl hover:border-brand hover:bg-brand/5 transition-colors mb-2"
                  >
                    <div className="text-brand flex items-center justify-center text-[18px] leading-none pb-[2px]">+</div>
                    <span className="text-[14px] font-bold text-brand">이체 플랜 추가하기</span>
                  </button>

                  <div className="bg-[#F0F8EC] rounded-xl p-3.5 flex gap-2.5 items-start mt-2 border border-[#E3F2D9]">
                    <span className="text-[14px]">✅</span>
                    <p className="text-[12px] text-[#3B6D11] font-bold leading-relaxed tracking-tight">설정 완료! 한눈에 탭에서<br/>이번 달 이체 순서를 확인할 수 있어요.</p>
                  </div>

                </div>
              )
            })()}
          </div>
        )}

      </div>
      )}


      {/* 전체화면 모달: 항목 추가/수정 */}
      {isItemSheetOpen && (
        <div className="fixed inset-0 z-[60] bg-white flex flex-col animate-slide-up max-w-md mx-auto">
          {/* Header */}
          <div className="flex justify-between items-center px-5 py-4 border-b border-gray-100 shrink-0">
            <div className="w-6" /> {/* spacer for center alignment */}
            <h3 className="text-lg font-bold text-gray-900">
              {itemEditId ? '항목 수정' : (
                itemCategory === 'incomes' ? '수입 추가' :
                itemCategory === 'fixedExpenses' ? '고정지출 추가' :
                itemCategory === 'savings' ? '저축 추가' : '생활비 예산 설정'
              )}
            </h3>
            <button onClick={closeItemSheet} className="text-gray-400 hover:text-gray-600">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-6">
            <div className="flex flex-col gap-4">


              {itemCategory === 'fixedExpenses' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">카테고리</label>
                  <div className="grid grid-cols-4 gap-y-5 gap-x-2 py-2">
                    {FIXED_CATEGORIES.map((cat) => (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => {
                          if (cat.name === '+추가') {
                            alert('준비 중입니다.')
                          } else {
                            setItemSelectedCategory(cat.name)
                          }
                        }}
                        className="flex flex-col items-center gap-2 focus:outline-none"
                      >
                        <div className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl ${
                          itemSelectedCategory === cat.name ? 'ring-2 ring-brand ring-offset-2 ' + cat.color : cat.color
                        } transition-all`}>
                          {cat.icon}
                        </div>
                        <span className={`text-[13px] ${itemSelectedCategory === cat.name ? 'text-brand font-bold' : 'text-gray-600 font-medium'}`}>
                          {cat.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-1">항목명 <span className="text-red-500">*</span></label>
                  <input 
                    type="text" 
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    onFocus={() => setIsNameFocused(true)}
                    onBlur={() => setTimeout(() => setIsNameFocused(false), 200)}
                    placeholder={
                      itemCategory === 'incomes' ? '예: 월급, 용돈, 부수입' :
                      itemCategory === 'fixedExpenses' ? '예: 넷플릭스, 통신비, 월세' :
                      itemCategory === 'savings' ? '예: 청년도약적금, 국내 ETF' : '예: 생활비 예산'
                    } 
                    className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand-light0 block p-3 outline-none"
                  />
                  {isNameFocused && itemName.trim() && filteredRecommendations.length > 0 && (
                    <div className="absolute top-[100%] left-0 w-full z-10 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                      {filteredRecommendations.map((rec: string, i: number) => (
                        <button
                          key={i}
                          type="button"
                          className="w-full text-left px-4 py-3 hover:bg-gray-50 text-sm text-gray-900 border-b border-gray-50 last:border-0"
                          onClick={() => {
                             setItemName(rec);
                             setIsNameFocused(false);
                          }}
                        >
                          {rec}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

              <div className="flex gap-2 mt-2">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">{itemCategory === 'savings' ? '월 납입액' : '금액'}</label>
                  <div
                    onClick={() => setIsAmountSheetOpen(true)}
                    className={`w-full border rounded-xl p-3 text-sm flex items-center justify-between cursor-pointer ${
                      itemAmount ? 'bg-white border-brand-light0 text-gray-900' : 'bg-gray-50 border-gray-200 text-gray-400'
                    }`}
                  >
                    <span>{itemAmount ? `${itemAmount}원` : '금액 원'}</span>
                  </div>
                  {itemAmount && parseInt(itemAmount.replace(/,/g, '')) > 0 && (
                    <p className="text-xs text-brand-dark mt-1 text-right">{formatKoreanMoney(parseInt(itemAmount.replace(/,/g, '')))}</p>
                  )}
                </div>
              </div>

              {/* 날짜 입력 폼 */}
              {itemCategory !== 'variableBudgets' && (
                <div className="flex flex-col gap-4 mt-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {itemCategory === 'incomes' ? '입금일' : '출금일'}
                    </label>
                    <div 
                      onClick={() => setIsDaySheetOpen(true)}
                      className="w-full flex items-center justify-between bg-white border border-gray-200 rounded-xl p-3 cursor-pointer focus-within:ring-1 focus-within:ring-brand focus-within:border-brand-light0"
                    >
                      <span className="text-gray-900 text-sm">{itemDay}일</span>
                      <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </div>
                  </div>
                </div>
              )}

              {/* 매월 반복 체크박스 */}
              {itemCategory !== 'variableBudgets' && (
                <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-gray-100 mt-2">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-gray-900">매월 반복</span>
                    <span className="text-[11px] text-gray-500 mt-0.5">다음 달에도 자동으로 목록에 추가돼요.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setItemIsRecurring(!itemIsRecurring)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      itemIsRecurring ? 'bg-brand' : 'bg-gray-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        itemIsRecurring ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="p-5 bg-white border-t border-gray-100 shrink-0 pb-safe">
            <button
              onClick={handleSaveItem}
              disabled={isSavingItem || (!itemName.trim() && itemCategory !== 'variableBudgets')}
              className="w-full py-3.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-medium text-base transition-colors disabled:opacity-50"
            >
              {isSavingItem ? '저장 중...' : (itemEditId ? '변경사항 저장' : '완료')}
            </button>
          </div>
        </div>
      )}


      {/* 바텀시트 모달 (통장 추가) */}
      {isAccountSheetOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/40 z-[80] transition-opacity animate-fade-in" 
            onClick={closeAccountSheet} 
          />
          <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white rounded-t-2xl z-[90] p-5 transform transition-transform duration-300 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="w-12 h-1 bg-gray-200 rounded-full mx-auto mb-4" />
            
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-medium text-gray-900">새 통장 연결하기</h3>
              <button onClick={closeAccountSheet} className="text-gray-400 hover:text-gray-600">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-4 mb-8">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">무슨 통장인가요?</label>
                <select
                  value={newType}
                  onChange={e => setNewType(e.target.value as AccountType)}
                  className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand-light0 block p-3 outline-none"
                >
                  <option value="deposit">수입</option>
                  <option value="expense">생활비</option>
                  <option value="saving">저축</option>
                  <option value="emergency">비상금</option>
                  <option value="etc">기타</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">은행</label>
                {!isCustomBank ? (
                  <button
                    type="button"
                    onClick={() => setIsBankSelectorOpen(true)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-left outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all text-gray-900 flex justify-between items-center"
                  >
                    {newBank ? (
                      <div className="flex items-center gap-2">
                        {(() => {
                          const bInfo = BANK_LIST.find(b => b.name === newBank)
                          if (bInfo && bInfo.icon) {
                            return <img src={`https://static.toss.im/icons/png/4x/icon-bank-${bInfo.icon}.png`} alt="" className="w-5 h-5 rounded-full object-contain bg-white shadow-sm" />
                          }
                          return null
                        })()}
                        <span className="text-sm">{newBank}</span>
                      </div>
                    ) : (
                      <span className="text-gray-400 text-sm">예: 신한은행</span>
                    )}
                    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="은행 이름을 입력하세요"
                      value={newBank}
                      onChange={e => setNewBank(e.target.value)}
                      className="flex-1 bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm text-gray-900 outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
                      autoFocus
                    />
                    <button 
                      onClick={() => {
                        setIsCustomBank(false)
                        setNewBank('')
                      }} 
                      className="px-3 py-3 text-sm font-medium text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200"
                    >
                      취소
                    </button>
                  </div>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">별명 (선택)</label>
                <input 
                  type="text" 
                  value={newNickname}
                  onChange={(e) => setNewNickname(e.target.value)}
                  placeholder="예: 생활비" 
                  className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-brand focus:border-brand-light0 block p-3 outline-none"
                />
              </div>

              <div className="pt-4 flex flex-col gap-3">
                <button
                  onClick={handleAddAccount}
                  disabled={isSavingAccount || !newBank.trim()}
                  className="w-full py-3.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-medium text-base transition-colors disabled:opacity-50"
                >
                  {isSavingAccount ? '추가 중...' : '이 통장 추가하기'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {deleteTarget && (
        <ConfirmModal
          isOpen={true}
          title="항목 삭제"
          message="정말 이 항목을 삭제하시겠습니까?"
          confirmText="삭제하기"
          isDestructive={true}
          onConfirm={handleDeleteItem}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {deletePlanTarget && (
        <ConfirmModal
          isOpen={true}
          title="플랜 삭제"
          message="이 플랜을 삭제하시겠습니까?"
          confirmText="삭제하기"
          isDestructive={true}
          onConfirm={confirmDeletePlanAccount}
          onCancel={() => setDeletePlanTarget(null)}
        />
      )}

      {/* Bank Selector Modal */}
      {isBankSelectorOpen && (
        <div className="fixed inset-0 z-[100] flex justify-center items-end bg-black/40 backdrop-blur-sm animate-fade-in">
          <div
            className="w-full max-w-md bg-white rounded-t-3xl shadow-xl flex flex-col h-[50vh] animate-slide-up"
            style={{ animation: 'slide-up 0.3s ease-out' }}
          >
            <div className="px-5 py-4 flex justify-between items-center border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900">은행 선택</h2>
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
                        setNewBank('')
                      } else {
                        setNewBank(b.name)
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
                    <span className="text-sm font-medium text-gray-700">{b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Amount Picker Bottom Sheet */}
      <AmountBottomSheet
        isOpen={isAmountSheetOpen}
        onClose={() => setIsAmountSheetOpen(false)}
        onConfirm={(val) => setItemAmount(val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','))}
        initialAmount={itemAmount ? parseInt(itemAmount.replace(/,/g, '')) : 0}
        title="금액 입력"
      />

      <AmountBottomSheet
        isOpen={isBalanceSheetOpen}
        onClose={() => setIsBalanceSheetOpen(false)}
        onConfirm={(val) => setItemCurrentBalance(val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','))}
        initialAmount={itemCurrentBalance ? parseInt(itemCurrentBalance.replace(/,/g, '')) : 0}
        title="현재 잔액 입력"
      />

      {/* Day Picker Bottom Sheet */}
      <DayPickerBottomSheet
        isOpen={isDaySheetOpen}
        onClose={() => setIsDaySheetOpen(false)}
        onConfirm={(day) => setItemDay(day)}
        initialDay={itemDay}
        title={itemCategory === 'incomes' ? "입금일 선택" : "출금일 선택"}
        subtitle={itemCategory === 'incomes' ? "매월 입금일" : "매월 출금일"}
      />

      {/* 비상금 잔액 수정 바텀시트 */}
      <AmountBottomSheet
        isOpen={showEmergencyBalanceSheet}
        onClose={() => { setShowEmergencyBalanceSheet(false); setIsFirstEmergencyVisit(false) }}
        onConfirm={(val) => {
          setEmergencyBalance(val)
          setIsFirstEmergencyVisit(false)
          setShowEmergencyBalanceSheet(false)
          saveEmergencyData(val, emergencyGoal)
        }}
        initialAmount={emergencyBalance}
        title={isFirstEmergencyVisit ? "현재 비상금 잔액을 알려주세요" : "비상금 잔액 수정"}
        description={isFirstEmergencyVisit ? "지금 비상금 통장에 얼마가 있나요?\n없다면 0원으로 입력해요!" : undefined}
      />

      {/* 비상금 목표 수정 바텀시트 */}
      <AmountBottomSheet
        isOpen={showEmergencyGoalSheet}
        onClose={() => setShowEmergencyGoalSheet(false)}
        onConfirm={(val) => {
          const newGoal = val > 0 ? val : null
          setEmergencyGoal(newGoal)
          setShowEmergencyGoalSheet(false)
          saveEmergencyData(emergencyBalance, newGoal)
        }}
        initialAmount={emergencyGoal ?? structure.incomes.reduce((s: number, i: any) => s + (i.amount || 0), 0)}
        title="비상금 목표 금액 설정"
        description="0원으로 입력하면 월급 기준으로 자동 설정돼요!"
      />

      {/* 비상금 추가 금액 시트 */}
      <AmountBottomSheet
        isOpen={showEmergencyAddSheet}
        onClose={() => setShowEmergencyAddSheet(false)}
        onConfirm={handleAddEmergency}
        title="비상금 채우기"
        initialAmount={0}
        description="얼마를 더 넣을까요? 잔액에 합산할게요."
      />

      {/* 비상금 출처 선택 바텀시트 */}
      {showEmergencySourceSheet && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm animate-fade-in" onClick={() => setShowEmergencySourceSheet(false)} />
          <div className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl animate-slide-up sm:animate-in sm:zoom-in-95 sm:fade-in overflow-hidden shadow-2xl">
            <div className="absolute top-4 right-4">
              <button onClick={() => setShowEmergencySourceSheet(false)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            
            <div className="p-6 pt-10 flex flex-col items-center">
              <h2 className="text-xl font-bold text-gray-900 mb-8">비상금의 출처를 알려주세요!</h2>
              
              <div className="w-full flex flex-col gap-3">
                <button 
                  onClick={() => {
                    setEmergencyAddSource('income');
                    setShowEmergencySourceSheet(false);
                    setTimeout(() => setShowEmergencyAddSheet(true), 150);
                  }}
                  className="w-full flex items-center justify-between p-5 rounded-2xl border border-gray-200 bg-white hover:border-brand hover:bg-brand/5 transition-all text-left group"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-base font-bold text-gray-900 group-hover:text-brand transition-colors">수입에서 뺄게요</span>
                    <span className="text-sm text-gray-500">이번 달 저축 내역에도 포함돼요.</span>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-xl group-hover:bg-brand/10 transition-colors">💸</div>
                </button>
                
                <button 
                  onClick={() => {
                    setEmergencyAddSource('extra');
                    setShowEmergencySourceSheet(false);
                    setTimeout(() => setShowEmergencyAddSheet(true), 150);
                  }}
                  className="w-full flex items-center justify-between p-5 rounded-2xl border border-gray-200 bg-white hover:border-brand hover:bg-brand/5 transition-all text-left group"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-base font-bold text-gray-900 group-hover:text-brand transition-colors">꽁돈이에요</span>
                    <span className="text-sm text-gray-500">비상금 잔액만 쏙! 올릴게요.</span>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-xl group-hover:bg-brand/10 transition-colors">🎉</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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

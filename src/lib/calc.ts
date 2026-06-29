// ============================================================
// calc.ts — 모아(Moa) 핵심 계산 로직
// 순수 함수만 모아둔 파일. DB도 React도 없음.
// 입력값 넣으면 계산 결과만 돌려줌.
// ============================================================

// ─────────────────────────────────────────────
// 타입 정의
// ─────────────────────────────────────────────

export interface IncomeItem {
  id: string
  name: string
  amount: number
  account: string
  day_of_month: number
}

export interface FixedExpenseItem {
  id: string
  name: string
  amount: number
  account: string
  day_of_month: number
}

export interface SavingItem {
  id: string
  name: string
  amount: number
  account: string
  day_of_month: number
  start_date: string
  due_date: string | null
}

export interface InvestmentItem {
  id: string
  name: string
  amount: number
  account: string
  day_of_month: number
  start_date: string
}

export interface VariableBudgetItem {
  id: string
  name?: string
  amount: number
  account: string
}

export interface ExpenseItem {
  id: string
  date: string
  category: string
  amount: number
  memo?: string
}

export type AccountType = 'income' | 'expense' | 'emergency' | 'saving' | 'investment' | 'loan' | 'etc' | 'deposit'

export interface Account {
  id: string
  type: AccountType
  bank: string
  number?: string
  nickname?: string
  amount?: number
  current_balance?: number
  start_date?: string
  due_date?: string
}

// 목업 데이터 삭제됨 (Supabase DB 연동)
// ─────────────────────────────────────────────
// F-01 / F-02: 월 기본 구조 계산
// ─────────────────────────────────────────────

export interface MonthlySummaryResult {
  totalIncome: number         // 수입 합계
  totalFixed: number          // 고정 지출 합계
  totalSaving: number         // 저축 합계
  leisureFund: number         // 여유자금 = 수입 - 고정지출 - 저축
  variableBudget: number      // 생활비 예산 (사용자가 직접 설정한 값)
  totalVariableSpent: number  // 이번 달 변동 지출 누적
  variableRemaining: number   // 생활비 잔액 = 변동예산 - 누적지출
  leisureRemaining: number    // 여유자금 잔액 = 여유자금 - 누적지출 (생활비 예산 초과 시 대비)
  projectedVariable: number   // 월말 변동 지출 예상액 (선형 추정)
  isOverBudget: boolean       // 생활비 예산 초과 여부
}

/**
 * 이번 달 전체 재정 구조 요약 계산
 * → Home.tsx (LeisureFundCard, VariableStatus), MonthlySummary.tsx에서 사용
 *
 * 여유자금 = 수입 - 고정지출 - 저축
 * 생활비 잔액 = 생활비예산 - 이번달 누적 변동지출
 *
 * @param incomes          수입 항목 배열
 * @param fixedExpenses    고정 지출 항목 배열
 * @param savings          저축 항목 배열
 * @param expenses         이번 달 전체 지출 배열 (건별)
 * @param variableBudget   월 생활비 예산 (variable_budgets 테이블에서 가져옴)
 * @param currentWeek      현재 주차 (1~5)
 */
export function calcMonthlySummary(
  incomes: IncomeItem[],
  fixedExpenses: FixedExpenseItem[],
  savings: SavingItem[],
  expenses: ExpenseItem[],
  variableBudget: number,
  currentWeek: number
): MonthlySummaryResult {
  const totalIncome = sum(incomes.map((i) => i.amount))
  const totalFixed = sum(fixedExpenses.map((e) => e.amount))
  const totalSaving = sum(savings.map((s) => s.amount))

  // 핵심: 여유자금 = 수입 - 고정지출 - 저축
  const leisureFund = totalIncome - totalFixed - totalSaving

  const normalExpenses = expenses.filter(e => !(e.memo && e.memo.includes('[비상금]')))
  const totalVariableSpent = sum(normalExpenses.map((e) => e.amount))
  const variableRemaining = variableBudget - totalVariableSpent
  const leisureRemaining = leisureFund - totalVariableSpent

  const projectedVariable =
    currentWeek > 0
      ? Math.round((totalVariableSpent / currentWeek) * 4)
      : 0

  return {
    totalIncome,
    totalFixed,
    totalSaving,
    leisureFund,
    variableBudget,
    totalVariableSpent,
    variableRemaining,
    leisureRemaining,
    projectedVariable,
    isOverBudget: variableRemaining < 0,
  }
}

// ─────────────────────────────────────────────
// F-02: 고정 지출 타임라인
// ─────────────────────────────────────────────

export interface FixedExpenseItemWithMeta extends FixedExpenseItem {
  id: string
  name: string
  account: string
}

export interface TimelineItem extends FixedExpenseItemWithMeta {
  isPast: boolean
  isToday: boolean
  isUpcoming: boolean
  isNext: boolean  // 오늘 이후 항목 중 가장 가까운 것 (파란 강조 대상)
}

/**
 * 고정 지출 타임라인 생성
 * → FixedTimeline.tsx에서 사용
 * 날짜순 정렬 + 오늘 기준 분류 + 다음 항목 강조
 *
 * @param fixedExpenses 고정 지출 항목 배열
 * @param today         오늘 날짜 (1~31)
 */
export function calcFixedTimeline(
  fixedExpenses: FixedExpenseItemWithMeta[],
  today: number
): TimelineItem[] {
  const sorted = [...fixedExpenses].sort((a, b) => a.day_of_month - b.day_of_month)

  // 오늘 이후 항목 중 가장 가까운 것의 day_of_month
  const upcomingDays = sorted
    .filter((item) => item.day_of_month >= today)
    .map((item) => item.day_of_month)
  const nextDay = upcomingDays.length > 0 ? upcomingDays[0] : null

  return sorted.map((item) => ({
    ...item,
    isPast: item.day_of_month < today,
    isToday: item.day_of_month === today,
    isUpcoming: item.day_of_month > today,
    isNext: item.day_of_month === nextDay,
  }))
}

// ─────────────────────────────────────────────
// F-03: 주간 변동 지출
// ─────────────────────────────────────────────

export interface WeeklyResult {
  totalVariableSpent: number
  variableRemaining: number
  projectedVariable: number
  isOverBudget: boolean
}

/**
 * 주간 변동 지출 계산
 * → WeeklyForm.tsx, WeekBudgetBar.tsx에서 사용
 *
 * @param expenses       이번 달 전체 지출 배열 (건별)
 * @param variableBudget 월 생활비 예산
 * @param currentWeek    현재 주차
 */
export function calcWeeklyExpenses(
  expenses: ExpenseItem[],
  variableBudget: number,
  currentWeek: number
): WeeklyResult {
  const normalExpenses = expenses.filter(e => !(e.memo && e.memo.includes('[비상금]')))
  const totalVariableSpent = sum(normalExpenses.map((e) => e.amount))
  const variableRemaining = variableBudget - totalVariableSpent
  const projectedVariable =
    currentWeek > 0
      ? Math.round((totalVariableSpent / currentWeek) * 4)
      : 0

  return {
    totalVariableSpent,
    variableRemaining,
    projectedVariable,
    isOverBudget: variableRemaining < 0,
  }
}

/**
 * 현재 주차 계산 (월 기준 1~5주)
 * → Home.tsx, Expense.tsx에서 사용
 *
 * @param dayOfMonth 오늘 날짜 (1~31)
 */
export function getCurrentWeek(dayOfMonth: number): number {
  return Math.ceil(dayOfMonth / 7)
}

// ─────────────────────────────────────────────
// F-04: 목표 역산 계산기
// ─────────────────────────────────────────────

export interface GoalResult {
  monthlyNeeded: number
  currentSaving: number
  gap: number
  isAchievable: boolean
  targetDate: Date
  type: 'short' | 'long'
}

/**
 * 목표 역산 계산
 * → GoalForm.tsx에서 실시간 계산, GoalProgress.tsx에서 진행률 표시
 *
 * @param targetAmount    목표 금액
 * @param durationMonths  목표 기간 (월 수)
 * @param savings         현재 등록된 저축 항목 배열
 * @param startDate       목표 시작일 (기본값: 오늘)
 */
export function calcGoal(
  targetAmount: number,
  durationMonths: number,
  savings: { amount: number }[],
  startDate: Date = new Date()
): GoalResult {
  const monthlyNeeded = Math.ceil(targetAmount / durationMonths)
  const currentSaving = sum(savings.map((s) => s.amount))
  const gap = monthlyNeeded - currentSaving
  const isAchievable = gap <= 0

  const targetDate = new Date(startDate)
  targetDate.setMonth(targetDate.getMonth() + durationMonths)

  return {
    monthlyNeeded,
    currentSaving,
    gap,
    isAchievable,
    targetDate,
    type: durationMonths <= 12 ? 'short' : 'long',
  }
}

/**
 * 목표 달성까지 남은 개월 수 계산
 * → GoalProgress.tsx에서 "약 N개월 후 달성" 표시에 사용
 *
 * @param targetAmount   목표 금액
 * @param currentSaving  현재까지 모은 금액 (월 저축액 * 경과 월)
 * @param monthlyAmount  월 저축액
 */
export function calcMonthsLeft(
  targetAmount: number,
  currentSaving: number,
  monthlyAmount: number
): number {
  if (monthlyAmount <= 0) return 0
  const remaining = targetAmount - currentSaving
  return remaining <= 0 ? 0 : Math.ceil(remaining / monthlyAmount)
}

// ─────────────────────────────────────────────
// 유틸 함수
// ─────────────────────────────────────────────

function sum(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0)
}

/**
 * 금액을 한국 원화 포맷으로 변환
 * 예: formatKRW(1500000) → "1,500,000원"
 */
export function formatKRW(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`
}

/**
 * 금액을 한글 단위(만, 억)로 쉽게 읽히게 변환
 * 예: 500000 -> "50만원", 1500000 -> "150만원", 15000 -> "1만 5,000원"
 */
export function formatKoreanMoney(amount: number): string {
  if (amount <= 0) return '0원'
  
  let result = ''
  const uk = Math.floor(amount / 100000000)
  const man = Math.floor((amount % 100000000) / 10000)
  const remainder = amount % 10000

  if (uk > 0) result += `${uk}억 `
  if (man > 0) result += `${man}만 `
  if (remainder > 0 || result === '') {
    if (result !== '') {
      result += `${remainder.toLocaleString('ko-KR')}원`
    } else {
      result += `${remainder.toLocaleString('ko-KR')}원`
    }
  } else {
    result += '원'
  }
  
  return result.trim().replace(/ 원/, '원')
}

/**
 * 날짜를 "N월 N일" 형식으로 변환
 * 예: formatDate(new Date('2026-05-25')) → "5월 25일"
 */
export function formatDate(date: Date): string {
  return `${date.getMonth() + 1}월 ${date.getDate()}일`
}

/**
 * 개월 수를 "X년 Y개월" 형식으로 변환
 * 예: formatDuration(174) → "14년 6개월"
 */
export function formatDuration(months: number): string {
  if (months <= 0) return '0개월'
  const y = Math.floor(months / 12)
  const m = months % 12
  if (y === 0) return `${m}개월`
  if (m === 0) return `${y}년`
  return `${y}년 ${m}개월`
}

/**
 * 퍼센트 계산 (0~100 범위로 클램프)
 * 예: calcPercent(30000, 100000) → 30
 */
export function calcPercent(spent: number, budget: number): number {
  if (budget <= 0) return 0
  return Math.min(Math.round((spent / budget) * 100), 100)
}

/**
 * 통장 표시 형식 포맷팅
 * 별명 있을 때: "생활비 통장 (카카오뱅크)"
 * 별명 없을 때: "카카오뱅크"
 */
export function formatAccountName(acc: { bank: string, number?: string, nickname?: string }): string {
  if (!acc.nickname) return acc.bank
  
  if (acc.nickname.includes('(')) {
    return acc.nickname
  }
  
  const shortBank = acc.bank.replace('은행', '').replace('증권', '').replace('뱅크', '')
  return `${acc.nickname} (${shortBank})`
}

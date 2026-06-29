# 모아 (Moa) — 핵심 로직 구조 & 기술 스택 명세

**버전** 0.1 | **작성일** 2026-05-27 | **연결 문서** PRD v0.1 / User Flow v0.1

---

## 1. 핵심 로직 구조

### 1-1. 데이터 흐름 전체 개요

```
[사용자 입력]
  브라우저 폼 (React 컴포넌트)
  └─ 수입·고정지출·저축 항목 입력
  └─ 주간 변동 지출 카테고리별 합산 입력
  └─ 목표 금액·기간 입력
        ↓
[클라이언트 계산 — React + TypeScript]
  저장 전에 프론트에서 계산 가능한 값은 미리 계산
  └─ 잔액, 예산 소진율, 목표 역산값 등
  └─ 계산 결과는 상태(state)로 보관, 화면에 즉시 반영
        ↓
[Supabase DB 저장 — supabase-js]
  계산된 값이 아닌 입력 원본값만 저장
  └─ INSERT / UPDATE / SELECT → Supabase PostgreSQL
  └─ 인증은 Supabase Auth (이메일+비밀번호)
        ↓
[데이터 조회 — 페이지 진입 시]
  Supabase에서 해당 user_id + year_month 기준으로 SELECT
  └─ 조회한 원본값을 프론트에서 다시 계산해 화면 출력
        ↓
[화면 출력 — React 컴포넌트]
  홈 요약 / 타임라인 / 주간 잔액 / 목표 진행률
  └─ 계산 결과는 화면에만 존재, DB에는 원본값만 보존
```

**핵심 원칙:** 계산은 항상 프론트에서, DB에는 원본 입력값만 저장한다. 계산 결과를 DB에 저장하지 않으면 로직 변경 시 재계산이 쉽다.

---

### 1-2. 핵심 계산 로직 (기능별)

---

#### F-01. 월초 재정 세팅

**입력값**
- 수입: `{ name, amount, account, day_of_month }`
- 고정지출: `{ name, amount, account, day_of_month }`
- 저축: `{ name, amount, due_date }`

**처리**
```
total_income    = SUM(수입 항목별 amount)
total_fixed     = SUM(고정지출 항목별 amount)
total_saving    = SUM(저축 항목별 amount)
variable_budget = total_income - total_fixed - total_saving
```

**출력값**
- 이번 달 수입 합계
- 고정 지출 합계
- 저축 합계
- 변동 지출 가용 예산 (`variable_budget`)

**지난달 불러오기 로직**
```typescript
const prevMonth = { year: currentYear, month: currentMonth - 1 }
// Supabase에서 prevMonth 기준 항목 SELECT
// 동일 구조로 currentMonth에 INSERT (id만 새로 발급)
```

---

#### F-02. 홈 요약 화면

**입력값** (Supabase에서 조회)
- 이번 달 수입·고정지출·저축 항목 전체
- 이번 달 주간 변동 지출 누적 합계

**처리**
```
// 오늘 날짜 기준 고정지출 타임라인 분류
past_fixed    = 고정지출 중 day_of_month <= today.date
upcoming_fixed = 고정지출 중 day_of_month > today.date

// 이번 달 누적 변동 지출
total_variable_spent = SUM(weekly_expenses 해당 월 전체)

// 남은 변동 예산
variable_remaining = variable_budget - total_variable_spent

// 이번 달 최종 잔액
remaining_total = total_income - total_fixed - total_saving - total_variable_spent

// 변동 지출 월말 예상액 (현재 주차 기준 선형 추정)
current_week  = Math.ceil(today.date / 7)
projected_variable = (total_variable_spent / current_week) * 4
```

**출력값**
- 수입·고정지출·저축·잔액 요약 카드
- 고정지출 타임라인 (날짜순, 오늘 이후 항목 강조)
- 변동 지출 잔액 + 월말 예상액
- 목표 진행률 카드

---

#### F-03. 주간 변동 지출 입력

**입력값**
- `{ year, month, week_number, category, amount }`
- 기본 카테고리: 식비 / 교통 / 생활용품 / 여가 / 기타

**처리**
```
// 주차 계산 (월 기준 1~5주)
week_number = Math.ceil(today.date / 7)

// 이번 달 누적
total_variable_spent = SUM(weekly_expenses WHERE year=Y AND month=M)

// 잔액
variable_remaining = variable_budget - total_variable_spent

// 월말 예상 (선형 추정)
projected = (total_variable_spent / week_number) * 4
```

**출력값**
- 이번 주 입력 완료 표시
- 이번 달 누적 변동 지출
- 변동 예산 잔액
- "이 속도면 이번 달 약 N만원" 예상액

**주차 중복 처리**
```typescript
// 같은 week_number 데이터 존재 시 → UPSERT
supabase.from('weekly_expenses')
  .upsert({ user_id, year, month, week_number, category, amount })
  .onConflict(['user_id', 'year', 'month', 'week_number', 'category'])
```

---

#### F-04. 목표 역산 계산기

**입력값**
- `{ name, target_amount, duration_months }`

**처리**
```
// 월 필요 저축액
monthly_needed = target_amount / duration_months

// 현재 등록된 저축액과 비교
current_saving = SUM(savings 항목별 amount)  // F-01에서 등록한 값
gap = monthly_needed - current_saving
// gap > 0 → 부족, gap <= 0 → 여유

// 목표 달성 예상일
target_date = today + duration_months (월 단위)

// 단기/장기 분류
type = duration_months <= 12 ? 'short' : 'long'
```

**출력값**
- 월 필요 저축액
- 현재 저축액과 비교 (부족분 또는 여유분)
- 목표 달성 예상 날짜
- 단기 / 장기 배지

---

### 1-3. Supabase 데이터 구조 (테이블 설계 초안)

#### 테이블 목록

```
users (Supabase Auth 기본 제공, 별도 생성 불필요)
├─ income_items       수입 항목
├─ fixed_expenses     고정 지출 항목
├─ savings            저축 항목
├─ weekly_expenses    주간 변동 지출
└─ goals              목표
```

---

#### income_items — 수입 항목

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid PK | 자동 생성 |
| user_id | uuid FK → auth.users | 소유자 |
| year | int | 연도 |
| month | int | 월 (1~12) |
| name | text | 항목명 (예: 월급) |
| amount | int | 금액 (원 단위) |
| account | text | 입금 통장명 |
| day_of_month | int | 입금일 (1~31) |
| created_at | timestamptz | 생성일 |

---

#### fixed_expenses — 고정 지출 항목

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid PK | |
| user_id | uuid FK → auth.users | |
| year | int | |
| month | int | |
| name | text | 항목명 (예: 넷플릭스) |
| amount | int | |
| account | text | 출금 통장명 |
| day_of_month | int | 출금일 |
| created_at | timestamptz | |

---

#### savings — 저축 항목

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid PK | |
| user_id | uuid FK → auth.users | |
| year | int | |
| month | int | |
| name | text | 항목명 (예: 청년적금) |
| amount | int | 월 납입액 |
| due_date | date | 만기일 (nullable) |
| created_at | timestamptz | |

---

#### weekly_expenses — 주간 변동 지출

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid PK | |
| user_id | uuid FK → auth.users | |
| year | int | |
| month | int | |
| week_number | int | 월 기준 주차 (1~5) |
| category | text | 카테고리명 |
| amount | int | 해당 주 카테고리 합산액 |
| created_at | timestamptz | |

UNIQUE 제약: `(user_id, year, month, week_number, category)`

---

#### goals — 목표

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | uuid PK | |
| user_id | uuid FK → auth.users | |
| name | text | 목표명 (예: 전세 보증금) |
| target_amount | int | 목표 금액 |
| duration_months | int | 목표 기간 (월 수) |
| start_date | date | 시작일 |
| created_at | timestamptz | |

---

#### 테이블 관계 요약

```
auth.users
  ├─ 1:N → income_items      (user_id)
  ├─ 1:N → fixed_expenses    (user_id)
  ├─ 1:N → savings           (user_id)
  ├─ 1:N → weekly_expenses   (user_id)
  └─ 1:N → goals             (user_id)
```

모든 테이블에 Supabase RLS(Row Level Security) 적용:
```sql
-- 예시: income_items
CREATE POLICY "본인 데이터만 접근"
ON income_items FOR ALL
USING (auth.uid() = user_id);
```

---

### 1-4. AI 활용 여부

**MVP에서는 AI 미사용.**

모든 계산(잔액, 예산 소진율, 목표 역산, 월말 예상액)은 프론트엔드 TypeScript 로직으로 처리한다. 외부 AI API 호출 없음.

v2 후보로만 메모:
- 지출 패턴 분석 및 절약 제안 (Claude API 또는 OpenAI API)
- 재정 길잡이 챗봇 (저축률 진단, 카드 실적 조언)

---

## 2. 기술 스택 명세

### 2-1. 기술 스택 역할별 정리

| 기술 | 이 서비스에서 하는 일 |
|------|-------------------|
| React + TypeScript | F-01~F-04 모든 화면 컴포넌트 구성. 수입·지출 입력 폼, 홈 요약 카드, 목표 계산기 UI를 타입 안전하게 구현 |
| Vite | 개발 서버 실행 및 프로덕션 번들 빌드. 1인 개발 환경에서 빠른 HMR(Hot Module Replacement)으로 개발 속도 확보 |
| Tailwind CSS | 모든 화면의 레이아웃·색상·반응형 처리. 모바일 우선 반응형 홈 화면, 입력 폼, 타임라인 카드 스타일링 |
| Supabase Auth | 이메일+비밀번호 회원가입·로그인·세션 관리. 로그인 상태에 따라 라우팅 분기 처리 |
| Supabase DB | 수입·고정지출·저축·주간지출·목표 5개 테이블 읽기·쓰기. RLS로 본인 데이터만 접근 가능하게 제한 |
| Vercel | main 브랜치 push 시 자동 배포. 환경변수(Supabase URL, anon key)는 Vercel 환경변수로 관리 |

---

### 2-2. Supabase 사용 범위

**인증**
- 방식: 이메일 + 비밀번호
- 세션 유지: Supabase 기본 설정 (JWT, 자동 갱신)
- 비밀번호 재설정: Supabase 이메일 템플릿 기본 제공 사용

**DB**
- 읽기: 홈 진입 시 해당 월 income_items, fixed_expenses, savings, weekly_expenses, goals 전체 SELECT
- 쓰기: 항목 추가(INSERT), 수정(UPDATE), 삭제(DELETE), 주간지출 중복 입력(UPSERT)

**스토리지**
- MVP에서 미사용. 파일 업로드 기능 없음

**Edge Functions**
- MVP에서 미사용. 모든 계산은 프론트에서 처리

---

### 2-3. 외부 API 또는 라이브러리

| 이름 | 용도 | 필수 여부 |
|------|------|---------|
| `@supabase/supabase-js` | Supabase DB·Auth 클라이언트 | 필수 |
| `react-router-dom` | 페이지 라우팅 (로그인·홈·세팅·목표 등) | 필수 |
| `dayjs` | 날짜 계산 (주차 계산, 만기일, 월말 예상일) | 필수 |
| `zustand` | 전역 상태 관리 (로그인 유저 정보, 이번 달 세팅 데이터) | 권장 |
| `react-hook-form` | 입력 폼 유효성 검사 (수입·지출·저축 등록 폼) | 권장 |

**포함하지 않는 것:** axios(fetch로 충분), chart.js(MVP에서 시각화 최소화), i18n(한국어 단일), date-fns(dayjs로 충분)

---

### 2-4. 폴더 구조 초안

```
moa/
├── public/
│   └── favicon.ico
├── src/
│   ├── main.tsx                   # 앱 진입점
│   ├── App.tsx                    # 라우터 설정
│   │
│   ├── lib/
│   │   ├── supabase.ts            # Supabase 클라이언트 초기화
│   │   └── calc.ts                # 핵심 계산 로직 (잔액, 역산 등) 순수 함수 모음
│   │
│   ├── store/
│   │   └── useAuthStore.ts        # 로그인 유저 전역 상태 (zustand)
│   │
│   ├── hooks/
│   │   ├── useMonthlySetup.ts     # 이번 달 수입·지출·저축 조회·저장
│   │   ├── useWeeklyExpenses.ts   # 주간 변동 지출 조회·저장
│   │   └── useGoals.ts            # 목표 조회·저장
│   │
│   ├── pages/
│   │   ├── Landing.tsx            # 랜딩 페이지 (S-01)
│   │   ├── Login.tsx              # 로그인 (S-03)
│   │   ├── Signup.tsx             # 회원가입 (S-02)
│   │   ├── Onboarding.tsx         # 온보딩 3단계 (S-05~07)
│   │   ├── Home.tsx               # 홈 요약 화면 (S-08)
│   │   ├── Setup.tsx              # 월초 세팅 (S-09)
│   │   ├── WeeklyExpense.tsx      # 주간 지출 입력 (S-10)
│   │   ├── Goals.tsx              # 목표 목록 (S-11)
│   │   ├── GoalForm.tsx           # 목표 추가·수정 (S-12)
│   │   └── MonthlySummary.tsx     # 월말 정산 (S-13)
│   │
│   ├── components/
│   │   ├── layout/
│   │   │   ├── BottomNav.tsx      # 하단 네비게이션
│   │   │   └── PageWrapper.tsx    # 공통 페이지 래퍼
│   │   ├── home/
│   │   │   ├── SummaryCard.tsx    # 수입·지출·잔액 요약 카드
│   │   │   ├── Timeline.tsx       # 고정 지출 타임라인
│   │   │   └── GoalProgress.tsx   # 목표 진행률 카드
│   │   ├── setup/
│   │   │   ├── IncomeForm.tsx     # 수입 항목 입력 폼
│   │   │   ├── ExpenseForm.tsx    # 고정 지출 입력 폼
│   │   │   └── SavingForm.tsx     # 저축 항목 입력 폼
│   │   └── common/
│   │       ├── Button.tsx         # 공통 버튼
│   │       ├── Input.tsx          # 공통 인풋
│   │       └── Toast.tsx          # 저장 완료·오류 토스트
│   │
│   └── types/
│       └── index.ts               # IncomeItem, FixedExpense, Goal 등 타입 정의
│
├── .env.local                     # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├── index.html
├── vite.config.ts
├── tailwind.config.ts
└── tsconfig.json
```

---

### 2-5. 개발 순서 추천 (4주 기준)

#### 1주차 — 기반 세팅 + 인증

목표: 앱이 뜨고 로그인이 된다

```
- Vite + React + TypeScript 프로젝트 생성
- Tailwind CSS 설정
- Supabase 프로젝트 생성, 환경변수 연결
- 회원가입 / 로그인 / 비밀번호 재설정 화면 구현
- Supabase Auth 연동 (세션 유지, 로그아웃)
- react-router-dom 라우팅 구조 세팅
- 로그인 여부에 따른 라우팅 분기 (PrivateRoute)
- Supabase 테이블 5개 생성 + RLS 정책 설정
```

#### 2주차 — 핵심 데이터 입력 (F-01 + 온보딩)

목표: 수입·지출·저축을 입력하고 저장할 수 있다

```
- 온보딩 3단계 화면 구현 (수입 → 고정지출 → 저축)
- 월초 세팅 화면 구현 (항목 추가·수정·삭제)
- Supabase INSERT / UPDATE / DELETE 연동
- 지난달 불러오기 로직 구현
- calc.ts에 기본 계산 함수 작성
  (total_income, total_fixed, variable_budget)
```

#### 3주차 — 홈 + 주간 지출 (F-02 + F-03)

목표: 홈에서 이번 달 구조가 보이고, 주간 지출을 입력할 수 있다

```
- 홈 요약 화면 구현 (SummaryCard, Timeline, GoalProgress)
- 고정 지출 타임라인 로직 (날짜순 정렬, 오늘 이후 강조)
- 주간 변동 지출 입력 화면 구현
- UPSERT 로직 구현 (같은 주차 재입력 처리)
- 월말 예상액 계산 로직 구현
- 변동 예산 잔액 표시
```

#### 4주차 — 목표 계산기 + 마무리 (F-04)

목표: 목표를 등록하고 계산 결과를 볼 수 있다. 배포 완료.

```
- 목표 목록·추가·수정·삭제 화면 구현
- 목표 역산 계산 로직 구현
  (monthly_needed, gap, target_date, type)
- 월말 정산 화면 구현
- 샘플 데이터 (온보딩 건너뜀 대비)
- 모바일 반응형 전체 점검
- Vercel 배포 + 환경변수 설정
- 전체 User Flow 수동 테스트 (UF-01~09)
```

---

**다음 단계 제안**

`lib/calc.ts` 계산 함수부터 TypeScript로 먼저 작성하고 단위 테스트를 돌려보는 걸 추천해요. 계산 로직이 확정되면 UI는 그 위에 조립하면 되니까 1주차 말이나 2주차 초에 calc.ts를 완성해두면 이후 개발이 훨씬 빠릅니다. 필요하면 calc.ts 전체 코드 초안 작성해드릴 수 있어요.
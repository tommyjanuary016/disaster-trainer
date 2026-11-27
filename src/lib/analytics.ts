// 軽量アクセス・練習状況集計モジュール（Firestore / モック時はlocalStorage）
import {
    doc,
    getDoc,
    setDoc,
    deleteDoc,
    increment,
    collection,
    getDocs,
} from 'firebase/firestore'
import { db, USE_MOCK } from './firebase'

const COLLECTION_NAME = 'usage_analytics'
const SUMMARY_DOC_ID = 'summary'

const STORAGE_KEY_DEVICE_ID = 'disaster_analytics_device_id'
const STORAGE_KEY_LAST_DATE = 'disaster_analytics_last_visit_date'
const STORAGE_KEY_MOCK_DATA = 'disaster_analytics_mock_data'

// 画面パスの日本語ラベル定義
export const PAGE_LABELS: Record<string, string> = {
    root: 'トップ（ランチャー）',
    role_select: '役割選択',
    guide: '使い方ガイド',
    knowledge: '知識ライブラリ',
    training: 'QRスキャン（訓練・練習）',
    training_patient: '患者詳細・診察',
    training_triage: 'トリアージ評価',
    training_treatment: '処置スキャン',
    training_actor: '模擬患者画面',
    training_radiology: '放射線技師画面',
    training_lab: '臨床検査技師画面',
    other: 'その他',
}

export interface DailyStat {
    date: string // YYYY-MM-DD
    views: number
    uniqueDevices: number
    experienceStarts: number
}

export interface UsageAnalyticsSummary {
    totalViews: number
    uniqueDevices: number
    experienceStarts: number
    pageViews: Record<string, number>
    roleSelections: Record<string, number>
    dailyStats: DailyStat[] // 直近7日間（新しい順）
    updatedAt?: string
}

interface MockAnalyticsStore {
    totalViews: number
    uniqueDevices: number
    experienceStarts: number
    pageViews: Record<string, number>
    roleSelections: Record<string, number>
    daily: Record<string, DailyStat>
    updatedAt?: string
}

// ローカルタイムゾーンで YYYY-MM-DD を取得
function getTodayKey(): string {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

// 直近N日間の日付キー配列を取得（今日から過去へ）
function getRecentDateKeys(days: number): string[] {
    const keys: string[] = []
    const now = new Date()
    for (let i = 0; i < days; i++) {
        const d = new Date(now)
        d.setDate(now.getDate() - i)
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, '0')
        const day = String(d.getDate()).padStart(2, '0')
        keys.push(`${y}-${m}-${day}`)
    }
    return keys
}

// パスを集計用キーに正規化（管理画面は null を返して除外）
function normalizePathKey(pathname: string): string | null {
    if (pathname.startsWith('/admin') || pathname.startsWith('/qr-generator')) {
        return null
    }
    if (pathname === '/' || pathname === '') return 'root'
    if (pathname.startsWith('/role-select')) return 'role_select'
    if (pathname.startsWith('/guide')) return 'guide'
    if (pathname.startsWith('/knowledge')) return 'knowledge'
    if (pathname.startsWith('/training/triage-patient')) return 'training_triage'
    if (pathname.startsWith('/training/treatment-scan')) return 'training_treatment'
    if (pathname.startsWith('/training/patient')) return 'training_patient'
    if (pathname.startsWith('/training/actor')) return 'training_actor'
    if (pathname.startsWith('/training/radiology')) return 'training_radiology'
    if (pathname.startsWith('/training/lab')) return 'training_lab'
    if (pathname.startsWith('/training')) return 'training'
    return 'other'
}

// 端末の初回訪問・当日初回訪問を判定
function checkAndMarkDeviceVisit(today: string): { isNewDevice: boolean; isNewToday: boolean } {
    if (typeof window === 'undefined') return { isNewDevice: false, isNewToday: false }
    let isNewDevice = false
    let isNewToday = false
    try {
        let deviceId = localStorage.getItem(STORAGE_KEY_DEVICE_ID)
        if (!deviceId) {
            deviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
            localStorage.setItem(STORAGE_KEY_DEVICE_ID, deviceId)
            isNewDevice = true
        }
        const lastDate = localStorage.getItem(STORAGE_KEY_LAST_DATE)
        if (lastDate !== today) {
            localStorage.setItem(STORAGE_KEY_LAST_DATE, today)
            isNewToday = true
        }
    } catch {
        // プライベートブラウズ等でlocalStorageが使えない場合は無視
    }
    return { isNewDevice, isNewToday }
}

// モック用ストア読み書き
function loadMockStore(): MockAnalyticsStore {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_MOCK_DATA)
        if (raw) return JSON.parse(raw)
    } catch {
        // ignore
    }
    return {
        totalViews: 0,
        uniqueDevices: 0,
        experienceStarts: 0,
        pageViews: {},
        roleSelections: {},
        daily: {},
    }
}

function saveMockStore(store: MockAnalyticsStore): void {
    try {
        store.updatedAt = new Date().toISOString()
        localStorage.setItem(STORAGE_KEY_MOCK_DATA, JSON.stringify(store))
    } catch {
        // ignore
    }
}

/**
 * ページ閲覧を記録する（管理画面は自動除外）
 */
export async function trackPageView(pathname: string): Promise<void> {
    const pageKey = normalizePathKey(pathname)
    if (!pageKey) return

    const today = getTodayKey()
    const { isNewDevice, isNewToday } = checkAndMarkDeviceVisit(today)

    if (USE_MOCK || !db) {
        const store = loadMockStore()
        store.totalViews += 1
        if (isNewDevice) store.uniqueDevices += 1
        store.pageViews[pageKey] = (store.pageViews[pageKey] || 0) + 1
        if (!store.daily[today]) {
            store.daily[today] = { date: today, views: 0, uniqueDevices: 0, experienceStarts: 0 }
        }
        store.daily[today].views += 1
        if (isNewToday) store.daily[today].uniqueDevices += 1
        saveMockStore(store)
        return
    }

    try {
        const summaryRef = doc(db, COLLECTION_NAME, SUMMARY_DOC_ID)
        const summaryUpdate: Record<string, any> = {
            totalViews: increment(1),
            pageViews: { [pageKey]: increment(1) },
            updatedAt: new Date().toISOString(),
        }
        if (isNewDevice) {
            summaryUpdate.uniqueDevices = increment(1)
        }

        const dailyRef = doc(db, COLLECTION_NAME, `daily_${today}`)
        const dailyUpdate: Record<string, any> = {
            date: today,
            views: increment(1),
        }
        if (isNewToday) {
            dailyUpdate.uniqueDevices = increment(1)
        }

        await Promise.all([
            setDoc(summaryRef, summaryUpdate, { merge: true }),
            setDoc(dailyRef, dailyUpdate, { merge: true }),
        ])
    } catch {
        // 計測失敗はアプリ本体の動作に影響させない
    }
}

/**
 * 役割選択を記録する
 */
export async function trackRoleSelection(roleLabel: string): Promise<void> {
    if (!roleLabel) return

    if (USE_MOCK || !db) {
        const store = loadMockStore()
        store.roleSelections[roleLabel] = (store.roleSelections[roleLabel] || 0) + 1
        saveMockStore(store)
        return
    }

    try {
        const summaryRef = doc(db, COLLECTION_NAME, SUMMARY_DOC_ID)
        await setDoc(
            summaryRef,
            {
                roleSelections: { [roleLabel]: increment(1) },
                updatedAt: new Date().toISOString(),
            },
            { merge: true }
        )
    } catch {
        // ignore
    }
}

/**
 * 操作体験モード（事前練習）の開始を記録する
 */
export async function trackExperienceModeStart(): Promise<void> {
    const today = getTodayKey()

    if (USE_MOCK || !db) {
        const store = loadMockStore()
        store.experienceStarts += 1
        if (!store.daily[today]) {
            store.daily[today] = { date: today, views: 0, uniqueDevices: 0, experienceStarts: 0 }
        }
        store.daily[today].experienceStarts += 1
        saveMockStore(store)
        return
    }

    try {
        const summaryRef = doc(db, COLLECTION_NAME, SUMMARY_DOC_ID)
        const dailyRef = doc(db, COLLECTION_NAME, `daily_${today}`)
        await Promise.all([
            setDoc(
                summaryRef,
                {
                    experienceStarts: increment(1),
                    updatedAt: new Date().toISOString(),
                },
                { merge: true }
            ),
            setDoc(
                dailyRef,
                {
                    date: today,
                    experienceStarts: increment(1),
                },
                { merge: true }
            ),
        ])
    } catch {
        // ignore
    }
}

/**
 * 管理画面用：集計データを取得する
 */
export async function fetchUsageAnalytics(): Promise<UsageAnalyticsSummary> {
    const recentDates = getRecentDateKeys(7)

    if (USE_MOCK || !db) {
        const store = loadMockStore()
        const dailyStats: DailyStat[] = recentDates.map((date) => ({
            date,
            views: store.daily[date]?.views || 0,
            uniqueDevices: store.daily[date]?.uniqueDevices || 0,
            experienceStarts: store.daily[date]?.experienceStarts || 0,
        }))
        return {
            totalViews: store.totalViews || 0,
            uniqueDevices: store.uniqueDevices || 0,
            experienceStarts: store.experienceStarts || 0,
            pageViews: store.pageViews || {},
            roleSelections: store.roleSelections || {},
            dailyStats,
            updatedAt: store.updatedAt,
        }
    }

    const summarySnap = await getDoc(doc(db, COLLECTION_NAME, SUMMARY_DOC_ID))
    const summaryData = summarySnap.exists() ? summarySnap.data() : {}

    const dailySnaps = await Promise.all(
        recentDates.map((date) => getDoc(doc(db!, COLLECTION_NAME, `daily_${date}`)))
    )

    const dailyStats: DailyStat[] = recentDates.map((date, idx) => {
        const snap = dailySnaps[idx]
        const data = snap.exists() ? snap.data() : {}
        return {
            date,
            views: Number(data.views || 0),
            uniqueDevices: Number(data.uniqueDevices || 0),
            experienceStarts: Number(data.experienceStarts || 0),
        }
    })

    return {
        totalViews: Number(summaryData.totalViews || 0),
        uniqueDevices: Number(summaryData.uniqueDevices || 0),
        experienceStarts: Number(summaryData.experienceStarts || 0),
        pageViews: (summaryData.pageViews as Record<string, number>) || {},
        roleSelections: (summaryData.roleSelections as Record<string, number>) || {},
        dailyStats,
        updatedAt: summaryData.updatedAt as string | undefined,
    }
}

/**
 * 管理画面用：集計データをリセットする
 */
export async function resetUsageAnalytics(): Promise<void> {
    if (USE_MOCK || !db) {
        try {
            localStorage.removeItem(STORAGE_KEY_MOCK_DATA)
            localStorage.removeItem(STORAGE_KEY_DEVICE_ID)
            localStorage.removeItem(STORAGE_KEY_LAST_DATE)
        } catch {
            // ignore
        }
        return
    }

    const colSnap = await getDocs(collection(db, COLLECTION_NAME))
    await Promise.all(colSnap.docs.map((d) => deleteDoc(d.ref)))
}

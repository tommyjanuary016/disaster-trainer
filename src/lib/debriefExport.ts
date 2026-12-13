import { Patient, PatientDispositionDestination } from '../types/patient'
import { PROCEDURES_MASTER } from '../data/procedures'
import { exportCSV } from './csv'

// ------------------------------------------------------------------
// 患者の診療エリア移動履歴・経路・搬出区分ヘルパー
// ------------------------------------------------------------------
export function formatAreaHistory(p: Patient): string {
    if (p.area_history && p.area_history.length > 0) {
        return p.area_history.map(h => h.area).join('→')
    }
    return p.scene_triage_color || '記録なし'
}

export function hasPriorClinicalActionBeforeDisposition(p: Patient): boolean {
    if (p.triage_time_ms || p.initial_vs_time_ms || p.post_vs_time_ms) return true
    if (p.timer_started_at || p.blood_transfusion_requested_at) return true
    if (p.completed_treatments && p.completed_treatments.length > 0) return true
    if (p.active_treatments && p.active_treatments.length > 0) return true
    if (p.area_history && p.area_history.length > 0) return true
    return false
}

export function getPatientEntryRouteLabel(p: Patient): string {
    const hasTriage = Boolean(p.triage_time_ms || p.completed_treatments?.includes('triage'))
    if (hasTriage) return 'トリアージ経由'
    const hasClinical = hasPriorClinicalActionBeforeDisposition(p)
    if (hasClinical) {
        const firstArea = p.area_history?.[0]?.area || p.scene_triage_color
        if (firstArea === '赤') return 'ER直接(赤)'
        return 'T未経由(ER直接等)'
    }
    if (p.disposition) return '搬出のみ記録'
    return '記録なし'
}

export type DispositionCategory = '院内転棟' | '院外搬送' | '帰宅' | '霊安室'

export function classifyDispositionCategory(dest?: PatientDispositionDestination): DispositionCategory {
    switch (dest) {
        case 'transfer':
            return '院外搬送'
        case 'discharge':
            return '帰宅'
        case 'morgue':
            return '霊安室'
        case 'ward':
        case 'icu_hcu':
        case 'or':
        case 'angio':
        default:
            return '院内転棟'
    }
}

const EXAM_AND_IMAGE_IDS = new Set([
    'xray', 'ct', 'contrast_ct', 'mri',
    'blood_test', 'blood_gas', 'ecg', 'echocardiography', 'other_echo',
])

const PROCEDURE_CATEGORY_MAP = new Map<string, string>(
    PROCEDURES_MASTER.map(proc => [proc.id, proc.category])
)

export function getProcedureCategory(treatmentId: string): string {
    if (EXAM_AND_IMAGE_IDS.has(treatmentId)) return '画像・検査'
    return PROCEDURE_CATEGORY_MAP.get(treatmentId) || 'その他'
}

// ------------------------------------------------------------------
// 当該患者で一番初めに行われたアクション時刻（UNIX ms）を取得
// ※セッション開始時に全患者へ一括設定される reception_time_ms ではなく、
//   当該患者に対する実際の初回操作時刻を起点にする
// ------------------------------------------------------------------
export function getPatientFirstActionMs(p: Patient): number | null {
    const candidates: number[] = []
    const pushIfValid = (v?: number | null) => {
        if (typeof v === 'number' && v > 0) candidates.push(v)
    }
    pushIfValid(p.triage_time_ms)
    pushIfValid(p.initial_vs_time_ms)
    pushIfValid(p.post_vs_time_ms)
    pushIfValid(p.timer_started_at)
    pushIfValid(p.blood_transfusion_requested_at)
    pushIfValid(p.disposition?.completed_at_ms)
    if (p.area_history && p.area_history.length > 0) {
        for (const ah of p.area_history) {
            pushIfValid(ah.recorded_at_ms)
        }
    }
    if (p.active_treatments && p.active_treatments.length > 0) {
        for (const at of p.active_treatments) {
            pushIfValid(at.started_at)
        }
    }
    if (candidates.length === 0) return null
    return Math.min(...candidates)
}

// ------------------------------------------------------------------
// 患者データから最終アクティビティ時刻（UNIX ms）を推定
// ------------------------------------------------------------------
export function getLastPatientActivityMs(patients: Patient[]): number | null {
    let maxMs = 0
    for (const p of patients) {
        const candidates = [
            p.disposition?.completed_at_ms,
            p.post_vs_time_ms,
            p.initial_vs_time_ms,
            p.triage_time_ms,
            p.timer_started_at ?? undefined,
            p.blood_transfusion_requested_at ?? undefined,
            ...(p.area_history?.map(ah => ah.recorded_at_ms) || []),
        ]
        for (const c of candidates) {
            if (typeof c === 'number' && c > maxMs) {
                maxMs = c
            }
        }
        if (p.active_treatments && p.active_treatments.length > 0) {
            for (const at of p.active_treatments) {
                if (typeof at.started_at === 'number' && at.started_at > maxMs) {
                    maxMs = at.started_at
                }
            }
        }
    }
    return maxMs > 0 ? maxMs : null
}

// ------------------------------------------------------------------
// 日時・経過時間フォーマットヘルパー
// ------------------------------------------------------------------
export function formatDateTimeJP(ms?: number | null): string {
    if (!ms) return '—'
    const d = new Date(ms)
    const y = d.getFullYear()
    const mo = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const h = String(d.getHours()).padStart(2, '0')
    const mi = String(d.getMinutes()).padStart(2, '0')
    return `${y}/${mo}/${day} ${h}:${mi}`
}

export function formatTimeHMS(ms?: number | null): string {
    if (!ms) return '—'
    const d = new Date(ms)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
}

export function formatMsToMinSec(ms?: number | null): string {
    if (ms === null || ms === undefined || Number.isNaN(ms)) return '—'
    const totalSec = Math.max(0, Math.floor(ms / 1000))
    const m = Math.floor(totalSec / 60)
    const s = totalSec % 60
    return `${m}分${String(s).padStart(2, '0')}秒`
}

export function formatElapsedFromSessionStart(ms?: number | null, sessionStartMs?: number | null): string {
    if (!ms || !sessionStartMs) return ''
    const diffMin = Math.floor((ms - sessionStartMs) / 60000)
    if (diffMin < 0) return `開始${Math.abs(diffMin)}分前`
    return `+${diffMin}分`
}

// ------------------------------------------------------------------
// トリアージ乖離判定（診療エリア自動推定 / 現場トリアージ vs 想定トリアージ）
// ------------------------------------------------------------------
export type TriageMatchStatus = '一致' | 'オーバートリアージ' | 'アンダートリアージ' | '記録なし'

export function evaluateTriageMatch(p: Patient): TriageMatchStatus {
    if (!p.scene_triage_color) return '記録なし'
    if (p.scene_triage_color === p.triage_color) return '一致'
    const severity: Record<string, number> = { '赤': 4, '黄': 3, '緑': 2, '黒': 1 }
    const sceneSev = severity[p.scene_triage_color] || 0
    const realSev = severity[p.triage_color] || 0
    if (sceneSev > realSev) return 'オーバートリアージ'
    if (sceneSev < realSev) return 'アンダートリアージ'
    return '一致'
}

// ------------------------------------------------------------------
// 統計ヘルパー（平均・中央値・最大）
// ------------------------------------------------------------------
export interface DurationStats {
    count: number
    avgMs: number | null
    medianMs: number | null
    maxMs: number | null
}

function calcDurationStats(values: number[]): DurationStats {
    if (values.length === 0) {
        return { count: 0, avgMs: null, medianMs: null, maxMs: null }
    }
    const sorted = [...values].sort((a, b) => a - b)
    const sum = sorted.reduce((a, b) => a + b, 0)
    const mid = Math.floor(sorted.length / 2)
    const medianMs = sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid]
    return {
        count: sorted.length,
        avgMs: Math.round(sum / sorted.length),
        medianMs,
        maxMs: sorted[sorted.length - 1],
    }
}

// ------------------------------------------------------------------
// 訓練全体の振り返り分析サマリー集計
// ------------------------------------------------------------------
export interface DataQualitySummary {
    areaRecordedCount: number
    areaRecordedRatePct: number
    triageStartCount: number
    triageStartRatePct: number
    directErSuspectedCount: number
    initialVsRecordedCount: number
    initialVsRecordedRatePct: number
    disposedCount: number
    disposedRatePct: number
    dispositionWithoutPriorActionCount: number
    hasControllerNotes: boolean
}

export interface DebriefAnalytics {
    totalCount: number
    activeCount: number
    untouchedCount: number
    triageDoneCount: number
    initialVsDoneCount: number
    postVsDoneCount: number
    disposedCount: number
    undisposedCount: number
    deterioratedCount: number
    disposedCpaCount: number
    // 評価可能分母（終了20分前より前に初回接触した患者）
    evaluableCount: number
    evaluablePostVsCount: number
    evaluableDisposedCount: number
    lateContactCount: number
    // 工程別所要時間統計
    arrivalToFirstContact: DurationStats // 病着ボタン→初回接触（待ち時間）
    explicitArrivalCount: number         // 模擬患者本人またはコントローラーが明示的に搬入記録した人数
    receptionToTriage: DurationStats
    triageToInitialVs: DurationStats // トリアージ経由患者のみ（ER直接受入は除外）
    receptionToPostVs: DurationStats
    receptionToDisposition: DurationStats // 搬出のみ記録（0秒）は除外
    dispositionWithoutPriorActionCount: number
    // 搬出カテゴリ別所要時間（院内転棟 / 院外搬送 / 帰宅）
    inHospitalDisposition: DurationStats
    outHospitalDisposition: DurationStats
    dischargeDisposition: DurationStats
    dispositionCategoryBreakdown: Array<{ category: DispositionCategory; count: number }>
    // トリアージ（搬入エリア）精度
    triageEvaluatedCount: number
    triageMatchCount: number
    overTriageList: Patient[]
    underTriageList: Patient[]
    unmeasuredTriageCount: number
    areaMovedPatients: Patient[]
    // 搬出前バイタル再検（赤・黄の搬出済み患者対象）
    disposedNonGreenCount: number
    missedPreTransferVsList: Patient[]
    missedPreTransferAndCpaList: Patient[]
    // 記録なしの必須処置ランキング（全件）＆カテゴリ群別
    missedTreatmentRanking: Array<{ treatmentId: string; treatmentName: string; category: string; missedCount: number; totalRequired: number }>
    missedTreatmentByCategory: Array<{ category: string; missedCount: number; totalRequired: number }>
    // 搬出先内訳
    destinationBreakdown: Array<{ label: string; count: number }>
    // 時間帯別（10分刻み）のアプリ初回接触・搬出件数＋総数整合用内訳
    timeBuckets: Array<{ bucketLabel: string; receptions: number; dispositions: number }>
    untouchedForBucketsCount: number
    outOfRangeForBucketsCount: number
    // 出口スループット
    contactPerHour: number | null
    dispositionPerHour: number | null
    supplyDemandRatio: number | null
    // データ品質サマリー
    dataQuality: DataQualitySummary
}

export function buildDebriefAnalytics(
    patients: Patient[],
    sessionStartMs?: number | null,
    endedAtMs?: number | null,
    controllerNotes?: string
): DebriefAnalytics {
    const totalCount = patients.length
    const activeCount = patients.filter(
        p => p.triage_time_ms || p.initial_vs_time_ms || p.timer_started_at || p.disposition || p.status !== '初期状態' || (p.completed_treatments && p.completed_treatments.length > 0) || (p.area_history && p.area_history.length > 0)
    ).length
    const untouchedCount = Math.max(0, totalCount - activeCount)

    const triageDoneCount = patients.filter(p => p.triage_time_ms || p.completed_treatments?.includes('triage')).length
    const initialVsDoneCount = patients.filter(p => p.initial_vs_time_ms || p.completed_treatments?.includes('vitals')).length
    const postVsDoneCount = patients.filter(p => {
        const reqs = p.required_treatments || []
        const done = p.completed_treatments || []
        return Boolean(p.post_vs_time_ms || p.stabilization_completed || (reqs.length > 0 && reqs.every(r => done.includes(r.treatment_id))))
    }).length

    const disposedPatients = patients.filter(p => Boolean(p.disposition))
    const disposedCount = disposedPatients.length
    const undisposedCount = Math.max(0, totalCount - disposedCount)
    const deterioratedCount = patients.filter(p => p.status === '悪化' || p.status === '急変').length
    const disposedCpaCount = disposedPatients.filter(p => p.disposition?.is_cpa_at_disposition).length

    const effectiveEndMs = endedAtMs || getLastPatientActivityMs(patients)
    const lateThresholdMs = effectiveEndMs ? effectiveEndMs - 20 * 60 * 1000 : null

    const aToFirst: number[] = []
    let explicitArrivalCount = 0
    const rToT: number[] = []
    const tToVs: number[] = []
    const rToPost: number[] = []
    const rToDisp: number[] = []
    const inHospDisp: number[] = []
    const outHospDisp: number[] = []
    const dischargeDisp: number[] = []
    let dispositionWithoutPriorActionCount = 0

    let triageMatchCount = 0
    let unmeasuredTriageCount = 0
    const overTriageList: Patient[] = []
    const underTriageList: Patient[] = []
    const areaMovedPatients: Patient[] = []

    const missedPreTransferVsList: Patient[] = []
    const missedPreTransferAndCpaList: Patient[] = []
    let disposedNonGreenCount = 0

    let evaluableCount = 0
    let evaluablePostVsCount = 0
    let evaluableDisposedCount = 0
    let lateContactCount = 0
    let directErSuspectedCount = 0
    let areaRecordedCount = 0

    const reqStatsMap = new Map<string, { treatmentName: string; category: string; missedCount: number; totalRequired: number }>()
    const reqCatMap = new Map<string, { missedCount: number; totalRequired: number }>()
    const destCountMap = new Map<string, number>()
    const destCatMap = new Map<DispositionCategory, number>()

    for (const p of patients) {
        const base = getPatientFirstActionMs(p)
        const hasTriage = Boolean(p.triage_time_ms || p.completed_treatments?.includes('triage'))
        const hasPriorClinical = hasPriorClinicalActionBeforeDisposition(p)

        // 病着ボタン（本人／コントローラー）→ 初回接触（待ち時間）
        if (p.arrived_at_ms && p.arrived_by && p.arrived_by !== 'auto_scan') {
            explicitArrivalCount++
            if (base && base >= p.arrived_at_ms) {
                aToFirst.push(base - p.arrived_at_ms)
            }
        }

        if (!hasTriage && hasPriorClinical) {
            directErSuspectedCount++
        }
        if (p.scene_triage_color || (p.area_history && p.area_history.length > 0)) {
            areaRecordedCount++
        }
        if (p.area_history && p.area_history.length >= 2) {
            areaMovedPatients.push(p)
        }

        // 評価可能分母判定（終了20分前より前に初回接触した患者）
        const isPostDone = (() => {
            const reqs = p.required_treatments || []
            const done = p.completed_treatments || []
            return Boolean(p.post_vs_time_ms || p.stabilization_completed || (reqs.length > 0 && reqs.every(r => done.includes(r.treatment_id))))
        })()
        if (lateThresholdMs && base) {
            if (base <= lateThresholdMs) {
                evaluableCount++
                if (isPostDone) evaluablePostVsCount++
                if (p.disposition) evaluableDisposedCount++
            } else {
                lateContactCount++
            }
        } else if (base) {
            evaluableCount++
            if (isPostDone) evaluablePostVsCount++
            if (p.disposition) evaluableDisposedCount++
        }

        if (base && p.triage_time_ms && p.triage_time_ms >= base) {
            rToT.push(p.triage_time_ms - base)
        }
        // トリアージ→初期V/Sは実際にトリアージを経由した患者のみを対象にする（ER直接受入を混ぜない）
        if (p.triage_time_ms && p.initial_vs_time_ms && p.initial_vs_time_ms >= p.triage_time_ms) {
            tToVs.push(p.initial_vs_time_ms - p.triage_time_ms)
        }
        if (base && p.post_vs_time_ms && p.post_vs_time_ms >= base) {
            rToPost.push(p.post_vs_time_ms - base)
        }
        if (p.disposition?.completed_at_ms) {
            const cat = classifyDispositionCategory(p.disposition.destination)
            destCatMap.set(cat, (destCatMap.get(cat) || 0) + 1)

            // 搬出以外に先行アクションがない症例（所要0秒）は平均から除外し別掲する
            if (!hasPriorClinical || !base || p.disposition.completed_at_ms <= base) {
                dispositionWithoutPriorActionCount++
            } else {
                const dur = p.disposition.completed_at_ms - base
                rToDisp.push(dur)
                if (cat === '院内転棟') inHospDisp.push(dur)
                else if (cat === '院外搬送') outHospDisp.push(dur)
                else if (cat === '帰宅') dischargeDisp.push(dur)
            }
        }

        const tm = evaluateTriageMatch(p)
        if (tm === '一致') triageMatchCount++
        else if (tm === 'オーバートリアージ') overTriageList.push(p)
        else if (tm === 'アンダートリアージ') underTriageList.push(p)
        else unmeasuredTriageCount++

        const doneList = p.completed_treatments || []
        const hasFinalVs = Boolean(p.post_vs_time_ms || doneList.filter(id => id === 'vitals').length >= 2)
        if (p.disposition && p.triage_color !== '緑') {
            disposedNonGreenCount++
            if (!hasFinalVs) {
                missedPreTransferVsList.push(p)
                if (p.status === '悪化' || p.status === '急変' || p.disposition.is_cpa_at_disposition) {
                    missedPreTransferAndCpaList.push(p)
                }
            }
        }

        if (p.disposition?.destination_label) {
            const label = p.disposition.destination_label
            destCountMap.set(label, (destCountMap.get(label) || 0) + 1)
        }

        const reqList = p.required_treatments || []
        for (const rt of reqList) {
            const cat = getProcedureCategory(rt.treatment_id)
            const cur = reqStatsMap.get(rt.treatment_id) || {
                treatmentName: rt.treatment_name || rt.treatment_id,
                category: cat,
                missedCount: 0,
                totalRequired: 0,
            }
            cur.totalRequired++
            const isMissed = !doneList.includes(rt.treatment_id)
            if (isMissed) {
                cur.missedCount++
            }
            reqStatsMap.set(rt.treatment_id, cur)

            const catCur = reqCatMap.get(cat) || { missedCount: 0, totalRequired: 0 }
            catCur.totalRequired++
            if (isMissed) catCur.missedCount++
            reqCatMap.set(cat, catCur)
        }
    }

    const missedTreatmentRanking = Array.from(reqStatsMap.entries())
        .map(([treatmentId, info]) => ({ treatmentId, ...info }))
        .filter(item => item.missedCount > 0)
        .sort((a, b) => b.missedCount - a.missedCount || a.treatmentName.localeCompare(b.treatmentName, 'ja'))

    const missedTreatmentByCategory = Array.from(reqCatMap.entries())
        .map(([category, info]) => ({ category, ...info }))
        .filter(item => item.missedCount > 0)
        .sort((a, b) => b.missedCount - a.missedCount)

    const destinationBreakdown = Array.from(destCountMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)

    const dispositionCategoryBreakdown = Array.from(destCatMap.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count)

    // 10分刻みの時間帯バケット（セッション開始時刻が分かる場合）＋総数整合用カウント
    const timeBuckets: Array<{ bucketLabel: string; receptions: number; dispositions: number }> = []
    let untouchedForBucketsCount = 0
    let outOfRangeForBucketsCount = 0
    if (sessionStartMs) {
        const bucketMap = new Map<number, { receptions: number; dispositions: number }>()
        const touch = (idx: number) => {
            if (!bucketMap.has(idx)) bucketMap.set(idx, { receptions: 0, dispositions: 0 })
            return bucketMap.get(idx)!
        }
        for (const p of patients) {
            const rMs = p.arrived_at_ms || getPatientFirstActionMs(p)
            if (!rMs) {
                untouchedForBucketsCount++
            } else if (rMs < sessionStartMs) {
                outOfRangeForBucketsCount++
            } else {
                const idx = Math.floor((rMs - sessionStartMs) / 600000)
                if (idx >= 0 && idx < 36) touch(idx).receptions++
                else outOfRangeForBucketsCount++
            }
            const dMs = p.disposition?.completed_at_ms
            if (dMs && dMs >= sessionStartMs) {
                const idx = Math.floor((dMs - sessionStartMs) / 600000)
                if (idx >= 0 && idx < 36) touch(idx).dispositions++
            }
        }
        const indices = Array.from(bucketMap.keys()).sort((a, b) => a - b)
        for (const idx of indices) {
            const b = bucketMap.get(idx)!
            timeBuckets.push({
                bucketLabel: `${idx * 10}〜${(idx + 1) * 10}分`,
                receptions: b.receptions,
                dispositions: b.dispositions,
            })
        }
    }

    // 出口スループット（件/時・需給比）
    let contactPerHour: number | null = null
    let dispositionPerHour: number | null = null
    let supplyDemandRatio: number | null = null
    if (sessionStartMs && effectiveEndMs && effectiveEndMs > sessionStartMs) {
        const hours = (effectiveEndMs - sessionStartMs) / 3600000
        if (hours > 0) {
            contactPerHour = Math.round((activeCount / hours) * 10) / 10
            dispositionPerHour = Math.round((disposedCount / hours) * 10) / 10
            if (disposedCount > 0) {
                supplyDemandRatio = Math.round((activeCount / disposedCount) * 10) / 10
            }
        }
    }

    const toPct = (n: number) => (totalCount > 0 ? Math.round((n / totalCount) * 100) : 0)
    const dataQuality: DataQualitySummary = {
        areaRecordedCount,
        areaRecordedRatePct: toPct(areaRecordedCount),
        triageStartCount: triageDoneCount,
        triageStartRatePct: toPct(triageDoneCount),
        directErSuspectedCount,
        initialVsRecordedCount: initialVsDoneCount,
        initialVsRecordedRatePct: toPct(initialVsDoneCount),
        disposedCount,
        disposedRatePct: toPct(disposedCount),
        dispositionWithoutPriorActionCount,
        hasControllerNotes: Boolean(controllerNotes && controllerNotes.trim().length > 0),
    }

    const triageEvaluatedCount = triageMatchCount + overTriageList.length + underTriageList.length

    return {
        totalCount,
        activeCount,
        untouchedCount,
        triageDoneCount,
        initialVsDoneCount,
        postVsDoneCount,
        disposedCount,
        undisposedCount,
        deterioratedCount,
        disposedCpaCount,
        evaluableCount,
        evaluablePostVsCount,
        evaluableDisposedCount,
        lateContactCount,
        arrivalToFirstContact: calcDurationStats(aToFirst),
        explicitArrivalCount,
        receptionToTriage: calcDurationStats(rToT),
        triageToInitialVs: calcDurationStats(tToVs),
        receptionToPostVs: calcDurationStats(rToPost),
        receptionToDisposition: calcDurationStats(rToDisp),
        dispositionWithoutPriorActionCount,
        inHospitalDisposition: calcDurationStats(inHospDisp),
        outHospitalDisposition: calcDurationStats(outHospDisp),
        dischargeDisposition: calcDurationStats(dischargeDisp),
        dispositionCategoryBreakdown,
        triageEvaluatedCount,
        triageMatchCount,
        overTriageList,
        underTriageList,
        unmeasuredTriageCount,
        areaMovedPatients,
        disposedNonGreenCount,
        missedPreTransferVsList,
        missedPreTransferAndCpaList,
        missedTreatmentRanking,
        missedTreatmentByCategory,
        destinationBreakdown,
        timeBuckets,
        untouchedForBucketsCount,
        outOfRangeForBucketsCount,
        contactPerHour,
        dispositionPerHour,
        supplyDemandRatio,
        dataQuality,
    }
}

// ------------------------------------------------------------------
// Genspark / AI 解析用 Markdown + プロンプト生成
// ------------------------------------------------------------------
export interface BuildPromptParams {
    mode: 'report' | 'slides'
    sessionTitle: string
    sessionStartMs?: number | null
    endedAtMs?: number | null
    formattedDuration: string
    teamRank: string
    survivalRatePct: number
    patients: Patient[]
    analytics: DebriefAnalytics
    controllerNotes?: string
}

export function buildGensparkPromptMarkdown(params: BuildPromptParams): string {
    const {
        mode,
        sessionTitle,
        sessionStartMs,
        endedAtMs,
        formattedDuration,
        teamRank,
        survivalRatePct,
        patients,
        analytics,
        controllerNotes,
    } = params

    const dq = analytics.dataQuality
    const refNote = (pct: number) => (pct < 70 ? '参考値（記録率70%未満のため断定不可）' : '解析可')

    const trainingPremise = [
        '## 本データ・訓練の前提と解析上の留意事項（必ず踏まえて分析すること）',
        '- **アプリの役割（基本思想）**: 本ログは訓練運営をサポートする「災害訓練用アプリ」の記録であり、**訓練のすべてではない**。解析目的のためだけにプレイヤーへ本来の災害医療行為以外の入力作業を負わせない方針（ログイン不要・紙カルテ/タッグおよび口頭・無線伝達を併用・搬出確定は主に模擬患者本人が操作）で運用されている。',
        '- **「記録なし＝未実施」ではない**: ログ上で「記録なし」「再検記録なし」等と表示される項目であっても、直ちに現場の医療ミスや対応漏れと断定せず、**アプリ外での実施・スキャン省略の可能性**を前提として「現場に確認すべき論点・仮説」として建設的に整理すること。',
        '- **当院の災害運用ルール（ER直接受入）**: トリアージエリア立ち上げ前に来院した患者は通常救急体制（ER＝赤エリア担当）で直接受け入れる。したがって、**トリアージ記録を経ずに赤エリアから診療が開始されている症例は正常フローであり、トリアージ漏れや導線不備とみなさないこと**。',
        '- **現場トリアージ（搬入エリア）の記録仕様**: トリアージ画面で色を手入力させる設計ではなく、診療エリア担当（赤／黄／緑）が訓練開始前に担当エリアを選択し、患者QRをスキャンした際に裏側で自動推定される（フリー担当のみ・黒等で未搬入の場合は「記録なし」）。複数エリアが介入した場合は移動履歴（例：黄→赤）が残る。また**「想定トリアージ」はシナリオ作成時の目安であり絶対的正解ではない**。',
        '- **病院搬入時刻（病着）の仕様**: 模擬患者本人または入口コントローラーが「病院に到着した」ボタンを押した時刻を病着時刻（悪化タイマー起点）として記録する。未押下のまま医療者がスキャンした場合はブロックせず自動補完される。明示的な病着記録がある症例では「病着→初回接触（待ち時間）」も算出される。',
        '- **時刻の仕様（0分00秒の意味）**: すべてリアルタイムのアプリ操作時刻であり、工程所要時間の起点は「当該患者で最初にアプリ操作された時刻」である。そのため、**最初に実行された操作（例：初期V/Sが初回操作だった患者の初期V/S所要）は定義上必ず `0分00秒` となる（自動スタンプや計測バグではない）**。時系列の確認には「初回接触(時刻/開始後)」列を参照すること。',
        '- **データ品質の扱い**: 下記の「データ品質サマリー」で記録率が70%未満の指標は**参考値**として扱い、母数不足のまま断定的な評価を行わないこと。また、アプリ側への過剰な入力項目追加（手動時刻入力、トリアージ画面への色入力強制、ブロック型バリデーション等）は現場負荷を増やすため提案しないこと。',
    ].join('\n')

    const headerInstruction = mode === 'report'
        ? [
            '# 指示（病院災害訓練の事後解析・振り返りレポート作成）',
            'あなたは災害医療・病院BCP・救急診療フロー改善の専門家です。',
            '以下の「本データ・訓練の前提」および「データ品質サマリー」を十分に踏まえたうえで、「院内災害訓練ログ（定量データ）」と「コントローラー気づきメモ（定性データ）」を統合し、院内の災害対策委員会および参加職員向けの建設的な振り返り分析レポートを作成してください。',
            '',
            trainingPremise,
            '',
            '## 出力に含めてほしい構成',
            '1. **エグゼクティブサマリー**（今回の訓練の総評・良かった点3つ・今後検討したい着眼点3つ。データ品質上の留意点も冒頭に1〜2行で明記）',
            '2. **時系列フロー・ボトルネック仮説**（時間帯別のアプリ初回接触ピーク、工程別所要時間、院内転棟／院外搬送の出口スループットを踏まえた滞留ポイントの考察。ER直接受入やアプリ外対応の可能性も考慮）',
            '3. **想定トリアージと搬入エリア（現場判断）の振り返り**（記録がある症例を対象に、想定を絶対的正解とせず所見の伝わり方やエリア移動の傾向を考察。記録が0件・少数の場合は「評価対象なし／参考」と明記）',
            '4. **急変・悪化および搬出前V/S再検記録の検証**（該当症例の共通点と、実際の運用確認・安全管理の視点）',
            '5. **記録上「記録なし」となった必須処置の傾向と現場確認ポイント**（カテゴリ群別・項目別に、現場での実施有無・物品/人手/動線の確認事項を整理）',
            '6. **次回訓練に向けた具体的な改善アクションプラン**（臨床・運用・訓練設計の観点で、短期・中期の担当別アクション表）',
        ].join('\n')
        : [
            '# 指示（病院災害訓練 振り返りスライド構成＆Canva展開用原稿の作成）',
            '以下の「本データ・訓練の前提」と「データ品質サマリー」を踏まえ、災害訓練ログとコントローラーメモをもとに、参加職員へのデブリーフィングおよび院内共有用のスライド（8〜10枚構成）を作成してください。',
            '各スライドについて「タイトル」「キーメッセージ（1行）」「掲載する数値・図表案」「発表者トークスクリプト（短め）」を出力し、Canva Proで1枚ポスター／スライドに清書しやすい構成にしてください。',
            '',
            trainingPremise,
            '',
            '## スライド構成案',
            '- スライド1：表紙（訓練名・実施日・総評・「記録なし＝未実施ではない」注記）',
            '- スライド2：全体KPIハイライト（総患者数・評価可能患者数・救命率・搬出実績・記録カバー率）',
            '- スライド3：よかった点（現場で機能した動き）',
            '- スライド4：時系列ピークと滞留ポイント（ER直接受入や出口スループットを踏まえた振り返り）',
            '- スライド5：想定トリアージと搬入エリアの振り返り（評価可能症例のみ。未記録が多い場合は省略または参考扱い）',
            '- スライド6：安全管理の着眼点（搬出前バイタル再検記録と急変対応）',
            '- スライド7：記録上「記録なし」が多かった必須処置・手技（現場実施有無の確認ポイント）',
            '- スライド8：次回訓練に向けた改善アクション（明日から活かせる3つのポイント）',
        ].join('\n')

    const totalMissedReqs = analytics.missedTreatmentRanking.reduce((acc, item) => acc + item.missedCount, 0)
    const bucketedReceptions = analytics.timeBuckets.reduce((acc, b) => acc + b.receptions, 0)

    const kpiSummary = [
        '---',
        '## 訓練基本情報',
        `- **訓練名**: ${sessionTitle}`,
        `- **開始時刻**: ${formatDateTimeJP(sessionStartMs)}`,
        `- **終了時刻**: ${formatDateTimeJP(endedAtMs)}`,
        `- **総訓練時間**: ${formattedDuration}`,
        `- **総合評価**: ${teamRank} RANK（救命率 ${survivalRatePct}%）`,
        '',
        '## データ品質サマリー（最初に確認：記録カバー率）',
        '> ※「記録なし」＝「実施していない」ではありません（アプリ外実施・スキャン省略・ER直接受入を含む）。',
        '| 指標 | 記録件数 / 母数 | カバー率 | 解析上の扱い |',
        '| --- | ---: | ---: | --- |',
        `| 搬入エリア（現場トリアージ相当） | ${dq.areaRecordedCount}/${analytics.totalCount}名 | ${dq.areaRecordedRatePct}% | ${refNote(dq.areaRecordedRatePct)} |`,
        `| トリアージ開始記録 | ${dq.triageStartCount}/${analytics.totalCount}名 | ${dq.triageStartRatePct}% | ER直接受入(T未経由)推定 ${dq.directErSuspectedCount}名を含むため欠測扱い不可 |`,
        `| 初期V/S記録 | ${dq.initialVsRecordedCount}/${analytics.totalCount}名 | ${dq.initialVsRecordedRatePct}% | ${refNote(dq.initialVsRecordedRatePct)} |`,
        `| 搬出完了（転帰）記録 | ${dq.disposedCount}/${analytics.totalCount}名 | ${dq.disposedRatePct}% | ${refNote(dq.disposedRatePct)}${dq.dispositionWithoutPriorActionCount > 0 ? `（うち先行記録なし ${dq.dispositionWithoutPriorActionCount}名は所要時間平均から除外）` : ''} |`,
        `| コントローラー気づきメモ | ${dq.hasControllerNotes ? '入力あり' : '記録なし'} | — | ${dq.hasControllerNotes ? '定性補完あり' : '定性情報なし（現場ヒアリング推奨）'} |`,
        '',
        '## 全体KPIサマリー（分母の区分を併記）',
        `- **全患者数**: ${analytics.totalCount}名（アプリ記録あり ${analytics.activeCount}名 / アプリ記録なし ${analytics.untouchedCount}名）`,
        `- **評価可能患者（終了20分前より前に初回接触）**: ${analytics.evaluableCount}名（うち必須処置記録揃い ${analytics.evaluablePostVsCount}名、搬出記録 ${analytics.evaluableDisposedCount}名） ／ 終盤接触（終了20分前以降）: ${analytics.lateContactCount}名`,
        `- トリアージ開始記録あり: ${analytics.triageDoneCount}/${analytics.totalCount}名（うちトリアージ未経由で診療開始＝ER直接受入等: ${dq.directErSuspectedCount}名）`,
        `- 初期V/S記録あり: ${analytics.initialVsDoneCount}/${analytics.totalCount}名`,
        `- 必須処置・安定化記録揃い: ${analytics.postVsDoneCount}/${analytics.totalCount}名`,
        `- 搬出完了（転帰確定）: ${analytics.disposedCount}/${analytics.totalCount}名（搬出記録なし ${analytics.undisposedCount}名）`,
        `- 急変・悪化発生: ${analytics.deterioratedCount}名（うち搬出時CPA: ${analytics.disposedCpaCount}名）`,
        analytics.contactPerHour !== null
            ? `- **スループット目安**: アプリ初回接触 ${analytics.contactPerHour}件/時 ／ 搬出完了 ${analytics.dispositionPerHour}件/時${analytics.supplyDemandRatio !== null ? `（需給比 ${analytics.supplyDemandRatio}:1）` : ''}`
            : '',
        '',
        '## 工程別所要時間（平均 / 中央値 / 最大）',
        '> ※「初回操作起点」の項目は、その患者で最初に実行された操作自身が定義上 `0分00秒` になります。',
        analytics.arrivalToFirstContact.count > 0
            ? `- 病着 → 初回接触（待ち時間・明示的搬入記録あり）: 平均 ${formatMsToMinSec(analytics.arrivalToFirstContact.avgMs)} / 中央値 ${formatMsToMinSec(analytics.arrivalToFirstContact.medianMs)} / 最大 ${formatMsToMinSec(analytics.arrivalToFirstContact.maxMs)} (n=${analytics.arrivalToFirstContact.count})`
            : '',
        `- 初回操作 → トリアージ開始: 平均 ${formatMsToMinSec(analytics.receptionToTriage.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToTriage.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToTriage.maxMs)} (n=${analytics.receptionToTriage.count})`,
        `- トリアージ開始 → 初期V/S（トリアージ経由患者のみ）: 平均 ${formatMsToMinSec(analytics.triageToInitialVs.avgMs)} / 中央値 ${formatMsToMinSec(analytics.triageToInitialVs.medianMs)} / 最大 ${formatMsToMinSec(analytics.triageToInitialVs.maxMs)} (n=${analytics.triageToInitialVs.count})`,
        `- 初回操作 → 必須処置記録揃い: 平均 ${formatMsToMinSec(analytics.receptionToPostVs.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToPostVs.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToPostVs.maxMs)} (n=${analytics.receptionToPostVs.count})`,
        `- 初回操作 → 搬出完了（先行記録なし除外）: 平均 ${formatMsToMinSec(analytics.receptionToDisposition.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToDisposition.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToDisposition.maxMs)} (n=${analytics.receptionToDisposition.count}${analytics.dispositionWithoutPriorActionCount > 0 ? ` / 除外:${analytics.dispositionWithoutPriorActionCount}名` : ''})`,
        `- うち **院内転棟（病棟・ICU・手術室・カテ室）**: 平均 ${formatMsToMinSec(analytics.inHospitalDisposition.avgMs)} / 中央値 ${formatMsToMinSec(analytics.inHospitalDisposition.medianMs)} (n=${analytics.inHospitalDisposition.count})`,
        `- うち **院外搬送（他院転送）**: 平均 ${formatMsToMinSec(analytics.outHospitalDisposition.avgMs)} / 中央値 ${formatMsToMinSec(analytics.outHospitalDisposition.medianMs)} (n=${analytics.outHospitalDisposition.count})`,
        `- うち **帰宅**: 平均 ${formatMsToMinSec(analytics.dischargeDisposition.avgMs)} / 中央値 ${formatMsToMinSec(analytics.dischargeDisposition.medianMs)} (n=${analytics.dischargeDisposition.count})`,
        '',
        '## 想定トリアージと搬入エリア（現場トリアージ相当）の比較',
        analytics.triageEvaluatedCount > 0
            ? `- 評価対象（エリア記録あり）: ${analytics.triageEvaluatedCount}名（うち 一致: ${analytics.triageMatchCount}名 / オーバートリアージ: ${analytics.overTriageList.length}名 / アンダートリアージ: ${analytics.underTriageList.length}名） ／ 記録なし（分母外）: ${analytics.unmeasuredTriageCount}名`
            : `- 評価対象なし（エリア記録あり 0名 ／ 記録なし ${analytics.unmeasuredTriageCount}名 ※未記録のため精度評価は対象外）`,
        analytics.underTriageList.length > 0
            ? `- **アンダートリアージ傾向症例**: ${analytics.underTriageList.map(p => `${p.name}(想定:${p.triage_color}→搬入:${formatAreaHistory(p)} / ${p.diagnosis})`).join('、')}`
            : (analytics.triageEvaluatedCount > 0 ? '- アンダートリアージ傾向症例: なし' : ''),
        analytics.overTriageList.length > 0
            ? `- **オーバートリアージ傾向症例**: ${analytics.overTriageList.map(p => `${p.name}(想定:${p.triage_color}→搬入:${formatAreaHistory(p)} / ${p.diagnosis})`).join('、')}`
            : (analytics.triageEvaluatedCount > 0 ? '- オーバートリアージ傾向症例: なし' : ''),
        analytics.areaMovedPatients.length > 0
            ? `- **エリア移動（再トリアージ）記録あり**: ${analytics.areaMovedPatients.map(p => `${p.name}(${formatAreaHistory(p)})`).join('、')}`
            : '',
        '',
        '## 搬出前バイタル再検記録 & 防ぎ得た災害死（PDD）検証',
        `- 赤・黄の搬出記録あり患者: ${analytics.disposedNonGreenCount}名`,
        `- 搬出前V/S再検の記録なし（要現場確認）: ${analytics.missedPreTransferVsList.length}名${analytics.missedPreTransferVsList.length > 0 ? `（${analytics.missedPreTransferVsList.map(p => p.name).join('、')}）` : ''}`,
        `- 再検記録なし かつ 悪化/搬出時CPA: ${analytics.missedPreTransferAndCpaList.length}名${analytics.missedPreTransferAndCpaList.length > 0 ? `（${analytics.missedPreTransferAndCpaList.map(p => `${p.name}[${p.diagnosis}]`).join('、')}）` : ''}`,
    ].filter(line => line !== '')

    if (analytics.missedTreatmentRanking.length > 0) {
        kpiSummary.push(
            '',
            `## アプリ上で「記録なし」となった必須処置（全${analytics.missedTreatmentRanking.length}項目・計${totalMissedReqs}件／アプリ外実施含む）`
        )
        if (analytics.missedTreatmentByCategory.length > 0) {
            kpiSummary.push('### カテゴリ群別集計')
            for (const cat of analytics.missedTreatmentByCategory) {
                kpiSummary.push(`- **${cat.category}**: 記録なし ${cat.missedCount}/${cat.totalRequired}件`)
            }
        }
        kpiSummary.push('### 項目別一覧（全件）')
        for (const item of analytics.missedTreatmentRanking) {
            kpiSummary.push(`- ${item.treatmentName} [${item.category}]: 記録なし ${item.missedCount}/${item.totalRequired}件`)
        }
    }

    if (analytics.destinationBreakdown.length > 0) {
        kpiSummary.push('', '## 搬出先（転帰）内訳')
        if (analytics.dispositionCategoryBreakdown.length > 0) {
            kpiSummary.push(`- 区分別: ${analytics.dispositionCategoryBreakdown.map(c => `${c.category} ${c.count}名`).join(' ／ ')}`)
        }
        kpiSummary.push(analytics.destinationBreakdown.map(d => `- ${d.label}: ${d.count}名`).join('\n'))
    }

    if (analytics.timeBuckets.length > 0) {
        kpiSummary.push(
            '',
            '## 時間帯別（10分刻み）のアプリ初回接触・搬出完了件数',
            `> ※「アプリ初回接触」は当該患者に対して最初にQRスキャン等の操作が行われた時刻（訓練開始起点）。全${analytics.totalCount}名 ＝ 下記集計内 ${bucketedReceptions}名 ＋ アプリ記録なし ${analytics.untouchedForBucketsCount}名${analytics.outOfRangeForBucketsCount > 0 ? ` ＋ 開始前/範囲外 ${analytics.outOfRangeForBucketsCount}名` : ''}。`,
            '| 時間帯 | アプリ初回接触 | 搬出完了 |',
            '| --- | ---: | ---: |'
        )
        for (const b of analytics.timeBuckets) {
            kpiSummary.push(`| ${b.bucketLabel} | ${b.receptions}名 | ${b.dispositions}名 |`)
        }
    }

    if (controllerNotes && controllerNotes.trim()) {
        kpiSummary.push('', '## コントローラー気づき・定性メモ', controllerNotes.trim())
    } else {
        kpiSummary.push('', '## コントローラー気づき・定性メモ', '（記録なし。必要に応じて現場での気づき・無線状況・詰まった箇所・アプリ外対応の実態を追記してください）')
    }

    // 患者別詳細テーブル
    const tableLines = [
        '',
        '## 患者別詳細ログ',
        '> ※「記録なし」はアプリ未入力を意味し、現場での未実施を断定するものではありません。',
        '| ID | 氏名 | 想定T | 搬入エリア(履歴) | T比較 | 経路 | 診断名 | 状態 | 初回接触(開始後) | T開始(初回起点) | 初期V/S(初回起点) | 処置揃い(初回起点) | 搬出先(所要) | 搬出前V/S | 記録なしの必須処置 |',
        '| ---: | --- | :---: | :---: | :---: | :---: | --- | :---: | :---: | :---: | :---: | :---: | --- | :---: | --- |',
    ]

    for (const p of patients) {
        const base = getPatientFirstActionMs(p)
        const hasPriorClinical = hasPriorClinicalActionBeforeDisposition(p)
        const firstContactStr = base
            ? `${formatTimeHMS(base)}${sessionStartMs ? ` (${formatElapsedFromSessionStart(base, sessionStartMs)})` : ''}`
            : '記録なし'
        const tDelta = base && p.triage_time_ms ? formatMsToMinSec(p.triage_time_ms - base) : '—'
        const vsDelta = base && p.initial_vs_time_ms ? formatMsToMinSec(p.initial_vs_time_ms - base) : '—'
        const postDelta = base && p.post_vs_time_ms ? formatMsToMinSec(p.post_vs_time_ms - base) : '—'
        const dispStr = p.disposition
            ? `${p.disposition.destination_label}(${
                !hasPriorClinical || !base || p.disposition.completed_at_ms <= base
                    ? '先行記録なし'
                    : formatMsToMinSec(p.disposition.completed_at_ms - base)
            })`
            : '搬出記録なし'
        const doneList = p.completed_treatments || []
        const hasFinalVs = Boolean(p.post_vs_time_ms || doneList.filter(id => id === 'vitals').length >= 2)
        const preVsStr = hasFinalVs ? '記録あり' : (p.disposition && p.triage_color !== '緑' ? '再検記録なし' : '—')
        const missedReqs = (p.required_treatments || [])
            .filter(rt => !doneList.includes(rt.treatment_id))
            .map(rt => rt.treatment_name)
            .join('・') || 'なし'
        const statusStr = p.disposition?.is_cpa_at_disposition ? '搬出時CPA' : p.status

        tableLines.push(
            `| ${p.id} | ${p.name} | ${p.triage_color} | ${formatAreaHistory(p)} | ${evaluateTriageMatch(p)} | ${getPatientEntryRouteLabel(p)} | ${p.diagnosis || '—'} | ${statusStr} | ${firstContactStr} | ${tDelta} | ${vsDelta} | ${postDelta} | ${dispStr} | ${preVsStr} | ${missedReqs} |`
        )
    }

    return [headerInstruction, ...kpiSummary, ...tableLines].join('\n')
}

// ------------------------------------------------------------------
// ファイルダウンロードヘルパー（CSV / Markdown）
// ------------------------------------------------------------------
function triggerDownload(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
}

export function downloadDebriefCSV(patients: Patient[], sessionTitle: string): void {
    const csvContent = exportCSV(patients)
    const dateStr = new Date().toISOString().slice(0, 10)
    const safeTitle = (sessionTitle || 'training').replace(/[\\/:*?"<>|\s]+/g, '_')
    triggerDownload(csvContent, `訓練振り返りログ_${safeTitle}_${dateStr}.csv`, 'text/csv;charset=utf-8;')
}

export function downloadDebriefMarkdown(markdownContent: string, sessionTitle: string): void {
    const dateStr = new Date().toISOString().slice(0, 10)
    const safeTitle = (sessionTitle || 'training').replace(/[\\/:*?"<>|\s]+/g, '_')
    triggerDownload(markdownContent, `Genspark解析用_${safeTitle}_${dateStr}.md`, 'text/markdown;charset=utf-8;')
}

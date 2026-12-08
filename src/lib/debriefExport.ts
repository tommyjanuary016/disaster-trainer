import { Patient } from '../types/patient'
import { exportCSV } from './csv'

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

// ------------------------------------------------------------------
// トリアージ乖離判定
// ------------------------------------------------------------------
export type TriageMatchStatus = '一致' | 'オーバートリアージ' | 'アンダートリアージ' | '未測定'

export function evaluateTriageMatch(p: Patient): TriageMatchStatus {
    if (!p.scene_triage_color) return '未測定'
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
    // 工程別所要時間統計
    receptionToTriage: DurationStats
    triageToInitialVs: DurationStats
    receptionToPostVs: DurationStats
    receptionToDisposition: DurationStats
    // トリアージ精度
    triageMatchCount: number
    overTriageList: Patient[]
    underTriageList: Patient[]
    unmeasuredTriageCount: number
    // 搬出前バイタル再検（赤・黄の搬出済み患者対象）
    disposedNonGreenCount: number
    missedPreTransferVsList: Patient[]
    missedPreTransferAndCpaList: Patient[]
    // 未完了になりやすい必須処置ランキング
    missedTreatmentRanking: Array<{ treatmentId: string; treatmentName: string; missedCount: number; totalRequired: number }>
    // 搬出先内訳
    destinationBreakdown: Array<{ label: string; count: number }>
    // 時間帯別（10分刻み）の受付・搬出件数
    timeBuckets: Array<{ bucketLabel: string; receptions: number; dispositions: number }>
}

export function buildDebriefAnalytics(
    patients: Patient[],
    sessionStartMs?: number | null
): DebriefAnalytics {
    const totalCount = patients.length
    const activeCount = patients.filter(
        p => p.triage_time_ms || p.initial_vs_time_ms || p.timer_started_at || p.status !== '初期状態' || (p.completed_treatments && p.completed_treatments.length > 0)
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

    const rToT: number[] = []
    const tToVs: number[] = []
    const rToPost: number[] = []
    const rToDisp: number[] = []

    let triageMatchCount = 0
    let unmeasuredTriageCount = 0
    const overTriageList: Patient[] = []
    const underTriageList: Patient[] = []

    const missedPreTransferVsList: Patient[] = []
    const missedPreTransferAndCpaList: Patient[] = []
    let disposedNonGreenCount = 0

    const reqStatsMap = new Map<string, { treatmentName: string; missedCount: number; totalRequired: number }>()
    const destCountMap = new Map<string, number>()

    for (const p of patients) {
        const base = getPatientFirstActionMs(p)
        if (base && p.triage_time_ms && p.triage_time_ms >= base) {
            rToT.push(p.triage_time_ms - base)
        }
        const vsBase = p.triage_time_ms || base
        if (vsBase && p.initial_vs_time_ms && p.initial_vs_time_ms >= vsBase) {
            tToVs.push(p.initial_vs_time_ms - vsBase)
        }
        if (base && p.post_vs_time_ms && p.post_vs_time_ms >= base) {
            rToPost.push(p.post_vs_time_ms - base)
        }
        if (base && p.disposition?.completed_at_ms && p.disposition.completed_at_ms >= base) {
            rToDisp.push(p.disposition.completed_at_ms - base)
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
            const cur = reqStatsMap.get(rt.treatment_id) || {
                treatmentName: rt.treatment_name || rt.treatment_id,
                missedCount: 0,
                totalRequired: 0,
            }
            cur.totalRequired++
            if (!doneList.includes(rt.treatment_id)) {
                cur.missedCount++
            }
            reqStatsMap.set(rt.treatment_id, cur)
        }
    }

    const missedTreatmentRanking = Array.from(reqStatsMap.entries())
        .map(([treatmentId, info]) => ({ treatmentId, ...info }))
        .filter(item => item.missedCount > 0)
        .sort((a, b) => b.missedCount - a.missedCount)

    const destinationBreakdown = Array.from(destCountMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)

    // 10分刻みの時間帯バケット（セッション開始時刻が分かる場合）
    const timeBuckets: Array<{ bucketLabel: string; receptions: number; dispositions: number }> = []
    if (sessionStartMs) {
        const bucketMap = new Map<number, { receptions: number; dispositions: number }>()
        const touch = (idx: number) => {
            if (!bucketMap.has(idx)) bucketMap.set(idx, { receptions: 0, dispositions: 0 })
            return bucketMap.get(idx)!
        }
        for (const p of patients) {
            const rMs = getPatientFirstActionMs(p)
            if (rMs && rMs >= sessionStartMs) {
                const idx = Math.floor((rMs - sessionStartMs) / 600000)
                if (idx >= 0 && idx < 36) touch(idx).receptions++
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
        receptionToTriage: calcDurationStats(rToT),
        triageToInitialVs: calcDurationStats(tToVs),
        receptionToPostVs: calcDurationStats(rToPost),
        receptionToDisposition: calcDurationStats(rToDisp),
        triageMatchCount,
        overTriageList,
        underTriageList,
        unmeasuredTriageCount,
        disposedNonGreenCount,
        missedPreTransferVsList,
        missedPreTransferAndCpaList,
        missedTreatmentRanking,
        destinationBreakdown,
        timeBuckets,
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

    const trainingPremise = [
        '## 本データ・訓練の前提と解析上の留意事項（必ず踏まえて分析すること）',
        '- 本ログは、訓練運営をサポートする「災害訓練用アプリ」を通じて取得された記録である。',
        '- **このアプリはあくまで訓練運営のサポート的役割であり、アプリ上の記録が訓練のすべてではない。**',
        '- 実際の訓練現場では、アプリ外で診察・手技の実施、物品や人手の確保、カルテ記載、無線・口頭での情報共有などが行われている。',
        '- したがって、ログ上で「未完了」「未再検」「時間遅延」等に見える項目であっても、直ちに現場の医療ミスや対応漏れと断定せず、**アプリ入力・スキャン漏れやアプリ外対応の可能性**を常に考慮し、「現場に確認すべき論点・仮説」として建設的に整理すること。',
        '- **「想定トリアージ」は模擬患者を作成した際の想定（目安）であり、絶対的な正解ではない。** 現場トリアージとの差異は誤判定と決めつけず、所見の伝わり方・判断基準のすり合わせや次回シナリオ調整の材料として扱うこと。',
    ].join('\n')

    const headerInstruction = mode === 'report'
        ? [
            '# 指示（病院災害訓練の事後解析・振り返りレポート作成）',
            'あなたは災害医療・病院BCP・救急診療フロー改善の専門家です。',
            '以下の「本データ・訓練の前提」を十分に踏まえたうえで、「院内災害訓練ログ（定量データ）」と「コントローラー気づきメモ（定性データ）」を統合し、院内の災害対策委員会および参加職員向けの建設的な振り返り分析レポートを作成してください。',
            '',
            trainingPremise,
            '',
            '## 出力に含めてほしい構成',
            '1. **エグゼクティブサマリー**（今回の訓練の総評・良かった点3つ・今後検討したい着眼点3つ）',
            '2. **工程別タイムライン・ボトルネック仮説**（初回アクション→トリアージ→初期V/S→処置完了→搬出のどこで滞留が見られたか、時間帯ピークと合わせて分析。アプリ外対応や入力タイミングのズレの可能性も併記）',
            '3. **想定トリアージと現場トリアージの差異の振り返り**（想定を絶対的正解とせず、乖離が見られた症例の傾向と、現場判断・演技・診療エリア負荷の観点からの考察）',
            '4. **急変・悪化および搬出前V/S再検記録の検証**（該当症例の共通点と、実際の運用確認・再発防止の視点）',
            '5. **アプリ運用（記録・スキャン）と実臨床・動線上の課題の切り分け**（ログの抜け・遅れが「現場の忙しさによるアプリ操作の制約」か「物品・人手・動線・カルテ記載等の運用課題」かを切り分けて論点化）',
            '6. **次回訓練に向けた具体的な改善アクションプラン**（短期・中期の担当別アクション表）',
        ].join('\n')
        : [
            '# 指示（病院災害訓練 振り返りスライド構成＆Canva展開用原稿の作成）',
            '以下の「本データ・訓練の前提」を踏まえ、災害訓練ログとコントローラーメモをもとに、参加職員へのデブリーフィングおよび院内共有用のスライド（8〜10枚構成）を作成してください。',
            '各スライドについて「タイトル」「キーメッセージ（1行）」「掲載する数値・図表案」「発表者トークスクリプト（短め）」を出力し、Canva Proで1枚ポスター／スライドに清書しやすい構成にしてください。',
            '',
            trainingPremise,
            '',
            '## スライド構成案',
            '- スライド1：表紙（訓練名・実施日・総評・アプリログの位置づけ注記）',
            '- スライド2：全体KPIハイライト（総患者数・救命率・平均搬出時間・記録上の完了状況）',
            '- スライド3：よかった点（現場で機能した動き）',
            '- スライド4：工程別タイムラインと滞留ポイント（アプリ外対応の可能性も踏まえた振り返り）',
            '- スライド5：想定トリアージと現場判断のすり合わせ（差異が出た症例の共有）',
            '- スライド6：安全管理の着眼点（搬出前バイタル再検と急変対応）',
            '- スライド7：記録上未完了になりやすかった必須処置・手技（実施漏れか入力漏れかの確認ポイント）',
            '- スライド8：次回訓練に向けた改善アクション（明日から活かせる3つのポイント）',
        ].join('\n')

    const kpiSummary = [
        '---',
        '## 訓練基本情報',
        `- **訓練名**: ${sessionTitle}`,
        `- **開始時刻**: ${formatDateTimeJP(sessionStartMs)}`,
        `- **終了時刻**: ${formatDateTimeJP(endedAtMs)}`,
        `- **総訓練時間**: ${formattedDuration}`,
        `- **総合評価**: ${teamRank} RANK（救命率 ${survivalRatePct}%）`,
        '',
        '## 全体KPIサマリー',
        `- 総患者数: ${analytics.totalCount}名（着手済 ${analytics.activeCount}名 / 未着手 ${analytics.untouchedCount}名）`,
        `- トリアージ完了: ${analytics.triageDoneCount}/${analytics.totalCount}名`,
        `- 初期V/S測定済: ${analytics.initialVsDoneCount}/${analytics.totalCount}名`,
        `- 必須処置・安定化完了: ${analytics.postVsDoneCount}/${analytics.totalCount}名`,
        `- 搬出完了（転帰確定）: ${analytics.disposedCount}/${analytics.totalCount}名（未搬出 ${analytics.undisposedCount}名）`,
        `- 急変・悪化発生: ${analytics.deterioratedCount}名（うち搬出時CPA: ${analytics.disposedCpaCount}名）`,
        '',
        '## 工程別所要時間（当該患者の初回アクション起点：平均 / 中央値 / 最大）',
        `- 初回アクション → トリアージ: 平均 ${formatMsToMinSec(analytics.receptionToTriage.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToTriage.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToTriage.maxMs)} (n=${analytics.receptionToTriage.count})`,
        `- トリアージ → 初期V/S: 平均 ${formatMsToMinSec(analytics.triageToInitialVs.avgMs)} / 中央値 ${formatMsToMinSec(analytics.triageToInitialVs.medianMs)} / 最大 ${formatMsToMinSec(analytics.triageToInitialVs.maxMs)} (n=${analytics.triageToInitialVs.count})`,
        `- 初回アクション → 処置完了: 平均 ${formatMsToMinSec(analytics.receptionToPostVs.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToPostVs.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToPostVs.maxMs)} (n=${analytics.receptionToPostVs.count})`,
        `- 初回アクション → 搬出完了: 平均 ${formatMsToMinSec(analytics.receptionToDisposition.avgMs)} / 中央値 ${formatMsToMinSec(analytics.receptionToDisposition.medianMs)} / 最大 ${formatMsToMinSec(analytics.receptionToDisposition.maxMs)} (n=${analytics.receptionToDisposition.count})`,
        '',
        '## トリアージ精度',
        `- 一致: ${analytics.triageMatchCount}名 / オーバートリアージ: ${analytics.overTriageList.length}名 / アンダートリアージ: ${analytics.underTriageList.length}名 / 未測定: ${analytics.unmeasuredTriageCount}名`,
        analytics.underTriageList.length > 0
            ? `- **アンダートリアージ症例**: ${analytics.underTriageList.map(p => `${p.name}(想定:${p.triage_color}→現場:${p.scene_triage_color} / ${p.diagnosis})`).join('、')}`
            : '- アンダートリアージ症例: なし',
        analytics.overTriageList.length > 0
            ? `- **オーバートリアージ症例**: ${analytics.overTriageList.map(p => `${p.name}(想定:${p.triage_color}→現場:${p.scene_triage_color} / ${p.diagnosis})`).join('、')}`
            : '- オーバートリアージ症例: なし',
        '',
        '## 搬出前バイタル再検 & 防ぎ得た災害死（PDD）検証',
        `- 赤・黄の搬出済み患者: ${analytics.disposedNonGreenCount}名`,
        `- 搬出前V/S未再検のまま搬出: ${analytics.missedPreTransferVsList.length}名${analytics.missedPreTransferVsList.length > 0 ? `（${analytics.missedPreTransferVsList.map(p => p.name).join('、')}）` : ''}`,
        `- 未再検かつ悪化/搬出時CPA: ${analytics.missedPreTransferAndCpaList.length}名${analytics.missedPreTransferAndCpaList.length > 0 ? `（${analytics.missedPreTransferAndCpaList.map(p => `${p.name}[${p.diagnosis}]`).join('、')}）` : ''}`,
    ]

    if (analytics.missedTreatmentRanking.length > 0) {
        kpiSummary.push('', '## 未完了になった必須処置（件数順）')
        for (const item of analytics.missedTreatmentRanking.slice(0, 8)) {
            kpiSummary.push(`- ${item.treatmentName}: 未完了 ${item.missedCount}/${item.totalRequired}件`)
        }
    }

    if (analytics.destinationBreakdown.length > 0) {
        kpiSummary.push('', '## 搬出先（転帰）内訳')
        kpiSummary.push(analytics.destinationBreakdown.map(d => `- ${d.label}: ${d.count}名`).join('\n'))
    }

    if (analytics.timeBuckets.length > 0) {
        kpiSummary.push('', '## 時間帯別（10分刻み）の受付・搬出件数')
        kpiSummary.push('| 時間帯 | 受付・投入 | 搬出完了 |', '| --- | ---: | ---: |')
        for (const b of analytics.timeBuckets) {
            kpiSummary.push(`| ${b.bucketLabel} | ${b.receptions}名 | ${b.dispositions}名 |`)
        }
    }

    if (controllerNotes && controllerNotes.trim()) {
        kpiSummary.push('', '## コントローラー気づき・定性メモ', controllerNotes.trim())
    } else {
        kpiSummary.push('', '## コントローラー気づき・定性メモ', '（未入力。必要に応じて現場での気づき・無線状況・詰まった箇所をここに追記してください）')
    }

    // 患者別詳細テーブル
    const tableLines = [
        '',
        '## 患者別詳細ログ',
        '| ID | 氏名 | 想定T | 現場T | T判定 | 診断名 | 状態 | T所要 | 初期V/S | 処置完了 | 搬出先(所要) | 搬出前V/S | 未実施必須処置 |',
        '| ---: | --- | :---: | :---: | :---: | --- | :---: | :---: | :---: | :---: | --- | :---: | --- |',
    ]

    for (const p of patients) {
        const base = getPatientFirstActionMs(p)
        const tDelta = base && p.triage_time_ms ? formatMsToMinSec(p.triage_time_ms - base) : '—'
        const vsDelta = base && p.initial_vs_time_ms ? formatMsToMinSec(p.initial_vs_time_ms - base) : '—'
        const postDelta = base && p.post_vs_time_ms ? formatMsToMinSec(p.post_vs_time_ms - base) : '—'
        const dispStr = p.disposition
            ? `${p.disposition.destination_label}${base ? `(${formatMsToMinSec(p.disposition.completed_at_ms - base)})` : ''}`
            : '未搬出'
        const doneList = p.completed_treatments || []
        const hasFinalVs = Boolean(p.post_vs_time_ms || doneList.filter(id => id === 'vitals').length >= 2)
        const preVsStr = hasFinalVs ? '済' : (p.disposition && p.triage_color !== '緑' ? '未再検' : '—')
        const missedReqs = (p.required_treatments || [])
            .filter(rt => !doneList.includes(rt.treatment_id))
            .map(rt => rt.treatment_name)
            .join('・') || 'なし'
        const statusStr = p.disposition?.is_cpa_at_disposition ? '搬出時CPA' : p.status

        tableLines.push(
            `| ${p.id} | ${p.name} | ${p.triage_color} | ${p.scene_triage_color || '未'} | ${evaluateTriageMatch(p)} | ${p.diagnosis || '—'} | ${statusStr} | ${tDelta} | ${vsDelta} | ${postDelta} | ${dispStr} | ${preVsStr} | ${missedReqs} |`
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

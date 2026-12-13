import { Patient } from '../types/patient'
import {
    evaluateTriageMatch,
    formatAreaHistory,
    getPatientEntryRouteLabel,
    hasPriorClinicalActionBeforeDisposition,
    formatTimeHMS,
    formatMsToMinSec,
    getPatientFirstActionMs,
} from './debriefExport'

export interface SheetsExportMeta {
    sessionId?: string | null
    sessionTitle?: string | null
    sessionStartMs?: number | null
}

export async function exportToGoogleSheets(
    webhookUrl: string,
    patients: Patient[],
    meta?: SheetsExportMeta
): Promise<boolean> {
    try {
        const payload = {
            timestamp: new Date().toISOString(),
            sessionId: meta?.sessionId || '',
            sessionTitle: meta?.sessionTitle || '',
            patients: patients.map(p => {
                const base = getPatientFirstActionMs(p)
                const hasPriorClinical = hasPriorClinicalActionBeforeDisposition(p)
                const doneList = p.completed_treatments || []
                const hasFinalVs = Boolean(p.post_vs_time_ms || doneList.filter(id => id === 'vitals').length >= 2)
                return {
                    // 既存フィールド（後方互換維持）
                    id: p.id,
                    name: p.name,
                    triageColor: p.triage_color,
                    diagnosis: p.diagnosis,
                    status: p.status,
                    appliedTreatment: p.applied_treatment_id || '',
                    completedTreatments: doneList.join(', '),
                    // 振り返り・KPI分析用拡張フィールド
                    sceneTriageColor: p.scene_triage_color || '記録なし',
                    areaHistory: formatAreaHistory(p),
                    entryRoute: getPatientEntryRouteLabel(p),
                    triageMatch: evaluateTriageMatch(p),
                    arrivedTime: formatTimeHMS(p.arrived_at_ms),
                    arrivedBy: p.arrived_by || '',
                    waitBeforeContact: p.arrived_at_ms && p.arrived_by && p.arrived_by !== 'auto_scan' && base && base >= p.arrived_at_ms
                        ? formatMsToMinSec(base - p.arrived_at_ms)
                        : '—',
                    receptionTime: formatTimeHMS(base),
                    triageTime: formatTimeHMS(p.triage_time_ms),
                    initialVsTime: formatTimeHMS(p.initial_vs_time_ms),
                    postVsTime: formatTimeHMS(p.post_vs_time_ms),
                    triageDuration: base && p.triage_time_ms ? formatMsToMinSec(p.triage_time_ms - base) : '—',
                    initialVsDuration: p.triage_time_ms && p.initial_vs_time_ms && p.initial_vs_time_ms >= p.triage_time_ms
                        ? formatMsToMinSec(p.initial_vs_time_ms - p.triage_time_ms)
                        : '—',
                    postVsDuration: base && p.post_vs_time_ms ? formatMsToMinSec(p.post_vs_time_ms - base) : '—',
                    dispositionLabel: p.disposition?.destination_label || '搬出記録なし',
                    dispositionTime: formatTimeHMS(p.disposition?.completed_at_ms),
                    dispositionDuration: p.disposition?.completed_at_ms
                        ? (!hasPriorClinical || !base || p.disposition.completed_at_ms <= base
                            ? '先行記録なし'
                            : formatMsToMinSec(p.disposition.completed_at_ms - base))
                        : '—',
                    isCpaAtDisposition: Boolean(p.disposition?.is_cpa_at_disposition),
                    preTransferVsChecked: hasFinalVs ? '記録あり' : (p.disposition && p.triage_color !== '緑' ? '再検記録なし' : '—'),
                }
            })
        }

        // GAS Web App へ POST データ送信
        await fetch(webhookUrl, {
            method: 'POST',
            mode: 'no-cors', // クロスオリジン回避のため
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        })

        // no-cors通信ではレスポンス内容を読み取れないため、例外が発生しなければ成功とみなす
        return true
    } catch (error) {
        console.error('Google Sheets へのエクスポートに失敗しました:', error)
        return false
    }
}

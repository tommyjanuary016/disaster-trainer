import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Patient } from '../types/patient'
import { usePatient } from '../hooks/usePatient'
import { useTimer } from '../hooks/useTimer'
import { useDeterioration } from '../hooks/useDeterioration'
import VitalsCard from '../components/VitalsCard'
import FindingsCard from '../components/FindingsCard'
import LockTimerOverlay from '../components/LockTimerOverlay'
import PatientPictogram from '../components/PatientPictogram'
import LoadingScreen from '../components/LoadingScreen'
import { DispositionModal } from '../components/DispositionModal'
import { AreaZoneBadge } from '../components/AreaZoneBadge'
import { PROCEDURE_NAMES } from './TreatmentScanPage'

// 診察手技一覧
const EXAM_IDS = ['head_and_neck', 'chest', 'abdomen_and_pelvis', 'limbs', 'fast', 'ample', 'background']

// 手技のラベルマッピング
const PROCEDURE_LABELS: Record<string, string> = {
    vitals:             'バイタル測定',
    head_and_neck:      '頭頸部診察',
    chest:              '胸部診察',
    abdomen_and_pelvis: '腹部・骨盤診察',
    limbs:              '四肢診察',
    fast:               'FAST',
    ample:              'AMPLE',
    background:         '背景聴取',
}

const PatientDetailPage: React.FC = () => {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const location = useLocation()
    const patientId = id ? parseInt(id) : null
    const { patient: fetchedPatient, loading, error } = usePatient(patientId)
    const [overridePatient, setOverridePatient] = useState<Patient | null>(null)
    const [showDispositionModal, setShowDispositionModal] = useState(false)

    useEffect(() => {
        const statePatient = (location.state as { updatedPatient?: Patient })?.updatedPatient
        if (statePatient) {
            setOverridePatient(statePatient)
        }
    }, [location.state])

    // fetchedPatient 側が更新された（手技完了やタイマー同期など）場合、古い overridePatient をクリアして最新の Firestore データを優先
    useEffect(() => {
        if (fetchedPatient && overridePatient) {
            const fetchedCompletedCount = fetchedPatient.completed_treatments?.length || 0
            const overrideCompletedCount = overridePatient.completed_treatments?.length || 0
            if (fetchedCompletedCount > overrideCompletedCount || fetchedPatient.status !== overridePatient.status) {
                setOverridePatient(null)
            }
        }
    }, [fetchedPatient])

    const patient = overridePatient || fetchedPatient
    const { isLocked, remainingDisplay, myTreatmentId, isPaused } = useTimer(patient)
    const { currentVitalsText, currentVitalsStruct } = useDeterioration(patient)
    const [nowMs, setNowMs] = useState<number>(() => Date.now())

    useEffect(() => {
        if (!patient?.active_treatments || patient.active_treatments.length === 0 || isPaused) return
        const id = setInterval(() => setNowMs(Date.now()), 1000)
        return () => clearInterval(id)
    }, [patient?.active_treatments?.length, isPaused])

    if (loading) return <LoadingScreen message="患者データを取得中" subMessage="しばらくお待ちください..." />
    if (error || !patient) return (
        <div className="page-error">
            <div className="page-error__icon">⚠</div>
            <p className="page-error__title">データ取得エラー</p>
            <p className="page-error__message">{error || '患者が見つかりません'}</p>
            <button className="button button--secondary" style={{ marginTop: '1.5rem', width: 'auto' }} onClick={() => navigate('/training')}>
                患者選択に戻る
            </button>
        </div>
    )

    const completed = patient.completed_treatments || []
    const uniqueCompleted = Array.from(new Set(completed))

    // --- バイタル判定 ---
    const triageVitalsDone = completed.filter(id => id === 'triage').length > 0
    const vitalsCount = completed.filter(id => id === 'vitals').length
    const vitalsAny = vitalsCount > 0 || triageVitalsDone  // トリアージV/Sでもブラー解除

    // バイタル表示に使う struct（診療エリアV/S測定が完了していれば initial、そうでなければ triage）
    const hasVitals = completed.includes('vitals')
    const displayVitalsStruct = hasVitals 
        ? (patient.vitals_initial_struct || patient.vitals_triage_struct)
        : (patient.vitals_triage_struct || patient.vitals_initial_struct)

    // --- 診察手技判定 ---
    const completedExams = EXAM_IDS.filter(id => uniqueCompleted.includes(id))
    const examCount = completedExams.length
    const examTotal = EXAM_IDS.length

    // --- 治療処置判定 ---
    const requiredIds = patient.required_treatments?.map(rt => rt.treatment_id) || []
    const completedRequired = requiredIds.filter(id => uniqueCompleted.includes(id))
    const treatmentCount = completedRequired.length
    const treatmentTotal = requiredIds.length

    // 全ての必須処置が完了しているか
    const allRequiredCompleted = treatmentTotal > 0 && treatmentCount === treatmentTotal

    // --- 全体進捗ステータス ---
    const totalDone = (vitalsAny ? 1 : 0) + examCount + treatmentCount + (patient.tests_completed ? 1 : 0) + (patient.stabilization_completed ? 1 : 0)
    const totalAll = 1 + examTotal + treatmentTotal + (patient.image_urls && patient.image_urls.length > 0 ? 1 : 0) + (patient.blood_test_data ? 1 : 0)
    const progressPct = Math.round((totalDone / Math.max(totalAll, 1)) * 100)

    const overallStatus =
        allRequiredCompleted && vitalsAny && examCount === examTotal
            ? 'complete'
            : totalDone > 0
                ? 'in_progress'
                : 'not_started'

    // --- 実施済みフラグ（カテゴリ別チップ） ---
    const vitalsFlags = uniqueCompleted.filter(id => id === 'vitals')
    const examFlags = uniqueCompleted.filter(id => EXAM_IDS.includes(id))
    // バイタル、トリアージ、診察手技以外のすべてを治療処置として表示
    const treatmentFlags = uniqueCompleted.filter(id => 
        id !== 'vitals' && 
        id !== 'triage' && 
        !EXAM_IDS.includes(id)
    )
    const hasFitFlags = uniqueCompleted.length > 0

    const getAgeGroup = (age: number) => `${Math.floor(age / 10) * 10}代`
    const getGenderText = (gender: string) => gender === 'M' ? '男性' : '女性'

    const renderNextStepGuide = () => {
        // ※プレイヤーに対する正解表示を避けるため、一律で非表示にする
        return null
    }

    const activeOverlayTreatmentId = myTreatmentId || patient.applied_treatment_id
    const runningActions = (patient.active_treatments && patient.active_treatments.length > 0)
        ? patient.active_treatments.filter(at => nowMs < at.started_at + at.duration_ms)
        : (patient.status === '処置中' && patient.timer_started_at && patient.timer_duration_ms && patient.applied_treatment_id && nowMs < patient.timer_started_at + patient.timer_duration_ms)
            ? [{
                action_id: 'legacy',
                treatment_id: patient.applied_treatment_id,
                started_at: patient.timer_started_at,
                duration_ms: patient.timer_duration_ms,
            }]
            : []

    return (
        <div className="page patient-detail-page">
            {isLocked && (
                <LockTimerOverlay
                    remainingDisplay={remainingDisplay}
                    treatmentName={(activeOverlayTreatmentId && PROCEDURE_NAMES[activeOverlayTreatmentId]) || activeOverlayTreatmentId || '処置'}
                    treatmentId={activeOverlayTreatmentId}
                    patientId={patientId}
                    patient={patient}
                    isPaused={isPaused}
                />
            )}

            {/* ヘッダー */}
            <header className="patient-header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '0.5rem' }}>
                    <button onClick={() => navigate('/training')} className="button button--secondary" style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                        患者選択に戻る
                    </button>
                    <AreaZoneBadge />
                </div>
                <div className="patient-header__identity">
                    <PatientPictogram age={patient.age} gender={patient.gender} size={52} className="patient-header__pictogram" />
                    <h1 className="patient-header__name">
                        {getAgeGroup(patient.age)} {getGenderText(patient.gender)}
                    </h1>
                </div>
            </header>

            <main className="page__content">
                {isPaused && (
                    <div style={{
                        marginBottom: '1rem',
                        padding: '0.75rem 1rem',
                        backgroundColor: '#fef3c7',
                        border: '2px solid #f59e0b',
                        borderRadius: '10px',
                        color: '#92400e',
                        fontWeight: 'bold',
                        fontSize: '0.88rem',
                        textAlign: 'center',
                    }}>
                        ⏸️ 訓練が一時停止中です（管理画面から再開されるまでタイマー・状態進行は停止しています）
                    </div>
                )}

                {(runningActions.length > 0 || !!patient.blood_transfusion_requested_at) && (
                    <div style={{
                        marginBottom: '1rem',
                        padding: '0.75rem 1rem',
                        backgroundColor: '#eff6ff',
                        border: '1px solid #93c5fd',
                        borderRadius: '10px',
                    }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#1d4ed8', marginBottom: '0.4rem' }}>
                            ⏳ 進行中の診察・処置（別の診察・処置を同時に進められます）
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                            {patient.blood_transfusion_requested_at && !runningActions.some(a => a.treatment_id === 'blood_transfusion') && (
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.25rem 0.65rem',
                                    borderRadius: '999px',
                                    backgroundColor: '#fef2f2',
                                    color: '#b91c1c',
                                    border: '1px solid #fca5a5',
                                    fontSize: '0.78rem',
                                    fontWeight: 'bold',
                                }}>
                                    <span>🩸 輸血依頼済（検査科の承認・出庫待ち）</span>
                                </span>
                            )}
                            {runningActions.map(act => {
                                const remMs = Math.max(0, act.started_at + act.duration_ms - nowMs)
                                const remSec = Math.max(0, Math.ceil(remMs / 1000))
                                const mm = String(Math.floor(remSec / 60)).padStart(2, '0')
                                const ss = String(remSec % 60).padStart(2, '0')
                                const label = PROCEDURE_NAMES[act.treatment_id] || PROCEDURE_LABELS[act.treatment_id] || act.treatment_id

                                // 輸血は2段階表示（到着まで10分 → 到着後、投与完了まで追加5分）
                                if (act.treatment_id === 'blood_transfusion') {
                                    const arrivalPhaseMs = Math.round(act.duration_ms * (10 / 15))
                                    const elapsedMs = Math.max(0, nowMs - act.started_at)
                                    const isWaitingArrival = elapsedMs < arrivalPhaseMs
                                    const phaseRemSec = isWaitingArrival
                                        ? Math.max(0, Math.ceil((arrivalPhaseMs - elapsedMs) / 1000))
                                        : remSec
                                    const pmm = String(Math.floor(phaseRemSec / 60)).padStart(2, '0')
                                    const pss = String(phaseRemSec % 60).padStart(2, '0')
                                    return (
                                        <span key={act.action_id} style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.25rem 0.65rem',
                                            borderRadius: '999px',
                                            backgroundColor: isWaitingArrival ? '#fef3c7' : '#fee2e2',
                                            color: isWaitingArrival ? '#92400e' : '#b91c1c',
                                            border: `1px solid ${isWaitingArrival ? '#fcd34d' : '#fca5a5'}`,
                                            fontSize: '0.78rem',
                                            fontWeight: 'bold',
                                        }}>
                                            <span>{isWaitingArrival ? '🩸 輸血製剤 到着待ち' : '🩸 輸血到着済・投与中'}</span>
                                            <span style={{ fontFamily: 'monospace' }}>
                                                ({isWaitingArrival ? `到着まで ${pmm}:${pss}` : `完了まで ${pmm}:${pss}`})
                                            </span>
                                        </span>
                                    )
                                }

                                return (
                                    <span key={act.action_id} style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        padding: '0.25rem 0.6rem',
                                        borderRadius: '999px',
                                        backgroundColor: '#dbeafe',
                                        color: '#1e40af',
                                        fontSize: '0.78rem',
                                        fontWeight: 'bold',
                                    }}>
                                        <span>{act.treatment_id === 'iv_fluid' ? '💧' : '🔄'} {label}</span>
                                        <span style={{ fontFamily: 'monospace' }}>({mm}:{ss})</span>
                                    </span>
                                )
                            })}
                        </div>
                    </div>
                )}

                {/* ===== 次のステップ ガイドバナー ===== */}
                {renderNextStepGuide()}


                {/* ===== 自動ステータスパネル ===== */}
                <div className={`status-panel status-panel--${overallStatus}`}>
                    <div className="status-panel__header">
                        <div className="status-panel__label">
                            {overallStatus === 'complete' && (
                                <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                                    <path d="M2 6L5 9L10 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                            )}
                            {overallStatus === 'complete' ? '実施完了' :
                             overallStatus === 'in_progress' ? '対応中' : '未対応'}
                        </div>
                    </div>
                    <div className="status-panel__bar-track">
                        <div
                            className="status-panel__bar-fill"
                            style={{ width: `${progressPct}%` }}
                        />
                    </div>

                    {/* 3カテゴリそれぞれの進捗（完了フラグのみ） */}
                    <div className="status-panel__metrics">
                        <div className={`status-metric ${vitalsAny ? 'status-metric--done' : ''}`}>
                            <span className="status-metric__icon">
                                {vitalsAny ? '✓' : '—'}
                            </span>
                            <div>
                                <div className="status-metric__name">バイタル</div>
                                <div className="status-metric__count">{vitalsAny ? '測定済' : '未測定'}</div>
                            </div>
                        </div>
                        <div className={`status-metric ${examCount === examTotal && examTotal > 0 ? 'status-metric--done' : examCount > 0 ? 'status-metric--partial' : ''}`}>
                            <span className="status-metric__icon">
                                {examCount === examTotal && examTotal > 0 ? '✓' : examCount > 0 ? '••' : '—'}
                            </span>
                            <div>
                                <div className="status-metric__name">診察</div>
                                <div className="status-metric__count">{examCount > 0 ? '実施あり' : '未実施'}</div>
                            </div>
                        </div>
                        <div className={`status-metric ${allRequiredCompleted ? 'status-metric--done' : treatmentCount > 0 ? 'status-metric--partial' : ''}`}>
                            <span className="status-metric__icon">
                                {allRequiredCompleted ? '✓' : treatmentCount > 0 ? '••' : '—'}
                            </span>
                            <div>
                                <div className="status-metric__name">治療処置</div>
                                <div className="status-metric__count">{treatmentCount > 0 ? '実施あり' : '未実施'}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ===== 実施済み手技フラグ ===== */}
                <div className="flags-section">
                    <div className="flags-section__title">実施済み手技</div>
                    {!hasFitFlags ? (
                        <p className="flags-section__empty">まだ手技は実施されていません</p>
                    ) : (
                        <div className="flags-container">
                            {vitalsFlags.length > 0 && (
                                <div className="flags-group">
                                    <span className="flags-group__label">バイタル</span>
                                    <div className="flags-group__chips">
                                        {vitalsFlags.map((_, i) => (
                                            <span key={i} className="flag-chip flag-chip--vitals">
                                                <svg className="flag-chip__icon" viewBox="0 0 12 12" fill="none">
                                                    <path d="M2 6L5 9L10 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                </svg>
                                                バイタル測定
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {examFlags.length > 0 && (
                                <div className="flags-group">
                                    <span className="flags-group__label">診察</span>
                                    <div className="flags-group__chips">
                                        {examFlags.map(id => (
                                            <span key={id} className="flag-chip flag-chip--exam">
                                                <svg className="flag-chip__icon" viewBox="0 0 12 12" fill="none">
                                                    <path d="M2 6L5 9L10 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                </svg>
                                                {PROCEDURE_LABELS[id] ?? id}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {treatmentFlags.length > 0 && (
                                <div className="flags-group">
                                    <span className="flags-group__label">治療処置</span>
                                    <div className="flags-group__chips">
                                        {treatmentFlags.map(id => {
                                            const req = patient.required_treatments?.find(rt => rt.treatment_id === id)
                                            return (
                                                <span key={id} className="flag-chip flag-chip--treatment">
                                                    <svg className="flag-chip__icon" viewBox="0 0 12 12" fill="none">
                                                        <path d="M2 6L5 9L10 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                                    </svg>
                                                    {PROCEDURE_NAMES[id] || req?.treatment_name || id}
                                                </span>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* ===== バイタルサイン ===== */}
                <div className="vitals-section" data-tour="patient-vitals">
                    <VitalsCard
                        title="バイタルサイン"
                        vitals={currentVitalsText || (triageVitalsDone && !hasVitals ? (patient.vitals_triage || patient.vitals_initial) : patient.vitals_initial)}
                        vitalsStruct={currentVitalsStruct || displayVitalsStruct}
                        isBlurred={!vitalsAny}
                    />
                </div>


                {/* ===== 所見詳細 ===== */}
                <FindingsCard findings={patient.findings} completedTreatments={uniqueCompleted} consciousnessLevel={patient.consciousness_level} patient={patient} />

                {/* ===== 特別検査結果 ===== */}
                {(patient.tests_completed && patient.blood_test_data) && (
                    <div className="test-results-section" style={{ marginTop: '1.5rem', marginBottom: '1.5rem' }}>
                        <h3 style={{ fontSize: '1rem', marginBottom: '0.8rem', color: 'var(--gray-900)', borderBottom: '1px solid var(--gray-200)', paddingBottom: '0.5rem' }}>
                            専門検査結果
                        </h3>

                        {patient.tests_completed && patient.blood_test_data && (
                            <div className="card" style={{ marginBottom: '0.8rem', borderLeft: '4px solid #8b5cf6' }}>
                                <h4 style={{ fontSize: '0.95rem', margin: '0 0 0.5rem 0', color: '#6d28d9' }}>血液検査結果</h4>
                                <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem', margin: 0, color: 'var(--gray-800)', backgroundColor: '#f8fafc', padding: '0.8rem', borderRadius: '4px', fontFamily: 'monospace' }}>
                                    {patient.blood_test_data}
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* ===== 搬出・転帰ステータスバナー（搬出済時のみ控えめに表示） ===== */}
                {patient.disposition && (
                    <div
                        style={{
                            margin: '1rem 0',
                            padding: '0.75rem 1rem',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.82rem',
                            color: '#334155',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>🏁</span>
                            <span>
                                搬出済: <strong>{patient.disposition.destination_label}</strong>
                                <span style={{ color: '#64748b', marginLeft: '0.4rem', fontSize: '0.75rem' }}>
                                    ({new Date(patient.disposition.completed_at_ms).toLocaleTimeString()})
                                </span>
                            </span>
                            {patient.disposition.is_cpa_at_disposition && (
                                <span style={{ color: '#dc2626', fontWeight: 'bold', marginLeft: '0.3rem' }}>
                                    [搬出時CPA判定]
                                </span>
                            )}
                        </div>
                        <button
                            onClick={() => setShowDispositionModal(true)}
                            style={{
                                fontSize: '0.72rem',
                                padding: '0.2rem 0.5rem',
                                backgroundColor: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                color: '#475569',
                                cursor: 'pointer',
                            }}
                        >
                            変更
                        </button>
                    </div>
                )}

                <div className="actions" data-tour="patient-actions">
                    <button
                        className="button button--primary button--large"
                        onClick={() => navigate(`/training/treatment-scan/${patientId}`)}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                            <path d="M12 4V20M20 12H4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                        処置を実施する
                    </button>
                    <p style={{
                        margin: '0.2rem 0 0.25rem',
                        fontSize: '0.78rem',
                        color: '#475569',
                        textAlign: 'center',
                        lineHeight: 1.45,
                    }}>
                        💡 2人以上いれば、別の診察・処置を同時に進めることもできます（処置中は患者のそばを離れないでください）
                    </p>
                    <button
                        className="button button--secondary"
                        onClick={() => navigate('/training')}
                    >
                        患者選択に戻る
                    </button>
                </div>

                {/* 医療スタッフ側予備操作：最下部の目立たない代理搬出ボタン */}
                {!patient.disposition && (
                    <div style={{ marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px dashed #e2e8f0', textAlign: 'center' }}>
                        <button
                            type="button"
                            onClick={() => setShowDispositionModal(true)}
                            style={{
                                background: 'none',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '0.35rem 0.8rem',
                                fontSize: '0.75rem',
                                color: '#64748b',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                            }}
                        >
                            <span>🚑</span>
                            <span>[予備操作] 人形等で模擬患者がいない場合の搬出登録</span>
                        </button>
                    </div>
                )}
            </main>

            {/* 搬出・行き先決定モーダル */}
            {showDispositionModal && (
                <DispositionModal
                    patient={patient}
                    mode="staff"
                    onClose={() => setShowDispositionModal(false)}
                />
            )}
        </div>
    )
}

export default PatientDetailPage

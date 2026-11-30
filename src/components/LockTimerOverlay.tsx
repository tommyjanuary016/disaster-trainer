// LockTimerOverlay - 処置タイマー中に全画面をロックするオーバーレイ
import React, { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWakeLock } from '../hooks/useWakeLock'
import { soundEngine } from '../lib/soundEngine'
import { ClinicalKnowledgeBox } from './ClinicalKnowledgeBox'
import { TEAM_REQUIRED_PROCEDURES } from '../pages/TreatmentScanPage'
import { getMyActiveAction } from '../lib/firestore'

interface LockTimerOverlayProps {
    remainingDisplay: string // "MM:SS" 形式
    treatmentName: string    // 実施中の処置名
    treatmentId?: string | null // 自端末が実施中の処置ID
    patientId: string | number | null // 患者ID（遷移用）
    patient?: any // 患者データ（段階的所見表示用）
    isPaused?: boolean // セッション一時停止中かどうか
}

const LockTimerOverlay: React.FC<LockTimerOverlayProps> = ({
    remainingDisplay,
    treatmentName,
    treatmentId,
    patientId,
    patient,
    isPaused = false,
}) => {
    const navigate = useNavigate()
    const hasPlayedCompleteRef = useRef(false)
    // 処置ロックタイマー中は画面スリープを自動防止
    useWakeLock(true)

    React.useEffect(() => {
        if (remainingDisplay === '00:00' && !hasPlayedCompleteRef.current) {
            hasPlayedCompleteRef.current = true
            soundEngine.playTreatmentComplete()
        }
    }, [remainingDisplay, patientId])

    const appliedId = treatmentId ?? patient?.applied_treatment_id

    // タイマー進行度（0% 〜 100%）の計算（自端末のアクションを優先）
    const getProgressPct = (): number => {
        if (!patient) return 0
        const numericId = typeof patient.id === 'number' ? patient.id : parseInt(String(patientId || 0), 10)
        const myLocal = numericId ? getMyActiveAction(numericId) : null
        const matchedServer = myLocal && Array.isArray(patient.active_treatments)
            ? patient.active_treatments.find((at: any) => at.action_id === myLocal.action_id)
            : null
        const startedAt = matchedServer?.started_at ?? myLocal?.started_at ?? patient.timer_started_at
        const total = matchedServer?.duration_ms ?? myLocal?.duration_ms ?? patient.timer_duration_ms
        if (!startedAt || !total) return 0
        const elapsed = Date.now() - startedAt
        return Math.min(100, Math.max(0, Math.floor((elapsed / total) * 100)))
    }

    const pct = getProgressPct()

    // 該当する診察部位のフル所見テキストを取得
    const getFullFindingText = (): string => {
        if (!patient || !patient.findings || !appliedId) return ''
        const f = patient.findings
        switch (appliedId) {
            case 'head_and_neck': return f.head_and_neck || ''
            case 'chest': return f.chest || ''
            case 'abdomen_and_pelvis': return f.abdomen_and_pelvis || ''
            case 'limbs': return f.limbs || ''
            case 'fast': return f.fast || ''
            case 'ample':
                return f.ample || [
                    f.ample_a ? `A: ${f.ample_a}` : '',
                    f.ample_m ? `M: ${f.ample_m}` : '',
                    f.ample_p ? `P: ${f.ample_p}` : '',
                    f.ample_l ? `L: ${f.ample_l}` : '',
                    f.ample_e ? `E: ${f.ample_e}` : ''
                ].filter(Boolean).join('\n')
            case 'background': return f.background || ''
            default: return ''
        }
    }

    // 進行度に応じてテキストを開示
    const getRevealedText = (): string => {
        const fullText = getFullFindingText()
        if (!fullText) return '特記事項なし'
        if (pct >= 95 || remainingDisplay === '00:00') return fullText

        const sentences = fullText.split(/(?<=[。\n])/).filter(Boolean)
        if (sentences.length > 1) {
            const countToKeep = Math.max(1, Math.floor((sentences.length * pct) / 100))
            return sentences.slice(0, countToKeep).join('')
        }

        const keepLen = Math.max(2, Math.floor((fullText.length * pct) / 100))
        return `${fullText.slice(0, keepLen)}...`
    }

    const isExam = appliedId && ['head_and_neck', 'chest', 'abdomen_and_pelvis', 'limbs', 'fast', 'ample', 'background'].includes(appliedId)

    return (
        <div className="lock-overlay">
            <div className="lock-overlay__inner">
                <div className="lock-overlay__badge">
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: 'currentColor' }}></span>
                    TREATMENT IN PROGRESS
                </div>
                <div className="lock-overlay__icon">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ margin: '0 auto' }}>
                        <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M12 8V12L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>
                <h2 className="lock-overlay__title">{isPaused ? '訓練一時停止中' : '処置実行中'}</h2>
                <p className="lock-overlay__treatment">{treatmentName}</p>
                {isPaused && (
                    <div style={{
                        margin: '0.5rem 0',
                        padding: '0.5rem 0.9rem',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(245, 158, 11, 0.2)',
                        border: '1px solid rgba(251, 191, 36, 0.6)',
                        color: '#fde68a',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                    }}>
                        ⏸️ 管理者が訓練を一時停止中です（再開すると残り時間から続行します）
                    </div>
                )}
                {remainingDisplay === '00:00' ? (
                    <div style={{ margin: '1rem 0' }}>
                        <p style={{ color: '#4ade80', fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '0.8rem' }}>
                            ✅ 処置・観察が完了しました！
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="lock-overlay__timer">{remainingDisplay}</div>

                        {/* 処置中ベッドサイド残留の強烈プッシュバナー */}
                        <div style={{
                            margin: '0.75rem 0 0.6rem',
                            padding: '0.9rem 1rem',
                            backgroundColor: 'rgba(220, 38, 38, 0.28)',
                            border: '2px solid #f87171',
                            borderRadius: '12px',
                            boxShadow: '0 0 18px rgba(239, 68, 68, 0.35)',
                            textAlign: 'center',
                        }}>
                            <div style={{
                                fontSize: '1.05rem',
                                fontWeight: 900,
                                color: '#ffffff',
                                letterSpacing: '0.02em',
                                marginBottom: '0.3rem',
                            }}>
                                🚨 処置中は患者のそばを離れないでください！
                            </div>
                            <div style={{
                                fontSize: '0.82rem',
                                color: '#fecaca',
                                lineHeight: '1.45',
                                fontWeight: 600,
                            }}>
                                タイマー終了までこの患者のベッドサイドに留まり、<br />
                                実際の{isExam ? '身体診察・観察' : '処置手技'}を継続してください。
                            </div>
                        </div>

                        {/* 2人以上での同時診療を仄めかすヒント */}
                        <div style={{
                            margin: '0 0 0.75rem',
                            padding: '0.6rem 0.85rem',
                            backgroundColor: 'rgba(56, 189, 248, 0.14)',
                            border: '1px solid rgba(125, 211, 252, 0.45)',
                            borderRadius: '10px',
                            fontSize: '0.78rem',
                            color: '#e0f2fe',
                            lineHeight: '1.45',
                            textAlign: 'left',
                        }}>
                            💡 <strong>2人以上いる場合</strong>：他のスタッフがいれば、別の端末から異なる診察・処置を<strong>同時に進めることもできます</strong>。
                        </div>
                    </>
                )}

                {/* 診察手技の場合はカウントダウン画面上で所見を段階表示 */}
                {isExam && (
                    <div style={{
                        margin: '1rem 0',
                        padding: '1rem',
                        backgroundColor: 'rgba(255, 255, 255, 0.12)',
                        borderRadius: '12px',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        textAlign: 'left',
                        maxHeight: '160px',
                        overflowY: 'auto'
                    }}>
                        <div style={{ fontSize: '0.8rem', color: '#93c5fd', fontWeight: 'bold', marginBottom: '0.4rem', display: 'flex', justifyContent: 'space-between' }}>
                            <span>🩺 リアルタイム所見確認 ({pct}%)</span>
                            <span>{remainingDisplay === '00:00' ? '解禁完了' : '観察進行中...'}</span>
                        </div>
                        <p style={{ fontSize: '0.95rem', color: '#ffffff', lineHeight: '1.6', whiteSpace: 'pre-wrap', margin: 0 }}>
                            {getRevealedText()}
                        </p>
                    </div>
                )}

                {/* 2人以上必須処置の場合は人員確認・拘束表示 */}
                {appliedId && TEAM_REQUIRED_PROCEDURES.includes(appliedId) && (
                    <div style={{
                        margin: '0.75rem 0',
                        padding: '0.85rem 1rem',
                        backgroundColor: 'rgba(234, 179, 8, 0.18)',
                        borderRadius: '10px',
                        border: '1px solid rgba(250, 204, 21, 0.5)',
                        textAlign: 'left',
                        color: '#fef08a',
                        fontSize: '0.9rem',
                        lineHeight: '1.5',
                    }}>
                        <div style={{ fontWeight: 'bold', marginBottom: '0.25rem' }}>
                            👥 最低医師1名を含む2人以上が揃っているか確認してください
                        </div>
                        <div>
                            ⏱️ 2人ともタイマー終了までこの場に拘束されます
                        </div>
                    </div>
                )}

                {/* 処置中のみ待機知識を表示（身体診察・観察中は診察実技に集中するため非表示） */}
                {!isExam && <ClinicalKnowledgeBox />}

                <p className="lock-overlay__note">
                    対象の処置・観察が完了するまで<br />
                    デバイスの操作はロックされます
                </p>
                <div className="lock-overlay__progress">
                    <div className="lock-overlay__progress-bar" />
                </div>

                {/* 離脱用CTA（下部固定） */}
                <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', width: '100%', maxWidth: '300px', marginLeft: 'auto', marginRight: 'auto' }}>
                    {remainingDisplay !== '00:00' && (
                        <p style={{ margin: 0, fontSize: '0.72rem', color: '#fca5a5', lineHeight: 1.4 }}>
                            ※完了までは原則この画面のまま患者のそばでお待ちください
                        </p>
                    )}
                    <button
                        onClick={() => navigate('/training')}
                        className="button button--secondary"
                        style={{ width: '100%', padding: '0.6rem', fontSize: '0.85rem', backgroundColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.25)' }}
                    >
                        患者選択に戻る
                    </button>
                    {patientId && (
                        <button
                            onClick={() => navigate(`/training/patient/${patientId}`)}
                            className="button button--secondary"
                            style={{ width: '100%', padding: '0.6rem', fontSize: '0.85rem', backgroundColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.25)' }}
                        >
                            患者ステータス画面へ戻る
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

export default LockTimerOverlay

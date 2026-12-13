import React, { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseQRCode } from '../types/qr'
import { fetchPatientFlexible, updatePatientFlags, subscribeToAllPatients, startTreatmentTimer } from '../lib/firestore'
import { Patient } from '../types/patient'
import { startRobustQRScanner } from '../lib/qrScannerHelper'
import { CameraFallbackUI } from '../components/CameraFallbackUI'
import { QRScannerViewport } from '../components/QRScannerViewport'
import { soundEngine } from '../lib/soundEngine'
import { getPatientDisplayId, getPatientInitials, getPatientAgeGender } from '../lib/patientDisplay'

const LabScanPage: React.FC = () => {
    const navigate = useNavigate()
    const [patient, setPatient] = useState<Patient | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [sessionPatients, setSessionPatients] = useState<Patient[]>([]) // セッション患者一覧
    const [showPatientList, setShowPatientList] = useState(false)

    const [isCameraActive, setIsCameraActive] = useState(false)
    const [isCameraStarting, setIsCameraStarting] = useState(false)
    const [isProcessingScan, setIsProcessingScan] = useState(false)
    const [cameraError, setCameraError] = useState<any>(null)
    const [streamLostMessage, setStreamLostMessage] = useState<string | null>(null)
    const isHandlingScanRef = useRef(false)
    const handleScanRef = useRef<(text: string) => void>(() => {})

    useEffect(() => {
        if (patient || showPatientList || !isCameraActive) {
            setIsCameraStarting(false)
            return
        }

        setCameraError(null)
        setStreamLostMessage(null)
        setIsCameraStarting(true)
        const stopScanner = startRobustQRScanner(
            'lab-reader',
            (decodedText) => {
                handleScanRef.current(decodedText)
            },
            (err) => {
                console.error('Lab scanner error:', err)
                setIsCameraStarting(false)
                setCameraError(err)
            },
            {
                onReady: () => {
                    setIsCameraStarting(false)
                },
                onStreamLost: (reason) => {
                    setIsCameraStarting(false)
                    setIsCameraActive(false)
                    setStreamLostMessage(reason)
                },
            }
        )

        return () => {
            stopScanner()
        }
    }, [patient, showPatientList, isCameraActive])

    // セッション内の患者一覧を購読（患者ID手入力時の表示用）
    useEffect(() => {
        const unsub = subscribeToAllPatients((patients) => {
            setSessionPatients(patients)
        })
        return () => unsub()
    }, [])

    const reportScanError = (message: string) => {
        setError(message)
        soundEngine.playScanError()
    }

    const fetchPatientWithTimeout = (rawId: string, timeoutMs = 6000): Promise<Patient | null> => {
        return new Promise((resolve, reject) => {
            const timer = window.setTimeout(() => {
                reject(new Error('SCAN_TIMEOUT'))
            }, timeoutMs)
            fetchPatientFlexible(rawId)
                .then((res) => {
                    window.clearTimeout(timer)
                    resolve(res)
                })
                .catch((err) => {
                    window.clearTimeout(timer)
                    reject(err)
                })
        })
    }

    const handleScan = async (text: string) => {
        if (isHandlingScanRef.current) return
        isHandlingScanRef.current = true
        try {
            const trimmed = text.trim()
            const parsed = parseQRCode(trimmed)
            if (parsed && (parsed.type === 'procedure' || parsed.type === 'item')) {
                reportScanError('手技・物品用のQRコードです。患者のQRコードを読み取ってください。')
                return
            }

            let rawId = trimmed
            if (trimmed.startsWith('patient:')) {
                rawId = trimmed.slice(8).trim()
            } else if (parsed && parsed.type === 'patient') {
                rawId = parsed.id
            }

            setError(null)
            const numId = parseInt(rawId, 10)
            let p: Patient | null = null
            if (!isNaN(numId) && sessionPatients.length > 0) {
                p =
                    sessionPatients.find((sp) => sp.id === numId) ||
                    sessionPatients.find((sp) => sp.base_patient_id === numId) ||
                    null
            }

            if (!p) {
                setIsProcessingScan(true)
                p = await fetchPatientWithTimeout(rawId, 6000)
            }

            if (p) {
                soundEngine.playScanSuccess()
                setPatient(p)
            } else {
                reportScanError(`該当する患者が見つかりません (読み取り値: ${rawId})`)
            }
        } catch (err: any) {
            console.error('[LabScanPage] Scan lookup failed:', err)
            if (err?.message === 'SCAN_TIMEOUT') {
                reportScanError('通信がタイムアウトしました。電波状況を確認してもう一度かざしてください。')
            } else {
                reportScanError('患者データの取得に失敗しました。もう一度かざすか患者リストから選択してください。')
            }
        } finally {
            setIsProcessingScan(false)
            isHandlingScanRef.current = false
        }
    }
    handleScanRef.current = handleScan

    const [selectedLabExam, setSelectedLabExam] = useState<string>('blood_test')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [approvingPatientId, setApprovingPatientId] = useState<number | null>(null)
    const [statusBanner, setStatusBanner] = useState<string | null>(null)
    const [nowMs, setNowMs] = useState<number>(() => Date.now())

    useEffect(() => {
        const id = window.setInterval(() => setNowMs(Date.now()), 1000)
        return () => window.clearInterval(id)
    }, [])

    const LAB_EXAMS = [
        { id: 'blood_test', name: '血液検査', minutes: 0 },
        { id: 'blood_gas', name: '血液ガス分析', minutes: 0 },
        { id: 'ecg', name: '心電図', minutes: 1 },
        { id: 'echocardiography', name: '心エコー', minutes: 2 },
        { id: 'other_echo', name: 'その他エコー', minutes: 2 },
    ]
    const LAB_TIMER_IDS = ['ecg', 'echocardiography', 'other_echo', 'blood_transfusion']
    const LAB_TIMER_LABELS: Record<string, string> = {
        ecg: '心電図',
        echocardiography: '心エコー',
        other_echo: 'その他エコー',
        blood_transfusion: '緊急輸血',
    }

    const handleApproveBloodTransfusion = async (targetPatient: Patient) => {
        if (approvingPatientId === targetPatient.id) return
        setApprovingPatientId(targetPatient.id)
        try {
            await updatePatientFlags(targetPatient.id, { blood_transfusion_requested_at: null })
            // 非拘束（プレイヤー画面ロックなし）で15分タイマー開始（到着10分＋投与5分）
            await startTreatmentTimer(targetPatient.id, 'blood_transfusion', 15, false)
            soundEngine.playScanSuccess()
            setStatusBanner(`🩸 No.${getPatientDisplayId(targetPatient)} ${targetPatient.name} 様の緊急輸血を承認・出庫開始しました（到着10分＋投与5分）`)
        } catch (err: any) {
            console.error('Failed to approve blood transfusion:', err)
            alert(`輸血承認エラー: ${err.message || '処理を完了できませんでした'}`)
        } finally {
            setApprovingPatientId(null)
        }
    }

    const handleStartLabExam = async () => {
        if (!patient || isSubmitting) return
        const exam = LAB_EXAMS.find(e => e.id === selectedLabExam)
        if (!exam) return

        setIsSubmitting(true)
        try {
            if (exam.minutes > 0) {
                // 検査結果をプレイヤーに解放（tests_completedフラグを更新）
                await updatePatientFlags(patient.id, { tests_completed: true })
                // ロックあり検査
                await startTreatmentTimer(patient.id, exam.id, exam.minutes)
                soundEngine.playScanSuccess()
                setStatusBanner(`✅ No.${getPatientDisplayId(patient)} ${patient.name} 様の「${exam.name}」タイマー（${exam.minutes}分）を開始しました`)
            } else {
                // ロックなし検査（血液検査、血液ガス分析）：completed_treatments へも確実に記録
                const currentCompleted = patient.completed_treatments || []
                const nextCompleted = currentCompleted.includes(exam.id)
                    ? currentCompleted
                    : [...currentCompleted, exam.id]
                const updates: Partial<Patient> = {
                    tests_completed: true,
                    completed_treatments: nextCompleted,
                }
                if (patient.status === '初期状態') {
                    updates.status = 'アセスメント完了'
                }
                // 必須処置がすべて完了したか判定
                const reqs = patient.required_treatments || []
                if (reqs.length > 0 && reqs.every(rt => nextCompleted.includes(rt.treatment_id))) {
                    updates.stabilization_completed = true
                    if (!patient.post_vs_time_ms) updates.post_vs_time_ms = Date.now()
                    updates.status = '処置完了'
                }
                await updatePatientFlags(patient.id, updates)
                soundEngine.playScanSuccess()
                setStatusBanner(`✅ No.${getPatientDisplayId(patient)} ${patient.name} 様の「${exam.name}」結果を送信しました（タイマーなし）`)
            }
            setPatient(null)
        } catch (err: any) {
            console.error('Failed to start lab exam:', err)
            if (err.message === 'ALREADY_LOCKED') {
                alert('⚠️ 対象の患者はすでに他の処置・検査で画面ロック中です。')
            } else {
                alert(`エラーが発生しました: ${err.message || '処理を完了できませんでした'}`)
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    if (patient) {
        const currentExam = LAB_EXAMS.find(e => e.id === selectedLabExam)
        return (
            <div className="page" style={{ padding: '1rem', maxWidth: '600px', margin: '0 auto' }}>
                <h2>検査科 - 検査受付・実施システム</h2>
                <div className="card card--elevated">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                        <h3 className="card__title" style={{ margin: 0 }}>{patient.name} 様</h3>
                        <span className={`triage-badge triage-badge--sm triage-${patient.triage_color === '赤' ? 'red' : patient.triage_color === '黄' ? 'yellow' : patient.triage_color === '緑' ? 'green' : 'black'}`}>
                            {patient.triage_color || '未'}
                        </span>
                    </div>

                    <p style={{ marginBottom: '1.2rem', fontSize: '0.9rem', color: 'var(--gray-600)' }}>
                        実施する検査内容を選択してください。心電図やエコーを選択した場合は所定時間、患者端末画面がロックされます。
                    </p>

                    {/* 検査選択エリア */}
                    <div style={{ marginBottom: '1.5rem' }}>
                        <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '0.6rem', fontSize: '0.95rem' }}>
                            【実施検査の選択】
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                            {LAB_EXAMS.map(exam => {
                                const isSelected = selectedLabExam === exam.id
                                return (
                                    <button
                                        key={exam.id}
                                        type="button"
                                        onClick={() => setSelectedLabExam(exam.id)}
                                        style={{
                                            padding: '0.75rem 0.6rem',
                                            borderRadius: '8px',
                                            border: isSelected ? '2px solid #059669' : '1px solid var(--gray-300)',
                                            backgroundColor: isSelected ? '#ecfdf5' : '#ffffff',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            gap: '0.2rem',
                                            textAlign: 'center',
                                            boxShadow: isSelected ? '0 0 0 1px #059669' : 'none',
                                            transition: 'all 0.15s ease'
                                        }}
                                    >
                                        <span style={{ fontWeight: 'bold', fontSize: '0.95rem', color: isSelected ? '#065f46' : '#1f2937' }}>
                                            {exam.name}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', color: isSelected ? '#059669' : '#6b7280', fontWeight: 'bold' }}>
                                            {exam.minutes > 0 ? `🔒 ロック: ${exam.minutes}分` : '🔓 ロックなし'}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', padding: '0.8rem 1rem', borderRadius: '8px', marginBottom: '1.2rem', border: '1px solid #e2e8f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                            <span style={{ fontWeight: 'bold', fontSize: '0.85rem', color: '#475569' }}>選択中: {currentExam?.name}</span>
                            <span style={{ fontSize: '0.85rem', color: currentExam && currentExam.minutes > 0 ? '#dc2626' : '#059669', fontWeight: 'bold' }}>
                                {currentExam && currentExam.minutes > 0 ? `患者画面拘束時間: ${currentExam.minutes}分` : '患者画面拘束: なし'}
                            </span>
                        </div>
                        <h4 style={{ margin: '0.4rem 0 0.3rem 0', fontSize: '0.85rem', color: '#64748b' }}>【登録血液検査データ確認】</h4>
                        <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.85rem', color: patient.blood_test_data ? '#1e293b' : '#94a3b8' }}>
                            {patient.blood_test_data || '血液検査データは登録されていません。'}
                        </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.8rem' }}>
                        <button
                            type="button"
                            onClick={handleStartLabExam}
                            disabled={isSubmitting}
                            className="button button--primary"
                            style={{ flex: 1, padding: '0.8rem', fontSize: '1rem', fontWeight: 'bold' }}
                        >
                            {isSubmitting ? '処理中...' : currentExam && currentExam.minutes > 0
                                ? `${currentExam.name}を開始（患者画面を${currentExam.minutes}分ロック）`
                                : `${currentExam?.name}結果を送信（即時完了）`
                            }
                        </button>
                        <button
                            type="button"
                            onClick={() => setPatient(null)}
                            disabled={isSubmitting}
                            className="button button--secondary"
                            style={{ width: 'auto', padding: '0.8rem 1.2rem' }}
                        >
                            キャンセル
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="page qr-scanner-page">
            <header className="admin-header">
                <h1>検査科 受付システム</h1>
                <button onClick={() => navigate('/role-select')} className="button button--secondary" style={{width: 'auto', padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem'}}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                    役割選択
                </button>
            </header>

            {/* タイトルバナー（放射線科と同じスタイルに統一） */}
            <div className="scanner-hero">
                <h2 className="scanner-hero__title">患者スキャン（検査科）</h2>
                <p className="scanner-hero__sub">カメラ起動ボタンを押して🟢緑色の患者QRを読み取ってください</p>
            </div>

            {/* 開始完了通知バナー */}
            {statusBanner && (
                <div style={{
                    margin: '0 1.25rem 0.75rem',
                    padding: '0.75rem 1rem',
                    backgroundColor: '#dcfce7',
                    border: '2px solid #16a34a',
                    borderRadius: '10px',
                    color: '#14532d',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                }}>
                    <span>{statusBanner}</span>
                    <button
                        type="button"
                        onClick={() => setStatusBanner(null)}
                        style={{ background: 'none', border: 'none', color: '#14532d', fontWeight: 800, cursor: 'pointer', fontSize: '1rem' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* 🩸 輸血依頼（承認待ち）パネル */}
            {(() => {
                const pendingTransfusions = sessionPatients.filter(
                    p => !!p.blood_transfusion_requested_at && !(p.active_treatments || []).some(a => a.treatment_id === 'blood_transfusion' && nowMs < a.started_at + a.duration_ms)
                )
                if (pendingTransfusions.length === 0) return null
                return (
                    <div style={{
                        margin: '0 1.25rem 0.85rem',
                        padding: '0.9rem 1rem',
                        backgroundColor: '#fef2f2',
                        border: '2px solid #dc2626',
                        borderRadius: '12px',
                        boxShadow: '0 4px 12px rgba(220, 38, 38, 0.14)',
                    }}>
                        <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span>🚨 緊急輸血の依頼が届いています（{pendingTransfusions.length}件・承認待ち）</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                            {pendingTransfusions.map(tp => (
                                <div key={tp.id} style={{
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #fecaca',
                                    borderRadius: '10px',
                                    padding: '0.7rem 0.85rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.6rem',
                                    flexWrap: 'wrap',
                                }}>
                                    <div>
                                        <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                                            No.{getPatientDisplayId(tp)} {tp.name} 様（{getPatientAgeGender(tp)}）
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#b91c1c', fontWeight: 600 }}>
                                            🩸 診療エリアより緊急輸血依頼あり
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={approvingPatientId === tp.id}
                                        onClick={() => handleApproveBloodTransfusion(tp)}
                                        style={{
                                            padding: '0.55rem 0.9rem',
                                            borderRadius: '8px',
                                            border: 'none',
                                            backgroundColor: '#dc2626',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            fontSize: '0.84rem',
                                            cursor: 'pointer',
                                            opacity: approvingPatientId === tp.id ? 0.6 : 1,
                                        }}
                                    >
                                        {approvingPatientId === tp.id ? '処理中...' : '✅ 承認して出庫開始（15分）'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )
            })()}

            {/* ⏱️ 患者別・進行中タイマー一覧（検査科＋輸血） */}
            {(() => {
                const runningItems: { patient: Patient; actionId: string; treatmentId: string; startedAt: number; durationMs: number }[] = []
                sessionPatients.forEach(p => {
                    const actives = p.active_treatments || []
                    actives.forEach(at => {
                        if (LAB_TIMER_IDS.includes(at.treatment_id) && nowMs < at.started_at + at.duration_ms) {
                            runningItems.push({
                                patient: p,
                                actionId: at.action_id,
                                treatmentId: at.treatment_id,
                                startedAt: at.started_at,
                                durationMs: at.duration_ms,
                            })
                        }
                    })
                })
                return (
                    <div style={{
                        margin: '0 1.25rem 0.85rem',
                        padding: '0.85rem 1rem',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '12px',
                    }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span>⏱️ 進行中の検査・輸血タイマー（{runningItems.length}件）</span>
                        </div>
                        {runningItems.length === 0 ? (
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                現在進行中の検査・輸血タイマーはありません
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                                {runningItems.map(item => {
                                    const remMs = Math.max(0, item.startedAt + item.durationMs - nowMs)
                                    const remSec = Math.max(0, Math.ceil(remMs / 1000))
                                    const mm = String(Math.floor(remSec / 60)).padStart(2, '0')
                                    const ss = String(remSec % 60).padStart(2, '0')
                                    const isTransfusion = item.treatmentId === 'blood_transfusion'
                                    let statusText = `${LAB_TIMER_LABELS[item.treatmentId] || item.treatmentId} 残り ${mm}:${ss}`
                                    let badgeBg = '#eff6ff'
                                    let badgeColor = '#1d4ed8'
                                    let badgeBorder = '#93c5fd'
                                    if (isTransfusion) {
                                        const arrivalPhaseMs = Math.round(item.durationMs * (10 / 15))
                                        const elapsedMs = Math.max(0, nowMs - item.startedAt)
                                        const isWaitingArrival = elapsedMs < arrivalPhaseMs
                                        const phaseRemSec = isWaitingArrival
                                            ? Math.max(0, Math.ceil((arrivalPhaseMs - elapsedMs) / 1000))
                                            : remSec
                                        const pmm = String(Math.floor(phaseRemSec / 60)).padStart(2, '0')
                                        const pss = String(phaseRemSec % 60).padStart(2, '0')
                                        statusText = isWaitingArrival
                                            ? `🩸 輸血 到着待ち（到着まで ${pmm}:${pss}）`
                                            : `🩸 輸血 到着済・投与中（完了まで ${pmm}:${pss}）`
                                        badgeBg = isWaitingArrival ? '#fef3c7' : '#fee2e2'
                                        badgeColor = isWaitingArrival ? '#92400e' : '#b91c1c'
                                        badgeBorder = isWaitingArrival ? '#fcd34d' : '#fca5a5'
                                    }
                                    return (
                                        <div key={`${item.patient.id}-${item.actionId}`} style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '0.5rem',
                                            flexWrap: 'wrap',
                                            backgroundColor: '#ffffff',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: '8px',
                                            padding: '0.55rem 0.75rem',
                                        }}>
                                            <span style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>
                                                No.{getPatientDisplayId(item.patient)} {item.patient.name} 様
                                            </span>
                                            <span style={{
                                                padding: '0.22rem 0.65rem',
                                                borderRadius: '999px',
                                                backgroundColor: badgeBg,
                                                color: badgeColor,
                                                border: `1px solid ${badgeBorder}`,
                                                fontSize: '0.78rem',
                                                fontWeight: 800,
                                                fontFamily: 'monospace',
                                            }}>
                                                {statusText}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                )
            })()}

            <div style={{ textAlign: 'center', margin: '0.5rem 1.25rem 1rem' }}>
                <button
                    type="button"
                    onClick={() => {
                        soundEngine.playClickBeep()
                        setShowPatientList(prev => !prev)
                    }}
                    style={{ 
                        background: 'none', border: 'none', color: showPatientList ? 'var(--primary)' : 'var(--gray-500)', fontSize: '0.85rem', 
                        textDecoration: 'underline', cursor: 'pointer', padding: '0.4rem', fontWeight: showPatientList ? 'bold' : 'normal' 
                    }}
                >
                    {showPatientList ? '← QRスキャン画面に戻る' : 'QRコードが読み取れない場合はこちら（患者リストから選択）'}
                </button>
            </div>

            {!showPatientList ? (
                <>
                    <div style={{ textAlign: 'center', margin: '0.75rem 1.25rem' }}>
                        {!isCameraActive ? (
                            <button
                                type="button"
                                onClick={() => {
                                    soundEngine.playClickBeep()
                                    setError(null)
                                    setStreamLostMessage(null)
                                    setIsCameraActive(true)
                                }}
                                className="button button--primary"
                                style={{ width: '100%', padding: '0.8rem', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                📷 カメラを起動する
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    setIsCameraActive(false)
                                    setCameraError(null)
                                }}
                                className="button button--secondary"
                                style={{ width: '100%', padding: '0.6rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                            >
                                ⏹️ カメラを停止する
                            </button>
                        )}
                    </div>

                    {streamLostMessage && !isCameraActive && (
                        <div style={{
                            margin: '0 1.25rem 1rem',
                            padding: '0.75rem 1rem',
                            backgroundColor: '#fef3c7',
                            border: '1px solid #f59e0b',
                            borderRadius: '10px',
                            color: '#92400e',
                            fontSize: '0.84rem',
                            fontWeight: 600,
                        }}>
                            ℹ️ {streamLostMessage}
                        </div>
                    )}

                    {/* QRスキャナー */}
                    {isCameraActive && !cameraError && (
                        <QRScannerViewport
                            readerId="lab-reader"
                            isStarting={isCameraStarting}
                            isProcessingScan={isProcessingScan}
                            error={error}
                            onDismissError={() => setError(null)}
                        />
                    )}

                    {cameraError && (
                        <div style={{ margin: '0 1.25rem 1rem' }}>
                            <CameraFallbackUI
                                error={cameraError}
                                onScanSuccess={(text) => handleScan(text)}
                                onRetry={() => {
                                    setCameraError(null)
                                    setIsCameraActive(false)
                                    setTimeout(() => setIsCameraActive(true), 100)
                                }}
                            />
                        </div>
                    )}

                    {error && (!isCameraActive || !!cameraError) && <div className="error-message" style={{ margin: '0 1.25rem 1.25rem' }}>{error}</div>}
                </>
            ) : (
                /* QRコードが読み取れない場合の患者選択エリア */
                <div style={{ padding: '0 1.25rem 1.5rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--gray-700)', marginBottom: '0.75rem' }}>
                        📋 セッション参加患者一覧
                    </h3>
                    {sessionPatients.length === 0 ? (
                        <p style={{ fontSize: '0.85rem', color: 'var(--gray-500)' }}>参加患者データを読み込んでいます...</p>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.6rem' }}>
                            {sessionPatients.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    className="button button--secondary"
                                    style={{
                                        padding: '0.75rem 0.5rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        height: '100%',
                                        borderRadius: '10px',
                                        border: '1px solid var(--gray-200)',
                                        boxShadow: 'var(--shadow-sm)',
                                    }}
                                    onClick={() => handleScan(`patient:${p.id}`)}
                                >
                                    <span style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--primary)', marginBottom: '0.15rem' }}>
                                        ID: {getPatientDisplayId(p)} / {getPatientInitials(p.name)}
                                    </span>
                                    <span style={{ fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>
                                        {getPatientAgeGender(p)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default LabScanPage

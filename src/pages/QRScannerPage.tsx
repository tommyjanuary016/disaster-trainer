import React, { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseQRCode } from '../types/qr'
import { fetchPatientFlexible, activeSessionId, subscribeToTrainingSession, fetchActiveSessions, setActiveSession, subscribeToAllPatients, recordPatientAreaVisit } from '../lib/firestore'
import { Patient, TrainingSession } from '../types/patient'
import QRConfirmModal from '../components/QRConfirmModal'
import { startRobustQRScanner } from '../lib/qrScannerHelper'
import { CameraFallbackUI } from '../components/CameraFallbackUI'
import { QRScannerViewport } from '../components/QRScannerViewport'
import { useRole } from '../hooks/useRole'
import { soundEngine } from '../lib/soundEngine'
import { getPatientDisplayId, getPatientInitials, getPatientAgeGender } from '../lib/patientDisplay'

const QRScannerPage: React.FC = () => {
    const navigate = useNavigate()
    const { role, areaZone } = useRole()
    const [activeTab, setActiveTab] = useState<'qr' | 'list'>(() => {
        const params = new URLSearchParams(window.location.search)
        return params.get('tab') === 'list' ? 'list' : 'qr'
    })
    const [error, setError] = useState<string | null>(null)
    const [cameraError, setCameraError] = useState<any>(null)
    // 確認モーダル用の状態
    const [pendingPatientId, setPendingPatientId] = useState<string | null>(null)
    const [pendingPatient, setPendingPatient] = useState<Patient | null>(null)
    const [showModal, setShowModal] = useState(false)
    const [sessionTitle, setSessionTitle] = useState<string>('')
    // セッション選択モーダル
    const [showSessionModal, setShowSessionModal] = useState(false)
    const [activeSessions, setActiveSessions] = useState<TrainingSession[]>([])
    const [isLoadingSessions, setIsLoadingSessions] = useState(false)
    // 患者リスト用の状態
    const [sessionPatients, setSessionPatients] = useState<Patient[]>([])
    const [isLoadingPatients, setIsLoadingPatients] = useState(false)
    const [isTestMode, setIsTestMode] = useState(false)
    const [sessionStatus, setSessionStatus] = useState<string>('active')
    const [recentPatients, setRecentPatients] = useState<Patient[]>([])
    const STORAGE_KEY = 'recent_scanned_patients'

    useEffect(() => {
        if (!activeSessionId) {
            openSessionModal()
            return
        }

        const unsubSession = subscribeToTrainingSession(activeSessionId, session => {
            if (session) {
                setSessionTitle(session.title)
                setIsTestMode(!!session.isTestMode)
                setSessionStatus(session.status || (session.isActive ? 'active' : 'ended'))
            }
        })

        setIsLoadingPatients(true)
        const unsub = subscribeToAllPatients((patients) => {
            setSessionPatients(patients)
            setIsLoadingPatients(false)
        }, true)

        return () => {
            unsubSession()
            unsub()
        }
    }, [activeSessionId])

    useEffect(() => {
        // 患者データがロードされたら履歴を復元
        if (sessionPatients.length > 0) {
            try {
                const stored = localStorage.getItem(STORAGE_KEY)
                const ids: number[] = stored ? JSON.parse(stored) : []
                const mapped = ids.map(id => sessionPatients.find(p => p.id === id)).filter(Boolean) as Patient[]
                setRecentPatients(mapped)
            } catch (e) { console.error(e) }
        }
    }, [sessionPatients])



    const openSessionModal = async () => {
        setIsLoadingSessions(true)
        setShowSessionModal(true)
        try {
            const sessions = await fetchActiveSessions()
            setActiveSessions(sessions)
        } catch (e) {
            console.error(e)
        } finally {
            setIsLoadingSessions(false)
        }
    }

    const handleSelectSession = (session: TrainingSession) => {
        setActiveSession(session.id)
        setSessionTitle(session.title)
        setIsTestMode(!!session.isTestMode)
        setShowSessionModal(false)
    }

    const [isCameraActive, setIsCameraActive] = useState(false)
    const [isCameraStarting, setIsCameraStarting] = useState(false)
    const [isProcessingScan, setIsProcessingScan] = useState(false)
    const [isSessionMismatch, setIsSessionMismatch] = useState(false)
    const [streamLostMessage, setStreamLostMessage] = useState<string | null>(null)
    const isHandlingScanRef = useRef(false)
    const handleScanRef = useRef<(text: string) => void>(() => {})

    useEffect(() => {
        if (showModal || activeTab !== 'qr' || !isCameraActive) {
            setIsCameraStarting(false)
            return
        }

        setCameraError(null)
        setStreamLostMessage(null)
        setIsCameraStarting(true)
        const stopScanner = startRobustQRScanner(
            'reader',
            (decodedText) => {
                handleScanRef.current(decodedText)
            },
            (err) => {
                console.error('Camera init error:', err)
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
    }, [showModal, activeTab, isCameraActive])

    const reportScanError = (message: string, sessionMismatch = false) => {
        setIsSessionMismatch(sessionMismatch)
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
                reportScanError('❌ これは【青の処置QR】です。先に【緑色の患者QR】を読み取ってください。')
                return
            }

            let rawId = trimmed
            if (trimmed.startsWith('patient:')) {
                rawId = trimmed.slice(8).trim()
            } else if (parsed && parsed.type === 'patient') {
                rawId = parsed.id
            }

            setError(null)
            setIsSessionMismatch(false)

            // 既にリアルタイム購読済みのメモリ上一覧から厳密一致（id / base_patient_id）を0msで優先照合
            const numId = parseInt(rawId, 10)
            let patient: Patient | null = null
            if (!isNaN(numId) && sessionPatients.length > 0) {
                patient =
                    sessionPatients.find((p) => p.id === numId) ||
                    sessionPatients.find((p) => p.base_patient_id === numId) ||
                    null
            }

            // メモリ上で見つからない場合のみタイムアウト付きで Firestore へフォールバック
            if (!patient) {
                setIsProcessingScan(true)
                patient = await fetchPatientWithTimeout(rawId, 6000)
            }

            if (!patient) {
                reportScanError(`該当する患者が見つかりません (読み取り値: ${rawId})`)
                return
            }

            // アクティブなセッションがある場合、そのセッションに属しているかチェック
            if (activeSessionId && patient.session_id && patient.session_id !== activeSessionId) {
                reportScanError('この患者は現在選択中のセッションに参加していません。セッションを切り替えてください。', true)
                return
            }

            setPendingPatientId(String(patient.id))
            setPendingPatient(patient)
            setShowModal(true)
        } catch (err: any) {
            console.error('[QRScannerPage] Scan lookup failed:', err)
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

    const addRecentPatient = (patient: Patient) => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY)
            let ids: number[] = stored ? JSON.parse(stored) : []
            ids = [patient.id, ...ids.filter(id => id !== patient.id)].slice(0, 10)
            localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
            
            // local state update
            setRecentPatients(prev => {
                const newRecent = [patient, ...prev.filter(p => p.id !== patient.id)].slice(0, 10)
                return newRecent
            })
        } catch (e) { console.error('Failed to save recent patient', e) }
    }

    const getPatientPath = (id: string | number) => {
        return role === 'トリアージ担当' ? `/training/triage-patient/${id}` : `/training/patient/${id}`
    }

    const triggerAreaRecord = (patientId: number) => {
        if (role !== 'トリアージ担当' && areaZone && areaZone !== 'フリー') {
            recordPatientAreaVisit(patientId, areaZone).catch((e) => {
                console.error('[QRScannerPage] Failed to record patient area visit:', e)
            })
        }
    }

    const handleConfirm = () => {
        if (pendingPatientId && pendingPatient) {
            // 遷移演出中の不要なカメラ再起動を防止
            setIsCameraActive(false)
            addRecentPatient(pendingPatient)
            triggerAreaRecord(pendingPatient.id)
            navigate(getPatientPath(pendingPatientId))
        }
    }

    const handleCancel = () => {
        setShowModal(false)
        setPendingPatientId(null)
        setPendingPatient(null)
    }

    return (
        <div className="page qr-scanner-page">
            {/* セッション選択モーダル */}
            {showSessionModal && (
                <div className="launcher-modal-overlay" onClick={() => {}}>
                    <div className="launcher-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <h2 className="launcher-modal__title">訓練セッション選択</h2>
                        <p className="launcher-modal__subtitle" style={{ marginBottom: '1rem' }}>参加するセッションを選んでください</p>
                        {isLoadingSessions ? (
                            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--gray-500)' }}>読み込み中...</div>
                        ) : activeSessions.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--status-red)' }}>
                                現在アクティブなセッションはありません。<br />管理画面から新しく開始してください。
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto', marginBottom: '1.5rem' }}>
                                {activeSessions.map(session => (
                                    <button
                                        key={session.id}
                                        onClick={() => handleSelectSession(session)}
                                        className="button button--secondary"
                                        style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', width: '100%' }}
                                    >
                                        <span style={{ fontWeight: 'bold' }}>{session.title || '無題のセッション'}</span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--gray-500)' }}>患者数: {session.totalPatients}名</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <button type="button" className="launcher-modal__btn launcher-modal__btn--secondary" onClick={() => navigate('/')}>
                            アプリトップに戻る
                        </button>
                    </div>
                </div>
            )}

            {/* QR確認モーダル */}
            {showModal && pendingPatientId && (
                <QRConfirmModal
                    parsed={{ type: 'patient', id: pendingPatientId }}
                    patient={pendingPatient}
                    onConfirm={handleConfirm}
                    onCancel={handleCancel}
                />
            )}

            <div style={{ padding: '1rem 1rem 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button onClick={() => navigate('/role-select')} className="button button--secondary" style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                    役割選択
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {role !== 'トリアージ担当' && areaZone && (
                        <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            padding: '0.22rem 0.55rem',
                            borderRadius: '999px',
                            backgroundColor: areaZone === '赤' ? '#fee2e2' : areaZone === '黄' ? '#fef3c7' : areaZone === '緑' ? '#d1fae5' : '#f1f5f9',
                            color: areaZone === '赤' ? '#b91c1c' : areaZone === '黄' ? '#b45309' : areaZone === '緑' ? '#047857' : '#475569',
                            border: `1px solid ${areaZone === '赤' ? '#fca5a5' : areaZone === '黄' ? '#fcd34d' : areaZone === '緑' ? '#6ee7b7' : '#cbd5e1'}`,
                        }}>
                            {areaZone === 'フリー' ? 'フリー担当' : `${areaZone}エリア担当`}
                        </span>
                    )}
                    {sessionTitle && (
                        <span style={{ fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                            {sessionTitle}
                        </span>
                    )}
                </div>
            </div>

            {sessionStatus === 'paused' && (
                <div style={{
                    margin: '0.75rem 1rem 0',
                    padding: '0.75rem 1rem',
                    backgroundColor: '#fef3c7',
                    border: '2px solid #f59e0b',
                    borderRadius: '10px',
                    color: '#92400e',
                    fontWeight: 'bold',
                    fontSize: '0.88rem',
                    textAlign: 'center',
                }}>
                    ⏸️ 現在、訓練は一時停止中です（再開までしばらくお待ちください）
                </div>
            )}

            <div data-tour="scanner-tabs">
                <div className="admin-tabs" style={{ margin: '1rem 1rem 0.5rem', display: 'flex', gap: '0.5rem' }}>
                    <button
                        className={`button ${activeTab === 'qr' ? 'button--primary' : 'button--secondary'}`}
                        style={{ flex: 1, padding: '0.8rem' }}
                        onClick={() => setActiveTab('qr')}
                    >
                        QRスキャン
                    </button>
                </div>
                
                <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                    <button
                        onClick={() => setActiveTab('list')}
                        style={{ 
                            background: 'none', border: 'none', color: 'var(--gray-500)', fontSize: '0.85rem', 
                            textDecoration: 'underline', cursor: 'pointer', padding: '0.5rem' 
                        }}
                    >
                        QRコードが読み取れない場合はこちら（患者リストから選択）
                    </button>
                </div>
            </div>

            {activeTab === 'qr' ? (
                <>
                    <div className="scanner-hero" data-tour="scanner-view">
                <div className="scanner-hero__icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 4H10V10H4V4Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M14 4H20V10H14V4Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M4 14H10V20H4V14Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M14 14H17V17H14V14Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M17 17H20V20H17V17Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M14 20H17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M20 14V17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                </div>
                <h2 className="scanner-hero__title">患者スキャン</h2>
                <p className="scanner-hero__sub">カメラ起動ボタンを押して病着QRを読み取ってください</p>
            </div>

            <div style={{ textAlign: 'center', margin: '0.75rem 1.25rem' }}>
                {!isCameraActive ? (
                    <button
                        type="button"
                        onClick={() => {
                            soundEngine.playClickBeep()
                            setError(null)
                            setIsSessionMismatch(false)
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

            {isCameraActive && !cameraError && (
                <QRScannerViewport
                    readerId="reader"
                    isStarting={isCameraStarting}
                    isProcessingScan={isProcessingScan}
                    error={error}
                    themeColor="green"
                    guideBannerText="🟢 緑色の『患者QR』を読み取ってください"
                    onDismissError={() => {
                        setError(null)
                        setIsSessionMismatch(false)
                    }}
                    errorAction={
                        isSessionMismatch
                            ? {
                                  label: '訓練セッションを切り替える',
                                  onClick: () => {
                                      setIsCameraActive(false)
                                      setError(null)
                                      setIsSessionMismatch(false)
                                      openSessionModal()
                                  },
                              }
                            : null
                    }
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

            {error && (!isCameraActive || !!cameraError) && (
                <div className="error-message" style={{ margin: '0 1.25rem 1.25rem' }}>
                    <div>{error}</div>
                    {isSessionMismatch && (
                        <button
                            type="button"
                            className="button button--secondary"
                            style={{ marginTop: '0.6rem', width: 'auto', padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
                            onClick={() => {
                                setError(null)
                                setIsSessionMismatch(false)
                                openSessionModal()
                            }}
                        >
                            訓練セッションを切り替える
                        </button>
                    )}
                </div>
            )}

            {isTestMode && (
                <>
                    <div className="divider">
                        <span>OR</span>
                    </div>
                    <div className="test-patients-grid" style={{ padding: '0 1.25rem 1rem' }}>
                        <h3 style={{ fontSize: '0.9rem', marginBottom: '0.5rem', color: 'var(--gray-600)' }}>
                            ⚡ 検証用: 患者カード（直接アクセス）
                        </h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.5rem' }}>
                            {isLoadingPatients ? (
                                /* ローディング中: スケルトンカードを表示 */
                                Array.from({ length: 6 }).map((_, i) => (
                                    <div
                                        key={i}
                                        style={{
                                            padding: '0.6rem 0.5rem',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            borderRadius: '8px',
                                            border: '1px solid var(--gray-200)',
                                            backgroundImage: 'linear-gradient(90deg, var(--gray-100) 25%, var(--gray-200) 50%, var(--gray-100) 75%)',
                                            backgroundSize: '200% 100%',
                                            minHeight: '80px',
                                            animation: 'shimmer 1.5s ease-in-out infinite'
                                        }}
                                    >
                                        <div style={{ width: '40px', height: '18px', backgroundColor: 'var(--gray-300)', borderRadius: '4px' }} />
                                        <div style={{ width: '80%', height: '14px', backgroundColor: 'var(--gray-300)', borderRadius: '4px' }} />
                                        <div style={{ width: '60%', height: '12px', backgroundColor: 'var(--gray-300)', borderRadius: '4px' }} />
                                    </div>
                                ))
                            ) : sessionPatients.length === 0 ? (
                                /* データ取得完了後も患者が0件の場合 */
                                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '1.5rem 0', color: 'var(--gray-500)', fontSize: '0.85rem' }}>
                                    セッションに患者データがありません
                                </div>
                            ) : (
                                /* 患者カードを表示 */
                                sessionPatients.map((p) => {
                                    const ageGroup = `${Math.floor(p.age / 10) * 10}代`
                                    const genderStr = p.gender === 'M' ? '男性' : '女性'

                                    return (
                                        <button
                                            key={p.id}
                                            className="button button--secondary"
                                            style={{ padding: '0.75rem 0.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', position: 'relative' }}
                                            onClick={() => handleScan(String(p.id))}
                                        >
                                            <span style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>
                                                {ageGroup} {genderStr}
                                            </span>
                                        </button>
                                    )
                                })
                            )}
                        </div>
                    </div>
                </>
            )}

            {/* 最近対応した患者履歴 */}
            {recentPatients.length > 0 && (
                <div style={{ margin: '1rem 1.25rem 2rem' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--gray-600)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        最近対応した患者
                    </h3>
                    <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
                        {recentPatients.map(p => (
                            <div
                                key={p.id}
                                onClick={() => navigate(getPatientPath(p.id))}
                                style={{
                                    flexShrink: 0,
                                    width: '120px',
                                    background: 'var(--white)',
                                    border: '1px solid var(--gray-200)',
                                    borderRadius: '8px',
                                    padding: '0.6rem 0.75rem',
                                    cursor: 'pointer',
                                    boxShadow: 'var(--shadow-sm)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'center',
                                    alignItems: 'center'
                                }}
                            >
                                <span style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                                    {Math.floor(p.age / 10) * 10}代 {p.gender === 'M' ? '男性' : '女性'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            </>
            ) : (
                <div style={{ padding: '0 1rem 1rem' }}>
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">セッション参加患者一覧</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--gray-500)', marginTop: '0.2rem' }}>
                                対応する患者をタップして選んでください
                            </p>
                        </div>
                        <div className="card-body">
                            {!activeSessionId ? (
                                <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📋</div>
                                    <p style={{ color: 'var(--gray-600)', fontWeight: '600', marginBottom: '0.5rem' }}>セッションが選択されていません</p>
                                    <p style={{ color: 'var(--gray-500)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>上のボタンからセッションを選んでください</p>
                                    <button
                                        className="button button--primary"
                                        style={{ width: 'auto', padding: '0.6rem 1.5rem' }}
                                        onClick={openSessionModal}
                                    >
                                        セッションを選択する
                                    </button>
                                </div>
                            ) : isLoadingPatients ? (
                                <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--gray-500)' }}>読み込み中...</div>
                            ) : sessionPatients.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--gray-500)' }}>
                                    現在のセッションに患者がいません。
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                                    {sessionPatients.map((p) => (
                                        <div
                                            key={p.id}
                                            className="list-item"
                                            style={{
                                                padding: '1rem',
                                                border: '1px solid var(--gray-200)',
                                                borderRadius: '8px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '1rem',
                                                transition: 'all 0.2s ease',
                                                backgroundColor: 'white'
                                            }}
                                            onClick={() => {
                                                triggerAreaRecord(p.id)
                                                navigate(getPatientPath(p.id))
                                            }}
                                        >
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                                                    <span style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--primary)', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '0.1rem 0.45rem', borderRadius: '6px' }}>
                                                        ID: {getPatientDisplayId(p)}
                                                    </span>
                                                    <span style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--gray-800)', letterSpacing: '0.03em' }}>
                                                        {getPatientInitials(p.name)}
                                                    </span>
                                                </div>
                                                <div style={{ fontWeight: 'bold', fontSize: '1.05rem', color: 'var(--gray-900)' }}>
                                                    {getPatientAgeGender(p)}
                                                </div>
                                            </div>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: '600', whiteSpace: 'nowrap' }}>
                                                この患者に対応する →
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default QRScannerPage

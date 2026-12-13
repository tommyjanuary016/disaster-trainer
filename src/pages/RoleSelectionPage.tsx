import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRole, Role } from '../hooks/useRole'
import { useExperienceMode } from '../hooks/useExperienceMode'
import { activeSessionId, subscribeToTrainingSession } from '../lib/firestore'
import { trackRoleSelection } from '../lib/analytics'
import { TrainingSession, AreaZone } from '../types/patient'
import { generateInlineQrSvg } from '../lib/inlineQr'

// 各ロールの定義
const ROLES = [
    {
        role: 'トリアージ担当' as Role,
        label: 'トリアージ担当',
        sublabel: '病院入口・迅速評価',
        description: '病院受入れ口で2分間の迅速評価（バイタル＋全身観察）を行い、紙カルテに記入・エリア振り分けを行う',
        path: '/training',
        icon: (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
        ),
        colorClass: 'role-card--red',
    },
    {
        role: '医師' as Role,
        label: '診療エリア担当（医師・看護師）',
        sublabel: '初療・系統的診察・治療',
        description: '赤・黄・緑エリアで紙カルテを受け取り、系統的身体診察・詳細バイタル測定・画像/採血・各種治療処置を行う',
        path: '/training',
        icon: (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
        ),
        colorClass: 'role-card--blue',
    },
    {
        role: '模擬患者' as const,
        label: '模擬患者役',
        sublabel: '症状を演じる',
        description: '傷病者として症状・バイタルサインを演じ訓練をリアルにする',
        path: '/training/actor',
        icon: (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
        ),
        colorClass: 'role-card--orange',
    },
    {
        role: '放射線技師' as Role,
        label: '放射線技師',
        sublabel: '画像診断対応',
        description: 'QRスキャンで担当患者の画像検査オーダーを受け付ける',
        path: '/training/radiology',
        icon: (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
                <circle cx="12" cy="12" r="3" />
            </svg>
        ),
        colorClass: 'role-card--purple',
    },
    {
        role: '臨床検査技師' as Role,
        label: '臨床検査技師',
        sublabel: '血液検査対応',
        description: 'QRスキャンで担当患者の採血・検体検査オーダーを受け付ける',
        path: '/training/lab',
        icon: (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 3h6l1 9H8L9 3z" />
                <path d="M8 12c0 5 1.5 7 4 7s4-2 4-7" />
                <path d="M7 16h10" />
            </svg>
        ),
        colorClass: 'role-card--green',
    },
]

const AREA_ZONE_OPTIONS: Array<{
    zone: AreaZone
    label: string
    sublabel: string
    accent: string
    bg: string
    border: string
}> = [
    {
        zone: '赤',
        label: '赤エリア（ER・最優先治療群）',
        sublabel: '通常救急（ER）直入・重症初療の担当',
        accent: '#dc2626',
        bg: '#fef2f2',
        border: '#fca5a5',
    },
    {
        zone: '黄',
        label: '黄エリア（待機的治療群）',
        sublabel: '中等症エリアの担当',
        accent: '#d97706',
        bg: '#fffbeb',
        border: '#fcd34d',
    },
    {
        zone: '緑',
        label: '緑エリア（軽症群）',
        sublabel: '軽症・歩行可能エリアの担当',
        accent: '#059669',
        bg: '#ecfdf5',
        border: '#6ee7b7',
    },
    {
        zone: 'フリー',
        label: 'フリー（応援・複数エリア移動）',
        sublabel: '特定エリアに固定されない応援スタッフ',
        accent: '#475569',
        bg: '#f8fafc',
        border: '#cbd5e1',
    },
]

const RoleSelectionPage: React.FC = () => {
    const navigate = useNavigate()
    const { setRole, setAreaZone } = useRole()
    const { isExperienceMode } = useExperienceMode()
    const [showShareModal, setShowShareModal] = useState(false)
    const [showAreaModal, setShowAreaModal] = useState(false)
    const [copySuccess, setCopySuccess] = useState(false)
    const [hoveredRole, setHoveredRole] = useState<string | null>(null)
    const [sessionMeta, setSessionMeta] = useState<TrainingSession | null>(null)

    useEffect(() => {
        if (!activeSessionId) return
        const unsub = subscribeToTrainingSession(activeSessionId, (s) => setSessionMeta(s))
        return () => unsub()
    }, [])

    const handleSelectRole = (role: Role | '模擬患者', path: string) => {
        if (role === '医師') {
            setShowAreaModal(true)
            return
        }
        trackRoleSelection(role)
        setAreaZone(null)
        if (role !== '模擬患者') {
            setRole(role as Role)
        }
        navigate(path)
    }

    const handleSelectAreaZone = (zone: AreaZone) => {
        trackRoleSelection(`診療エリア(${zone})`)
        setRole('医師')
        setAreaZone(zone)
        setShowAreaModal(false)
        navigate('/training')
    }

    const sessionStatus = sessionMeta?.status || (sessionMeta?.isActive === false ? 'ended' : 'active')

    if (!isExperienceMode && (!activeSessionId || sessionStatus === 'ended')) {
        return (
            <div className="role-selection-page" style={{ padding: '2rem 1rem', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <div className="card card--elevated" style={{ maxWidth: '420px', width: '100%', textAlign: 'center', padding: '2rem', borderRadius: '16px' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🏁</div>
                    <h2 style={{ fontSize: '1.3rem', fontWeight: 'bold', color: 'var(--gray-900)', marginBottom: '0.5rem' }}>
                        訓練セッション終了
                    </h2>
                    <p style={{ fontSize: '0.9rem', color: 'var(--gray-600)', lineHeight: '1.6', marginBottom: '1.5rem' }}>
                        現在アクティブな訓練セッションはありません。<br />
                        訓練が終了したか、参加用URLから再度アクセスしてください。
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <button className="button button--primary" onClick={() => navigate('/')}>
                            🏠 アプリトップに戻る
                        </button>
                        <button className="button button--secondary" onClick={() => navigate('/admin')}>
                            ⚙️ 管理者画面へ
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    if (!isExperienceMode && sessionStatus === 'preparing') {
        return (
            <div className="role-selection-page" style={{ padding: '2rem 1rem', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <div className="card card--elevated" style={{ maxWidth: '420px', width: '100%', textAlign: 'center', padding: '2rem', borderRadius: '16px' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⏳</div>
                    <h2 style={{ fontSize: '1.3rem', fontWeight: 'bold', color: '#1e3a8a', marginBottom: '0.5rem' }}>
                        訓練開始を待機中...
                    </h2>
                    <p style={{ fontSize: '0.9rem', color: 'var(--gray-600)', lineHeight: '1.6', marginBottom: '1.5rem' }}>
                        セッション「<strong>{sessionMeta?.title || activeSessionId}</strong>」は現在準備中です。<br />
                        管理者が訓練を開始すると、自動的に役割選択画面へ切り替わります。
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <button className="button button--secondary" onClick={() => navigate('/')}>
                            🏠 アプリトップに戻る
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    const shareUrl = `${window.location.origin}/?session_id=${activeSessionId}`
    const qrUrl = generateInlineQrSvg(shareUrl, 240)

    const handleCopyLink = () => {
        navigator.clipboard.writeText(shareUrl).then(() => {
            setCopySuccess(true)
            setTimeout(() => setCopySuccess(false), 2000)
        }).catch(err => {
            console.error('コピー失敗:', err)
        })
    }

    return (
        <div className="role-selection-page">
            {/* 背景グリッド */}
            <div className="role-selection__bg-grid" />

            <div className="role-selection__content">
                {/* ヘッダー */}
                <header className="role-selection__header" style={{ position: 'relative' }}>
                    <button
                        onClick={() => navigate('/')}
                        className="button button--secondary"
                        style={{ position: 'absolute', left: 0, top: 0, width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                        アプリトップ
                    </button>
                    <div style={{ position: 'absolute', right: 0, top: 0, display: 'flex', gap: '0.5rem' }}>
                        <button
                            onClick={() => navigate('/admin')}
                            className="button button--secondary"
                            style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem', opacity: 0.7, background: 'transparent', border: '1px solid var(--gray-300)', color: 'var(--gray-600)' }}
                            title="管理者画面"
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                            管理画面
                        </button>
                    </div>
                    <div className="role-selection__header-badge" style={{ marginTop: '2.5rem' }}>SESSION ACTIVE</div>
                    <h1 className="role-selection__title">役割を選択</h1>
                    <p className="role-selection__subtitle">担当する役割を選んで訓練を開始します</p>
                </header>

                {/* ロールカードグリッド */}
                <div className="role-card-grid" data-tour="role-grid">
                    {ROLES.map((item) => (
                        <button
                            key={item.role}
                            className={`role-card ${item.colorClass} ${hoveredRole === item.role ? 'role-card--hovered' : ''}`}
                            onClick={() => handleSelectRole(item.role, item.path)}
                            onMouseEnter={() => setHoveredRole(item.role)}
                            onMouseLeave={() => setHoveredRole(null)}
                        >
                            {/* グロー効果 */}
                            <div className="role-card__glow" />
                            {/* アイコン */}
                            <div className="role-card__icon">{item.icon}</div>
                            {/* テキスト */}
                            <div className="role-card__body">
                                <span className="role-card__label">{item.label}</span>
                                <span className="role-card__sublabel">{item.sublabel}</span>
                                <p className="role-card__desc">{item.description}</p>
                            </div>
                            {/* 矢印 */}
                            <div className="role-card__arrow">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M5 12h14M12 5l7 7-7 7" />
                                </svg>
                            </div>
                        </button>
                    ))}
                </div>

                {/* 共有セクション */}
                <div className="role-selection__share">
                    <p className="role-selection__share-label">この訓練セッションを共有</p>
                    <div className="role-selection__share-buttons">
                        <button className="role-selection__share-btn" onClick={handleCopyLink}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="9" y="9" width="13" height="13" rx="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                            {copySuccess ? '✓ コピー完了' : 'リンクをコピー'}
                        </button>
                        <button className="role-selection__share-btn" onClick={() => setShowShareModal(true)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
                                <path d="M7 17v4M3 14h4" />
                            </svg>
                            QRコード
                        </button>
                    </div>
                </div>

                {/* アプリトップ・管理画面に戻る */}
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1.5rem' }}>
                    <button
                        className="role-selection__back-btn"
                        onClick={() => navigate('/')}
                        style={{ margin: 0 }}
                    >
                        ← アプリトップ
                    </button>
                    <button
                        className="role-selection__back-btn"
                        onClick={() => navigate('/admin')}
                        style={{ margin: 0, opacity: 0.6 }}
                    >
                        ⚙️ 管理画面
                    </button>
                </div>
            </div>

            {/* 診療エリア担当：担当エリア選択モーダル（案A） */}
            {showAreaModal && (
                <div
                    className="role-modal-overlay"
                    onClick={() => setShowAreaModal(false)}
                >
                    <div
                        className="role-modal"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '440px', width: '100%' }}
                    >
                        <h3 className="role-modal__title">担当する診療エリアを選択</h3>
                        <p className="role-modal__sub" style={{ marginBottom: '1rem' }}>
                            訓練中に担当するエリアを選んでください（後から役割選択でいつでも変更できます）。
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1.1rem' }}>
                            {AREA_ZONE_OPTIONS.map((opt) => (
                                <button
                                    key={opt.zone}
                                    type="button"
                                    onClick={() => handleSelectAreaZone(opt.zone)}
                                    style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '0.85rem 1rem',
                                        borderRadius: '10px',
                                        border: `2px solid ${opt.border}`,
                                        backgroundColor: opt.bg,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.75rem',
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 800, fontSize: '0.96rem', color: opt.accent }}>
                                            {opt.label}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.15rem' }}>
                                            {opt.sublabel}
                                        </div>
                                    </div>
                                    <span style={{ fontWeight: 800, color: opt.accent, fontSize: '1.1rem', flexShrink: 0 }}>→</span>
                                </button>
                            ))}
                        </div>
                        <div className="role-modal__actions">
                            <button className="button button--secondary" onClick={() => setShowAreaModal(false)}>
                                戻る
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* QRコード共有モーダル */}
            {showShareModal && (
                <div
                    className="role-modal-overlay"
                    onClick={() => setShowShareModal(false)}
                >
                    <div
                        className="role-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="role-modal__title">セッションに参加</h3>
                        <p className="role-modal__sub">
                            他の端末のカメラでスキャンすると、このセッションに直接参加できます。
                        </p>
                        <div className="role-modal__qr-wrapper">
                            <img
                                src={qrUrl}
                                alt="Session QR Code"
                                className="role-modal__qr"
                            />
                        </div>
                        <div className="role-modal__actions">
                            <button className="button button--primary" onClick={handleCopyLink}>
                                {copySuccess ? '✓ コピー完了' : 'リンクをコピー'}
                            </button>
                            <button className="button button--secondary" onClick={() => setShowShareModal(false)}>
                                閉じる
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default RoleSelectionPage

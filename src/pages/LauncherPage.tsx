import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { fetchActiveSessions, setActiveSession, activeSessionId } from '../lib/firestore'
import { setIsExperienceMode } from '../hooks/useExperienceMode'
import { TrainingSession } from '../types/patient'
import { APP_VERSION, APP_LAST_UPDATED } from '../version'
import { generateInlineQrSvg } from '../lib/inlineQr'

const LauncherPage: React.FC = () => {
    const navigate = useNavigate()
    const [showPasswordModal, setShowPasswordModal] = useState(false)
    const [passwordInput, setPasswordInput] = useState('')
    const [passwordError, setPasswordError] = useState(false)
    const [showPassword, setShowPassword] = useState(false)

    // セッション選択用ステート
    const [showSessionModal, setShowSessionModal] = useState(false)
    const [activeSessions, setActiveSessions] = useState<TrainingSession[]>([])
    const [isLoadingSessions, setIsLoadingSessions] = useState(false)

    // 管理画面選択モーダル用ステート
    const [showAdminActionModal, setShowAdminActionModal] = useState(false)

    // トップ画面の招待QRモーダル用ステート
    const [showInviteQrModal, setShowInviteQrModal] = useState(false)
    const [copySuccess, setCopySuccess] = useState(false)

    // 初回・3日ぶりアクセス時の操作ガイド案内モーダル用ステート
    const GUIDE_PROMPT_STORAGE_KEY = 'disaster_guide_prompt_last_seen_ms'
    const GUIDE_PROMPT_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000 // 3日
    const [showGuidePromptModal, setShowGuidePromptModal] = useState(false)

    const markGuidePromptSeen = () => {
        try {
            localStorage.setItem(GUIDE_PROMPT_STORAGE_KEY, String(Date.now()))
        } catch {
            // localStorage が使えない環境でもエラーにしない
        }
    }

    const handleCloseGuidePrompt = () => {
        markGuidePromptSeen()
        setShowGuidePromptModal(false)
    }

    const handleOpenGuideFromPrompt = () => {
        markGuidePromptSeen()
        setShowGuidePromptModal(false)
        navigate('/guide')
    }

    const handleAdminClick = () => {
        setPasswordInput('')
        setPasswordError(false)
        setShowPassword(false)
        setShowPasswordModal(true)
    }

    const handleTrainingStartClick = async () => {
        setIsLoadingSessions(true)
        setShowSessionModal(true)
        try {
            const sessions = await fetchActiveSessions()
            setActiveSessions(sessions)
        } catch (e) {
            console.error(e)
            alert('セッション一覧の取得に失敗しました。')
        } finally {
            setIsLoadingSessions(false)
        }
    }

    React.useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const hasSelectSession = params.get('select_session') === '1'
        const hasShowQr = params.get('show_qr') === '1'
        if (hasSelectSession) {
            handleTrainingStartClick()
        }
        if (hasShowQr) {
            setShowInviteQrModal(true)
        }
        // URLパラメータによる直接起動でない場合、初回または3日ぶりアクセス時に操作ガイドを案内
        if (!hasSelectSession && !hasShowQr) {
            try {
                const raw = localStorage.getItem(GUIDE_PROMPT_STORAGE_KEY)
                const lastSeenMs = raw ? Number(raw) : NaN
                if (!raw || Number.isNaN(lastSeenMs) || Date.now() - lastSeenMs >= GUIDE_PROMPT_INTERVAL_MS) {
                    setShowGuidePromptModal(true)
                }
            } catch {
                // localStorage 不可時は表示スキップ
            }
        }
    }, [])

    const handleSelectSession = (sessionId: string) => {
        // 本番セッションを選択した時は体験モードを自動強制解除
        setIsExperienceMode(false)
        setActiveSession(sessionId)
        setShowSessionModal(false)
        navigate('/role-select')
    }

    const handlePasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (passwordInput === 'komonji') {
            sessionStorage.setItem('admin_authenticated', 'true')
            setShowPasswordModal(false)
            // パスワード成功後、管理メニューモーダルを表示
            setIsLoadingSessions(true)
            navigate('/admin')
            try {
                const sessions = await fetchActiveSessions()
                setActiveSessions(sessions)
            } catch (e) {
                console.error(e)
                alert('セッション一覧の取得に失敗しました。')
            } finally {
                setIsLoadingSessions(false)
            }
        } else {
            setPasswordError(true)
            setPasswordInput('')
        }
    }

    const handleModalClose = () => {
        setShowPasswordModal(false)
        setPasswordInput('')
        setPasswordError(false)
    }

    return (
        <div className="launcher-page" data-tour="launcher-root">
            {/* 初回・3日ぶりアクセス時の操作ガイド案内（小型端末でも確実に収まり、背景のトップ画面も見えるコンパクト設計） */}
            {showGuidePromptModal && createPortal(
                <div
                    onClick={handleCloseGuidePrompt}
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: '100dvh',
                        backgroundColor: 'rgba(15, 23, 42, 0.28)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '1rem',
                        boxSizing: 'border-box',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '360px',
                            maxHeight: '85dvh',
                            overflowY: 'auto',
                            backgroundColor: '#ffffff',
                            color: '#0f172a',
                            borderRadius: '18px',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.24)',
                            padding: '1.15rem 1.2rem 1.15rem',
                            position: 'relative',
                            boxSizing: 'border-box',
                        }}
                    >
                        {/* 右上の閉じるボタン */}
                        <button
                            type="button"
                            onClick={handleCloseGuidePrompt}
                            aria-label="閉じる"
                            style={{
                                position: 'absolute',
                                top: '0.75rem',
                                right: '0.75rem',
                                width: '30px',
                                height: '30px',
                                borderRadius: '50%',
                                border: 'none',
                                backgroundColor: '#f1f5f9',
                                color: '#475569',
                                fontSize: '1.05rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                lineHeight: 1,
                            }}
                        >
                            ×
                        </button>

                        {/* タイトル行 */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem', paddingRight: '2rem' }}>
                            <div
                                style={{
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '10px',
                                    backgroundColor: '#eff6ff',
                                    color: '#2563eb',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                                    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                                </svg>
                            </div>
                            <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', textAlign: 'left' }}>
                                はじめて・お久しぶりの方へ
                            </h2>
                        </div>

                        <p style={{ margin: '0 0 0.9rem', fontSize: '0.84rem', color: '#1e293b', lineHeight: 1.5, textAlign: 'left' }}>
                            訓練前に簡単な操作ガイドを確認できます（QR読取・タイマーの見方など）。
                        </p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <button
                                type="button"
                                onClick={handleOpenGuideFromPrompt}
                                style={{
                                    width: '100%',
                                    padding: '0.8rem 1rem',
                                    fontSize: '0.95rem',
                                    fontWeight: 700,
                                    borderRadius: '11px',
                                    border: 'none',
                                    background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                                    color: '#ffffff',
                                    boxShadow: '0 4px 12px rgba(37, 99, 235, 0.28)',
                                    cursor: 'pointer',
                                }}
                            >
                                📖 操作ガイドを見る
                            </button>
                            <button
                                type="button"
                                onClick={handleCloseGuidePrompt}
                                style={{
                                    width: '100%',
                                    padding: '0.7rem 1rem',
                                    fontSize: '0.86rem',
                                    fontWeight: 700,
                                    borderRadius: '11px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#f1f5f9',
                                    color: '#334155',
                                    cursor: 'pointer',
                                }}
                            >
                                このままトップ画面を使う
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* パスワードモーダル */}
            {showPasswordModal && (
                <div className="launcher-modal-overlay" onClick={handleModalClose}>
                    <div
                        className="launcher-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="launcher-modal__icon">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                                <rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                        </div>
                        <h2 className="launcher-modal__title">管理者認証</h2>
                        <p className="launcher-modal__subtitle">
                            パスワードを入力してください<br/>
                            <span style={{ fontSize: '0.8rem', color: 'var(--gray-500)' }}>ヒント:このアプリを作った病院の名前</span>
                        </p>
                        <form onSubmit={handlePasswordSubmit} className="launcher-modal__form">
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={passwordInput}
                                    onChange={(e) => {
                                        setPasswordInput(e.target.value)
                                        setPasswordError(false)
                                    }}
                                    placeholder="パスワード"
                                    className={`launcher-modal__input ${passwordError ? 'launcher-modal__input--error' : ''}`}
                                    autoFocus
                                    style={{ width: '100%' }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--gray-500)', cursor: 'pointer', padding: '0.2rem' }}
                                >
                                    {showPassword ? (
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                                    ) : (
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                    )}
                                </button>
                            </div>
                            {passwordError && (
                                <p className="launcher-modal__error" style={{ marginTop: '0.5rem' }}>パスワードが正しくありません</p>
                            )}
                            <button
                                type="submit"
                                className="launcher-modal__btn launcher-modal__btn--primary"
                                disabled={!passwordInput}
                            >
                                管理画面へ進む
                            </button>
                            <button
                                type="button"
                                className="launcher-modal__btn launcher-modal__btn--secondary"
                                onClick={handleModalClose}
                            >
                                キャンセル
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* セッション選択モーダル */}
            {showSessionModal && (
                <div className="launcher-modal-overlay" onClick={() => setShowSessionModal(false)}>
                    <div className="launcher-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                        <h2 className="launcher-modal__title">訓練セッション選択</h2>
                        <p className="launcher-modal__subtitle" style={{marginBottom: '1rem'}}>参加するセッションを選んでください</p>
                        
                        {isLoadingSessions ? (
                            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--gray-500)' }}>読み込み中...</div>
                        ) : activeSessions.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--status-red)' }}>
                                現在アクティブなセッションはありません。<br/>管理画面から新しく開始してください。
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto', marginBottom: '1.5rem' }}>
                                {activeSessions.map(session => (
                                    <button 
                                        key={session.id} 
                                        onClick={() => handleSelectSession(session.id)}
                                        className="button button--secondary"
                                        style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', width: '100%' }}
                                    >
                                        <span style={{ fontWeight: 'bold' }}>{session.title || '無題のセッション'}</span>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--gray-500)' }}>ID: {session.id}</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        <button
                            type="button"
                            className="launcher-modal__btn launcher-modal__btn--secondary"
                            onClick={() => setShowSessionModal(false)}
                        >
                            キャンセル
                        </button>
                    </div>
                </div>
            )}



            {/* メインコンテンツ */}
            <div className="launcher-content">
                {/* ロゴ・アイコンエリア */}
                <div className="launcher-hero">
                    <div className="launcher-hero__icon-wrapper">
                        {/* グロー背景 */}
                        <div className="launcher-hero__icon-glow" />
                        {/* SVGアイコン（画像フォールバック用） */}
                        <div className="launcher-hero__icon-svg">
                            <svg width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                            </svg>
                        </div>
                        {/* 息子様作成の公式アイコン */}
                        <img
                            src="/icon-512.png"
                            alt="災害訓練 DISASTER LOGIC"
                            className="launcher-hero__icon"
                            onError={(e) => {
                                // 512がない場合は192にフォールバック
                                const target = e.currentTarget
                                if (!target.src.endsWith('/icon-192.png')) {
                                    target.src = '/icon-192.png'
                                }
                            }}
                        />
                    </div>
                    <div className="launcher-hero__text-block">
                        <h1 className="launcher-hero__title">DISASTER LOGIC</h1>
                        <p className="launcher-hero__subtitle">災害医療訓練システム</p>
                    </div>
                </div>

                {/* ボタンエリア */}
                <div className="launcher-buttons">
                    <button
                        className="launcher-btn launcher-btn--training"
                        onClick={handleTrainingStartClick}
                        id="btn-training-start"
                    >
                        <span className="launcher-btn__icon">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                                <path d="M10 8l6 4-6 4V8z" fill="currentColor"/>
                            </svg>
                        </span>
                        <span className="launcher-btn__label">訓練スタート</span>
                        <span className="launcher-btn__arrow">→</span>
                    </button>

                    <button
                        className="launcher-btn launcher-btn--admin"
                        onClick={handleAdminClick}
                        id="btn-admin-access"
                    >
                        <span className="launcher-btn__icon">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                                <rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" strokeWidth="2"/>
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            </svg>
                        </span>
                        <span className="launcher-btn__label">管理画面</span>
                        <span className="launcher-btn__arrow">→</span>
                    </button>

                    {/* サブ機能 3列グリッド */}
                    <div className="launcher-sub-grid">
                        <button
                            type="button"
                            className="launcher-sub-card"
                            onClick={() => setShowInviteQrModal(true)}
                            title="アプリ参加用QRコードを表示"
                        >
                            <span className="launcher-sub-card__icon">📱</span>
                            <span className="launcher-sub-card__label">参加QR</span>
                        </button>

                        <button
                            type="button"
                            className="launcher-sub-card"
                            onClick={() => navigate('/guide')}
                            title="初めての方へ：操作マニュアル"
                        >
                            <span className="launcher-sub-card__icon">📖</span>
                            <span className="launcher-sub-card__label">マニュアル</span>
                        </button>

                        <button
                            type="button"
                            className="launcher-sub-card"
                            onClick={() => navigate('/knowledge')}
                            title="現場で役立つ！外傷・災害Tips＆知識集"
                        >
                            <span className="launcher-sub-card__icon">💡</span>
                            <span className="launcher-sub-card__label">災害Tips</span>
                        </button>
                    </div>
                </div>

                <div style={{ textAlign: 'center', marginTop: '0.25rem' }}>
                    <span className="launcher-version-badge">
                        <span className="launcher-version-badge__dot" />
                        <span>{APP_VERSION}</span>
                        <span className="launcher-version-badge__date">
                            (最終更新: {APP_LAST_UPDATED})
                        </span>
                    </span>
                </div>
            </div>

            {/* トップ画面のアプリ参加QRモーダル（セッションに依存せず、いつ誰が開いても常に同一のアプリトップURLを表示） */}
            {showInviteQrModal && (
                <div
                    className="launcher-modal-overlay"
                    onClick={() => setShowInviteQrModal(false)}
                    style={{ zIndex: 10000 }}
                >
                    <div
                        className="launcher-modal"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '420px', textAlign: 'center', padding: '1.75rem 1.25rem' }}
                    >
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e293b', margin: '0 0 0.5rem' }}>
                            📱 アプリ参加用QRコード
                        </h2>
                        <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0 0 1rem', lineHeight: '1.5' }}>
                            参加者のスマホカメラでスキャンすると、アプリトップ画面を開きます。<br />
                            いつ誰が使用しても同じQRコードでアクセスできます。
                        </p>

                        {/* QRコード画像（規格準拠インラインSVG・セッションを含まないアプリルートURL） */}
                        <div style={{
                            padding: '1rem',
                            backgroundColor: '#ffffff',
                            border: '2px solid #2563eb',
                            borderRadius: '16px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 4px 12px rgba(37,99,235,0.12)',
                            marginBottom: '1rem',
                        }}>
                            <img
                                src={generateInlineQrSvg(
                                    `${window.location.origin}/`,
                                    220
                                )}
                                alt="App Join QR Code"
                                style={{ width: '220px', height: '220px', display: 'block' }}
                            />
                        </div>

                        <div style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1.2rem', wordBreak: 'break-all' }}>
                            URL: <strong style={{ color: '#1e293b' }}>{window.location.origin}/</strong>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                            <button
                                type="button"
                                className="button button--primary"
                                onClick={() => {
                                    const joinUrl = `${window.location.origin}/`
                                    navigator.clipboard.writeText(joinUrl)
                                    setCopySuccess(true)
                                    setTimeout(() => setCopySuccess(false), 2000)
                                }}
                                style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
                            >
                                {copySuccess ? '✓ URLコピー完了' : 'トップURLをコピー'}
                            </button>
                            <button
                                type="button"
                                className="button button--secondary"
                                onClick={() => setShowInviteQrModal(false)}
                                style={{ padding: '0.6rem 1.2rem', fontSize: '0.9rem' }}
                            >
                                閉じる
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default LauncherPage

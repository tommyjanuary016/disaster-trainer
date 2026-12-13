import React, { useState, useEffect, useRef } from 'react'
import { BrowserRouter as Router, useLocation } from 'react-router-dom'
import { TransitionRoutes } from './components/TransitionRoutes'
import { GlobalNavigation } from './components/GlobalNavigation'
import { NotificationProvider } from './components/NotificationProvider'
import { GuideTourProvider } from './components/GuideTourProvider'
import { setActiveSession } from './lib/firestore'
import { setIsExperienceMode } from './hooks/useExperienceMode'
import { trackPageView } from './lib/analytics'
import { APP_VERSION } from './version'
import { soundEngine } from './lib/soundEngine'

// URLのクエリパラメータからセッションIDを検出し、最優先で設定する
const params = new URLSearchParams(window.location.search)
const sessionIdParam = params.get('session_id') || params.get('sid')
if (sessionIdParam) {
    // 参加QRから本番セッションへ参加した時は体験モードを自動強制解除
    setIsExperienceMode(false)
    setActiveSession(sessionIdParam)
    // クエリパラメータを取り除いて /role-select へリダイレクト
    window.location.href = '/role-select'
}

/**
 * アプリのグローバルヘッダー。
 * ダーク・インパクト系デザイン ＋ マルチモーダル音響ミュート切替スイッチ搭載。
 * スマホ画面（320px〜）でも見切れ・重なりが起きない3分割Flexレイアウト。
 */
const Header: React.FC = () => {
    const [isMuted, setIsMuted] = useState<boolean>(() => soundEngine.isMuted())

    const handleToggleSound = () => {
        const nextMuted = soundEngine.toggleMute()
        setIsMuted(nextMuted)
    }

    return (
        <header className="app-header">
            {/* 左側：パルスインジケーター */}
            <div className="app-header__status">
                <span className="app-header__status-dot" />
                <span className="app-header__status-text">LIVE</span>
            </div>

            {/* 中央：タイトル */}
            <div className="app-header__center">
                <span className="app-header__logo-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                    </svg>
                </span>
                <h1 className="app-header__title">DISASTER LOGIC</h1>
            </div>

            {/* 右側：サウンドON/OFFスイッチ ＆ システムバージョン */}
            <div className="app-header__right">
                <button
                    type="button"
                    onClick={handleToggleSound}
                    className={`app-header__sound-btn ${isMuted ? 'app-header__sound-btn--muted' : 'app-header__sound-btn--active'}`}
                    title={isMuted ? 'タップして効果音をONにする' : '効果音ON（タップで消音）'}
                >
                    <span className="app-header__sound-icon">{isMuted ? '🔇' : '🔊'}</span>
                    <span className="app-header__sound-label">{isMuted ? '消音' : '効果音'}</span>
                </button>
                <div className="app-header__version">{APP_VERSION}</div>
            </div>
        </header>
    )
}

const AppLayout: React.FC = () => {
    const location = useLocation()
    const lastTrackedPathRef = useRef<string | null>(null)

    useEffect(() => {
        if (lastTrackedPathRef.current === location.pathname) return
        lastTrackedPathRef.current = location.pathname
        trackPageView(location.pathname)
    }, [location.pathname])

    // 管理画面（/admin）およびQR印刷（/qr-generator）はPC・大型モニターのワイド画面表示に対応する
    const isWideMode = location.pathname.startsWith('/admin') || location.pathname.startsWith('/qr-generator')

    return (
        <div className={`app-container ${isWideMode ? 'app-container--wide' : ''}`}>
            <Header />
            <div className="app-main">
                <TransitionRoutes />
            </div>
            <GlobalNavigation />
        </div>
    )
}

const App: React.FC = () => {
    return (
        <Router>
            <NotificationProvider>
                <GuideTourProvider>
                    <AppLayout />
                </GuideTourProvider>
            </NotificationProvider>
        </Router>
    )
}

export default App


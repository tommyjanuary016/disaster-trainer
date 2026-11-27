import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { getIsExperienceMode, setIsExperienceMode } from '../hooks/useExperienceMode'

export type TourCourseId = 'player' | 'actor' | 'controller'

export interface TourStep {
    path: string
    selector: string
    title: string
    description: string
    badge?: string
    fallbackNote?: string
}

interface TourCourse {
    id: TourCourseId
    name: string
    icon: string
    accentColor: string
    useExperienceMode: boolean
    steps: TourStep[]
}

const TOUR_COURSES: Record<TourCourseId, TourCourse> = {
    player: {
        id: 'player',
        name: '現場スタッフ操作ツアー',
        icon: '🩺',
        accentColor: '#2563eb',
        useExperienceMode: true,
        steps: [
            {
                path: '/role-select',
                selector: '[data-tour="role-grid"]',
                badge: 'STEP 1 / 役割選択',
                title: '担当する役割を選択します',
                description: 'トリアージ担当・診療エリア担当（医師・看護師）・放射線技師・臨床検査技師から自分の役割をタップして訓練に入ります。',
            },
            {
                path: '/training',
                selector: '[data-tour="scanner-tabs"]',
                badge: 'STEP 2 / 読み取り切替',
                title: 'QRスキャンと患者リストの切替',
                description: '基本はカメラで患者QRを読み取ります。カメラが起動しない・暗いなどで読めない時は「患者リストから選択」タブへ切り替えられます。',
            },
            {
                path: '/training',
                selector: '[data-tour="scanner-view"]',
                badge: 'STEP 3 / 患者QRスキャン',
                title: '模擬患者のQRコードを読み取る',
                description: '模擬患者のスマホに表示された「患者QRコード」を枠内に収めると、患者の診察・処置画面へ進みます。',
            },
            {
                path: '/training/patient/1',
                selector: '[data-tour="patient-vitals"]',
                badge: 'STEP 4 / バイタル・所見',
                title: 'バイタルサインと系統的所見を確認',
                description: '診察の拘束時間に合わせてバイタルや所見が表示されます。アプリを待つだけでなく、現場で実際の身体診察・バイタル測定手技を行ってください。',
                fallbackNote: '体験用デモ患者の画面を表示しています。',
            },
            {
                path: '/training/patient/1',
                selector: '[data-tour="patient-actions"]',
                badge: 'STEP 5 / 処置と搬出前再検',
                title: '処置QRスキャンと搬出前の最終確認',
                description: '実物物品をベッドサイドへ持参し、模擬患者が出した処置QRをスキャンします。搬出前には必ずバイタルを再検してください。',
            },
        ],
    },
    actor: {
        id: 'actor',
        name: '模擬患者役（アクター）ツアー',
        icon: '🎭',
        accentColor: '#d97706',
        useExperienceMode: true,
        steps: [
            {
                path: '/training/actor',
                selector: '[data-tour="actor-list"]',
                badge: 'STEP 1 / 担当患者選択',
                title: '割り当てられた患者番号をタップ',
                description: 'スタッフから指示された自分の患者番号（1番、2番…）を選んで、模擬患者用の待機・演技画面を開きます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-qr"]',
                badge: 'STEP 2 / 患者QR提示',
                title: '待機時は「あなたの患者QR」を見せる',
                description: 'トリアージ担当や医師・看護師が来たら、まずこのQRコードを相手のスマホで読み取ってもらいます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-vitals-btn"]',
                badge: 'STEP 3 / バイタル演技',
                title: '脈拍・呼吸アニメーションを提示',
                description: '「脈をみます」「呼吸をみます」と声をかけられたら、専用ボタンで現在の容態に合わせた拍動・呼吸を画面で見せます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-treatment-qr"]',
                badge: 'STEP 4 / 処置・物品QR',
                title: '【重要】現物を視認してからQRを出す',
                description: '医療スタッフが実物の物品（輸液セット等）を持参したことを目で確認してから、このボタンで処置QRを表示してスキャンさせます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-finish-btn"]',
                badge: 'STEP 5 / 目的地到着・終了',
                title: '目的地に到着したら訓練終了を確定',
                description: '病棟・手術室・退場口など案内された目的地に「実際に到着してから」このボタンを押し、行き先を選んで終了します。',
            },
        ],
    },
    controller: {
        id: 'controller',
        name: 'コントローラー（運営）ツアー',
        icon: '🛰️',
        accentColor: '#0f172a',
        useExperienceMode: false,
        steps: [
            {
                path: '/admin',
                selector: '[data-tour="admin-root"]',
                badge: 'STEP 1 / 管理画面',
                title: '管理画面（運営コンソール）',
                description: '運営パスワードでログインすると、セッション作成・リアルタイム監視ダッシュボード・患者マスター編集・CSV/スプレッドシート出力が行えます。',
                fallbackNote: '未ログインの場合はパスワード入力画面が表示されます。',
            },
            {
                path: '/qr-generator',
                selector: '[data-tour="qr-generator-root"]',
                badge: 'STEP 2 / QR一括印刷',
                title: 'QRコード印刷・掲示ツール',
                description: '会場掲示用の参加QRコードや、必要に応じて患者・検査オーダー用QRコードをまとめて印刷・表示できます。',
            },
            {
                path: '/',
                selector: '[data-tour="launcher-root"]',
                badge: 'STEP 3 / トップ画面',
                title: 'トップ画面からいつでもアクセス',
                description: '参加用QRコードの表示、管理画面、操作マニュアル、知識ライブラリへここから素早く移動できます。',
            },
        ],
    },
}

interface GuideTourContextValue {
    isTourActive: boolean
    activeCourseId: TourCourseId | null
    currentStepIndex: number
    startTour: (courseId: TourCourseId) => void
    stopTour: (returnToGuide?: boolean) => void
    nextStep: () => void
    prevStep: () => void
}

const GuideTourContext = createContext<GuideTourContextValue>({
    isTourActive: false,
    activeCourseId: null,
    currentStepIndex: 0,
    startTour: () => {},
    stopTour: () => {},
    nextStep: () => {},
    prevStep: () => {},
})

export const useGuideTour = () => useContext(GuideTourContext)

interface SpotlightRect {
    top: number
    left: number
    width: number
    height: number
}

export const GuideTourProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const navigate = useNavigate()
    const location = useLocation()

    const [activeCourseId, setActiveCourseId] = useState<TourCourseId | null>(null)
    const [currentStepIndex, setCurrentStepIndex] = useState(0)
    const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null)
    const prevExpModeRef = useRef<boolean>(false)

    const activeCourse = activeCourseId ? TOUR_COURSES[activeCourseId] : null
    const currentStep = activeCourse ? activeCourse.steps[currentStepIndex] : null
    const isTourActive = activeCourse !== null

    const stopTour = useCallback((returnToGuide = false) => {
        if (activeCourse?.useExperienceMode) {
            setIsExperienceMode(prevExpModeRef.current)
        }
        setActiveCourseId(null)
        setCurrentStepIndex(0)
        setTargetRect(null)
        if (returnToGuide) {
            navigate('/guide')
        }
    }, [activeCourse, navigate])

    const startTour = useCallback((courseId: TourCourseId) => {
        const course = TOUR_COURSES[courseId]
        if (!course) return
        prevExpModeRef.current = getIsExperienceMode()
        if (course.useExperienceMode) {
            setIsExperienceMode(true)
        }
        setActiveCourseId(courseId)
        setCurrentStepIndex(0)
        setTargetRect(null)
        const firstStep = course.steps[0]
        if (firstStep && location.pathname !== firstStep.path) {
            navigate(firstStep.path)
        }
    }, [location.pathname, navigate])

    const nextStep = useCallback(() => {
        if (!activeCourse) return
        if (currentStepIndex < activeCourse.steps.length - 1) {
            const nextIdx = currentStepIndex + 1
            const next = activeCourse.steps[nextIdx]
            setCurrentStepIndex(nextIdx)
            setTargetRect(null)
            if (location.pathname !== next.path) {
                navigate(next.path)
            }
        } else {
            stopTour(true)
        }
    }, [activeCourse, currentStepIndex, location.pathname, navigate, stopTour])

    const prevStep = useCallback(() => {
        if (!activeCourse || currentStepIndex <= 0) return
        const prevIdx = currentStepIndex - 1
        const prev = activeCourse.steps[prevIdx]
        setCurrentStepIndex(prevIdx)
        setTargetRect(null)
        if (location.pathname !== prev.path) {
            navigate(prev.path)
        }
    }, [activeCourse, currentStepIndex, location.pathname, navigate])

    // 対象DOM要素を検索してスポットライト座標を更新
    useEffect(() => {
        if (!isTourActive || !currentStep) {
            setTargetRect(null)
            return
        }

        let cancelled = false
        let attempts = 0
        const maxAttempts = 25

        const measure = () => {
            if (cancelled) return
            const el = document.querySelector(currentStep.selector) as HTMLElement | null
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                const updateRect = () => {
                    if (cancelled) return
                    const r = el.getBoundingClientRect()
                    if (r.width > 0 && r.height > 0) {
                        const pad = 6
                        setTargetRect({
                            top: Math.max(4, r.top - pad),
                            left: Math.max(4, r.left - pad),
                            width: Math.min(window.innerWidth - 8, r.width + pad * 2),
                            height: Math.min(window.innerHeight - 8, r.height + pad * 2),
                        })
                    }
                }
                setTimeout(updateRect, 260)
                return
            }
            attempts += 1
            if (attempts < maxAttempts) {
                setTimeout(measure, 150)
            } else {
                setTargetRect(null)
            }
        }

        const timer = setTimeout(measure, 120)

        const handleReposition = () => {
            const el = document.querySelector(currentStep.selector) as HTMLElement | null
            if (!el) return
            const r = el.getBoundingClientRect()
            if (r.width > 0 && r.height > 0) {
                const pad = 6
                setTargetRect({
                    top: Math.max(4, r.top - pad),
                    left: Math.max(4, r.left - pad),
                    width: Math.min(window.innerWidth - 8, r.width + pad * 2),
                    height: Math.min(window.innerHeight - 8, r.height + pad * 2),
                })
            }
        }

        window.addEventListener('resize', handleReposition)
        window.addEventListener('scroll', handleReposition, true)

        return () => {
            cancelled = true
            clearTimeout(timer)
            window.removeEventListener('resize', handleReposition)
            window.removeEventListener('scroll', handleReposition, true)
        }
    }, [isTourActive, currentStep, location.pathname])

    // ツールチップの配置計算（対象が上半分なら下、下半分なら上に配置）
    const getTooltipStyle = (): React.CSSProperties => {
        const base: React.CSSProperties = {
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(92vw, 400px)',
            zIndex: 100002,
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '1rem 1.1rem',
            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.45)',
            border: `2px solid ${activeCourse?.accentColor || '#2563eb'}`,
        }

        if (!targetRect) {
            return {
                ...base,
                top: '50%',
                transform: 'translate(-50%, -50%)',
            }
        }

        const centerY = targetRect.top + targetRect.height / 2
        const viewportH = window.innerHeight
        if (centerY < viewportH * 0.5) {
            const topPos = Math.min(viewportH - 250, targetRect.top + targetRect.height + 14)
            return { ...base, top: `${Math.max(16, topPos)}px` }
        } else {
            const bottomPos = Math.min(viewportH - 250, viewportH - targetRect.top + 14)
            return { ...base, bottom: `${Math.max(16, bottomPos)}px` }
        }
    }

    const totalSteps = activeCourse ? activeCourse.steps.length : 0
    const isLastStep = currentStepIndex === totalSteps - 1

    return (
        <GuideTourContext.Provider
            value={{
                isTourActive,
                activeCourseId,
                currentStepIndex,
                startTour,
                stopTour,
                nextStep,
                prevStep,
            }}
        >
            {children}

            {isTourActive && activeCourse && currentStep && (
                <>
                    {/* 暗幕オーバーレイ（ターゲット未検出時は全面暗幕） */}
                    {!targetRect && (
                        <div
                            style={{
                                position: 'fixed',
                                inset: 0,
                                backgroundColor: 'rgba(15, 23, 42, 0.72)',
                                zIndex: 100000,
                            }}
                        />
                    )}

                    {/* スポットライト切り抜き枠 */}
                    {targetRect && (
                        <div
                            style={{
                                position: 'fixed',
                                top: `${targetRect.top}px`,
                                left: `${targetRect.left}px`,
                                width: `${targetRect.width}px`,
                                height: `${targetRect.height}px`,
                                borderRadius: '12px',
                                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.72)',
                                border: `3px solid ${activeCourse.accentColor}`,
                                zIndex: 100001,
                                pointerEvents: 'none',
                                transition: 'all 0.25s ease',
                            }}
                        />
                    )}

                    {/* 解説ツールチップカード */}
                    <div style={getTooltipStyle()} role="dialog" aria-modal="true">
                        {/* ヘッダー行 */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span style={{
                                    backgroundColor: activeCourse.accentColor,
                                    color: '#ffffff',
                                    fontSize: '0.7rem',
                                    fontWeight: 800,
                                    padding: '0.2rem 0.55rem',
                                    borderRadius: '9999px',
                                }}>
                                    {activeCourse.icon} {currentStep.badge || `${currentStepIndex + 1} / ${totalSteps}`}
                                </span>
                                <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>
                                    {currentStepIndex + 1} / {totalSteps}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => stopTour(true)}
                                style={{
                                    background: '#f1f5f9',
                                    border: 'none',
                                    borderRadius: '9999px',
                                    width: '28px',
                                    height: '28px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#475569',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    fontSize: '0.85rem',
                                }}
                                aria-label="ツアーを終了"
                            >
                                ✕
                            </button>
                        </div>

                        {/* タイトル・本文 */}
                        <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
                            {currentStep.title}
                        </h3>
                        <p style={{ margin: '0 0 0.65rem', fontSize: '0.84rem', color: '#334155', lineHeight: 1.6 }}>
                            {currentStep.description}
                        </p>

                        {currentStep.fallbackNote && (
                            <div style={{
                                fontSize: '0.74rem',
                                color: '#475569',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px',
                                padding: '0.4rem 0.6rem',
                                marginBottom: '0.65rem',
                            }}>
                                ℹ️ {currentStep.fallbackNote}
                            </div>
                        )}

                        {/* 進捗ドット */}
                        <div style={{ display: 'flex', gap: '4px', marginBottom: '0.75rem' }}>
                            {activeCourse.steps.map((_, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        flex: 1,
                                        height: '4px',
                                        borderRadius: '9999px',
                                        backgroundColor: idx <= currentStepIndex ? activeCourse.accentColor : '#e2e8f0',
                                        transition: 'background-color 0.2s ease',
                                    }}
                                />
                            ))}
                        </div>

                        {/* ナビゲーションボタン */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                            <button
                                type="button"
                                onClick={prevStep}
                                disabled={currentStepIndex === 0}
                                style={{
                                    padding: '0.5rem 0.85rem',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: currentStepIndex === 0 ? '#94a3b8' : '#334155',
                                    fontSize: '0.82rem',
                                    fontWeight: 700,
                                    cursor: currentStepIndex === 0 ? 'not-allowed' : 'pointer',
                                }}
                            >
                                ← 戻る
                            </button>

                            <button
                                type="button"
                                onClick={() => stopTour(true)}
                                style={{
                                    padding: '0.5rem 0.6rem',
                                    border: 'none',
                                    background: 'none',
                                    color: '#64748b',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                マニュアルへ戻る
                            </button>

                            <button
                                type="button"
                                onClick={nextStep}
                                style={{
                                    padding: '0.55rem 1.05rem',
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: activeCourse.accentColor,
                                    color: '#ffffff',
                                    fontSize: '0.84rem',
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 6px rgba(15,23,42,0.2)',
                                }}
                            >
                                {isLastStep ? '完了 ✓' : '次へ →'}
                            </button>
                        </div>
                    </div>
                </>
            )}
        </GuideTourContext.Provider>
    )
}

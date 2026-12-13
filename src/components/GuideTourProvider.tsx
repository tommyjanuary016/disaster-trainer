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
    warningTip?: string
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
                badge: 'STEP 1 / 役割・担当エリア選択',
                title: '担当する役割とエリアを選択します',
                description: 'トリアージ担当・診療エリア担当（医師・看護師）・放射線技師・臨床検査技師から自分の役割をタップします。診療エリア担当は「赤・黄・緑・フリー」の担当エリアも選択でき、全画面上部のバッジから1タップで切替可能です。',
                warningTip: '【最重要ルール】情報共有はアプリではなく、紙カルテへの記載や現場での口頭伝達・本部報告で行ってください。',
            },
            {
                path: '/training',
                selector: '[data-tour="scanner-tabs"]',
                badge: 'STEP 2 / 読み取り切替',
                title: 'QRスキャンと患者リストの切替',
                description: '基本はカメラで緑枠の患者QRを読み取ります。カメラが起動しない・暗い等で読めない時は「患者リストから選択（ID・イニシャル表示）」から該当患者を選べます。',
                warningTip: '画面が固まった・タイマーが進まない時は、まずブラウザの「再読み込み（リロード）」で復帰できます（データは消えません）。',
            },
            {
                path: '/training',
                selector: '[data-tour="scanner-view"]',
                badge: 'STEP 3 / 🟢 緑の患者QRスキャン',
                title: '緑枠の「患者QR」を読み取る',
                description: '模擬患者のスマホに表示された緑枠の「🟢 患者QR」をスキャンすると診察・処置画面が開きます。スキャナー枠も緑色で連動し、誤って青い処置QRを読んだ場合は画面内に案内が表示されます。',
                warningTip: '血圧計・パルスオキシメーター・処置資材などの物品は、病院内から実物を探してベッドサイドへ持参してください。',
            },
            {
                path: '/training/patient/1',
                selector: '[data-tour="patient-vitals"]',
                badge: 'STEP 4 / バイタル・所見・搬出前再検',
                title: 'バイタル確認・系統的診察と「搬出前再検」',
                description: '診療エリアバイタル測定は即時反映、系統的身体診察（約1分間）で頭部〜四肢・FAST・AMPLEが順次開示されます。病棟・手術室等への搬出直前にも、必ずここで最新バイタルを再確認してください。',
                warningTip: '【超重要】手技は手を抜かず現場で実施し、搬出前には必ずバイタル再検を行ってください（未再検・移動中急変は振り返りで集計されます）。',
                fallbackNote: '体験用デモ患者の画面を表示しています。',
            },
            {
                path: '/training/patient/1',
                selector: '[data-tour="patient-actions"]',
                badge: 'STEP 5 / 処置開始・同時診療',
                title: '処置を実施する（複数人での同時診療OK）',
                description: '「処置を実施する」から処置スキャン画面へ進みます。診療エリアでは1人の患者に複数の医師・看護師が同時並行で異なる診察・処置を行えます。',
                warningTip: '通常処置のタイマー作動中は、完了するまで患者のそばを離れず実際の手技を続けてください。',
            },
            {
                path: '/training/treatment-scan/1',
                selector: '[data-tour="treatment-scanner-view"]',
                badge: 'STEP 6 / 🔵 青の処置QRスキャン',
                title: '実物持参後に青枠の「処置QR」をスキャン',
                description: '実物を模擬患者に見せ、提示された「🔵 青色の処置QR」を読み取って処置を開始します。大量補液（5分完了）と緊急輸血（依頼→検査科承認・出庫→到着10分＋投与5分）は画面ロックなしで並行進行します。',
                warningTip: '模擬患者は「実物物品を持参したこと」を目で確認（現物視認）してから処置QRを提示します。必ず実物を手配してください。',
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
                description: '運営スタッフから指示された自分の患者番号（1番、2番…）を選んで、模擬患者用の待機・演技画面を開きます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-qr"]',
                badge: 'STEP 2 / 搬入開始・🟢 緑の患者QR',
                title: '病院到着後に「緑の患者QR」を提示',
                description: '病院入口に着いたら（アシストON時は）「🏥 病院に到着した（搬入開始）」を押し、医療スタッフが来たらこの緑枠の「🟢 患者QR」を読み取ってもらいます（押し忘れても初回スキャンで自動記録されます）。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-acting-btn"]',
                badge: 'STEP 3 / 専用画面・状況別アラート',
                title: '演技指示と状況別ヒント（3種）が自動表示！',
                description: 'このオレンジ色のボタンを押すと「模擬患者専用画面（第2階層）」が開き、目・声・動き・痛がり方や今の容態が確認できます。待ち時間・搬出前バイタル声かけ・到着ボタン押し忘れの状況別アラートも自動で届きます。',
                warningTip: '提示用画面（第1階層）と本人専用画面（第2階層）に分かれています。専用画面は医療スタッフに見せないでください。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-vitals-btn"]',
                badge: 'STEP 4 / バイタル演技',
                title: '脈拍・呼吸アニメーションを提示',
                description: '「脈をみます」「呼吸をみます」と声をかけられたら、専用ボタンで現在の容態に合わせた拍動・呼吸アニメーションを相手に見せます。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-treatment-qr"]',
                badge: 'STEP 5 / 🔵 青の処置・物品QR',
                title: '現物を視認してから「青の処置QR」を出す',
                description: '医療スタッフから処置や物品を求められたら、この青いボタンから該当項目（診療エリアバイタル測定・各種処置など）を選び、青枠の大画面QRを相手のスマホでスキャンさせます。',
                warningTip: '【必須ルール】医療スタッフが病院内から実物物品を持参したことを「目で確認（現物視認）」してからQRを出してください。',
            },
            {
                path: '/training/actor/1',
                selector: '[data-tour="actor-finish-btn"]',
                badge: 'STEP 6 / 目的地到着・終了',
                title: '目的地に到着したら訓練終了を確定',
                description: '病棟・手術室・退場口など案内された目的地に「実際に到着してから」この緑のボタンを押し、行き先を選んで終了します。',
                warningTip: '目的地に到着するまでの間も悪化は進行します。到着を確定することでバイタルが安全に固定され、訓練終了となります。',
            },
        ],
    },
    controller: {
        id: 'controller',
        name: 'コントローラー（運営）ツアー',
        icon: '🛰️',
        accentColor: '#0f172a',
        useExperienceMode: true,
        steps: [
            {
                path: '/admin',
                selector: '[data-tour="admin-home"]',
                badge: 'STEP 1 / 開始準備・過去管理',
                title: 'セッション作成・開始時刻設定・過去ログ管理',
                description: '運営パスワードでログイン後、「新規訓練セッション作成」で訓練名・投入数・比率・拘束時間を設定します。開始時刻の任意設定・後日修正や、画面下部から過去セッションの再現閲覧・整理（削除は上位パスワード認証）も行えます。',
                fallbackNote: 'ツアー専用の閲覧プレビュー（体験用デモデータ）を表示しています。終了すると通常の保護画面に戻ります。',
            },
            {
                path: '/admin',
                selector: '[data-tour="admin-dashboard"]',
                badge: 'STEP 2 / Command Center・終了解析',
                title: 'リアルタイム監視と訓練終了・Genspark解析',
                description: 'Command Center（および一覧表）では各患者のTTD（急変残り時間）・担当エリア履歴・搬出先KPI・急変アラートを監視。右上の「訓練終了」から3択日時指定で確定し、気づきメモ保存やGenspark解析用／スライド構成用コピーができます。',
            },
            {
                path: '/admin',
                selector: '[data-tour="admin-dashboard"]',
                badge: 'STEP 3 / 🚪 入口・出口ビュー',
                title: '模擬患者アシスト切替 ＆ 搬入・搬出の代行',
                description: 'ダッシュボード上部の「🚪 入口・出口」へ切り替えると、模擬患者アシスト（搬入ボタン＆状況アラート）のON/OFF切替や、未搬入患者の搬入代行・対応中患者の搬出確定代行を1タップで行えます。',
            },
            {
                path: '/admin',
                selector: '[data-tour="admin-root"]',
                badge: 'STEP 4 / 患者マスター編集',
                title: 'オリジナル症例・線形悪化・演技指導メモ',
                description: 'オリジナル症例の追加・編集が可能です（変更時は上位パスワード認証）。時間経過による線形悪化（ショック/CPA）や蘇生リカバリー可否、模擬患者画面に最優先表示される「演技指導メモ」を設定できます。',
            },
            {
                path: '/admin',
                selector: '[data-tour="admin-settings"]',
                badge: 'STEP 5 / 設定・Sheets連携',
                title: '拘束時間のリアルタイム変更 ＆ Sheets連携',
                description: '設定タブでは実施中セッションの身体診察・治療処置のデフォルト拘束時間（分）をリアルタイムに変更できるほか、Googleスプレッドシート（GAS Webhook）へのワンクリック送信設定を行えます。',
            },
            {
                path: '/qr-generator',
                selector: '[data-tour="qr-generator-root"]',
                badge: 'STEP 6 / QR印刷・掲示',
                title: 'QRコード印刷・会場掲示ツール',
                description: '会場スクリーン投影用・印刷掲示用の参加QRコードや、必要に応じて緑枠の患者QR・青枠の処置QRをまとめて出力できます。',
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

    // 対象DOM要素を検索してスポットライト座標を更新（見切れ防止補正付き）
    useEffect(() => {
        if (!isTourActive || !currentStep) {
            setTargetRect(null)
            return
        }

        let cancelled = false
        let attempts = 0
        const maxAttempts = 25

        const computeRect = (el: HTMLElement): SpotlightRect | null => {
            const r = el.getBoundingClientRect()
            if (r.width <= 0 || r.height <= 0) return null
            const pad = 6
            const top = Math.max(6, r.top - pad)
            const left = Math.max(6, r.left - pad)
            const maxBottom = window.innerHeight - 6
            const bottom = Math.min(maxBottom, r.bottom + pad)
            const width = Math.min(window.innerWidth - 12, r.width + pad * 2)
            const height = Math.max(24, bottom - top)
            return { top, left, width, height }
        }

        const measure = () => {
            if (cancelled) return
            const el = document.querySelector(currentStep.selector) as HTMLElement | null
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                setTimeout(() => {
                    if (cancelled) return
                    const r = el.getBoundingClientRect()
                    // ボトムナビ等で下端が見切れる場合は追加スクロール
                    const safeBottom = window.innerHeight - 96
                    if (r.bottom > safeBottom) {
                        window.scrollBy({ top: r.bottom - safeBottom + 16, behavior: 'smooth' })
                    }
                    setTimeout(() => {
                        if (cancelled) return
                        setTargetRect(computeRect(el))
                    }, 220)
                }, 260)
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
            setTargetRect(computeRect(el))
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

    // ツールチップの配置計算（対象要素と絶対に重ならない広い側へ配置）
    const getTooltipStyle = (): React.CSSProperties => {
        const base: React.CSSProperties = {
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(92vw, 400px)',
            maxHeight: '72vh',
            overflowY: 'auto',
            zIndex: 100002,
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '0.95rem 1.05rem',
            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.48)',
            border: `2px solid ${activeCourse?.accentColor || '#2563eb'}`,
        }

        if (!targetRect) {
            return {
                ...base,
                top: '50%',
                transform: 'translate(-50%, -50%)',
            }
        }

        const viewportH = window.innerHeight
        const spaceAbove = targetRect.top
        const spaceBelow = viewportH - (targetRect.top + targetRect.height)

        // 要素が画面の大部分を占める場合は下部固定
        if (targetRect.height > viewportH * 0.65) {
            return { ...base, bottom: '18px' }
        }

        if (spaceBelow >= spaceAbove && spaceBelow >= 210) {
            const topPos = Math.min(viewportH - 220, targetRect.top + targetRect.height + 12)
            return { ...base, top: `${Math.max(14, topPos)}px` }
        } else if (spaceAbove >= 210) {
            const bottomPos = Math.min(viewportH - 220, viewportH - targetRect.top + 12)
            return { ...base, bottom: `${Math.max(14, bottomPos)}px` }
        } else {
            return { ...base, top: '14px' }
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
                    {/* ツアー中の背景誤操作防止ガード（閲覧専用ロック） */}
                    <div
                        style={{
                            position: 'fixed',
                            inset: 0,
                            zIndex: 99999,
                            backgroundColor: 'transparent',
                        }}
                    />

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
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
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
                        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
                            {currentStep.title}
                        </h3>
                        <p style={{ margin: '0 0 0.6rem', fontSize: '0.83rem', color: '#334155', lineHeight: 1.6 }}>
                            {currentStep.description}
                        </p>

                        {/* 現場の最重要ルール・注意点ボックス */}
                        {currentStep.warningTip && (
                            <div style={{
                                fontSize: '0.77rem',
                                color: '#92400e',
                                backgroundColor: '#fffbeb',
                                border: '1.5px solid #f59e0b',
                                borderRadius: '8px',
                                padding: '0.5rem 0.65rem',
                                marginBottom: '0.6rem',
                                lineHeight: 1.5,
                                fontWeight: 700,
                            }}>
                                ⚠️ {currentStep.warningTip}
                            </div>
                        )}

                        {currentStep.fallbackNote && (
                            <div style={{
                                fontSize: '0.73rem',
                                color: '#475569',
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px',
                                padding: '0.4rem 0.6rem',
                                marginBottom: '0.6rem',
                            }}>
                                ℹ️ {currentStep.fallbackNote}
                            </div>
                        )}

                        {/* 進捗バー */}
                        <div style={{ display: 'flex', gap: '4px', marginBottom: '0.7rem' }}>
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

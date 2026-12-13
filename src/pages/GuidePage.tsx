import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { APP_VERSION } from '../version'
import { useGuideTour, TourCourseId } from '../components/GuideTourProvider'
import { setIsExperienceMode } from '../hooks/useExperienceMode'

type TabType = 'player' | 'actor' | 'controller'

/** 折りたたみ可能な詳細セクションコンポーネント */
const AccordionCard: React.FC<{
    stepNum?: string
    badgeColor?: string
    icon: string
    title: string
    summary: string
    defaultOpen?: boolean
    accentBorder?: string
    children: React.ReactNode
}> = ({ stepNum, badgeColor = '#2563eb', icon, title, summary, defaultOpen = false, accentBorder = '#e2e8f0', children }) => {
    const [isOpen, setIsOpen] = useState(defaultOpen)
    return (
        <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: `1.5px solid ${accentBorder}`,
            boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
            overflow: 'hidden',
        }}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.7rem',
                    padding: '0.95rem 1rem',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                }}
            >
                <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: badgeColor,
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: stepNum ? '0.88rem' : '1.15rem',
                    fontWeight: 800,
                    flexShrink: 0,
                }}>
                    {stepNum || icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                        {stepNum ? `${icon} ${title}` : title}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem', lineHeight: 1.4 }}>
                        {summary}
                    </div>
                </div>
                <span style={{
                    color: '#94a3b8',
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                    flexShrink: 0,
                }}>
                    ▼
                </span>
            </button>
            {isOpen && (
                <div style={{
                    padding: '0 1rem 1rem',
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: '0.85rem',
                    fontSize: '0.84rem',
                    color: '#334155',
                    lineHeight: 1.65,
                }}>
                    {children}
                </div>
            )}
        </div>
    )
}

/** 視覚的なフロー図コンポーネント */
const VisualFlowBar: React.FC<{
    steps: { icon: string; label: string; sub: string }[]
    accent: string
    bg: string
}> = ({ steps, accent, bg }) => (
    <div style={{
        backgroundColor: bg,
        borderRadius: '12px',
        padding: '0.85rem 0.65rem',
        border: `1px solid ${accent}33`,
    }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: accent, marginBottom: '0.55rem', textAlign: 'center', letterSpacing: '0.03em' }}>
            全体の操作フロー
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.2rem' }}>
            {steps.map((s, i) => (
                <React.Fragment key={i}>
                    <div style={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
                        <div style={{
                            width: '36px',
                            height: '36px',
                            margin: '0 auto 0.25rem',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            border: `2px solid ${accent}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.05rem',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
                        }}>
                            {s.icon}
                        </div>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                            {s.label}
                        </div>
                        <div style={{ fontSize: '0.64rem', color: '#64748b', marginTop: '0.1rem', lineHeight: 1.2 }}>
                            {s.sub}
                        </div>
                    </div>
                    {i < steps.length - 1 && (
                        <div style={{ color: accent, fontWeight: 900, fontSize: '0.85rem', flexShrink: 0, paddingBottom: '1.2rem' }}>
                            →
                        </div>
                    )}
                </React.Fragment>
            ))}
        </div>
    </div>
)

/** 実画面スポットライトツアー起動バナー */
const TourLaunchBanner: React.FC<{
    courseId: TourCourseId
    title: string
    subtitle: string
    stepsCount: number
    gradient: string
    onStart: (id: TourCourseId) => void
}> = ({ courseId, title, subtitle, stepsCount, gradient, onStart }) => (
    <div style={{
        background: gradient,
        borderRadius: '14px',
        padding: '0.95rem 1rem',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        boxShadow: '0 6px 16px rgba(15,23,42,0.16)',
    }}>
        <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'inline-block', fontSize: '0.68rem', fontWeight: 800, backgroundColor: 'rgba(255,255,255,0.22)', padding: '0.15rem 0.5rem', borderRadius: '9999px', marginBottom: '0.3rem' }}>
                ✨ 1分でわかる画面ツアー（全{stepsCount}ステップ）
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, lineHeight: 1.3 }}>
                {title}
            </div>
            <div style={{ fontSize: '0.75rem', opacity: 0.92, marginTop: '0.2rem', lineHeight: 1.4 }}>
                {subtitle}
            </div>
        </div>
        <button
            type="button"
            onClick={() => onStart(courseId)}
            style={{
                backgroundColor: '#ffffff',
                color: '#0f172a',
                border: 'none',
                borderRadius: '10px',
                padding: '0.65rem 0.9rem',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                flexShrink: 0,
            }}
        >
            スタート ▶
        </button>
    </div>
)

export const GuidePage: React.FC = () => {
    const navigate = useNavigate()
    const { startTour } = useGuideTour()
    const [activeTab, setActiveTab] = useState<TabType>('player')

    // 操作ガイド画面を開いた時は、意図せず残っていた体験モードを自動強制解除する
    useEffect(() => {
        setIsExperienceMode(false)
    }, [])

    return (
        <div className="page guide-page" style={{ paddingBottom: '5rem', backgroundColor: '#f8fafc', minHeight: '100vh' }}>
            {/* ヘッダー */}
            <header style={{
                position: 'sticky',
                top: 0,
                zIndex: 40,
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #e2e8f0',
                padding: '0.75rem 1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}>
                <button
                    onClick={() => navigate('/')}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        background: 'none',
                        border: 'none',
                        color: '#2563eb',
                        fontSize: '0.9rem',
                        fontWeight: '700',
                        cursor: 'pointer',
                        padding: '0.3rem 0.5rem'
                    }}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6" />
                    </svg>
                    トップへ戻る
                </button>
                <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 'bold' }}>
                        対応Ver:
                    </span>
                    <span style={{
                        marginLeft: '0.3rem',
                        fontSize: '0.75rem',
                        backgroundColor: '#dbeafe',
                        color: '#1e40af',
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        fontWeight: '800'
                    }}>
                        {APP_VERSION}
                    </span>
                </div>
            </header>

            <main style={{ maxWidth: '640px', margin: '0 auto', padding: '1rem' }}>
                {/* タイトルバナー */}
                <div style={{
                    background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #2563eb 100%)',
                    borderRadius: '16px',
                    padding: '1.15rem 1.2rem',
                    color: '#ffffff',
                    marginBottom: '1rem',
                    boxShadow: '0 4px 14px rgba(37,99,235,0.22)'
                }}>
                    <div style={{ display: 'inline-block', backgroundColor: 'rgba(255,255,255,0.18)', padding: '0.2rem 0.6rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: 'bold', marginBottom: '0.45rem' }}>
                        DISASTER LOGIC 公式操作マニュアル
                    </div>
                    <h1 style={{ fontSize: '1.3rem', fontWeight: '800', margin: '0 0 0.35rem', lineHeight: '1.3' }}>
                        役割別ビジュアル操作ガイド
                    </h1>
                    <p style={{ fontSize: '0.8rem', margin: 0, opacity: 0.92, lineHeight: '1.5' }}>
                        読むだけでなく、実際の画面を見ながら1分で操作を覚えられる画面ツアー付きです。
                    </p>
                </div>

                {/* 3役割切り替えタブ */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '4px',
                    backgroundColor: '#e2e8f0',
                    borderRadius: '12px',
                    padding: '4px',
                    marginBottom: '1rem'
                }}>
                    <button
                        type="button"
                        onClick={() => setActiveTab('player')}
                        style={{
                            padding: '0.6rem 0.3rem',
                            border: 'none',
                            borderRadius: '9px',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            backgroundColor: activeTab === 'player' ? '#ffffff' : 'transparent',
                            color: activeTab === 'player' ? '#1e3a8a' : '#64748b',
                            boxShadow: activeTab === 'player' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
                            transition: 'all 0.15s ease',
                            lineHeight: 1.25,
                        }}
                    >
                        🩺 医療スタッフ<br />
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, opacity: 0.8 }}>現場プレイヤー</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('actor')}
                        style={{
                            padding: '0.6rem 0.3rem',
                            border: 'none',
                            borderRadius: '9px',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            backgroundColor: activeTab === 'actor' ? '#fffbeb' : 'transparent',
                            color: activeTab === 'actor' ? '#b45309' : '#64748b',
                            boxShadow: activeTab === 'actor' ? '0 2px 5px rgba(0,0,0,0.08)' : 'none',
                            transition: 'all 0.15s ease',
                            lineHeight: 1.25,
                        }}
                    >
                        🎭 模擬患者役<br />
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, opacity: 0.8 }}>アクター</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('controller')}
                        style={{
                            padding: '0.6rem 0.3rem',
                            border: 'none',
                            borderRadius: '9px',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            backgroundColor: activeTab === 'controller' ? '#0f172a' : 'transparent',
                            color: activeTab === 'controller' ? '#ffffff' : '#64748b',
                            boxShadow: activeTab === 'controller' ? '0 2px 5px rgba(0,0,0,0.12)' : 'none',
                            transition: 'all 0.15s ease',
                            lineHeight: 1.25,
                        }}
                    >
                        🛰️ 運営チーム<br />
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, opacity: 0.8 }}>コントローラー</span>
                    </button>
                </div>

                {/* ========================================================
                    タブ 1: プレイヤー向け（現場医療スタッフ用）
                   ======================================================== */}
                {activeTab === 'player' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                        {/* 実画面スポットライトツアー起動 */}
                        <TourLaunchBanner
                            courseId="player"
                            title="現場スタッフ画面をツアーで体験"
                            subtitle="役割・エリア選択 ➜ 緑/青QRスキャン ➜ 診察・処置・搬出前再検を実画面で案内"
                            stepsCount={6}
                            gradient="linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)"
                            onStart={startTour}
                        />

                        {/* 全体の視覚フロー */}
                        <VisualFlowBar
                            accent="#2563eb"
                            bg="#eff6ff"
                            steps={[
                                { icon: '📷', label: '参加QR', sub: '役割選択' },
                                { icon: '📱', label: '患者スキャン', sub: '診察開始' },
                                { icon: '🩺', label: '実物で処置', sub: '処置QR読取' },
                                { icon: '💓', label: '搬出前再検', sub: '送り出し' },
                            ]}
                        />

                        {/* 最重要ルール（アイコン付き要約＋折りたたみ詳細） */}
                        <AccordionCard
                            icon="⚠️"
                            badgeColor="#f59e0b"
                            accentBorder="#f59e0b"
                            title="本訓練の【最重要ルール】8か条"
                            summary="紙カルテ共有・搬出前バイタル再検・複数人同時診療・処置中ベッドサイド残留・実物持参"
                            defaultOpen={true}
                        >
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', marginBottom: '0.75rem' }}>
                                {[
                                    { icon: '📝', text: '情報共有は紙カルテ・口頭で' },
                                    { icon: '💓', text: '搬出前は必ずバイタル再検' },
                                    { icon: '🩺', text: '診察・測定手技は手を抜かない' },
                                    { icon: '👥', text: '診療エリアは複数人で同時診療OK' },
                                    { icon: '🚨', text: '処置中は患者のそばを離れない' },
                                    { icon: '🎒', text: '物品・機材は院内から実物持参' },
                                    { icon: '👀', text: '模擬患者は現物視認後にQR提示' },
                                    { icon: '🔄', text: '不調時はまず画面リロード' },
                                ].map((rule, idx) => (
                                    <div key={idx} style={{
                                        backgroundColor: '#fffbeb',
                                        border: '1px solid #fde68a',
                                        borderRadius: '8px',
                                        padding: '0.45rem 0.55rem',
                                        fontSize: '0.75rem',
                                        fontWeight: 700,
                                        color: '#92400e',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                    }}>
                                        <span>{rule.icon}</span>
                                        <span>{rule.text}</span>
                                    </div>
                                ))}
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.82rem', color: '#78350f', lineHeight: '1.6' }}>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>すべての情報共有は、紙カルテの記載や現場での現実のやり取りで行う！</strong><br />
                                    アプリは患者状態の進行や時間管理を行うためのツールです。スタッフ間の情報伝達や本部への報告は、アプリ画面ではなく実際のカルテ記載や口頭伝達で行ってください。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>搬出前には必ずバイタルを再検する！</strong><br />
                                    診療エリアから病棟や手術室へ患者を移動・搬送する際は、直前に必ずバイタルを再測定して容態の安定を確認してください。未確認のまま搬出すると移動中に急変する危険があります。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>診察・バイタル測定手技は決して手を抜かない！</strong><br />
                                    トリアージや診療エリアでは診察に伴う拘束時間（数分間）があり、アプリ画面上に所見や結果が少しずつ表示されていきます。画面をただ待つのではなく、実際の身体診察・バイタル測定手技を現場でしっかりと行いながら進めてください。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>診療エリアでは1人の患者に複数名のプレイヤーが同時診療できる！</strong><br />
                                    医師・看護師が2人以上いれば、1人が胸部診察や問診を行っている間に、別のプレイヤーが静脈路確保や酸素投与など<strong>異なる診察・処置を同時並行で実施</strong>できます（同じ治療処置の重複は不可）。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>処置・観察タイマー作動中は患者のそばを離れない！</strong><br />
                                    処置や身体診察を開始したら、タイマーが完了するまでその患者のベッドサイドに留まり、実際の手技・観察を続けてください。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>物品・機材は病院内から実物を探して持参する！</strong><br />
                                    物品へのQRシール貼付はありません。バイタル測定用具や処置資材は、現場から実際にベッドサイドへ手配・持参してください。
                                </li>
                                <li style={{ marginBottom: '0.35rem' }}>
                                    <strong>模擬患者役は「現物を視認」してからQRを画面に出す！</strong><br />
                                    医療スタッフが実物物品を持参したことを確認して初めて、模擬患者役がスマホ画面に処置QRを表示します。
                                </li>
                                <li>
                                    <strong>動かない・おかしいと思ったら、まず「画面再読み込み（リロード）」！</strong><br />
                                    入力データやタイマーは保持されたまま、正常な最新状態に復帰します。
                                </li>
                            </ul>
                        </AccordionCard>

                        {/* 最重要ルール直下：🟢 緑=患者QR / 🔵 青=処置QR 2色早見カード */}
                        <div style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '14px',
                            border: '1.5px solid #cbd5e1',
                            padding: '0.85rem 0.95rem',
                            boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
                        }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.55rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <span>🎨</span>
                                <span>ひと目でわかる！2色のQRコード使い分け</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.55rem' }}>
                                <div style={{
                                    backgroundColor: '#f0fdf4',
                                    border: '2px solid #16a34a',
                                    borderRadius: '10px',
                                    padding: '0.6rem 0.65rem',
                                }}>
                                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#15803d', marginBottom: '0.2rem' }}>
                                        🟢 緑枠：患者QR
                                    </div>
                                    <div style={{ fontSize: '0.73rem', color: '#166534', lineHeight: 1.45 }}>
                                        <strong>いつ使う？</strong><br />
                                        トリアージ・診療エリア・放射線科・検査科で<strong>患者を開くとき</strong>
                                    </div>
                                </div>
                                <div style={{
                                    backgroundColor: '#eff6ff',
                                    border: '2px solid #2563eb',
                                    borderRadius: '10px',
                                    padding: '0.6rem 0.65rem',
                                }}>
                                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#1d4ed8', marginBottom: '0.2rem' }}>
                                        🔵 青枠：処置QR
                                    </div>
                                    <div style={{ fontSize: '0.73rem', color: '#1e40af', lineHeight: 1.45 }}>
                                        <strong>いつ使う？</strong><br />
                                        実物を持参後、<strong>バイタル測定・治療処置を開始するとき</strong>
                                    </div>
                                </div>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.45rem', lineHeight: 1.4 }}>
                                ※スキャナー枠も緑／青で連動します。取り違えた場合は画面内に案内が表示されます。
                            </div>
                        </div>

                        {/* STEP 1: 参加手順 */}
                        <AccordionCard
                            stepNum="1"
                            icon="📲"
                            title="訓練への参加方法（30秒で完了）"
                            summary="会場QRをスキャン ➜ セッション選択 ➜ 役割（＆担当エリア）を選択"
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    会場プロジェクター等の<strong>「参加用QRコード」をスマホの通常カメラでスキャン</strong>してアプリを開きます。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>「訓練開始」</strong>を押し、本日の訓練セッションを選択します。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>あなたの役割</strong>（トリアージ担当、診療エリア担当、模擬患者役、放射線技師、臨床検査技師）を選びます。
                                </li>
                                <li>
                                    <strong>診療エリア担当（医師・看護師）</strong>を選んだ場合は、続けて<strong>担当エリア（赤・黄・緑・フリー）</strong>を選択します。選んだ担当エリアは全画面上部のバッジ（<code>担当: ◯エリア ▾</code>）に常時表示され、応援移動時も<strong>1タップで切替</strong>でき、スキャン時に自動記録されます。
                                </li>
                            </ol>
                            <div style={{ marginTop: '0.75rem', backgroundColor: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: '8px', padding: '0.65rem 0.8rem', fontSize: '0.79rem', color: '#92400e', lineHeight: 1.55 }}>
                                🧪 <strong>ひとりで事前練習したい時は「体験モード」</strong><br />
                                トップ・役割選択・ガイド画面の下部にある<strong>「📱 体験モード」</strong>を押すと、他のスマホや管理画面に一切影響しない<strong>1人用の練習モード</strong>になります。<br />
                                ・体験中は画面下部に黄色い<strong>「🧪 操作体験中」</strong>バナーが表示されます。<br />
                                ・本番へ戻る時はバナー内の<strong>「連動モードに戻す」</strong>を押してください（参加QRからの参加・セッション選択・このガイド画面の表示時にも自動で解除されます）。
                            </div>
                        </AccordionCard>

                        {/* STEP 2: 現場医療スタッフの流れ */}
                        <AccordionCard
                            stepNum="2"
                            icon="🩺"
                            title="職種別の現場フロー（トリアージ・診療・検査）"
                            summary="トリアージ担当・診療エリア（医師/看護師）・放射線/臨床検査科の手順"
                        >
                            {/* トリアージ担当 */}
                            <div style={{ marginBottom: '1rem', paddingBottom: '0.9rem', borderBottom: '1px solid #f1f5f9' }}>
                                <div style={{ fontWeight: 800, color: '#b91c1c', fontSize: '0.92rem', marginBottom: '0.35rem' }}>
                                    🚨 トリアージ担当
                                </div>
                                <div>
                                    1. 模擬患者の<strong>「🟢 緑色の患者QR」</strong>をスキャンします。<br />
                                    2. <strong>「トリアージ診察を開始する（2分）」</strong>を押すと2分間タイマーが始まり、<strong>外見・意識（即時） ➜ トリアージバイタル（30%経過） ➜ 全身観察所見</strong>が段階的に表示されます。血圧計やパルスオキシメーターなどの測定物品は<strong>現場から持参</strong>し、画面を待つだけでなく実際の診察・測定手技をしっかり実施してください。<br />
                                    3. トリアージ判定の決定や紙タグラベル・紙カルテへの記載、各診療エリアへの患者誘導は<strong>すべて現場の現実のやり取り</strong>で行います（アプリ上に赤・黄・緑の判定ボタンはありません）。
                                </div>
                            </div>

                            {/* 診療エリア担当 */}
                            <div style={{ marginBottom: '1rem', paddingBottom: '0.9rem', borderBottom: '1px solid #f1f5f9' }}>
                                <div style={{ fontWeight: 800, color: '#0369a1', fontSize: '0.92rem', marginBottom: '0.35rem' }}>
                                    🩺 診療エリア担当（医師・看護師）
                                </div>
                                <ol style={{ margin: 0, paddingLeft: '1.15rem', lineHeight: 1.65 }}>
                                    <li style={{ marginBottom: '0.25rem' }}>
                                        ベッドサイドで<strong>「🟢 緑色の患者QR」</strong>をスキャン（担当エリアが自動記録）。
                                    </li>
                                    <li style={{ marginBottom: '0.25rem' }}>
                                        <strong>診療エリアバイタル測定は即時反映</strong>、<strong>系統的身体診察（約1分）</strong>で所見が順次表示されます。実際の身体診察・アセスメントを現場でしっかり実施してください。
                                    </li>
                                    <li style={{ marginBottom: '0.25rem' }}>
                                        必要な医療機器・処置資材を<strong>院内から実物持参</strong>し、模擬患者に視認させて<strong>「🔵 青色の処置QR」</strong>をスキャン。通常処置は<strong>完了までベッドサイドに留まって手技継続</strong>します。
                                    </li>
                                    <li>
                                        <strong>搬出前の最終確認【重要】</strong>：送り出す直前に<strong>必ずバイタルを再検</strong>し、目的地へ搬出します（到着確定は模擬患者役が実施）。
                                    </li>
                                </ol>
                                <div style={{
                                    marginTop: '0.55rem',
                                    padding: '0.55rem 0.75rem',
                                    backgroundColor: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: '8px',
                                    fontSize: '0.78rem',
                                    color: '#991b1b',
                                    lineHeight: 1.55,
                                }}>
                                    🩸 <strong>非拘束処置（画面ロックなしで並行進行）</strong><br />
                                    ・<strong>大量補液</strong>：処置QRスキャンから<strong>5分で完了</strong><br />
                                    ・<strong>緊急輸血</strong>：処置QRで検査科へ依頼 ➜ <strong>検査科が承認・出庫</strong>すると<strong>到着10分＋投与5分（計15分）</strong>で進行
                                </div>
                                <div style={{
                                    marginTop: '0.5rem',
                                    padding: '0.55rem 0.75rem',
                                    backgroundColor: '#eff6ff',
                                    border: '1px solid #93c5fd',
                                    borderRadius: '8px',
                                    fontSize: '0.78rem',
                                    color: '#1e40af',
                                    lineHeight: 1.55,
                                }}>
                                    👥 <strong>複数プレイヤーによる同時診療（並行対応）が可能！</strong><br />
                                    1人の患者に対して複数の医師・看護師がそれぞれの端末から同時に異なる診察・処置を進められます。応援でエリア移動した際は画面上部の<strong>「担当: ◯エリア ▾」</strong>から1タップで切替できます。
                                </div>
                            </div>

                            {/* 検査科・放射線科 */}
                            <div>
                                <div style={{ fontWeight: 800, color: '#475569', fontSize: '0.92rem', marginBottom: '0.35rem' }}>
                                    🔬 放射線科・臨床検査科
                                </div>
                                <div>
                                    ・模擬患者の<strong>「🟢 緑色の患者QR」</strong>（または患者リスト）から対象患者を選び、実施する検査を選択して所要時間タイマーを開始します（レントゲン2分／CT・MRI・造影CT 5分／血液検査・血ガス 0分／心電図1分／エコー2分）。<br />
                                    ・<strong>患者別タイマー一覧</strong>で、現在進行中の全患者の検査残り時間をリアルタイムに一括確認できます。<br />
                                    ・<strong>【臨床検査科】緊急輸血の承認・出庫</strong>：現場から緊急輸血が依頼されると画面に依頼一覧が表示され、<strong>「承認・出庫開始」</strong>を押すことで輸血タイマー（到着10分＋投与5分）が開始します。<br />
                                    ・<strong>写真や検査数値の伝達は、アプリではなく従来通りの紙伝票や口頭で行います</strong>（アプリは拘束時間の管理のみを担当します）。
                                </div>
                            </div>
                        </AccordionCard>

                        {/* STEP 3: トラブル対応 */}
                        <AccordionCard
                            stepNum="3"
                            icon="🛠️"
                            badgeColor="#dc2626"
                            title="困ったときは？（現場トラブルシューティング）"
                            summary="フリーズ・他端末に反映されない・カメラ不可・QRエラー・エリア移動・模擬患者不在時"
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        🔄 画面が動かない・固まった・タイマーが進まない
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#7f1d1d' }}>
                                        ブラウザの<strong>「再読み込み（リロード）」</strong>を押してください。スリープ復帰時などの不調はリロードで即座に直ります。入力中データは消えません。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#92400e', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        📡 スキャンや処置が他の端末・管理画面に反映されない
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#78350f' }}>
                                        画面下部に黄色い<strong>「🧪 操作体験中（他スマホと連動しないモード）」</strong>バナーが出ていないか確認してください。出ている場合はバナー右側の<strong>「連動モードに戻す」</strong>を押すと本番同期に戻ります。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#334155', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        📷 カメラが起動しない・QRコードが読めない
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                                        スキャナー画面の<strong>「QRコードが読み取れない場合はこちら（患者リストから選択）」</strong>をタップし、ID・イニシャル・年代性別から該当患者を選んでください。一度開いた患者は下部の<strong>「最近対応した患者」</strong>からも再アクセスできます。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#92400e', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        🎨 QR読み取りエラーが出た（色違い／別セッション）
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#78350f' }}>
                                        ・<strong>🟢 緑枠（患者QR）</strong>と<strong>🔵 青枠（処置QR）</strong>の取り違えは画面内に案内が出ます。<br />
                                        ・別セッションのQRを読んだ場合は、エラー内の<strong>「訓練セッションを切り替える」</strong>ボタンから即座に切替できます。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#1e40af', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        🔀 応援で別の診療エリアへ移動した
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#1e3a8a' }}>
                                        画面上部ヘッダーの<strong>「担当: ◯エリア ▾」</strong>バッジをタップすれば、役割選択に戻らず1タップで自分の担当エリアを切り替えられます。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '0.7rem' }}>
                                    <div style={{ fontWeight: 800, color: '#166534', fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                        🚑 人形対応などで模擬患者がいない時の搬出登録
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#14532d' }}>
                                        患者詳細画面の最下部にある<strong>「[予備操作] 人形等で模擬患者がいない場合の搬出登録」</strong>から、医療スタッフ側で代理搬出を登録できます。
                                    </div>
                                </div>
                            </div>
                        </AccordionCard>
                    </div>
                )}

                {/* ========================================================
                    タブ 2: 模擬患者役（アクター）向け【新規独立タブ】
                   ======================================================== */}
                {activeTab === 'actor' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                        {/* 実画面スポットライトツアー起動 */}
                        <TourLaunchBanner
                            courseId="actor"
                            title="模擬患者画面をツアーで体験"
                            subtitle="患者選択 ➜ 搬入・緑QR ➜ 演技・状況アラート ➜ 脈・呼吸 ➜ 青処置QR ➜ 到着終了"
                            stepsCount={6}
                            gradient="linear-gradient(135deg, #d97706 0%, #b45309 100%)"
                            onStart={startTour}
                        />

                        {/* 模擬患者の視覚フロー */}
                        <VisualFlowBar
                            accent="#d97706"
                            bg="#fffbeb"
                            steps={[
                                { icon: '🏥', label: '搬入・緑QR', sub: '到着＆提示' },
                                { icon: '💓', label: '脈・呼吸', sub: '測定時提示' },
                                { icon: '👀', label: '現物視認', sub: '青処置QR' },
                                { icon: '🏁', label: '目的地到着', sub: '訓練終了' },
                            ]}
                        />

                        {/* 模擬患者の役割概要・演技のお願い */}
                        <div style={{
                            backgroundColor: '#fffbeb',
                            border: '2px solid #f59e0b',
                            borderRadius: '14px',
                            padding: '1rem',
                        }}>
                            <div style={{ fontWeight: 800, color: '#b45309', fontSize: '0.95rem', marginBottom: '0.4rem' }}>
                                🎭 模擬患者役（傷病者役）の大切な役割
                            </div>
                            <div style={{ fontSize: '0.83rem', color: '#78350f', lineHeight: 1.65 }}>
                                模擬患者役は、訓練のリアリティと終了判定を担う極めて重要な役割です。<br />
                                医療スタッフが本番さながらの緊張感で診察できるよう、<strong>恥ずかしがらず、可能な限り「表情（苦悶顔）・セリフ・声色・呼吸の苦しさ・痛みへの反応」まで思い切って演じてください！</strong><br />
                                <strong>医療知識は一切不要</strong>です。アプリの画面を見れば「こう聞かれたらこう返す」「こう触られたらこう動く」がそのまま書いてあるので、初めての方でも簡単に演じられます。
                            </div>
                        </div>

                        {/* 模擬患者画面の2層構造（ネタバレ防止）図解カード */}
                        <div style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '14px',
                            border: '1.5px solid #cbd5e1',
                            padding: '0.85rem 0.95rem',
                            boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
                        }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.55rem' }}>
                                📱 模擬患者画面は「2つの階層」に分かれています（ネタバレ防止）
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.55rem' }}>
                                <div style={{ backgroundColor: '#f0fdf4', border: '1.5px solid #16a34a', borderRadius: '10px', padding: '0.6rem' }}>
                                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#15803d', marginBottom: '0.2rem' }}>
                                        ① スタッフに見せる画面
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: '#166534', lineHeight: 1.45 }}>
                                        🟢 緑の患者QR・外見所見・脈/呼吸アニメ・🔵 青の処置QR（普段はこちらを開いて待機）
                                    </div>
                                </div>
                                <div style={{ backgroundColor: '#fff7ed', border: '1.5px solid #ea580c', borderRadius: '10px', padding: '0.6rem' }}>
                                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#c2410c', marginBottom: '0.2rem' }}>
                                        ② 自分だけ見る専用画面
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: '#9a3412', lineHeight: 1.45 }}>
                                        演技指示（目・声・動き・痛み・Q&amp;A）・現在のバイタル・状況別アラート（<strong>スタッフには見せない</strong>）
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* アクター 演技ガイド詳細（アプリを見ればそのままできる！） */}
                        <AccordionCard
                            icon="🎬"
                            badgeColor="#ea580c"
                            accentBorder="#fb923c"
                            title="演技のしかた（アプリを見ればそのままできます！）"
                            summary="目・声・体の動き・部位別の痛み・呼吸・質問回答まで具体的に自動表示"
                            defaultOpen={true}
                        >
                            <p style={{ margin: '0 0 0.7rem' }}>
                                画面内のオレンジ色ボタン<strong>「🎭 演技のしかた・今の自分の状態を見る」</strong>（模擬患者さん専用画面）を開くと、専門用語を使わず、今やるべき演技がそのまま言葉で表示されます。
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                                <div style={{ backgroundColor: '#eff6ff', borderLeft: '4px solid #2563eb', borderRadius: '8px', padding: '0.6rem 0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#1d4ed8', fontSize: '0.84rem', marginBottom: '0.15rem' }}>
                                        👁️ 目の開け方（意識の確認・開眼）
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                                        「声をかけられたときだけ目を開ける」「肩を強く叩かれたときだけうっすら開ける」「何をされても絶対に目を開けない」など、刺激に応じた目の反応が具体的に書いてあります。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#fef2f2', borderLeft: '4px solid #dc2626', borderRadius: '8px', padding: '0.6rem 0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#b91c1c', fontSize: '0.84rem', marginBottom: '0.15rem' }}>
                                        🗣️ 声・話し方（見当識・会話のしかた）
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                                        「『ここどこですか？』と混乱したように曖昧に答える」「『痛い…』など単語だけ」「『うぅ…』とうめき声だけ」「完全無言」など、話しかけられたときの返し方が明確に表示されます。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#ecfdf5', borderLeft: '4px solid #059669', borderRadius: '8px', padding: '0.6rem 0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#047857', fontSize: '0.84rem', marginBottom: '0.15rem' }}>
                                        💪 体の動かし方・触られたときの反応（麻痺・運動）
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                                        「『手を握って』と言われたら指示通りに動かす」「痛い場所を押されたら手で払いのける」「体をビクッと引っ込める」「ピクリとも動かない」など、触診や指示への反応がそのまま分かります。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#fff7ed', borderLeft: '4px solid #f97316', borderRadius: '8px', padding: '0.6rem 0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#c2410c', fontSize: '0.84rem', marginBottom: '0.15rem' }}>
                                        🩹 部位別の痛み反応・呼吸のしかた・質問Q&amp;A
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                                        頭・胸・お腹・骨盤・手足のどこを触られたら痛がるか、肩を上下させて苦しそうに息をするか、さらに「アレルギーは？」「何がありましたか？」と質問されたときの答え方（Q&amp;A）もそのまま表示されます。
                                    </div>
                                </div>
                            </div>
                            <div style={{ marginTop: '0.7rem', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.6rem 0.75rem', fontSize: '0.79rem', color: '#475569', lineHeight: 1.55 }}>
                                🔔 <strong>自動更新 ＆ 状況別アラート（3種）が自動で届きます！</strong><br />
                                容態悪化や処置に合わせて演技指示が自動更新されるほか、アシストON時は<strong>①長時間待ちの訴えヒント ②搬出前の最終バイタル声かけヒント ③目的地到着ボタン押し忘れリマインド</strong>の3種アラートが届きます（スタッフ提示用画面ではネタバレ防止のため簡易通知のみ表示されます）。
                            </div>
                        </AccordionCard>

                        {/* アクター STEP 1 */}
                        <AccordionCard
                            stepNum="1"
                            icon="🏥"
                            badgeColor="#d97706"
                            title="病院到着（搬入開始）と緑の患者QR提示"
                            summary="入口で搬入ボタンを押す ➜ 画面中央の「🟢 患者QR」を医療スタッフに見せる"
                            defaultOpen={true}
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    役割選択で<strong>「模擬患者役」</strong>を選び、運営スタッフから指示された<strong>患者番号（1番、2番…）</strong>をタップします。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    病院の入口に到着したら、画面上部の青い<strong>「🏥 病院に到着した（搬入開始）」</strong>ボタンを押します（病着時刻が記録され、容体タイマーがスタートします。※押し忘れても最初のスキャン時に自動記録されます。アシストOFF設定時は表示されません）。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    医療スタッフが来たら、画面中央の<strong>緑枠「🟢 患者QR（まずはこれ）」</strong>を見せてスキャンしてもらいます。
                                </li>
                                <li>
                                    演技の仕方（痛がり方・呼吸の苦しさ・受け答え）を確認したい時は、オレンジ色の<strong>「🎭 演技のしかた・今の自分の状態を見る」</strong>を開きます（スタッフには見せないでください）。
                                </li>
                            </ol>
                        </AccordionCard>

                        {/* アクター STEP 2 */}
                        <AccordionCard
                            stepNum="2"
                            icon="💓"
                            badgeColor="#d97706"
                            title="バイタル測定時（脈拍・呼吸アニメーション）"
                            summary="「脈をみます」「呼吸をみます」と言われたら専用ボタンで提示"
                        >
                            <div>
                                ・医療スタッフから<strong>「脈をみます」「呼吸をみます」</strong>と声をかけられたら、画面の<strong>「💓 脈（心拍）を見せる」「🌬️ 呼吸を見せる」</strong>ボタンをタップします。<br />
                                ・現在の容態（時間経過や処置による変化）に合わせた拍動・呼吸のアニメーションが表示されるので、そのまま相手に見せてください。
                            </div>
                        </AccordionCard>

                        {/* アクター STEP 3 */}
                        <AccordionCard
                            stepNum="3"
                            icon="👀"
                            badgeColor="#2563eb"
                            accentBorder="#93c5fd"
                            title="処置・物品QRの提示【現物視認が必須】"
                            summary="医療スタッフが実物物品を持参したのを目で確認してからQRを出す"
                            defaultOpen={true}
                        >
                            <div>
                                1. 医療スタッフが現場から<strong>実物物品（輸液セット、酸素マスク、固定具など）を持参したことを目で確認（現物視認）</strong>します。<br />
                                2. 現物を確認したら、青い<strong>「📱 処置・手技・物品のQRを提示する」</strong>ボタンをタップします。<br />
                                3. 該当する処置・物品（診療エリアバイタル測定、静脈路確保、酸素投与など）を選び、表示された<strong>青枠の大画面「🔵 処置QR」</strong>を医療スタッフのスマホでスキャンさせてください（紙の印刷は不要です）。
                            </div>
                        </AccordionCard>

                        {/* アクター STEP 4 */}
                        <AccordionCard
                            stepNum="4"
                            icon="🏁"
                            badgeColor="#059669"
                            accentBorder="#6ee7b7"
                            title="目的地到着・訓練終了【超重要】"
                            summary="案内先の病棟・手術室・退場口に実際に到着してから確定ボタンを押す"
                            defaultOpen={true}
                        >
                            <div>
                                ・医療スタッフから搬送・案内指示を受け、<strong>案内先の病棟・手術室・集中治療室・退場口（帰宅）等に実際に到着したら</strong>、画面最下部の緑色ボタン<strong>「🏁 目的地（病棟・手術室・退場口等）に到着した」</strong>をタップ ➜ 該当する行き先を選んで確定してください。<br />
                                <div style={{ marginTop: '0.5rem', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '0.55rem 0.75rem', fontSize: '0.8rem', color: '#065f46' }}>
                                    ※目的地に到着するまでの間も患者状態（悪化）は進行しています。到着を確定することでバイタルが安全に固定され、その患者の訓練シーケンスが正式に終了となります。
                                </div>
                            </div>
                        </AccordionCard>
                    </div>
                )}

                {/* ========================================================
                    タブ 3: コントローラー向け（運営チーム用）
                   ======================================================== */}
                {activeTab === 'controller' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                        {/* 実画面スポットライトツアー起動 */}
                        <TourLaunchBanner
                            courseId="controller"
                            title="運営・管理画面をツアーで確認"
                            subtitle="セッション作成 ➜ Command Center ➜ 入口・出口 ➜ 指導書印刷 ➜ マスター ➜ QR印刷"
                            stepsCount={6}
                            gradient="linear-gradient(135deg, #0f172a 0%, #334155 100%)"
                            onStart={startTour}
                        />

                        {/* 運営の視覚フロー */}
                        <VisualFlowBar
                            accent="#0f172a"
                            bg="#f1f5f9"
                            steps={[
                                { icon: '⚙️', label: 'セッション作成', sub: '参加QR投影' },
                                { icon: '📊', label: 'リアルタイム監視', sub: '急変・進捗' },
                                { icon: '📝', label: 'シナリオ編集', sub: '悪化・演技' },
                                { icon: '📤', label: '終了・出力', sub: '振り返りログ' },
                            ]}
                        />

                        {/* 運営チーム方針カード */}
                        <div style={{
                            backgroundColor: '#0f172a',
                            borderRadius: '14px',
                            padding: '1rem',
                            color: '#f8fafc',
                            boxShadow: '0 4px 12px rgba(15,23,42,0.18)'
                        }}>
                            <div style={{ color: '#38bdf8', fontWeight: 800, fontSize: '0.92rem', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span>🛰️</span>
                                <span>コントローラー（訓練運営チーム）の役割</span>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.6 }}>
                                コントローラーは運営側として、<strong>管理画面を通じて訓練全体の進行状況・各ブースの処置進捗・急変の発生をリアルタイムに客観監視・記録</strong>します。
                            </div>
                        </div>

                        {/* 管理 1: 訓練の開始準備 */}
                        <AccordionCard
                            stepNum="1"
                            icon="🚀"
                            badgeColor="#0f172a"
                            title="訓練の開始準備（セッション作成・開始時刻設定）"
                            summary="管理画面ログイン ➜ 新規セッション作成 ➜ 開始時刻選択 ➜ 参加QR投影"
                            defaultOpen={true}
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    トップ画面から<strong>「管理画面」</strong>を選択し、運営者用パスワードを入力してログインします（患者マスターの変更・作成・削除や、過去セッションの削除など重要操作は<strong>上位パスワード認証</strong>で2段階保護されています）。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>「新規訓練セッション作成」</strong>で本日の訓練名、投入患者数、想定トリアージ比率、処置拘束時間（分）を設定して作成します。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>「訓練を開始する」</strong>を押すと、現在時刻または任意の開始時刻を指定して開始できます（開始時刻は開始後もいつでも修正可能）。
                                </li>
                                <li>
                                    トップ画面の<strong>「📱 アプリ参加用QRコードを表示」</strong>を会場スクリーンに投影または印刷掲示し、参加者全員に読み取らせます。
                                </li>
                            </ol>
                        </AccordionCard>

                        {/* 管理 2: リアルタイム監視 */}
                        <AccordionCard
                            stepNum="2"
                            icon="📊"
                            badgeColor="#0f172a"
                            title="運営ダッシュボードによる客観監視（3ビュー切替）"
                            summary="Command Center・一覧表・🚪入口出口ビュー（アシスト切替＆搬入/搬出代行）"
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>📊 Command Center ／ 一覧表ビュー</strong>：投入数・トリアージ進捗、担当エリア履歴（赤・黄・緑）、急変までの残り時間（TTD）、搬出完了・行き先内訳KPI、秒単位のアクティビティストリームをリアルタイム監視。
                                </div>
                                <div style={{ backgroundColor: '#eff6ff', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #93c5fd' }}>
                                    <strong>🚪 入口・出口コントローラービュー（NEW）</strong>：模擬患者アシスト（搬入ボタン＆状況別アラート）のON/OFF切替に加え、未搬入患者の<strong>「入口：搬入代行」</strong>や、対応中患者の<strong>「出口：搬出確定代行」</strong>を運営端末から1タップで行えます。
                                </div>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>🚨 急変・悪化アラート</strong>：処置が遅れて悪化シナリオに到達した傷病者の発生をリアルタイムに把握。
                                </div>
                            </div>
                        </AccordionCard>

                        {/* 管理 3: 患者シナリオの作成・編集 */}
                        <AccordionCard
                            stepNum="3"
                            icon="🧬"
                            badgeColor="#0f172a"
                            title="患者マスター編集と【線形悪化・リカバリー設定】"
                            summary="オリジナル症例追加・時間経過悪化・蘇生可否・演技指導メモ"
                        >
                            <p style={{ margin: '0 0 0.6rem' }}>
                                既定の患者に加え、自院の訓練目的に合わせたオリジナル症例を新規追加・編集できます。
                            </p>
                            <div style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3', borderRadius: '8px', padding: '0.7rem', marginBottom: '0.7rem' }}>
                                <div style={{ fontWeight: 800, color: '#be123c', fontSize: '0.86rem', marginBottom: '0.25rem' }}>
                                    ⏱️ 時間経過による線形悪化（バイタル推移）の仕様
                                </div>
                                <div style={{ fontSize: '0.8rem', color: '#881337' }}>
                                    ・トリアージ（診療受付）から一定時間が経過すると、初期バイタルから目標の悪化バイタル（ショック型・CPA型など）まで<strong>時間経過に応じて線形（徐々に）悪化させる設定</strong>が可能です。<br />
                                    ・<strong>リカバリーの可否</strong>：悪化後に蘇生処置（CPR/ACLS）によって心拍再開（ROSC）して救命できるか、あるいは不可逆な重篤状態のままかを症例ごとに細かく指定できます。
                                </div>
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.82rem', color: '#475569' }}>
                                <li><strong>基本情報・所見</strong>：年齢、性別、頭部〜四肢・FAST・AMPLEなどの身体所見。</li>
                                <li><strong>🎭 模擬患者役（アクター）演技指導メモ</strong>：痛がり方、呼吸の苦しがり方、受け答えの様子などを自由記述できます。入力内容は<strong>模擬患者役のスマホ画面（演技の特別指示）に最優先で自動表示</strong>されます。</li>
                                <li><strong>必須処置と拘束時間</strong>：安定化に必要な処置（輸液、胸腔穿刺等）とタイマー分数を設定。</li>
                            </ul>
                        </AccordionCard>

                        {/* 管理 4: 振り返りとデータ出力 */}
                        <AccordionCard
                            stepNum="4"
                            icon="📤"
                            badgeColor="#0f172a"
                            title="訓練終了・AI詳細解析・指導書印刷・過去セッション管理"
                            summary="終了時刻3択・気づきメモ・Genspark連携・CSV保存・指導書印刷・過去ログ管理"
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <div>
                                    <strong>1. 訓練終了（ダッシュボード右上）</strong>：<strong>現在時刻／最後の患者操作時刻／任意の時刻</strong>の3択で終了を確定（開始・終了時刻は後日修正も可）。救命率・チームランク・搬出前バイタル未再検・移動中急変を自動集計します。
                                </div>
                                <div>
                                    <strong>2. 📝 気づきメモ ＆ ✨ Genspark連携</strong>：サマリー画面に現場の定性メモを保存し、<strong>「✨ Genspark解析用コピー」「🎞️ スライド構成用コピー」「📄 解析用.md保存」「📊 振り返りCSV保存」</strong>からワンクリックで詳細振り返りレポートや講評スライドを作成できます。
                                </div>
                                <div>
                                    <strong>3. 🖨️ 患者一覧表・指導書印刷タブ</strong>：セッションに投入された全患者の一覧表や模擬患者役向けの指導シートをまとめて確認・印刷できます。
                                </div>
                                <div>
                                    <strong>4. 🗂️ 過去セッションの再現閲覧＆整理（管理画面下部）</strong>：終了済みセッションはいつでも再現閲覧でき、不要なテストセッションの個別削除・一括削除は<strong>上位パスワード認証</strong>で安全に行えます。
                                </div>
                            </div>
                        </AccordionCard>
                    </div>
                )}
            </main>
        </div>
    )
}

export default GuidePage

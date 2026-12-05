import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APP_VERSION } from '../version'
import { useGuideTour, TourCourseId } from '../components/GuideTourProvider'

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
                            subtitle="役割選択 ➜ QRスキャン ➜ 診察・処置・搬出前再検＆現場ルールを実画面で案内"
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

                        {/* STEP 1: 参加手順 */}
                        <AccordionCard
                            stepNum="1"
                            icon="📲"
                            title="訓練への参加方法（30秒で完了）"
                            summary="会場QRをスキャン ➜ セッション選択 ➜ 自分の役割を選択"
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    会場プロジェクター等の<strong>「参加用QRコード」をスマホの通常カメラでスキャン</strong>してアプリを開きます。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>「訓練開始」</strong>を押し、本日の訓練セッションを選択します。
                                </li>
                                <li>
                                    <strong>あなたの役割</strong>（模擬患者役、トリアージ担当、診療エリア医師・看護師、検査技師）を選びます。
                                </li>
                            </ol>
                            <div style={{ marginTop: '0.75rem', backgroundColor: '#eff6ff', borderRadius: '8px', padding: '0.6rem 0.8rem', fontSize: '0.8rem', color: '#1d4ed8' }}>
                                💡 <strong>ひとりで試したい時は？</strong><br />
                                画面下部の「📱 体験モード」を押すと、誰とも連動しない個人練習モードになり、自由にボタンやスキャンを試せます。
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
                                    1. 模擬患者の「患者QR」をスキャンします。<br />
                                    2. <strong>身体診察やバイタル測定まで含めてトリアージを実施</strong>します。血圧計やパルスオキシメーターなどの測定物品は<strong>現場から持参</strong>してください。<br />
                                    3. <strong>アプリ上はバイタル測定が即時反映</strong>され、診療エリアでの系統的身体診察には所定の拘束時間（約1分間）がかかり<strong>画面上に所見が少しずつ表示</strong>されていきます。<strong>アプリを待つだけでなく、実際の診察手技・測定は手を抜かず現場でしっかりと実施</strong>してください。<br />
                                    4. トリアージ判定の決定や紙タグラベルへの記載・色分け、各診療エリアへの患者誘導は<strong>すべて現場の現実のやり取り</strong>で行います。
                                </div>
                            </div>

                            {/* 診療エリア担当 */}
                            <div style={{ marginBottom: '1rem', paddingBottom: '0.9rem', borderBottom: '1px solid #f1f5f9' }}>
                                <div style={{ fontWeight: 800, color: '#0369a1', fontSize: '0.92rem', marginBottom: '0.35rem' }}>
                                    🩺 診療エリア担当（医師・看護師）
                                </div>
                                <div>
                                    1. ベッドサイドで模擬患者の「患者QR」をスキャンします。診察開始に伴う拘束時間（数分間）の間に、<strong>画面上にバイタルや系統的診察所見（頭部〜四肢・FAST・AMPLE）が少しずつ表示</strong>されていきます。この間、<strong>診察手技は決して手を抜かず、実際の身体診察やアセスメントを現場でしっかり実施</strong>してください。<br />
                                    2. 必要な医療機器・処置資材（輸液セット、固定具など）を<strong>病院内から実際に探してベッドサイドに持参</strong>する。<br />
                                    3. 模擬患者に実物を見せ、<strong>模擬患者のスマホに出してもらった処置QRをスキャン</strong>して処置タイマーを開始！<strong>タイマー終了までは患者のそばを離れず、実際の手技をその場で行ってください。</strong><br />
                                    4. タイマー終了後、安定化バイタルを確認します。<br />
                                    5. <strong>搬出前の最終確認【重要】</strong>：病棟・手術室・他院転送などへの搬出を決定したら、<strong>必ず搬出直前のバイタルを再検・確認した上で、模擬患者を目的地へ送り出します</strong>。到着完了の操作は模擬患者役が目的地の現場で行います。
                                </div>
                                <div style={{
                                    marginTop: '0.6rem',
                                    padding: '0.6rem 0.75rem',
                                    backgroundColor: '#eff6ff',
                                    border: '1px solid #93c5fd',
                                    borderRadius: '8px',
                                    fontSize: '0.78rem',
                                    color: '#1e40af',
                                    lineHeight: 1.55,
                                }}>
                                    👥 <strong>複数プレイヤーによる同時診療（並行対応）が可能！</strong><br />
                                    診療エリアでは、<strong>1人の患者に対して複数の医師・看護師がそれぞれの端末から同時に診察・処置を進められます</strong>（例：Aさんが身体診察を進めている間に、Bさんが静脈路確保や酸素投与を並行実施）。重症患者ほどチームで手分けして対応しましょう。
                                </div>
                            </div>

                            {/* 検査科・放射線科 */}
                            <div>
                                <div style={{ fontWeight: 800, color: '#475569', fontSize: '0.92rem', marginBottom: '0.35rem' }}>
                                    🔬 放射線科・臨床検査科
                                </div>
                                <div>
                                    ・オーダー受付用QRをスキャンして所定の検査所要時間タイマーを開始します。<br />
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
                            summary="画面が固まった・カメラが起動しない時の対処法"
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '0.86rem', marginBottom: '0.2rem' }}>
                                        🔄 画面が動かない・固まった・タイマーが進まない
                                    </div>
                                    <div style={{ fontSize: '0.81rem', color: '#7f1d1d' }}>
                                        ブラウザの<strong>「再読み込み（リロード）」</strong>を押してください。スリープ復帰時などの不調はリロードで即座に直ります。入力中データは消えません。
                                    </div>
                                </div>

                                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.75rem' }}>
                                    <div style={{ fontWeight: 800, color: '#334155', fontSize: '0.86rem', marginBottom: '0.2rem' }}>
                                        📷 カメラが起動しない・QRコードが読めない
                                    </div>
                                    <div style={{ fontSize: '0.81rem', color: '#475569' }}>
                                        スキャナー画面にある<strong>「QRコードが読み取れない場合はこちら（患者リストから選択）」</strong>をタップし、一覧から該当する患者を選んで詳細に入ってください。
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
                            subtitle="患者選択 ➜ QR ➜ 演技確認 ➜ 脈・呼吸 ➜ 処置QR ➜ 到着終了まで案内"
                            stepsCount={6}
                            gradient="linear-gradient(135deg, #d97706 0%, #b45309 100%)"
                            onStart={startTour}
                        />

                        {/* 模擬患者の視覚フロー */}
                        <VisualFlowBar
                            accent="#d97706"
                            bg="#fffbeb"
                            steps={[
                                { icon: '📱', label: '患者QR提示', sub: '待機時' },
                                { icon: '💓', label: '脈・呼吸', sub: '測定時提示' },
                                { icon: '👀', label: '現物視認', sub: '処置QR表示' },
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
                            <div style={{ marginTop: '0.7rem', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.55rem 0.75rem', fontSize: '0.79rem', color: '#475569' }}>
                                🔄 <strong>時間経過や処置に合わせて自動更新！</strong><br />
                                容態が悪化したり、鎮静・気管挿管などの処置が行われると、画面の演技指示も自動で切り替わります（医療スタッフにはこの専用画面を見せないでください）。
                            </div>
                        </AccordionCard>

                        {/* アクター STEP 1 */}
                        <AccordionCard
                            stepNum="1"
                            icon="📱"
                            badgeColor="#d97706"
                            title="待機時・診察開始時（患者QRの提示）"
                            summary="割り当て番号を選び、画面中央の患者QRを医療スタッフに見せる"
                            defaultOpen={true}
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    役割選択で<strong>「模擬患者役」</strong>を選び、運営スタッフから指示された<strong>患者番号（1番、2番…）</strong>をタップします。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    待機時は画面中央の<strong>「あなたの患者QRコード」</strong>を医療スタッフに見せてスキャンしてもらいます。
                                </li>
                                <li>
                                    演技の仕方（痛がり方・呼吸の苦しさ・受け答え）を確認したい時は、<strong>「演技確認画面（模擬患者専用）」</strong>を開いて確認します（スタッフには見せないでください）。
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
                                3. 該当する処置・物品を選び、表示された大画面QRを医療スタッフのスマホでスキャンさせてください（紙の印刷は不要です）。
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
                            subtitle="セッション作成 ➜ 監視・急変アラート ➜ シナリオ編集 ➜ ログ出力 ➜ QR印刷"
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
                            title="訓練の開始準備（セッション作成）"
                            summary="管理画面ログイン ➜ 新規セッション作成 ➜ 参加QR投影"
                            defaultOpen={true}
                        >
                            <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    トップ画面から<strong>「管理画面」</strong>を選択し、運営者用パスワードを入力してログインします。
                                </li>
                                <li style={{ marginBottom: '0.4rem' }}>
                                    <strong>「新規訓練セッション作成」</strong>で本日の訓練名、投入患者数、想定トリアージ比率、処置拘束時間（分）を設定して開始。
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
                            title="運営ダッシュボードによる客観監視"
                            summary="投入数・症例別ステータス・搬出先KPI・急変アラート・ログ"
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>📊 投入数・トリアージ進捗</strong>：現場で何人の患者がスキャンされ、トリアージが進行しているかをリアルタイムに集計。
                                </div>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>🎯 症例別ステータスボード</strong>：各患者の診察状況（初期状態／処置中／処置完了）や現在のバイタル推移を一覧監視。
                                </div>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>🏁 搬出完了・行き先内訳KPI</strong>：各患者がどこへ搬出されたか（帰宅／病棟／手術室／ICU／カテ室／他院転送／霊安室）と到着完了数をリアルタイムに把握。
                                </div>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>🚨 急変・悪化アラート</strong>：処置が遅れて悪化シナリオに到達した傷病者の発生をリアルタイムに把握。
                                </div>
                                <div style={{ backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                    <strong>⏱️ アクティビティストリーム</strong>：現場が各処置を開始・完了した時刻が秒単位の時系列ログとして流れます。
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
                            title="訓練終了後のデブリーフィング用全ログ出力"
                            summary="反省会サマリー・Googleスプレッドシート連携・CSV出力"
                        >
                            <div>
                                1. 訓練終了時にダッシュボード右上の<strong>「訓練終了」</strong>を押して全記録を確定。<br />
                                2. <strong>デブリーフィング（反省会サマリー）</strong>：搬出前バイタル未再検の件数や、未再検のまま移動中に急変・CPAに至った症例などを自動集計し、防ぎ得た災害死（Preventable Disaster Death）の観点から振り返りを行います。<br />
                                3. <strong>Googleスプレッドシート連携</strong>（設定タブ）：全患者のトリアージ時刻、処置実施時刻、確定診断ログ、搬出先・完了時刻がワンクリックで自動転記されます。<br />
                                4. <strong>振り返りCSVダウンロード</strong>：搬出前バイタル再検有無や到着時バイタルを含めた詳細ログをExcel等で時系列分析できます。
                            </div>
                        </AccordionCard>
                    </div>
                )}
            </main>
        </div>
    )
}

export default GuidePage

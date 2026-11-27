import React, { useEffect, useState, useCallback } from 'react'
import {
    fetchUsageAnalytics,
    resetUsageAnalytics,
    UsageAnalyticsSummary,
    PAGE_LABELS,
} from '../lib/analytics'
import { USE_MOCK } from '../lib/firebase'

export const UsageAnalyticsPanel: React.FC = () => {
    const [data, setData] = useState<UsageAnalyticsSummary | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isResetting, setIsResetting] = useState(false)

    const loadData = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const res = await fetchUsageAnalytics()
            setData(res)
        } catch (e) {
            console.error('利用状況の取得に失敗しました:', e)
            setError('集計データの読み込みに失敗しました')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        loadData()
    }, [loadData])

    const handleReset = async () => {
        if (!window.confirm('アクセス数・練習状況の集計データをすべて0にリセットしますか？（訓練データ本体には影響しません）')) {
            return
        }
        setIsResetting(true)
        try {
            await resetUsageAnalytics()
            await loadData()
        } catch (e) {
            console.error('集計リセット失敗:', e)
            alert('リセットに失敗しました')
        } finally {
            setIsResetting(false)
        }
    }

    const todayStat = data?.dailyStats?.[0]
    const pageEntries = data
        ? Object.entries(data.pageViews)
              .filter(([, count]) => count > 0)
              .sort((a, b) => b[1] - a[1])
        : []
    const roleEntries = data
        ? Object.entries(data.roleSelections)
              .filter(([, count]) => count > 0)
              .sort((a, b) => b[1] - a[1])
        : []

    const maxDailyViews = data
        ? Math.max(1, ...data.dailyStats.map((d) => d.views))
        : 1

    return (
        <section
            style={{
                marginTop: '1.25rem',
                padding: '1.25rem',
                borderRadius: '12px',
                border: '1px solid var(--gray-200)',
                backgroundColor: '#ffffff',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
            }}
        >
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginBottom: '1rem',
                }}
            >
                <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--gray-900)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        📊 利用状況・アクセス概算
                        {USE_MOCK && (
                            <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
                                ローカル集計
                            </span>
                        )}
                    </h3>
                    <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '0.2rem' }}>
                        管理画面を除くアクセス数・端末数・事前練習の目安（個人情報なし）
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                        type="button"
                        onClick={loadData}
                        disabled={loading}
                        className="button button--secondary"
                        style={{ width: 'auto', padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                    >
                        {loading ? '更新中...' : '🔄 更新'}
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        disabled={isResetting || loading}
                        className="button button--secondary"
                        style={{ width: 'auto', padding: '0.35rem 0.7rem', fontSize: '0.78rem', color: '#b91c1c', borderColor: '#fecaca' }}
                    >
                        リセット
                    </button>
                </div>
            </div>

            {error && (
                <div style={{ padding: '0.75rem', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '0.82rem', marginBottom: '0.75rem' }}>
                    {error}
                </div>
            )}

            {loading && !data ? (
                <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--gray-500)', fontSize: '0.85rem' }}>
                    集計データを読み込み中...
                </div>
            ) : data ? (
                <>
                    {/* サマリーカード */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                            gap: '0.75rem',
                            marginBottom: '1rem',
                        }}
                    >
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>累計アクセス数</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                                {data.totalViews.toLocaleString()}
                                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748b', marginLeft: '0.2rem' }}>PV</span>
                            </div>
                        </div>
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                            <div style={{ fontSize: '0.72rem', color: '#1d4ed8', fontWeight: 600 }}>概算ユニーク端末</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e3a8a', marginTop: '0.2rem' }}>
                                {data.uniqueDevices.toLocaleString()}
                                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#3b82f6', marginLeft: '0.2rem' }}>台</span>
                            </div>
                        </div>
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                            <div style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 600 }}>本日のアクセス</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#14532d', marginTop: '0.2rem' }}>
                                {(todayStat?.views || 0).toLocaleString()}
                                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#16a34a', marginLeft: '0.25rem' }}>
                                    ({todayStat?.uniqueDevices || 0}台)
                                </span>
                            </div>
                        </div>
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                            <div style={{ fontSize: '0.72rem', color: '#b45309', fontWeight: 600 }}>操作体験モード開始</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#78350f', marginTop: '0.2rem' }}>
                                {data.experienceStarts.toLocaleString()}
                                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#d97706', marginLeft: '0.2rem' }}>回</span>
                            </div>
                        </div>
                    </div>

                    {/* 詳細3カラム（直近7日・画面別・職種別） */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: '1rem',
                        }}
                    >
                        {/* 直近7日間の推移 */}
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.6rem' }}>
                                📅 直近7日間の推移
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                {data.dailyStats.map((day) => {
                                    const widthPct = Math.round((day.views / maxDailyViews) * 100)
                                    return (
                                        <div key={day.date} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.76rem' }}>
                                            <span style={{ width: '44px', color: '#475569', fontFamily: 'monospace', flexShrink: 0 }}>
                                                {day.date.slice(5)}
                                            </span>
                                            <div style={{ flex: 1, height: '10px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                                                <div
                                                    style={{
                                                        width: `${day.views > 0 ? Math.max(6, widthPct) : 0}%`,
                                                        height: '100%',
                                                        backgroundColor: '#3b82f6',
                                                        borderRadius: '999px',
                                                    }}
                                                />
                                            </div>
                                            <span style={{ width: '74px', textAlign: 'right', color: '#1e293b', fontWeight: 600, flexShrink: 0 }}>
                                                {day.views}PV / {day.uniqueDevices}台
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* 画面別アクセス */}
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.6rem' }}>
                                📱 よく見られている画面
                            </div>
                            {pageEntries.length === 0 ? (
                                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>まだデータがありません</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                    {pageEntries.slice(0, 7).map(([key, count]) => (
                                        <div key={key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', borderBottom: '1px dashed #e2e8f0', paddingBottom: '0.2rem' }}>
                                            <span style={{ color: '#334155' }}>{PAGE_LABELS[key] || key}</span>
                                            <span style={{ fontWeight: 700, color: '#0f172a' }}>{count.toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 職種別の選択回数 */}
                        <div style={{ padding: '0.85rem', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.6rem' }}>
                                🩺 役割別の選択回数
                            </div>
                            {roleEntries.length === 0 ? (
                                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>まだデータがありません</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                    {roleEntries.map(([role, count]) => (
                                        <div key={role} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', borderBottom: '1px dashed #e2e8f0', paddingBottom: '0.2rem' }}>
                                            <span style={{ color: '#334155' }}>{role}</span>
                                            <span style={{ fontWeight: 700, color: '#0f172a' }}>{count.toLocaleString()} 回</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            ) : null}
        </section>
    )
}

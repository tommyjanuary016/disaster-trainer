import { useState, useEffect } from 'react'
import { AreaZone } from '../types/patient'

export type Role = '未設定' | 'トリアージ担当' | '医師' | '看護師' | '放射線技師' | '臨床検査技師' | '管理者'

const ROLE_STORAGE_KEY = 'disaster_training_user_role'
const AREA_ZONE_STORAGE_KEY = 'disaster_training_user_area_zone'

export function getStoredAreaZone(): AreaZone | null {
    try {
        const stored = localStorage.getItem(AREA_ZONE_STORAGE_KEY)
        if (stored === '赤' || stored === '黄' || stored === '緑' || stored === 'フリー') {
            return stored
        }
    } catch {
        // localStorageアクセス不可時は無視
    }
    return null
}

export function useRole() {
    const [role, setRoleState] = useState<Role>(() => {
        try {
            return (localStorage.getItem(ROLE_STORAGE_KEY) as Role) || '未設定'
        } catch {
            return '未設定'
        }
    })
    const [areaZone, setAreaZoneState] = useState<AreaZone | null>(() => getStoredAreaZone())

    useEffect(() => {
        try {
            const storedRole = localStorage.getItem(ROLE_STORAGE_KEY) as Role
            if (storedRole) {
                setRoleState(storedRole)
            }
            setAreaZoneState(getStoredAreaZone())
        } catch {
            // 無視
        }
    }, [])

    const setRole = (newRole: Role) => {
        try {
            localStorage.setItem(ROLE_STORAGE_KEY, newRole)
        } catch {
            // 無視
        }
        setRoleState(newRole)
    }

    const setAreaZone = (zone: AreaZone | null) => {
        try {
            if (zone) {
                localStorage.setItem(AREA_ZONE_STORAGE_KEY, zone)
            } else {
                localStorage.removeItem(AREA_ZONE_STORAGE_KEY)
            }
        } catch {
            // 無視
        }
        setAreaZoneState(zone)
    }

    return { role, setRole, areaZone, setAreaZone }
}

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { Client } from '@stomp/stompjs'

//Types 
export type NotificationType = 'TASK_ASSIGNED' | 'TASK_DEADLINE' | 'MEETING_SOON'

export interface AppNotification {
  id: string              // client-side generated UUID
  type: NotificationType
  title: string
  body: string
  link: string
  referenceId?: number
  createdAt: string       // ISO string
  read: boolean
}

interface NotificationContextValue {
  notifications: AppNotification[]
  unreadCount: number
  markAsRead: (id: string) => void
  markAllRead: () => void
  clearAll: () => void
}

// Context 
const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  markAsRead: () => { },
  markAllRead: () => { },
  clearAll: () => { },
})

export const useNotificationContext = () => useContext(NotificationContext)

//  Provider 
export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const clientRef = useRef<Client | null>(null)

  const addNotification = useCallback((raw: Omit<AppNotification, 'id' | 'read'>) => {
    const newNotif: AppNotification = {
      ...raw,
      id: crypto.randomUUID(),
      read: false,
    }
    setNotifications(prev => [newNotif, ...prev].slice(0, 50)) // max 50
  }, [])

  // Connect/Disconnect based on login state
  useEffect(() => {
    const token = localStorage.getItem('token')
    const username = JSON.parse(localStorage.getItem('user') || '{}').username

    if (!token || !username) return

    const client = new Client({
      // Native WebSocket endpoint (không dùng SockJS)
      brokerURL: 'ws://localhost:8080/ws',
      reconnectDelay: 5000,
      onConnect: () => {
        console.log('[WS] Connected to notification broker')

        // Subscribe topic user-specific (khớp với backend /topic/notifications/{username})
        client.subscribe(`/topic/notifications/${username}`, (message) => {
          try {
            const payload = JSON.parse(message.body)
            addNotification({
              type: payload.type,
              title: payload.title,
              body: payload.body,
              link: payload.link || '/',
              referenceId: payload.referenceId,
              createdAt: payload.createdAt || new Date().toISOString(),
            })
          } catch (e) {
            console.error('[WS] Failed to parse notification', e)
          }
        })
      },
      onStompError: (frame) => {
        console.error('[WS] STOMP error:', frame.headers['message'])
      },
      onDisconnect: () => {
        console.log('[WS] Disconnected from notification broker')
      },
    })

    client.activate()
    clientRef.current = client

    return () => {
      client.deactivate()
      clientRef.current = null
    }
  }, [addNotification])

  const markAsRead = useCallback((id: string) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    )
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const clearAll = useCallback(() => {
    setNotifications([])
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length

  return (
    <NotificationContext.Provider value={{
      notifications,
      unreadCount,
      markAsRead,
      markAllRead,
      clearAll,
    }}>
      {children}
    </NotificationContext.Provider>
  )
}

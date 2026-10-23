import AppIcon from './AppIcon'
import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useNotificationContext, AppNotification } from '../context/NotificationContext'

const TYPE_ICON: Record<string, string> = {
  TASK_ASSIGNED: '📋',
  TASK_DEADLINE: '⏰',
  MEETING_SOON:  '📅',
}
const TYPE_COLOR: Record<string, string> = {
  TASK_ASSIGNED: 'var(--accent)',
  TASK_DEADLINE: 'var(--warning)',
  MEETING_SOON:  'var(--success)',
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [dropPos, setDropPos] = useState({ top: 0, right: 0 })
  const { notifications, unreadCount, markAsRead, markAllRead, clearAll } = useNotificationContext()
  const navigate  = useNavigate()
  const bellRef   = useRef<HTMLButtonElement>(null)
  const dropRef   = useRef<HTMLDivElement>(null)

  // Tính toán vị trí dropdown theo button (Portal escape sidebar clipping)
  const openDropdown = useCallback(() => {
    if (bellRef.current) {
      const rect = bellRef.current.getBoundingClientRect()
      setDropPos({
        top:   rect.bottom + 10,
        right: window.innerWidth - rect.right - 4,
      })
    }
    setOpen(true)
  }, [])

  const toggleDropdown = useCallback(() => {
    if (open) setOpen(false)
    else openDropdown()
  }, [open, openDropdown])

  // Đóng khi click ra ngoài
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (
        dropRef.current && !dropRef.current.contains(e.target as Node) &&
        bellRef.current && !bellRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  // Đóng khi scroll / resize
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  function handleClick(notif: AppNotification) {
    markAsRead(notif.id)
    setOpen(false)
    navigate(notif.link)
  }

  function formatTime(iso: string): string {
    try {
      const diff = Date.now() - new Date(iso).getTime()
      const m = Math.floor(diff / 60000)
      if (m < 1)  return 'Vừa xong'
      if (m < 60) return `${m} phút trước`
      const h = Math.floor(m / 60)
      if (h < 24) return `${h} giờ trước`
      return new Date(iso).toLocaleDateString('vi-VN')
    } catch { return '' }
  }

  // ─── Dropdown content (rendered via Portal) ────────────────
  const dropdown = (
    <div
      ref={dropRef}
      id="notif-dropdown"
      className="notif-dropdown"
      style={{ top: dropPos.top, right: dropPos.right }}
    >
      {/* Header */}
      <div className="notif-header">
        <div className="notif-header-left">
          <span className="notif-header-title">Thông báo</span>
          {unreadCount > 0 && (
            <span className="notif-header-badge">{unreadCount}</span>
          )}
        </div>
        <div className="notif-header-actions">
          {unreadCount > 0 && (
            <button className="notif-action-btn" onClick={markAllRead}>
              Đọc tất cả
            </button>
          )}
          {notifications.length > 0 && (
            <button className="notif-action-btn notif-clear-btn" onClick={clearAll}>
              Xóa
            </button>
          )}
        </div>
      </div>

      {/* List */}
      <div className="notif-list">
        {notifications.length === 0 ? (
          <div className="notif-empty">
            <div className="notif-empty-circle">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
              </svg>
            </div>
            <p className="notif-empty-title">Không có thông báo</p>
            <p className="notif-empty-sub">Bạn đã cập nhật tất cả!</p>
          </div>
        ) : (
          notifications.map((n, idx) => (
            <div
              key={n.id}
              id={`notif-item-${n.id}`}
              className={`notif-item${n.read ? ' read' : ' unread'}`}
              onClick={() => handleClick(n)}
              style={{ animationDelay: `${idx * 25}ms` }}
            >
              <div className="notif-item-accent"
                style={{ background: TYPE_COLOR[n.type] }} />
              <div className="notif-item-icon"
                style={{ background: `color-mix(in srgb, ${TYPE_COLOR[n.type]} 15%, transparent)` }}>
                <AppIcon symbol={TYPE_ICON[n.type] || "🔔"} />
              </div>
              <div className="notif-item-content">
                <div className="notif-item-title">{n.title}</div>
                <div className="notif-item-body">{n.body}</div>
                <div className="notif-item-time">{formatTime(n.createdAt)}</div>
              </div>
              {!n.read && (
                <div className="notif-unread-dot"
                  style={{ background: TYPE_COLOR[n.type] }} />
              )}
            </div>
          ))
        )}
      </div>

      {notifications.length > 5 && (
        <div className="notif-footer">
          {notifications.length} thông báo · {unreadCount} chưa đọc
        </div>
      )}
    </div>
  )

  // ─── Render ────────────────────────────────────────────────
  return (
    <div className="notif-wrapper">
      <button
        ref={bellRef}
        id="btn-notifications"
        className={`notif-bell-btn${open ? ' active' : ''}${unreadCount > 0 ? ' has-notif' : ''}`}
        onClick={toggleDropdown}
        title={`Thông báo${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
      >
        {unreadCount > 0 && <span className="notif-ripple" />}
        <span className="notif-bell-icon"><AppIcon symbol="🔔" /></span>
        {unreadCount > 0 && (
          <span className="notif-badge" id="notif-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Portal: render dropdown vào document.body để thoát sidebar clipping */}
      {open && createPortal(dropdown, document.body)}
    </div>
  )
}

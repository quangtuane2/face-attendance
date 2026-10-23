import { useState } from 'react'
import { Menu, X, ChevronRight, Landmark } from 'lucide-react'
import AppIcon from './components/AppIcon'
import { Routes, Route, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import CheckInPage from './pages/CheckInPage'
import EmployeesPage from './pages/EmployeesPage'
import EnrollFacePage from './pages/EnrollFacePage'
import DepartmentsPage from './pages/DepartmentsPage'
import ShiftsPage from './pages/ShiftsPage'
import WorkdaysPage from './pages/WorkdaysPage'
import TasksPage from './pages/TasksPage'
import UsersPage from './pages/UsersPage'
import MeetingsPage from './pages/MeetingsPage'
import MeetingRoomPage from './pages/MeetingRoomPage'
import KpiPage from './pages/KpiPage'
import AIChatBot from './components/AIChatBot'
import NotificationBell from './components/NotificationBell'
import { NotificationProvider } from './context/NotificationContext'

// Helpers
type Role = 'ADMIN' | 'TRUONG_PHONG' | 'PHO_PHONG' | 'CHUYEN_VIEN'

const getUser = () => JSON.parse(localStorage.getItem('user') || '{}')
const getRole = (): Role => getUser().role || 'CHUYEN_VIEN'
const isLogged = () => !!localStorage.getItem('token')

// Tên hiển thị vai trò
const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Quản trị viên",
  TRUONG_PHONG: "Trưởng phòng",
  PHO_PHONG: "Phó phòng",
  CHUYEN_VIEN: "Chuyên viên",
}

// Route guard theo role
function ProtectedRoute({
  children,
  allowedRoles,
  noShell = false,
}: {
  children: React.ReactNode
  allowedRoles?: Role[]
  noShell?: boolean
}) {
  if (!isLogged()) return <Navigate to="/login" replace />
  const role = getRole()
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/tasks" replace />
  }
  if (noShell) return <>{children}</>
  return <AppShell>{children}</AppShell>
}

// Sidebar
function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const user = getUser()
  const role = getRole()

  const logout = () => {
    localStorage.clear()
    navigate('/login')
  }

  // Cấu hình menu theo role
  const allNavItems = [
    // TỔNG QUAN – chỉ ADMIN
    {
      to: '/', label: 'Tổng quan', icon: '📊', section: 'TỔNG QUAN',
      roles: ['ADMIN'] as Role[],
    },
    // Lịch sử chấm công – ADMIN + TRUONG_PHONG + PHO_PHONG
    {
      to: '/attendance', label: 'Chấm công & nghỉ phép', icon: '📋', section: 'TỔNG QUAN',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG', 'CHUYEN_VIEN'] as Role[],
    },
    // QUẢN LÝ – ADMIN + TRUONG_PHONG + PHO_PHONG
    {
      to: '/employees', label: 'Nhân viên', icon: '👥', section: 'QUẢN LÝ',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG'] as Role[],
    },
    {
      to: '/departments', label: 'Phòng ban', icon: '🏢', section: 'QUẢN LÝ',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG'] as Role[],
    },
    {
      to: '/shifts', label: 'Ca làm việc', icon: '⏰', section: 'QUẢN LÝ',
      roles: ['ADMIN'] as Role[],
    },
    // CÔNG VIỆC – tất cả role
    {
      to: '/tasks', label: 'Công việc', icon: '✅', section: 'CÔNG VIỆC',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG', 'CHUYEN_VIEN'] as Role[],
    },
    {
      to: '/meetings', label: 'Cuộc họp', icon: '📅', section: 'CÔNG VIỆC',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG', 'CHUYEN_VIEN'] as Role[],
    },
    {
      to: '/kpi', label: 'KPI nội bộ', icon: '🏆', section: 'CÔNG VIỆC',
      roles: ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG', 'CHUYEN_VIEN'] as Role[],
    },
    // HỆ THỐNG – chỉ ADMIN
    {
      to: '/users', label: 'Tài khoản', icon: '🔐', section: 'HỆ THỐNG',
      roles: ['ADMIN'] as Role[],
    },
  ]

  // Lọc menu theo role hiện tại
  const visibleItems = allNavItems.filter(item => item.roles.includes(role))

  // Lấy các section có ít nhất 1 item hiển thị
  const visibleSections = ['TỔNG QUAN', 'QUẢN LÝ', 'CÔNG VIỆC', 'HỆ THỐNG'].filter(sec =>
    visibleItems.some(item => item.section === sec)
  )

  return (
    <div className="app-layout"><a className="skip-link" href="#main-content">Đến nội dung chính</a>
      {/* Sidebar */}
      {menuOpen && <button className="sidebar-backdrop" aria-label="Đóng menu" onClick={() => setMenuOpen(false)} />}
      <aside id="app-sidebar" className={`sidebar ${menuOpen ? 'is-open' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon"><AppIcon symbol="🏛️" /></div>
          <div style={{ flex: 1 }}>
            <div className="sidebar-logo-text">CQ Quản lý</div>
            <div className="sidebar-logo-sub">Không gian làm việc</div>
          </div>
          <button className="mobile-menu-close btn btn-icon btn-secondary" aria-label="Đóng menu" onClick={() => setMenuOpen(false)}><X size={18} /></button>
        </div>

        <nav className="sidebar-nav">
          {visibleSections.map(section => (
            <div key={section}>
              <div className="nav-section-title">{section}</div>
              {visibleItems.filter(n => n.section === section).map(item => (
                <NavLink
                  onClick={() => setMenuOpen(false)}
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  id={`nav-${item.to.replace('/', '') || 'dashboard'}`}
                >
                  <span className="icon"><AppIcon symbol={item.icon} /></span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-info">
            <div className="avatar-circle">{user.fullName?.charAt(0) || 'U'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="font-semibold truncate text-sm">{user.fullName || 'Người dùng'}</div>
              <div className="text-xs text-muted">{ROLE_LABEL[role] || role}</div>
            </div>
            <button
              id="btn-logout"
              className="btn btn-icon btn-secondary"
              onClick={logout}
              title="Đăng xuất"
              style={{ flexShrink: 0 }}
            >
              <AppIcon symbol="🚪" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="app-workspace">
        <header className="app-topbar">
          <div className="breadcrumb">
            <button className="mobile-menu-toggle btn btn-icon btn-secondary" aria-label="Mở menu" aria-expanded={menuOpen} aria-controls="app-sidebar" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
            <Landmark size={16} /><span>Quản lý cơ quan</span><ChevronRight size={14} />
            <strong>{visibleItems.find(item => item.to === location.pathname)?.label || 'Hồ sơ nhân viên'}</strong>
          </div>
          <div className="topbar-actions"><span className="workspace-label">Không gian nội bộ</span><NotificationBell /></div>
        </header>
        <main id="main-content" className="main-content">{children}</main>
      </div>
    </div>
  )
}

// App Routes
export default function App() {
  const location = useLocation(); // Ép render lại khi chuyển route

  return (
    <NotificationProvider>
    <>
    <Routes>
      {/* Public – không cần đăng nhập */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/checkin" element={<CheckInPage />} />  {/* Kiosk chấm công */}

      {/* ADMIN only */}
      <Route path="/" element={
        <ProtectedRoute allowedRoles={['ADMIN']}>
          <DashboardPage />
        </ProtectedRoute>
      } />
      <Route path="/shifts" element={
        <ProtectedRoute allowedRoles={['ADMIN']}>
          <ShiftsPage />
        </ProtectedRoute>
      } />
      <Route path="/users" element={
        <ProtectedRoute allowedRoles={['ADMIN']}>
          <UsersPage />
        </ProtectedRoute>
      } />

      {/* ADMIN + TRUONG_PHONG + PHO_PHONG */}
      <Route path="/employees" element={
        <ProtectedRoute allowedRoles={['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG']}>
          <EmployeesPage />
        </ProtectedRoute>
      } />
      <Route path="/employees/:id/enroll" element={
        <ProtectedRoute allowedRoles={['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG']}>
          <EnrollFacePage />
        </ProtectedRoute>
      } />
      <Route path="/departments" element={
        <ProtectedRoute allowedRoles={['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG']}>
          <DepartmentsPage />
        </ProtectedRoute>
      } />
      <Route path="/attendance" element={
        <ProtectedRoute>
          <WorkdaysPage />
        </ProtectedRoute>
      } />

      {/* Tất cả role đã đăng nhập */}
      <Route path="/tasks" element={
        <ProtectedRoute>
          <TasksPage />
        </ProtectedRoute>
      } />
      <Route path="/meetings" element={
        <ProtectedRoute>
          <MeetingsPage />
        </ProtectedRoute>
      } />
      {/* Phòng họp video – fullscreen, không có sidebar */}
      <Route path="/meetings/:id/room" element={
        <ProtectedRoute noShell>
          <MeetingRoomPage />
        </ProtectedRoute>
      } />
      <Route path="/kpi" element={
        <ProtectedRoute>
          <KpiPage />
        </ProtectedRoute>
      } />
    </Routes>
    {/* AI Chatbot nổi – hiện trên mọi trang đã đăng nhập */}
    {localStorage.getItem('token') && <AIChatBot />}
  </>
  </NotificationProvider>
  )
}


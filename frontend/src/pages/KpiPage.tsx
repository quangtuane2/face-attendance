import { useEffect, useState } from 'react'
import { kpiApi, employeeApi, userApi, reportApi, downloadBlob } from '../services/api'

// Types
type PeriodStatus = 'OPEN' | 'EVALUATING' | 'CLOSED'
type KpiRank = 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'POOR'

interface KpiPeriod { id: number; name: string; periodType: string; startDate: string; endDate: string; status: PeriodStatus }
interface KpiScore  {
  id: number
  employee: { id: number; fullName: string; department?: { name: string } }
  attendanceScore: number; taskScore: number; peerReviewScore: number; managerScore: number
  totalScore: number; rank: KpiRank; calculatedAt: string
}

const RANK_MAP: Record<KpiRank, { label: string; color: string; bg: string; icon: string }> = {
  EXCELLENT: { label: 'Xuất sắc', color: '#059669', bg: '#d1fae5', icon: '🏆' },
  GOOD:      { label: 'Tốt',      color: '#6366f1', bg: '#eef2ff', icon: '⭐' },
  AVERAGE:   { label: 'Khá',      color: '#d97706', bg: '#fef3c7', icon: '📊' },
  POOR:      { label: 'Yếu',      color: '#dc2626', bg: '#fee2e2', icon: '⚠️' },
}

const STATUS_MAP: Record<PeriodStatus, { label: string; color: string }> = {
  OPEN:       { label: '🟢 Đang mở',       color: '#059669' },
  EVALUATING: { label: '🔄 Đang đánh giá', color: '#d97706' },
  CLOSED:     { label: '🔒 Đã đóng',       color: '#6b7280' },
}

type Role = 'ADMIN' | 'TRUONG_PHONG' | 'PHO_PHONG' | 'CHUYEN_VIEN'

const ROLE_RANK: Record<Role, number> = {
  ADMIN: 0, TRUONG_PHONG: 1, PHO_PHONG: 2, CHUYEN_VIEN: 3,
}

const getCurrentUser = () => JSON.parse(localStorage.getItem('user') || '{}')
const isManager = () => ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG'].includes(getCurrentUser().role)

export default function KpiPage() {
  const [periods,        setPeriods]       = useState<KpiPeriod[]>([])
  const [selectedPeriod, setSelectedPeriod] = useState<KpiPeriod | null>(null)
  const [scores,         setScores]        = useState<KpiScore[]>([])
  const [employees,      setEmployees]     = useState<any[]>([])
  const [users,          setUsers]         = useState<any[]>([])   // có role
  const [loading,        setLoading]       = useState(true)
  const [calculating,    setCalculating]   = useState(false)

  // Panel tabs
  const [activeTab, setActiveTab] = useState<'ranking' | 'peer' | 'period'>('ranking')

  // Peer review state
  const [peerRevieweeId, setPeerRevieweeId] = useState<number | ''>('')
  const [peerScore,      setPeerScore]      = useState(5)
  const [peerComment,    setPeerComment]    = useState('')
  const [submittingPeer, setSubmittingPeer] = useState(false)

  // Manager score state
  const [managerEmpId,   setManagerEmpId]  = useState<number | ''>('')
  const [managerScore,   setManagerScore]  = useState(80)
  const [savingManager,  setSavingManager] = useState(false)

  // Create period modal
  const [showModal,  setShowModal]  = useState(false)
  const [periodForm, setPeriodForm] = useState({ name: '', periodType: 'MONTHLY', startDate: '', endDate: '' })
  const [savingPeriod, setSavingPeriod] = useState(false)

  useEffect(() => {
    Promise.all([
      kpiApi.getPeriods(),
      employeeApi.getAll(),          // tất cả role cần biết danh sách NV
      userApi.getAll(),              // để biết role từng người
    ]).then(([pRes, eRes, uRes]) => {
        const ps = pRes.data as KpiPeriod[]
        setPeriods(ps)
        setEmployees(eRes.data as any[])
        setUsers(uRes.data as any[])
        if (ps.length > 0) loadPeriod(ps[0])
        setLoading(false)
      })
  }, [])

  const loadPeriod = async (period: KpiPeriod) => {
    setSelectedPeriod(period)
    const sRes = await kpiApi.getScores(period.id)
    setScores(sRes.data as KpiScore[])
  }

  const handleCalculate = async () => {
    if (!selectedPeriod) return
    if (!confirm(`Tính điểm KPI cho kỳ "${selectedPeriod.name}"?\nHệ thống sẽ tự động tính từ chấm công và công việc.`)) return
    setCalculating(true)
    try {
      await kpiApi.calculateAll(selectedPeriod.id)
      const sRes = await kpiApi.getScores(selectedPeriod.id)
      setScores(sRes.data as KpiScore[])
      const pRes = await kpiApi.getPeriods()
      const updated = (pRes.data as KpiPeriod[]).find(p => p.id === selectedPeriod.id)
      if (updated) { setPeriods(pRes.data as KpiPeriod[]); setSelectedPeriod(updated) }
      alert('✅ Đã tính điểm KPI thành công!')
    } catch {
      alert('Lỗi khi tính điểm KPI')
    } finally {
      setCalculating(false)
    }
  }

  const handleSubmitPeerReview = async () => {
    if (!selectedPeriod || !peerRevieweeId) { alert('Vui lòng chọn người để đánh giá'); return }
    const user = getCurrentUser()
    const reviewer = employees.find(e => e.fullName === user.fullName) || employees[0]
    if (!reviewer) { alert('Không tìm thấy thông tin nhân viên của bạn'); return }
    setSubmittingPeer(true)
    try {
      await kpiApi.submitPeerReview(selectedPeriod.id, {
        reviewerId: reviewer.id, revieweeId: peerRevieweeId,
        score: peerScore, comment: peerComment,
      })
      setPeerComment(''); alert('✅ Đã gửi đánh giá thành công!')
    } catch (e: any) {
      alert(e.response?.data?.error || 'Lỗi khi gửi đánh giá')
    } finally {
      setSubmittingPeer(false)
    }
  }

  const handleSetManagerScore = async () => {
    if (!selectedPeriod || !managerEmpId) { alert('Vui lòng chọn nhân viên'); return }
    setSavingManager(true)
    try {
      await kpiApi.setManagerScore(selectedPeriod.id, Number(managerEmpId), managerScore)
      const sRes = await kpiApi.getScores(selectedPeriod.id)
      setScores(sRes.data as KpiScore[])
      alert('✅ Đã lưu điểm cấp trên!')
    } finally {
      setSavingManager(false)
    }
  }

  const handleCreatePeriod = async () => {
    if (!periodForm.name || !periodForm.startDate || !periodForm.endDate) { alert('Vui lòng điền đầy đủ thông tin'); return }
    setSavingPeriod(true)
    try {
      await kpiApi.createPeriod(periodForm)
      const pRes = await kpiApi.getPeriods()
      setPeriods(pRes.data as KpiPeriod[])
      setShowModal(false)
      setPeriodForm({ name: '', periodType: 'MONTHLY', startDate: '', endDate: '' })
    } finally {
      setSavingPeriod(false)
    }
  }

  // Danh sách nhân viên có thể đánh giá: bỏ tên mình, lọc theo phân cấp vai trò
  const currentUser = getCurrentUser()
  const myEmployee  = employees.find(e => e.fullName === currentUser.fullName)
  const myRole      = (currentUser.role || 'CHUYEN_VIEN') as Role
  const myRank      = ROLE_RANK[myRole]

  const filteredReviewees = employees.filter(emp => {
    // Bỏ chính mình ra
    if (myEmployee && emp.id === myEmployee.id) return false
    // Tìm role của nhân viên này qua bảng users
    const empUser = users.find((u: any) => u.employee?.id === emp.id)
    const empRole = (empUser?.role || 'CHUYEN_VIEN') as Role
    const empRank = ROLE_RANK[empRole]
    // Chỉ giữ lại người có rank >= rank của mình (cấp dưới hoặc ngang cấp)
    return myRank <= empRank
  })

  const rankCounts = scores.reduce((acc, s) => {
    if (s.rank) acc[s.rank] = (acc[s.rank] || 0) + 1
    return acc
  }, {} as Record<KpiRank, number>)

  if (loading) return (
    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', paddingTop: 80 }}>⏳ Đang tải...</div>
  )

  return (
    <div style={{ padding: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>🏆 Đánh giá KPI</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>Tự động tính điểm từ chấm công + công việc + đánh giá đồng nghiệp</p>
        </div>
        {isManager() && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Tạo kỳ đánh giá</button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>

        {/* Left: Period list */}
        <div style={{ width: 240, flexShrink: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: 'var(--text-muted)' }}>KỲ ĐÁNH GIÁ</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {periods.length === 0 && (
              <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Chưa có kỳ đánh giá</div>
            )}
            {periods.map(p => (
              <div key={p.id} onClick={() => loadPeriod(p)} style={{
                padding: '10px 14px', borderRadius: 10, cursor: 'pointer',
                border: `1px solid ${selectedPeriod?.id === p.id ? '#6366f1' : 'var(--border)'}`,
                background: selectedPeriod?.id === p.id ? '#eef2ff' : 'var(--surface)',
                transition: 'all .15s',
              }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.startDate} → {p.endDate}</div>
                <div style={{ fontSize: 11, marginTop: 3, color: STATUS_MAP[p.status].color, fontWeight: 600 }}>
                  {STATUS_MAP[p.status].label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Main content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {!selectedPeriod ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
              Chọn một kỳ đánh giá để xem kết quả
            </div>
          ) : (
            <>
              {/* Period header */}
              <div style={{
                background: 'var(--surface)', border: '1px solid var(--border)',
                borderRadius: 12, padding: '14px 20px', marginBottom: 16,
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{selectedPeriod.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {selectedPeriod.startDate} → {selectedPeriod.endDate} · {scores.length} nhân viên
                  </div>
                </div>
                <span style={{ fontWeight: 600, fontSize: 12, color: STATUS_MAP[selectedPeriod.status].color }}>
                  {STATUS_MAP[selectedPeriod.status].label}
                </span>
                {isManager() && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => reportApi.exportKpiPdf(selectedPeriod.id).then(res => downloadBlob(res.data, 'Bao_Cao_KPI.pdf'))}
                      style={{ fontSize: 13 }}
                    >
                      📄 Xuất PDF
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={handleCalculate}
                      disabled={calculating}
                      style={{ fontSize: 13 }}
                    >
                      {calculating ? '⏳ Đang tính...' : '⚡ Tính điểm KPI'}
                    </button>
                  </div>
                )}
              </div>

              {/* Summary stats */}
              {scores.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
                  {(['EXCELLENT', 'GOOD', 'AVERAGE', 'POOR'] as KpiRank[]).map(rank => {
                    const info = RANK_MAP[rank]
                    return (
                      <div key={rank} style={{
                        background: info.bg, border: `1px solid ${info.color}33`,
                        borderRadius: 10, padding: '12px 16px', textAlign: 'center',
                      }}>
                        <div style={{ fontSize: 24 }}>{info.icon}</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: info.color }}>{rankCounts[rank] || 0}</div>
                        <div style={{ fontSize: 12, color: info.color, fontWeight: 600 }}>{info.label}</div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Tabs */}
              <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
                {[
                  { key: 'ranking', label: '🏅 Bảng xếp hạng' },
                  { key: 'peer',    label: '🤝 Đánh giá đồng nghiệp' },
                  ...(isManager() ? [{ key: 'period', label: '⚙️ Quản lý' }] : []),
                ].map(t => (
                  <button key={t.key}
                    onClick={() => setActiveTab(t.key as any)}
                    style={{
                      padding: '6px 14px', fontSize: 13, borderRadius: 8, cursor: 'pointer',
                      border: `1px solid ${activeTab === t.key ? '#6366f1' : 'var(--border)'}`,
                      background: activeTab === t.key ? '#6366f1' : 'var(--surface)',
                      color: activeTab === t.key ? '#fff' : 'var(--text)',
                      fontWeight: activeTab === t.key ? 600 : 400,
                    }}
                  >{t.label}</button>
                ))}
              </div>

              {/* Tab: Ranking */}
              {activeTab === 'ranking' && (
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
                  {scores.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
                      Chưa có điểm KPI. Nhấn <strong>"Tính điểm KPI tự động"</strong> để tính.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
                          {['#', 'Nhân viên', 'Chuyên cần (30%)', 'Task (40%)', 'Đồng nghiệp (15%)', 'Cấp trên (15%)', 'Tổng', 'Xếp loại'].map(h => (
                            <th key={h} style={{ padding: '10px 14px', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textAlign: 'left', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {scores.map((s, idx) => {
                          const rank = s.rank ? RANK_MAP[s.rank] : null
                          return (
                            <tr key={s.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background .1s' }}
                              onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--surface-2)'}
                              onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = ''}
                            >
                              <td style={{ padding: '10px 14px', fontWeight: 700, color: idx < 3 ? ['#f59e0b','#94a3b8','#cd7c54'][idx] : 'var(--text-muted)', fontSize: 14 }}>
                                {idx < 3 ? ['🥇','🥈','🥉'][idx] : idx + 1}
                              </td>
                              <td style={{ padding: '10px 14px' }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{s.employee.fullName}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.employee.department?.name || '—'}</div>
                              </td>
                              <ScoreCell value={s.attendanceScore} />
                              <ScoreCell value={s.taskScore} />
                              <ScoreCell value={s.peerReviewScore} />
                              <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
                                  <span style={{ fontWeight: 700, fontSize: 14 }}>{Number(s.managerScore).toFixed(1)}</span>
                                  {isManager() && (
                                    <button
                                      className="btn btn-secondary"
                                      style={{ fontSize: 10, padding: '2px 6px' }}
                                      onClick={() => { setManagerEmpId(s.employee.id); setManagerScore(Math.round(s.managerScore)); setActiveTab('period') }}
                                    >✎</button>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                                <span style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>{Number(s.totalScore).toFixed(1)}</span>
                              </td>
                              <td style={{ padding: '10px 14px' }}>
                                {rank ? (
                                  <span style={{
                                    fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 20,
                                    color: rank.color, background: rank.bg,
                                  }}>{rank.icon} {rank.label}</span>
                                ) : '—'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* Tab: Peer Review */}
              {activeTab === 'peer' && (
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                  <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>🤝 Đánh giá đồng nghiệp</h3>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 6px' }}>
                    Đánh giá trong kỳ <strong>{selectedPeriod.name}</strong>. Mỗi người chỉ đánh giá một lần (có thể cập nhật).
                  </p>
                  {/* Quy tắc phân cấp */}
                  <div style={{
                    fontSize: 12, color: '#6366f1', background: '#eef2ff', border: '1px solid #c7d2fe',
                    borderRadius: 8, padding: '8px 12px', marginBottom: 16,
                  }}>
                    ℹ️ <strong>Quy tắc:</strong>{' '}
                    {myRole === 'ADMIN' && 'Admin có thể đánh giá tất cả nhân viên.'}
                    {myRole === 'TRUONG_PHONG' && 'Trưởng phòng đánh giá được: Phó phòng và Chuyên viên.'}
                    {myRole === 'PHO_PHONG' && 'Phó phòng đánh giá được: Phó phòng khác và Chuyên viên.'}
                    {myRole === 'CHUYEN_VIEN' && 'Chuyên viên chỉ đánh giá được Chuyên viên khác (không đánh giá cấp trên).'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 480 }}>
                    <div>
                      <label className="form-label">
                        Người được đánh giá
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
                          ({filteredReviewees.length} người khả dụng)
                        </span>
                      </label>
                      <select className="form-control" value={peerRevieweeId}
                        onChange={e => setPeerRevieweeId(Number(e.target.value) || '')}>
                        <option value="">— Chọn người cần đánh giá —</option>
                        {filteredReviewees.map(e => {
                          const empUser = users.find((u: any) => u.employee?.id === e.id)
                          const roleLabel: Record<string, string> = {
                            ADMIN: 'Admin', TRUONG_PHONG: 'Trưởng phòng',
                            PHO_PHONG: 'Phó phòng', CHUYEN_VIEN: 'Chuyên viên',
                          }
                          const role = empUser?.role || 'CHUYEN_VIEN'
                          return (
                            <option key={e.id} value={e.id}>
                              {e.fullName} – {roleLabel[role] || role}
                            </option>
                          )
                        })}
                      </select>
                      {filteredReviewees.length === 0 && (
                        <div style={{ fontSize: 12, color: '#d97706', marginTop: 4 }}>
                          ⚠️ Không có đồng nghiệp nào để đánh giá theo quy tắc phân cấp.
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="form-label">Đánh giá: <strong style={{ color: '#d97706' }}>{'★'.repeat(peerScore)}{'☆'.repeat(5 - peerScore)}</strong> ({peerScore}/5 sao)</label>
                      <input type="range" min={1} max={5} value={peerScore}
                        onChange={e => setPeerScore(Number(e.target.value))}
                        style={{ width: '100%', accentColor: '#d97706' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                        <span>Yếu</span><span>Trung bình</span><span>Tốt</span><span>Khá</span><span>Xuất sắc</span>
                      </div>
                    </div>
                    <div>
                      <label className="form-label">Nhận xét (không bắt buộc)</label>
                      <textarea className="form-control" rows={3} style={{ resize: 'vertical' }}
                        placeholder="Nhận xét về thái độ, năng lực, sự phối hợp..."
                        value={peerComment} onChange={e => setPeerComment(e.target.value)} />
                    </div>
                    <button className="btn btn-primary" onClick={handleSubmitPeerReview}
                      disabled={submittingPeer || filteredReviewees.length === 0}>
                      {submittingPeer ? '⏳ Đang gửi...' : '✅ Gửi đánh giá'}
                    </button>
                  </div>
                </div>
              )}


              {/* Tab: Manager controls */}
              {activeTab === 'period' && isManager() && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Nhập điểm cấp trên */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                    <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700 }}>👔 Nhập điểm cấp trên (15%)</h3>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <label className="form-label">Nhân viên</label>
                        <select className="form-control" value={managerEmpId}
                          onChange={e => setManagerEmpId(Number(e.target.value) || '')}>
                          <option value="">— Chọn nhân viên —</option>
                          {employees.map(e => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                        </select>
                      </div>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <label className="form-label">Điểm cấp trên: <strong style={{ color: '#6366f1' }}>{managerScore}</strong>/100</label>
                        <input type="range" min={0} max={100} step={5} value={managerScore}
                          onChange={e => setManagerScore(Number(e.target.value))}
                          style={{ width: '100%', accentColor: '#6366f1' }} />
                      </div>
                      <button className="btn btn-primary" onClick={handleSetManagerScore} disabled={savingManager}>
                        {savingManager ? '⏳...' : '💾 Lưu điểm'}
                      </button>
                    </div>
                  </div>

                  {/* Quản lý trạng thái kỳ */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
                    <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700 }}>⚙️ Trạng thái kỳ đánh giá</h3>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {(['OPEN', 'EVALUATING', 'CLOSED'] as PeriodStatus[])
                        .filter(s => s !== selectedPeriod.status)
                        .map(s => (
                          <button key={s} className="btn btn-secondary"
                            style={{ fontSize: 13, color: STATUS_MAP[s].color, borderColor: STATUS_MAP[s].color }}
                            onClick={async () => {
                              await kpiApi.updatePeriodStatus(selectedPeriod.id, s)
                              const pRes = await kpiApi.getPeriods()
                              setPeriods(pRes.data as KpiPeriod[])
                              const updated = (pRes.data as KpiPeriod[]).find(p => p.id === selectedPeriod.id)
                              if (updated) setSelectedPeriod(updated)
                            }}
                          >→ {STATUS_MAP[s].label}</button>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal tạo kỳ */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--surface)', borderRadius: 16, padding: '28px 32px', width: '100%', maxWidth: 460, boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 18, fontWeight: 700 }}>➕ Tạo kỳ đánh giá KPI</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="form-label">Tên kỳ <span style={{ color: '#dc2626' }}>*</span></label>
                <input className="form-control" placeholder="Vd: Tháng 8/2026, Quý III/2026..."
                  value={periodForm.name} onChange={e => setPeriodForm({ ...periodForm, name: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Loại kỳ</label>
                <select className="form-control" value={periodForm.periodType}
                  onChange={e => setPeriodForm({ ...periodForm, periodType: e.target.value })}>
                  <option value="MONTHLY">Hàng tháng</option>
                  <option value="QUARTERLY">Hàng quý</option>
                  <option value="YEARLY">Hàng năm</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="form-label">Từ ngày <span style={{ color: '#dc2626' }}>*</span></label>
                  <input type="date" className="form-control" value={periodForm.startDate}
                    onChange={e => setPeriodForm({ ...periodForm, startDate: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Đến ngày <span style={{ color: '#dc2626' }}>*</span></label>
                  <input type="date" className="form-control" value={periodForm.endDate}
                    onChange={e => setPeriodForm({ ...periodForm, endDate: e.target.value })} />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24 }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)} disabled={savingPeriod}>Hủy</button>
              <button className="btn btn-primary" onClick={handleCreatePeriod} disabled={savingPeriod}>
                {savingPeriod ? '⏳ Đang lưu...' : '✅ Tạo kỳ đánh giá'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ScoreCell({ value }: { value: number }) {
  const v = Number(value) || 0
  const color = v >= 80 ? '#059669' : v >= 60 ? '#6366f1' : v >= 40 ? '#d97706' : '#dc2626'
  return (
    <td style={{ padding: '10px 14px', textAlign: 'center' }}>
      <div style={{ fontWeight: 700, fontSize: 14, color }}>{v.toFixed(1)}</div>
      <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, marginTop: 3, minWidth: 50 }}>
        <div style={{ width: `${Math.min(100, v)}%`, height: '100%', background: color, borderRadius: 2 }} />
      </div>
    </td>
  )
}

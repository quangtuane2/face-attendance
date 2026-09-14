import { useState, useRef, useEffect } from 'react'
import { aiApi } from '../services/api'

// Types
interface Message {
  role: 'user' | 'ai'
  text: string
  timestamp: Date
}

// Helpers 
const getCurrentUser = () => JSON.parse(localStorage.getItem('user') || '{}')

// Simple markdown → HTML (hỗ trợ bold, italic, lists, headings)
function renderMarkdown(text: string): string {
  return text
    .replace(/^### (.+)$/gm, '<h3 style="margin:10px 0 4px;font-size:13px;font-weight:700">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 style="margin:12px 0 6px;font-size:14px;font-weight:800">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 style="margin:14px 0 8px;font-size:15px;font-weight:800">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li style="margin-left:16px;margin-bottom:2px">$1</li>')
    .replace(/(<li.*<\/li>)/gs, '<ul style="margin:4px 0;padding:0">$1</ul>')
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>')
}

// Suggested questions by role
const SUGGESTIONS: Record<string, string[]> = {
  ADMIN: [
    'Thống kê nhân viên đi muộn tháng này',
    'Hướng dẫn tạo kỳ đánh giá KPI',
    'Soạn thông báo họp toàn cơ quan',
  ],
  TRUONG_PHONG: [
    'Tóm tắt tình hình công việc phòng tôi',
    'Soạn tờ trình đề xuất kế hoạch',
    'Hướng dẫn đánh giá KPI nhân viên',
  ],
  PHO_PHONG: [
    'Cách giao việc hiệu quả cho chuyên viên',
    'Mẫu biên bản cuộc họp phòng ban',
    'Quy trình xử lý task quá hạn',
  ],
  CHUYEN_VIEN: [
    'Cách cập nhật tiến độ công việc',
    'Soạn báo cáo công việc tuần',
    'Hướng dẫn tham gia cuộc họp trực tuyến',
  ],
}

export default function AIChatBot() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [hasError, setHasError] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const user = getCurrentUser()
  const sessionId = user.username || 'anonymous'
  const userRole = user.role || 'CHUYEN_VIEN'
  const suggestions = SUGGESTIONS[userRole] || SUGGESTIONS.CHUYEN_VIEN

  // Scroll xuống cuối khi có tin nhắn mới
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Focus input khi mở chat
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100)
      if (messages.length === 0) {
        setMessages([{
          role: 'ai',
          text: `Xin chào **${user.fullName || 'bạn'}**! 👋\n\nTôi là trợ lý AI của hệ thống. Tôi có thể giúp bạn:\n- 📝 Soạn thảo văn bản hành chính\n- 📊 Tra cứu thông tin nội bộ\n- 📋 Tóm tắt biên bản cuộc họp\n- ❓ Hỏi đáp về quy trình, nghiệp vụ\n\nBạn cần hỗ trợ gì?`,
          timestamp: new Date(),
        }])
      }
    }
  }, [open])

  const sendMessage = async (text?: string) => {
    const msg = (text || input).trim()
    if (!msg || loading) return

    setInput('')
    setHasError(false)
    setMessages(prev => [...prev, { role: 'user', text: msg, timestamp: new Date() }])
    setLoading(true)

    try {
      const res = await aiApi.chat(sessionId, msg, userRole)
      setMessages(prev => [...prev, {
        role: 'ai',
        text: res.data.reply,
        timestamp: new Date(),
      }])
    } catch (e: any) {
      const errMsg = e.response?.data?.detail || 'Không kết nối được với AI. Vui lòng thử lại sau.'
      setMessages(prev => [...prev, {
        role: 'ai',
        text: `⚠️ ${errMsg}`,
        timestamp: new Date(),
      }])
      setHasError(true)
    } finally {
      setLoading(false)
    }
  }

  const clearChat = async () => {
    try {
      await aiApi.clearChat(sessionId)
    } catch { /* ignore */ }
    setMessages([])
    setTimeout(() => {
      setMessages([{
        role: 'ai',
        text: 'Đã bắt đầu cuộc trò chuyện mới! Tôi có thể giúp gì cho bạn?',
        timestamp: new Date(),
      }])
    }, 100)
  }

  const formatTime = (d: Date) =>
    d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 9999,
          width: 56, height: 56, borderRadius: '50%', border: 'none',
          background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
          color: '#fff', fontSize: 24, cursor: 'pointer',
          boxShadow: '0 4px 20px rgba(99,102,241,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform .2s, box-shadow .2s',
        }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(1.1)'
            ; (e.currentTarget as HTMLElement).style.boxShadow = '0 6px 28px rgba(99,102,241,0.7)'
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(1)'
            ; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 20px rgba(99,102,241,0.5)'
        }}
        title="Trợ lý AI"
      >
        {open ? '✕' : '🤖'}
      </button>

      {/* Chat panel */}
      {open && (
        <div style={{
          position: 'fixed', bottom: 90, right: 24, zIndex: 9998,
          width: 380, height: 580,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
          animation: 'slideUp .2s ease',
        }}>

          {/* Header */}
          <div style={{
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            padding: '14px 16px',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'rgba(255,255,255,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18,
            }}>🤖</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#fff' }}>Trợ lý AI</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.8)' }}>
                Powered by Google Gemini
              </div>
            </div>
            <button
              onClick={clearChat}
              title="Cuộc trò chuyện mới"
              style={{
                background: 'rgba(255,255,255,0.2)', border: 'none',
                color: '#fff', borderRadius: 8, padding: '4px 8px',
                cursor: 'pointer', fontSize: 11, fontWeight: 600,
              }}
            >🔄 Mới</button>
          </div>

          {/* Messages */}
          <div style={{
            flex: 1, overflowY: 'auto', padding: '12px 14px',
            display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            {messages.map((msg, i) => (
              <div key={i} style={{
                display: 'flex',
                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
              }}>
                {msg.role === 'ai' && (
                  <div style={{
                    width: 28, height: 28, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, marginRight: 6, flexShrink: 0, alignSelf: 'flex-end',
                  }}>🤖</div>
                )}
                <div style={{ maxWidth: '80%' }}>
                  <div style={{
                    padding: '8px 12px', borderRadius: msg.role === 'user'
                      ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                    background: msg.role === 'user'
                      ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                      : 'var(--surface-2)',
                    color: msg.role === 'user' ? '#fff' : 'var(--text)',
                    fontSize: 13, lineHeight: 1.5,
                    border: msg.role === 'ai' ? '1px solid var(--border)' : 'none',
                  }}>
                    {msg.role === 'ai' ? (
                      <div dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.text) }} />
                    ) : (
                      msg.text
                    )}
                  </div>
                  <div style={{
                    fontSize: 10, color: 'var(--text-muted)',
                    textAlign: msg.role === 'user' ? 'right' : 'left',
                    marginTop: 2, paddingInline: 4,
                  }}>{formatTime(msg.timestamp)}</div>
                </div>
              </div>
            ))}

            {/* Loading indicator */}
            {loading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 28, height: 28, borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13,
                }}>🤖</div>
                <div style={{
                  padding: '8px 14px', borderRadius: '14px 14px 14px 4px',
                  background: 'var(--surface-2)', border: '1px solid var(--border)',
                }}>
                  <span style={{ display: 'inline-flex', gap: 4 }}>
                    {[0, 1, 2].map(i => (
                      <span key={i} style={{
                        width: 6, height: 6, borderRadius: '50%',
                        background: '#6366f1', display: 'inline-block',
                        animation: `bounce 1s ease ${i * 0.15}s infinite`,
                      }} />
                    ))}
                  </span>
                </div>
              </div>
            )}

            {/* Suggestions (chỉ hiện khi có ít hơn 2 tin nhắn user) */}
            {messages.filter(m => m.role === 'user').length === 0 && !loading && (
              <div style={{ marginTop: 4 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  💡 Gợi ý nhanh:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {suggestions.map(s => (
                    <button key={s} onClick={() => sendMessage(s)} style={{
                      textAlign: 'left', background: 'var(--surface-2)',
                      border: '1px solid var(--border)', borderRadius: 8,
                      padding: '6px 10px', cursor: 'pointer',
                      fontSize: 12, color: '#6366f1', fontWeight: 500,
                      transition: 'background .15s',
                    }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = '#eef2ff'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--surface-2)'}
                    >{s}</button>
                  ))}
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div style={{
            padding: '10px 12px',
            borderTop: '1px solid var(--border)',
            display: 'flex', gap: 8, alignItems: 'flex-end',
          }}>
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
              placeholder="Nhập câu hỏi... (Enter để gửi)"
              disabled={loading}
              style={{
                flex: 1, padding: '8px 12px', borderRadius: 10,
                border: '1px solid var(--border)', background: 'var(--surface-2)',
                color: 'var(--text)', fontSize: 13, outline: 'none',
                fontFamily: 'inherit',
              }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              style={{
                padding: '8px 14px', borderRadius: 10, border: 'none',
                background: input.trim() && !loading
                  ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                  : 'var(--border)',
                color: input.trim() && !loading ? '#fff' : 'var(--text-muted)',
                cursor: input.trim() && !loading ? 'pointer' : 'not-allowed',
                fontSize: 16, fontWeight: 600, transition: 'all .15s',
              }}
            >➤</button>
          </div>
        </div>
      )}

      {/* CSS animations */}
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50%       { transform: translateY(-5px); }
        }
      `}</style>
    </>
  )
}

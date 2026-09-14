"""
ai_chat_service.py - Google Gemini AI Chatbot service (dùng google-genai SDK mới)
Tích hợp vào FastAPI để cung cấp endpoint /chat
"""
import os
import logging
from typing import Optional
from google import genai
from google.genai import types

logger = logging.getLogger(__name__)

# System prompt cho trợ lý AI của cơ quan nhà nước
SYSTEM_PROMPT = """Bạn là trợ lý AI thông minh của Hệ thống Quản lý Cơ quan Nhà nước.

## Vai trò của bạn:
- Hỗ trợ cán bộ, công chức trong công việc hàng ngày
- Trả lời câu hỏi về quy trình, quy định nội bộ
- Hỗ trợ soạn thảo văn bản hành chính (công văn, tờ trình, báo cáo...)
- Tóm tắt nội dung cuộc họp, biên bản
- Tra cứu và phân tích thông tin từ dữ liệu nội bộ

## Hệ thống gồm các module:
- **Chấm công AI**: Nhận diện khuôn mặt, xem lịch sử chấm công
- **Quản lý công việc**: Kanban board, giao việc, theo dõi tiến độ
- **Cuộc họp trực tuyến**: Lên lịch, video call qua Jitsi, biên bản
- **Đánh giá KPI**: Tính điểm tự động từ chuyên cần + task + đồng nghiệp + cấp trên

## Phong cách trả lời:
- Sử dụng tiếng Việt, lịch sự và chuyên nghiệp
- Câu trả lời súc tích, rõ ràng, có cấu trúc
- Dùng markdown (bullet points, heading, bold) để trình bày
- Nếu được yêu cầu soạn văn bản, soạn theo đúng thể thức hành chính Việt Nam
- Nếu không biết thì nói thẳng, không bịa đặt

## Lưu ý quan trọng:
- KHÔNG tiết lộ thông tin nhạy cảm ngoài phạm vi cho phép
- Khi được cung cấp context về cuộc họp/công việc, hãy phân tích dựa trên đó
- Luôn nhận biết vai trò người dùng (Admin, Trưởng phòng, Phó phòng, Chuyên viên)
"""

MODEL_NAME = "gemini-3.6-flash"


class AIChatService:
    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("GEMINI_API_KEY không được để trống")
        self.client = genai.Client(api_key=api_key)
        # Lưu lịch sử hội thoại theo session (in-memory)
        self._histories: dict[str, list] = {}
        logger.info(f"AI Chat Service initialized with {MODEL_NAME}")

    def get_history(self, session_id: str) -> list:
        return self._histories.get(session_id, [])

    def clear_session(self, session_id: str):
        """Xóa lịch sử hội thoại"""
        self._histories.pop(session_id, None)
        logger.info(f"Cleared chat session: {session_id}")

    def chat(self, session_id: str, message: str, context: Optional[str] = None) -> str:
        """
        Gửi tin nhắn và nhận phản hồi từ AI, giữ lịch sử hội thoại.
        """
        history = self.get_history(session_id)

        # Đính kèm context nếu có
        if context:
            full_message = f"[NGỮ CẢNH HỆ THỐNG]\n{context}\n\n[CÂU HỎI]\n{message}"
        else:
            full_message = message

        # Gọi Gemini với lịch sử hội thoại
        response = self.client.models.generate_content(
            model=MODEL_NAME,
            contents=history + [{"role": "user", "parts": [{"text": full_message}]}],
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                temperature=0.7,
                max_output_tokens=2048,
            ),
        )

        reply_text = response.text

        # Cập nhật lịch sử
        self._histories[session_id] = history + [
            {"role": "user",  "parts": [{"text": full_message}]},
            {"role": "model", "parts": [{"text": reply_text}]},
        ]
        # Giới hạn lịch sử 20 lượt để tránh quá dài
        if len(self._histories[session_id]) > 40:
            self._histories[session_id] = self._histories[session_id][-40:]

        return reply_text


def summarize_meeting(api_key: str, meeting_title: str, notes: str) -> str:
    """
    Tóm tắt biên bản cuộc họp bằng AI (không cần session)
    """
    client = genai.Client(api_key=api_key)
    prompt = f"""Hãy tóm tắt biên bản cuộc họp sau theo cấu trúc rõ ràng:

## 📋 Tóm tắt cuộc họp: {meeting_title}

### 1. Chủ đề chính
(Tóm tắt 1-2 câu về nội dung cuộc họp)

### 2. Các điểm chính đã thảo luận
(Liệt kê bullet points)

### 3. Kết luận & Quyết định
(Những gì đã được thống nhất, quyết định)

### 4. Nhiệm vụ được giao
(Ai làm gì, deadline nếu có)

---
**Nội dung biên bản gốc:**
{notes}
"""

    try:
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.3, max_output_tokens=1500),
        )
        return response.text
    except Exception as e:
        logger.error(f"Summarize error: {e}")
        return f"Không thể tóm tắt: {str(e)}"


# Singleton instance
_chat_service: Optional[AIChatService] = None


def get_chat_service() -> Optional[AIChatService]:
    """Lấy AI chat service, trả về None nếu chưa cấu hình API key"""
    global _chat_service
    if _chat_service is None:
        api_key = os.getenv("GEMINI_API_KEY", "")
        if api_key:
            try:
                _chat_service = AIChatService(api_key)
            except Exception as e:
                logger.error(f"Failed to init AI Chat Service: {e}")
    return _chat_service

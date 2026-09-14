import logging
import os
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Load .env file (GEMINI_API_KEY, etc.)
load_dotenv()

from app.face_service import get_face_service
from app.ai_chat_service import get_chat_service, summarize_meeting

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Khởi tạo model khi server start
    logger.info("Initializing Face Recognition Service...")
    get_face_service()
    logger.info("Face Recognition Service ready!")

    # Thử khởi tạo AI Chat Service
    api_key = os.getenv("GEMINI_API_KEY", "")
    if api_key:
        svc = get_chat_service()
        if svc:
            logger.info("AI Chat Service (Gemini) ready!")
        else:
            logger.warning("AI Chat Service failed to initialize")
    else:
        logger.warning("GEMINI_API_KEY not set — AI Chat will be disabled")

    yield
    logger.info("Shutting down services")


app = FastAPI(
    title="Smart Office AI Service",
    description="Face Recognition + AI Chatbot (Gemini) cho Hệ thống Quản lý Cơ quan Nhà nước",
    version="2.0.0",
    lifespan=lifespan
)

# CORS — cho phép Spring Boot và Frontend gọi vào
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8080",   # Spring Boot
        "http://localhost:5173",   # Vite dev
        "http://localhost:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


#  Health check 

@app.get("/health", tags=["System"])
async def health_check():
    api_key_set = bool(os.getenv("GEMINI_API_KEY", ""))
    return {
        "status": "ok",
        "face_service": "buffalo_sc",
        "ai_chat": "gemini-3.6-flash" if api_key_set else "disabled (no API key)",
    }


#  Face Recognition endpoints 

@app.post("/enroll/{employee_id}", tags=["Face"])
async def enroll_face(
    employee_id: str,
    image: UploadFile = File(..., description="Ảnh khuôn mặt nhân viên (jpg/png)")
):
    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File phải là ảnh (jpg, png, webp)")
    image_bytes = await image.read()
    service = get_face_service()
    result = service.enroll_face(employee_id, image_bytes)
    if not result["success"]:
        raise HTTPException(status_code=422, detail=result["message"])
    return result


@app.post("/recognize", tags=["Face"])
async def recognize_face(
    image: UploadFile = File(..., description="Frame ảnh từ webcam")
):
    if not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File phải là ảnh")
    image_bytes = await image.read()
    service = get_face_service()
    return service.recognize_face(image_bytes)


@app.delete("/enroll/{employee_id}", tags=["Face"])
async def delete_face(employee_id: str):
    service = get_face_service()
    return service.delete_face(employee_id)


#  AI Chatbot endpoints 

class ChatRequest(BaseModel):
    session_id: str          # username hoặc user ID để nhớ lịch sử hội thoại
    message: str             # Câu hỏi từ người dùng
    context: Optional[str] = None   # Ngữ cảnh bổ sung (nội dung họp, task...)
    user_role: Optional[str] = None # Role của user để AI điều chỉnh phản hồi

class ChatResponse(BaseModel):
    reply: str
    session_id: str

class SummarizeRequest(BaseModel):
    meeting_title: str
    notes: str

class SummarizeResponse(BaseModel):
    summary: str


@app.post("/chat", response_model=ChatResponse, tags=["AI Chat"])
async def chat(req: ChatRequest):
    """
    Chat với AI Gemini. Nhớ lịch sử hội thoại theo session_id.
    """
    service = get_chat_service()
    if not service:
        raise HTTPException(
            status_code=503,
            detail="AI Chat chưa được cấu hình. Vui lòng set GEMINI_API_KEY trong file .env"
        )

    # Thêm role vào context nếu có
    context = req.context or ""
    if req.user_role:
        role_map = {
            "ADMIN": "Admin hệ thống",
            "TRUONG_PHONG": "Trưởng phòng",
            "PHO_PHONG": "Phó phòng",
            "CHUYEN_VIEN": "Chuyên viên",
        }
        role_label = role_map.get(req.user_role, req.user_role)
        context = f"[Người dùng có vai trò: {role_label}]\n{context}".strip()

    try:
        reply = service.chat(req.session_id, req.message, context or None)
        return ChatResponse(reply=reply, session_id=req.session_id)
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=f"Lỗi AI: {str(e)}")


@app.delete("/chat/{session_id}", tags=["AI Chat"])
async def clear_chat(session_id: str):
    """Xóa lịch sử hội thoại, bắt đầu cuộc trò chuyện mới"""
    service = get_chat_service()
    if service:
        service.clear_session(session_id)
    return {"message": f"Đã xóa lịch sử hội thoại cho session {session_id}"}


@app.post("/meetings/summarize", response_model=SummarizeResponse, tags=["AI Chat"])
async def summarize_meeting_notes(req: SummarizeRequest):
    """
    Tóm tắt biên bản cuộc họp bằng AI.
    Gọi từ MeetingsPage khi nhấn nút 'Tóm tắt AI'.
    """
    api_key = os.getenv("GEMINI_API_KEY", "")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="AI Chat chưa được cấu hình. Vui lòng set GEMINI_API_KEY"
        )

    if not req.notes or len(req.notes.strip()) < 10:
        raise HTTPException(status_code=400, detail="Biên bản quá ngắn để tóm tắt")

    try:
        summary = summarize_meeting(api_key, req.meeting_title, req.notes)
        return SummarizeResponse(summary=summary)
    except Exception as e:
        logger.error(f"Summarize error: {e}")
        raise HTTPException(status_code=500, detail=f"Lỗi tóm tắt: {str(e)}")


# Run
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)

# Hướng dẫn làm việc với project

Các nguyên tắc này áp dụng khi phân tích, sửa hoặc mở rộng mã nguồn của project. Kết hợp chúng với yêu cầu cụ thể của người dùng và các hướng dẫn có mức ưu tiên cao hơn.

## 1. Suy nghĩ trước khi sửa

- Đọc các file và luồng liên quan trước khi chọn cách làm.
- Nêu giả định khi chúng ảnh hưởng đến phạm vi hoặc hành vi.
- Nếu có nhiều cách hiểu dẫn đến kết quả khác nhau, hãy chỉ ra lựa chọn và hỏi khi cần; không tự âm thầm quyết định.
- Nếu thấy cách đơn giản hơn đáp ứng đủ yêu cầu, ưu tiên cách đó và giải thích ngắn gọn trade-off đáng kể.

## 2. Ưu tiên giải pháp đơn giản

- Chỉ thêm chức năng người dùng yêu cầu; tránh thiết kế dự phòng hoặc cấu hình chưa có nhu cầu.
- Không tạo abstraction cho một chỗ dùng nếu chưa có lý do rõ ràng.
- Bám theo cấu trúc, convention và cách xử lý hiện có của project.
- Tránh mở rộng một thay đổi nhỏ thành refactor lớn.

## 3. Thay đổi có chủ đích

- Chỉ sửa các phần cần thiết để hoàn thành yêu cầu.
- Không định dạng lại, xóa code cũ hoặc sửa comment ở khu vực không liên quan.
- Giữ nguyên hợp đồng API, schema và dữ liệu hiện hữu, trừ khi yêu cầu cần thay đổi chúng.
- Không ghi đè thay đổi có sẵn của người dùng. Mọi thay đổi tạo ra phải giải thích được bằng yêu cầu hiện tại.
- Nếu phát hiện vấn đề ngoài phạm vi, báo lại thay vì tự sửa lan rộng.

## 4. Xác định và kiểm tra kết quả

- Với việc nhiều bước, nêu ngắn gọn kết quả cần đạt và cách nhận biết đã đạt.
- Sau khi sửa, xem lại diff và thực hiện kiểm tra phù hợp với phạm vi, môi trường và yêu cầu hiện tại.
- Không tự ý thêm hoặc chạy test khi người dùng chưa yêu cầu; nếu thiếu cách kiểm tra phù hợp, nói rõ giới hạn đó.
- Chỉ báo những kiểm tra thực sự đã chạy và kết quả quan sát được.

## Bối cảnh kỹ thuật

- `frontend/`: React, TypeScript và Vite.
- `backend-java/`: Spring Boot, xử lý API, xác thực và nghiệp vụ; kết nối MySQL.
- `python-ai/`: FastAPI và InsightFace cho nhận diện khuôn mặt; backend Java gọi dịch vụ này.
- Khi mở rộng luồng mobile hoặc camera, kiểm tra cả phân quyền, hợp đồng API và luồng xử lý ảnh hiện có; không mặc định chuyển mô hình AI sang thiết bị.

Nguồn cảm hứng: [Karpathy-Inspired Claude Code Guidelines](https://github.com/multica-ai/andrej-karpathy-skills) (Think Before Coding, Simplicity First, Surgical Changes, Goal-Driven Execution), được chuyển thành hướng dẫn phù hợp cho Codex và project này.

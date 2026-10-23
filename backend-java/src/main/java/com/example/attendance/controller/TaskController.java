package com.example.attendance.controller;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.example.attendance.entity.Task;
import com.example.attendance.entity.TaskComment;
import com.example.attendance.repository.DepartmentRepository;
import com.example.attendance.repository.EmployeeRepository;
import com.example.attendance.repository.TaskCommentRepository;
import com.example.attendance.repository.TaskRepository;
import com.example.attendance.service.NotificationService;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {
    @Autowired private com.example.attendance.service.AccessScope access;

    @Autowired private TaskRepository taskRepository;
    @Autowired private TaskCommentRepository taskCommentRepository;
    @Autowired private EmployeeRepository employeeRepository;
    @Autowired private DepartmentRepository departmentRepository;
    @Autowired private NotificationService notificationService;

    //  DTO nội bộ
    record TaskRequest(
        String title,
        String description,
        String taskType,
        String priority,
        String status,
        Long   creatorId,
        Long   assigneeId,
        Long   departmentId,
        String startDate,     // "yyyy-MM-dd"
        String dueDate,
        Integer progress
    ) {}

    record CommentRequest(Long authorId, String content) {}

    //  TASK CRUD
    /** GET /api/tasks  –  Lấy danh sách (có lọc) */
    @GetMapping
    public ResponseEntity<List<Task>> getAll(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) Long   assigneeId,
            @RequestParam(required = false) Long   departmentId,
            @RequestParam(required = false) Long   creatorId) {

        Task.TaskStatus s = parseEnum(Task.TaskStatus.class, status);
        Task.Priority   p = parseEnum(Task.Priority.class,   priority);

        return ResponseEntity.ok(
            taskRepository.findWithFilters(s, p, assigneeId, departmentId, creatorId).stream().filter(this::canRead).toList()
        );
    }

    /** GET /api/tasks/{id}  –  Lấy chi tiết 1 task */
    @GetMapping("/{id}")
    public ResponseEntity<Task> getById(@PathVariable Long id) {
        return taskRepository.findById(id)
                .map(t -> { read(t); return ResponseEntity.ok(t); })
                .orElse(ResponseEntity.notFound().build());
    }

    /** POST /api/tasks  –  Tạo task mới */
    @PostMapping
    public ResponseEntity<?> create(@RequestBody TaskRequest req) {
        manager(); validateAssignment(req);
        if (req.title() == null || req.title().isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "Tiêu đề không được để trống"));

        if (req.creatorId() == null)
            return ResponseEntity.badRequest().body(Map.of("error", "Cần có người tạo task"));

        var creator = employeeRepository.findById(req.creatorId()).orElse(null);
        if (creator == null)
            return ResponseEntity.badRequest().body(Map.of("error", "Không tìm thấy người tạo"));

        Task task = new Task();
        task.setTitle(req.title().trim());
        task.setDescription(req.description());
        task.setCreator(creator);
        task.setProgress(req.progress() != null ? req.progress() : 0);

        if (req.taskType() != null)   task.setTaskType(Task.TaskType.valueOf(req.taskType()));
        if (req.priority()  != null)  task.setPriority(Task.Priority.valueOf(req.priority()));
        if (req.status()    != null)  task.setStatus(Task.TaskStatus.valueOf(req.status()));
        if (req.startDate() != null)  task.setStartDate(LocalDate.parse(req.startDate()));
        if (req.dueDate()   != null)  task.setDueDate(LocalDate.parse(req.dueDate()));

        if (req.assigneeId() != null)
            employeeRepository.findById(req.assigneeId()).ifPresent(task::setAssignee);

        if (req.departmentId() != null)
            departmentRepository.findById(req.departmentId()).ifPresent(task::setDepartment);

        if(task.getStatus()==Task.TaskStatus.DONE) {task.setProgress(100);task.setCompletedAt(LocalDateTime.now());}
        Task saved = taskRepository.save(task);
        // Gửi thông báo real-time nếu có người được giao việc
        if (saved.getAssignee() != null) {
            notificationService.notifyTaskAssigned(saved);
        }
        return ResponseEntity.ok(saved);
    }

    /** PUT /api/tasks/{id}  –  Cập nhật task */
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody TaskRequest req) {
        manager(); validateAssignment(req);
        return taskRepository.findById(id).map(task -> {
            read(task);
            if (req.title() != null && !req.title().isBlank())
                task.setTitle(req.title().trim());
            if (req.description() != null)
                task.setDescription(req.description());
            if (req.taskType() != null)
                task.setTaskType(Task.TaskType.valueOf(req.taskType()));
            if (req.priority() != null)
                task.setPriority(Task.Priority.valueOf(req.priority()));
            if (req.status()!=null) changeStatus(task,req.status());
            if (req.startDate() != null) task.setStartDate(LocalDate.parse(req.startDate()));
            if (req.dueDate()   != null) task.setDueDate(LocalDate.parse(req.dueDate()));
            if (req.progress()  != null) task.setProgress(req.progress());

            if (req.assigneeId() != null)
                employeeRepository.findById(req.assigneeId()).ifPresent(task::setAssignee);

            if (req.departmentId() != null)
                departmentRepository.findById(req.departmentId()).ifPresent(task::setDepartment);

            Task saved = taskRepository.save(task);
            // Gửi thông báo nếu có thay đổi người được giao
            if (req.assigneeId() != null && saved.getAssignee() != null) {
                notificationService.notifyTaskAssigned(saved);
            }
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    /** PATCH /api/tasks/{id}/status  –  Cập nhật nhanh trạng thái (dùng Kanban kéo thả) */
    @PatchMapping("/{id}/status")
    public ResponseEntity<?> updateStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        String newStatus = body.get("status");
        if (newStatus == null)
            return ResponseEntity.badRequest().body(Map.of("error", "Thiếu trường status"));

        return taskRepository.findById(id).map(task -> {
            read(task);
            if(access.user().getRole()==com.example.attendance.entity.UserRole.CHUYEN_VIEN) {
                if(task.getAssignee()==null || !task.getAssignee().getId().equals(access.self().getId()) || !java.util.Set.of("IN_PROGRESS","REVIEW").contains(newStatus)
                    || task.getStatus()==Task.TaskStatus.DONE || task.getStatus()==Task.TaskStatus.CANCELLED) forbidden();
            }
            changeStatus(task,newStatus);
            return ResponseEntity.ok(taskRepository.save(task));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** PATCH /api/tasks/{id}/progress  –  Cập nhật % tiến độ */
    @PatchMapping("/{id}/progress")
    public ResponseEntity<?> updateProgress(
            @PathVariable Long id,
            @RequestBody Map<String, Integer> body) {
        Integer progress = body.get("progress");
        if (progress == null || progress < 0 || progress > 100)
            return ResponseEntity.badRequest().body(Map.of("error", "progress phải từ 0 đến 100"));

        return taskRepository.findById(id).map(task -> {
            read(task);
            if(access.user().getRole()==com.example.attendance.entity.UserRole.CHUYEN_VIEN &&
                (task.getAssignee()==null || !task.getAssignee().getId().equals(access.self().getId()))) forbidden();
            if(task.getStatus()==Task.TaskStatus.DONE || task.getStatus()==Task.TaskStatus.CANCELLED)
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,"Công việc đã kết thúc");
            task.setProgress(progress);
            if(progress==100) changeStatus(task,"REVIEW");
            return ResponseEntity.ok(taskRepository.save(task));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** DELETE /api/tasks/{id} – Soft delete: chuyển sang CANCELLED thay vì xóa khỏi DB */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        manager();
        return taskRepository.findById(id).map(task -> {
            read(task);
            task.setStatus(Task.TaskStatus.CANCELLED);
            taskRepository.save(task);
            return ResponseEntity.ok(Map.of("message", "Đã hủy công việc (dữ liệu vẫn được lưu)"));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** DELETE /api/tasks/{id}/hard – Xóa hoàn toàn khỏi DB (chỉ dùng khi thực sự cần) */
    @DeleteMapping("/{id}/hard")
    public ResponseEntity<?> hardDelete(@PathVariable Long id) {
        access.admin();
        return taskRepository.findById(id).map(task -> {
            taskRepository.delete(task);
            return ResponseEntity.ok(Map.of("message", "Đã xóa hoàn toàn task"));
        }).orElse(ResponseEntity.notFound().build());
    }

    //  TASK STATS (dùng cho Dashboard)

    /** GET /api/tasks/stats  –  Thống kê số lượng theo trạng thái */
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Long>> getStats() {
        access.admin();
        return ResponseEntity.ok(Map.of(
            "total",       taskRepository.count(),
            "new",         taskRepository.countByStatus(Task.TaskStatus.NEW),
            "inProgress",  taskRepository.countByStatus(Task.TaskStatus.IN_PROGRESS),
            "review",      taskRepository.countByStatus(Task.TaskStatus.REVIEW),
            "done",        taskRepository.countByStatus(Task.TaskStatus.DONE),
            "overdue",     taskRepository.countOverdueTasks()
        ));
    }

    //  COMMENTS

    /** GET /api/tasks/{id}/comments */
    @GetMapping("/{id}/comments")
    public ResponseEntity<List<TaskComment>> getComments(@PathVariable Long id) {
        read(taskRepository.findById(id).orElseThrow());
        return ResponseEntity.ok(taskCommentRepository.findByTaskIdOrderByCreatedAtDesc(id));
    }

    /** POST /api/tasks/{id}/comments */
    @PostMapping("/{id}/comments")
    public ResponseEntity<?> addComment(
            @PathVariable Long id,
            @RequestBody CommentRequest req) {
        if (req.content() == null || req.content().isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "Nội dung bình luận không được để trống"));

        var task   = taskRepository.findById(id).orElse(null);
        var author = access.self();
        if(task!=null) read(task);

        if (task == null)   return ResponseEntity.notFound().build();
        if (author == null) return ResponseEntity.badRequest().body(Map.of("error", "Không tìm thấy người bình luận"));

        TaskComment comment = new TaskComment();
        comment.setTask(task);
        comment.setAuthor(author);
        comment.setContent(req.content().trim());

        return ResponseEntity.ok(taskCommentRepository.save(comment));
    }

    /** DELETE /api/tasks/{taskId}/comments/{commentId} */
    @DeleteMapping("/{taskId}/comments/{commentId}")
    public ResponseEntity<?> deleteComment(
            @PathVariable Long taskId,
            @PathVariable Long commentId) {
        return taskCommentRepository.findById(commentId).map(c -> {
            if(!c.getTask().getId().equals(taskId)) forbidden();
            if(access.user().getRole()!=com.example.attendance.entity.UserRole.ADMIN && !c.getAuthor().getId().equals(access.self().getId())) forbidden();
            taskCommentRepository.delete(c);
            return ResponseEntity.ok(Map.of("message", "Đã xóa bình luận"));
        }).orElse(ResponseEntity.notFound().build());
    }

    private void forbidden() { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,"Không có quyền thực hiện với công việc này"); }
    private void manager() { if(access.user().getRole()==com.example.attendance.entity.UserRole.CHUYEN_VIEN) forbidden(); }
    private boolean canRead(Task t) {
        return access.user().getRole()==com.example.attendance.entity.UserRole.ADMIN || t.getAssignee()!=null && access.canRead(t.getAssignee()) || t.getCreator()!=null && access.canRead(t.getCreator());
    }
    private void read(Task t) { if(!canRead(t)) forbidden(); }
    private void validateAssignment(TaskRequest r) {
        if(r.progress()!=null && (r.progress()<0 || r.progress()>100)) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Tiến độ 0–100");
        if(r.assigneeId()!=null) access.read(employeeRepository.findById(r.assigneeId()).orElseThrow());
        if(access.user().getRole()!=com.example.attendance.entity.UserRole.ADMIN) {
            var own=access.self();
            if(r.creatorId()!=null && !own.getId().equals(r.creatorId())) forbidden();
            if(r.departmentId()!=null && (own.getDepartment()==null || !own.getDepartment().getId().equals(r.departmentId()))) forbidden();
        }
    }
    private void changeStatus(Task task,String value) {
        Task.TaskStatus next;
        try { next=Task.TaskStatus.valueOf(value); } catch(Exception ex) {throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Trạng thái không hợp lệ");}
        if(next==Task.TaskStatus.DONE) {
            manager();
            if(task.getStatus()!=Task.TaskStatus.DONE) task.setCompletedAt(LocalDateTime.now());
            task.setProgress(100);
        } else task.setCompletedAt(null);
        task.setStatus(next);
    }

    //  Helper
    private <E extends Enum<E>> E parseEnum(Class<E> clazz, String value) {
        try {
            return value == null ? null : Enum.valueOf(clazz, value.toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}

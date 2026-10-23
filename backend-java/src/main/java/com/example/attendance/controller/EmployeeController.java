package com.example.attendance.controller;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.attendance.entity.Employee;
import com.example.attendance.repository.DepartmentRepository;
import com.example.attendance.repository.EmployeeRepository;
import com.example.attendance.repository.ShiftRepository;
import com.example.attendance.service.AiProxyService;

@RestController
@RequestMapping("/api/employees")
public class EmployeeController {
    @Autowired private com.example.attendance.service.AccessScope access;
    @Autowired private com.example.attendance.service.ScheduleService schedules;

    @Autowired private EmployeeRepository employeeRepository;
    @Autowired private DepartmentRepository departmentRepository;
    @Autowired private ShiftRepository shiftRepository;
    @Autowired private AiProxyService aiProxyService;

    @GetMapping
    public ResponseEntity<List<Employee>> getAll(
            @RequestParam(required = false) Long departmentId,
            @RequestParam(required = false) Long shiftId) {
        return ResponseEntity.ok(employeeRepository.findWithFilters(departmentId, shiftId).stream().filter(access::canRead).toList());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Employee> getById(@PathVariable Long id) {
        return employeeRepository.findById(id)
                .map(e -> { access.read(e); return ResponseEntity.ok(e); })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Tạo mã nhân viên tự động theo pattern NV001, NV002, ...
     */
    private String generateNextEmployeeCode() {
        Long maxNum = employeeRepository.findMaxEmployeeCodeNumber().orElse(0L);
        long next = (maxNum == null ? 0L : maxNum) + 1;
        return String.format("NV%03d", next);
    }

    /**
     * DTO cho create/update employee
     */
    record EmployeeRequest(
        String employeeCode,
        String fullName,
        String email,
        String phone,
        DeptRef department,
        ShiftRef shift,
        String workArea
    ) {}
    record DeptRef(Long id) {}
    record ShiftRef(Long id) {}

    @PostMapping
    public ResponseEntity<?> create(@RequestBody EmployeeRequest req) {
        checkDepartment(req.department());
        // Tự động sinh mã nếu không cung cấp hoặc trống
        String code = (req.employeeCode() == null || req.employeeCode().isBlank())
            ? generateNextEmployeeCode()
            : req.employeeCode().trim();

        // Kiểm tra trùng mã
        if (employeeRepository.existsByEmployeeCode(code)) {
            return ResponseEntity.badRequest()
                .body(Map.of("error", "Mã nhân viên \"" + code + "\" đã tồn tại"));
        }

        // Validate họ tên
        if (req.fullName() == null || req.fullName().isBlank()) {
            return ResponseEntity.badRequest()
                .body(Map.of("error", "Họ và tên không được để trống"));
        }

        Employee emp = new Employee();
        emp.setWorkArea(nullIfBlank(req.workArea()));
        emp.setEmployeeCode(code);
        emp.setFullName(req.fullName().trim());
        emp.setEmail(nullIfBlank(req.email()));
        emp.setPhone(nullIfBlank(req.phone()));
        emp.setActive(true);
        emp.setFaceEnrolled(false);

        // Resolve Department
        if (req.department() != null && req.department().id() != null) {
            departmentRepository.findById(req.department().id())
                .ifPresent(emp::setDepartment);
        }

        // Resolve Shift
        if (req.shift() != null && req.shift().id() != null) {
            shiftRepository.findById(req.shift().id())
                .ifPresent(emp::setShift);
        }

        Employee saved = employeeRepository.save(emp);
        return ResponseEntity.ok(saved);
    }

    @org.springframework.transaction.annotation.Transactional
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody EmployeeRequest req) {
        checkDepartment(req.department());
        return employeeRepository.lockById(id).map(emp -> {
            access.read(emp);
            if (req.fullName() != null && !req.fullName().isBlank())
                emp.setFullName(req.fullName().trim());
            emp.setWorkArea(nullIfBlank(req.workArea()));
            emp.setEmail(nullIfBlank(req.email()));
            emp.setPhone(nullIfBlank(req.phone()));

            // Resolve Department
            if (req.department() != null && req.department().id() != null) {
                departmentRepository.findById(req.department().id())
                    .ifPresent(emp::setDepartment);
            } else {
                emp.setDepartment(null);
            }

            com.example.attendance.entity.Shift nextShift = req.shift()==null || req.shift().id()==null ? null : shiftRepository.findById(req.shift().id()).orElseThrow();
            if (!java.util.Objects.equals(emp.getShift()==null?null:emp.getShift().getId(),nextShift==null?null:nextShift.getId())) schedules.change(emp,nextShift);
            emp.setShift(nextShift);

            return ResponseEntity.ok(employeeRepository.save(emp));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        return employeeRepository.findById(id).map(emp -> {
            access.read(emp);
            // Xóa face embedding trong Python AI service
            aiProxyService.deleteFace(id.toString());
            emp.setActive(false);
            employeeRepository.save(emp);
            return ResponseEntity.ok(Map.of("message", "Đã xóa nhân viên thành công"));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/enroll")
    public ResponseEntity<Map<String, Object>> enrollFace(
            @PathVariable Long id,
            @RequestParam("image") MultipartFile imageFile) {
        return employeeRepository.findById(id).map(emp -> {
            access.read(emp);
            try {
                byte[] imageBytes = imageFile.getBytes();
                @SuppressWarnings("unchecked")
                Map<String, Object> result = (Map<String, Object>) aiProxyService.enrollFace(
                    id.toString(), imageBytes, imageFile.getOriginalFilename()
                );

                if (Boolean.TRUE.equals(result.get("success"))) {
                    emp.setFaceEnrolled(true);
                    employeeRepository.save(emp);
                }
                return ResponseEntity.ok(result);
            } catch (Exception e) {
                java.util.Map<String, Object> errorBody = new java.util.HashMap<>();
                errorBody.put("success", false);
                errorBody.put("message", e.getMessage());
                return ResponseEntity.<Map<String, Object>>internalServerError()
                    .body(errorBody);
            }
        }).orElse(ResponseEntity.<Map<String, Object>>notFound().build());
    }

    /**
     * Lấy mã nhân viên tiếp theo (dùng cho frontend preview)
     */
    @GetMapping("/next-code")
    public ResponseEntity<Map<String, String>> getNextCode() {
        return ResponseEntity.ok(Map.of("code", generateNextEmployeeCode()));
    }

    private void checkDepartment(DeptRef ref) {
        var u=access.user();
        if(u.getRole()!=com.example.attendance.entity.UserRole.ADMIN &&
            (u.getEmployee()==null || u.getEmployee().getDepartment()==null || ref==null || !u.getEmployee().getDepartment().getId().equals(ref.id())))
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,"Chỉ quản lý nhân sự trong phòng của bạn");
        if(ref!=null && ref.id()!=null && departmentRepository.findById(ref.id()).filter(d->!Boolean.TRUE.equals(d.getArchived())).isEmpty())
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Phòng ban không còn hoạt động");
    }

    /** Convert chuỗi rỗng hoặc chỉ khoảng trắng thành null (tránh UNIQUE constraint với "") */
    private String nullIfBlank(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}

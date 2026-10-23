package com.example.attendance.service;
import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import java.time.LocalTime;

@Service
public class OrganizationService {
    private final DepartmentRepository departments;
    private final EmployeeRepository employees;
    private final UserRepository users;
    private final TaskRepository tasks;
    private final ShiftRepository shifts;
    private final AccessScope access;
    public OrganizationService(DepartmentRepository departments,EmployeeRepository employees,UserRepository users,
            TaskRepository tasks,ShiftRepository shifts,AccessScope access) {
        this.departments=departments;this.employees=employees;this.users=users;this.tasks=tasks;this.shifts=shifts;this.access=access;
    }
    public record Member(Long id,String employeeCode,String fullName,String role,String workArea,String shift) {}
    public record Team(Long id,String name,String description,List<Member> members) {}
    @Transactional(readOnly=true)
    public List<Team> roster() {
        return departments.findAll().stream().filter(d->!Boolean.TRUE.equals(d.getArchived())).map(d->new Team(d.getId(),d.getName(),d.getDescription(),
            employees.findByDepartmentId(d.getId()).stream().filter(e->Boolean.TRUE.equals(e.getActive())).map(e->new Member(e.getId(),e.getEmployeeCode(),e.getFullName(),
                users.findByEmployeeId(e.getId()).map(u->switch(u.getRole()) {
                    case ADMIN -> "Quản trị viên"; case TRUONG_PHONG -> "Trưởng phòng"; case PHO_PHONG -> "Phó phòng"; case CHUYEN_VIEN -> "Chuyên viên";
                }).orElse("Chưa liên kết tài khoản"),e.getWorkArea(),e.getShift()==null?"Chưa phân ca":e.getShift().getName())).toList())).toList();
    }
    /** Idempotent migration of this project's named demo structure; preserve rows for historical references. */
    @Transactional
    public Object standardize() {
        access.admin();
        var office=ensure("Văn phòng HĐND và UBND","Văn phòng; Tư pháp; Đối ngoại");
        var economic=ensure("Phòng Kinh Tế","Tài chính – Kế hoạch; Xây dựng – Công thương; Nông nghiệp – Môi trường");
        ensure("Phòng Văn hóa - Xã hội","Nội vụ; Giáo dục; Văn hóa – Thông tin; Y tế");
        var officeNames=Set.of("Văn phòng","Tư pháp","Đối ngoại");
        var economicNames=Set.of("Tài chính - Kế hoạch","Xây dựng và Công Thương","Nông nghiệp và Môi trường");
        var leadership=Set.of("Lãnh đạo UBND xã","Chủ tịch UBND xã","Các Phó Chủ tịch UBND xã");
        int moved=0;
        for(var d:departments.findAll()) {
            Department target=officeNames.contains(d.getName())?office:economicNames.contains(d.getName())?economic:null;
            if(target!=null) {
                for(var e:employees.findByDepartmentId(d.getId())) { e.setDepartment(target);e.setWorkArea(d.getName());employees.save(e);moved++; }
                for(var t:tasks.findByDepartmentId(d.getId())) { t.setDepartment(target);tasks.save(t); }
                d.setArchived(true);departments.save(d);
            } else if(leadership.contains(d.getName()) && employees.findByDepartmentId(d.getId()).isEmpty() && tasks.findByDepartmentId(d.getId()).isEmpty()) {
                d.setArchived(true);departments.save(d);
            }
        }
        if(shifts.findAll().stream().noneMatch(s->s.getName().equals("Hành chính – cả ngày"))) {
            var s=new Shift();s.setName("Hành chính – cả ngày");s.setCheckInTime(LocalTime.of(7,30));s.setCheckOutTime(LocalTime.of(17,30));
            s.setBreakStart(LocalTime.of(11,30));s.setBreakEnd(LocalTime.of(13,30));s.setLateToleranceMinutes(0);shifts.save(s);
        }
        return Map.of("message","Đã thu gọn cơ cấu; phòng cũ được lưu trữ, không xóa hồ sơ. Đã bổ sung ca hành chính để quản trị viên phân ca.","employeesMoved",moved);
    }
    private Department ensure(String name,String description) {
        var d=departments.findAll().stream().filter(x->x.getName().equals(name)).findFirst().orElseGet(Department::new);
        d.setName(name);d.setDescription(description);d.setArchived(false);d.setParent(null);return departments.save(d);
    }
}

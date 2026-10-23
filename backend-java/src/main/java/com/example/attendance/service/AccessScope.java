package com.example.attendance.service;

import com.example.attendance.entity.*;
import com.example.attendance.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@Service
public class AccessScope {
    private final UserRepository users;
    public AccessScope(UserRepository users) { this.users = users; }
    public User user() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) throw new ResponseStatusException(UNAUTHORIZED);
        return users.findByUsername(auth.getName()).filter(u -> Boolean.TRUE.equals(u.getActive()))
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
    }
    public void admin() {
        if (user().getRole() != UserRole.ADMIN) throw new ResponseStatusException(FORBIDDEN, "Chỉ quản trị viên được thực hiện");
    }
    public boolean canRead(Employee employee) {
        var u = user();
        if (u.getRole() == UserRole.ADMIN) return true;
        var own = u.getEmployee();
        if (own == null) return false;
        if (own.getId().equals(employee.getId())) return true;
        return u.getRole() != UserRole.CHUYEN_VIEN && own.getDepartment() != null && employee.getDepartment() != null
            && own.getDepartment().getId().equals(employee.getDepartment().getId());
    }
    public void read(Employee e) {
        if (!canRead(e)) throw new ResponseStatusException(FORBIDDEN, "Ngoài phạm vi phòng ban của bạn");
    }
    public Employee self() {
        var e = user().getEmployee();
        if (e == null) throw new ResponseStatusException(BAD_REQUEST, "Tài khoản chưa liên kết hồ sơ nhân viên");
        return e;
    }
}

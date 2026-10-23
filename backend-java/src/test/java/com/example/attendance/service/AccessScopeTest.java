package com.example.attendance.service;
import com.example.attendance.entity.*;
import com.example.attendance.repository.UserRepository;
import org.junit.jupiter.api.*;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class AccessScopeTest {
    UserRepository users=mock(UserRepository.class);
    AccessScope access=new AccessScope(users);
    @AfterEach void cleanup(){SecurityContextHolder.clearContext();}
    @Test void managerCannotReadAnotherDepartmentAndEmployeeOnlyReadsSelf() {
        var d=new Department();d.setId(1L);var other=new Department();other.setId(2L);
        var self=new Employee();self.setId(1L);self.setDepartment(d);
        var colleague=new Employee();colleague.setId(2L);colleague.setDepartment(d);
        var outsider=new Employee();outsider.setId(3L);outsider.setDepartment(other);
        var u=new User();u.setRole(UserRole.TRUONG_PHONG);u.setEmployee(self);u.setActive(true);
        when(users.findByUsername("user")).thenReturn(Optional.of(u));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("user",""));
        assertTrue(access.canRead(colleague));assertFalse(access.canRead(outsider));
        u.setRole(UserRole.CHUYEN_VIEN);assertTrue(access.canRead(self));assertFalse(access.canRead(colleague));
    }
}

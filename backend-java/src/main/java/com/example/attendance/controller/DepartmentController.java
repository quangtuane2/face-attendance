package com.example.attendance.controller;

import com.example.attendance.entity.Department;
import com.example.attendance.repository.DepartmentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/departments")
public class DepartmentController {
    @Autowired private com.example.attendance.service.OrganizationService organization;
    @Autowired private com.example.attendance.service.AccessScope access;
    @GetMapping("/roster") public Object roster() { return organization.roster(); }
    @PostMapping("/standardize") public Object standardize() { return organization.standardize(); }


    @Autowired private DepartmentRepository departmentRepository;

    @GetMapping
    public ResponseEntity<List<Department>> getAll() {
        return ResponseEntity.ok(departmentRepository.findAll().stream().filter(d -> !Boolean.TRUE.equals(d.getArchived())).toList());
    }

    // Trả về cây phân cấp (chỉ root nodes, children lồng nhau)
    @GetMapping("/tree")
    public ResponseEntity<List<Department>> getTree() {
        return ResponseEntity.ok(departmentRepository.findByParentIsNull().stream().filter(d -> !Boolean.TRUE.equals(d.getArchived())).toList());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Department> getById(@PathVariable Long id) {
        return departmentRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Department department) {
        access.admin();
        return ResponseEntity.ok(departmentRepository.save(department));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Department updated) {
        access.admin();
        return departmentRepository.findById(id).map(dept -> {
            dept.setName(updated.getName());
            dept.setDescription(updated.getDescription());
            dept.setParent(updated.getParent());
            if(updated.getManager()!=null) dept.setManager(updated.getManager());
            return ResponseEntity.ok(departmentRepository.save(dept));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        access.admin();
        departmentRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa phòng ban"));
    }
}

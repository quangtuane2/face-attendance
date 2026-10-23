package com.example.attendance.controller;

import com.example.attendance.entity.Shift;
import com.example.attendance.repository.ShiftRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/shifts")
public class ShiftController {
    @Autowired private com.example.attendance.service.AccessScope access;
    @Autowired private com.example.attendance.service.ScheduleService schedules;
    @Autowired private com.example.attendance.repository.EmployeeRepository employees;

    @Autowired private ShiftRepository shiftRepository;

    @GetMapping
    public ResponseEntity<List<Shift>> getAll() {
        return ResponseEntity.ok(shiftRepository.findAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Shift> getById(@PathVariable Long id) {
        return shiftRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<Shift> create(@RequestBody Shift shift) {
        access.admin(); validate(shift);
        return ResponseEntity.ok(shiftRepository.save(shift));
    }

    @org.springframework.transaction.annotation.Transactional
    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Shift updated) {
        access.admin(); validate(updated);
        return shiftRepository.findById(id).map(shift -> {
            for(var employee:employees.findByShiftId(id)) schedules.change(employee,updated);
            shift.setBreakStart(updated.getBreakStart());
            shift.setBreakEnd(updated.getBreakEnd());
            shift.setName(updated.getName());
            shift.setCheckInTime(updated.getCheckInTime());
            shift.setCheckOutTime(updated.getCheckOutTime());
            shift.setLateToleranceMinutes(updated.getLateToleranceMinutes());
            return ResponseEntity.ok(shiftRepository.save(shift));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        access.admin();
        if (!employees.findByShiftId(id).isEmpty()) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,"Ca đang được sử dụng");
        shiftRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa ca làm việc"));
    }
    private void validate(Shift s) {
        if (s.getName()==null || s.getName().isBlank() || s.getCheckInTime()==null || s.getCheckOutTime()==null
            || !s.getCheckOutTime().isAfter(s.getCheckInTime()) || s.getLateToleranceMinutes()==null
            || s.getLateToleranceMinutes()<0 || s.getLateToleranceMinutes()>60)
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Tên ca, giờ vào/ra hoặc dung sai trễ không hợp lệ");
        if ((s.getBreakStart()==null)!=(s.getBreakEnd()==null) || s.getBreakStart()!=null &&
            (!s.getBreakStart().isAfter(s.getCheckInTime()) || !s.getBreakEnd().isAfter(s.getBreakStart()) || !s.getBreakEnd().isBefore(s.getCheckOutTime())))
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Giờ nghỉ phải nằm trong ca, kết thúc sau bắt đầu");
    }
}

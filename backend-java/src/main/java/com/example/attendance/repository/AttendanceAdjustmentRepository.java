package com.example.attendance.repository;
import com.example.attendance.entity.AttendanceAdjustment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
public interface AttendanceAdjustmentRepository extends JpaRepository<AttendanceAdjustment,Long> {
    List<AttendanceAdjustment> findByEmployeeIdAndWorkDateBetweenOrderByIdDesc(Long employeeId, LocalDate from, LocalDate to);
}

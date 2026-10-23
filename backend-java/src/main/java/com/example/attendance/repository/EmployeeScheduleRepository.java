package com.example.attendance.repository;
import com.example.attendance.entity.EmployeeSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface EmployeeScheduleRepository extends JpaRepository<EmployeeSchedule,Long> {
    List<EmployeeSchedule> findByEmployeeIdOrderByEffectiveFromDescIdDesc(Long employeeId);
}

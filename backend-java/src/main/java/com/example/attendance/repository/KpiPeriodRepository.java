package com.example.attendance.repository;

import com.example.attendance.entity.KpiPeriod;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface KpiPeriodRepository extends JpaRepository<KpiPeriod, Long> {
    List<KpiPeriod> findAllByOrderByStartDateDesc();
    List<KpiPeriod> findByStatus(KpiPeriod.PeriodStatus status);
}

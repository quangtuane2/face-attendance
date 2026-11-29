package com.example.attendance.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.attendance.entity.AttendanceLog;
import com.example.attendance.entity.AttendanceStatus;
import com.example.attendance.entity.CheckType;
import com.example.attendance.entity.Employee;
import com.example.attendance.entity.Shift;
import com.example.attendance.repository.AttendanceLogRepository;
import com.example.attendance.repository.EmployeeRepository;

@Service
public class AttendanceService {
    @Autowired private AccessScope access;
    @Autowired private WorkdayService workdays;
    @Autowired private ScheduleService schedules;
    private static final Logger log = LoggerFactory.getLogger(AttendanceService.class);

    @Autowired private AiProxyService aiProxyService;
    @Autowired private EmployeeRepository employeeRepository;
    @Autowired private AttendanceLogRepository attendanceLogRepository;

    @Value("${attendance.mobile.geo.latitude:10.7769}") private double mobileOfficeLatitude;
    @Value("${attendance.mobile.geo.longitude:106.7009}") private double mobileOfficeLongitude;
    @Value("${attendance.mobile.geo.radius-meters:200}") private double mobileGeofenceRadiusMeters;

    /**
     * Xử lý chấm công từ webcam:
     * 1. Gọi Python AI nhận diện khuôn mặt
     * 2. Tìm nhân viên trong DB
     * 3. Xác định IN hay OUT dựa theo ca làm việc
     * 4. Lưu log chấm công
     */
    @Transactional
    public Map<String, Object> processCheckIn(byte[] imageBytes) {
        return processCheckIn(imageBytes, null);
    }

    /** Mobile chấm công yêu cầu vị trí hợp lệ và khuôn mặt của chính tài khoản đang đăng nhập. */
    @Transactional
    public Map<String, Object> processMobileCheckIn(byte[] imageBytes, double latitude, double longitude) {
        Employee currentEmployee = access.self();
        if (!Boolean.TRUE.equals(currentEmployee.getActive())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hồ sơ nhân viên đã bị vô hiệu hóa");
        }
        validateMobileLocation(latitude, longitude);
        return processCheckIn(imageBytes, currentEmployee.getId());
    }

    private Map<String, Object> processCheckIn(byte[] imageBytes, Long requiredEmployeeId) {
        // Bước 1: Gọi Python AI nhận diện
        Map<String, Object> aiResult = aiProxyService.recognizeFace(imageBytes, "frame.jpg");

        boolean recognized = Boolean.TRUE.equals(aiResult.get("recognized"));
        if (!recognized) {
            return Map.of(
                "success", false,
                "message", aiResult.getOrDefault("message", "Không nhận diện được khuôn mặt"),
                "confidence", aiResult.getOrDefault("confidence", 0.0)
            );
        }

        // Bước 2: Tìm nhân viên
        String employeeIdStr = (String) aiResult.get("employee_id");
        Long employeeId = Long.parseLong(employeeIdStr);
        if (requiredEmployeeId != null && !requiredEmployeeId.equals(employeeId)) {
            return Map.of("success", false, "message", "Khuôn mặt không khớp với tài khoản đang đăng nhập");
        }
        Optional<Employee> empOpt = employeeRepository.findById(employeeId);

        if (empOpt.isEmpty() || !empOpt.get().getActive()) {
            return Map.of("success", false, "message", "Nhân viên không tồn tại hoặc đã bị vô hiệu hóa");
        }

        Employee employee = empOpt.get();
        float confidence = ((Number) aiResult.get("confidence")).floatValue();

        // Bước 3: Xác định loại chấm công (IN hay OUT)
        LocalDateTime now = LocalDateTime.now(WorkdayService.ZONE);
        LocalDateTime startOfDay = now.toLocalDate().atStartOfDay();
        LocalDateTime endOfDay = now.toLocalDate().atTime(LocalTime.MAX);

        Optional<AttendanceLog> existingIn = attendanceLogRepository.findTodayLog(
            employeeId, CheckType.IN, startOfDay, endOfDay
        );

        CheckType checkType;
        if (existingIn.isEmpty()) {
            checkType = CheckType.IN;
        } else {
            // Đã có IN rồi, kiểm tra xem đã OUT chưa
            Optional<AttendanceLog> existingOut = attendanceLogRepository.findTodayLog(
                employeeId, CheckType.OUT, startOfDay, endOfDay
            );
            if (existingOut.isPresent()) {
                return Map.of(
                    "success", false,
                    "message", "Bạn đã chấm công vào và ra hôm nay rồi",
                    "employee", buildEmployeeInfo(employee)
                );
            }

            // KIỂM TRA THỜI GIAN GIỮA IN VÀ OUT (Ngăn quét đúp liên tục)
            AttendanceLog inLog = existingIn.get();
            long minutesSinceIn = Duration.between(inLog.getCheckTime(), now).toMinutes();
            if (minutesSinceIn < 60) {
                String timeIn = inLog.getCheckTime().toLocalTime().toString().substring(0, 5);
                return Map.of(
                    "success", false,
                    "message", "Bạn vừa chấm công VÀO lúc " + timeIn + ". Vui lòng chờ ít nhất 60 phút để chấm công RA.",
                    "employee", buildEmployeeInfo(employee)
                );
            }

            checkType = CheckType.OUT;
        }

        // Bước 4: Tính trạng thái (đúng giờ / trễ / về sớm)
        AttendanceStatus status = calculateStatus(employee, checkType, now);

        // Bước 5: Lưu log
        AttendanceLog log2 = new AttendanceLog();
        log2.setEmployee(employee);
        log2.setCheckType(checkType);
        log2.setCheckTime(now);
        log2.setConfidenceScore(confidence);
        log2.setStatus(status);
        attendanceLogRepository.save(log2);

        log.info("Check-in recorded: employee={}, type={}, status={}, confidence={}",
            employee.getFullName(), checkType, status, confidence);

        return Map.of(
            "success", true,
            "checkType", checkType.name(),
            "status", status.name(),
            "checkTime", now.toString(),
            "confidence", confidence,
            "employee", buildEmployeeInfo(employee),
            "message", buildSuccessMessage(employee, checkType, status, now)
        );
    }

    private void validateMobileLocation(double latitude, double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)
                || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tọa độ GPS không hợp lệ");
        }

        double earthRadiusMeters = 6_371_000;
        double latitudeDelta = Math.toRadians(latitude - mobileOfficeLatitude);
        double longitudeDelta = Math.toRadians(longitude - mobileOfficeLongitude);
        double a = Math.sin(latitudeDelta / 2) * Math.sin(latitudeDelta / 2)
                + Math.cos(Math.toRadians(mobileOfficeLatitude))
                * Math.cos(Math.toRadians(latitude))
                * Math.sin(longitudeDelta / 2) * Math.sin(longitudeDelta / 2);
        double distanceMeters = earthRadiusMeters * 2
                * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        if (distanceMeters > mobileGeofenceRadiusMeters) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Bạn đang ngoài khu vực chấm công cho phép (" + Math.round(distanceMeters) + "m)");
        }
    }

    private AttendanceStatus calculateStatus(Employee employee, CheckType checkType, LocalDateTime now) {
        Shift shift = schedules.at(employee,now.toLocalDate());
        if (shift == null) return AttendanceStatus.UNKNOWN;
        LocalTime currentTime = now.toLocalTime();

        if (checkType == CheckType.IN) {
            LocalTime deadline = shift.getCheckInTime().plusMinutes(shift.getLateToleranceMinutes());
            return currentTime.isAfter(deadline) ? AttendanceStatus.LATE : AttendanceStatus.ON_TIME;
        } else {
            return currentTime.isBefore(shift.getCheckOutTime()) ?
                AttendanceStatus.EARLY_LEAVE : AttendanceStatus.ON_TIME;
        }
    }

    private Map<String, Object> buildEmployeeInfo(Employee emp) {
        return Map.of(
            "id", emp.getId(),
            "employeeCode", emp.getEmployeeCode(),
            "fullName", emp.getFullName(),
            "department", emp.getDepartment() != null ? emp.getDepartment().getName() : "",
            "avatarPath", emp.getAvatarPath() != null ? emp.getAvatarPath() : ""
        );
    }

    private String buildSuccessMessage(Employee emp, CheckType checkType, AttendanceStatus status, LocalDateTime time) {
        String timeStr = time.toLocalTime().toString().substring(0, 5);
        String action = checkType == CheckType.IN ? "Chào buổi sáng" : "Chúc buổi chiều vui vẻ";
        String statusStr = switch (status) {
            case ON_TIME -> "✅ Đúng giờ";
            case LATE -> "⚠️ Đi trễ";
            case EARLY_LEAVE -> "⚠️ Về sớm";
            default -> "";
        };
        return String.format("%s, %s! %s %s", action, emp.getFullName(), timeStr, statusStr);
    }

    public List<AttendanceLog> getLogs(Long employeeId, LocalDateTime from, LocalDateTime to) {
        return attendanceLogRepository.findWithFilters(employeeId, from, to).stream().filter(l -> access.canRead(l.getEmployee())).toList();
    }

    public Map<String, Long> getDashboardStats() {
        access.admin();
        var today=LocalDate.now(WorkdayService.ZONE);
        var rows=workdays.calendar(today,today);
        var days=rows.stream().flatMap(r->r.days().stream()).toList();
        long late=days.stream().filter(d->d.checkIn()!=null && d.late()).count();
        long present=days.stream().filter(d->d.checkIn()!=null).count();
        return Map.of("totalEmployees",(long)rows.size(),"presentOnTime",present-late,"presentLate",late,
            "absent",days.stream().filter(d->d.status().equals("ABSENT")).count());
    }

    /**
     * Thống kê chấm công 7 ngày gần nhất cho biểu đồ dashboard
     * Trả về list các object: { date, dayLabel, onTime, late, total }
     */
    public List<Map<String, Object>> getWeeklyStats() {
        access.admin();
        List<Map<String,Object>> result=new ArrayList<>();
        LocalDate date=LocalDate.now(WorkdayService.ZONE);
        while(result.size()<5) {
            if(WorkdayService.weekday(date)) {
                var days=workdays.calendar(date,date).stream().flatMap(r->r.days().stream()).toList();
                long present=days.stream().filter(d->d.checkIn()!=null).count();
                long late=days.stream().filter(d->d.checkIn()!=null && d.late()).count();
                result.add(0,Map.of("date",date.toString(),"day","T"+(date.getDayOfWeek().getValue()+1),"onTime",present-late,"late",late,"total",present));
            }
            date=date.minusDays(1);
        }
        return result;
    }

    /**
     * Lấy N log chấm công gần nhất cho dashboard
     */
    public List<AttendanceLog> getRecentLogs(int limit) {
        access.admin();
        return attendanceLogRepository.findRecentLogs(PageRequest.of(0, limit));
    }
}

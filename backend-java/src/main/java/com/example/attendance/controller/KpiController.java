package com.example.attendance.controller;

import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/kpi")
public class KpiController {

    @Autowired
    private KpiPeriodRepository periodRepository;
    @Autowired
    private KpiScoreRepository scoreRepository;
    @Autowired
    private PeerReviewRepository peerReviewRepository;
    @Autowired
    private EmployeeRepository employeeRepository;
    @Autowired
    private AttendanceLogRepository attendanceLogRepository;
    @Autowired
    private TaskRepository taskRepository;
    @Autowired
    private UserRepository userRepository;

    // DTOs
    record PeriodRequest(
            String name, String periodType,
            String startDate, String endDate) {
    }

    record PeerReviewRequest(
            Long reviewerId, Long revieweeId, Integer score, String comment) {
    }

    record ManagerScoreRequest(
            Long employeeId, Double managerScore) {
    }

    // KPI PERIODS

    /** GET /api/kpi/periods */
    @GetMapping("/periods")
    public ResponseEntity<List<KpiPeriod>> getPeriods() {
        return ResponseEntity.ok(periodRepository.findAllByOrderByStartDateDesc());
    }

    /** POST /api/kpi/periods */
    @PostMapping("/periods")
    public ResponseEntity<?> createPeriod(@RequestBody PeriodRequest req) {
        if (req.name() == null || req.name().isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "Tên kỳ đánh giá không được trống"));

        KpiPeriod p = new KpiPeriod();
        p.setName(req.name().trim());
        p.setStartDate(LocalDate.parse(req.startDate()));
        p.setEndDate(LocalDate.parse(req.endDate()));
        if (req.periodType() != null)
            p.setPeriodType(KpiPeriod.PeriodType.valueOf(req.periodType()));

        return ResponseEntity.ok(periodRepository.save(p));
    }

    /** PATCH /api/kpi/periods/{id}/status */
    @PatchMapping("/periods/{id}/status")
    public ResponseEntity<?> updatePeriodStatus(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return periodRepository.findById(id).map(p -> {
            p.setStatus(KpiPeriod.PeriodStatus.valueOf(body.get("status").toUpperCase()));
            return ResponseEntity.ok(periodRepository.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** DELETE /api/kpi/periods/{id} */
    @DeleteMapping("/periods/{id}")
    @Transactional
    public ResponseEntity<?> deletePeriod(@PathVariable Long id) {
        if (!periodRepository.existsById(id))
            return ResponseEntity.notFound().build();
        periodRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa kỳ đánh giá"));
    }

    // KPI SCORES

    /** GET /api/kpi/periods/{periodId}/scores – Bảng xếp hạng KPI kỳ này */
    @GetMapping("/periods/{periodId}/scores")
    public ResponseEntity<List<KpiScore>> getScores(@PathVariable Long periodId) {
        return ResponseEntity.ok(scoreRepository.findByPeriodIdOrderByTotalScoreDesc(periodId));
    }

    /** GET /api/kpi/periods/{periodId}/scores/{employeeId} – Điểm cá nhân */
    @GetMapping("/periods/{periodId}/scores/{employeeId}")
    public ResponseEntity<?> getMyScore(@PathVariable Long periodId, @PathVariable Long employeeId) {
        return scoreRepository.findByPeriodIdAndEmployeeId(periodId, employeeId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** GET /api/kpi/employees/{employeeId}/history – Lịch sử KPI cá nhân */
    @GetMapping("/employees/{employeeId}/history")
    public ResponseEntity<List<KpiScore>> getHistory(@PathVariable Long employeeId) {
        return ResponseEntity.ok(scoreRepository.findByEmployeeIdOrderByPeriodStartDateDesc(employeeId));
    }

    /**
     * POST /api/kpi/periods/{periodId}/calculate
     * Tự động tính điểm KPI cho TẤT CẢ nhân viên trong kỳ
     */
    @PostMapping("/periods/{periodId}/calculate")
    @Transactional
    public ResponseEntity<?> calculateAll(@PathVariable Long periodId) {
        KpiPeriod period = periodRepository.findById(periodId).orElse(null);
        if (period == null)
            return ResponseEntity.notFound().build();

        LocalDateTime from = period.getStartDate().atStartOfDay();
        LocalDateTime to = period.getEndDate().atTime(23, 59, 59);

        List<Employee> employees = employeeRepository.findAll();
        List<KpiScore> results = new ArrayList<>();

        // Tổng ngày làm việc trong kỳ (weekdays)
        long totalWorkdays = countWeekdays(period.getStartDate(), period.getEndDate());

        for (Employee emp : employees) {
            KpiScore score = scoreRepository
                    .findByPeriodIdAndEmployeeId(periodId, emp.getId())
                    .orElse(new KpiScore());

            score.setPeriod(period);
            score.setEmployee(emp);

            // 1. Điểm chuyên cần (30%)
            long workingDays = attendanceLogRepository.countWorkingDays(emp.getId(), from, to);
            long onTimeDays = attendanceLogRepository.countOnTimeDays(emp.getId(), from, to);

            double attendancePct = totalWorkdays > 0 ? (double) workingDays / totalWorkdays * 100 : 0;
            double punctualPct = workingDays > 0 ? (double) onTimeDays / workingDays * 100 : 0;
            // Kết hợp: 60% tỷ lệ có mặt + 40% tỷ lệ đúng giờ
            double attendanceScore = (attendancePct * 0.6 + punctualPct * 0.4);
            score.setAttendanceScore(BigDecimal.valueOf(Math.min(100, Math.round(attendanceScore * 100.0) / 100.0)));

            // 2. Điểm hoàn thành task (40%)
            long totalTasks = taskRepository.countAssignedTasksInPeriod(emp.getId(), from, to);
            long doneTasks = taskRepository.countDoneOnTimeInPeriod(emp.getId(), from, to);
            double taskScore = totalTasks > 0 ? (double) doneTasks / totalTasks * 100 : 100; // không có task = đủ điểm
            score.setTaskScore(BigDecimal.valueOf(Math.min(100, Math.round(taskScore * 100.0) / 100.0)));

            // 3. Điểm đồng nghiệp (15%)
            Double avgPeer = peerReviewRepository.avgScoreByPeriodAndEmployee(periodId, emp.getId());
            double peerScore = avgPeer != null ? (avgPeer / 5.0) * 100 : 0; // Đổi 1-5 → 0-100
            score.setPeerReviewScore(BigDecimal.valueOf(Math.min(100, Math.round(peerScore * 100.0) / 100.0)));

            // 4. Điểm cấp trên (15%)
            // Giữ nguyên nếu đã nhập trước đó, không ghi đè
            // (managerScore được nhập riêng qua endpoint PATCH)

            // Tính tổng và xếp loại
            score.computeTotal();
            results.add(scoreRepository.save(score));
        }

        // Cập nhật kỳ sang EVALUATING
        period.setStatus(KpiPeriod.PeriodStatus.EVALUATING);
        periodRepository.save(period);

        return ResponseEntity.ok(Map.of(
                "message", "Tính điểm KPI thành công cho " + results.size() + " nhân viên",
                "period", period.getName(),
                "count", results.size()));
    }

    /**
     * PATCH /api/kpi/periods/{periodId}/manager-score
     * Trưởng phòng nhập điểm cấp trên cho nhân viên
     */
    @PatchMapping("/periods/{periodId}/manager-score")
    @Transactional
    public ResponseEntity<?> setManagerScore(
            @PathVariable Long periodId,
            @RequestBody ManagerScoreRequest req) {

        if (req.managerScore() < 0 || req.managerScore() > 100)
            return ResponseEntity.badRequest().body(Map.of("error", "Điểm phải từ 0 đến 100"));

        KpiPeriod period = periodRepository.findById(periodId).orElse(null);
        if (period == null)
            return ResponseEntity.notFound().build();

        KpiScore score = scoreRepository
                .findByPeriodIdAndEmployeeId(periodId, req.employeeId())
                .orElse(new KpiScore());

        if (score.getId() == null) {
            score.setPeriod(period);
            employeeRepository.findById(req.employeeId()).ifPresent(score::setEmployee);
        }

        score.setManagerScore(BigDecimal.valueOf(req.managerScore()));
        score.computeTotal();
        return ResponseEntity.ok(scoreRepository.save(score));
    }

    // PEER REVIEWS

    /**
     * GET /api/kpi/periods/{periodId}/peer-reviews – Danh sách đánh giá đồng nghiệp
     */
    @GetMapping("/periods/{periodId}/peer-reviews")
    public ResponseEntity<List<PeerReview>> getPeerReviews(
            @PathVariable Long periodId,
            @RequestParam(required = false) Long revieweeId) {

        if (revieweeId != null)
            return ResponseEntity.ok(peerReviewRepository.findByPeriodIdAndRevieweeId(periodId, revieweeId));
        return ResponseEntity.ok(peerReviewRepository.findByPeriodIdAndRevieweeId(periodId, -1L));
    }

    /**
     * GET /api/kpi/periods/{periodId}/peer-reviews/by-reviewer/{reviewerId} – Đánh
     * giá của tôi
     */
    @GetMapping("/periods/{periodId}/peer-reviews/by-reviewer/{reviewerId}")
    public ResponseEntity<List<PeerReview>> getMyReviews(
            @PathVariable Long periodId,
            @PathVariable Long reviewerId) {
        return ResponseEntity.ok(peerReviewRepository.findByPeriodIdAndReviewerId(periodId, reviewerId));
    }

    /** POST /api/kpi/periods/{periodId}/peer-reviews – Gửi đánh giá đồng nghiệp */
    @PostMapping("/periods/{periodId}/peer-reviews")
    @Transactional
    public ResponseEntity<?> submitPeerReview(
            @PathVariable Long periodId,
            @RequestBody PeerReviewRequest req) {

        if (req.score() < 1 || req.score() > 5)
            return ResponseEntity.badRequest().body(Map.of("error", "Điểm phải từ 1 đến 5 sao"));
        if (req.reviewerId().equals(req.revieweeId()))
            return ResponseEntity.badRequest().body(Map.of("error", "Không thể tự đánh giá bản thân"));

        // Kiểm tra phân cấp vai trò: chỉ được đánh giá cấp dưới hoặc ngang cấp
        UserRole reviewerRole = userRepository.findByEmployeeId(req.reviewerId())
                .map(User::getRole).orElse(UserRole.CHUYEN_VIEN);
        UserRole revieweeRole = userRepository.findByEmployeeId(req.revieweeId())
                .map(User::getRole).orElse(UserRole.CHUYEN_VIEN);

        if (!canReview(reviewerRole, revieweeRole))
            return ResponseEntity.badRequest().body(Map.of(
                "error", "Không được phép đánh giá cấp trên. Chỉ được đánh giá cấp dưới hoặc đồng nghiệp cùng cấp."));

        KpiPeriod period = periodRepository.findById(periodId).orElse(null);
        if (period == null)
            return ResponseEntity.notFound().build();

        // Upsert: cập nhật nếu đã có
        PeerReview review = peerReviewRepository
                .findByPeriodIdAndReviewerIdAndRevieweeId(periodId, req.reviewerId(), req.revieweeId())
                .orElse(new PeerReview());

        review.setPeriod(period);
        employeeRepository.findById(req.reviewerId()).ifPresent(review::setReviewer);
        employeeRepository.findById(req.revieweeId()).ifPresent(review::setReviewee);
        review.setScore(req.score());
        review.setComment(req.comment());

        return ResponseEntity.ok(peerReviewRepository.save(review));
    }

    /**
     * Kiểm tra reviewer có được phép đánh giá reviewee không.
     * Quy tắc:
     *   ADMIN       → đánh giá tất cả
     *   TRUONG_PHONG→ đánh giá PHO_PHONG + CHUYEN_VIEN
     *   PHO_PHONG   → đánh giá CHUYEN_VIEN + PHO_PHONG khác
     *   CHUYEN_VIEN → chỉ đánh giá CHUYEN_VIEN khác
     */
    private boolean canReview(UserRole reviewer, UserRole reviewee) {
        int reviewerRank = roleRank(reviewer);
        int revieweeRank = roleRank(reviewee);
        // Chỉ được đánh giá nếu reviewer >= reviewee rank
        // (rank cao hơn = số nhỏ hơn theo thứ tự ADMIN=0, TP=1, PP=2, CV=3)
        return reviewerRank <= revieweeRank;
    }

    private int roleRank(UserRole role) {
        return switch (role) {
            case ADMIN        -> 0;
            case TRUONG_PHONG -> 1;
            case PHO_PHONG    -> 2;
            case CHUYEN_VIEN  -> 3;
        };
    }

    // Helper

    /** Đếm số ngày làm việc (thứ 2–6) trong khoảng ngày */
    private long countWeekdays(LocalDate start, LocalDate end) {
        long count = 0;
        LocalDate d = start;
        while (!d.isAfter(end)) {
            int dow = d.getDayOfWeek().getValue(); // 1=Mon, 7=Sun
            if (dow <= 5)
                count++;
            d = d.plusDays(1);
        }
        return count;
    }
}

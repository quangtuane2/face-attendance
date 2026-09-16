package com.example.attendance.service;

import com.example.attendance.entity.Meeting;
import com.example.attendance.entity.Task;
import com.example.attendance.repository.MeetingRepository;
import com.example.attendance.repository.TaskRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Scheduler kiểm tra định kỳ và gửi thông báo:
 * - Task sắp deadline (< 24h) — chạy mỗi 30 phút
 * - Meeting sắp bắt đầu (< 30 phút) — chạy mỗi phút
 */
@Service
public class NotificationScheduler {

    private static final Logger log = LoggerFactory.getLogger(NotificationScheduler.class);

    @Autowired private NotificationService notificationService;
    @Autowired private TaskRepository taskRepository;
    @Autowired private MeetingRepository meetingRepository;

    // Tránh gửi thông báo trùng lặp trong cùng ngày/phiên
    private final Set<String> notifiedTaskDeadlines  = new HashSet<>();
    private final Set<Long>   notifiedMeetings       = new HashSet<>();

    /**
     * Quét task sắp deadline (trong 24h tới) — chạy mỗi 30 phút.
     * Chỉ gửi 1 lần/task/ngày (reset khi restart server).
     */
    @Scheduled(fixedDelay = 30 * 60 * 1000) // 30 phút
    public void checkTaskDeadlines() {
        LocalDate today    = LocalDate.now();
        LocalDate tomorrow = today.plusDays(1);

        // Lấy task chưa hoàn thành, dueDate là hôm nay hoặc ngày mai
        List<Task> urgentTasks = taskRepository.findAll().stream()
            .filter(t -> t.getDueDate() != null)
            .filter(t -> !t.getDueDate().isBefore(today) && !t.getDueDate().isAfter(tomorrow))
            .filter(t -> t.getStatus() != Task.TaskStatus.DONE
                      && t.getStatus() != Task.TaskStatus.CANCELLED)
            .filter(t -> t.getAssignee() != null)
            .toList();

        for (Task task : urgentTasks) {
            // Key: taskId + dueDate để không spam nhiều lần trong ngày
            String key = task.getId() + "_" + task.getDueDate().toString();
            if (!notifiedTaskDeadlines.contains(key)) {
                notificationService.notifyTaskDeadline(task);
                notifiedTaskDeadlines.add(key);
                log.info("Deadline notification sent for task: {} (due: {})",
                    task.getTitle(), task.getDueDate());
            }
        }
    }

    /**
     * Quét meeting sắp bắt đầu (trong 30 phút tới) — chạy mỗi phút.
     * Chỉ gửi 1 lần/meeting.
     */
    @Scheduled(fixedDelay = 60 * 1000) // 1 phút
    public void checkUpcomingMeetings() {
        LocalDateTime now  = LocalDateTime.now();
        LocalDateTime soon = now.plusMinutes(30);

        List<Meeting> upcomingMeetings = meetingRepository.findUpcoming(now, soon);

        for (Meeting meeting : upcomingMeetings) {
            if (!notifiedMeetings.contains(meeting.getId())) {
                notificationService.notifyMeetingSoon(meeting);
                notifiedMeetings.add(meeting.getId());
                log.info("Meeting-soon notification sent for meeting: {} (at: {})",
                    meeting.getTitle(), meeting.getScheduledAt());
            }
        }
    }
}

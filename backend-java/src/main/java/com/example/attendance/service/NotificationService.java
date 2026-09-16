package com.example.attendance.service;

import com.example.attendance.dto.NotificationMessage;
import com.example.attendance.entity.Meeting;
import com.example.attendance.entity.Task;
import com.example.attendance.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

/**
 * Service gửi thông báo real-time qua WebSocket STOMP.
 * Thông báo gửi đến user-specific queue: /user/{username}/queue/notifications
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    @Autowired
    private SimpMessagingTemplate messagingTemplate;
    @Autowired
    private UserRepository userRepository;

    /**
     * Gửi thông báo đến một user cụ thể theo username.
     * Dùng /topic/notifications/{username} để tránh cần Spring Principal.
     */
    public void sendToUser(String username, NotificationMessage msg) {
        try {
            messagingTemplate.convertAndSend("/topic/notifications/" + username, msg);
            log.debug("Notification sent to user '{}': {}", username, msg.getTitle());
        } catch (Exception e) {
            log.error("Failed to send notification to user '{}': {}", username, e.getMessage());
        }
    }

    /**
     * Gửi thông báo broadcast đến tất cả user đang kết nối.
     */
    public void sendBroadcast(NotificationMessage msg) {
        try {
            messagingTemplate.convertAndSend("/topic/notifications", msg);
            log.debug("Broadcast notification sent: {}", msg.getTitle());
        } catch (Exception e) {
            log.error("Failed to send broadcast notification: {}", e.getMessage());
        }
    }

    /**
     * Gửi thông báo khi task được giao cho người dùng mới.
     * Tìm User account liên kết với Employee được giao task.
     */
    public void notifyTaskAssigned(Task task) {
        if (task.getAssignee() == null)
            return;

        Long employeeId = task.getAssignee().getId();
        // Tìm user account liên kết với employee này
        userRepository.findByEmployeeId(employeeId).ifPresent(user -> {
            NotificationMessage msg = new NotificationMessage(
                    NotificationMessage.NotificationType.TASK_ASSIGNED,
                    "📋 Bạn được giao việc mới",
                    "\"" + task.getTitle() + "\"" +
                            (task.getDueDate() != null ? " — Hạn: " + task.getDueDate() : ""),
                    "/tasks",
                    task.getId());
            sendToUser(user.getUsername(), msg);
        });
    }

    /**
     * Gửi thông báo deadline task đến assignee.
     */
    public void notifyTaskDeadline(Task task) {
        if (task.getAssignee() == null)
            return;

        Long employeeId = task.getAssignee().getId();
        userRepository.findByEmployeeId(employeeId).ifPresent(user -> {
            NotificationMessage msg = new NotificationMessage(
                    NotificationMessage.NotificationType.TASK_DEADLINE,
                    "⏰ Task sắp đến hạn!",
                    "\"" + task.getTitle() + "\" — Deadline: " + task.getDueDate(),
                    "/tasks",
                    task.getId());
            sendToUser(user.getUsername(), msg);
        });
    }

    /**
     * Gửi thông báo cuộc họp sắp bắt đầu đến tất cả participants.
     */
    public void notifyMeetingSoon(Meeting meeting) {
        if (meeting.getParticipants() == null || meeting.getParticipants().isEmpty())
            return;

        String timeStr = meeting.getScheduledAt()
                .toLocalTime().toString().substring(0, 5); // HH:mm

        // Gửi cho từng participant
        meeting.getParticipants().forEach(participant -> {
            if (participant.getEmployee() == null)
                return;
            Long empId = participant.getEmployee().getId();
            userRepository.findByEmployeeId(empId).ifPresent(user -> {
                NotificationMessage msg = new NotificationMessage(
                        NotificationMessage.NotificationType.MEETING_SOON,
                        "📅 Cuộc họp sắp bắt đầu",
                        "\"" + meeting.getTitle() + "\" lúc " + timeStr,
                        "/meetings",
                        meeting.getId());
                sendToUser(user.getUsername(), msg);
            });
        });

        // Gửi cho organizer nếu chưa trong participants
        if (meeting.getOrganizer() != null) {
            Long orgEmpId = meeting.getOrganizer().getId();
            boolean isParticipant = meeting.getParticipants().stream()
                    .anyMatch(p -> p.getEmployee() != null && p.getEmployee().getId().equals(orgEmpId));
            if (!isParticipant) {
                userRepository.findByEmployeeId(orgEmpId).ifPresent(user -> {
                    NotificationMessage msg = new NotificationMessage(
                            NotificationMessage.NotificationType.MEETING_SOON,
                            "📅 Cuộc họp sắp bắt đầu",
                            "\"" + meeting.getTitle() + "\" lúc " + timeStr,
                            "/meetings",
                            meeting.getId());
                    sendToUser(user.getUsername(), msg);
                });
            }
        }
    }
}

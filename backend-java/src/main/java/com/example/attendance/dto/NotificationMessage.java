package com.example.attendance.dto;

import java.time.LocalDateTime;

/**
 * DTO gửi qua WebSocket STOMP đến frontend.
 */
public class NotificationMessage {

    public enum NotificationType {
        TASK_ASSIGNED,   // Được giao task mới
        TASK_DEADLINE,   // Task sắp đến deadline (< 24h)
        MEETING_SOON     // Cuộc họp sắp bắt đầu (< 30 phút)
    }

    private NotificationType type;
    private String title;
    private String body;
    private String link;          // route frontend, vd: /tasks, /meetings
    private Long   referenceId;   // taskId hoặc meetingId
    private LocalDateTime createdAt;

    public NotificationMessage() {}

    public NotificationMessage(NotificationType type, String title, String body,
                                String link, Long referenceId) {
        this.type        = type;
        this.title       = title;
        this.body        = body;
        this.link        = link;
        this.referenceId = referenceId;
        this.createdAt   = LocalDateTime.now();
    }

    // Getters & Setters
    public NotificationType getType()        { return type; }
    public void setType(NotificationType t)  { this.type = t; }

    public String getTitle()                 { return title; }
    public void setTitle(String title)       { this.title = title; }

    public String getBody()                  { return body; }
    public void setBody(String body)         { this.body = body; }

    public String getLink()                  { return link; }
    public void setLink(String link)         { this.link = link; }

    public Long getReferenceId()             { return referenceId; }
    public void setReferenceId(Long id)      { this.referenceId = id; }

    public LocalDateTime getCreatedAt()      { return createdAt; }
    public void setCreatedAt(LocalDateTime t){ this.createdAt = t; }
}

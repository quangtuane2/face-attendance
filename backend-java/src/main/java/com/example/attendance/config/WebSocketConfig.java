package com.example.attendance.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * Cấu hình WebSocket STOMP broker.
 * - Endpoint kết nối: /ws (với SockJS fallback)
 * - Application prefix: /app
 * - Broker prefix: /topic (broadcast), /user (user-specific queue)
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Prefix cho các message gửi từ client đến @MessageMapping methods
        registry.setApplicationDestinationPrefixes("/app");

        // Simple in-memory broker: broadcast /topic/*, user-specific /user/*
        registry.enableSimpleBroker("/topic", "/user");

        // Prefix dùng bởi SimpMessagingTemplate.convertAndSendToUser()
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Native WebSocket endpoint (dùng ws://localhost:8080/ws/websocket từ frontend)
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");

        // SockJS fallback (dự phòng nếu cần dùng sau)
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }
}

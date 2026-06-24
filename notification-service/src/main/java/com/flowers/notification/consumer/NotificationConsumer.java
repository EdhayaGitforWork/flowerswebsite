package com.flowers.notification.consumer;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class NotificationConsumer {

    private final List<String> receivedEvents = new ArrayList<>();

    @KafkaListener(topics = "order-events", groupId = "notification-group")
    public void consumeOrderEvent(String message) {
        System.out.println("[Notification Service] Received Kafka Event: " + message);
        synchronized (receivedEvents) {
            receivedEvents.add(message);
            // Keep only latest 50 events in memory
            if (receivedEvents.size() > 50) {
                receivedEvents.remove(0);
            }
        }
    }

    public List<String> getReceivedEvents() {
        synchronized (receivedEvents) {
            return new ArrayList<>(receivedEvents);
        }
    }
}

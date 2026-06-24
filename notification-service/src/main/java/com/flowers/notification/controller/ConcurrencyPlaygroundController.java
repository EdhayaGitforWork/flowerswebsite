package com.flowers.notification.controller;

import com.flowers.notification.consumer.NotificationConsumer;
import com.flowers.notification.service.ConcurrencyPlaygroundService;
import com.flowers.notification.service.ConcurrencyPlaygroundService.ExecutionSummary;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/concurrency")
@CrossOrigin(origins = "*")
public class ConcurrencyPlaygroundController {

    @Autowired
    private ConcurrencyPlaygroundService playgroundService;

    @Autowired
    private NotificationConsumer notificationConsumer;

    @GetMapping("/run-batch")
    public ExecutionSummary runBatch(
            @RequestParam(defaultValue = "10") int taskCount,
            @RequestParam(defaultValue = "FIXED") String mode,
            @RequestParam(defaultValue = "4") int poolSize) {

        System.out.println("[Concurrency Controller] Running batch of size " + taskCount + " with mode " + mode);
        
        switch (mode.toUpperCase()) {
            case "MANUAL":
                return playgroundService.runManualThreads(taskCount);
            case "FIXED":
                return playgroundService.runFixedThreadPool(taskCount, poolSize);
            case "CACHED":
                return playgroundService.runCachedThreadPool(taskCount);
            case "CF_PIPELINE":
                return playgroundService.runCompletableFuturePipeline(taskCount);
            default:
                throw new IllegalArgumentException("Invalid execution mode. Choose MANUAL, FIXED, CACHED, or CF_PIPELINE.");
        }
    }

    @GetMapping("/events")
    public List<String> getConsumedEvents() {
        return notificationConsumer.getReceivedEvents();
    }
}

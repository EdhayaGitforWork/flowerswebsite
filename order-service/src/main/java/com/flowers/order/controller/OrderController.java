package com.flowers.order.controller;

import com.flowers.order.model.Order;
import com.flowers.order.repository.OrderRepository;
import com.flowers.order.service.OrderService;
import com.flowers.order.service.TransactionalPropagationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
@CrossOrigin(origins = "*")
public class OrderController {

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private TransactionalPropagationService propagationService;

    // Static list to capture memory leak (referenced by GC root, preventing garbage collection)
    private static final List<byte[]> leakList = new ArrayList<>();

    // Lock objects for deadlock simulation
    private final Object lock1 = new Object();
    private final Object lock2 = new Object();

    @GetMapping
    public List<Order> getAllOrders() {
        return orderRepository.findAll();
    }

    @PostMapping("/checkout")
    public ResponseEntity<Order> checkout(@RequestBody Map<String, Object> request) {
        Long productId = Long.valueOf(request.get("productId").toString());
        String productName = request.get("productName").toString();
        int quantity = Integer.parseInt(request.get("quantity").toString());
        BigDecimal price = new BigDecimal(request.get("price").toString());

        Order order = orderService.processCheckout(productId, productName, quantity, price);
        return ResponseEntity.ok(order);
    }

    @PostMapping("/simulate-pool-hold")
    public ResponseEntity<String> simulatePoolHold(@RequestParam(defaultValue = "10000") int sleepMs) {
        orderService.holdDatabaseConnection(sleepMs);
        return ResponseEntity.ok("Successfully completed pool hold of " + sleepMs + "ms");
    }

    // ==========================================
    // TRANSACTIONAL BEHAVIOR DEMO ENDPOINTS
    // ==========================================

    @PostMapping("/diagnostics/transactional/required-rollback")
    public ResponseEntity<String> requiredRollback(@RequestParam String flowerName) {
        try {
            propagationService.demoRequiredRollback(flowerName);
            return ResponseEntity.ok("Success");
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Caught exception: " + e.getMessage() + ". Check database to verify order AND audit logs rolled back.");
        }
    }

    @PostMapping("/diagnostics/transactional/requires-new-rollback")
    public ResponseEntity<String> requiresNewRollback(@RequestParam String flowerName) {
        try {
            propagationService.demoRequiresNewRollback(flowerName);
            return ResponseEntity.ok("Success");
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Caught exception: " + e.getMessage() + ". Check database: order is rolled back, but audit log is PERSISTED!");
        }
    }

    @PostMapping("/diagnostics/transactional/checked-no-rollback")
    public ResponseEntity<String> checkedNoRollback(@RequestParam String flowerName) {
        try {
            propagationService.demoCheckedExceptionNoRollback(flowerName);
            return ResponseEntity.ok("Success");
        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Caught checked IOException: " + e.getMessage() + ". Check database: order is STILL SAVED because Spring does not roll back checked exceptions by default.");
        }
    }

    @PostMapping("/diagnostics/transactional/checked-rollback-with-rollbackfor")
    public ResponseEntity<String> checkedRollback(@RequestParam String flowerName) {
        try {
            propagationService.demoCheckedExceptionRollback(flowerName);
            return ResponseEntity.ok("Success");
        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Caught checked IOException: " + e.getMessage() + ". Check database: order rolled back successfully due to rollbackFor = Exception.class.");
        }
    }

    @PostMapping("/diagnostics/transactional/self-invocation")
    public ResponseEntity<String> selfInvocation(@RequestParam String flowerName) {
        try {
            propagationService.demoSelfInvocationBypass(flowerName);
            return ResponseEntity.ok("Success");
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body("Caught exception: " + e.getMessage() + ". Check database: order is STILL SAVED because self-invocation bypassed the AOP proxy.");
        }
    }

    // ==========================================
    // JVM & MEMORY DIAGNOSTICS
    // ==========================================

    @PostMapping("/diagnostics/leak")
    public ResponseEntity<Map<String, Object>> triggerLeak() {
        // Allocate 20MB byte array and add to static list
        byte[] data = new byte[20 * 1024 * 1024];
        leakList.add(data);

        long freeMemory = Runtime.getRuntime().freeMemory();
        long totalMemory = Runtime.getRuntime().totalMemory();
        long maxMemory = Runtime.getRuntime().maxMemory();

        Map<String, Object> stats = new HashMap<>();
        stats.put("leakListSize", leakList.size());
        stats.put("allocatedMB", leakList.size() * 20);
        stats.put("freeMemoryMB", freeMemory / (1024 * 1024));
        stats.put("totalMemoryMB", totalMemory / (1024 * 1024));
        stats.put("maxMemoryMB", maxMemory / (1024 * 1024));
        
        System.out.println("[Diagnostics] Leak triggered. Allocated total: " + (leakList.size() * 20) + "MB. JVM Free memory: " + (freeMemory / (1024 * 1024)) + "MB");

        return ResponseEntity.ok(stats);
    }

    @PostMapping("/diagnostics/leak/clear")
    public ResponseEntity<String> clearLeak() {
        leakList.clear();
        System.gc(); // Suggest garbage collection
        return ResponseEntity.ok("Cleared static leak list and requested GC.");
    }

    @PostMapping("/diagnostics/deadlock")
    public ResponseEntity<String> triggerDeadlock() {
        new Thread(() -> {
            synchronized (lock1) {
                System.out.println("[Deadlock-Thread-1] Acquired lock1. Waiting to acquire lock2...");
                try { Thread.sleep(1000); } catch (InterruptedException e) {}
                synchronized (lock2) {
                    System.out.println("[Deadlock-Thread-1] Acquired lock2!");
                }
            }
        }, "Sandbox-Deadlock-Thread-1").start();

        new Thread(() -> {
            synchronized (lock2) {
                System.out.println("[Deadlock-Thread-2] Acquired lock2. Waiting to acquire lock1...");
                try { Thread.sleep(1000); } catch (InterruptedException e) {}
                synchronized (lock1) {
                    System.out.println("[Deadlock-Thread-2] Acquired lock1!");
                }
            }
        }, "Sandbox-Deadlock-Thread-2").start();

        System.out.println("[Diagnostics] Triggered deadlock between 'Sandbox-Deadlock-Thread-1' and 'Sandbox-Deadlock-Thread-2'. Use jstack or VisualVM to troubleshoot.");
        return ResponseEntity.ok("Deadlock threads spawned. Run thread dump to identify deadlock.");
    }
}

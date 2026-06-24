package com.flowers.payment.controller;

import com.flowers.payment.service.PayPalService;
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

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/payments")
@CrossOrigin(origins = "*")
public class PaymentController {

    @Autowired
    private PayPalService payPalService;

    // Simulated instability metrics (for Resilience4j testing)
    private static int latencyMs = 0;
    private static int failureRate = 0; // percentage (0 to 100)

    @GetMapping("/config")
    public Map<String, Object> getConfig() {
        Map<String, Object> config = new HashMap<>();
        config.put("latencyMs", latencyMs);
        config.put("failureRate", failureRate);
        return config;
    }

    @PostMapping("/configure")
    public Map<String, Object> configure(@RequestBody Map<String, Integer> request) {
        if (request.containsKey("latencyMs")) {
            latencyMs = request.get("latencyMs");
        }
        if (request.containsKey("failureRate")) {
            failureRate = request.get("failureRate");
        }
        return getConfig();
    }

    private void applySimulatedInstability() {
        // Inject latency
        if (latencyMs > 0) {
            try {
                System.out.println("[Payment Service] Simulating network latency: " + latencyMs + "ms");
                Thread.sleep(latencyMs);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        // Inject failure rate
        if (failureRate > 0) {
            int randomPercent = (int) (Math.random() * 100);
            if (randomPercent < failureRate) {
                System.out.println("[Payment Service] Simulating 500 Internal Server Error (Failure rate: " + failureRate + "%)");
                throw new RuntimeException("Simulated payment processor failure!");
            }
        }
    }

    @PostMapping("/paypal/create")
    public ResponseEntity<Map<String, Object>> createPayPalOrder(@RequestBody Map<String, Object> request) {
        applySimulatedInstability();
        BigDecimal amount = new BigDecimal(request.get("amount").toString());
        String currency = request.getOrDefault("currency", "GBP").toString();
        Map<String, Object> order = payPalService.createOrder(amount, currency);
        return ResponseEntity.ok(order);
    }

    @PostMapping("/paypal/capture")
    public ResponseEntity<Map<String, Object>> capturePayPalOrder(@RequestParam String orderId) {
        applySimulatedInstability();
        Map<String, Object> result = payPalService.captureOrder(orderId);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/process")
    public ResponseEntity<Map<String, Object>> processPayment(@RequestBody Map<String, Object> request) {
        applySimulatedInstability();
        BigDecimal amount = new BigDecimal(request.get("amount").toString());
        System.out.println("[Payment Service] Processing card payment for amount: " + amount);
        
        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("transactionId", "TXN-" + System.currentTimeMillis());
        response.put("amount", amount);
        return ResponseEntity.ok(response);
    }
}

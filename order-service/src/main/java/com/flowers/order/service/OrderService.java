package com.flowers.order.service;

import com.flowers.order.model.Order;
import com.flowers.order.repository.OrderRepository;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

@Service
public class OrderService {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    @Value("${payment.service.url}")
    private String paymentServiceUrl;

    @Value("${product.service.url}")
    private String productServiceUrl;

    private final RestTemplate restTemplate = new RestTemplate();

    /**
     * Standard Checkout Flow. 
     * Uses @Transactional to ensure that if anything fails (e.g. database error),
     * the local order state rolls back.
     * Integrates Resilience4j Circuit Breaker for the payment integration.
     */
    @Transactional
    @CircuitBreaker(name = "paymentService", fallbackMethod = "fallbackPayment")
    public Order processCheckout(Long productId, String productName, int quantity, BigDecimal price) {
        System.out.println("[OrderService] Starting checkout transaction for: " + productName);
        
        // 1. Create order in PENDING status
        BigDecimal total = price.multiply(BigDecimal.valueOf(quantity));
        Order order = new Order(productId, productName, quantity, total, "PENDING", null);
        order = orderRepository.save(order);

        // 2. Reduce stock via product-service (REST call)
        String reduceStockUrl = productServiceUrl + "/api/products/" + productId + "/reduce-stock?quantity=" + quantity;
        restTemplate.put(reduceStockUrl, null);

        // 3. Initiate payment via payment-service (REST call)
        String paymentUrl = paymentServiceUrl + "/api/payments/paypal/create";
        Map<String, Object> paymentRequest = new HashMap<>();
        paymentRequest.put("amount", total);
        paymentRequest.put("currency", "GBP");

        ResponseEntity<Map> paymentResponse = restTemplate.postForEntity(paymentUrl, paymentRequest, Map.class);
        Map<String, Object> paymentResult = paymentResponse.getBody();

        if (paymentResult != null && paymentResult.containsKey("id")) {
            order.setPaypalOrderId((String) paymentResult.get("id"));
            order.setPaymentStatus("CREATED"); // Created in PayPal, awaiting approval
            order = orderRepository.save(order);
        } else {
            throw new RuntimeException("Failed to generate payment order");
        }

        // 4. Send Kafka Event
        publishOrderEvent(order);

        return order;
    }

    /**
     * Fallback method if the Circuit Breaker opens or payment service fails.
     * Note: In a real environment, you might save the order as PENDING_PAYMENT or return a custom error.
     * In this sandbox, we return an order flagged as "FAILED" with the error details.
     *
     * IMPORTANT: Since the original transaction was interrupted by an exception,
     * the transaction will be marked as rollback-only if we throw an exception.
     * But since we intercept it in the fallback and return a response without rethrowing,
     * the order will actually be SAVED in the DB in a FAILED state!
     */
    public Order fallbackPayment(Long productId, String productName, int quantity, BigDecimal price, Throwable t) {
        System.err.println("[OrderService] Payment Service fallback triggered. Reason: " + t.getMessage());
        BigDecimal total = price.multiply(BigDecimal.valueOf(quantity));
        Order failedOrder = new Order(productId, productName, quantity, total, "FAILED (Gateway Down: " + t.getMessage() + ")", "N/A");
        // Save to DB to show that fallback captured the failure
        return orderRepository.save(failedOrder);
    }

    public void publishOrderEvent(Order order) {
        try {
            String message = String.format("{\"orderId\":%d,\"productName\":\"%s\",\"quantity\":%d,\"total\":%s,\"status\":\"%s\"}",
                    order.getId(), order.getProductName(), order.getQuantity(), order.getTotalPrice().toString(), order.getPaymentStatus());
            System.out.println("[OrderService] Publishing Kafka Event: " + message);
            kafkaTemplate.send("order-events", message);
        } catch (Exception e) {
            System.err.println("[OrderService] Kafka publishing failed: " + e.getMessage());
        }
    }

    /**
     * Simulated connection-pool hold for HikariCP demonstration.
     * Takes a connection and sleeps, causing pool exhaustion if called multiple times.
     */
    @Transactional
    public void holdDatabaseConnection(int sleepTimeMs) {
        System.out.println("[OrderService] Holding database connection in transaction for " + sleepTimeMs + "ms");
        // Run a dummy query to force Hikari to acquire a real connection
        orderRepository.count();
        try {
            Thread.sleep(sleepTimeMs);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        System.out.println("[OrderService] Database connection released.");
    }
}

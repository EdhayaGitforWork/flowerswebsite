package com.flowers.order.service;

import com.flowers.order.model.Order;
import com.flowers.order.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.math.BigDecimal;

@Service
public class TransactionalPropagationService {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private AuditLogService auditLogService;

    /**
     * Demo 1: Both outer and inner use REQUIRED.
     * Outer rolls back, so inner REQUIRED audit log rolls back too!
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public void demoRequiredRollback(String flowerName) {
        Order order = new Order(99L, flowerName, 1, new BigDecimal("10.00"), "PROPAGATION_REQUIRED", "NONE");
        orderRepository.save(order);

        // This will join the outer transaction
        auditLogService.logMessageRequired("REQUIRED outer order created for " + flowerName);

        System.out.println("[PropagationService] Intentionally throwing RuntimeException to roll back REQUIRED...");
        throw new RuntimeException("Simulated error in outer service method");
    }

    /**
     * Demo 2: Outer uses REQUIRED, inner uses REQUIRES_NEW.
     * Outer rolls back, but inner REQUIRES_NEW audit log persists!
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public void demoRequiresNewRollback(String flowerName) {
        Order order = new Order(99L, flowerName, 1, new BigDecimal("10.00"), "PROPAGATION_REQUIRES_NEW", "NONE");
        orderRepository.save(order);

        // This runs in a SEPARATE transaction
        auditLogService.logMessageRequiresNew("REQUIRES_NEW outer order created for " + flowerName);

        System.out.println("[PropagationService] Intentionally throwing RuntimeException to roll back outer...");
        throw new RuntimeException("Simulated error in outer service method");
    }

    /**
     * Demo 3: Checked Exception without rollbackFor.
     * Spring transactions do NOT roll back on checked exceptions by default!
     * So the database record is STILL SAVED.
     */
    @Transactional
    public void demoCheckedExceptionNoRollback(String flowerName) throws IOException {
        Order order = new Order(99L, flowerName, 1, new BigDecimal("10.00"), "CHECKED_NO_ROLLBACK", "NONE");
        orderRepository.save(order);

        System.out.println("[PropagationService] Throwing checked IOException (default: no rollback)...");
        throw new IOException("Simulated checked exception");
    }

    /**
     * Demo 4: Checked Exception with rollbackFor.
     * The transaction rolls back properly!
     */
    @Transactional(rollbackFor = Exception.class)
    public void demoCheckedExceptionRollback(String flowerName) throws IOException {
        Order order = new Order(99L, flowerName, 1, new BigDecimal("10.00"), "CHECKED_WITH_ROLLBACK", "NONE");
        orderRepository.save(order);

        System.out.println("[PropagationService] Throwing checked IOException with rollbackFor = Exception.class...");
        throw new IOException("Simulated checked exception");
    }

    /**
     * Demo 5: Self-invocation Proxy Bypass.
     * This is a public non-transactional method calling a local @Transactional method.
     * Because the call bypasses the Spring AOP Proxy, the transaction NEVER starts!
     * The database changes are committed immediately, and throwing an exception does NOT roll it back!
     */
    public void demoSelfInvocationBypass(String flowerName) {
        System.out.println("[PropagationService] Calling local transactional method via self-invocation...");
        // Bypasses the proxy!
        this.localTransactionalMethod(flowerName);
    }

    @Transactional
    public void localTransactionalMethod(String flowerName) {
        Order order = new Order(99L, flowerName, 1, new BigDecimal("10.00"), "SELF_INVOCATION_BYPASS", "NONE");
        orderRepository.save(order);

        System.out.println("[PropagationService] Throwing exception inside local transactional method...");
        throw new RuntimeException("Simulated error inside local transactional method");
    }
}

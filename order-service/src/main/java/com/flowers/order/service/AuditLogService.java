package com.flowers.order.service;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Entity
@Table(name = "audit_logs")
class AuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String message;
    private LocalDateTime timestamp = LocalDateTime.now();

    public AuditLog() {}
    public AuditLog(String message) { this.message = message; }

    public Long getId() { return id; }
    public String getMessage() { return message; }
    public LocalDateTime getTimestamp() { return timestamp; }
}

@Repository
interface AuditLogRepository extends JpaRepository<AuditLog, Long> {}

@Service
public class AuditLogService {

    @Autowired
    private AuditLogRepository auditLogRepository;

    /**
     * Propagation.REQUIRES_NEW suspends the outer transaction (if any)
     * and runs this method in a brand-new database transaction connection.
     * Even if the outer transaction rolls back, this log will remain saved.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logMessageRequiresNew(String message) {
        System.out.println("[AuditLogService] Saving audit log in REQUIRES_NEW transaction: " + message);
        auditLogRepository.save(new AuditLog(message));
    }

    /**
     * Propagation.REQUIRED joins the existing outer transaction.
     * If the outer transaction rolls back, this log rolls back too.
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public void logMessageRequired(String message) {
        System.out.println("[AuditLogService] Saving audit log in REQUIRED transaction: " + message);
        auditLogRepository.save(new AuditLog(message));
    }
}

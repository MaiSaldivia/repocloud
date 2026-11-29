package cl.duoc.msaudit.repository;

import cl.duoc.msaudit.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    boolean existsByEventId(String eventId);

    List<AuditLog> findAllByOrderByTimestampDesc();

    List<AuditLog> findByEntityIdOrderByTimestampAsc(String entityId);

    @Query("SELECT a FROM AuditLog a WHERE " +
           "(:actor IS NULL OR LOWER(a.actor) LIKE LOWER(CONCAT('%', :actor, '%'))) AND " +
           "(:action IS NULL OR LOWER(a.action) = LOWER(:action)) AND " +
           "(:entityId IS NULL OR a.entityId = :entityId) AND " +
           "(:fromDate IS NULL OR a.timestamp >= :fromDate) AND " +
           "(:toDate IS NULL OR a.timestamp <= :toDate) " +
           "ORDER BY a.timestamp DESC")
    List<AuditLog> searchAuditLogs(
            @Param("actor") String actor,
            @Param("action") String action,
            @Param("entityId") String entityId,
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate
    );
}
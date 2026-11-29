package cl.duoc.msreport.repository;

import cl.duoc.msreport.model.OrderMetric;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;

public interface OrderMetricRepository extends JpaRepository<OrderMetric, Long> {
    List<OrderMetric> findByCreatedAtAfter(LocalDateTime since);
}
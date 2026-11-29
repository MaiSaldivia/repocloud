package cl.duoc.msreport.repository;

import cl.duoc.msreport.model.ProductSalesMetric;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProductSalesMetricRepository extends JpaRepository<ProductSalesMetric, String> {
    List<ProductSalesMetric> findAllByOrderByTotalUnitsSoldDesc();
}
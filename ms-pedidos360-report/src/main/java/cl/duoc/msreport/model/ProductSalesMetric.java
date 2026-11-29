package cl.duoc.msreport.model;

import jakarta.persistence.*;

@Entity
@Table(name = "report_product_sales")
public class ProductSalesMetric {

    @Id
    private String productName;

    private Long totalUnitsSold;
    private Double totalRevenue;

    public ProductSalesMetric() {}

    public ProductSalesMetric(String productName, Long totalUnitsSold, Double totalRevenue) {
        this.productName = productName;
        this.totalUnitsSold = totalUnitsSold;
        this.totalRevenue = totalRevenue;
    }

    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public Long getTotalUnitsSold() { return totalUnitsSold; }
    public void setTotalUnitsSold(Long totalUnitsSold) { this.totalUnitsSold = totalUnitsSold; }
    public Double getTotalRevenue() { return totalRevenue; }
    public void setTotalRevenue(Double totalRevenue) { this.totalRevenue = totalRevenue; }
}
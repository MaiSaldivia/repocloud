package cl.duoc.msreport.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "report_order_metrics")
public class OrderMetric {

    @Id
    private Long orderId;

    private String customerEmail;
    private String currentStatus;
    private Double totalAmount;
    private Integer quantity;
    private String itemDescription;
    private Boolean invoiced;

    private LocalDateTime createdAt;
    private LocalDateTime deliveredAt;
    private LocalDateTime lastUpdatedAt;

    // Lead time en minutos (entre CREADO y ENTREGADO)
    private Double leadTimeMinutes;

    public OrderMetric() {}

    public Long getOrderId() { return orderId; }
    public void setOrderId(Long orderId) { this.orderId = orderId; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCurrentStatus() { return currentStatus; }
    public void setCurrentStatus(String currentStatus) { this.currentStatus = currentStatus; }
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public String getItemDescription() { return itemDescription; }
    public void setItemDescription(String itemDescription) { this.itemDescription = itemDescription; }
    public Boolean getInvoiced() { return invoiced; }
    public void setInvoiced(Boolean invoiced) { this.invoiced = invoiced; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(LocalDateTime deliveredAt) { this.deliveredAt = deliveredAt; }
    public LocalDateTime getLastUpdatedAt() { return lastUpdatedAt; }
    public void setLastUpdatedAt(LocalDateTime lastUpdatedAt) { this.lastUpdatedAt = lastUpdatedAt; }
    public Double getLeadTimeMinutes() { return leadTimeMinutes; }
    public void setLeadTimeMinutes(Double leadTimeMinutes) { this.leadTimeMinutes = leadTimeMinutes; }
}
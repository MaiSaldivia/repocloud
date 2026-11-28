package cl.duoc.mscatalog.service;

import cl.duoc.mscatalog.model.Product;
import cl.duoc.mscatalog.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class CatalogService {

    @Autowired
    private ProductRepository productRepository;

    public List<Product> getAllProducts() {
        return productRepository.findAll();
    }

    public Optional<Product> getProductById(Long id) {
        return productRepository.findById(id);
    }

    public Product saveProduct(Product product) {
        return productRepository.save(product);
    }

    public Optional<Product> updateProduct(Long id, Product details) {
        return productRepository.findById(id).map(product -> {
            product.setName(details.getName());
            product.setDescription(details.getDescription());
            product.setPrice(details.getPrice());
            product.setStock(details.getStock());
            return productRepository.save(product);
        });
    }

    @Transactional
    public Optional<Product> adjustStock(Long id, int delta) {
        return productRepository.findById(id).map(product -> {
            int nuevoStock = product.getStock() + delta;
            if (nuevoStock < 0) {
                throw new IllegalArgumentException("Stock insuficiente para el producto: " + product.getName());
            }
            product.setStock(nuevoStock);
            return productRepository.save(product);
        });
    }

    public void deleteProduct(Long id) {
        productRepository.deleteById(id);
    }
}
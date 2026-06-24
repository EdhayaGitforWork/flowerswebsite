package com.flowers.product;

import com.flowers.product.model.Product;
import com.flowers.product.repository.ProductRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.math.BigDecimal;

@SpringBootApplication
public class ProductServiceApplication {

    public static void main(String[] resignation) {
        SpringApplication.run(ProductServiceApplication.class, resignation);
    }

    @Bean
    public CommandLineRunner initDatabase(ProductRepository repository) {
        return args -> {
            if (repository.count() == 0) {
                repository.save(new Product(
                        "Royal Purple Orchids",
                        "Exotic and elegant purple orchids that represent royalty, luxury, and admiration. Perfect for upscale gifts.",
                        new BigDecimal("29.99"),
                        50,
                        "/assets/purple_orchids.png"
                ));
                repository.save(new Product(
                        "Midnight Velvet Roses",
                        "Deep crimson and dark velvet red roses, expressing absolute passion, mystery, and premium romance.",
                        new BigDecimal("19.99"),
                        100,
                        "/assets/midnight_roses.png"
                ));
                repository.save(new Product(
                        "Alabaster Lilies",
                        "Pure white alabaster lilies symbolizing purity, rebirth, and majestic beauty. Offers a wonderful fresh fragrance.",
                        new BigDecimal("24.99"),
                        75,
                        "/assets/white_lilies.png"
                ));
                repository.save(new Product(
                        "Neon Amethyst Tulips",
                        "Charming pink and violet tulips that glow with positive energy, new beginnings, and vibrant joy.",
                        new BigDecimal("14.99"),
                        120,
                        "/assets/neon_tulips.png"
                ));
                repository.save(new Product(
                        "Solar Gold Sunflowers",
                        "Bright solar gold sunflowers that capture the warmth and longevity of summer sunshine. Spreads warmth and happiness.",
                        new BigDecimal("18.50"),
                        80,
                        "/assets/gold_sunflowers.png"
                ));
                System.out.println("Product Database seeded successfully!");
            }
        };
    }
}

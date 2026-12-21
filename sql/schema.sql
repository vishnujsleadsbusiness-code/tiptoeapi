-- TIPTOE API: MySQL tables.
-- The API creates these by itself on first start (CREATE TABLE IF NOT EXISTS),
-- so running this file by hand is optional (e.g. for a DBA or a hosted MySQL without CREATE rights for the app user).
-- Generated from lib/db/mysqlSchema.ts. Each record is kept whole in `data` (JSON); the other columns are filled by MySQL from it.

CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `sku` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.sku')), 'null'), 191)) STORED,
  `name` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.name')), 'null'), 191)) STORED,
  `category_id` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.categoryId')), 'null'), 191)) STORED,
  `brand_id` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.brandId')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_sku` (`sku`),
  KEY `idx_category_id` (`category_id`),
  KEY `idx_brand_id` (`brand_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `slug` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.slug')), 'null'), 191)) STORED,
  `name` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.name')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `brands` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `slug` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.slug')), 'null'), 191)) STORED,
  `name` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.name')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `number` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.number')), 'null'), 191)) STORED,
  `customer_id` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.customerId')), 'null'), 191)) STORED,
  `status` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.status')), 'null'), 191)) STORED,
  `payment_status` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.paymentStatus')), 'null'), 191)) STORED,
  `channel` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.channel')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  UNIQUE KEY `idx_number` (`number`),
  KEY `idx_customer_id` (`customer_id`),
  KEY `idx_status` (`status`),
  KEY `idx_channel` (`channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expenses` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `title` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.title')), 'null'), 191)) STORED,
  `category` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.category')), 'null'), 191)) STORED,
  `date` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.date')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_category` (`category`),
  KEY `idx_date` (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customers` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `name` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.name')), 'null'), 191)) STORED,
  `phone` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.phone')), 'null'), 191)) STORED,
  `email` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.email')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_phone` (`phone`),
  KEY `idx_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupons` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `code` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.code')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `banners` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `title` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.title')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reviews` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `product_id` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.productId')), 'null'), 191)) STORED,
  `status` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.status')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_product_id` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_history` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `product_id` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.productId')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_product_id` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activities` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `type` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.type')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(64) NOT NULL,
  `data` JSON NOT NULL,
  `created_at` VARCHAR(40) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.createdAt')), 'null'), 40)) STORED,
  `type` VARCHAR(191) GENERATED ALWAYS AS (LEFT(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.type')), 'null'), 191)) STORED,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_meta` (
  `key` VARCHAR(64) NOT NULL,
  `value` JSON NULL,
  `saved_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

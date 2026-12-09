-- ==========================================================
-- SOMOS GENTLEMAN: base de datos con datos de prueba
-- ==========================================================
-- Lo carga POST /backend/restablecer en la base de config/config.php.
-- También se puede importar a mano desde phpMyAdmin, con la base ya elegida.

SET FOREIGN_KEY_CHECKS = 0;

-- 1. ELIMINACIÓN DE TABLAS
DROP TABLE IF EXISTS `lookbooks_compartidos`;
DROP TABLE IF EXISTS `lookbooks`;
DROP TABLE IF EXISTS `pedidos_items`;
DROP TABLE IF EXISTS `productos_stock`;
DROP TABLE IF EXISTS `pedidos`;
DROP TABLE IF EXISTS `productos`;
DROP TABLE IF EXISTS `usuarios`;

-- 2. CREACIÓN DE TABLAS

-- foto_perfil: NULL = sin foto (el sitio muestra las iniciales)
CREATE TABLE IF NOT EXISTS `usuarios` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `nombre_completo` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `foto_perfil` VARCHAR(255) DEFAULT NULL,
    `rol` ENUM('cliente', 'admin') DEFAULT 'cliente' NOT NULL,
    `telefono` VARCHAR(30) DEFAULT NULL,
    -- Una cuenta suspendida no puede iniciar sesión ni usar la API
    `suspendido` BOOLEAN NOT NULL DEFAULT FALSE,
    `motivo_suspension` VARCHAR(255) DEFAULT NULL,
    `fecha_registro` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Las fotos están en assets/images/productos/{categoria}/{modelo}/{detalle}/: imagenes es la lista de archivos
CREATE TABLE IF NOT EXISTS `productos` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `nombre` VARCHAR(100) NOT NULL,
    `referencia` VARCHAR(40) DEFAULT NULL,
    `descripcion` VARCHAR(450),
    `precio` DECIMAL(10, 2) NOT NULL,
    `descuento` VARCHAR(20) DEFAULT NULL,
    `categoria` VARCHAR(50) NOT NULL,
    `subcategoria` VARCHAR(50) NOT NULL,
    `modelo` VARCHAR(50) NOT NULL,
    `detalle` VARCHAR(50) DEFAULT '',
    `variante_destacada` BOOLEAN NOT NULL DEFAULT FALSE,
    `imagen_portada` VARCHAR(255) DEFAULT '1.png',
    `imagenes` JSON DEFAULT NULL,
    -- FALSE = oculto en la tienda (se sigue viendo en el panel). Sirve para
    -- dejar de vender un producto que ya tiene pedidos y no se puede borrar.
    `visible` BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Stock por talle
CREATE TABLE IF NOT EXISTS `productos_stock` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `producto_id` INT UNSIGNED NOT NULL,
    `talle` VARCHAR(20) DEFAULT 'Único',
    `stock` INT NOT NULL DEFAULT 0,
    FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pedidos. Las prendas están en pedidos_items.
-- Los datos de entrega se copian al pedido al comprar: un cambio posterior en el perfil no altera pedidos hechos.
-- Con metodo_entrega = 'retiro' la dirección queda en NULL.
-- Pago:
--   metodo_pago: 'mercadopago' (se confirma solo al volver de Mercado Pago) o 'transferencia'
--   comprobante: archivo que subió el cliente (carpeta /comprobantes, cerrada a la web)
--   observacion_pago: por qué el admin rechazó el comprobante
--   mp_orden_id: orden de Mercado Pago con la que se pagó
CREATE TABLE IF NOT EXISTS `pedidos` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `usuario_id` INT UNSIGNED NOT NULL,
    `total` DECIMAL(10, 2) NOT NULL,
    `estado` ENUM('pendiente', 'en proceso', 'listo', 'enviado', 'entregado', 'cancelado') DEFAULT 'pendiente',
    `metodo_entrega` ENUM('envio', 'retiro') NOT NULL DEFAULT 'envio',
    `nombre_destinatario` VARCHAR(100) DEFAULT NULL,
    `telefono_contacto` VARCHAR(30) DEFAULT NULL,
    `direccion` VARCHAR(150) DEFAULT NULL,
    `ciudad` VARCHAR(80) DEFAULT NULL,
    `provincia` VARCHAR(80) DEFAULT NULL,
    `codigo_postal` VARCHAR(12) DEFAULT NULL,
    `notas_entrega` VARCHAR(255) DEFAULT NULL,
    -- Costo del envío (incluido en total). NULL = retiro
    `envio_costo` DECIMAL(10, 2) DEFAULT NULL,
    `metodo_pago` ENUM('mercadopago', 'transferencia') NOT NULL DEFAULT 'mercadopago',
    `comprobante` VARCHAR(100) DEFAULT NULL,
    `observacion_pago` VARCHAR(255) DEFAULT NULL,
    `mp_orden_id` VARCHAR(50) DEFAULT NULL,
    `fecha_pedido` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `fecha_actualizacion` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Prendas de cada pedido
-- nombre, talle y precio_unitario se copian al comprar: si después cambia el producto, el pedido no.
-- Un producto o variante que está en algún pedido no se puede borrar (se oculta).
CREATE TABLE IF NOT EXISTS `pedidos_items` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `pedido_id` INT UNSIGNED NOT NULL,
    `stock_id` INT UNSIGNED NOT NULL,
    `producto_id` INT UNSIGNED NOT NULL,
    `nombre` VARCHAR(100) NOT NULL,
    `talle` VARCHAR(20) NOT NULL,
    `cantidad` SMALLINT UNSIGNED NOT NULL,
    `precio_unitario` DECIMAL(10, 2) NOT NULL,
    UNIQUE KEY `pedido_stock` (`pedido_id`, `stock_id`),
    FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`stock_id`) REFERENCES `productos_stock`(`id`) ON DELETE RESTRICT,
    FOREIGN KEY (`producto_id`) REFERENCES `productos`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lookbooks: álbumes de fotos que el usuario arma y comparte
-- fotos: JSON con las rutas, en el orden en que se subieron. imagen_inspiracion: la primera (portada)
CREATE TABLE IF NOT EXISTS `lookbooks` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `usuario_creador_id` INT UNSIGNED NOT NULL,
    `titulo` VARCHAR(100) NOT NULL,
    `descripcion` TEXT,
    `imagen_inspiracion` VARCHAR(255) DEFAULT NULL,
    `fotos` JSON DEFAULT NULL,
    `publico` BOOLEAN NOT NULL DEFAULT FALSE,
    `fecha_creacion` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `fecha_actualizacion` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (`usuario_creador_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Con quién compartió cada lookbook. El UNIQUE impide compartirlo dos veces con la misma persona.
CREATE TABLE IF NOT EXISTS `lookbooks_compartidos` (
    `id` INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    `lookbook_id` INT UNSIGNED NOT NULL,
    `usuario_emisor_id` INT UNSIGNED NOT NULL,
    `usuario_receptor_id` INT UNSIGNED NOT NULL,
    `fecha_compartido` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `compartido_unico` (`lookbook_id`, `usuario_receptor_id`),
    FOREIGN KEY (`lookbook_id`) REFERENCES `lookbooks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (`usuario_emisor_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (`usuario_receptor_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- 3. DATOS DE PRUEBA

-- Usuarios (contraseña de los tres: secret)
INSERT INTO `usuarios` (`id`, `nombre_completo`, `email`, `password`, `rol`, `telefono`) VALUES
(1, 'Admin Gentleman', 'admin@somosgentleman.com', '$2y$10$TKh8H1.PfQx37YgCzwiKb.KjNyWgaHb9cbcoQgdIVFlYg7B77UdFm', 'admin', NULL),
(2, 'Cliente Elegante', 'cliente@email.com', '$2y$10$TKh8H1.PfQx37YgCzwiKb.KjNyWgaHb9cbcoQgdIVFlYg7B77UdFm', 'cliente', '1122334455'),
(3, 'Padrino Boda', 'padrino@email.com', '$2y$10$TKh8H1.PfQx37YgCzwiKb.KjNyWgaHb9cbcoQgdIVFlYg7B77UdFm', 'cliente', NULL);

-- Productos
INSERT INTO `productos` (`id`, `nombre`, `descripcion`, `precio`, `descuento`, `categoria`, `subcategoria`, `modelo`, `detalle`, `variante_destacada`, `imagen_portada`, `imagenes`) VALUES
(1, 'Borcego Hudson', 'Elegancia urbana y confort absoluto.', 140000.00, '-10000', 'zapatos', 'borcego', 'hudson', '', TRUE, '1.png', '["1.png", "2.png", "3.png", "4.png"]'),
(2, 'Mocasin Jean', 'Un toque moderno, disruptivo y casual.', 135000.00, '-20000', 'zapatos', 'mocasin', 'jean', '', TRUE, '1.png', '["1.png", "2.png", "3.png", "4.png"]'),
(3, 'Botinetas Chelsea Suela', 'Botinetas clásicas con elástico en tono suela.', 150000.00, NULL, 'zapatos', 'botineta', 'chelsea', 'suela', FALSE, '1.png', '["1.png", "2.png", "3.png", "4.png"]'),
(4, 'Botinetas Chelsea Choco', 'Botinetas clásicas con elástico en tono chocolate.', 150000.00, NULL, 'zapatos', 'botineta', 'chelsea', 'choco', FALSE, '1.png', '["1.png", "2.png", "3.png", "4.png", "5.png"]'),
(5, 'Botinetas Chelsea Negro', 'Botinetas clásicas en tono negro puro.', 150000.00, NULL, 'zapatos', 'botineta', 'chelsea', 'negro', TRUE, '1.png', '["1.png", "2.png", "3.png", "4.png", "5.png", "6.jpg"]'),
(6, 'Zapato Oxford Suela', 'Calzado formal de cordones en tono suela.', 180000.00, NULL, 'zapatos', 'zapato', 'oxford', 'suela', FALSE, '1.png', '["1.png", "2.png", "3.png", "4.png"]'),
(7, 'Zapato Oxford Negro', 'Calzado formal de cordones en negro absoluto.', 180000.00, NULL, 'zapatos', 'zapato', 'oxford', 'negro', TRUE, '1.png', '["1.png", "2.png", "3.png", "4.png", "5.png"]'),
(8, 'Saco Pana Azul', 'Saco de pana premium, ideal para destacar.', 350000.00, '20%', 'sacos', '', 'pana', 'azul', TRUE, '1.jpg', '["1.jpg","2.jpg","3.jpg"]'),
(9, 'Trench Coat', 'Sobretodo clásico para media estación.', 450000.00, NULL, 'sacos', '', 'trench', '', TRUE, '1.jpg', '["1.jpg","2.jpg","3.jpg"]'),
(10, 'Camisa Lisa Blanca', 'Camisa entallada de algodón premium.', 70000.00, '15%', 'camisas', '', 'lisa', 'blanca', TRUE, '1.jpg', '["1.jpg", "2.jpg", "3.jpg", "4.jpg"]');

-- Stock por talle
INSERT INTO `productos_stock` (`producto_id`, `talle`, `stock`) VALUES
(5, '39', 2), (5, '40', 5), (5, '41', 3), (5, '42', 8),
(8, 'S', 2), (8, 'M', 4), (8, 'L', 1),
(10, 'S', 10), (10, 'M', 15), (10, 'L', 8), (10, 'XL', 4),
(1, '43', 3), (2, '39', 5), (3, '41', 7),
(4, '43', 4), (6, '39', 2), (7, '42', 8), (9, 'L', 5);

-- Pedidos
-- Referencias de stock: 2 = Chelsea Negro 40 | 8 = Camisa S | 9 = Camisa M | 13 = Mocasín 39 | 17 = Oxford Negro 42 | 18 = Trench L
-- Los totales ya tienen aplicados los descuentos de los productos (camisa 15%, mocasín -20000) y el envío de $8.000.
-- Cubren cada caso de "Mis pedidos" del cliente (id 2):
--   1: en preparación, pagado con Mercado Pago
--   2: pendiente de pago con Mercado Pago (puede pagarlo o cancelarlo)
--   3: pendiente por transferencia, sin comprobante (tiene que subirlo)
--   4: entregado
--   5: pendiente por transferencia con el comprobante en revisión (lo aprueba el admin)
--   6: listo para retirar en el local
-- El 7 es del padrino, pendiente por transferencia: el comprobante se le rechazó y tiene que subir otro.
INSERT INTO `pedidos` (`usuario_id`, `total`, `estado`, `metodo_entrega`, `nombre_destinatario`, `telefono_contacto`, `direccion`, `ciudad`, `provincia`, `codigo_postal`, `notas_entrega`, `envio_costo`, `metodo_pago`, `comprobante`, `observacion_pago`, `mp_orden_id`) VALUES
(2, 217500.00, 'en proceso', 'envio', 'Cliente Elegante', '1122334455', 'Av. Santa Fe 1234, 5° B', 'CABA', 'Buenos Aires', '1059', 'Timbre B, de 9 a 18', 8000.00, 'mercadopago', NULL, NULL, 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3'),
(2, 59500.00, 'pendiente', 'retiro', 'Cliente Elegante', '1122334455', NULL, NULL, NULL, NULL, NULL, NULL, 'mercadopago', NULL, NULL, NULL),
(2, 238000.00, 'pendiente', 'envio', 'Cliente Elegante', '1122334455', 'Av. Santa Fe 1234, 5° B', 'CABA', 'Buenos Aires', '1059', NULL, 8000.00, 'transferencia', NULL, NULL, NULL),
(2, 180000.00, 'entregado', 'retiro', 'Cliente Elegante', '1122334455', NULL, NULL, NULL, NULL, NULL, NULL, 'mercadopago', NULL, NULL, 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D4'),
(2, 59500.00, 'pendiente', 'retiro', 'Cliente Elegante', '1122334455', NULL, NULL, NULL, NULL, NULL, NULL, 'transferencia', 'comprobante_ejemplo.png', NULL, NULL),
(2, 450000.00, 'listo', 'retiro', 'Cliente Elegante', '1122334455', NULL, NULL, NULL, NULL, NULL, NULL, 'mercadopago', NULL, NULL, 'ORD01JQ4S4KY8HWQ6NA5PXB65B3D5'),
(3, 280000.00, 'pendiente', 'retiro', 'Padrino Boda', '1199887766', NULL, NULL, NULL, NULL, NULL, NULL, 'transferencia', NULL, 'El monto del comprobante no coincide con el total del pedido.', NULL);

-- Prendas de cada pedido, con el precio que tenían al comprarlas
INSERT INTO `pedidos_items` (`pedido_id`, `stock_id`, `producto_id`, `nombre`, `talle`, `cantidad`, `precio_unitario`)
SELECT v.pedido, ps.id, p.id, p.nombre, ps.talle, v.cantidad, ROUND(GREATEST(0, CASE
           WHEN RIGHT(TRIM(IFNULL(p.descuento, '')), 1) = '%' THEN p.precio - p.precio * ABS(REPLACE(TRIM(p.descuento), '%', '')) / 100
           WHEN TRIM(IFNULL(p.descuento, '')) REGEXP '^-?[0-9]+([.][0-9]+)?$' THEN p.precio - ABS(TRIM(p.descuento))
           ELSE p.precio END), 2)
FROM (SELECT 1 AS pedido, 2 AS stock, 1 AS cantidad UNION ALL SELECT 1, 9, 1 UNION ALL SELECT 2, 8, 1 UNION ALL SELECT 3, 13, 2
      UNION ALL SELECT 4, 17, 1 UNION ALL SELECT 5, 9, 1 UNION ALL SELECT 6, 18, 1 UNION ALL SELECT 7, 6, 1) v
INNER JOIN `productos_stock` ps ON ps.id = v.stock
INNER JOIN `productos` p ON p.id = ps.producto_id;

-- Lookbooks (usan fotos del catálogo para que se vean sin tener que subir nada)
-- 1: privado del cliente, compartido con el padrino | 2 y 3: públicos, aparecen en la galería
-- 4: de la marca (lo creó el admin), se muestra firmado por "Somos Gentleman"
-- 5: privado del padrino, sin compartir: el admin NO lo ve (privacidad)
INSERT INTO `lookbooks` (`id`, `usuario_creador_id`, `titulo`, `descripcion`, `imagen_inspiracion`, `fotos`, `publico`) VALUES
(1, 2, 'Inspiración Casamiento', 'Quiero combinar el saco con el Chelsea Negro.', 'assets/images/productos/zapatos/chelsea/negro/1.png',
 '["assets/images/productos/zapatos/chelsea/negro/1.png","assets/images/productos/sacos/pana/azul/1.jpg","assets/images/productos/camisas/lisa/blanca/1.jpg"]', FALSE),
(2, 3, 'Padrino de noche', 'Saco de pana, camisa blanca y botinetas negras.', 'assets/images/productos/sacos/pana/azul/2.jpg',
 '["assets/images/productos/sacos/pana/azul/2.jpg","assets/images/productos/zapatos/chelsea/negro/2.png","assets/images/productos/zapatos/chelsea/negro/3.png","assets/images/productos/camisas/lisa/blanca/2.jpg"]', TRUE),
(3, 2, 'Otoño en pana', NULL, 'assets/images/productos/sacos/pana/azul/3.jpg',
 '["assets/images/productos/sacos/pana/azul/3.jpg","assets/images/productos/zapatos/oxford/negro/1.png","assets/images/productos/zapatos/chelsea/choco/1.png","assets/images/productos/camisas/lisa/blanca/1.jpg"]', TRUE),
(4, 1, 'Colección Otoño · Somos Gentleman', 'Lo nuevo de la temporada.', 'assets/images/productos/sacos/trench/1.jpg',
 '["assets/images/productos/sacos/trench/1.jpg","assets/images/productos/sacos/trench/2.jpg","assets/images/productos/zapatos/oxford/negro/1.png","assets/images/productos/zapatos/hudson/1.png"]', TRUE),
(5, 3, 'Ideas para la boda', NULL, 'assets/images/productos/camisas/lisa/blanca/1.jpg',
 '["assets/images/productos/camisas/lisa/blanca/1.jpg"]', FALSE);

-- El cliente (2) le comparte su lookbook privado al padrino (3)
INSERT INTO `lookbooks_compartidos` (`lookbook_id`, `usuario_emisor_id`, `usuario_receptor_id`) VALUES
(1, 2, 3);

SET FOREIGN_KEY_CHECKS = 1;

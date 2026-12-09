<?php

// Configuración de Somos Gentleman
// Lo más fácil es abrir instalar.php en el navegador, que pide los datos y escribe config.php solo
// Si no, copiá este archivo como config.php en esta misma carpeta y completá los datos
// config.php no se sube al repositorio porque tiene contraseñas


// ==================== Zona horaria ====================

// Para que las fechas de pedidos y lookbooks se guarden con la hora de Argentina
date_default_timezone_set('America/Argentina/Buenos_Aires');


// ==================== Base de datos ====================

// Los datos que da el hosting, en XAMPP el usuario es root y la contraseña vacía
define('DBHOST', 'localhost');
define('DBUSER', 'usuario_de_la_base');
define('DBPASS', 'clave_de_la_base');
define('DBBASE', 'nombre_de_la_base');


// ==================== Sesiones ====================

// Clave con la que se firman las sesiones, una frase larga y al azar
// Quien la conoce puede armar una sesión de cualquier usuario, por eso no se comparte
// Se genera con este comando, php -r "echo bin2hex(random_bytes(32));"
define('JWT_SECRET', 'CAMBIAR-por-64-caracteres-al-azar');

// Cuánto dura una sesión, en segundos, 86400 es un día
define('JWT_EXPIRATION_TIME', 86400);


// ==================== Sitio ====================

// Lo normal es no tocar este archivo a mano, instalar.php lo escribe solo
// Nombre que se ve en el título de cada página
define('NOMBRE_SITIO', 'Somos Gentleman');

// Tema de diseño, clasico, esmeralda o magenta
define('TEMA', 'clasico');

// true solo en tu PC, muestra el detalle de los errores internos, publicado tiene que ir en false
define('MODO_DESARROLLO', false);

// Dirección pública del sitio, sin barra al final
// En la PC con ng serve es http://localhost:4201
define('URL_FRONTEND', 'https://TU-DOMINIO');

// Carpeta donde están las fotos de los productos, junto a la web
// En la PC, sin compilar Angular, es __DIR__ . '/../frontend/public/assets/images/productos'
define('RUTA_IMAGENES_PRODUCTOS', __DIR__ . '/../assets/images/productos');

// Cuántas fotos puede tener un lookbook
define('LOOKBOOK_MAX_FOTOS', 40);


// ==================== Envíos ====================

// Costo fijo del envío a domicilio, el retiro en el local no tiene costo
define('ENVIO_COSTO', 8000);


// ==================== Mercado Pago ====================

// Access Token de la aplicación, en mercadopago.com.ar/developers, Tus integraciones, Credenciales
// Para probar sin cobrar se usa el de prueba, el que empieza con TEST-
// Si queda vacío, el sitio solo ofrece pagar por transferencia
define('MP_ACCESS_TOKEN', '');
define('MP_API_URL', 'https://api.mercadopago.com');


// ==================== Transferencia ====================

// Datos de la cuenta que ve el cliente cuando elige pagar por transferencia
define('TRANSFERENCIA_TITULAR', 'Somos Gentleman');
define('TRANSFERENCIA_CUIT', '');
define('TRANSFERENCIA_BANCO', '');
define('TRANSFERENCIA_ALIAS', '');
define('TRANSFERENCIA_CBU', '');

<?php

// Instalador de Somos Gentleman
// Se abre una sola vez en el navegador, como https://tu-sitio.com/instalar.php
// Pide los datos de la base, la clave del admin, el nombre del sitio, el tema y los datos para cobrar
// Con eso carga la base, escribe config/config.php y queda bloqueado
// El bloqueo es simple, si config/config.php ya existe el instalador no hace nada

date_default_timezone_set('America/Argentina/Buenos_Aires');

$archivoConfig = __DIR__ . '/config/config.php';
$archivoBase = __DIR__ . '/adicional/dump.sql';

// Los temas que se pueden elegir, están definidos en frontend/src/styles.scss
$temas = [
    'clasico' => 'Clásico, negro y dorado',
    'esmeralda' => 'Esmeralda, negro y verde',
    'magenta' => 'Magenta, negro y fucsia'
];

$errores = [];
$instalado = false;
$configParaCopiar = '';   // si no se pudo escribir el archivo, se muestra para crearlo a mano

// Los valores del formulario, vacíos la primera vez y con lo que escribió si hubo un error
$datos = [
    'dbhost' => 'localhost',
    'dbuser' => '',
    'dbpass' => '',
    'dbbase' => '',
    'nombre' => 'Somos Gentleman',
    'tema' => 'clasico',
    'mp_token' => '',
    'titular' => '',
    'cuit' => '',
    'banco' => '',
    'alias' => '',
    'cbu' => ''
];


// ==================== Bloqueo ====================

if (is_file($archivoConfig)) {
    http_response_code(403);
    echo "<!DOCTYPE html><html lang='es'><head><meta charset='utf-8'><title>Instalador</title></head><body style='font-family: sans-serif; padding: 2rem'>";
    echo "<h1>El sitio ya está instalado</h1>";
    echo "<p>Por seguridad el instalador no se puede volver a usar. Para reinstalar hay que borrar config/config.php.</p>";
    echo "</body></html>";
    exit;
}


// ==================== Instalación ====================

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Leer el formulario
    $datos['dbhost'] = trim($_POST['dbhost'] ?? '');
    $datos['dbuser'] = trim($_POST['dbuser'] ?? '');
    $datos['dbpass'] = (string)($_POST['dbpass'] ?? '');
    $datos['dbbase'] = trim($_POST['dbbase'] ?? '');
    $datos['nombre'] = trim($_POST['nombre'] ?? '');
    $datos['tema'] = $_POST['tema'] ?? '';
    $datos['mp_token'] = trim($_POST['mp_token'] ?? '');
    $datos['titular'] = trim($_POST['titular'] ?? '');
    $datos['cuit'] = trim($_POST['cuit'] ?? '');
    $datos['banco'] = trim($_POST['banco'] ?? '');
    $datos['alias'] = trim($_POST['alias'] ?? '');
    $datos['cbu'] = trim($_POST['cbu'] ?? '');
    $claveAdmin = (string)($_POST['clave_admin'] ?? '');
    $claveAdminRepetida = (string)($_POST['clave_admin_repetida'] ?? '');

    // Validar
    if ($datos['dbhost'] === '') {
        $errores[] = "Falta el host de la base de datos.";
    }
    if ($datos['dbuser'] === '') {
        $errores[] = "Falta el usuario de la base de datos.";
    }
    // El nombre de la base va en CREATE DATABASE sin signo de pregunta, por eso solo letras, números y guiones bajos
    if (!preg_match('/^[A-Za-z0-9_]+$/', $datos['dbbase'])) {
        $errores[] = "El nombre de la base solo puede tener letras, números y guiones bajos.";
    }
    if (strlen($claveAdmin) < 6) {
        $errores[] = "La clave del administrador debe tener al menos 6 caracteres.";
    }
    if ($claveAdmin !== $claveAdminRepetida) {
        $errores[] = "Las claves del administrador no coinciden.";
    }
    if (mb_strlen($datos['nombre']) < 2 || mb_strlen($datos['nombre']) > 60) {
        $errores[] = "El nombre del sitio debe tener entre 2 y 60 caracteres.";
    }
    if (!isset($temas[$datos['tema']])) {
        $errores[] = "Elegí uno de los temas.";
    }

    // Pagos, todo opcional, sin token de Mercado Pago el sitio solo ofrece transferencia
    if ($datos['mp_token'] !== '' && !preg_match('/^(APP_USR|TEST)-[A-Za-z0-9-]+$/', $datos['mp_token'])) {
        $errores[] = "El Access Token de Mercado Pago empieza con APP_USR- o TEST-.";
    }
    if ($datos['cbu'] !== '' && !preg_match('/^[0-9]{22}$/', $datos['cbu'])) {
        $errores[] = "El CBU o CVU tiene que tener 22 números.";
    }
    if ($datos['alias'] === '' && $datos['cbu'] === '') {
        $errores[] = "Para cobrar por transferencia completá al menos el alias o el CBU.";
    }
    // Si no pone titular, la cuenta figura a nombre del sitio
    if ($datos['titular'] === '') {
        $datos['titular'] = $datos['nombre'];
    }

    // Conectar a la base
    $db = null;
    if (count($errores) === 0) {
        mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);   // si algo falla, tira una excepción
        try {
            $db = mysqli_connect($datos['dbhost'], $datos['dbuser'], $datos['dbpass']);
            mysqli_set_charset($db, 'utf8mb4');
        } catch (Exception $e) {
            $errores[] = "No se pudo conectar a la base de datos, revisá el host, el usuario y la clave.";
        }
    }

    // Elegir la base, en XAMPP la crea si no existe, en un hosting ya viene creada y no hay permiso para crearla
    if (count($errores) === 0) {
        try {
            mysqli_query($db, "CREATE DATABASE IF NOT EXISTS " . $datos['dbbase'] . " CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        } catch (Exception $e) {
        }
        try {
            mysqli_select_db($db, $datos['dbbase']);
        } catch (Exception $e) {
            $errores[] = "La base '" . $datos['dbbase'] . "' no existe o el usuario no tiene permiso para usarla.";
        }
    }

    // Crear las tablas y cargar los datos iniciales de adicional/dump.sql
    if (count($errores) === 0) {
        try {
            mysqli_multi_query($db, file_get_contents($archivoBase));
            // multi_query ejecuta todo el archivo, hay que recorrer los resultados para que termine
            while (mysqli_more_results($db)) {
                mysqli_next_result($db);
            }
        } catch (Exception $e) {
            $errores[] = "No se pudieron crear las tablas: " . $e->getMessage();
        }
    }

    // Ponerle al administrador la clave elegida, la guarda como hash igual que el registro
    if (count($errores) === 0) {
        $hash = password_hash($claveAdmin, PASSWORD_DEFAULT);
        $sql = "UPDATE usuarios SET password = ? WHERE email = 'admin@somosgentleman.com'";
        $consulta = mysqli_prepare($db, $sql);
        mysqli_stmt_bind_param($consulta, 's', $hash);
        mysqli_stmt_execute($consulta);
    }

    // Escribir config/config.php
    if (count($errores) === 0) {
        // La dirección del sitio sale de la dirección de este instalador, sin el instalar.php del final
        $protocolo = 'http://';
        if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
            $protocolo = 'https://';
        }
        $carpetaDelSitio = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/\\');
        $urlSitio = $protocolo . $_SERVER['HTTP_HOST'] . $carpetaDelSitio;

        // Las fotos de productos están junto a la web compilada, en la PC sin compilar están en frontend/public
        $rutaFotos = "__DIR__ . '/../assets/images/productos'";
        if (!is_dir(__DIR__ . '/assets/images/productos') && is_dir(__DIR__ . '/frontend/public/assets/images/productos')) {
            $rutaFotos = "__DIR__ . '/../frontend/public/assets/images/productos'";
        }

        // Clave al azar para firmar las sesiones
        $claveSesiones = bin2hex(random_bytes(32));

        // var_export escribe cada texto entre comillas y con lo necesario escapado, así una comilla en la clave no rompe el archivo
        $config = "<?php\n\n"
            . "// Configuración de Somos Gentleman, la escribió instalar.php el " . date('d/m/Y H:i') . "\n\n"
            . "date_default_timezone_set('America/Argentina/Buenos_Aires');\n\n"
            . "// Base de datos\n"
            . "define('DBHOST', " . var_export($datos['dbhost'], true) . ");\n"
            . "define('DBUSER', " . var_export($datos['dbuser'], true) . ");\n"
            . "define('DBPASS', " . var_export($datos['dbpass'], true) . ");\n"
            . "define('DBBASE', " . var_export($datos['dbbase'], true) . ");\n\n"
            . "// Sesiones\n"
            . "define('JWT_SECRET', " . var_export($claveSesiones, true) . ");\n"
            . "define('JWT_EXPIRATION_TIME', 86400);\n\n"
            . "// Sitio\n"
            . "define('NOMBRE_SITIO', " . var_export($datos['nombre'], true) . ");\n"
            . "define('TEMA', " . var_export($datos['tema'], true) . ");\n"
            . "define('MODO_DESARROLLO', false);\n"
            . "define('URL_FRONTEND', " . var_export($urlSitio, true) . ");\n"
            . "define('RUTA_IMAGENES_PRODUCTOS', $rutaFotos);\n"
            . "define('LOOKBOOK_MAX_FOTOS', 40);\n\n"
            . "// Envíos\n"
            . "define('ENVIO_COSTO', 8000);\n\n"
            . "// Mercado Pago, vacío se paga solo por transferencia\n"
            . "define('MP_ACCESS_TOKEN', " . var_export($datos['mp_token'], true) . ");\n"
            . "define('MP_API_URL', 'https://api.mercadopago.com');\n\n"
            . "// Datos para pagar por transferencia\n"
            . "define('TRANSFERENCIA_TITULAR', " . var_export($datos['titular'], true) . ");\n"
            . "define('TRANSFERENCIA_CUIT', " . var_export($datos['cuit'], true) . ");\n"
            . "define('TRANSFERENCIA_BANCO', " . var_export($datos['banco'], true) . ");\n"
            . "define('TRANSFERENCIA_ALIAS', " . var_export($datos['alias'], true) . ");\n"
            . "define('TRANSFERENCIA_CBU', " . var_export($datos['cbu'], true) . ");\n";

        // Si el hosting no deja escribir en la carpeta config, se muestra el contenido para crearlo a mano
        if (@file_put_contents($archivoConfig, $config) === false) {
            $configParaCopiar = $config;
        }
        $instalado = true;
    }
}


// ==================== Página ====================

// htmlspecialchars evita que un texto escrito en el formulario se interprete como HTML
function h($texto)
{
    return htmlspecialchars((string)$texto, ENT_QUOTES, 'UTF-8');
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Instalar Somos Gentleman</title>
  <style>
    body { background: #000; color: #fff; font-family: 'Helvetica Neue', Arial, sans-serif; margin: 0; padding: 3rem 1rem; }
    main { max-width: 34rem; margin: 0 auto; }
    h1 { font-family: Didot, 'Playfair Display', serif; font-weight: normal; font-size: 2.2rem; margin: 0 0 0.4rem; }
    h2 { color: #AA9060; font-size: 0.7rem; letter-spacing: 3px; text-transform: uppercase; font-weight: normal; margin: 2rem 0 1rem; border-bottom: 1px solid #333; padding-bottom: 0.5rem; }
    p { color: #aaa; line-height: 1.5; }
    label { display: block; color: #AA9060; font-size: 0.65rem; letter-spacing: 2px; text-transform: uppercase; margin: 1rem 0 0.4rem; }
    input, select { width: 100%; box-sizing: border-box; background: #111; color: #fff; border: 1px solid #333; padding: 0.7rem; font-size: 0.95rem; }
    button { margin-top: 2rem; width: 100%; padding: 1rem; background: #fff; color: #000; border: none; letter-spacing: 3px; text-transform: uppercase; cursor: pointer; }
    .errores { border: 1px solid #c46a6a; color: #e8a0a0; padding: 0.8rem 1.2rem; margin-top: 1.5rem; }
    .ok { border: 1px solid #6fae8f; padding: 1rem 1.2rem; margin-top: 1.5rem; }
    textarea { width: 100%; height: 22rem; background: #111; color: #ccc; font-family: monospace; font-size: 0.75rem; }
    a { color: #AA9060; }
  </style>
</head>
<body>
<main>
  <h1>Instalar el sitio</h1>
  <p>Completá los datos una sola vez. Al terminar, el instalador queda bloqueado.</p>

  <?php if ($instalado) { ?>

    <div class="ok">
      <p><strong>Listo, el sitio está instalado.</strong></p>
      <p>El administrador entra con <strong>admin@somosgentleman.com</strong> y la clave que elegiste.</p>
      <p><a href="./">Ir al sitio</a></p>
    </div>

    <?php if ($configParaCopiar !== '') { ?>
      <h2>Falta un paso</h2>
      <p>El hosting no dejó escribir el archivo. Creá <strong>config/config.php</strong> desde el administrador de archivos y pegá esto adentro:</p>
      <textarea readonly><?= h($configParaCopiar) ?></textarea>
    <?php } ?>

  <?php } else { ?>

    <?php if (count($errores) > 0) { ?>
      <div class="errores">
        <?php foreach ($errores as $error) { ?>
          <p><?= h($error) ?></p>
        <?php } ?>
      </div>
    <?php } ?>

    <form method="post">
      <h2>Base de datos</h2>
      <p>Los datos que da el hosting. En XAMPP el usuario es root y la clave queda vacía.</p>

      <label for="dbhost">Host</label>
      <input id="dbhost" name="dbhost" value="<?= h($datos['dbhost']) ?>" required>

      <label for="dbuser">Usuario</label>
      <input id="dbuser" name="dbuser" value="<?= h($datos['dbuser']) ?>" required>

      <label for="dbpass">Clave</label>
      <input id="dbpass" name="dbpass" type="password" value="<?= h($datos['dbpass']) ?>">

      <label for="dbbase">Nombre de la base</label>
      <input id="dbbase" name="dbbase" value="<?= h($datos['dbbase']) ?>" required>

      <h2>Administrador</h2>
      <p>Entra con admin@somosgentleman.com.</p>

      <label for="clave_admin">Clave del administrador</label>
      <input id="clave_admin" name="clave_admin" type="password" minlength="6" required>

      <label for="clave_admin_repetida">Repetir la clave</label>
      <input id="clave_admin_repetida" name="clave_admin_repetida" type="password" minlength="6" required>

      <h2>Sitio</h2>

      <label for="nombre">Nombre del sitio, se ve como título en todas las páginas</label>
      <input id="nombre" name="nombre" maxlength="60" value="<?= h($datos['nombre']) ?>" required>

      <label for="tema">Tema de diseño</label>
      <select id="tema" name="tema">
        <?php foreach ($temas as $clave => $descripcion) { ?>
          <option value="<?= h($clave) ?>" <?= $datos['tema'] === $clave ? 'selected' : '' ?>><?= h($descripcion) ?></option>
        <?php } ?>
      </select>

      <h2>Pagos</h2>
      <p>El cliente puede pagar por transferencia o con Mercado Pago. Si dejás vacío el token, solo se ofrece transferencia.</p>

      <label for="mp_token">Access Token de Mercado Pago, opcional</label>
      <input id="mp_token" name="mp_token" value="<?= h($datos['mp_token']) ?>" placeholder="APP_USR-... o TEST-...">

      <label for="alias">Alias de la cuenta</label>
      <input id="alias" name="alias" maxlength="40" value="<?= h($datos['alias']) ?>">

      <label for="cbu">CBU o CVU</label>
      <input id="cbu" name="cbu" maxlength="22" value="<?= h($datos['cbu']) ?>">

      <label for="banco">Banco, opcional</label>
      <input id="banco" name="banco" maxlength="60" value="<?= h($datos['banco']) ?>">

      <label for="titular">Titular, si queda vacío va el nombre del sitio</label>
      <input id="titular" name="titular" maxlength="80" value="<?= h($datos['titular']) ?>">

      <label for="cuit">CUIT, opcional</label>
      <input id="cuit" name="cuit" maxlength="13" value="<?= h($datos['cuit']) ?>">

      <button type="submit">Instalar</button>
    </form>

  <?php } ?>
</main>
</body>
</html>

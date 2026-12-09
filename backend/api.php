<?php

// API de Somos Gentleman
// Angular le pide todo a este archivo, el .htaccess convierte /backend/productos/5 en api.php?accion=productos/5
// El router arma el nombre de la función con el método y la primera palabra, GET /productos/5 llama a getProductos(5)
//
// Secciones y endpoints
//
//   Instalación
//     POST   /restablecer             postRestablecer      vuelve la base a los datos de prueba, solo el admin
//     GET    /sitio                   getSitio             el nombre del sitio y el tema elegidos al instalar
//
//   Sesión y registro
//     POST   /login                   postLogin            inicia sesión
//     POST   /logout                  postLogout           cierra sesión
//     POST   /usuarios                postUsuarios         crea una cuenta nueva
//
//   Mi perfil
//     GET    /perfil                  getPerfil            mis datos
//     PATCH  /perfil                  patchPerfil          cambiar mis datos, mi foto o mi contraseña
//     DELETE /perfil                  deletePerfil         borrar mi cuenta
//     POST   /upload                  postUpload           subir una foto de perfil o de lookbook
//
//   Productos
//     GET    /productos               getProductos         la tienda, o el panel con ?vista=todos
//     GET    /productos/5             getProductos         un producto
//     POST   /productos               postProductos        crear un producto con sus talles
//     PATCH  /productos/5             patchProductos       modificar un producto
//     DELETE /productos/5             deleteProductos      borrar un producto que nunca se vendió
//
//   Talles y stock
//     GET    /stock                   getStock             todos los talles
//     POST   /stock                   postStock            agregar un talle
//     PATCH  /stock/5                  patchStock           cambiar nombre o stock de un talle
//     DELETE /stock/5                  deleteStock          borrar un talle que nunca se vendió
//
//   Fotos de productos
//     GET    /imagenes                getImagenes          las fotos que hay en la carpeta de un producto
//     POST   /imagenes                postImagenes         subir una foto a esa carpeta
//
//   Lookbooks
//     GET    /lookbooks               getLookbooks         la galería, ?vista=mios, ?vista=compartidos o ?vista=todos
//     GET    /lookbooks/5             getLookbooks         un lookbook
//     POST   /lookbooks               postLookbooks        crear
//     PATCH  /lookbooks/5             patchLookbooks       modificar
//     DELETE /lookbooks/5             deleteLookbooks      borrar
//
//   Compartir lookbooks
//     GET    /directorio?q=juan       getDirectorio        buscar usuarios para compartir
//     GET    /compartidos?lookbook_id=5  getCompartidos    con quién está compartido un lookbook
//     POST   /compartidos             postCompartidos      compartir con alguien
//     DELETE /compartidos/5           deleteCompartidos    dejar de compartir
//
//   Pedidos
//     GET    /pedidos                 getPedidos           mis pedidos, o todos para el admin con ?vista=todos
//     GET    /pedidos/5               getPedidos           un pedido
//     POST   /pedidos                 postPedidos          comprar
//     PATCH  /pedidos/5               patchPedidos         cambiar el estado, el cliente solo puede cancelar
//     DELETE /pedidos/5               deletePedidos        borrar un pedido pendiente o cancelado
//
//   Pagos con Mercado Pago
//     GET    /pagos                   getPagos             formas de pago, costo de envío y datos para transferir
//     POST   /pagos/5                 postPagos            crear el link de pago del pedido 5
//     PATCH  /pagos/5                 patchPagos           al volver de Mercado Pago, ver cómo salió el pago
//
//   Comprobantes de transferencia
//     POST   /comprobantes/5          postComprobantes     el cliente sube el comprobante del pedido 5
//     GET    /comprobantes/5          getComprobantes      ver el comprobante
//     PATCH  /comprobantes/5          patchComprobantes    el admin lo aprueba o lo rechaza
//
//   Administración de usuarios
//     GET    /usuarios                getUsuarios          todos los usuarios
//     GET    /usuarios/5              getUsuarios          un usuario
//     PATCH  /usuarios/5              patchUsuarios        cambiar datos, rol o suspensión
//     DELETE /usuarios/5              deleteUsuarios       borrar una cuenta
//     GET    /clientes                getClientes          usuarios con sus pedidos, gastos y lookbooks
//     GET    /clientes/5              getClientes          la ficha completa de un usuario


// ==================== Configuración inicial ====================

// Sin config.php el sitio todavía no se instaló, se instala abriendo instalar.php en el navegador
if (!is_file(__DIR__ . '/../config/config.php')) {
    outputError(503, "El sitio todavía no está instalado. Abrí instalar.php para configurarlo.");
}
require_once(__DIR__ . '/../config/config.php');

// Un config.php anterior al instalador no tiene nombre ni tema, se usan los de siempre
if (!defined('NOMBRE_SITIO')) {
    define('NOMBRE_SITIO', 'Somos Gentleman');
}
if (!defined('TEMA')) {
    define('TEMA', 'clasico');
}
require_once(__DIR__ . '/../vendor/autoload.php');   // firebase/php-jwt, instalada con Composer

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

// Nombre de la cookie donde viaja la sesión
const COOKIE_SESION = 'fw_sesion';

// Nombre válido para una carpeta de fotos de productos, solo minúsculas, números y guiones, como camisas o lisa
const NOMBRE_CARPETA = '/^[a-z0-9]+([-_][a-z0-9]+)*$/';

// Nombre válido para una foto de producto, como 1.jpg
const NOMBRE_IMAGEN = '/^[\w-]+\.(jpg|jpeg|png|webp)$/i';

// Ruta válida para una foto subida por un usuario con /upload, como uploads/img_a3f9c2.png
const FOTO_SUBIDA = '#^uploads/img_[a-f0-9]+\.(jpg|png|webp)$#';

// Ruta válida para una foto del catálogo, como assets/images/productos/camisas/lisa/blanca/1.jpg
const FOTO_DEL_CATALOGO = '#^assets/images/productos/[a-z0-9_/-]+\.(jpg|jpeg|png|webp)$#i';

// Si algo falla sin que lo hayamos previsto, responde un JSON 500, con el detalle solo en modo desarrollo
ini_set('display_errors', '0');
set_exception_handler(function (Throwable $e) {
    error_log($e);
    if (MODO_DESARROLLO) {
        outputError(500, "Error interno: " . $e->getMessage());
    }
    outputError(500, "Error interno. Probá de nuevo en un momento.");
});

// Deja que Angular, que en la PC corre en otro puerto, llame a la API y mande la cookie de sesión
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
$origenFrontend = preg_replace('#^(https?://[^/]+).*$#', '$1', URL_FRONTEND);   // de https://sitio.com/tienda queda https://sitio.com
if ($origen === $origenFrontend) {
    header("Access-Control-Allow-Origin: $origen");
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
}

// El navegador pregunta con OPTIONS si puede hacer el pedido, con los encabezados de arriba ya le contestamos
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

// Corta los pedidos que cambian datos si vienen de una página ajena
$protocolo = 'http://';
if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    $protocolo = 'https://';
}
$origenPropio = $protocolo . $_SERVER['HTTP_HOST'];
$vieneDeOtraPagina = $origen !== '' && $origen !== $origenFrontend && $origen !== $origenPropio;
if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $vieneDeOtraPagina) {
    outputError(403, "Origen no permitido.");
}

// mysqli_execute_query viene con PHP 8.2, si el servidor tiene uno anterior la creamos acá haciendo lo mismo
if (!function_exists('mysqli_execute_query')) {
    function mysqli_execute_query($db, $sql, $valores = [])
    {
        $consulta = mysqli_prepare($db, $sql);
        if (count($valores) > 0) {
            $tipos = str_repeat('s', count($valores));   // todos como texto, igual que PHP 8.2
            mysqli_stmt_bind_param($consulta, $tipos, ...$valores);
        }
        mysqli_stmt_execute($consulta);
        $resultado = mysqli_stmt_get_result($consulta);
        if ($resultado === false) {
            return true;   // un INSERT, UPDATE o DELETE no devuelve filas
        }
        return $resultado;
    }
}

// Router, arma el nombre de la función y la llama
// La acción solo puede tener letras, números, guiones y barras, como productos/5
$accionTexto = $_GET['accion'] ?? '';
if (!preg_match('#^[a-z]+(/[a-z0-9_-]+)*/?$#i', $accionTexto)) {
    outputError(400, "Acción no especificada en la URL.");
}

$metodo = strtolower($_SERVER['REQUEST_METHOD']);           // get
$accion = explode('/', strtolower(rtrim($accionTexto, '/'))); // ['productos', '5']
$funcionNombre = $metodo . ucfirst($accion[0]);             // getProductos
$parametros = array_slice($accion, 1);                      // ['5']

// Solo se llaman funciones que empiecen con un método HTTP, así nadie puede llamar a las funciones generales
$metodosValidos = ['get', 'post', 'patch', 'delete'];
if (in_array($metodo, $metodosValidos, true) && function_exists($funcionNombre)) {
    call_user_func_array($funcionNombre, $parametros);
}
outputError(501, "El endpoint '$funcionNombre' no está implementado.");


// ==================== Funciones generales ====================
// Son pocas y se usan en casi todos los endpoints, las validaciones y el SQL están escritos adentro de cada endpoint
// Ninguna empieza con get, post, patch o delete, porque el router las tomaría como endpoints

// Responde con JSON y el código HTTP, y termina el programa, nada de lo que sigue se ejecuta
function outputJson($data, $codigo = 200)
{
    http_response_code($codigo);
    header('Content-Type: application/json');
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

// Responde un error con su código y un mensaje que Angular le muestra al usuario
function outputError($codigo = 500, $mensaje = "Error interno.")
{
    outputJson(["error_code" => $codigo, "message" => $mensaje], $codigo);
}

// Lee el JSON que manda Angular en el cuerpo del pedido, o un arreglo vacío si no mandó nada
function leerDatos()
{
    $json = file_get_contents('php://input');
    $datos = json_decode($json, true);
    if (!is_array($datos)) {
        return [];
    }
    return $datos;
}

// Abre la conexión con la base la primera vez que se llama, y las siguientes devuelve la misma
function conectarBD()
{
    static $db = null;   // static hace que la variable no se borre al terminar la función
    if ($db === null) {
        mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);   // si una consulta falla, tira una excepción
        $db = mysqli_connect(DBHOST, DBUSER, DBPASS, DBBASE);
        mysqli_set_charset($db, 'utf8mb4');
    }
    return $db;
}

// Devuelve quién está logueado leyendo el JWT de la cookie, o null si no hay sesión, venció o el token fue alterado
function usuarioLogueado()
{
    $token = $_COOKIE[COOKIE_SESION] ?? '';
    try {
        $contenido = JWT::decode($token, new Key(JWT_SECRET, 'HS256'));
        return (array)$contenido;   // ['id' => 2, 'rol' => 'cliente', 'exp' => ...]
    } catch (Exception $e) {
        return null;
    }
}

// Arma el JWT con el id y el rol, lo guarda en una cookie que el JavaScript de la página no puede leer
// Devuelve los datos que Angular muestra, nombre, foto, rol y cuándo vence
function iniciarSesion($usuario)
{
    $vence = time() + JWT_EXPIRATION_TIME;
    $contenido = ['id' => $usuario['id'], 'rol' => $usuario['rol'], 'exp' => $vence];
    $token = JWT::encode($contenido, JWT_SECRET, 'HS256');

    setcookie(COOKIE_SESION, $token, [
        'expires' => $vence,
        'path' => '/',
        'httponly' => true,   // el JavaScript no la puede leer
        'samesite' => 'Lax'   // no viaja en un POST que dispara otra página
    ]);

    return [
        'id' => $usuario['id'],
        'nombre' => $usuario['nombre_completo'],
        'email' => $usuario['email'],
        'rol' => $usuario['rol'],
        'foto' => $usuario['foto_perfil'],
        'vence' => $vence
    ];
}

// Exige sesión y uno de los roles pedidos, y devuelve el usuario con id, rol, suspendido y motivo
// El rol y la suspensión se leen de la base en cada pedido, porque pudieron cambiar después del login
function verificarRol($rolesPermitidos)
{
    $sesion = usuarioLogueado();
    if ($sesion === null) {
        outputError(401, "Iniciá sesión para continuar.");
    }

    $db = conectarBD();
    $sql = "SELECT id, rol, suspendido, motivo_suspension FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$sesion['id']]);
    $usuario = mysqli_fetch_assoc($resultado);

    if (!$usuario) {
        outputError(401, "La cuenta ya no existe. Iniciá sesión de nuevo.");
    }
    if ($usuario['suspendido']) {
        outputError(403, "Tu cuenta está suspendida: " . $usuario['motivo_suspension']);
    }
    if (!in_array($usuario['rol'], $rolesPermitidos, true)) {
        outputError(403, "No tenés permisos para esta acción.");
    }
    return $usuario;
}

// Mira el contenido real del archivo subido y no el nombre, así un .php renombrado a .png no pasa
// Devuelve la extensión con la que se va a guardar, jpg, png o webp, o null si no es una foto válida
function extensionDelArchivo($archivo)
{
    if (!$archivo || $archivo['error'] !== UPLOAD_ERR_OK) {
        return null;
    }
    if ($archivo['size'] > 15 * 1024 * 1024) {
        return null;   // más de 15 MB
    }

    // getimagesize lee los primeros bytes, toda imagen real empieza con una firma que dice su formato
    $info = @getimagesize($archivo['tmp_name']);
    if ($info === false) {
        return null;
    }

    if ($info['mime'] === 'image/jpeg') return 'jpg';
    if ($info['mime'] === 'image/png') return 'png';
    if ($info['mime'] === 'image/webp') return 'webp';
    return null;
}

// Recibe fotos que se acaban de sacar de un perfil o un lookbook y borra del disco las que ya nadie usa
// Las del catálogo no se tocan, solo las subidas por usuarios a uploads
function borrarFotosSinUso($rutas)
{
    $db = conectarBD();
    foreach (array_unique($rutas) as $ruta) {
        if (!preg_match(FOTO_SUBIDA, (string)$ruta)) {
            continue;
        }

        // La misma foto puede estar en otro lookbook o en un perfil, se busca su nombre en los dos lugares
        $buscar = '%' . basename($ruta) . '%';

        $sql = "SELECT id FROM lookbooks WHERE fotos LIKE ?";
        $enLookbooks = mysqli_num_rows(mysqli_execute_query($db, $sql, [$buscar]));

        $sql = "SELECT id FROM usuarios WHERE foto_perfil LIKE ?";
        $enPerfiles = mysqli_num_rows(mysqli_execute_query($db, $sql, [$buscar]));

        if ($enLookbooks === 0 && $enPerfiles === 0) {
            @unlink(__DIR__ . "/../$ruta");
        }
    }
}

// Hace un pedido a la API de Mercado Pago con cURL y devuelve el código HTTP y la respuesta ya convertida en arreglo
function llamarMercadoPago($metodo, $ruta, $cuerpo = null)
{
    $conexion = curl_init(MP_API_URL . $ruta);
    curl_setopt_array($conexion, [
        CURLOPT_CUSTOMREQUEST => $metodo,
        CURLOPT_RETURNTRANSFER => true,   // que curl_exec devuelva la respuesta en vez de imprimirla
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . MP_ACCESS_TOKEN,
            'Content-Type: application/json',
            'X-Idempotency-Key: ' . uniqid()   // Mercado Pago lo pide para no crear dos veces la misma orden
        ]
    ]);
    if ($cuerpo !== null) {
        curl_setopt($conexion, CURLOPT_POSTFIELDS, json_encode($cuerpo));
    }

    $respuesta = json_decode((string)curl_exec($conexion), true);
    $codigo = curl_getinfo($conexion, CURLINFO_HTTP_CODE);
    return ['codigo' => $codigo, 'respuesta' => $respuesta];
}


// ==================== Instalación ====================

// Borra todo y carga los datos de prueba de adicional/dump.sql, el admin vuelve a tener la clave secret
// La instalación de verdad la hace instalar.php, esto es para probar y para la colección de Postman
// Si todavía no hay tablas no pide sesión, después solo lo puede usar el admin
function postRestablecer()
{
    // Conecta sin elegir base, porque en la PC puede que todavía no exista
    $db = mysqli_connect(DBHOST, DBUSER, DBPASS);

    // En XAMPP crea la base, en un hosting ya existe y no hay permiso para crearla, ese error se ignora
    try {
        mysqli_query($db, "CREATE DATABASE IF NOT EXISTS " . DBBASE);
    } catch (Exception $e) {
    }
    mysqli_select_db($db, DBBASE);

    // Si ya hay tablas, el sitio ya está instalado y solo el admin puede restablecerlo
    $tablas = mysqli_query($db, "SHOW TABLES LIKE 'usuarios'");
    if (mysqli_num_rows($tablas) > 0) {
        verificarRol(['admin']);
    }

    // multi_query ejecuta todas las consultas del archivo, después hay que recorrer los resultados para que terminen
    $sql = file_get_contents(__DIR__ . '/../adicional/dump.sql');
    mysqli_multi_query($db, $sql);
    while (mysqli_more_results($db)) {
        mysqli_next_result($db);
    }

    // Borra las fotos y comprobantes que se subieron probando
    foreach (glob(__DIR__ . '/../uploads/img_*') as $archivo) {
        unlink($archivo);
    }
    foreach (glob(__DIR__ . '/../comprobantes/comp_*') as $archivo) {
        unlink($archivo);
    }

    outputJson(["mensaje" => "Base de datos restablecida con los datos de prueba."], 201);
}

// Le dice a Angular el nombre del sitio y el tema que se eligieron en instalar.php
// Angular lo pide al arrancar, usa el nombre en el título de cada página y aplica los colores del tema
function getSitio()
{
    outputJson(['nombre' => NOMBRE_SITIO, 'tema' => TEMA]);
}


// ==================== Sesión y registro ====================

// Inicia sesión con email y contraseña
function postLogin()
{
    $db = conectarBD();
    $datos = leerDatos();

    // El email sin espacios de más, la contraseña tal cual porque un espacio puede ser parte de ella
    $email = trim((string)($datos['email'] ?? ''));
    $password = (string)($datos['password'] ?? '');

    // Buscar al usuario por su email
    $sql = "SELECT * FROM usuarios WHERE email = ?";
    $resultado = mysqli_execute_query($db, $sql, [$email]);
    $usuario = mysqli_fetch_assoc($resultado);

    // El mismo mensaje si falla el email o la contraseña, así no se puede averiguar qué emails existen
    if (!$usuario) {
        outputError(401, "Email o contraseña incorrectos.");
    }
    // password_verify compara lo que escribió con el hash guardado en la base
    if (!password_verify($password, $usuario['password'])) {
        outputError(401, "Email o contraseña incorrectos.");
    }

    // La suspensión se mira después de la contraseña, así solo el dueño de la cuenta ve el motivo
    if ($usuario['suspendido']) {
        outputError(403, "Tu cuenta está suspendida: " . $usuario['motivo_suspension']);
    }

    // Respuesta, con la cookie de sesión ya guardada
    $sesion = iniciarSesion($usuario);
    outputJson(["mensaje" => "Login exitoso", "usuario" => $sesion]);
}

// Cierra la sesión, la cookie se borra mandándola de nuevo vacía y con una fecha vencida
function postLogout()
{
    setcookie(COOKIE_SESION, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    outputJson(["mensaje" => "Sesión cerrada"]);
}

// Crea una cuenta nueva de cliente, es el registro y no pide sesión
function postUsuarios()
{
    $db = conectarBD();
    $datos = leerDatos();

    $nombre = trim((string)($datos['nombre_completo'] ?? ''));
    $email = trim((string)($datos['email'] ?? ''));
    $password = (string)($datos['password'] ?? '');

    // Validar datos
    if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100) {
        outputError(400, "El nombre debe tener entre 2 y 100 caracteres.");
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 100) {
        outputError(400, "El email no es válido.");
    }
    if (strlen($password) < 6) {
        outputError(400, "La contraseña debe tener al menos 6 caracteres.");
    }

    // Que el email no esté usado
    $sql = "SELECT id FROM usuarios WHERE email = ?";
    $resultado = mysqli_execute_query($db, $sql, [$email]);
    if (mysqli_num_rows($resultado) > 0) {
        outputError(409, "El email ya está registrado.");
    }

    // Insertar usuario, la contraseña se guarda como hash, nunca tal cual
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    $sql = "INSERT INTO usuarios (nombre_completo, email, password) VALUES (?, ?, ?)";
    mysqli_execute_query($db, $sql, [$nombre, $email, $passwordHash]);
    $id = mysqli_insert_id($db);

    // Respuesta
    outputJson(["id" => $id, "mensaje" => "Usuario registrado"], 201);
}


// ==================== Mi perfil ====================

// Devuelve los datos del usuario logueado, sin la contraseña
function getPerfil()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    $sql = "SELECT id, nombre_completo, email, rol, foto_perfil, telefono, fecha_registro FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$usuario['id']]);
    outputJson(mysqli_fetch_assoc($resultado));
}

// Cada uno edita su nombre, teléfono, foto y contraseña, solo los campos que vengan
// El email no se cambia desde acá, y para cambiar la contraseña hay que escribir la actual
function patchPerfil()
{
    $sesion = verificarRol(['cliente', 'admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Traer la cuenta como está ahora
    $sql = "SELECT * FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$sesion['id']]);
    $actual = mysqli_fetch_assoc($resultado);

    if (isset($datos['email'])) {
        outputError(400, "El email no se puede cambiar desde el perfil: lo cambia un administrador.");
    }

    // Se van juntando las partes del UPDATE y sus valores, en el mismo orden
    $cambios = [];
    $valores = [];

    // Nombre
    if (isset($datos['nombre_completo'])) {
        $nombre = trim((string)$datos['nombre_completo']);
        if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100) {
            outputError(400, "El nombre debe tener entre 2 y 100 caracteres.");
        }
        $cambios[] = "nombre_completo = ?";
        $valores[] = $nombre;
    }

    // Teléfono, se puede dejar vacío para borrarlo
    if (array_key_exists('telefono', $datos)) {
        $telefono = trim((string)$datos['telefono']);
        if ($telefono === '') {
            $telefono = null;
        } else {
            $digitos = preg_replace('/\D/', '', $telefono);   // solo los números, sin espacios ni guiones
            if (strlen($digitos) < 8 || strlen($telefono) > 30) {
                outputError(400, "El teléfono no es válido (mínimo 8 dígitos).");
            }
        }
        $cambios[] = "telefono = ?";
        $valores[] = $telefono;
    }

    // Foto, tiene que ser una subida con /upload, o vacía para sacarla
    if (array_key_exists('foto_perfil', $datos)) {
        $foto = trim((string)$datos['foto_perfil']);
        if ($foto === '') {
            $foto = null;
        } elseif (!preg_match(FOTO_SUBIDA, $foto)) {
            outputError(400, "La foto de perfil tiene que ser una imagen subida al sitio.");
        }
        $cambios[] = "foto_perfil = ?";
        $valores[] = $foto;
    }

    // Contraseña, pide la actual
    if (isset($datos['password_nueva'])) {
        $passwordActual = (string)($datos['password_actual'] ?? '');
        $passwordNueva = (string)$datos['password_nueva'];
        if (!password_verify($passwordActual, $actual['password'])) {
            outputError(403, "La contraseña actual no es correcta.");
        }
        if (strlen($passwordNueva) < 6) {
            outputError(400, "La contraseña nueva debe tener al menos 6 caracteres.");
        }
        $cambios[] = "password = ?";
        $valores[] = password_hash($passwordNueva, PASSWORD_DEFAULT);
    }

    // Guardar, si vino algo para cambiar
    if (count($cambios) > 0) {
        $valores[] = $actual['id'];
        $sql = "UPDATE usuarios SET " . implode(', ', $cambios) . " WHERE id = ?";
        mysqli_execute_query($db, $sql, $valores);
    }

    // Si cambió la foto, borra la vieja si ya nadie la usa
    if (array_key_exists('foto_perfil', $datos)) {
        borrarFotosSinUso([(string)$actual['foto_perfil']]);
    }

    // Respuesta, renueva la sesión para que el nombre y la foto nuevos se vean enseguida
    $sql = "SELECT id, nombre_completo, email, rol, foto_perfil, telefono, fecha_registro FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$actual['id']]);
    $usuario = mysqli_fetch_assoc($resultado);
    $sesionNueva = iniciarSesion($usuario);
    outputJson(["mensaje" => "Perfil actualizado", "usuario" => $usuario, "sesion" => $sesionNueva]);
}

// El usuario borra su propia cuenta, pide la contraseña y que no sea el último admin
function deletePerfil()
{
    $sesion = verificarRol(['cliente', 'admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Traer la cuenta
    $sql = "SELECT * FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$sesion['id']]);
    $actual = mysqli_fetch_assoc($resultado);

    // Confirmar con la contraseña
    $password = (string)($datos['password'] ?? '');
    if (!password_verify($password, $actual['password'])) {
        outputError(403, "La contraseña no es correcta.");
    }

    // El sitio no se puede quedar sin administrador
    if ($actual['rol'] === 'admin') {
        $sql = "SELECT id FROM usuarios WHERE rol = 'admin'";
        $cantidadDeAdmins = mysqli_num_rows(mysqli_execute_query($db, $sql));
        if ($cantidadDeAdmins <= 1) {
            outputError(409, "Sos el único administrador: no podés eliminar tu cuenta.");
        }
    }

    // Una cuenta con pedidos no se borra, son registros de venta
    $sql = "SELECT id FROM pedidos WHERE usuario_id = ? LIMIT 1";
    $resultado = mysqli_execute_query($db, $sql, [$actual['id']]);
    if (mysqli_num_rows($resultado) > 0) {
        outputError(409, "La cuenta tiene pedidos y no puede eliminarse: son registros de venta. Se puede suspender.");
    }

    // Juntar sus fotos antes de borrar, después ya no habría de dónde sacarlas
    $fotos = [(string)$actual['foto_perfil']];
    $sql = "SELECT fotos FROM lookbooks WHERE usuario_creador_id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$actual['id']]);
    while ($lookbook = mysqli_fetch_assoc($resultado)) {
        $fotosDelLookbook = json_decode($lookbook['fotos'] ?? '[]', true);
        foreach ($fotosDelLookbook as $foto) {
            $fotos[] = $foto;
        }
    }

    // Borrar la cuenta, sus lookbooks y compartidos se borran solos por el ON DELETE CASCADE de la base
    $sql = "DELETE FROM usuarios WHERE id = ?";
    mysqli_execute_query($db, $sql, [$actual['id']]);
    borrarFotosSinUso($fotos);

    // Cierra la sesión y responde
    setcookie(COOKIE_SESION, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    outputJson(["mensaje" => "Cuenta eliminada"]);
}

// Sube una foto de perfil o de lookbook a la carpeta uploads, con un nombre al azar para que no se pueda adivinar
// Devuelve la ruta, y después Angular la manda en el PATCH del perfil o en el lookbook
function postUpload()
{
    verificarRol(['cliente', 'admin']);

    // Validar que sea una foto de verdad
    $extension = extensionDelArchivo($_FILES['imagen'] ?? null);
    if ($extension === null) {
        outputError(400, "La foto tiene que ser JPG, PNG o WEBP, de hasta 15 MB.");
    }

    // Guardarla con un nombre al azar, como img_a3f9c2b1d4e5f607.png
    $carpeta = __DIR__ . '/../uploads/';
    if (!is_dir($carpeta)) {
        mkdir($carpeta, 0777, true);
    }
    $nombre = 'img_' . bin2hex(random_bytes(8)) . ".$extension";
    if (!move_uploaded_file($_FILES['imagen']['tmp_name'], $carpeta . $nombre)) {
        outputError(500, "No se pudo guardar el archivo.");
    }

    outputJson(["mensaje" => "Imagen subida", "ruta" => "uploads/$nombre"], 201);
}


// ==================== Productos ====================

// Devuelve la lista de productos, o uno solo con /productos/5, cada uno con sus talles
// La tienda ve solo los visibles, el admin también los ocultos con ?vista=todos o pidiendo uno por id
function getProductos($id = null)
{
    $db = conectarBD();

    // Ver si es el admin, sin exigir sesión porque la tienda la ve cualquiera
    $usuario = usuarioLogueado();
    $esAdmin = $usuario !== null && $usuario['rol'] === 'admin';

    $verOcultos = false;
    if ($esAdmin && $id !== null) {
        $verOcultos = true;   // el admin abre un producto oculto para editarlo
    }
    if ($esAdmin && ($_GET['vista'] ?? '') === 'todos') {
        $verOcultos = true;   // la lista del panel
    }

    // Armar el WHERE, el texto lo escribe el código y el id va por el signo de pregunta
    $whereSql = "WHERE visible = 1";
    if ($verOcultos) {
        $whereSql = "WHERE 1";   // 1 en SQL es verdadero, o sea todas las filas
    }
    $valores = [];
    if ($id !== null) {
        if (!ctype_digit((string)$id) || (int)$id === 0) {
            outputError(400, "ID inválido.");
        }
        $whereSql .= " AND id = ?";
        $valores[] = (int)$id;
    }

    // Consultar productos
    $sql = "SELECT * FROM productos $whereSql ORDER BY id";
    $resultado = mysqli_execute_query($db, $sql, $valores);

    // Formatear cada producto y sumarle sus talles
    $productos = [];
    while ($producto = mysqli_fetch_assoc($resultado)) {
        // MySQL devuelve los decimales como texto y los booleanos como 0 o 1
        $producto['precio'] = (float)$producto['precio'];
        $producto['variante_destacada'] = (bool)$producto['variante_destacada'];
        $producto['visible'] = (bool)$producto['visible'];
        // La lista de fotos está guardada como texto JSON, json_decode la convierte en arreglo
        $producto['imagenes'] = json_decode($producto['imagenes'] ?? '[]', true);

        $sqlTalles = "SELECT id, talle, stock FROM productos_stock WHERE producto_id = ? ORDER BY id";
        $resultadoTalles = mysqli_execute_query($db, $sqlTalles, [$producto['id']]);
        $producto['variaciones_stock'] = mysqli_fetch_all($resultadoTalles, MYSQLI_ASSOC);

        $productos[] = $producto;
    }

    // Respuesta
    if ($id === null) {
        outputJson($productos);
    }
    if (count($productos) === 0) {
        outputError(404, "El producto no existe.");
    }
    outputJson($productos[0]);
}

// Crea un producto con sus talles, si no mandan talles le pone uno Único con stock 0
function postProductos()
{
    verificarRol(['admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Campos obligatorios
    foreach (['nombre', 'precio', 'categoria', 'modelo'] as $campo) {
        if (trim((string)($datos[$campo] ?? '')) === '') {
            outputError(400, "Falta el campo '$campo'.");
        }
    }

    // Nombre
    $nombre = trim((string)$datos['nombre']);
    if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100) {
        outputError(400, "El nombre debe tener entre 2 y 100 caracteres.");
    }

    // Referencia, opcional
    $referencia = trim((string)($datos['referencia'] ?? ''));
    if (mb_strlen($referencia) > 40) {
        outputError(400, "La referencia admite hasta 40 caracteres.");
    }
    if ($referencia === '') {
        $referencia = null;
    }

    // Descripción, opcional
    $descripcion = trim((string)($datos['descripcion'] ?? ''));
    if (mb_strlen($descripcion) > 450) {
        outputError(400, "La descripción admite hasta 450 caracteres.");
    }
    if ($descripcion === '') {
        $descripcion = null;
    }

    // Precio
    $precio = $datos['precio'];
    if (!is_numeric($precio) || $precio <= 0 || $precio > 99999999) {
        outputError(400, "El precio tiene que ser un número mayor a 0.");
    }
    $precio = round((float)$precio, 2);

    // Descuento, opcional, un porcentaje del 1% al 90% como '15%', o un monto fijo como 10000 que se guarda en negativo
    $descuento = null;
    if (isset($datos['descuento']) && trim((string)$datos['descuento']) !== '') {
        $descuento = str_replace(' ', '', (string)$datos['descuento']);
        $esPorcentaje = preg_match('/^([1-9]|[1-8][0-9]|90)%$/', $descuento) === 1;
        $esMonto = preg_match('/^-?[0-9]+$/', $descuento) === 1;

        if ($esMonto) {
            $monto = abs((int)$descuento);
            if ($monto === 0) {
                outputError(400, "El descuento tiene que ser un porcentaje (1% a 90%) o un monto fijo (10000).");
            }
            if ($monto >= $precio) {
                outputError(400, "El descuento no puede ser mayor o igual al precio.");
            }
            $descuento = '-' . $monto;   // 10000 queda '-10000'
        } elseif (!$esPorcentaje) {
            outputError(400, "El descuento tiene que ser un porcentaje (1% a 90%) o un monto fijo (10000).");
        }
    }

    // Categoría, subcategoría, modelo y detalle arman la carpeta de las fotos, como camisas/lisa/blanca
    // Por eso solo minúsculas, números y guiones, sin espacios ni tildes
    $categoria = strtolower(trim((string)$datos['categoria']));
    $subcategoria = strtolower(trim((string)($datos['subcategoria'] ?? '')));
    $modelo = strtolower(trim((string)$datos['modelo']));
    $detalle = strtolower(trim((string)($datos['detalle'] ?? '')));

    if (strlen($categoria) > 50 || !preg_match(NOMBRE_CARPETA, $categoria)) {
        outputError(400, "'categoria' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
    }
    if ($subcategoria !== '' && (strlen($subcategoria) > 50 || !preg_match(NOMBRE_CARPETA, $subcategoria))) {
        outputError(400, "'subcategoria' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
    }
    if (strlen($modelo) > 50 || !preg_match(NOMBRE_CARPETA, $modelo)) {
        outputError(400, "'modelo' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
    }
    if ($detalle !== '' && (strlen($detalle) > 50 || !preg_match(NOMBRE_CARPETA, $detalle))) {
        outputError(400, "'detalle' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
    }

    // Destacado y visible, la base los guarda como 1 o 0
    $destacada = 0;
    if (!empty($datos['variante_destacada'])) {
        $destacada = 1;
    }
    $visible = 1;
    if (isset($datos['visible']) && !$datos['visible']) {
        $visible = 0;
    }

    // Fotos, una lista de nombres como 1.jpg, que se guarda como texto JSON
    $imagenes = [];
    if (isset($datos['imagenes'])) {
        if (!is_array($datos['imagenes'])) {
            outputError(400, "Las imágenes tienen que ser una lista.");
        }
        foreach ($datos['imagenes'] as $archivo) {
            if (!is_string($archivo) || !preg_match(NOMBRE_IMAGEN, $archivo)) {
                outputError(400, "Nombre de imagen inválido.");
            }
        }
        $imagenes = array_values(array_unique($datos['imagenes']));
    }

    // Portada, si no eligió una se usa la primera foto
    $portada = '1.png';
    if (count($imagenes) > 0) {
        $portada = $imagenes[0];
    }
    if (isset($datos['imagen_portada'])) {
        if (!is_string($datos['imagen_portada']) || !preg_match(NOMBRE_IMAGEN, $datos['imagen_portada'])) {
            outputError(400, "La imagen de portada no es válida.");
        }
        $portada = $datos['imagen_portada'];
    }

    // Talles, cada uno con su stock, sin repetir
    $talles = $datos['variaciones_stock'] ?? [];
    if (!is_array($talles) || count($talles) === 0) {
        $talles = [['talle' => 'Único', 'stock' => 0]];
    }
    $nombresVistos = [];
    foreach ($talles as $talle) {
        $nombreTalle = trim((string)($talle['talle'] ?? 'Único'));
        $stock = $talle['stock'] ?? 0;
        if ($nombreTalle === '' || mb_strlen($nombreTalle) > 20) {
            outputError(400, "Cada talle necesita un nombre (hasta 20 caracteres).");
        }
        if (filter_var($stock, FILTER_VALIDATE_INT) === false || $stock < 0) {
            outputError(400, "El stock tiene que ser un número entero, 0 o más.");
        }
        // S y s cuentan como el mismo talle
        if (in_array(mb_strtolower($nombreTalle), $nombresVistos, true)) {
            outputError(400, "El talle '$nombreTalle' está repetido.");
        }
        $nombresVistos[] = mb_strtolower($nombreTalle);
    }

    // El producto y sus talles se guardan juntos, si algo falla antes del commit no queda nada a medias
    mysqli_begin_transaction($db);

    $sql = "INSERT INTO productos (nombre, referencia, descripcion, precio, descuento, categoria, subcategoria, modelo, detalle,
                                   variante_destacada, imagen_portada, imagenes, visible)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    mysqli_execute_query($db, $sql, [
        $nombre, $referencia, $descripcion, $precio, $descuento, $categoria, $subcategoria, $modelo, $detalle,
        $destacada, $portada, json_encode($imagenes), $visible
    ]);
    $productoId = mysqli_insert_id($db);

    foreach ($talles as $talle) {
        $sql = "INSERT INTO productos_stock (producto_id, talle, stock) VALUES (?, ?, ?)";
        mysqli_execute_query($db, $sql, [$productoId, trim((string)($talle['talle'] ?? 'Único')), (int)($talle['stock'] ?? 0)]);
    }

    mysqli_commit($db);

    // Respuesta
    outputJson(["id" => $productoId, "mensaje" => "Producto creado"], 201);
}

// Modifica un producto, solo los campos que vengan
function patchProductos($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Verificar que exista, y traer el precio para validar el descuento
    $sql = "SELECT precio FROM productos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $actual = mysqli_fetch_assoc($resultado);
    if (!$actual) {
        outputError(404, "El producto no existe.");
    }

    $datos = leerDatos();
    $cambios = [];
    $valores = [];

    // Nombre
    if (isset($datos['nombre'])) {
        $nombre = trim((string)$datos['nombre']);
        if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100) {
            outputError(400, "El nombre debe tener entre 2 y 100 caracteres.");
        }
        $cambios[] = "nombre = ?";
        $valores[] = $nombre;
    }

    // Referencia, vacía la borra
    if (array_key_exists('referencia', $datos)) {
        $referencia = trim((string)$datos['referencia']);
        if (mb_strlen($referencia) > 40) {
            outputError(400, "La referencia admite hasta 40 caracteres.");
        }
        if ($referencia === '') {
            $referencia = null;
        }
        $cambios[] = "referencia = ?";
        $valores[] = $referencia;
    }

    // Descripción, vacía la borra
    if (array_key_exists('descripcion', $datos)) {
        $descripcion = trim((string)$datos['descripcion']);
        if (mb_strlen($descripcion) > 450) {
            outputError(400, "La descripción admite hasta 450 caracteres.");
        }
        if ($descripcion === '') {
            $descripcion = null;
        }
        $cambios[] = "descripcion = ?";
        $valores[] = $descripcion;
    }

    // Precio, si no vino se usa el actual para validar el descuento
    $precio = (float)$actual['precio'];
    if (isset($datos['precio'])) {
        if (!is_numeric($datos['precio']) || $datos['precio'] <= 0 || $datos['precio'] > 99999999) {
            outputError(400, "El precio tiene que ser un número mayor a 0.");
        }
        $precio = round((float)$datos['precio'], 2);
        $cambios[] = "precio = ?";
        $valores[] = $precio;
    }

    // Descuento, un porcentaje como '15%' o un monto fijo como 10000, vacío lo saca
    if (array_key_exists('descuento', $datos)) {
        $descuento = str_replace(' ', '', (string)$datos['descuento']);
        if ($descuento === '') {
            $descuento = null;
        } else {
            $esPorcentaje = preg_match('/^([1-9]|[1-8][0-9]|90)%$/', $descuento) === 1;
            $esMonto = preg_match('/^-?[0-9]+$/', $descuento) === 1;

            if ($esMonto) {
                $monto = abs((int)$descuento);
                if ($monto === 0) {
                    outputError(400, "El descuento tiene que ser un porcentaje (1% a 90%) o un monto fijo (10000).");
                }
                if ($monto >= $precio) {
                    outputError(400, "El descuento no puede ser mayor o igual al precio.");
                }
                $descuento = '-' . $monto;
            } elseif (!$esPorcentaje) {
                outputError(400, "El descuento tiene que ser un porcentaje (1% a 90%) o un monto fijo (10000).");
            }
        }
        $cambios[] = "descuento = ?";
        $valores[] = $descuento;
    }

    // Categoría y modelo, obligatorios, arman la carpeta de las fotos
    foreach (['categoria', 'modelo'] as $campo) {
        if (array_key_exists($campo, $datos)) {
            $valor = strtolower(trim((string)$datos[$campo]));
            if (strlen($valor) > 50 || !preg_match(NOMBRE_CARPETA, $valor)) {
                outputError(400, "'$campo' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
            }
            $cambios[] = "$campo = ?";
            $valores[] = $valor;
        }
    }

    // Subcategoría y detalle, opcionales, también arman la carpeta
    foreach (['subcategoria', 'detalle'] as $campo) {
        if (array_key_exists($campo, $datos)) {
            $valor = strtolower(trim((string)$datos[$campo]));
            if ($valor !== '' && (strlen($valor) > 50 || !preg_match(NOMBRE_CARPETA, $valor))) {
                outputError(400, "'$campo' solo admite minúsculas, números y guiones (sin espacios ni tildes): forma la carpeta de las fotos.");
            }
            $cambios[] = "$campo = ?";
            $valores[] = $valor;
        }
    }

    // Destacado y visible
    if (isset($datos['variante_destacada'])) {
        $cambios[] = "variante_destacada = ?";
        $valores[] = $datos['variante_destacada'] ? 1 : 0;
    }
    if (isset($datos['visible'])) {
        $cambios[] = "visible = ?";
        $valores[] = $datos['visible'] ? 1 : 0;
    }

    // Fotos
    if (isset($datos['imagenes'])) {
        if (!is_array($datos['imagenes'])) {
            outputError(400, "Las imágenes tienen que ser una lista.");
        }
        foreach ($datos['imagenes'] as $archivo) {
            if (!is_string($archivo) || !preg_match(NOMBRE_IMAGEN, $archivo)) {
                outputError(400, "Nombre de imagen inválido.");
            }
        }
        $cambios[] = "imagenes = ?";
        $valores[] = json_encode(array_values(array_unique($datos['imagenes'])));
    }

    // Portada
    if (isset($datos['imagen_portada'])) {
        if (!is_string($datos['imagen_portada']) || !preg_match(NOMBRE_IMAGEN, $datos['imagen_portada'])) {
            outputError(400, "La imagen de portada no es válida.");
        }
        $cambios[] = "imagen_portada = ?";
        $valores[] = $datos['imagen_portada'];
    }

    // Guardar, si vino algo para cambiar
    if (count($cambios) > 0) {
        $valores[] = $id;
        $sql = "UPDATE productos SET " . implode(', ', $cambios) . " WHERE id = ?";
        mysqli_execute_query($db, $sql, $valores);
    }

    outputJson(['id' => $id, 'mensaje' => 'Producto actualizado']);
}

// Borra un producto solo si nunca se vendió, si ya se vendió hay que ocultarlo
function deleteProductos($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Verificar que exista
    $sql = "SELECT id FROM productos WHERE id = ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id])) === 0) {
        outputError(404, "El producto no existe.");
    }

    // Un producto vendido no se borra, los pedidos lo necesitan para su historial
    $sql = "SELECT id FROM pedidos_items WHERE producto_id = ? LIMIT 1";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id])) > 0) {
        outputError(409, "Este producto está en pedidos y no se puede borrar. Ocultalo de la tienda.");
    }

    // Borrar, sus talles se borran solos por el ON DELETE CASCADE
    $sql = "DELETE FROM productos WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);

    outputJson(["mensaje" => "Producto eliminado"]);
}


// ==================== Talles y stock ====================
// Cada fila de productos_stock es un talle de un producto con su stock, el carrito compra por id de talle

// Devuelve todos los talles de todos los productos, o uno solo con /stock/5
function getStock($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Todos
    if ($id === null) {
        $sql = "SELECT * FROM productos_stock ORDER BY id";
        $resultado = mysqli_execute_query($db, $sql);
        outputJson(mysqli_fetch_all($resultado, MYSQLI_ASSOC));
    }

    // Uno solo
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $sql = "SELECT * FROM productos_stock WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [(int)$id]);
    $talle = mysqli_fetch_assoc($resultado);
    if (!$talle) {
        outputError(404, "La variante de stock no existe.");
    }
    outputJson($talle);
}

// Agrega un talle a un producto
function postStock()
{
    verificarRol(['admin']);
    $db = conectarBD();
    $datos = leerDatos();

    $productoId = (int)($datos['producto_id'] ?? 0);
    $talle = trim((string)($datos['talle'] ?? 'Único'));
    $stock = $datos['stock'] ?? 0;

    // Que el producto exista
    $sql = "SELECT id FROM productos WHERE id = ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$productoId])) === 0) {
        outputError(404, "El producto no existe.");
    }

    // Validar talle y stock
    if ($talle === '' || mb_strlen($talle) > 20) {
        outputError(400, "Cada talle necesita un nombre (hasta 20 caracteres).");
    }
    if (filter_var($stock, FILTER_VALIDATE_INT) === false || $stock < 0) {
        outputError(400, "El stock tiene que ser un número entero, 0 o más.");
    }

    // Que el producto no tenga ya ese talle
    $sql = "SELECT id FROM productos_stock WHERE producto_id = ? AND talle = ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$productoId, $talle])) > 0) {
        outputError(409, "Ese producto ya tiene el talle '$talle'.");
    }

    // Insertar
    $sql = "INSERT INTO productos_stock (producto_id, talle, stock) VALUES (?, ?, ?)";
    mysqli_execute_query($db, $sql, [$productoId, $talle, (int)$stock]);
    $id = mysqli_insert_id($db);

    outputJson(["id" => $id, "mensaje" => "Talle agregado"], 201);
}

// Cambia el nombre o el stock de un talle
function patchStock($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Traer el talle como está ahora
    $sql = "SELECT * FROM productos_stock WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $actual = mysqli_fetch_assoc($resultado);
    if (!$actual) {
        outputError(404, "La variante de stock no existe.");
    }

    // Lo que no vino queda como estaba
    $datos = leerDatos();
    $talle = trim((string)($datos['talle'] ?? $actual['talle']));
    $stock = $datos['stock'] ?? $actual['stock'];

    // Validar talle y stock
    if ($talle === '' || mb_strlen($talle) > 20) {
        outputError(400, "Cada talle necesita un nombre (hasta 20 caracteres).");
    }
    if (filter_var($stock, FILTER_VALIDATE_INT) === false || $stock < 0) {
        outputError(400, "El stock tiene que ser un número entero, 0 o más.");
    }

    // Que no quede repetido con otro talle del mismo producto
    $sql = "SELECT id FROM productos_stock WHERE producto_id = ? AND talle = ? AND id != ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$actual['producto_id'], $talle, $id])) > 0) {
        outputError(409, "Ese producto ya tiene el talle '$talle'.");
    }

    // Guardar
    $sql = "UPDATE productos_stock SET talle = ?, stock = ? WHERE id = ?";
    mysqli_execute_query($db, $sql, [$talle, (int)$stock, $id]);

    outputJson(['id' => $id, 'mensaje' => 'Stock actualizado']);
}

// Borra un talle solo si nunca se vendió, si ya se vendió se deja en 0
function deleteStock($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Un talle vendido no se borra, los pedidos lo necesitan
    $sql = "SELECT id FROM pedidos_items WHERE stock_id = ? LIMIT 1";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id])) > 0) {
        outputError(409, "Este talle está en pedidos y no se puede borrar. Si ya no lo vendés, ponele stock 0.");
    }

    $sql = "DELETE FROM productos_stock WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);

    outputJson(["mensaje" => "Talle eliminado"]);
}


// ==================== Fotos de productos ====================
// Cada producto tiene su carpeta armada con categoría, modelo y detalle, como camisas/lisa/blanca
// Las fotos se numeran 1.jpg, 2.jpg, y solo las maneja el admin

// Lista las fotos que hay en la carpeta de un producto, ordenadas 1, 2, 3
function getImagenes()
{
    verificarRol(['admin']);

    // Armar la carpeta con los datos de la URL, validando cada parte para que nadie meta ../ y salga a otra carpeta
    $categoria = strtolower((string)($_GET['categoria'] ?? ''));
    $modelo = strtolower((string)($_GET['modelo'] ?? ''));
    $detalle = strtolower((string)($_GET['detalle'] ?? ''));

    if (strlen($categoria) > 50 || !preg_match(NOMBRE_CARPETA, $categoria)) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }
    if (strlen($modelo) > 50 || !preg_match(NOMBRE_CARPETA, $modelo)) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }
    if ($detalle !== '' && (strlen($detalle) > 50 || !preg_match(NOMBRE_CARPETA, $detalle))) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }

    $carpeta = "$categoria/$modelo";
    if ($detalle !== '') {
        $carpeta .= "/$detalle";
    }
    $carpetaEnDisco = RUTA_IMAGENES_PRODUCTOS . "/$carpeta";      // para que PHP lea los archivos
    $carpetaEnWeb = "assets/images/productos/$carpeta";           // para que Angular muestre las fotos

    // Listar las fotos, scandir también devuelve . y .. y esos no pasan la regla de nombre de imagen
    $fotos = [];
    if (is_dir($carpetaEnDisco)) {
        foreach (scandir($carpetaEnDisco) as $archivo) {
            if (preg_match(NOMBRE_IMAGEN, $archivo)) {
                $fotos[] = $archivo;
            }
        }
    }

    // Orden natural, así 10.jpg va después de 9.jpg y no después de 1.jpg
    natsort($fotos);
    outputJson(['carpeta' => $carpetaEnWeb, 'archivos' => array_values($fotos)]);
}

// Sube una foto a la carpeta del producto con el número siguiente, si hay 1.jpg a 4.jpg queda 5.jpg
// Viene como formulario con archivo, por eso los datos están en $_POST y la foto en $_FILES
function postImagenes()
{
    verificarRol(['admin']);

    // Armar la carpeta, igual que en getImagenes
    $categoria = strtolower((string)($_POST['categoria'] ?? ''));
    $modelo = strtolower((string)($_POST['modelo'] ?? ''));
    $detalle = strtolower((string)($_POST['detalle'] ?? ''));

    if (strlen($categoria) > 50 || !preg_match(NOMBRE_CARPETA, $categoria)) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }
    if (strlen($modelo) > 50 || !preg_match(NOMBRE_CARPETA, $modelo)) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }
    if ($detalle !== '' && (strlen($detalle) > 50 || !preg_match(NOMBRE_CARPETA, $detalle))) {
        outputError(400, "Completá categoría y modelo (y detalle si tiene) con minúsculas, números y guiones.");
    }

    $carpeta = "$categoria/$modelo";
    if ($detalle !== '') {
        $carpeta .= "/$detalle";
    }
    $carpetaEnDisco = RUTA_IMAGENES_PRODUCTOS . "/$carpeta";
    $carpetaEnWeb = "assets/images/productos/$carpeta";

    // Validar que sea una foto de verdad
    $extension = extensionDelArchivo($_FILES['imagen'] ?? null);
    if ($extension === null) {
        outputError(400, "La foto tiene que ser JPG, PNG o WEBP, de hasta 15 MB.");
    }

    // Si es un producto nuevo la carpeta todavía no existe
    if (!is_dir($carpetaEnDisco)) {
        if (!mkdir($carpetaEnDisco, 0777, true)) {
            outputError(500, "No se pudo crear la carpeta de fotos.");
        }
    }

    // Buscar el número más alto que ya existe y usar el siguiente
    // Se usa el más alto y no la cantidad, porque si borraron la 2 contar daría 4 y pisaría la 4
    $siguiente = 1;
    foreach (scandir($carpetaEnDisco) as $archivo) {
        if (preg_match('/^([0-9]+)\./', $archivo, $partes)) {   // $partes[1] es el número, de 4.jpg queda 4
            $numero = (int)$partes[1];
            if ($numero + 1 > $siguiente) {
                $siguiente = $numero + 1;
            }
        }
    }

    // Guardar
    $nombre = "$siguiente.$extension";
    if (!move_uploaded_file($_FILES['imagen']['tmp_name'], "$carpetaEnDisco/$nombre")) {
        outputError(500, "No se pudo guardar el archivo.");
    }

    outputJson(['mensaje' => 'Foto subida', 'archivo' => $nombre, 'ruta' => "$carpetaEnWeb/$nombre"], 201);
}


// ==================== Lookbooks ====================
// Un lookbook es un tablero de fotos de outfits, puede ser privado, público en la galería o compartido con gente puntual
// El admin no edita los ajenos, solo los saca de la galería o los borra, y solo si otros los pueden ver

// Lista lookbooks según ?vista, la galería, los míos, los que me compartieron o todos para moderar
// Con /lookbooks/5 devuelve uno solo, con 'acceso' que le dice a Angular qué botones mostrar
function getLookbooks($id = null)
{
    $db = conectarBD();

    // La galería se ve sin cuenta, así que no se exige sesión
    $usuario = usuarioLogueado();
    $miId = 0;
    $esAdmin = false;
    if ($usuario !== null) {
        $miId = (int)$usuario['id'];
        $esAdmin = $usuario['rol'] === 'admin';
    }

    // Todas las consultas traen el lookbook, los datos del autor y cuántas veces se compartió
    $select = "SELECT l.*, u.nombre_completo AS autor_nombre, u.foto_perfil AS autor_foto, u.rol AS autor_rol, u.suspendido AS autor_suspendido,
                      (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido
               FROM lookbooks l INNER JOIN usuarios u ON u.id = l.usuario_creador_id";

    // Uno solo
    if ($id !== null) {
        if (!ctype_digit((string)$id) || (int)$id === 0) {
            outputError(400, "ID inválido.");
        }
        $sql = "$select WHERE l.id = ?";
        $resultado = mysqli_execute_query($db, $sql, [(int)$id]);
        $lookbook = mysqli_fetch_assoc($resultado);
        if (!$lookbook) {
            outputError(404, "El lookbook no existe.");
        }

        // Decidir qué es el usuario para este lookbook, duenio, admin, compartido, publico o ninguno
        $otrosLoPuedenVer = $lookbook['publico'] || $lookbook['veces_compartido'] > 0;
        $acceso = 'ninguno';

        if ($usuario !== null && $lookbook['usuario_creador_id'] === $miId) {
            $acceso = 'duenio';
        } elseif ($lookbook['autor_suspendido'] && !$esAdmin) {
            $acceso = 'ninguno';   // los de una cuenta suspendida solo los ve el admin
        } elseif ($esAdmin) {
            if ($otrosLoPuedenVer) {
                $acceso = 'admin';   // el admin modera lo que otros pueden ver, los privados no los ve ni él
            }
        } else {
            if ($usuario !== null) {
                $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
                if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$lookbook['id'], $miId])) > 0) {
                    $acceso = 'compartido';
                }
            }
            if ($acceso === 'ninguno' && $lookbook['publico']) {
                $acceso = 'publico';
            }
        }

        // Si no lo puede ver respondemos 404 y no 403, así no confirmamos que existe
        if ($acceso === 'ninguno') {
            outputError(404, "El lookbook no existe.");
        }

        // Formatear para Angular, los del admin se firman con el nombre de la marca
        $lookbook['publico'] = (bool)$lookbook['publico'];
        $lookbook['fotos'] = json_decode($lookbook['fotos'] ?? '[]', true);
        $lookbook['autor_marca'] = $lookbook['autor_rol'] === 'admin';
        if ($lookbook['autor_marca']) {
            $lookbook['autor_nombre'] = NOMBRE_SITIO;
            $lookbook['autor_foto'] = null;
        }
        unset($lookbook['autor_rol'], $lookbook['autor_suspendido']);
        $lookbook['acceso'] = $acceso;

        outputJson($lookbook);
    }

    // La lista, según la vista
    $vista = $_GET['vista'] ?? 'publicos';
    if ($vista !== 'publicos' && $usuario === null) {
        outputError(401, "Iniciá sesión para ver estos lookbooks.");
    }

    if ($vista === 'mios') {
        // Los míos, públicos y privados
        $sql = "$select WHERE l.usuario_creador_id = ? ORDER BY l.fecha_actualizacion DESC, l.id DESC";
        $resultado = mysqli_execute_query($db, $sql, [$miId]);
    } elseif ($vista === 'compartidos') {
        // Los que me compartieron, si el autor no está suspendido, con el id del compartido para poder quitarlo
        $sql = "SELECT l.*, u.nombre_completo AS autor_nombre, u.foto_perfil AS autor_foto, u.rol AS autor_rol, u.suspendido AS autor_suspendido,
                       (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido,
                       lc.id AS compartido_id
                FROM lookbooks l
                INNER JOIN usuarios u ON u.id = l.usuario_creador_id
                INNER JOIN lookbooks_compartidos lc ON lc.lookbook_id = l.id
                WHERE lc.usuario_receptor_id = ? AND u.suspendido = 0
                ORDER BY l.fecha_actualizacion DESC, l.id DESC";
        $resultado = mysqli_execute_query($db, $sql, [$miId]);
    } elseif ($vista === 'todos') {
        // Para moderar, los de otros que sean públicos o estén compartidos
        if (!$esAdmin) {
            outputError(403, "Solo un administrador puede moderar lookbooks.");
        }
        $sql = "$select WHERE l.usuario_creador_id != ? HAVING l.publico = 1 OR veces_compartido > 0 ORDER BY l.fecha_actualizacion DESC, l.id DESC";
        $resultado = mysqli_execute_query($db, $sql, [$miId]);
    } else {
        // La galería, los públicos de cuentas no suspendidas
        $sql = "$select WHERE l.publico = 1 AND u.suspendido = 0 ORDER BY l.fecha_actualizacion DESC, l.id DESC";
        $resultado = mysqli_execute_query($db, $sql);
    }

    // Formatear cada uno para Angular, igual que arriba
    $lookbooks = [];
    while ($lookbook = mysqli_fetch_assoc($resultado)) {
        $lookbook['publico'] = (bool)$lookbook['publico'];
        $lookbook['fotos'] = json_decode($lookbook['fotos'] ?? '[]', true);
        $lookbook['autor_marca'] = $lookbook['autor_rol'] === 'admin';
        if ($lookbook['autor_marca']) {
            $lookbook['autor_nombre'] = NOMBRE_SITIO;
            $lookbook['autor_foto'] = null;
        }
        unset($lookbook['autor_rol'], $lookbook['autor_suspendido']);
        $lookbooks[] = $lookbook;
    }

    outputJson($lookbooks);
}

// Crea un lookbook, el título y al menos una foto son obligatorios
function postLookbooks()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Título
    $titulo = trim((string)($datos['titulo'] ?? ''));
    if ($titulo === '' || mb_strlen($titulo) > 100) {
        outputError(400, "El título es obligatorio (máximo 100 caracteres).");
    }

    // Descripción, opcional
    $descripcion = trim((string)($datos['descripcion'] ?? ''));
    if (mb_strlen($descripcion) > 500) {
        outputError(400, "La descripción admite hasta 500 caracteres.");
    }
    if ($descripcion === '') {
        $descripcion = null;
    }

    // Fotos, solo subidas al sitio o del catálogo, nada de links externos
    $fotos = $datos['fotos'] ?? [];
    if (!is_array($fotos) || count($fotos) === 0) {
        outputError(400, "El lookbook necesita al menos una foto.");
    }
    if (count($fotos) > LOOKBOOK_MAX_FOTOS) {
        outputError(400, "Un lookbook admite hasta " . LOOKBOOK_MAX_FOTOS . " fotos.");
    }
    foreach ($fotos as $ruta) {
        if (!is_string($ruta) || str_contains($ruta, '..')) {
            outputError(400, "Una de las fotos tiene una ruta no permitida.");
        }
        if (!preg_match(FOTO_SUBIDA, $ruta) && !preg_match(FOTO_DEL_CATALOGO, $ruta)) {
            outputError(400, "Una de las fotos tiene una ruta no permitida.");
        }
    }
    $fotos = array_values(array_unique($fotos));

    // Público en la galería o privado
    $publico = 0;
    if (!empty($datos['publico'])) {
        $publico = 1;
    }

    // Insertar, la primera foto es la portada
    $sql = "INSERT INTO lookbooks (usuario_creador_id, titulo, descripcion, fotos, imagen_inspiracion, publico) VALUES (?, ?, ?, ?, ?, ?)";
    mysqli_execute_query($db, $sql, [$usuario['id'], $titulo, $descripcion, json_encode($fotos, JSON_UNESCAPED_SLASHES), $fotos[0], $publico]);
    $id = mysqli_insert_id($db);

    outputJson(["id" => $id, "mensaje" => "Lookbook creado"], 201);
}

// El dueño modifica su lookbook, el admin solo lo puede sacar de la galería
function patchLookbooks($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el lookbook, con la suspensión del autor y cuántas veces se compartió
    $sql = "SELECT l.*, u.suspendido AS autor_suspendido,
                   (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido
            FROM lookbooks l INNER JOIN usuarios u ON u.id = l.usuario_creador_id WHERE l.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $lookbook = mysqli_fetch_assoc($resultado);
    if (!$lookbook) {
        outputError(404, "El lookbook no existe.");
    }

    // Lo modifica el dueño, o el admin si otros lo pueden ver, porque eso es lo que modera
    $esDuenio = $lookbook['usuario_creador_id'] === $usuario['id'];
    $esAdmin = $usuario['rol'] === 'admin';
    $otrosLoPuedenVer = $lookbook['publico'] || $lookbook['veces_compartido'] > 0;

    if (!$esDuenio && $esAdmin && !$otrosLoPuedenVer) {
        outputError(404, "El lookbook no existe.");   // uno privado ajeno, ni el admin lo ve
    }
    if (!$esDuenio && !$esAdmin) {
        // Si lo puede ver le decimos que no puede editarlo, si no, que no existe
        $loPuedeVer = false;
        if (!$lookbook['autor_suspendido'] && $lookbook['publico']) {
            $loPuedeVer = true;
        }
        if (!$lookbook['autor_suspendido']) {
            $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
            if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id, $usuario['id']])) > 0) {
                $loPuedeVer = true;
            }
        }
        if ($loPuedeVer) {
            outputError(403, "Solo el autor puede modificar este lookbook.");
        }
        outputError(404, "El lookbook no existe.");
    }

    $datos = leerDatos();

    // El admin con un lookbook ajeno solo puede mandar publico en false
    if (!$esDuenio && $esAdmin) {
        if ($datos !== ['publico' => false]) {
            outputError(403, "Los lookbooks de otros usuarios no se editan: solo se pueden ocultar de la galería o eliminar.");
        }
        if (!$lookbook['publico']) {
            outputError(409, "Ese lookbook ya no está en la galería.");
        }
    }

    $cambios = [];
    $valores = [];

    // Título
    if (isset($datos['titulo'])) {
        $titulo = trim((string)$datos['titulo']);
        if ($titulo === '' || mb_strlen($titulo) > 100) {
            outputError(400, "El título es obligatorio (máximo 100 caracteres).");
        }
        $cambios[] = "titulo = ?";
        $valores[] = $titulo;
    }

    // Descripción, vacía la borra
    if (array_key_exists('descripcion', $datos)) {
        $descripcion = trim((string)$datos['descripcion']);
        if (mb_strlen($descripcion) > 500) {
            outputError(400, "La descripción admite hasta 500 caracteres.");
        }
        if ($descripcion === '') {
            $descripcion = null;
        }
        $cambios[] = "descripcion = ?";
        $valores[] = $descripcion;
    }

    // Fotos, igual que al crear, y la primera pasa a ser la portada
    if (isset($datos['fotos'])) {
        $fotos = $datos['fotos'];
        if (!is_array($fotos) || count($fotos) === 0) {
            outputError(400, "El lookbook necesita al menos una foto.");
        }
        if (count($fotos) > LOOKBOOK_MAX_FOTOS) {
            outputError(400, "Un lookbook admite hasta " . LOOKBOOK_MAX_FOTOS . " fotos.");
        }
        foreach ($fotos as $ruta) {
            if (!is_string($ruta) || str_contains($ruta, '..')) {
                outputError(400, "Una de las fotos tiene una ruta no permitida.");
            }
            if (!preg_match(FOTO_SUBIDA, $ruta) && !preg_match(FOTO_DEL_CATALOGO, $ruta)) {
                outputError(400, "Una de las fotos tiene una ruta no permitida.");
            }
        }
        $fotos = array_values(array_unique($fotos));
        $cambios[] = "fotos = ?";
        $valores[] = json_encode($fotos, JSON_UNESCAPED_SLASHES);
        $cambios[] = "imagen_inspiracion = ?";
        $valores[] = $fotos[0];
    }

    // Público o privado
    if (isset($datos['publico'])) {
        $cambios[] = "publico = ?";
        $valores[] = $datos['publico'] ? 1 : 0;
    }

    // Guardar
    if (count($cambios) > 0) {
        $valores[] = $id;
        $sql = "UPDATE lookbooks SET " . implode(', ', $cambios) . " WHERE id = ?";
        mysqli_execute_query($db, $sql, $valores);
    }

    // Si cambiaron las fotos, borra del servidor las que se sacaron y nadie más usa
    if (isset($datos['fotos'])) {
        borrarFotosSinUso(json_decode($lookbook['fotos'] ?? '[]', true));
    }

    outputJson(['id' => $id, 'mensaje' => 'Lookbook actualizado']);
}

// Borra un lookbook y sus fotos, lo puede hacer el dueño o el admin si otros lo pueden ver
function deleteLookbooks($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el lookbook, igual que en patchLookbooks
    $sql = "SELECT l.*, u.suspendido AS autor_suspendido,
                   (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido
            FROM lookbooks l INNER JOIN usuarios u ON u.id = l.usuario_creador_id WHERE l.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $lookbook = mysqli_fetch_assoc($resultado);
    if (!$lookbook) {
        outputError(404, "El lookbook no existe.");
    }

    // Lo borra el dueño, o el admin si otros lo pueden ver
    $esDuenio = $lookbook['usuario_creador_id'] === $usuario['id'];
    $esAdmin = $usuario['rol'] === 'admin';
    $otrosLoPuedenVer = $lookbook['publico'] || $lookbook['veces_compartido'] > 0;

    if (!$esDuenio && $esAdmin && !$otrosLoPuedenVer) {
        outputError(404, "El lookbook no existe.");
    }
    if (!$esDuenio && !$esAdmin) {
        $loPuedeVer = false;
        if (!$lookbook['autor_suspendido'] && $lookbook['publico']) {
            $loPuedeVer = true;
        }
        if (!$lookbook['autor_suspendido']) {
            $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
            if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id, $usuario['id']])) > 0) {
                $loPuedeVer = true;
            }
        }
        if ($loPuedeVer) {
            outputError(403, "Solo el autor puede modificar este lookbook.");
        }
        outputError(404, "El lookbook no existe.");
    }

    // Borrar, los compartidos se borran solos por el ON DELETE CASCADE, después las fotos que ya nadie usa
    $sql = "DELETE FROM lookbooks WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);
    borrarFotosSinUso(json_decode($lookbook['fotos'] ?? '[]', true));

    outputJson(["mensaje" => "Lookbook eliminado"]);
}


// ==================== Compartir lookbooks ====================

// Busca usuarios para compartir, por parte del nombre o por email exacto, y no devuelve emails
// Así no se pueden ir probando letras para sacar los emails de todos
function getDirectorio()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    $busqueda = trim((string)($_GET['q'] ?? ''));
    if (mb_strlen($busqueda) < 2) {
        outputJson([]);
    }

    if (filter_var($busqueda, FILTER_VALIDATE_EMAIL)) {
        // Un email completo, se busca exacto
        $sql = "SELECT id, nombre_completo, foto_perfil FROM usuarios
                WHERE email = ? AND id != ? AND suspendido = 0 ORDER BY nombre_completo LIMIT 8";
        $resultado = mysqli_execute_query($db, $sql, [$busqueda, $usuario['id']]);
    } else {
        // Parte del nombre, addcslashes hace que un % o _ escrito por el usuario se busque como texto y no como comodín
        $patron = '%' . addcslashes($busqueda, '%_\\') . '%';
        $sql = "SELECT id, nombre_completo, foto_perfil FROM usuarios
                WHERE nombre_completo LIKE ? AND id != ? AND suspendido = 0 ORDER BY nombre_completo LIMIT 8";
        $resultado = mysqli_execute_query($db, $sql, [$patron, $usuario['id']]);
    }

    outputJson(mysqli_fetch_all($resultado, MYSQLI_ASSOC));
}

// Devuelve con quién está compartido un lookbook, lo ve el dueño o el admin si otros lo pueden ver
function getCompartidos()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id del lookbook, viene en la URL como ?lookbook_id=5
    $lookbookId = $_GET['lookbook_id'] ?? '';
    if (!ctype_digit((string)$lookbookId) || (int)$lookbookId === 0) {
        outputError(400, "ID inválido.");
    }
    $lookbookId = (int)$lookbookId;

    // Buscar el lookbook
    $sql = "SELECT l.*, u.suspendido AS autor_suspendido,
                   (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido
            FROM lookbooks l INNER JOIN usuarios u ON u.id = l.usuario_creador_id WHERE l.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$lookbookId]);
    $lookbook = mysqli_fetch_assoc($resultado);
    if (!$lookbook) {
        outputError(404, "El lookbook no existe.");
    }

    // Lo ve el dueño, o el admin si otros lo pueden ver
    $esDuenio = $lookbook['usuario_creador_id'] === $usuario['id'];
    $esAdmin = $usuario['rol'] === 'admin';
    $otrosLoPuedenVer = $lookbook['publico'] || $lookbook['veces_compartido'] > 0;

    if (!$esDuenio && $esAdmin && !$otrosLoPuedenVer) {
        outputError(404, "El lookbook no existe.");
    }
    if (!$esDuenio && !$esAdmin) {
        $loPuedeVer = false;
        if (!$lookbook['autor_suspendido'] && $lookbook['publico']) {
            $loPuedeVer = true;
        }
        if (!$lookbook['autor_suspendido']) {
            $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
            if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$lookbookId, $usuario['id']])) > 0) {
                $loPuedeVer = true;
            }
        }
        if ($loPuedeVer) {
            outputError(403, "Solo el autor puede modificar este lookbook.");
        }
        outputError(404, "El lookbook no existe.");
    }

    // Las personas con las que está compartido
    $sql = "SELECT lc.id, lc.usuario_receptor_id, u.nombre_completo, u.foto_perfil, lc.fecha_compartido
            FROM lookbooks_compartidos lc
            INNER JOIN usuarios u ON u.id = lc.usuario_receptor_id
            WHERE lc.lookbook_id = ?
            ORDER BY lc.fecha_compartido DESC";
    $resultado = mysqli_execute_query($db, $sql, [$lookbookId]);

    outputJson(mysqli_fetch_all($resultado, MYSQLI_ASSOC));
}

// El dueño comparte su lookbook con otro usuario
function postCompartidos()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Validar id del lookbook
    $lookbookId = $datos['lookbook_id'] ?? '';
    if (!ctype_digit((string)$lookbookId) || (int)$lookbookId === 0) {
        outputError(400, "ID inválido.");
    }
    $lookbookId = (int)$lookbookId;
    $receptorId = (int)($datos['usuario_receptor_id'] ?? 0);

    // Buscar el lookbook
    $sql = "SELECT l.*, u.suspendido AS autor_suspendido,
                   (SELECT COUNT(*) FROM lookbooks_compartidos c WHERE c.lookbook_id = l.id) AS veces_compartido
            FROM lookbooks l INNER JOIN usuarios u ON u.id = l.usuario_creador_id WHERE l.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$lookbookId]);
    $lookbook = mysqli_fetch_assoc($resultado);
    if (!$lookbook) {
        outputError(404, "El lookbook no existe.");
    }

    // Solo comparte el dueño, a los demás que lo pueden ver se les dice que no, al resto que no existe
    if ($lookbook['usuario_creador_id'] !== $usuario['id']) {
        $loPuedeVer = false;
        if ($usuario['rol'] === 'admin') {
            $loPuedeVer = $lookbook['publico'] || $lookbook['veces_compartido'] > 0;
        } elseif (!$lookbook['autor_suspendido']) {
            if ($lookbook['publico']) {
                $loPuedeVer = true;
            }
            $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
            if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$lookbookId, $usuario['id']])) > 0) {
                $loPuedeVer = true;
            }
        }
        if ($loPuedeVer) {
            outputError(403, "Solo el autor puede compartir su lookbook.");
        }
        outputError(404, "El lookbook no existe.");
    }

    // Validar a quién se lo comparte
    if ($receptorId === $usuario['id']) {
        outputError(400, "No podés compartir un lookbook con vos mismo.");
    }
    $sql = "SELECT id FROM usuarios WHERE id = ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$receptorId])) === 0) {
        outputError(404, "El usuario no existe.");
    }
    $sql = "SELECT id FROM lookbooks_compartidos WHERE lookbook_id = ? AND usuario_receptor_id = ?";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$lookbookId, $receptorId])) > 0) {
        outputError(409, "Ya compartiste este lookbook con esa persona.");
    }

    // Insertar
    $sql = "INSERT INTO lookbooks_compartidos (lookbook_id, usuario_emisor_id, usuario_receptor_id) VALUES (?, ?, ?)";
    mysqli_execute_query($db, $sql, [$lookbookId, $usuario['id'], $receptorId]);
    $id = mysqli_insert_id($db);

    outputJson(["id" => $id, "mensaje" => "Lookbook compartido"], 201);
}

// Deja de compartir, lo puede hacer el autor, el que lo recibió o el admin
function deleteCompartidos($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el compartido, con el autor del lookbook
    $sql = "SELECT lc.usuario_receptor_id, l.usuario_creador_id
            FROM lookbooks_compartidos lc INNER JOIN lookbooks l ON l.id = lc.lookbook_id
            WHERE lc.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $compartido = mysqli_fetch_assoc($resultado);
    if (!$compartido) {
        outputError(404, "Registro no encontrado.");
    }

    // Ver si puede quitarlo
    $esAutor = $usuario['id'] === $compartido['usuario_creador_id'];
    $loRecibio = $usuario['id'] === $compartido['usuario_receptor_id'];
    $esAdmin = $usuario['rol'] === 'admin';
    if (!$esAutor && !$loRecibio && !$esAdmin) {
        outputError(403, "Acceso denegado.");
    }

    // Borrar
    $sql = "DELETE FROM lookbooks_compartidos WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);

    outputJson(["mensaje" => "Se dejó de compartir el lookbook"]);
}


// ==================== Pedidos ====================
// El carrito manda las prendas como 'idStock####idStock', un id repetido es más de una unidad
// Cada pedido guarda el nombre y el precio del momento, así un cambio de precio después no lo afecta
// Estados, pendiente, en proceso, listo, enviado, entregado o cancelado

// Cada uno ve sus pedidos, el admin ve todos con ?vista=todos o pidiendo uno por id
// Cada pedido va con sus prendas, un resumen en texto y lo que el cliente puede hacer con él
function getPedidos($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // El admin ve todos, el cliente solo los suyos
    $verTodos = false;
    if ($usuario['rol'] === 'admin' && ($id !== null || ($_GET['vista'] ?? '') === 'todos')) {
        $verTodos = true;
    }

    $whereSql = "WHERE pe.usuario_id = ?";
    $valores = [$usuario['id']];
    if ($verTodos) {
        $whereSql = "WHERE 1";
        $valores = [];
    }
    if ($id !== null) {
        if (!ctype_digit((string)$id) || (int)$id === 0) {
            outputError(400, "ID inválido.");
        }
        $whereSql .= " AND pe.id = ?";
        $valores[] = (int)$id;
    }

    // Consultar pedidos, con el nombre y el email del cliente para el panel
    $sql = "SELECT pe.*, u.nombre_completo AS cliente_nombre, u.email AS cliente_email
            FROM pedidos pe INNER JOIN usuarios u ON u.id = pe.usuario_id
            $whereSql
            ORDER BY pe.fecha_pedido DESC, pe.id DESC";
    $resultado = mysqli_execute_query($db, $sql, $valores);

    // Formatear cada pedido
    $pedidos = [];
    while ($pedido = mysqli_fetch_assoc($resultado)) {
        $pedido['total'] = (float)$pedido['total'];
        if ($pedido['envio_costo'] !== null) {
            $pedido['envio_costo'] = (float)$pedido['envio_costo'];
        }

        // Sus prendas, con el stock que queda y la foto de portada del producto
        $sqlItems = "SELECT pi.stock_id, pi.producto_id, pi.nombre, pi.talle, pi.cantidad, pi.precio_unitario, ps.stock AS stock_disponible,
                            CONCAT_WS('/', 'assets/images/productos', p.categoria, p.modelo, NULLIF(p.detalle, ''), p.imagen_portada) AS imagen
                     FROM pedidos_items pi
                     INNER JOIN productos_stock ps ON ps.id = pi.stock_id
                     INNER JOIN productos p ON p.id = pi.producto_id
                     WHERE pi.pedido_id = ?
                     ORDER BY pi.stock_id";
        $resultadoItems = mysqli_execute_query($db, $sqlItems, [$pedido['id']]);

        // Un resumen en texto, como 'Camisa Lisa Blanca (M) x2 + Borcego Hudson (43)'
        $items = [];
        $resumen = [];
        while ($item = mysqli_fetch_assoc($resultadoItems)) {
            $item['precio_unitario'] = (float)$item['precio_unitario'];
            $items[] = $item;

            $texto = $item['nombre'] . " (" . $item['talle'] . ")";
            if ($item['cantidad'] > 1) {
                $texto .= " x" . $item['cantidad'];
            }
            $resumen[] = $texto;
        }
        $pedido['items'] = $items;
        $pedido['detalles'] = implode(' + ', $resumen);

        // Qué puede hacer el cliente, Angular usa esto para mostrar los botones
        $esPendiente = $pedido['estado'] === 'pendiente';
        $esTransferencia = $pedido['metodo_pago'] === 'transferencia';
        $pedido['permisos'] = [
            'cancelar' => $pedido['estado'] === 'pendiente' || $pedido['estado'] === 'en proceso',
            'pagar' => $esPendiente && !$esTransferencia,
            'subir_comprobante' => $esPendiente && $esTransferencia && empty($pedido['comprobante'])
        ];

        // El comprobante no viaja en la lista, se pide aparte a /comprobantes
        $pedido['tiene_comprobante'] = !empty($pedido['comprobante']);
        unset($pedido['comprobante']);

        // Si tiene que transferir, los datos de la cuenta
        if ($pedido['permisos']['subir_comprobante']) {
            $pedido['datos_transferencia'] = [
                'titular' => TRANSFERENCIA_TITULAR,
                'cuit' => TRANSFERENCIA_CUIT,
                'banco' => TRANSFERENCIA_BANCO,
                'alias' => TRANSFERENCIA_ALIAS,
                'cbu' => TRANSFERENCIA_CBU
            ];
        }

        $pedidos[] = $pedido;
    }

    // Respuesta
    if ($id === null) {
        outputJson($pedidos);
    }
    if (count($pedidos) === 0) {
        outputError(404, "Pedido no encontrado.");
    }
    outputJson($pedidos[0]);
}

// Crea el pedido y calcula el total con los precios de la base, nunca con lo que manda el navegador
function postPedidos()
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();
    $datos = leerDatos();

    // Contar unidades, '9####9####14' queda [9 => 2, 14 => 1], o sea id de talle y unidades
    $cantidades = [];
    $partes = explode('####', (string)($datos['detalles'] ?? ''));
    foreach ($partes as $texto) {
        $stockId = (int)$texto;
        if ($stockId > 0) {
            if (!isset($cantidades[$stockId])) {
                $cantidades[$stockId] = 0;
            }
            $cantidades[$stockId] = $cantidades[$stockId] + 1;
        }
    }
    if (count($cantidades) === 0) {
        outputError(400, "El pedido no tiene productos. Formato: idStock####idStock");
    }
    if (array_sum($cantidades) > 50) {
        outputError(400, "Un pedido admite hasta 50 unidades.");
    }

    // Datos de entrega, vacíos quedan en null
    $metodoEntrega = trim((string)($datos['metodo_entrega'] ?? ''));
    $nombreDestinatario = trim((string)($datos['nombre_destinatario'] ?? ''));
    $telefono = trim((string)($datos['telefono_contacto'] ?? ''));
    $direccion = trim((string)($datos['direccion'] ?? ''));
    $ciudad = trim((string)($datos['ciudad'] ?? ''));
    $provincia = trim((string)($datos['provincia'] ?? ''));
    $codigoPostal = trim((string)($datos['codigo_postal'] ?? ''));
    $notas = trim((string)($datos['notas_entrega'] ?? ''));

    // Largos máximos, los de las columnas de la base
    if (mb_strlen($nombreDestinatario) > 100) outputError(400, "'nombre_destinatario' admite hasta 100 caracteres.");
    if (mb_strlen($telefono) > 30) outputError(400, "'telefono_contacto' admite hasta 30 caracteres.");
    if (mb_strlen($direccion) > 150) outputError(400, "'direccion' admite hasta 150 caracteres.");
    if (mb_strlen($ciudad) > 80) outputError(400, "'ciudad' admite hasta 80 caracteres.");
    if (mb_strlen($provincia) > 80) outputError(400, "'provincia' admite hasta 80 caracteres.");
    if (mb_strlen($codigoPostal) > 12) outputError(400, "'codigo_postal' admite hasta 12 caracteres.");
    if (mb_strlen($notas) > 255) outputError(400, "'notas_entrega' admite hasta 255 caracteres.");

    // Validar entrega
    if ($metodoEntrega !== 'envio' && $metodoEntrega !== 'retiro') {
        outputError(400, "Elegí envío a domicilio o retiro en el showroom.");
    }
    if (mb_strlen($nombreDestinatario) < 2) {
        outputError(400, "Indicá el nombre de quien recibe el pedido.");
    }
    if (strlen(preg_replace('/\D/', '', $telefono)) < 8) {
        outputError(400, "Indicá un teléfono de contacto válido.");
    }

    // Si retira en el local no se guarda dirección, si es envío se exige
    if ($metodoEntrega === 'retiro') {
        $direccion = '';
        $ciudad = '';
        $provincia = '';
        $codigoPostal = '';
    } else {
        if (mb_strlen($direccion) < 4 || mb_strlen($ciudad) < 2 || mb_strlen($provincia) < 2) {
            outputError(400, "Para el envío completá dirección, ciudad y provincia.");
        }
        if (!preg_match('/^[A-Za-z0-9 ]{4,10}$/', $codigoPostal)) {
            outputError(400, "El código postal no es válido.");
        }
    }

    // Forma de pago
    $metodoPago = $datos['metodo_pago'] ?? '';
    if ($metodoPago !== 'mercadopago' && $metodoPago !== 'transferencia') {
        outputError(400, "Elegí cómo vas a pagar: Mercado Pago o transferencia.");
    }

    // Todo el pedido va en una transacción, si una prenda no tiene stock se deshace todo
    // FOR UPDATE bloquea la fila del talle hasta el commit, así dos personas no compran la última unidad a la vez
    mysqli_begin_transaction($db);
    $items = [];
    $total = 0;

    foreach ($cantidades as $stockId => $cantidad) {
        // Buscar el talle con su producto
        $sql = "SELECT ps.stock, ps.talle, p.id, p.nombre, p.precio, p.descuento
                FROM productos_stock ps INNER JOIN productos p ON p.id = ps.producto_id
                WHERE ps.id = ? FOR UPDATE";
        $resultado = mysqli_execute_query($db, $sql, [$stockId]);
        $prenda = mysqli_fetch_assoc($resultado);

        if (!$prenda) {
            mysqli_rollback($db);
            outputError(404, "Uno de los productos ya no existe.");
        }

        // Ver si alcanza el stock
        if ($prenda['stock'] < $cantidad) {
            mysqli_rollback($db);
            $nombre = $prenda['nombre'];
            if ($prenda['talle'] !== 'Único') {
                $nombre .= " talle " . $prenda['talle'];
            }
            if ($prenda['stock'] > 0) {
                outputError(409, "Solo quedan " . $prenda['stock'] . " de $nombre.");
            }
            outputError(409, "$nombre se quedó sin stock.");
        }

        // Descontar el stock
        $sql = "UPDATE productos_stock SET stock = stock - ? WHERE id = ?";
        mysqli_execute_query($db, $sql, [$cantidad, $stockId]);

        // Precio con descuento, la misma cuenta que hace Angular, porcentaje '15%' o monto fijo '-10000'
        $precio = (float)$prenda['precio'];
        $descuento = (string)$prenda['descuento'];
        if (str_ends_with($descuento, '%')) {
            $porcentaje = abs((float)$descuento);   // de '15%' queda 15
            $precio = round($precio * (1 - $porcentaje / 100), 2);
        } elseif (is_numeric($descuento)) {
            $precio = $precio - abs((float)$descuento);
            if ($precio < 0) {
                $precio = 0;
            }
        }

        $total = $total + $precio * $cantidad;
        $items[] = [
            'stock_id' => $stockId,
            'producto_id' => $prenda['id'],
            'nombre' => $prenda['nombre'],
            'talle' => $prenda['talle'],
            'cantidad' => $cantidad,
            'precio' => $precio
        ];
    }

    // Envío
    $envio = 0;
    if ($metodoEntrega === 'envio') {
        $envio = (float)ENVIO_COSTO;
    }
    $total = round($total + $envio, 2);

    // Lo vacío se guarda como NULL, y un retiro no tiene costo de envío
    if ($direccion === '') $direccion = null;
    if ($ciudad === '') $ciudad = null;
    if ($provincia === '') $provincia = null;
    if ($codigoPostal === '') $codigoPostal = null;
    if ($notas === '') $notas = null;
    $envioCosto = null;
    if ($envio > 0) $envioCosto = $envio;

    // Insertar el pedido
    $sql = "INSERT INTO pedidos (usuario_id, total, metodo_entrega, nombre_destinatario, telefono_contacto, direccion, ciudad, provincia,
                                 codigo_postal, notas_entrega, envio_costo, metodo_pago)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    mysqli_execute_query($db, $sql, [
        $usuario['id'],
        $total,
        $metodoEntrega,
        $nombreDestinatario,
        $telefono,
        $direccion,
        $ciudad,
        $provincia,
        $codigoPostal,
        $notas,
        $envioCosto,
        $metodoPago
    ]);
    $pedidoId = mysqli_insert_id($db);

    // Las prendas del pedido
    foreach ($items as $item) {
        $sql = "INSERT INTO pedidos_items (pedido_id, stock_id, producto_id, nombre, talle, cantidad, precio_unitario) VALUES (?, ?, ?, ?, ?, ?, ?)";
        mysqli_execute_query($db, $sql, [$pedidoId, $item['stock_id'], $item['producto_id'], $item['nombre'], $item['talle'], $item['cantidad'], $item['precio']]);
    }

    mysqli_commit($db);

    // Respuesta, si paga por transferencia van los datos de la cuenta
    $respuesta = [
        "id" => $pedidoId,
        "mensaje" => "Pedido registrado",
        "total_cobrado" => $total,
        "envio_costo" => $envio,
        "metodo_pago" => $metodoPago
    ];
    if ($metodoPago === 'transferencia') {
        $respuesta['datos_transferencia'] = [
            'titular' => TRANSFERENCIA_TITULAR,
            'cuit' => TRANSFERENCIA_CUIT,
            'banco' => TRANSFERENCIA_BANCO,
            'alias' => TRANSFERENCIA_ALIAS,
            'cbu' => TRANSFERENCIA_CBU
        ];
    }
    outputJson($respuesta, 201);
}

// El admin cambia el estado, el cliente solo puede cancelar mientras no esté listo, y cancelar devuelve el stock
function patchPedidos($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido y ver que sea suyo, el admin pasa siempre
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Registro no encontrado.");
    }
    if ($usuario['rol'] !== 'admin' && $pedido['usuario_id'] !== $usuario['id']) {
        outputError(403, "Este registro no te pertenece.");
    }

    // Validar el estado nuevo
    $datos = leerDatos();
    $estado = $datos['estado'] ?? '';
    $estadosValidos = ['pendiente', 'en proceso', 'listo', 'enviado', 'entregado', 'cancelado'];
    if (!in_array($estado, $estadosValidos, true)) {
        outputError(400, "Estado inválido.");
    }

    // El cliente solo cancela, y solo si todavía no está listo
    if ($usuario['rol'] === 'cliente') {
        if ($estado !== 'cancelado') {
            outputError(403, "Como cliente solo podés cancelar el pedido.");
        }
        if ($pedido['estado'] !== 'pendiente' && $pedido['estado'] !== 'en proceso') {
            outputError(403, "Este pedido ya está listo o en camino y no se puede cancelar desde la web. Escribinos y lo resolvemos.");
        }
    }

    // Un cancelado no se reactiva, porque su stock ya pudo haberse vendido
    if ($pedido['estado'] === 'cancelado' && $estado !== 'cancelado') {
        outputError(409, "Un pedido cancelado no se puede reactivar.");
    }

    // Guardar, si el estado cambió
    if ($estado !== $pedido['estado']) {
        if ($estado === 'cancelado') {
            // Devolver al stock las unidades del pedido
            $sql = "UPDATE productos_stock ps INNER JOIN pedidos_items pi ON pi.stock_id = ps.id
                    SET ps.stock = ps.stock + pi.cantidad
                    WHERE pi.pedido_id = ?";
            mysqli_execute_query($db, $sql, [$id]);

            // Si ya estaba pago, deja una nota para que el admin devuelva el dinero
            if ($pedido['estado'] !== 'pendiente') {
                $sql = "UPDATE pedidos SET estado = ?, observacion_pago = ? WHERE id = ?";
                mysqli_execute_query($db, $sql, [$estado, "Cancelado después de pagar: hay que devolver el dinero.", $id]);
            } else {
                $sql = "UPDATE pedidos SET estado = ? WHERE id = ?";
                mysqli_execute_query($db, $sql, [$estado, $id]);
            }
        } else {
            $sql = "UPDATE pedidos SET estado = ? WHERE id = ?";
            mysqli_execute_query($db, $sql, [$estado, $id]);
        }
    }

    outputJson(['id' => $id, 'mensaje' => 'Pedido actualizado', 'estado' => $estado]);
}

// El admin borra un pedido solo si está pendiente o cancelado
function deletePedidos($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Pedido no encontrado.");
    }
    if ($pedido['estado'] !== 'pendiente' && $pedido['estado'] !== 'cancelado') {
        outputError(403, "Este pedido ya avanzó y no puede eliminarse: cancelalo.");
    }

    // Un pendiente todavía tiene el stock reservado, se devuelve
    if ($pedido['estado'] === 'pendiente') {
        $sql = "UPDATE productos_stock ps INNER JOIN pedidos_items pi ON pi.stock_id = ps.id
                SET ps.stock = ps.stock + pi.cantidad
                WHERE pi.pedido_id = ?";
        mysqli_execute_query($db, $sql, [$id]);
    }

    // Borrar, sus prendas se borran solas por el ON DELETE CASCADE
    $sql = "DELETE FROM pedidos WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);

    outputJson(["mensaje" => "Pedido eliminado"]);
}


// ==================== Pagos con Mercado Pago ====================
// Se crea una orden en Mercado Pago, el cliente paga en su página y al volver se le pregunta a Mercado Pago cómo salió

// Le dice a Angular qué formas de pago hay, el costo del envío y los datos para transferir
function getPagos()
{
    outputJson([
        'mercadopago_disponible' => MP_ACCESS_TOKEN !== '',
        'envio_costo' => (float)ENVIO_COSTO,
        'datos_transferencia' => [
            'titular' => TRANSFERENCIA_TITULAR,
            'cuit' => TRANSFERENCIA_CUIT,
            'banco' => TRANSFERENCIA_BANCO,
            'alias' => TRANSFERENCIA_ALIAS,
            'cbu' => TRANSFERENCIA_CBU
        ]
    ]);
}

// Pide a Mercado Pago una orden por el total del pedido y devuelve el link para pagar
function postPagos($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido, con el email del cliente que pide Mercado Pago, y ver que sea suyo
    $sql = "SELECT pe.*, u.email FROM pedidos pe INNER JOIN usuarios u ON u.id = pe.usuario_id WHERE pe.id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Registro no encontrado.");
    }
    if ($usuario['rol'] !== 'admin' && $pedido['usuario_id'] !== $usuario['id']) {
        outputError(403, "Este registro no te pertenece.");
    }

    // Solo se paga un pedido pendiente que eligió Mercado Pago
    if ($pedido['estado'] !== 'pendiente' || $pedido['metodo_pago'] !== 'mercadopago') {
        outputError(409, "Este pedido no se puede pagar con Mercado Pago.");
    }
    if (MP_ACCESS_TOKEN === '') {
        outputError(503, "El pago con Mercado Pago no está configurado.");
    }

    // Crear la orden, external_reference es nuestro número de pedido, así al volver sabemos de qué pedido es
    $total = number_format($pedido['total'], 2, '.', '');   // Mercado Pago lo pide como texto, '119000.00'
    $vuelta = URL_FRONTEND . '/pago/resultado?pedido=' . $pedido['id'];
    $orden = [
        'type' => 'online',
        'processing_mode' => 'manual',
        'external_reference' => (string)$pedido['id'],
        'total_amount' => $total,
        'payer' => ['email' => $pedido['email']],
        'items' => [
            ['title' => NOMBRE_SITIO . " · Pedido #" . $pedido['id'], 'quantity' => 1, 'unit_price' => $total]
        ],
        'config' => [
            'online' => ['success_url' => $vuelta, 'failure_url' => $vuelta, 'pending_url' => $vuelta]
        ]
    ];
    $llamada = llamarMercadoPago('POST', '/v1/orders', $orden);
    $respuesta = $llamada['respuesta'];

    if (empty($respuesta['checkout_url'])) {
        outputError(502, "Mercado Pago no respondió. Probá de nuevo en un momento.");
    }
    outputJson(['url' => $respuesta['checkout_url'], 'orden_id' => $respuesta['id']], 201);
}

// Al volver de Mercado Pago, si la orden es de este pedido y se acreditó el total, lo pasa a preparación
function patchPagos($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido y ver que sea suyo
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Registro no encontrado.");
    }
    if ($usuario['rol'] !== 'admin' && $pedido['usuario_id'] !== $usuario['id']) {
        outputError(403, "Este registro no te pertenece.");
    }

    // Si no trajo un número de orden válido, no hay nada que consultar
    $datos = leerDatos();
    $ordenId = (string)($datos['order_id'] ?? '');
    if (!preg_match('/^ORD[0-9A-Z]{10,40}$/', $ordenId)) {
        outputJson(['estado_pago' => 'sin_pago', 'estado_pedido' => $pedido['estado']]);
    }

    // Preguntarle a Mercado Pago cómo salió, no se le cree a la URL de vuelta porque el usuario la puede inventar
    $llamada = llamarMercadoPago('GET', "/v1/orders/$ordenId");
    if ($llamada['codigo'] !== 200) {
        outputError(502, "No pudimos consultar el pago. Probá de nuevo en un momento.");
    }
    $orden = $llamada['respuesta'];
    if (($orden['external_reference'] ?? '') !== (string)$pedido['id']) {
        outputError(400, "Ese pago no corresponde a este pedido.");
    }

    // Si se acreditó el total, el pedido pasa a preparación
    $aprobado = $orden['status'] === 'processed' && $orden['status_detail'] === 'accredited';
    $pagoElTotal = abs($orden['total_amount'] - $pedido['total']) < 1;
    if ($aprobado && $pagoElTotal && $pedido['estado'] === 'pendiente') {
        $sql = "UPDATE pedidos SET estado = 'en proceso', mp_orden_id = ? WHERE id = ?";
        mysqli_execute_query($db, $sql, [$ordenId, $id]);
        $pedido['estado'] = 'en proceso';
    }

    // Traducir el estado de Mercado Pago a lo que entiende Angular
    $estadoPago = 'pending';
    if ($aprobado) {
        $estadoPago = 'approved';
    } elseif (in_array($orden['status'], ['failed', 'canceled', 'expired'], true)) {
        $estadoPago = 'rejected';
    }

    outputJson(['estado_pago' => $estadoPago, 'estado_pedido' => $pedido['estado']]);
}


// ==================== Comprobantes de transferencia ====================
// El cliente que paga por transferencia sube una captura, y el admin la compara con lo que llegó a la cuenta
// Los comprobantes quedan en /comprobantes, bloqueada al navegador por el .htaccess, y solo se ven pasando por acá

// El cliente sube el comprobante de la transferencia de su pedido
function postComprobantes($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido y ver que sea suyo
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Registro no encontrado.");
    }
    if ($usuario['rol'] !== 'admin' && $pedido['usuario_id'] !== $usuario['id']) {
        outputError(403, "Este registro no te pertenece.");
    }

    // Solo un pedido pendiente por transferencia que todavía no tenga comprobante
    if ($pedido['estado'] !== 'pendiente' || $pedido['metodo_pago'] !== 'transferencia' || !empty($pedido['comprobante'])) {
        outputError(409, "Este pedido no espera un comprobante.");
    }

    // Validar que sea una foto de verdad
    $extension = extensionDelArchivo($_FILES['comprobante'] ?? null);
    if ($extension === null) {
        outputError(400, "El comprobante tiene que ser una captura JPG, PNG o WEBP, de hasta 15 MB.");
    }

    // Guardar con un nombre al azar, como comp_7_a3f9c2b1d4e5f607.png
    $nombre = "comp_" . $id . "_" . bin2hex(random_bytes(8)) . ".$extension";
    if (!move_uploaded_file($_FILES['comprobante']['tmp_name'], __DIR__ . "/../comprobantes/$nombre")) {
        outputError(500, "No se pudo guardar el archivo.");
    }

    // Anotarlo en el pedido, y borrar el motivo de un rechazo anterior si había
    $sql = "UPDATE pedidos SET comprobante = ?, observacion_pago = NULL WHERE id = ?";
    mysqli_execute_query($db, $sql, [$nombre, $id]);

    outputJson(['mensaje' => 'Recibimos tu comprobante. Lo revisamos y te confirmamos el pago.'], 201);
}

// Muestra el comprobante, solo al dueño del pedido o al admin
function getComprobantes($id = null)
{
    $usuario = verificarRol(['cliente', 'admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido y ver que sea suyo
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido) {
        outputError(404, "Registro no encontrado.");
    }
    if ($usuario['rol'] !== 'admin' && $pedido['usuario_id'] !== $usuario['id']) {
        outputError(403, "Este registro no te pertenece.");
    }

    // basename deja solo el nombre del archivo, así no se puede salir de la carpeta
    $ruta = __DIR__ . '/../comprobantes/' . basename((string)$pedido['comprobante']);
    if (empty($pedido['comprobante']) || !is_file($ruta)) {
        outputError(404, "Este pedido no tiene comprobante.");
    }

    // Mandar la imagen tal cual, con su tipo
    $extension = pathinfo($ruta, PATHINFO_EXTENSION);
    $tipo = 'image/jpeg';
    if ($extension === 'png') {
        $tipo = 'image/png';
    }
    if ($extension === 'webp') {
        $tipo = 'image/webp';
    }
    header("Content-Type: $tipo");
    readfile($ruta);
    exit;
}

// El admin aprueba y el pedido pasa a preparación, o rechaza con un motivo que el cliente ve, y se borra el archivo
function patchComprobantes($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Buscar el pedido, tiene que estar pendiente y con comprobante
    $sql = "SELECT * FROM pedidos WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedido = mysqli_fetch_assoc($resultado);
    if (!$pedido || empty($pedido['comprobante']) || $pedido['estado'] !== 'pendiente') {
        outputError(409, "Este pedido no tiene un comprobante para revisar.");
    }

    $datos = leerDatos();
    $accion = $datos['accion'] ?? '';
    $motivo = trim((string)($datos['motivo'] ?? ''));

    // Aprobar
    if ($accion === 'aprobar') {
        $sql = "UPDATE pedidos SET estado = 'en proceso' WHERE id = ?";
        mysqli_execute_query($db, $sql, [$id]);
        outputJson(['mensaje' => "Pago aprobado: el pedido pasó a preparación."]);
    }

    // Rechazar, con el motivo
    if ($accion !== 'rechazar') {
        outputError(400, "La acción tiene que ser 'aprobar' o 'rechazar'.");
    }
    if (mb_strlen($motivo) < 5 || mb_strlen($motivo) > 255) {
        outputError(400, "Contale al cliente por qué se rechaza (entre 5 y 255 caracteres).");
    }

    $sql = "UPDATE pedidos SET comprobante = NULL, observacion_pago = ? WHERE id = ?";
    mysqli_execute_query($db, $sql, [$motivo, $id]);

    // Borrar el archivo, menos el comprobante de ejemplo de los datos de prueba
    if (str_starts_with($pedido['comprobante'], 'comp_')) {
        @unlink(__DIR__ . "/../comprobantes/" . $pedido['comprobante']);
    }

    outputJson(['mensaje' => "Comprobante rechazado: el cliente tiene que subir otro."]);
}


// ==================== Administración de usuarios ====================
// Todo esto es solo del admin, cada usuario edita lo suyo en Mi perfil

// Devuelve todos los usuarios, o uno solo con /usuarios/5, sin la contraseña
function getUsuarios($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Todos
    if ($id === null) {
        $sql = "SELECT id, nombre_completo, email, rol, foto_perfil, telefono, fecha_registro FROM usuarios ORDER BY id";
        $resultado = mysqli_execute_query($db, $sql);
        outputJson(mysqli_fetch_all($resultado, MYSQLI_ASSOC));
    }

    // Uno solo
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $sql = "SELECT id, nombre_completo, email, rol, foto_perfil, telefono, fecha_registro FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [(int)$id]);
    $usuario = mysqli_fetch_assoc($resultado);
    if (!$usuario) {
        outputError(404, "El usuario no existe.");
    }
    outputJson($usuario);
}

// El admin cambia nombre, teléfono, email, rol o suspensión de un usuario, la contraseña la cambia cada uno
function patchUsuarios($id = null)
{
    $admin = verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;

    // Traer el usuario como está ahora
    $sql = "SELECT * FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $actual = mysqli_fetch_assoc($resultado);
    if (!$actual) {
        outputError(404, "El usuario no existe.");
    }

    $datos = leerDatos();
    $cambios = [];
    $valores = [];

    // Nombre
    if (isset($datos['nombre_completo'])) {
        $nombre = trim((string)$datos['nombre_completo']);
        if (mb_strlen($nombre) < 2 || mb_strlen($nombre) > 100) {
            outputError(400, "El nombre debe tener entre 2 y 100 caracteres.");
        }
        $cambios[] = "nombre_completo = ?";
        $valores[] = $nombre;
    }

    // Teléfono, vacío lo borra
    if (array_key_exists('telefono', $datos)) {
        $telefono = trim((string)$datos['telefono']);
        if ($telefono === '') {
            $telefono = null;
        } else {
            $digitos = preg_replace('/\D/', '', $telefono);
            if (strlen($digitos) < 8 || strlen($telefono) > 30) {
                outputError(400, "El teléfono no es válido (mínimo 8 dígitos).");
            }
        }
        $cambios[] = "telefono = ?";
        $valores[] = $telefono;
    }

    // Email, que no lo use otra cuenta
    if (isset($datos['email'])) {
        $email = trim((string)$datos['email']);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            outputError(400, "El email no es válido.");
        }
        $sql = "SELECT id FROM usuarios WHERE email = ? AND id != ?";
        if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$email, $id])) > 0) {
            outputError(409, "Ese email ya lo usa otra cuenta.");
        }
        $cambios[] = "email = ?";
        $valores[] = $email;
    }

    // Rol, el admin no se lo puede sacar a sí mismo
    $rolFinal = $actual['rol'];
    if (isset($datos['rol'])) {
        if ($datos['rol'] !== 'cliente' && $datos['rol'] !== 'admin') {
            outputError(400, "Rol inválido.");
        }
        if ($id === $admin['id'] && $datos['rol'] !== 'admin') {
            outputError(400, "No podés quitarte el rol de administrador a vos mismo.");
        }
        $rolFinal = $datos['rol'];
        $cambios[] = "rol = ?";
        $valores[] = $datos['rol'];
    }

    // Suspensión, con un motivo que el usuario ve al intentar entrar
    if (isset($datos['suspendido'])) {
        $motivo = trim((string)($datos['motivo_suspension'] ?? ''));
        if ($datos['suspendido']) {
            if ($id === $admin['id']) {
                outputError(400, "No podés suspender tu propia cuenta.");
            }
            if ($rolFinal === 'admin') {
                outputError(400, "Para suspender a un administrador, primero quitale el rol.");
            }
            if (mb_strlen($motivo) < 5 || mb_strlen($motivo) > 255) {
                outputError(400, "Indicá el motivo de la suspensión (entre 5 y 255 caracteres): el usuario lo ve al intentar entrar.");
            }
            $cambios[] = "suspendido = ?";
            $valores[] = 1;
            $cambios[] = "motivo_suspension = ?";
            $valores[] = $motivo;
        } else {
            $cambios[] = "suspendido = ?";
            $valores[] = 0;
            $cambios[] = "motivo_suspension = ?";
            $valores[] = null;
        }
    }

    // Guardar
    if (count($cambios) > 0) {
        $valores[] = $id;
        $sql = "UPDATE usuarios SET " . implode(', ', $cambios) . " WHERE id = ?";
        mysqli_execute_query($db, $sql, $valores);
    }

    outputJson(['id' => $id, 'mensaje' => 'Usuario actualizado']);
}

// El admin borra una cuenta, menos la suya, y solo si no tiene pedidos
function deleteUsuarios($id = null)
{
    $admin = verificarRol(['admin']);
    $db = conectarBD();

    // Validar id
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;
    if ($id === $admin['id']) {
        outputError(400, "No podés eliminar tu propia cuenta desde acá.");
    }

    // Traer el usuario
    $sql = "SELECT foto_perfil FROM usuarios WHERE id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $usuario = mysqli_fetch_assoc($resultado);
    if (!$usuario) {
        outputError(404, "El usuario no existe.");
    }

    // Una cuenta con pedidos no se borra, son registros de venta
    $sql = "SELECT id FROM pedidos WHERE usuario_id = ? LIMIT 1";
    if (mysqli_num_rows(mysqli_execute_query($db, $sql, [$id])) > 0) {
        outputError(409, "La cuenta tiene pedidos y no puede eliminarse: son registros de venta. Se puede suspender.");
    }

    // Juntar sus fotos antes de borrar, después ya no habría de dónde sacarlas
    $fotos = [(string)$usuario['foto_perfil']];
    $sql = "SELECT fotos FROM lookbooks WHERE usuario_creador_id = ?";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    while ($lookbook = mysqli_fetch_assoc($resultado)) {
        $fotosDelLookbook = json_decode($lookbook['fotos'] ?? '[]', true);
        foreach ($fotosDelLookbook as $foto) {
            $fotos[] = $foto;
        }
    }

    // Borrar la cuenta, sus lookbooks y compartidos se borran solos por el ON DELETE CASCADE
    $sql = "DELETE FROM usuarios WHERE id = ?";
    mysqli_execute_query($db, $sql, [$id]);
    borrarFotosSinUso($fotos);

    outputJson(["mensaje" => "Usuario eliminado"]);
}

// Lista los usuarios con cuántos pedidos hicieron, cuánto gastaron y cuántos lookbooks visibles tienen
// Con /clientes/5 trae además el historial de pedidos y de lookbooks de ese usuario
function getClientes($id = null)
{
    verificarRol(['admin']);
    $db = conectarBD();

    // Cada columna extra es una subconsulta que cuenta o suma sobre ese usuario
    // Lo gastado cuenta solo pedidos pagos, ni pendientes ni cancelados
    // Un lookbook cuenta si otros lo pueden ver, público o compartido
    $sql = "SELECT u.id, u.nombre_completo, u.email, u.rol, u.foto_perfil, u.telefono, u.suspendido, u.motivo_suspension, u.fecha_registro,
                   (SELECT COUNT(*) FROM pedidos pe WHERE pe.usuario_id = u.id) AS pedidos,
                   (SELECT COALESCE(SUM(pe.total), 0) FROM pedidos pe WHERE pe.usuario_id = u.id AND pe.estado NOT IN ('pendiente', 'cancelado')) AS total_gastado,
                   (SELECT MAX(pe.fecha_pedido) FROM pedidos pe WHERE pe.usuario_id = u.id) AS ultimo_pedido,
                   (SELECT COUNT(*) FROM lookbooks l WHERE l.usuario_creador_id = u.id
                      AND (l.publico = 1 OR EXISTS (SELECT 1 FROM lookbooks_compartidos lc WHERE lc.lookbook_id = l.id))) AS lookbooks_visibles
            FROM usuarios u";

    // Todos
    if ($id === null) {
        $resultado = mysqli_execute_query($db, "$sql ORDER BY u.fecha_registro DESC, u.id DESC");
        $clientes = [];
        while ($cliente = mysqli_fetch_assoc($resultado)) {
            $cliente['total_gastado'] = (float)$cliente['total_gastado'];
            $cliente['suspendido'] = (bool)$cliente['suspendido'];
            $clientes[] = $cliente;
        }
        outputJson($clientes);
    }

    // Uno solo
    if (!ctype_digit((string)$id) || (int)$id === 0) {
        outputError(400, "ID inválido.");
    }
    $id = (int)$id;
    $resultado = mysqli_execute_query($db, "$sql WHERE u.id = ?", [$id]);
    $cliente = mysqli_fetch_assoc($resultado);
    if (!$cliente) {
        outputError(404, "El usuario no existe.");
    }
    $cliente['total_gastado'] = (float)$cliente['total_gastado'];
    $cliente['suspendido'] = (bool)$cliente['suspendido'];

    // Su historial de pedidos, formateado igual que en getPedidos
    $sql = "SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY fecha_pedido DESC, id DESC";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $pedidos = [];
    while ($pedido = mysqli_fetch_assoc($resultado)) {
        $pedido['total'] = (float)$pedido['total'];
        if ($pedido['envio_costo'] !== null) {
            $pedido['envio_costo'] = (float)$pedido['envio_costo'];
        }

        $sqlItems = "SELECT pi.stock_id, pi.producto_id, pi.nombre, pi.talle, pi.cantidad, pi.precio_unitario, ps.stock AS stock_disponible,
                            CONCAT_WS('/', 'assets/images/productos', p.categoria, p.modelo, NULLIF(p.detalle, ''), p.imagen_portada) AS imagen
                     FROM pedidos_items pi
                     INNER JOIN productos_stock ps ON ps.id = pi.stock_id
                     INNER JOIN productos p ON p.id = pi.producto_id
                     WHERE pi.pedido_id = ?
                     ORDER BY pi.stock_id";
        $resultadoItems = mysqli_execute_query($db, $sqlItems, [$pedido['id']]);

        $items = [];
        $resumen = [];
        while ($item = mysqli_fetch_assoc($resultadoItems)) {
            $item['precio_unitario'] = (float)$item['precio_unitario'];
            $items[] = $item;

            $texto = $item['nombre'] . " (" . $item['talle'] . ")";
            if ($item['cantidad'] > 1) {
                $texto .= " x" . $item['cantidad'];
            }
            $resumen[] = $texto;
        }
        $pedido['items'] = $items;
        $pedido['detalles'] = implode(' + ', $resumen);

        $esPendiente = $pedido['estado'] === 'pendiente';
        $esTransferencia = $pedido['metodo_pago'] === 'transferencia';
        $pedido['permisos'] = [
            'cancelar' => $pedido['estado'] === 'pendiente' || $pedido['estado'] === 'en proceso',
            'pagar' => $esPendiente && !$esTransferencia,
            'subir_comprobante' => $esPendiente && $esTransferencia && empty($pedido['comprobante'])
        ];

        $pedido['tiene_comprobante'] = !empty($pedido['comprobante']);
        unset($pedido['comprobante']);

        if ($pedido['permisos']['subir_comprobante']) {
            $pedido['datos_transferencia'] = [
                'titular' => TRANSFERENCIA_TITULAR,
                'cuit' => TRANSFERENCIA_CUIT,
                'banco' => TRANSFERENCIA_BANCO,
                'alias' => TRANSFERENCIA_ALIAS,
                'cbu' => TRANSFERENCIA_CBU
            ];
        }

        $pedidos[] = $pedido;
    }
    $cliente['historial_pedidos'] = $pedidos;

    // Sus lookbooks que otros pueden ver, los privados no los ve ni el admin
    $sql = "SELECT l.id, l.titulo, l.imagen_inspiracion, l.publico, l.fecha_actualizacion,
                   (SELECT COUNT(*) FROM lookbooks_compartidos lc WHERE lc.lookbook_id = l.id) AS veces_compartido
            FROM lookbooks l
            WHERE l.usuario_creador_id = ?
              AND (l.publico = 1 OR EXISTS (SELECT 1 FROM lookbooks_compartidos lc WHERE lc.lookbook_id = l.id))
            ORDER BY l.fecha_actualizacion DESC, l.id DESC";
    $resultado = mysqli_execute_query($db, $sql, [$id]);
    $lookbooks = [];
    while ($lookbook = mysqli_fetch_assoc($resultado)) {
        $lookbook['publico'] = (bool)$lookbook['publico'];
        $lookbooks[] = $lookbook;
    }
    $cliente['historial_lookbooks'] = $lookbooks;

    outputJson($cliente);
}

<?php
declare(strict_types=1);

// Endpoint de share para reflexiones (Opción A): entrega OG tags para crawlers
// y redirige a usuarios normales a la SPA.

function h(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function absolute_url(string $value): string
{
    $value = trim($value);
    if ($value === '') {
        return '';
    }
    if (preg_match('/^https?:\/\//i', $value)) {
        return $value;
    }
    return 'https://aamorelos.org/' . ltrim($value, '/');
}

function plain_text(string $html, int $max = 200): string
{
    $text = html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = preg_replace('/<br\s*\/?>/i', "\n", $text);
    $text = preg_replace('/<\/(p|div|li|h1|h2|h3|h4|h5|h6|blockquote)>/i', "\n", $text);
    $text = strip_tags($text);
    $text = preg_replace('/\s+/u', ' ', $text ?? '') ?? '';
    $text = trim($text);
    if ($max > 0 && mb_strlen($text, 'UTF-8') > $max) {
        $text = rtrim(mb_substr($text, 0, $max - 1, 'UTF-8')) . '…';
    }
    return $text;
}

$identifier = trim((string)($_GET['slug'] ?? $_GET['id'] ?? ''));
$identifier = preg_replace('/[^a-zA-Z0-9._-]/', '', $identifier ?? '');

if ($identifier === '') {
    header('Location: https://aamorelos.org/reflexiones', true, 302);
    exit;
}

$apiUrl = 'https://api.aamorelos.org/aa/api/v1/reflexiones/' . rawurlencode($identifier);
$raw = false;

if (function_exists('curl_init')) {
    $ch = curl_init($apiUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_HTTPHEADER => ['Accept: application/json', 'User-Agent: aamorelos-og-share/1.0'],
    ]);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($status < 200 || $status >= 300) {
        $raw = false;
    }
}

if ($raw === false) {
    $context = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => 8,
            'header' => "Accept: application/json\r\nUser-Agent: aamorelos-og-share/1.0\r\n",
            'ignore_errors' => true,
        ],
    ]);
    $raw = @file_get_contents($apiUrl, false, $context);
}

$payload = is_string($raw) ? json_decode($raw, true) : null;
$reflection = is_array($payload) && isset($payload['data']) && is_array($payload['data']) ? $payload['data'] : null;

if (!$reflection) {
    header('Location: https://aamorelos.org/reflexiones', true, 302);
    exit;
}

$title = trim((string)($reflection['titulo'] ?? 'Reflexión AA Morelos'));
$description = plain_text((string)($reflection['descripcion'] ?? ''), 200);
if ($description === '') {
    $description = 'Reflexión de A.A. Morelos, 6to Distrito.';
}
$image = absolute_url((string)($reflection['imagen'] ?? ''));
if ($image === '') {
    $image = 'https://aamorelos.org/assets/og-default.jpg';
}

$slogan = trim((string)($reflection['slogan'] ?? $identifier));
if ($slogan !== '') {
    $spaPath = '/pages/reflexiones/' . rawurlencode($slogan);
} else {
    $spaPath = '/pages/reflexiones/detalle_reflexion.php?id=' . rawurlencode($identifier);
}
$spaUrl = 'https://aamorelos.org' . $spaPath;
$shareUrl = 'https://aamorelos.org/share/reflexion.php?slug=' . rawurlencode($slogan !== '' ? $slogan : $identifier);

header('Content-Type: text/html; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=300');
?><!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= h($title) ?> | AA Morelos</title>
  <meta name="description" content="<?= h($description) ?>">
  <link rel="canonical" href="<?= h($spaUrl) ?>">

  <meta property="og:type" content="article">
  <meta property="og:site_name" content="AA Morelos">
  <meta property="og:title" content="<?= h($title) ?>">
  <meta property="og:description" content="<?= h($description) ?>">
  <meta property="og:image" content="<?= h($image) ?>">
  <meta property="og:url" content="<?= h($shareUrl) ?>">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="<?= h($title) ?>">
  <meta name="twitter:description" content="<?= h($description) ?>">
  <meta name="twitter:image" content="<?= h($image) ?>">

  <meta http-equiv="refresh" content="0;url=<?= h($spaUrl) ?>">
  <script>window.location.replace(<?= json_encode($spaUrl, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?>);</script>
</head>
<body>
  <p>Redirigiendo a <a href="<?= h($spaUrl) ?>"><?= h($title) ?></a>...</p>
</body>
</html>

<?php
// Les Héros du Royaume — petit backend : héros, sauvegarde du groupe, mise en relation des joueurs.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const PEER_TIMEOUT = 8.0;   // secondes sans nouvelles => joueur parti
const MSG_TTL = 30.0;
const CLASSES = ['warrior', 'paladin', 'hunter', 'rogue', 'mage', 'priest', 'warlock', 'druid'];

function out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    if (!file_exists("$dir/.htaccess")) file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    $pdo = new PDO('sqlite:' . $dir . '/royaume.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000; PRAGMA synchronous=NORMAL;');
    $pdo->exec('CREATE TABLE IF NOT EXISTS heroes (id TEXT PRIMARY KEY, name TEXT, cls TEXT, skin INTEGER, created REAL)');
    try { $pdo->exec('ALTER TABLE heroes ADD COLUMN data TEXT'); } catch (Throwable $e) { /* colonne déjà là */ }
    $pdo->exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS peers (id TEXT PRIMARY KEY, joined REAL, seen REAL, hero TEXT)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS msgs (n INTEGER PRIMARY KEY AUTOINCREMENT, dst TEXT, src TEXT, data TEXT, t REAL)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS msgs_dst ON msgs(dst)');
    return $pdo;
}

function body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return [];
    if (strlen($raw) > 400000) out(['error' => 'trop gros'], 413);
    $j = json_decode($raw, true);
    return is_array($j) ? $j : [];
}

function clean_id($s): string {
    $s = (string)$s;
    if (!preg_match('/^[a-zA-Z0-9_-]{4,40}$/', $s)) out(['error' => 'id invalide'], 400);
    return $s;
}

function peers_state(PDO $db): array {
    $now = microtime(true);
    $db->prepare('DELETE FROM peers WHERE seen < ?')->execute([$now - PEER_TIMEOUT]);
    $rows = $db->query('SELECT id, joined, hero FROM peers ORDER BY joined ASC, id ASC')->fetchAll(PDO::FETCH_ASSOC);
    return ['peers' => $rows, 'host' => $rows ? $rows[0]['id'] : null];
}

$a = $_GET['a'] ?? '';
$db = db();

switch ($a) {
    case 'heroes':
        $rows = $db->query('SELECT id, name, cls, skin, data FROM heroes ORDER BY created ASC')->fetchAll(PDO::FETCH_ASSOC);
        $list = [];
        foreach ($rows as $r) {
            $d = $r['data'] ? json_decode($r['data']) : null;
            $h = is_object($d) ? $d : new stdClass();
            $h->id = $r['id']; $h->name = $h->name ?? $r['name']; $h->cls = $h->cls ?? $r['cls']; $h->sprite = $h->sprite ?? (int)$r['skin'];
            $list[] = $h;
        }
        $online = array_values(array_filter(array_column(peers_state($db)['peers'], 'hero')));
        out(['heroes' => $list, 'online' => $online]);

    case 'hero_new':
        $b = body();
        $name = trim(mb_substr(strip_tags((string)($b['name'] ?? '')), 0, 16));
        $cls = (string)($b['cls'] ?? '');
        $cls = ['knight' => 'warrior', 'archer' => 'hunter'][$cls] ?? $cls;
        if (!in_array($cls, CLASSES, true)) out(['error' => 'classe'], 400);
        if ($name === '') $name = 'Héros';
        $id = bin2hex(random_bytes(6));
        $sprite = (int)($b['sprite'] ?? 1096);
        $pet = isset($b['pet']) ? preg_replace('/[^a-z]/', '', (string)$b['pet']) : null;
        $custom = is_array($b['custom'] ?? null) ? $b['custom'] : null;
        $hero = ['id' => $id, 'name' => $name, 'cls' => $cls, 'sprite' => $sprite, 'pet' => $pet, 'custom' => $custom,
                 'level' => 1, 'xp' => 0, 'gold' => 0, 'bag' => 6, 'inv' => ['potion' => 1], 'armor' => 'none', 'talents' => new stdClass()];
        $db->prepare('INSERT INTO heroes (id, name, cls, skin, created, data) VALUES (?,?,?,?,?,?)')
           ->execute([$id, $name, $cls, $sprite, microtime(true), json_encode($hero, JSON_UNESCAPED_UNICODE)]);
        out(['hero' => $hero]);

    case 'hero_del':
        $b = body();
        $db->prepare('DELETE FROM heroes WHERE id = ?')->execute([clean_id($b['id'] ?? '')]);
        out(['ok' => true]);

    case 'party':
        $v = $db->query("SELECT v FROM kv WHERE k = 'party'")->fetchColumn();
        header('Content-Type: application/json; charset=utf-8');
        echo '{"party":' . ($v ?: 'null') . '}';   // renvoyé tel quel : les {} restent des objets
        exit;

    case 'save':
        // sauvegarde continue envoyée par l'hôte : progression du groupe + fiches des héros connectés.
        // Décodage en objets (et non en tableaux) pour que les {} vides restent des objets JSON.
        $raw = file_get_contents('php://input');
        if (strlen((string)$raw) > 400000) out(['error' => 'trop gros'], 413);
        $b = json_decode((string)$raw);
        if (!is_object($b)) out(['error' => 'json'], 400);
        $db->beginTransaction();
        if (isset($b->party) && is_object($b->party)) {
            $db->prepare("INSERT INTO kv (k, v) VALUES ('party', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
               ->execute([json_encode($b->party, JSON_UNESCAPED_UNICODE)]);
        }
        $up = $db->prepare('UPDATE heroes SET data = ?, name = ?, cls = ?, skin = ? WHERE id = ?');
        foreach ((isset($b->heroes) && is_object($b->heroes) ? $b->heroes : []) as $id => $h) {
            if (!is_object($h) || !preg_match('/^[a-zA-Z0-9_-]{4,40}$/', (string)$id)) continue;
            $cls = in_array($h->cls ?? '', CLASSES, true) ? $h->cls : 'warrior';
            $h->name = trim(mb_substr(strip_tags((string)($h->name ?? 'Héros')), 0, 16));
            $up->execute([json_encode($h, JSON_UNESCAPED_UNICODE), $h->name, $cls, (int)($h->sprite ?? 1096), $id]);
        }
        $db->commit();
        out(['ok' => true]);

    case 'reset':
        $b = body();
        if (($b['confirm'] ?? '') !== 'RESET') out(['error' => 'confirm'], 400);
        $db->exec("DELETE FROM kv WHERE k = 'party'");
        out(['ok' => true]);

    case 'poll':
        // présence + boîte aux lettres (signalisation WebRTC, et relais si la connexion directe échoue)
        $b = body();
        $me = clean_id($b['peer'] ?? '');
        $now = microtime(true);
        $hero = isset($b['hero']) ? clean_id($b['hero']) : null;
        $db->beginTransaction();
        $db->prepare('INSERT INTO peers (id, joined, seen, hero) VALUES (?,?,?,?)
                      ON CONFLICT(id) DO UPDATE SET seen = excluded.seen, hero = excluded.hero')
           ->execute([$me, $now, $now, $hero]);
        $ins = $db->prepare('INSERT INTO msgs (dst, src, data, t) VALUES (?,?,?,?)');
        foreach (array_slice((array)($b['out'] ?? []), 0, 200) as $m) {
            if (!isset($m['to'], $m['data'])) continue;
            $ins->execute([clean_id($m['to']), $me, json_encode($m['data'], JSON_UNESCAPED_UNICODE), $now]);
        }
        $st = $db->prepare('SELECT n, src, data FROM msgs WHERE dst = ? ORDER BY n ASC LIMIT 500');
        $st->execute([$me]);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);
        if ($rows) {
            $db->prepare('DELETE FROM msgs WHERE dst = ? AND n <= ?')->execute([$me, end($rows)['n']]);
        }
        if (mt_rand(0, 20) === 0) $db->prepare('DELETE FROM msgs WHERE t < ?')->execute([$now - MSG_TTL]);
        $state = peers_state($db);
        $db->commit();
        $in = array_map(fn($r) => ['from' => $r['src'], 'data' => json_decode($r['data'], true)], $rows);
        out(['in' => $in] + $state);

    case 'leave':
        $b = body();
        $db->prepare('DELETE FROM peers WHERE id = ?')->execute([clean_id($b['peer'] ?? '')]);
        out(['ok' => true]);

    default:
        out(['error' => 'action inconnue'], 404);
}

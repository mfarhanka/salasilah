<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Kuala_Lumpur');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

const APP_NAME = 'Salasilah Malaysia';
const DB_PATH = __DIR__ . '/../data/salasilah.sqlite';

function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $directory = dirname(DB_PATH);
    if (!is_dir($directory)) {
        mkdir($directory, 0777, true);
    }

    $pdo = new PDO('sqlite:' . DB_PATH);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');

    migrate($pdo);

    return $pdo;
}

function migrate(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_admin INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            last_login_at TEXT
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS people (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            gender TEXT,
            birth_date TEXT,
            place_of_birth TEXT,
            notes TEXT,
            parent_id INTEGER,
            spouse_id INTEGER,
            created_by INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY(parent_id) REFERENCES people(id) ON DELETE SET NULL,
            FOREIGN KEY(spouse_id) REFERENCES people(id) ON DELETE SET NULL,
            FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE CASCADE
        )'
    );

    ensure_column_exists($pdo, 'people', 'spouse_id', 'INTEGER');

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS share_links (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            token TEXT NOT NULL UNIQUE,
            person_id INTEGER NOT NULL,
            created_by INTEGER NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            FOREIGN KEY(person_id) REFERENCES people(id) ON DELETE CASCADE,
            FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE CASCADE
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS branch_permissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            root_person_id INTEGER NOT NULL,
            granted_by INTEGER NOT NULL,
            via_share_link_id INTEGER,
            can_edit INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            UNIQUE(user_id, root_person_id),
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY(root_person_id) REFERENCES people(id) ON DELETE CASCADE,
            FOREIGN KEY(granted_by) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY(via_share_link_id) REFERENCES share_links(id) ON DELETE SET NULL
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            action TEXT NOT NULL,
            entity_type TEXT,
            entity_id INTEGER,
            details TEXT,
            ip_address TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL
        )'
    );
}

function ensure_column_exists(PDO $pdo, string $table, string $column, string $definition): void
{
    $statement = $pdo->query('PRAGMA table_info(' . $table . ')');
    $columns = $statement->fetchAll();

    foreach ($columns as $existingColumn) {
        if (($existingColumn['name'] ?? null) === $column) {
            return;
        }
    }

    $pdo->exec('ALTER TABLE ' . $table . ' ADD COLUMN ' . $column . ' ' . $definition);
}

function now_iso(): string
{
    return date('c');
}

function app_url(string $path = ''): string
{
    $scriptDirectory = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    $base = rtrim($scriptDirectory, '/.');

    if ($base === '/' || $base === '.') {
        $base = '';
    }

    return $base . '/' . ltrim($path, '/');
}

function app_base_url(): string
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';

    return $scheme . '://' . $host . rtrim(app_url(''), '/');
}

function redirect(string $path): never
{
    header('Location: ' . $path);
    exit;
}

function e(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function flash(string $type, string $message): void
{
    $_SESSION['flash_messages'][] = [
        'type' => $type,
        'message' => $message,
    ];
}

function consume_flash_messages(): array
{
    $messages = $_SESSION['flash_messages'] ?? [];
    unset($_SESSION['flash_messages']);

    return $messages;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    return $_SESSION['csrf_token'];
}

function verify_csrf(): void
{
    $token = $_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    if (!hash_equals(csrf_token(), (string) $token)) {
        http_response_code(419);
        exit('Invalid CSRF token.');
    }
}

function current_user(): ?array
{
    static $cachedUser = null;
    static $loaded = false;

    if ($loaded) {
        return $cachedUser;
    }

    $loaded = true;

    if (empty($_SESSION['user_id'])) {
        return null;
    }

    $statement = db()->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
    $statement->execute(['id' => (int) $_SESSION['user_id']]);
    $user = $statement->fetch();

    if (!$user) {
        unset($_SESSION['user_id']);
        return null;
    }

    $user['id'] = (int) $user['id'];
    $user['is_admin'] = (int) $user['is_admin'];
    $cachedUser = $user;

    return $cachedUser;
}

function is_logged_in(): bool
{
    return current_user() !== null;
}

function is_admin(?array $user = null): bool
{
    $user = $user ?? current_user();

    return $user !== null && (int) $user['is_admin'] === 1;
}

function require_login(): array
{
    $user = current_user();

    if ($user === null) {
        flash('info', 'Please log in to continue.');
        redirect(app_url('login.php'));
    }

    return $user;
}

function login_user(int $userId): void
{
    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;
    db()->prepare('UPDATE users SET last_login_at = :last_login_at WHERE id = :id')
        ->execute([
            'last_login_at' => now_iso(),
            'id' => $userId,
        ]);
}

function logout_user(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
}

function request_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

function log_activity(?int $userId, string $action, ?string $entityType = null, ?int $entityId = null, array $details = []): void
{
    $statement = db()->prepare(
        'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at)
         VALUES (:user_id, :action, :entity_type, :entity_id, :details, :ip_address, :created_at)'
    );

    $statement->execute([
        'user_id' => $userId,
        'action' => $action,
        'entity_type' => $entityType,
        'entity_id' => $entityId,
        'details' => $details ? json_encode($details, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        'ip_address' => request_ip(),
        'created_at' => now_iso(),
    ]);
}

function pending_share_token(): ?string
{
    $token = $_GET['token'] ?? $_SESSION['pending_share_token'] ?? null;

    return $token !== null && $token !== '' ? (string) $token : null;
}

function clear_pending_share_token(): void
{
    unset($_SESSION['pending_share_token']);
}

function fetch_all_people_map(PDO $pdo): array
{
    $rows = $pdo->query('SELECT * FROM people ORDER BY full_name COLLATE NOCASE ASC, id ASC')->fetchAll();
    $people = [];

    foreach ($rows as $row) {
        $row['id'] = (int) $row['id'];
        $row['created_by'] = (int) $row['created_by'];
        $row['parent_id'] = $row['parent_id'] !== null ? (int) $row['parent_id'] : null;
        $row['spouse_id'] = $row['spouse_id'] !== null ? (int) $row['spouse_id'] : null;
        $people[$row['id']] = $row;
    }

    return $people;
}

function user_branch_roots(PDO $pdo, int $userId): array
{
    $statement = $pdo->prepare('SELECT root_person_id FROM branch_permissions WHERE user_id = :user_id AND can_edit = 1');
    $statement->execute(['user_id' => $userId]);

    return array_map(static fn (array $row): int => (int) $row['root_person_id'], $statement->fetchAll());
}

function person_is_within_roots(int $personId, array $peopleMap, array $rootIds): bool
{
    if (in_array($personId, $rootIds, true)) {
        return true;
    }

    $cursor = $peopleMap[$personId]['parent_id'] ?? null;

    while ($cursor !== null && isset($peopleMap[$cursor])) {
        if (in_array($cursor, $rootIds, true)) {
            return true;
        }

        $cursor = $peopleMap[$cursor]['parent_id'] ?? null;
    }

    return false;
}

function can_manage_person(PDO $pdo, array $user, int $personId): bool
{
    if (is_admin($user)) {
        return true;
    }

    $peopleMap = fetch_all_people_map($pdo);
    if (!isset($peopleMap[$personId])) {
        return false;
    }

    return person_is_within_roots($personId, $peopleMap, user_branch_roots($pdo, (int) $user['id']));
}

function can_add_child(PDO $pdo, array $user, ?int $parentId): bool
{
    if ($parentId === null) {
        return is_admin($user);
    }

    return can_manage_person($pdo, $user, $parentId);
}

function build_tree_with_permissions(array $peopleMap, array $user, array $editableRootIds): array
{
    $nodes = [];
    $childCounts = [];

    foreach ($peopleMap as $person) {
        $parentId = $person['parent_id'] ?? null;
        if ($parentId !== null) {
            $childCounts[$parentId] = ($childCounts[$parentId] ?? 0) + 1;
        }
    }

    foreach ($peopleMap as $person) {
        $person['children'] = [];
        $person['can_edit'] = is_admin($user) || person_is_within_roots($person['id'], $peopleMap, $editableRootIds);
        $person['spouse_name'] = null;
        $person['spouse'] = null;
        $person['hide_as_standalone'] = false;
        if ($person['spouse_id'] !== null && isset($peopleMap[$person['spouse_id']])) {
            $spouse = $peopleMap[$person['spouse_id']];
            $person['spouse_name'] = $spouse['full_name'];
            $person['spouse'] = [
                'id' => $spouse['id'],
                'full_name' => $spouse['full_name'],
                'gender' => $spouse['gender'],
                'birth_date' => $spouse['birth_date'],
                'place_of_birth' => $spouse['place_of_birth'],
                'notes' => $spouse['notes'],
            ];

            $person['hide_as_standalone'] =
                $person['parent_id'] === null
                && ($childCounts[$person['id']] ?? 0) === 0
                && ($spouse['spouse_id'] ?? null) === $person['id']
                && $person['id'] > $spouse['id'];
        }
        $nodes[$person['id']] = $person;
    }

    foreach ($nodes as $personId => $person) {
        $parentId = $person['parent_id'];
        if ($person['hide_as_standalone']) {
            continue;
        }

        if ($parentId !== null && isset($nodes[$parentId])) {
            $nodes[$parentId]['children'][] = &$nodes[$personId];
        }
    }

    $roots = [];
    foreach ($nodes as $personId => $person) {
        $parentId = $person['parent_id'];
        if ($person['hide_as_standalone']) {
            continue;
        }

        if ($parentId === null || !isset($nodes[$parentId])) {
            $roots[] = &$nodes[$personId];
        }
    }

    return json_decode(json_encode($roots, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), true, 512, JSON_THROW_ON_ERROR);
}

function family_tree_payload(PDO $pdo, array $user): array
{
    $peopleMap = fetch_all_people_map($pdo);
    $editableRoots = is_admin($user) ? array_keys($peopleMap) : user_branch_roots($pdo, (int) $user['id']);

    return [
        'tree' => build_tree_with_permissions($peopleMap, $user, $editableRoots),
        'is_admin' => is_admin($user),
        'editable_roots' => $editableRoots,
    ];
}

function json_response(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function validate_person_payload(array $input): array
{
    $fullName = trim((string) ($input['full_name'] ?? ''));
    if ($fullName === '') {
        throw new InvalidArgumentException('Full name is required.');
    }

    return [
        'full_name' => $fullName,
        'gender' => trim((string) ($input['gender'] ?? '')) ?: null,
        'birth_date' => trim((string) ($input['birth_date'] ?? '')) ?: null,
        'place_of_birth' => trim((string) ($input['place_of_birth'] ?? '')) ?: null,
        'notes' => trim((string) ($input['notes'] ?? '')) ?: null,
    ];
}

function create_person_record(PDO $pdo, array $payload, int $createdBy, ?int $parentId): int
{
    $statement = $pdo->prepare(
        'INSERT INTO people (full_name, gender, birth_date, place_of_birth, notes, parent_id, spouse_id, created_by, created_at, updated_at)
         VALUES (:full_name, :gender, :birth_date, :place_of_birth, :notes, :parent_id, NULL, :created_by, :created_at, :updated_at)'
    );
    $statement->execute([
        'full_name' => $payload['full_name'],
        'gender' => $payload['gender'],
        'birth_date' => $payload['birth_date'],
        'place_of_birth' => $payload['place_of_birth'],
        'notes' => $payload['notes'],
        'parent_id' => $parentId,
        'created_by' => $createdBy,
        'created_at' => now_iso(),
        'updated_at' => now_iso(),
    ]);

    return (int) $pdo->lastInsertId();
}

function fetch_person(PDO $pdo, int $personId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM people WHERE id = :id LIMIT 1');
    $statement->execute(['id' => $personId]);
    $person = $statement->fetch();

    if (!$person) {
        return null;
    }

    $person['id'] = (int) $person['id'];
    $person['created_by'] = (int) $person['created_by'];
    $person['parent_id'] = $person['parent_id'] !== null ? (int) $person['parent_id'] : null;
    $person['spouse_id'] = $person['spouse_id'] !== null ? (int) $person['spouse_id'] : null;

    return $person;
}

function update_person_record(PDO $pdo, int $personId, array $payload): void
{
    $statement = $pdo->prepare(
        'UPDATE people
         SET full_name = :full_name,
             gender = :gender,
             birth_date = :birth_date,
             place_of_birth = :place_of_birth,
             notes = :notes,
             updated_at = :updated_at
         WHERE id = :id'
    );
    $statement->execute([
        'full_name' => $payload['full_name'],
        'gender' => $payload['gender'],
        'birth_date' => $payload['birth_date'],
        'place_of_birth' => $payload['place_of_birth'],
        'notes' => $payload['notes'],
        'updated_at' => now_iso(),
        'id' => $personId,
    ]);
}

function create_spouse_for_person(PDO $pdo, int $personId, array $payload, int $createdBy): int
{
    $person = fetch_person($pdo, $personId);
    if ($person === null) {
        throw new InvalidArgumentException('Selected person does not exist.');
    }

    if ($person['spouse_id'] !== null) {
        throw new InvalidArgumentException('This person already has a spouse linked.');
    }

    $spouseId = create_person_record($pdo, $payload, $createdBy, null);

    $statement = $pdo->prepare('UPDATE people SET spouse_id = :spouse_id, updated_at = :updated_at WHERE id = :id');
    $statement->execute([
        'spouse_id' => $spouseId,
        'updated_at' => now_iso(),
        'id' => $personId,
    ]);
    $statement->execute([
        'spouse_id' => $personId,
        'updated_at' => now_iso(),
        'id' => $spouseId,
    ]);

    return $spouseId;
}

function update_spouse_for_person(PDO $pdo, int $personId, array $payload): int
{
    $person = fetch_person($pdo, $personId);
    if ($person === null) {
        throw new InvalidArgumentException('Selected person does not exist.');
    }

    if ($person['spouse_id'] === null) {
        throw new InvalidArgumentException('This person does not have a spouse linked yet.');
    }

    update_person_record($pdo, (int) $person['spouse_id'], $payload);

    return (int) $person['spouse_id'];
}

function delete_spouse_for_person(PDO $pdo, int $personId): int
{
    $person = fetch_person($pdo, $personId);
    if ($person === null) {
        throw new InvalidArgumentException('Selected person does not exist.');
    }

    if ($person['spouse_id'] === null) {
        throw new InvalidArgumentException('This person does not have a spouse linked yet.');
    }

    $spouseId = (int) $person['spouse_id'];

    $statement = $pdo->prepare('UPDATE people SET spouse_id = NULL, updated_at = :updated_at WHERE id = :person_id OR id = :spouse_id');
    $statement->execute([
        'updated_at' => now_iso(),
        'person_id' => $personId,
        'spouse_id' => $spouseId,
    ]);

    $deleteStatement = $pdo->prepare('DELETE FROM people WHERE id = :id');
    $deleteStatement->execute(['id' => $spouseId]);

    return $spouseId;
}

function collect_branch_person_ids(array $peopleMap, int $personId): array
{
    $ids = [$personId];

    foreach ($peopleMap as $candidate) {
        if (($candidate['parent_id'] ?? null) === $personId) {
            $ids = array_merge($ids, collect_branch_person_ids($peopleMap, (int) $candidate['id']));
        }
    }

    return $ids;
}

function delete_person_branch(PDO $pdo, int $personId): array
{
    $peopleMap = fetch_all_people_map($pdo);
    if (!isset($peopleMap[$personId])) {
        throw new InvalidArgumentException('Selected person does not exist.');
    }

    $personName = (string) $peopleMap[$personId]['full_name'];
    $branchIds = collect_branch_person_ids($peopleMap, $personId);
    $spouseIds = [];

    foreach ($branchIds as $branchId) {
        $linkedSpouseId = $peopleMap[$branchId]['spouse_id'] ?? null;
        if ($linkedSpouseId !== null && isset($peopleMap[$linkedSpouseId])) {
            $spouseIds[] = (int) $linkedSpouseId;
        }
    }

    $idsToDelete = array_values(array_unique(array_merge($branchIds, $spouseIds)));
    $placeholders = implode(', ', array_fill(0, count($idsToDelete), '?'));
    $statement = $pdo->prepare('DELETE FROM people WHERE id IN (' . $placeholders . ')');
    $statement->execute($idsToDelete);

    return [
        'deleted_name' => $personName,
        'deleted_count' => count($idsToDelete),
    ];
}

function create_parent_above_person(PDO $pdo, int $childId, array $payload, int $createdBy): int
{
    $child = fetch_person($pdo, $childId);
    if ($child === null) {
        throw new InvalidArgumentException('Selected person does not exist.');
    }

    $parentId = create_person_record($pdo, $payload, $createdBy, $child['parent_id']);

    $statement = $pdo->prepare('UPDATE people SET parent_id = :parent_id, updated_at = :updated_at WHERE id = :id');
    $statement->execute([
        'parent_id' => $parentId,
        'updated_at' => now_iso(),
        'id' => $childId,
    ]);

    return $parentId;
}

function create_share_link(PDO $pdo, int $personId, int $createdBy): array
{
    $token = bin2hex(random_bytes(18));
    $statement = $pdo->prepare(
        'INSERT INTO share_links (token, person_id, created_by, is_active, created_at)
         VALUES (:token, :person_id, :created_by, 1, :created_at)'
    );
    $statement->execute([
        'token' => $token,
        'person_id' => $personId,
        'created_by' => $createdBy,
        'created_at' => now_iso(),
    ]);

    return [
        'id' => (int) $pdo->lastInsertId(),
        'token' => $token,
        'url' => app_base_url() . '/share.php?token=' . urlencode($token),
    ];
}

function grant_branch_access(PDO $pdo, int $userId, int $rootPersonId, int $grantedBy, ?int $shareLinkId = null): void
{
    $statement = $pdo->prepare(
        'INSERT INTO branch_permissions (user_id, root_person_id, granted_by, via_share_link_id, can_edit, created_at)
         VALUES (:user_id, :root_person_id, :granted_by, :via_share_link_id, 1, :created_at)
         ON CONFLICT(user_id, root_person_id)
         DO UPDATE SET granted_by = excluded.granted_by, via_share_link_id = excluded.via_share_link_id, can_edit = 1'
    );

    $statement->execute([
        'user_id' => $userId,
        'root_person_id' => $rootPersonId,
        'granted_by' => $grantedBy,
        'via_share_link_id' => $shareLinkId,
        'created_at' => now_iso(),
    ]);
}

function fetch_share_link(PDO $pdo, string $token): ?array
{
    $statement = $pdo->prepare(
        'SELECT share_links.*, people.full_name AS person_name
         FROM share_links
         INNER JOIN people ON people.id = share_links.person_id
         WHERE share_links.token = :token AND share_links.is_active = 1
         LIMIT 1'
    );
    $statement->execute(['token' => $token]);
    $link = $statement->fetch();

    if (!$link) {
        return null;
    }

    $link['id'] = (int) $link['id'];
    $link['person_id'] = (int) $link['person_id'];
    $link['created_by'] = (int) $link['created_by'];

    return $link;
}

function recent_activity(PDO $pdo, int $limit = 80): array
{
    $statement = $pdo->prepare(
        'SELECT activity_logs.*, users.name AS user_name
         FROM activity_logs
         LEFT JOIN users ON users.id = activity_logs.user_id
         ORDER BY activity_logs.id DESC
         LIMIT :limit'
    );
    $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
    $statement->execute();

    return $statement->fetchAll();
}

function page_title(string $section): string
{
    return $section . ' | ' . APP_NAME;
}

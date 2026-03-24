<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

if (is_logged_in()) {
    $token = pending_share_token();
    redirect($token ? app_url('share.php?token=' . urlencode($token)) : app_url('dashboard.php'));
}

$pdo = db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();

    $name = trim((string) ($_POST['name'] ?? ''));
    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');
    $token = trim((string) ($_POST['share_token'] ?? '')) ?: null;

    if ($name === '' || $email === '' || $password === '') {
        flash('error', 'Name, email, and password are required.');
    } elseif (strlen($password) < 8) {
        flash('error', 'Use at least 8 characters for the password.');
    } else {
        $userCount = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        $isAdmin = $userCount === 0 ? 1 : 0;

        try {
            $statement = $pdo->prepare(
                'INSERT INTO users (name, email, password_hash, is_admin, created_at)
                 VALUES (:name, :email, :password_hash, :is_admin, :created_at)'
            );
            $statement->execute([
                'name' => $name,
                'email' => $email,
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
                'is_admin' => $isAdmin,
                'created_at' => now_iso(),
            ]);

            $userId = (int) $pdo->lastInsertId();
            login_user($userId);
            log_activity($userId, 'register_success', 'user', $userId, ['email' => $email, 'is_admin' => (bool) $isAdmin]);

            if ($token) {
                $_SESSION['pending_share_token'] = $token;
                redirect(app_url('share.php?token=' . urlencode($token)));
            }

            clear_pending_share_token();
            redirect(app_url('dashboard.php'));
        } catch (PDOException $exception) {
            flash('error', 'That email address is already registered.');
        }
    }
}

$shareToken = pending_share_token();
$messages = consume_flash_messages();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e(page_title('Register')); ?></title>
    <link rel="stylesheet" href="<?= e(app_url('assets/styles.css')); ?>">
</head>
<body class="auth-body">
    <main class="auth-shell">
        <section class="auth-card hero-card">
            <p class="eyebrow">Salasilah collaboration</p>
            <h1>Invite relatives to extend the right branch.</h1>
            <p class="lead">Every account gets a secure login. The first account becomes the workspace administrator and can seed the main family roots.</p>
        </section>

        <section class="auth-card form-card">
            <h2>Create account</h2>
            <?php foreach ($messages as $message): ?>
                <div class="flash flash-<?= e($message['type']); ?>"><?= e($message['message']); ?></div>
            <?php endforeach; ?>

            <?php if ($shareToken): ?>
                <div class="flash flash-info">This account will also receive branch access from the shared link.</div>
            <?php endif; ?>

            <form method="post" class="stack-form">
                <input type="hidden" name="csrf_token" value="<?= e(csrf_token()); ?>">
                <input type="hidden" name="share_token" value="<?= e((string) $shareToken); ?>">

                <label>
                    <span>Full name</span>
                    <input type="text" name="name" required autocomplete="name">
                </label>

                <label>
                    <span>Email</span>
                    <input type="email" name="email" required autocomplete="email">
                </label>

                <label>
                    <span>Password</span>
                    <input type="password" name="password" required minlength="8" autocomplete="new-password">
                </label>

                <button type="submit" class="primary-button">Create account</button>
            </form>

            <p class="switch-copy">Already registered? <a href="<?= e(app_url('login.php' . ($shareToken ? '?token=' . urlencode($shareToken) : ''))); ?>">Sign in</a>.</p>
        </section>
    </main>
</body>
</html>

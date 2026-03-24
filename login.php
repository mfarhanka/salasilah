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

    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');
    $token = trim((string) ($_POST['share_token'] ?? '')) ?: null;

    $statement = $pdo->prepare('SELECT * FROM users WHERE email = :email LIMIT 1');
    $statement->execute(['email' => $email]);
    $user = $statement->fetch();

    if ($user && password_verify($password, (string) $user['password_hash'])) {
        login_user((int) $user['id']);
        log_activity((int) $user['id'], 'login_success', 'user', (int) $user['id'], ['email' => $email]);

        if ($token) {
            $_SESSION['pending_share_token'] = $token;
            redirect(app_url('share.php?token=' . urlencode($token)));
        }

        clear_pending_share_token();
        redirect(app_url('dashboard.php'));
    }

    log_activity(null, 'login_failed', 'user', null, ['email' => $email]);
    flash('error', 'Invalid email or password.');
}

$shareToken = pending_share_token();
$messages = consume_flash_messages();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e(page_title('Login')); ?></title>
    <link rel="stylesheet" href="<?= e(app_url('assets/styles.css')); ?>">
</head>
<body class="auth-body">
    <main class="auth-shell">
        <section class="auth-card hero-card">
            <p class="eyebrow">Green lineage workspace</p>
            <h1>Build and share a living Malaysian family tree.</h1>
            <p class="lead">Track family members, extend branches visually, and invite relatives into the exact branch they should continue.</p>
            <ul class="hero-points">
                <li>Visual tree with editable branches</li>
                <li>Account login and protected editing access</li>
                <li>Automatic activity logging for key actions</li>
            </ul>
        </section>

        <section class="auth-card form-card">
            <h2>Sign in</h2>
            <?php foreach ($messages as $message): ?>
                <div class="flash flash-<?= e($message['type']); ?>"><?= e($message['message']); ?></div>
            <?php endforeach; ?>

            <?php if ($shareToken): ?>
                <div class="flash flash-info">This login will redeem a shared branch invitation.</div>
            <?php endif; ?>

            <form method="post" class="stack-form">
                <input type="hidden" name="csrf_token" value="<?= e(csrf_token()); ?>">
                <input type="hidden" name="share_token" value="<?= e((string) $shareToken); ?>">

                <label>
                    <span>Email</span>
                    <input type="email" name="email" required autocomplete="email">
                </label>

                <label>
                    <span>Password</span>
                    <input type="password" name="password" required autocomplete="current-password">
                </label>

                <button type="submit" class="primary-button">Log in</button>
            </form>

            <p class="switch-copy">Need an account? <a href="<?= e(app_url('register.php' . ($shareToken ? '?token=' . urlencode($shareToken) : ''))); ?>">Create one</a>.</p>
        </section>
    </main>
</body>
</html>

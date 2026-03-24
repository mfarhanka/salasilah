<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$user = require_login();
$pdo = db();
$rootFormValues = [
    'full_name' => '',
    'gender' => '',
    'birth_date' => '',
    'place_of_birth' => '',
    'notes' => '',
];
$personFormValues = [
    'person_id' => '',
    'full_name' => '',
    'gender' => '',
    'birth_date' => '',
    'place_of_birth' => '',
    'notes' => '',
];
$childFormValues = [
    'parent_id' => '',
    'full_name' => '',
    'gender' => '',
    'birth_date' => '',
    'place_of_birth' => '',
    'notes' => '',
];
$showRootForm = false;
$showPersonForm = false;
$showChildForm = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST' && (string) ($_POST['dashboard_action'] ?? '') === 'create_root') {
    verify_csrf();
    $showRootForm = true;
    $rootFormValues = [
        'full_name' => trim((string) ($_POST['full_name'] ?? '')),
        'gender' => trim((string) ($_POST['gender'] ?? '')),
        'birth_date' => trim((string) ($_POST['birth_date'] ?? '')),
        'place_of_birth' => trim((string) ($_POST['place_of_birth'] ?? '')),
        'notes' => trim((string) ($_POST['notes'] ?? '')),
    ];

    if (!is_admin($user)) {
        flash('error', 'Only administrators can create a family root.');
    } else {
        try {
            $payload = validate_person_payload($_POST);
            $personId = create_person_record($pdo, $payload, (int) $user['id'], null);
            log_activity((int) $user['id'], 'person_created', 'person', $personId, ['parent_id' => null, 'source' => 'dashboard_form']);
            flash('success', 'Family root created successfully.');
            redirect(app_url('dashboard.php'));
        } catch (InvalidArgumentException $exception) {
            flash('error', $exception->getMessage());
        } catch (Throwable $exception) {
            flash('error', 'Unable to create family root right now.');
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && (string) ($_POST['dashboard_action'] ?? '') === 'update_person') {
    verify_csrf();
    $showPersonForm = true;
    $personFormValues = [
        'person_id' => trim((string) ($_POST['person_id'] ?? '')),
        'full_name' => trim((string) ($_POST['full_name'] ?? '')),
        'gender' => trim((string) ($_POST['gender'] ?? '')),
        'birth_date' => trim((string) ($_POST['birth_date'] ?? '')),
        'place_of_birth' => trim((string) ($_POST['place_of_birth'] ?? '')),
        'notes' => trim((string) ($_POST['notes'] ?? '')),
    ];

    $personId = (int) ($_POST['person_id'] ?? 0);

    if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
        flash('error', 'You do not have permission to edit this person.');
    } else {
        try {
            $payload = validate_person_payload($_POST);
            update_person_record($pdo, $personId, $payload);
            log_activity((int) $user['id'], 'person_updated', 'person', $personId, ['source' => 'dashboard_form']);
            flash('success', 'Person updated successfully.');
            redirect(app_url('dashboard.php'));
        } catch (InvalidArgumentException $exception) {
            flash('error', $exception->getMessage());
        } catch (Throwable $exception) {
            flash('error', 'Unable to update this person right now.');
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && (string) ($_POST['dashboard_action'] ?? '') === 'create_child') {
    verify_csrf();
    $showChildForm = true;
    $childFormValues = [
        'parent_id' => trim((string) ($_POST['parent_id'] ?? '')),
        'full_name' => trim((string) ($_POST['full_name'] ?? '')),
        'gender' => trim((string) ($_POST['gender'] ?? '')),
        'birth_date' => trim((string) ($_POST['birth_date'] ?? '')),
        'place_of_birth' => trim((string) ($_POST['place_of_birth'] ?? '')),
        'notes' => trim((string) ($_POST['notes'] ?? '')),
    ];

    $parentId = (int) ($_POST['parent_id'] ?? 0);

    if ($parentId < 1 || !can_add_child($pdo, $user, $parentId)) {
        flash('error', 'You do not have permission to add a child here.');
    } else {
        try {
            $payload = validate_person_payload($_POST);
            $personId = create_person_record($pdo, $payload, (int) $user['id'], $parentId);
            log_activity((int) $user['id'], 'person_created', 'person', $personId, ['parent_id' => $parentId, 'source' => 'dashboard_form']);
            flash('success', 'Child added successfully.');
            redirect(app_url('dashboard.php'));
        } catch (InvalidArgumentException $exception) {
            flash('error', $exception->getMessage());
        } catch (Throwable $exception) {
            flash('error', 'Unable to add a child right now.');
        }
    }
}

$messages = consume_flash_messages();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e(page_title('Dashboard')); ?></title>
    <meta name="csrf-token" content="<?= e(csrf_token()); ?>">
    <link rel="stylesheet" href="<?= e(app_url('assets/styles.css')); ?>">
</head>
<body>
    <div class="app-shell">
        <header class="topbar">
            <div>
                <p class="eyebrow">Collaborative lineage manager</p>
                <h1><?= e(APP_NAME); ?></h1>
            </div>

            <div class="topbar-actions">
                <div class="user-chip">
                    <strong><?= e($user['name']); ?></strong>
                    <span><?= is_admin($user) ? 'Administrator' : 'Contributor'; ?></span>
                </div>
                <a class="ghost-button" href="<?= e(app_url('logout.php')); ?>">Log out</a>
            </div>
        </header>

        <main class="dashboard-grid">
            <section class="surface intro-panel">
                <?php foreach ($messages as $message): ?>
                    <div class="flash flash-<?= e($message['type']); ?>"><?= e($message['message']); ?></div>
                <?php endforeach; ?>

                <div class="intro-copy">
                    <div>
                        <p class="eyebrow">Tree workspace</p>
                        <h2>Map families, grant branch access, and keep the history visible.</h2>
                    </div>
                    <button id="add-root-button" class="primary-button" <?= is_admin($user) ? '' : 'hidden'; ?>>Add family root</button>
                </div>
                <p class="muted-copy">Select any person to edit details, add children, or generate a share link for that branch. Contributors can edit only the branches they have been granted.</p>
            </section>

            <section class="surface tree-panel">
                <div class="panel-header">
                    <div>
                        <p class="eyebrow">Visual tree</p>
                        <h2>Family structure</h2>
                    </div>
                    <button id="refresh-tree-button" class="ghost-button" type="button">Refresh</button>
                </div>
                <div id="tree-status" class="status-strip">Loading tree...</div>
                <div id="tree-container" class="tree-container"></div>
            </section>

            <aside class="surface side-panel">
                <div class="panel-header">
                    <div>
                        <p class="eyebrow">Person details</p>
                        <h2 id="detail-title">No person selected</h2>
                    </div>
                </div>

                <div id="share-result" class="share-result" hidden></div>

                <form id="person-form" class="stack-form" method="post" <?= $showPersonForm ? '' : 'hidden'; ?>>
                    <input type="hidden" name="csrf_token" value="<?= e(csrf_token()); ?>">
                    <input type="hidden" name="dashboard_action" value="update_person">
                    <input type="hidden" name="person_id" id="person-id" value="<?= e($personFormValues['person_id']); ?>">

                    <label>
                        <span>Full name</span>
                        <input type="text" name="full_name" id="person-full-name" value="<?= e($personFormValues['full_name']); ?>" required>
                    </label>

                    <label>
                        <span>Gender</span>
                        <select name="gender" id="person-gender">
                            <option value="" <?= $personFormValues['gender'] === '' ? 'selected' : ''; ?>>Not specified</option>
                            <option value="Male" <?= $personFormValues['gender'] === 'Male' ? 'selected' : ''; ?>>Male</option>
                            <option value="Female" <?= $personFormValues['gender'] === 'Female' ? 'selected' : ''; ?>>Female</option>
                        </select>
                    </label>

                    <label>
                        <span>Birth date</span>
                        <input type="date" name="birth_date" id="person-birth-date" value="<?= e($personFormValues['birth_date']); ?>">
                    </label>

                    <label>
                        <span>Place of birth</span>
                        <input type="text" name="place_of_birth" id="person-place-of-birth" value="<?= e($personFormValues['place_of_birth']); ?>">
                    </label>

                    <label>
                        <span>Notes</span>
                        <textarea name="notes" id="person-notes" rows="4"><?= e($personFormValues['notes']); ?></textarea>
                    </label>

                    <div class="button-row">
                        <button type="submit" class="primary-button">Save person</button>
                        <button type="button" class="ghost-button" id="share-branch-button">Generate share link</button>
                    </div>
                </form>

                <div id="person-readonly" class="empty-state" hidden>
                    <p>This branch is view-only for your account. Ask the branch owner for a share link if you need edit access.</p>
                </div>

                <form id="child-form" class="stack-form" method="post" <?= $showChildForm ? '' : 'hidden'; ?>>
                    <h3>Add child</h3>
                    <input type="hidden" name="csrf_token" value="<?= e(csrf_token()); ?>">
                    <input type="hidden" name="dashboard_action" value="create_child">
                    <input type="hidden" name="parent_id" id="child-parent-id" value="<?= e($childFormValues['parent_id']); ?>">

                    <label>
                        <span>Child name</span>
                        <input type="text" name="full_name" id="child-full-name" value="<?= e($childFormValues['full_name']); ?>" required>
                    </label>

                    <label>
                        <span>Gender</span>
                        <select name="gender" id="child-gender">
                            <option value="" <?= $childFormValues['gender'] === '' ? 'selected' : ''; ?>>Not specified</option>
                            <option value="Male" <?= $childFormValues['gender'] === 'Male' ? 'selected' : ''; ?>>Male</option>
                            <option value="Female" <?= $childFormValues['gender'] === 'Female' ? 'selected' : ''; ?>>Female</option>
                        </select>
                    </label>

                    <label>
                        <span>Birth date</span>
                        <input type="date" name="birth_date" id="child-birth-date" value="<?= e($childFormValues['birth_date']); ?>">
                    </label>

                    <label>
                        <span>Place of birth</span>
                        <input type="text" name="place_of_birth" id="child-place-of-birth" value="<?= e($childFormValues['place_of_birth']); ?>">
                    </label>

                    <label>
                        <span>Notes</span>
                        <textarea name="notes" id="child-notes" rows="3"><?= e($childFormValues['notes']); ?></textarea>
                    </label>

                    <button type="submit" class="secondary-button">Add child</button>
                </form>

                <form id="root-form" class="stack-form" method="post" <?= $showRootForm ? '' : 'hidden'; ?>>
                    <input type="hidden" name="csrf_token" value="<?= e(csrf_token()); ?>">
                    <input type="hidden" name="dashboard_action" value="create_root">
                    <h3>Add family root</h3>
                    <label>
                        <span>Root name</span>
                        <input type="text" name="full_name" id="root-full-name" value="<?= e($rootFormValues['full_name']); ?>" required>
                    </label>

                    <label>
                        <span>Gender</span>
                        <select name="gender" id="root-gender">
                            <option value="" <?= $rootFormValues['gender'] === '' ? 'selected' : ''; ?>>Not specified</option>
                            <option value="Male" <?= $rootFormValues['gender'] === 'Male' ? 'selected' : ''; ?>>Male</option>
                            <option value="Female" <?= $rootFormValues['gender'] === 'Female' ? 'selected' : ''; ?>>Female</option>
                        </select>
                    </label>

                    <label>
                        <span>Birth date</span>
                        <input type="date" name="birth_date" id="root-birth-date" value="<?= e($rootFormValues['birth_date']); ?>">
                    </label>

                    <label>
                        <span>Place of birth</span>
                        <input type="text" name="place_of_birth" id="root-place-of-birth" value="<?= e($rootFormValues['place_of_birth']); ?>">
                    </label>

                    <label>
                        <span>Notes</span>
                        <textarea name="notes" id="root-notes" rows="3"><?= e($rootFormValues['notes']); ?></textarea>
                    </label>

                    <button type="submit" class="secondary-button">Create root</button>
                </form>
            </aside>

            <section class="surface log-panel">
                <div class="panel-header">
                    <div>
                        <p class="eyebrow">Activity log</p>
                        <h2>Recent actions</h2>
                    </div>
                </div>
                <div id="log-container" class="log-list"></div>
            </section>
        </main>
    </div>

    <script>
        window.salasilahConfig = {
            apiUrl: <?= json_encode(app_url('api.php'), JSON_UNESCAPED_SLASHES); ?>,
            csrfToken: <?= json_encode(csrf_token(), JSON_UNESCAPED_SLASHES); ?>,
            currentUser: <?= json_encode(['id' => (int) $user['id'], 'is_admin' => is_admin($user)], JSON_UNESCAPED_SLASHES); ?>,
        };
    </script>
    <script src="<?= e(app_url('assets/app.js')); ?>" defer></script>
</body>
</html>

<?php
declare(strict_types=1);

require __DIR__ . '/includes/app.php';

$user = require_login();
$pdo = db();
$action = (string) ($_GET['action'] ?? $_POST['action'] ?? '');

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if ($action === 'tree') {
            json_response([
                'ok' => true,
                'data' => family_tree_payload($pdo, $user),
            ]);
        }

        if ($action === 'logs') {
            json_response([
                'ok' => true,
                'data' => recent_activity($pdo),
            ]);
        }
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        verify_csrf();

        if ($action === 'create_person') {
            $parentId = isset($_POST['parent_id']) && $_POST['parent_id'] !== '' ? (int) $_POST['parent_id'] : null;
            if (!can_add_child($pdo, $user, $parentId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to create a person here.'], 403);
            }

            $payload = validate_person_payload($_POST);
            $statement = $pdo->prepare(
                'INSERT INTO people (full_name, gender, birth_date, place_of_birth, notes, parent_id, created_by, created_at, updated_at)
                 VALUES (:full_name, :gender, :birth_date, :place_of_birth, :notes, :parent_id, :created_by, :created_at, :updated_at)'
            );
            $statement->execute([
                'full_name' => $payload['full_name'],
                'gender' => $payload['gender'],
                'birth_date' => $payload['birth_date'],
                'place_of_birth' => $payload['place_of_birth'],
                'notes' => $payload['notes'],
                'parent_id' => $parentId,
                'created_by' => (int) $user['id'],
                'created_at' => now_iso(),
                'updated_at' => now_iso(),
            ]);

            $personId = (int) $pdo->lastInsertId();
            log_activity((int) $user['id'], 'person_created', 'person', $personId, ['parent_id' => $parentId]);

            json_response([
                'ok' => true,
                'message' => 'Person created successfully.',
                'person_id' => $personId,
            ], 201);
        }

        if ($action === 'update_person') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to edit this person.'], 403);
            }

            $payload = validate_person_payload($_POST);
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

            log_activity((int) $user['id'], 'person_updated', 'person', $personId);
            json_response(['ok' => true, 'message' => 'Person updated successfully.']);
        }

        if ($action === 'create_share_link') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to share this branch.'], 403);
            }

            $shareLink = create_share_link($pdo, $personId, (int) $user['id']);
            log_activity((int) $user['id'], 'share_link_created', 'person', $personId, ['share_link_id' => $shareLink['id']]);

            json_response([
                'ok' => true,
                'message' => 'Share link generated.',
                'data' => $shareLink,
            ]);
        }
    }

    json_response(['ok' => false, 'message' => 'Unsupported action.'], 400);
} catch (InvalidArgumentException $exception) {
    json_response(['ok' => false, 'message' => $exception->getMessage()], 422);
} catch (Throwable $exception) {
    json_response(['ok' => false, 'message' => 'Server error: ' . $exception->getMessage()], 500);
}

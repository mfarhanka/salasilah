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
            $personId = create_person_record($pdo, $payload, (int) $user['id'], $parentId);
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
            update_person_record($pdo, $personId, $payload);

            log_activity((int) $user['id'], 'person_updated', 'person', $personId);
            json_response(['ok' => true, 'message' => 'Person updated successfully.']);
        }

        if ($action === 'create_spouse') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to add a spouse here.'], 403);
            }

            $payload = validate_person_payload($_POST);
            $spouseId = create_spouse_for_person($pdo, $personId, $payload, (int) $user['id']);
            log_activity((int) $user['id'], 'spouse_created', 'person', $spouseId, ['linked_person_id' => $personId]);

            json_response([
                'ok' => true,
                'message' => 'Spouse linked successfully.',
                'person_id' => $personId,
                'spouse_id' => $spouseId,
            ], 201);
        }

        if ($action === 'update_spouse') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to edit this spouse.'], 403);
            }

            $payload = validate_person_payload($_POST);
            $spouseId = update_spouse_for_person($pdo, $personId, $payload);
            log_activity((int) $user['id'], 'spouse_updated', 'person', $spouseId, ['linked_person_id' => $personId]);

            json_response([
                'ok' => true,
                'message' => 'Spouse updated successfully.',
                'person_id' => $personId,
                'spouse_id' => $spouseId,
            ]);
        }

        if ($action === 'create_parent') {
            $childId = (int) ($_POST['child_id'] ?? 0);
            if ($childId < 1 || !can_manage_person($pdo, $user, $childId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to add a parent above this person.'], 403);
            }

            $payload = validate_person_payload($_POST);
            $parentId = create_parent_above_person($pdo, $childId, $payload, (int) $user['id']);
            log_activity((int) $user['id'], 'parent_created', 'person', $parentId, ['child_id' => $childId]);

            json_response([
                'ok' => true,
                'message' => 'Parent added successfully.',
                'child_id' => $childId,
                'parent_id' => $parentId,
            ], 201);
        }

        if ($action === 'delete_spouse') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to delete this spouse.'], 403);
            }

            $spouseId = delete_spouse_for_person($pdo, $personId);
            log_activity((int) $user['id'], 'spouse_deleted', 'person', $spouseId, ['linked_person_id' => $personId]);

            json_response([
                'ok' => true,
                'message' => 'Spouse deleted successfully.',
                'person_id' => $personId,
                'spouse_id' => $spouseId,
            ]);
        }

        if ($action === 'delete_person') {
            $personId = (int) ($_POST['person_id'] ?? 0);
            if ($personId < 1 || !can_manage_person($pdo, $user, $personId)) {
                json_response(['ok' => false, 'message' => 'You do not have permission to delete this person.'], 403);
            }

            $result = delete_person_branch($pdo, $personId);
            log_activity((int) $user['id'], 'person_deleted', 'person', $personId, ['deleted_count' => $result['deleted_count']]);

            json_response([
                'ok' => true,
                'message' => 'Person deleted successfully.',
                'data' => $result,
            ]);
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

# Salasilah Malaysia

A lightweight PHP + SQLite family tree website designed for XAMPP. It includes:

- login and registration
- a green-and-white visual family tree
- branch-based share links so relatives can continue a specific lineage
- activity logging for sign-in, sharing, and tree edits

## Stack

- PHP 8+
- SQLite (auto-created in `data/salasilah.sqlite`)
- Vanilla JavaScript and CSS

## Run under XAMPP

1. Put the project in `htdocs/salasilah`.
2. Start Apache in XAMPP.
3. Open `http://localhost/salasilah`.
4. Register the first account. The first registered account becomes the administrator.

## How access works

- Administrators can create top-level family roots and edit every branch.
- Any editable person can generate a share link.
- When another user logs in through that link, they receive edit access to that person and all descendants below that branch.

## Logging

The dashboard shows recent entries from the `activity_logs` table, including:

- successful registration
- successful and failed login attempts
- logout
- person creation and updates
- share-link generation and redemption

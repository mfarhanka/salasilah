const config = window.salasilahConfig;

const state = {
    tree: [],
    flat: new Map(),
    selectedId: Number(config.initialSelectedId) || null,
    isAdmin: Boolean(config.currentUser.is_admin),
};

const treeContainer = document.getElementById('tree-container');
const treeStatus = document.getElementById('tree-status');
const detailTitle = document.getElementById('detail-title');
const personForm = document.getElementById('person-form');
const personReadonly = document.getElementById('person-readonly');
const childForm = document.getElementById('child-form');
const rootForm = document.getElementById('root-form');
const spouseForm = document.getElementById('spouse-form');
const parentForm = document.getElementById('parent-form');
const shareResult = document.getElementById('share-result');
const relationshipSummary = document.getElementById('relationship-summary');
const logContainer = document.getElementById('log-container');

function showRootForm(scrollIntoView = true) {
    if (!rootForm) {
        return;
    }

    rootForm.hidden = false;

    if (scrollIntoView) {
        rootForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    document.getElementById('root-full-name')?.focus();
}

async function apiRequest(action, options = {}) {
    const method = options.method || 'GET';
    const url = new URL(config.apiUrl, window.location.href);
    url.searchParams.set('action', action);

    const fetchOptions = { method, headers: {} };
    if (method === 'POST') {
        fetchOptions.headers['X-CSRF-Token'] = config.csrfToken;
        fetchOptions.body = options.body;
    }

    const response = await fetch(url, fetchOptions);
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
        throw new Error(payload.message || 'Request failed.');
    }

    return payload;
}

function flattenTree(nodes) {
    state.flat.clear();

    const walk = (node, depth = 0) => {
        state.flat.set(node.id, { ...node, depth });
        node.children.forEach((child) => walk(child, depth + 1));
    };

    nodes.forEach((node) => walk(node));
}

function renderTree() {
    treeContainer.innerHTML = '';

    if (state.tree.length === 0) {
        treeContainer.innerHTML = `
            <div class="empty-state empty-tree-state">
                <p>No family members yet. Create the first family root to start the tree.</p>
                ${state.isAdmin ? '<button type="button" class="secondary-button" id="empty-add-root-button">Create first family root</button>' : ''}
            </div>
        `;

        document.getElementById('empty-add-root-button')?.addEventListener('click', () => {
            showRootForm();
        });

        return;
    }

    const rootList = document.createElement('ul');
    rootList.className = 'tree-list';
    state.tree.forEach((node) => rootList.appendChild(renderNode(node)));
    treeContainer.appendChild(rootList);
}

function renderNode(node) {
    const item = document.createElement('li');
    item.className = 'tree-item';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'tree-card';
    if (node.id === state.selectedId) {
        card.classList.add('selected');
    }
    if (node.can_edit) {
        card.classList.add('editable');
    }

    card.innerHTML = `
        <span class="tree-card-name">${escapeHtml(node.full_name)}</span>
        <span class="tree-card-meta">${renderMeta(node)}</span>
        ${node.spouse_name ? `<span class="tree-card-meta">Spouse: ${escapeHtml(node.spouse_name)}</span>` : ''}
        <span class="tree-card-badge">${node.can_edit ? 'Editable branch' : 'View only'}</span>
    `;
    card.addEventListener('click', () => selectPerson(node.id));
    item.appendChild(card);

    if (node.children.length > 0) {
        const childList = document.createElement('ul');
        childList.className = 'tree-list';
        node.children.forEach((child) => childList.appendChild(renderNode(child)));
        item.appendChild(childList);
    }

    return item;
}

function renderMeta(node) {
    const parts = [];
    if (node.gender) {
        parts.push(node.gender);
    }
    if (node.birth_date) {
        parts.push(node.birth_date);
    }
    if (node.place_of_birth) {
        parts.push(node.place_of_birth);
    }
    return escapeHtml(parts.join(' • ') || 'No profile details yet');
}

function selectPerson(personId) {
    state.selectedId = personId;
    const url = new URL(window.location.href);
    url.searchParams.set('selected', String(personId));
    window.history.replaceState({}, '', url);
    renderTree();
    renderSelectedPerson();
}

function renderSelectedPerson() {
    const person = state.flat.get(state.selectedId);

    if (!person) {
        detailTitle.textContent = 'No person selected';
        personForm.hidden = true;
        childForm.hidden = true;
        spouseForm.hidden = true;
        parentForm.hidden = true;
        personReadonly.hidden = true;
        relationshipSummary.hidden = true;
        return;
    }

    detailTitle.textContent = person.full_name;
    shareResult.hidden = true;
    shareResult.innerHTML = '';

    document.getElementById('person-id').value = String(person.id);
    document.getElementById('person-full-name').value = person.full_name || '';
    document.getElementById('person-gender').value = person.gender || '';
    document.getElementById('person-birth-date').value = person.birth_date || '';
    document.getElementById('person-place-of-birth').value = person.place_of_birth || '';
    document.getElementById('person-notes').value = person.notes || '';

    document.getElementById('child-parent-id').value = String(person.id);
    document.getElementById('spouse-person-id').value = String(person.id);
    document.getElementById('parent-child-id').value = String(person.id);

    personForm.hidden = !person.can_edit;
    childForm.hidden = !person.can_edit;
    spouseForm.hidden = !person.can_edit || Boolean(person.spouse_id);
    parentForm.hidden = !person.can_edit;
    personReadonly.hidden = person.can_edit;

    relationshipSummary.hidden = false;
    relationshipSummary.innerHTML = `
        <p><strong>Selected:</strong> ${escapeHtml(person.full_name)}</p>
        <p><strong>Spouse:</strong> ${escapeHtml(person.spouse_name || 'Not linked yet')}</p>
        <p><strong>Upper level:</strong> Use “Add parent above” on the current person. To add a grandfather, select the father after saving and repeat.</p>
    `;

    if (person.can_edit) {
        treeStatus.textContent = `Selected ${person.full_name} for editing.`;
    } else {
        treeStatus.textContent = `Selected ${person.full_name} in view-only mode.`;
    }

    if (window.innerWidth <= 1080) {
        const focusTarget = person.can_edit ? personForm : personReadonly;
        focusTarget?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function formDataWithAction(action, form) {
    const data = new FormData(form);
    data.append('action', action);
    data.append('csrf_token', config.csrfToken);
    return data;
}

async function loadTree(preferredId = null) {
    treeStatus.textContent = 'Loading tree...';
    const response = await apiRequest('tree');
    state.tree = response.data.tree;
    state.isAdmin = Boolean(response.data.is_admin);
    flattenTree(state.tree);

    const candidateId = preferredId || state.selectedId;
    if (candidateId && state.flat.has(candidateId)) {
        state.selectedId = candidateId;
    } else {
        const firstNode = state.tree[0];
        state.selectedId = firstNode ? firstNode.id : null;
    }

    renderTree();
    renderSelectedPerson();

    if (state.isAdmin && state.flat.size === 0) {
        showRootForm(false);
    }

    treeStatus.textContent = `${state.flat.size} family member${state.flat.size === 1 ? '' : 's'} loaded.`;
}

async function loadLogs() {
    const response = await apiRequest('logs');
    const items = response.data;

    if (items.length === 0) {
        logContainer.innerHTML = '<div class="empty-state"><p>No activity yet.</p></div>';
        return;
    }

    logContainer.innerHTML = items.map((entry) => `
        <article class="log-entry">
            <div>
                <strong>${escapeHtml(entry.action.replaceAll('_', ' '))}</strong>
                <p>${escapeHtml(entry.user_name || 'Guest action')}</p>
            </div>
            <time>${escapeHtml(formatDateTime(entry.created_at))}</time>
        </article>
    `).join('');
}

async function handleRootCreate(event) {
    event.preventDefault();
    const data = formDataWithAction('create_person', event.currentTarget);
    data.append('parent_id', '');
    const response = await apiRequest('create_person', { method: 'POST', body: data });
    event.currentTarget.reset();
    rootForm.hidden = true;
    treeStatus.textContent = 'Family root added.';
    await loadTree(response.person_id);
    await loadLogs();
}

async function generateShareLink() {
    if (!state.selectedId) {
        return;
    }

    const data = new FormData();
    data.append('action', 'create_share_link');
    data.append('person_id', String(state.selectedId));
    data.append('csrf_token', config.csrfToken);

    const response = await apiRequest('create_share_link', { method: 'POST', body: data });
    shareResult.hidden = false;
    shareResult.innerHTML = `
        <p class="share-result-label">Share this branch link</p>
        <div class="share-link-box">
            <input type="text" readonly value="${escapeAttribute(response.data.url)}">
            <button type="button" class="secondary-button" id="copy-share-link">Copy</button>
        </div>
    `;

    document.getElementById('copy-share-link').addEventListener('click', async () => {
        const input = shareResult.querySelector('input');
        input.select();
        await navigator.clipboard.writeText(input.value);
        treeStatus.textContent = 'Share link copied to clipboard.';
    });

    await loadLogs();
}

function formatDateTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function escapeAttribute(value) {
    return escapeHtml(value);
}

document.getElementById('refresh-tree-button').addEventListener('click', async () => {
    try {
        await loadTree();
        await loadLogs();
    } catch (error) {
        treeStatus.textContent = error.message;
    }
});

document.getElementById('share-branch-button').addEventListener('click', async () => {
    try {
        await generateShareLink();
    } catch (error) {
        treeStatus.textContent = error.message;
    }
});

document.getElementById('add-root-button')?.addEventListener('click', () => {
    if (rootForm.hidden) {
        showRootForm();
        return;
    }

    rootForm.hidden = true;
});

(async function init() {
    try {
        await loadTree();
        await loadLogs();
    } catch (error) {
        treeStatus.textContent = error.message;
    }
})();

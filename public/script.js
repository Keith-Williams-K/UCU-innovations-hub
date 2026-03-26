let categories = [];

async function loadCategories() {
    const res = await fetch('/api/categories');
    const cats = await res.json();
    const select = document.getElementById('filterCategory');
    cats.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = cat.name;
        select.appendChild(option);
    });
}

async function loadInnovations() {
    const faculty = document.getElementById('filterFaculty').value;
    const category = document.getElementById('filterCategory').value;
    const searchTerm = document.getElementById('searchInput').value;

    let url = '/api/projects?';
    if (faculty) url += `faculty=${encodeURIComponent(faculty)}&`;
    if (category) url += `category_id=${category}&`;
    if (searchTerm) url += `search=${encodeURIComponent(searchTerm)}&`;

    try {
        const res = await fetch(url);
        const innovations = await res.json();
        displayInnovations(innovations);
    } catch (err) {
        console.error('Failed to load innovations', err);
    }
}

function displayInnovations(innovations) {
    const container = document.getElementById('innovationsList');
    container.innerHTML = '';
    if (innovations.length === 0) {
        container.innerHTML = '<p>No innovations found.</p>';
        return;
    }
    innovations.forEach(proj => {
        const card = document.createElement('div');
        card.className = 'project-card';
        card.innerHTML = `
            <h3>${proj.title}</h3>
            <p>${proj.description.substring(0, 100)}...</p>
            <div class="meta">
                <span>${proj.faculty || 'N/A'}</span>
                <span>⭐ ${proj.views || 0}</span>
            </div>
            <button onclick="viewInnovation(${proj.id})">View Details</button>
        `;
        container.appendChild(card);
    });
}

function viewInnovation(id) {
    window.location.href = `project.html?id=${id}`;
}

function updateAuthUI() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const logoutBtn = document.getElementById('logoutBtn');
    const authStatus = document.getElementById('authStatus');
    const loginLink = document.getElementById('loginLink');
    const registerLink = document.getElementById('registerLink');

    if (token && user) {
        logoutBtn.style.display = 'inline-block';
        authStatus.innerHTML = `Welcome, ${user.full_name} (${user.role})`;
        loginLink.style.display = 'none';
        registerLink.style.display = 'none';
    } else {
        logoutBtn.style.display = 'none';
        authStatus.innerHTML = '';
        loginLink.style.display = 'inline';
        registerLink.style.display = 'inline';
    }
}

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
});

document.getElementById('searchBtn').addEventListener('click', loadInnovations);
document.getElementById('applyFilters').addEventListener('click', loadInnovations);
document.getElementById('searchInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') loadInnovations();
});

loadCategories();
loadInnovations();
updateAuthUI();
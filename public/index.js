let categories = [];

// Load categories on page load
async function loadCategories() {
    try {
        const res = await fetch('/api/categories'); // You may need to add this endpoint in server.js
        categories = await res.json();
        const select = document.getElementById('filterCategory');
        categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat.id;
            option.textContent = cat.name;
            select.appendChild(option);
        });
    } catch (err) {
        console.error('Failed to load categories', err);
    }
}

// Load projects with filters
async function loadProjects() {
    const faculty = document.getElementById('filterFaculty').value;
    const category = document.getElementById('filterCategory').value;
    const tech = document.getElementById('searchTech').value;

    let url = '/api/projects?';
    if (faculty) url += `faculty=${encodeURIComponent(faculty)}&`;
    if (category) url += `category_id=${category}&`;
    if (tech) url += `technology=${encodeURIComponent(tech)}&`;

    try {
        const res = await fetch(url);
        const projects = await res.json();
        displayProjects(projects);
    } catch (err) {
        console.error('Failed to load projects', err);
    }
}

function displayProjects(projects) {
    const container = document.getElementById('projectsList');
    container.innerHTML = '';
    if (projects.length === 0) {
        container.innerHTML = '<p>No projects found.</p>';
        return;
    }
    projects.forEach(proj => {
        const card = document.createElement('div');
        card.className = 'project-card';
        card.innerHTML = `
            <h3>${proj.title}</h3>
            <p>${proj.description.substring(0, 100)}...</p>
            <div class="meta">
                <span>${proj.faculty || 'N/A'}</span>
                <span>⭐ ${proj.views || 0}</span>
            </div>
            <button onclick="viewProject(${proj.id})">View Details</button>
        `;
        container.appendChild(card);
    });
}

function viewProject(id) {
    window.location.href = `project.html?id=${id}`; // You would need to create project.html
}


function updateAuthUI() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const logoutBtn = document.getElementById('logoutBtn');
    const authStatus = document.getElementById('authStatus');
    if (token && user) {
        logoutBtn.style.display = 'inline-block';
        authStatus.innerHTML = `Welcome, ${user.full_name} (${user.role})`;
    } else {
        logoutBtn.style.display = 'none';
        authStatus.innerHTML = '<a href="login.html">Login</a>'; // You'd create login.html
    }
}

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
});

document.getElementById('applyFilters').addEventListener('click', loadProjects);

// Initial load
loadCategories();
loadProjects();
updateAuthUI();

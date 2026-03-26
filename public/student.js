const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user'));

if (!token || user.role !== 'student') {
    window.location.href = 'index.html';
}
// Load categories for dropdown
async function loadCategories() {
    const res = await fetch('/api/categories');
    const cats = await res.json();
    const select = document.querySelector('select[name="category_id"]');
    cats.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = cat.name;
        select.appendChild(option);
    });
}

// Handle project submission
document.getElementById('projectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
    });
    if (res.ok) {
        alert('Project submitted successfully!');
        e.target.reset();
        loadMyProjects();
    } else {
        const err = await res.json();
        alert('Error: ' + err.error);
    }
});

// Load student's projects
async function loadMyProjects() {
    const res = await fetch('/api/projects?student_id=' + user.id, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const projects = await res.json();
    const container = document.getElementById('myProjects');
    container.innerHTML = '';
    projects.forEach(p => {
        const div = document.createElement('div');
        div.className = 'project-card';
        div.innerHTML = `
            <h3>${p.title}</h3>
            <p>Status: <strong>${p.status}</strong></p>
            <p>${p.description.substring(0, 100)}...</p>
            <button onclick="editProject(${p.id})">Edit</button>
        `;
        container.appendChild(div);
    });
}

function editProject(id) {
    // Redirect to edit page or open modal
    window.location.href = `edit-project.html?id=${id}`;
}

document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.clear();
    window.location.href = 'index.html';
});

loadCategories();
loadMyProjects();

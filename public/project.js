// Get project ID from URL
const urlParams = new URLSearchParams(window.location.search);
const projectId = urlParams.get('id');

const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');

// Load project details
async function loadProject() {
    const res = await fetch(`/api/projects/${projectId}`);
    const project = await res.json();
    displayProject(project);
    loadComments();
}

function displayProject(project) {
    const container = document.getElementById('projectDetail');
    container.innerHTML = `
        <h2>${project.title}</h2>
        <p><strong>By:</strong> ${project.student_name}</p>
        <p><strong>Faculty:</strong> ${project.faculty || 'N/A'} | <strong>Department:</strong> ${project.department || 'N/A'} | <strong>Year:</strong> ${project.year || 'N/A'}</p>
        <p><strong>Category:</strong> ${project.category_name || 'Uncategorized'}</p>
        <p><strong>Technologies:</strong> ${project.technologies || 'Not specified'}</p>
        <p><strong>Description:</strong> ${project.description}</p>
        <p><strong>GitHub:</strong> ${project.github_link ? `<a href="${project.github_link}" target="_blank">${project.github_link}</a>` : 'N/A'}</p>
        <p><strong>Document:</strong> ${project.document_path ? `<a href="/${project.document_path}" target="_blank">Download PDF</a>` : 'N/A'}</p>
        <p><strong>Views:</strong> ${project.views}</p>
    `;
}

// Load comments
async function loadComments() {
    const res = await fetch(`/api/projects/${projectId}/comments`);
    const comments = await res.json();
    const list = document.getElementById('commentsList');
    list.innerHTML = '';
    if (comments.length === 0) {
        list.innerHTML = '<p>No comments yet.</p>';
    } else {
        comments.forEach(c => {
            const div = document.createElement('div');
            div.className = 'comment';
            div.innerHTML = `
                <strong>${c.user_name}</strong> <small>${new Date(c.created_at).toLocaleString()}</small>
                <p>${c.content}</p>
            `;
            list.appendChild(div);
        });
    }

    // Show comment form if logged in
    const addCommentDiv = document.getElementById('addComment');
    if (token) {
        addCommentDiv.style.display = 'block';
    } else {
        addCommentDiv.style.display = 'none';
    }
}

// Post a comment
document.getElementById('submitComment')?.addEventListener('click', async () => {
    const content = document.getElementById('commentContent').value;
    if (!content.trim()) return;

    const res = await fetch(`/api/projects/${projectId}/comments`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ content })
    });
    if (res.ok) {
        document.getElementById('commentContent').value = '';
        loadComments(); // refresh
    } else {
        alert('Failed to post comment');
    }
});

// Update auth UI
function updateAuthUI() {
    const logoutBtn = document.getElementById('logoutBtn');
    const authStatus = document.getElementById('authStatus');
    if (token && user) {
        logoutBtn.style.display = 'inline-block';
        authStatus.innerHTML = `Welcome, ${user.full_name} (${user.role})`;
    } else {
        logoutBtn.style.display = 'none';
        authStatus.innerHTML = '<a href="login.html">Login</a>';
    }
}

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
});

// Initial load
loadProject();
updateAuthUI();

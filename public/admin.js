const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user'));

if (!token || user.role !== 'admin') {
    window.location.href = 'index.html';
}

async function loadStats() {
    const res = await fetch('/api/admin/stats', {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const stats = await res.json();

    document.getElementById('totalProjects').textContent = stats.totalProjects;
    document.getElementById('pendingApprovals').textContent = stats.pendingApprovals;
    document.getElementById('totalStudents').textContent = stats.totalStudents;

    // Faculty chart
    const ctx = document.getElementById('facultyChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: stats.facultyStats.map(f => f.faculty),
            datasets: [{
                label: 'Projects',
                data: stats.facultyStats.map(f => f.count),
                backgroundColor: '#3498db'
            }]
        }
    });

    // Trending tech
    const techList = document.getElementById('trendingTech');
    stats.trendingTech.forEach(t => {
        const li = document.createElement('li');
        li.textContent = `${t.name} (${t.count} projects)`;
        techList.appendChild(li);
    });
}

async function loadPending() {
    const res = await fetch('/api/admin/pending-projects', {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const projects = await res.json();
    const container = document.getElementById('pendingProjects');
    projects.forEach(p => {
        const div = document.createElement('div');
        div.className = 'project-card';
        div.innerHTML = `
            <h3>${p.title}</h3>
            <p>by ${p.student_name}</p>
            <p>${p.description.substring(0, 100)}...</p>
            <button onclick="approveProject(${p.id})">Approve</button>
            <button onclick="rejectProject(${p.id})">Reject</button>
        `;
        container.appendChild(div);
    });
}

window.approveProject = async (id) => {
    if (!confirm('Approve this project?')) return;
    await fetch(`/api/projects/${id}/review`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ action: 'approved' })
    });
    location.reload();
};

window.rejectProject = async (id) => {
    const reason = prompt('Reason for rejection (optional):');
    await fetch(`/api/projects/${id}/review`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ action: 'rejected', comment: reason })
    });
    location.reload();
};

document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.clear();
    window.location.href = 'index.html';
});

loadStats();
loadPending();

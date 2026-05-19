const API_URL = 'https://remotive.com/api/remote-jobs?limit=40';
const REFRESH_MS = 60000;

let allJobs = [];
let prevIds = new Set();
let refreshTimer = null;
let currentSearch = '';
let currentCategory = 'All';

// ── Utilities ─────────────────────────────────────
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (mins > 0) return `${mins}m ago`;
  return 'just now';
}

function escape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Logo helper ────────────────────────────────────
function logoHTML(src, name, cls = 'company-logo', phCls = 'company-logo-placeholder') {
  const letter = (name || '?').charAt(0).toUpperCase();
  if (!src) return `<div class="${phCls}">${letter}</div>`;
  return `<img class="${cls}" src="${escape(src)}" alt="${escape(name)}"
    onerror="this.outerHTML='<div class=\\'${phCls}\\'>${letter}</div>'" />`;
}

// ── Skeleton ───────────────────────────────────────
function skeletonHTML() {
  return Array.from({ length: 8 }, () => `
    <div class="skeleton-card">
      <div class="skeleton skeleton-logo"></div>
      <div class="skeleton-lines">
        <div class="skeleton skeleton-line w-60"></div>
        <div class="skeleton skeleton-line w-40"></div>
        <div class="skeleton skeleton-line w-80"></div>
      </div>
    </div>`).join('');
}

// ── Fetch Jobs ─────────────────────────────────────
async function fetchJobs(isRefresh = false) {
  const main = document.getElementById('main-content');

  if (!isRefresh) {
    main.innerHTML = `
      <div class="hero">
        <h1>Find Your Next Remote Job</h1>
        <p>Live job listings — updated every minute from Remotive</p>
        <div class="search-bar">
          <input type="search" id="search-input" placeholder="Search by title, company, or skill…" />
          <select id="category-select"><option>All</option></select>
        </div>
      </div>
      <div class="loading-grid">${skeletonHTML()}</div>`;
  }

  try {
    const res = await fetch(API_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`API error ${res.status}`);
    const data = await res.json();
    const jobs = data.jobs || [];

    const newIds = new Set(
      jobs.filter(j => !prevIds.has(j.id)).map(j => j.id)
    );
    prevIds = new Set(jobs.map(j => j.id));
    allJobs = jobs;

    renderJobsList(newIds, true);
  } catch (e) {
    const errHTML = `<div class="error-banner">⚠️ ${escape(e.message || 'Failed to fetch jobs. Check your connection.')}</div>`;
    if (!isRefresh) {
      main.innerHTML = renderListPage('', errHTML);
    } else {
      const existing = document.querySelector('.error-banner');
      if (!existing) {
        document.querySelector('.jobs-grid')?.insertAdjacentHTML('beforebegin', errHTML);
      }
    }
  }
}

// ── Render Jobs List ───────────────────────────────
function renderJobsList(newIds = new Set(), resetControls = false) {
  const main = document.getElementById('main-content');

  const q = currentSearch.toLowerCase();
  const cat = currentCategory;

  const filtered = allJobs.filter(j => {
    const matchQ = !q ||
      j.title.toLowerCase().includes(q) ||
      j.company_name.toLowerCase().includes(q) ||
      (j.tags || []).some(t => t.toLowerCase().includes(q));
    const matchCat = cat === 'All' || j.category === cat;
    return matchQ && matchCat;
  });

  const categories = ['All', ...Array.from(new Set(allJobs.map(j => j.category))).sort()];
  const catOptions = categories.map(c =>
    `<option${c === currentCategory ? ' selected' : ''}>${escape(c)}</option>`
  ).join('');

  const statsHTML = `
    <div class="stats-row">
      <div class="stat-chip"><strong>${filtered.length}</strong> jobs found</div>
      ${cat !== 'All' ? `<div class="stat-chip">Category: <strong>${escape(cat)}</strong></div>` : ''}
      ${q ? `<div class="stat-chip">Matching: <strong>"${escape(q)}"</strong></div>` : ''}
    </div>`;

  const now = new Date().toLocaleTimeString();
  const refreshInfo = `<div class="refresh-info">Last updated ${now} · auto-refreshes every 60s</div>`;

  let jobsHTML;
  if (filtered.length === 0) {
    jobsHTML = `
      <div class="empty-state">
        <div class="emoji">🔍</div>
        <h3>No jobs found</h3>
        <p>Try a different search term or category</p>
      </div>`;
  } else {
    jobsHTML = `<div class="jobs-grid">` + filtered.map(j => {
      const isNew = newIds.has(j.id);
      const tags = [
        `<span class="tag tag-type">${escape(j.job_type || 'Remote')}</span>`,
        j.candidate_required_location
          ? `<span class="tag tag-location">📍 ${escape(j.candidate_required_location)}</span>`
          : '',
        `<span class="tag tag-category">${escape(j.category)}</span>`,
        j.salary ? `<span class="tag tag-salary">💰 ${escape(j.salary)}</span>` : ''
      ].filter(Boolean).join('');

      const metaTags = (j.tags || []).slice(0, 3).map(t =>
        `<span style="opacity:.7">· ${escape(t)}</span>`
      ).join('');

      return `
        <div class="job-card${isNew ? ' new-job' : ''}" data-id="${j.id}">
          ${logoHTML(j.company_logo, j.company_name)}
          <div class="job-info">
            <div class="job-title">${escape(j.title)}</div>
            <div class="job-company">${escape(j.company_name)}</div>
            <div class="job-tags">${tags}</div>
            <div class="job-meta">
              <span>🕐 ${timeAgo(j.publication_date)}</span>
              ${metaTags}
            </div>
          </div>
          <div class="job-card-arrow">→</div>
        </div>`;
    }).join('') + `</div>`;
  }

  if (resetControls) {
    main.innerHTML = `
      <div class="hero">
        <h1>Find Your Next Remote Job</h1>
        <p>Live job listings — updated every minute from Remotive</p>
        <div class="search-bar">
          <input type="search" id="search-input" placeholder="Search by title, company, or skill…"
            value="${escape(currentSearch)}" />
          <select id="category-select">${catOptions}</select>
        </div>
      </div>
      ${statsHTML}${refreshInfo}${jobsHTML}`;
    bindListEvents();
  } else {
    const statsEl = document.querySelector('.stats-row');
    if (statsEl) statsEl.outerHTML = statsHTML;
    const refreshEl = document.querySelector('.refresh-info');
    if (refreshEl) refreshEl.textContent = `Last updated ${now} · auto-refreshes every 60s`;
    const gridEl = document.querySelector('.jobs-grid, .empty-state');
    if (gridEl) gridEl.outerHTML = jobsHTML;

    const catEl = document.getElementById('category-select');
    if (catEl) {
      catEl.innerHTML = catOptions;
      catEl.value = currentCategory;
    }
    bindCardEvents();
  }

  // Flash-clear new badges
  if (newIds.size > 0) {
    setTimeout(() => {
      document.querySelectorAll('.new-job').forEach(el => el.classList.remove('new-job'));
    }, 3000);
  }
}

function bindListEvents() {
  const searchInput = document.getElementById('search-input');
  const catSelect = document.getElementById('category-select');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      currentSearch = searchInput.value;
      renderJobsList();
    });
  }
  if (catSelect) {
    catSelect.addEventListener('change', () => {
      currentCategory = catSelect.value;
      renderJobsList();
    });
  }
  bindCardEvents();
}

function bindCardEvents() {
  document.querySelectorAll('.job-card[data-id]').forEach(card => {
    card.addEventListener('click', () => {
      const id = parseInt(card.dataset.id);
      const job = allJobs.find(j => j.id === id);
      if (job) showDetail(job);
    });
  });
}

// ── Job Detail ─────────────────────────────────────
function showDetail(job) {
  clearInterval(refreshTimer);
  const main = document.getElementById('main-content');

  const tags = [
    `<span class="detail-tag">${escape(job.job_type || 'Remote')}</span>`,
    job.candidate_required_location
      ? `<span class="detail-tag">📍 ${escape(job.candidate_required_location)}</span>` : '',
    `<span class="detail-tag">${escape(job.category)}</span>`,
    job.salary ? `<span class="detail-tag">💰 ${escape(job.salary)}</span>` : ''
  ].filter(Boolean).join('');

  const skillsHTML = (job.tags || []).length > 0 ? `
    <div class="detail-section">
      <h3>Skills &amp; Tags</h3>
      <div class="skill-chips">
        ${job.tags.map(t => `<span class="skill-chip">${escape(t)}</span>`).join('')}
      </div>
    </div>` : '';

  main.innerHTML = `
    <button class="detail-back" id="back-btn">← Back to jobs</button>
    <div class="detail-card">
      <div class="detail-header">
        ${logoHTML(job.company_logo, job.company_name, 'detail-logo', 'detail-logo-placeholder')}
        <div class="detail-header-info">
          <div class="detail-title">${escape(job.title)}</div>
          <div class="detail-company">${escape(job.company_name)}</div>
          <div class="detail-tags">${tags}</div>
        </div>
        <button class="apply-btn" id="apply-top">Apply Now →</button>
      </div>
      <div class="detail-body">
        <div class="detail-meta-row">
          <div class="meta-item"><span>🏢</span> Company: <strong>${escape(job.company_name)}</strong></div>
          <div class="meta-item"><span>🕐</span> Posted: <strong>${timeAgo(job.publication_date)}</strong></div>
          <div class="meta-item"><span>💼</span> Type: <strong>${escape(job.job_type || 'Remote')}</strong></div>
          ${job.candidate_required_location ? `<div class="meta-item"><span>📍</span> Location: <strong>${escape(job.candidate_required_location)}</strong></div>` : ''}
          ${job.salary ? `<div class="meta-item"><span>💰</span> Salary: <strong>${escape(job.salary)}</strong></div>` : ''}
          <div class="meta-item"><span>🗂</span> Category: <strong>${escape(job.category)}</strong></div>
        </div>
        ${skillsHTML}
        <div class="detail-section">
          <h3>Job Description</h3>
          <div class="job-description">${job.description || '<em>No description provided.</em>'}</div>
        </div>
        <button class="apply-bottom" id="apply-bottom">Apply for this Job →</button>
      </div>
    </div>`;

  function applyHandler(btn) {
    window.open(job.url, '_blank', 'noopener,noreferrer');
    btn.textContent = '✓ Applied! View on Remotive';
    btn.classList.add('applied');
  }

  document.getElementById('back-btn').addEventListener('click', showList);
  document.getElementById('apply-top').addEventListener('click', () => applyHandler(document.getElementById('apply-top')));
  document.getElementById('apply-bottom').addEventListener('click', () => applyHandler(document.getElementById('apply-bottom')));
}

// ── Show List ──────────────────────────────────────
function showList() {
  renderJobsList(new Set(), true);
  refreshTimer = setInterval(() => fetchJobs(true), REFRESH_MS);
}

// ── Init ───────────────────────────────────────────
document.getElementById('brand-link').addEventListener('click', () => {
  clearInterval(refreshTimer);
  showList();
  refreshTimer = setInterval(() => fetchJobs(true), REFRESH_MS);
});

fetchJobs(false).then(() => {
  refreshTimer = setInterval(() => fetchJobs(true), REFRESH_MS);
});

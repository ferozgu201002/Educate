// =========================================================================
// PASTE YOUR PUBLISHED GOOGLE SHEET CSV LINK BELOW
// Steps: Google Sheet -> File -> Share -> Publish to web -> CSV -> Copy link
// Expected columns: Title, Category, ClassLevel, Duration, Price, Description
// =========================================================================
const GOOGLE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT1SJ8xo3JC5y3CoUzg2FBA7LNLLHZ6YEdL4q-UvRXFZ1GU7Cp2nMU2wmxz5mSa3g/pub?gid=182061173&single=true&output=csv";

// Google Apps Script Web App URL for collecting student registrations
const REGISTRATIONS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzeHdUFcuGbd3ithviCwfDFXX9kYWA99JuYtVZJodBY6s6uYWRjQ3ABvMOJw--3nhvEhQ/exec";

// Fallback courses (shown automatically if the Google Sheet URL is not set yet)
const FALLBACK_COURSES = [
  {
    Title: "Computer Science Mastery (Classes 6–8)",
    Category: "Computer Science",
    ClassLevel: "Classes 6–8",
    Duration: "Full Academic Session",
    Price: "₹1,200 / month",
    Description: "Covers fundamentals, MS Office, Scratch/Python basics, internet safety, and Holistic Progress Card (HPC) projects."
  },
  {
    Title: "Mathematics Foundation & Problem Solving",
    Category: "Mathematics",
    ClassLevel: "Classes 6–10",
    Duration: "Monthly / Term",
    Price: "₹1,500 / month",
    Description: "Concept-first coaching for NCERT/JKBOSE & CBSE Mathematics with weekly practice worksheets and doubt sessions."
  },
  {
    Title: "Science & Hands-On STEM Lab",
    Category: "Science & Robotics",
    ClassLevel: "Classes 6–10",
    Duration: "12 Weeks",
    Price: "₹2,000 / course",
    Description: "Learn Physics, Chemistry, and Biology concepts alongside Arduino, sensors, and Atal Tinkering Lab (ATL) prototyping."
  },
  {
    Title: "All-in-One STEM Combo (CS + Maths + Science)",
    Category: "Combo",
    ClassLevel: "Classes 6–10",
    Duration: "Monthly",
    Price: "₹3,000 / month",
    Description: "Complete academic support across all three core STEM subjects with personalized feedback and exam preparation."
  }
];

// Robust CSV parser that handles commas inside quotes
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        row.push(field.trim());
        if (row.some(cell => cell !== "")) rows.push(row);
        row = [];
        field = "";
        if (ch === "\r") i++;
      } else {
        field += ch;
      }
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    if (row.some(cell => cell !== "")) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map(cols => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h.trim()] = cols[idx] || "";
    });
    return obj;
  });
}

async function fetchCourses() {
  if (!GOOGLE_SHEET_CSV_URL || GOOGLE_SHEET_CSV_URL.includes("YOUR_SHEET_ID")) {
    return { courses: FALLBACK_COURSES, source: "demo" };
  }
  try {
    // Cache-busting timestamp ensures newly edited sheet rows appear immediately
    const url = `${GOOGLE_SHEET_CSV_URL}${GOOGLE_SHEET_CSV_URL.includes("?") ? "&" : "?"}t=${Date.now()}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Network error");
    const csv = await res.text();
    const parsed = parseCSV(csv);
    if (parsed.length === 0) throw new Error("Empty sheet");
    return { courses: parsed, source: "sheet" };
  } catch (err) {
    console.warn("Using fallback courses:", err);
    return { courses: FALLBACK_COURSES, source: "fallback" };
  }
}

function renderCourses(courses) {
  const container = document.getElementById("courses-grid");
  if (!container) return;

  if (courses.length === 0) {
    container.innerHTML = `<div class="card"><p>No courses match your search. Try clearing the filter.</p></div>`;
    return;
  }

  container.innerHTML = courses.map(c => `
    <div class="card">
      <div>
        <span class="badge">${c.Category || "Course"}</span>
        <h3>${c.Title || "Untitled Course"}</h3>
        <div class="meta">${c.ClassLevel || "All Levels"} • ${c.Duration || "Flexible"}</div>
        <p>${c.Description || ""}</p>
      </div>
      <div>
        <div class="price">${c.Price || "Contact for fee"}</div>
        <a class="btn btn-primary" href="register.html?course=${encodeURIComponent(c.Title || "")}">Enquire &amp; Register</a>
      </div>
    </div>
  `).join("");
}

// Initialize Courses Page
async function initCoursesPage() {
  const grid = document.getElementById("courses-grid");
  if (!grid) return;

  const statusEl = document.getElementById("sheet-status");
  const searchInput = document.getElementById("course-search");
  const categorySelect = document.getElementById("category-filter");

  const { courses, source } = await fetchCourses();
  if (statusEl) {
    if (source === "sheet") {
      statusEl.textContent = "Live-synced with Google Sheets. Any updates made to the sheet appear here automatically.";
    } else if (source === "demo") {
      statusEl.textContent = "Showing sample courses. Paste your published Google Sheet CSV link into script.js to sync live.";
    } else {
      statusEl.textContent = "Could not load Google Sheet right now — showing cached sample courses.";
    }
  }

  // Populate category filter
  const categories = [...new Set(courses.map(c => c.Category).filter(Boolean))];
  if (categorySelect) {
    categories.forEach(cat => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      categorySelect.appendChild(opt);
    });
  }

  function applyFilters() {
    const q = (searchInput?.value || "").toLowerCase();
    const cat = categorySelect?.value || "";
    const filtered = courses.filter(c => {
      const matchesText = `${c.Title} ${c.Description} ${c.ClassLevel}`.toLowerCase().includes(q);
      const matchesCat = !cat || c.Category === cat;
      return matchesText && matchesCat;
    });
    renderCourses(filtered);
  }

  searchInput?.addEventListener("input", applyFilters);
  categorySelect?.addEventListener("change", applyFilters);
  renderCourses(courses);
}

// Initialize Registration Page
async function initRegisterPage() {
  const form = document.getElementById("register-form");
  const select = document.getElementById("reg-course");
  if (!form || !select) return;

  const { courses } = await fetchCourses();
  courses.forEach(c => {
    const opt = document.createElement("option");
    opt.value = c.Title;
    opt.textContent = `${c.Title} (${c.Price})`;
    select.appendChild(opt);
  });

  // Pre-select course from URL ?course=...
  const params = new URLSearchParams(window.location.search);
  const preselected = params.get("course");
  if (preselected) select.value = preselected;

  const registerBtn = document.getElementById("btn-register-sheet");
  const waBtn = document.getElementById("btn-enquire-whatsapp");
  const statusBox = document.getElementById("register-status");
  let lastSavedFingerprint = null;

  function getFormData() {
    return {
      name: document.getElementById("reg-name").value.trim(),
      studentClass: document.getElementById("reg-class").value.trim(),
      phone: document.getElementById("reg-phone").value.trim(),
      email: document.getElementById("reg-email").value.trim(),
      course: select.value,
      mode: document.getElementById("reg-mode").value,
      notes: document.getElementById("reg-notes").value.trim()
    };
  }

  function buildWhatsAppUrl(data, actionLabel = "register for") {
    const msg =
      `Hello Feroz Sir, I would like to ${actionLabel} a course:\n` +
      `• Student Name: ${data.name}\n` +
      `• Class: ${data.studentClass}\n` +
      `• Course: ${data.course}\n` +
      `• Mode: ${data.mode}\n` +
      `• Phone: ${data.phone}\n` +
      `• Email: ${data.email || "N/A"}\n` +
      `• Notes: ${data.notes || "None"}`;
    return `https://wa.me/919858829155?text=${encodeURIComponent(msg)}`;
  }

  function showStatus(text, isError = false, waUrl = "") {
    if (!statusBox) return;
    statusBox.style.display = "block";
    statusBox.style.padding = "0.85rem 1rem";
    statusBox.style.borderRadius = "8px";
    statusBox.style.background = isError ? "#fee2e2" : "#d8ede4";
    statusBox.style.color = isError ? "#991b1b" : "#0f3d2e";
    statusBox.innerHTML =
      `<div style="margin-bottom:${waUrl ? "0.65rem" : "0"};"><strong>${text}</strong></div>` +
      (waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">Send Data via WhatsApp</a>` : "");
  }

  // Saves to Google Sheet ONCE per unique form submission (prevents duplicates)
  async function saveToSheetOnce(data) {
    if (!REGISTRATIONS_SCRIPT_URL) return { ok: false, duplicate: false };
    const fingerprint = JSON.stringify(data);
    if (fingerprint === lastSavedFingerprint) {
      return { ok: true, duplicate: true };
    }
    try {
      await fetch(REGISTRATIONS_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: fingerprint
      });
      lastSavedFingerprint = fingerprint;
      return { ok: true, duplicate: false };
    } catch (err) {
      console.warn("Could not save registration to Google Sheet:", err);
      return { ok: false, duplicate: false };
    }
  }

  // Button 1: Register -> Save directly to Google Sheet (no duplicate), show confirmation + WhatsApp option
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (registerBtn) {
      registerBtn.disabled = true;
      registerBtn.textContent = "Submitting...";
    }
    const data = getFormData();
    const waUrl = buildWhatsAppUrl(data, "register for");
    const result = await saveToSheetOnce(data);

    if (result.ok) {
      const msgText = result.duplicate
        ? "Your details have already been saved. You can also send a copy via WhatsApp below."
        : "Your registration details have been sent successfully! You can also send a copy via WhatsApp below.";
      showStatus(msgText, false, waUrl);
    } else {
      showStatus("Could not send right now. Please try again or send your details via WhatsApp below.", true, waUrl);
    }

    if (registerBtn) {
      registerBtn.disabled = false;
      registerBtn.textContent = "Register";
    }
  });

  // Button 2: Enquire on WhatsApp -> Auto-save to Google Sheet (only once) + open WhatsApp
  if (waBtn) {
    waBtn.addEventListener("click", async () => {
      const data = getFormData();
      if (!data.name || !data.studentClass || !data.phone) {
        form.reportValidity();
        return;
      }
      waBtn.disabled = true;
      const result = await saveToSheetOnce(data);
      const waUrl = buildWhatsAppUrl(data, "enquire about");
      if (result.ok) {
        const msgText = result.duplicate
          ? "Opening WhatsApp with your details (already saved once to our records)."
          : "Your details have been saved automatically! Opening WhatsApp...";
        showStatus(msgText, false);
      } else {
        showStatus("Opening WhatsApp so you can send your enquiry directly.", true);
      }
      window.open(waUrl, "_blank");
      waBtn.disabled = false;
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initCoursesPage();
  initRegisterPage();
});

// Register Service Worker for installable Progressive Web App (PWA)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service worker registration failed:", err);
    });
  });
}

// =========================================================================
// VIDEO LECTURES (YouTube, Google Drive, or Direct MP4 links)
// To manage videos from a Google Sheet:
// 1. Create a Google Sheet with headers: Title, Subject, ClassLevel, VideoURL, Description
// 2. File -> Share -> Publish to web -> CSV -> Copy link
// 3. Paste that link below:
// =========================================================================
const VIDEO_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT1SJ8xo3JC5y3CoUzg2FBA7LNLLHZ6YEdL4q-UvRXFZ1GU7Cp2nMU2wmxz5mSa3g/pub?gid=2038004047&single=true&output=csv";

const FALLBACK_VIDEOS = [
  {
    Title: "Sample: Introduction to Computer Science",
    Subject: "Computer Science",
    ClassLevel: "Classes 6–8",
    VideoURL: "https://www.youtube.com/watch?v=zOjov-2OZ0E",
    Description: "Replace this with your own YouTube, Google Drive, or direct MP4 video link inside your Google Sheet."
  },
  {
    Title: "Sample: Mathematics Problem Solving",
    Subject: "Mathematics",
    ClassLevel: "Classes 6–10",
    VideoURL: "https://www.youtube.com/watch?v=Kp2bYWRQylk",
    Description: "Paste any YouTube or Google Drive share link and it will embed directly on this page."
  }
];

function escapeHtmlVideo(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getVideoEmbedInfo(url) {
  if (!url) return { type: "none", embedUrl: "", sourceUrl: "", label: "No Link" };
  const clean = url.trim();

  // YouTube
  const ytMatch = clean.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    const id = ytMatch[1];
    return {
      type: "iframe",
      embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1`,
      sourceUrl: clean,
      label: "YouTube Video"
    };
  }

  // Google Drive
  const gdMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) || clean.match(/drive\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]+)/);
  if (gdMatch) {
    const id = gdMatch[1];
    return {
      type: "iframe",
      embedUrl: `https://drive.google.com/file/d/${id}/preview`,
      sourceUrl: clean,
      label: "Google Drive Video"
    };
  }

  // Direct video file (.mp4, .webm, .ogg)
  return {
    type: "video",
    embedUrl: clean,
    sourceUrl: clean,
    label: "Direct Video File"
  };
}

function buildVideoEmbed(url, title = "Video Lecture") {
  const info = getVideoEmbedInfo(url);
  if (info.type === "none") {
    return `<div class="video-wrapper" style="display:flex;align-items:center;justify-content:center;color:#cbd8d2;padding:1rem;text-align:center;">No video link provided.</div>`;
  }
  return `
    <div class="video-wrapper video-gate" data-embed-type="${info.type}" data-embed-url="${escapeHtmlVideo(info.embedUrl)}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.65rem;padding:1.25rem;text-align:center;color:#ffffff;">
      <div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.06em;background:rgba(16,185,129,0.22);color:#6ee7b7;padding:0.25rem 0.65rem;border-radius:999px;">
        ${escapeHtmlVideo(info.label)} Ready
      </div>
      <div style="font-size:0.95rem;font-weight:600;max-width:340px;">
        ${escapeHtmlVideo(title)}
      </div>
      <div style="font-size:0.82rem;color:#cbd8d2;max-width:340px;">
        Allow this video to load and play in the player?
      </div>
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;margin-top:0.2rem;">
        <button type="button" class="btn btn-primary btn-sm video-allow-btn">Allow &amp; Play</button>
        <a href="${escapeHtmlVideo(info.sourceUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Open Source</a>
      </div>
    </div>
  `;
}

async function fetchVideos() {
  if (!VIDEO_SHEET_CSV_URL || VIDEO_SHEET_CSV_URL.includes("YOUR_VIDEO_SHEET_CSV_URL")) {
    return { videos: FALLBACK_VIDEOS, source: "demo" };
  }
  try {
    const url = `${VIDEO_SHEET_CSV_URL}${VIDEO_SHEET_CSV_URL.includes("?") ? "&" : "?"}t=${Date.now()}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Network error");
    const csv = await res.text();
    const parsed = parseCSV(csv);
    if (parsed.length === 0) throw new Error("Empty sheet");
    return { videos: parsed, source: "sheet" };
  } catch (err) {
    console.warn("Using fallback videos:", err);
    return { videos: FALLBACK_VIDEOS, source: "fallback" };
  }
}

function renderVideos(videos) {
  const container = document.getElementById("videos-grid");
  if (!container) return;
  if (videos.length === 0) {
    container.innerHTML = `<div class="card"><p>No videos match your search. Try clearing the filter.</p></div>`;
    return;
  }
  container.innerHTML = videos.map(v => `
    <div class="card">
      <div>
        ${buildVideoEmbed(v.VideoURL, v.Title)}
        <span class="badge">${v.Subject || "Lecture"}</span>
        <h3>${v.Title || "Untitled Video"}</h3>
        <div class="meta">${v.ClassLevel || "All Classes"}</div>
        <p>${v.Description || ""}</p>
      </div>
    </div>
  `).join("");
}

async function initVideosPage() {
  const grid = document.getElementById("videos-grid");
  if (!grid) return;

  const statusEl = document.getElementById("video-sheet-status");
  const searchInput = document.getElementById("video-search");
  const subjectSelect = document.getElementById("video-subject-filter");

  const { videos, source } = await fetchVideos();
  if (statusEl) {
    if (source === "sheet") {
      statusEl.textContent = "Live-synced with your Google Sheet. Add or remove video links in the sheet and they update here automatically.";
    } else if (source === "demo") {
      statusEl.textContent = "Showing sample videos. Upload videos_template.csv to Google Sheets and paste its published CSV link into script.js to sync live.";
    } else {
      statusEl.textContent = "Could not load video sheet right now — showing sample videos.";
    }
  }

  const subjects = [...new Set(videos.map(v => v.Subject).filter(Boolean))];
  if (subjectSelect) {
    subjects.forEach(sub => {
      const opt = document.createElement("option");
      opt.value = sub;
      opt.textContent = sub;
      subjectSelect.appendChild(opt);
    });
  }

  function applyFilters() {
    const q = (searchInput?.value || "").toLowerCase();
    const sub = subjectSelect?.value || "";
    const filtered = videos.filter(v => {
      const matchesText = `${v.Title} ${v.Description} ${v.ClassLevel}`.toLowerCase().includes(q);
      const matchesSub = !sub || v.Subject === sub;
      return matchesText && matchesSub;
    });
    renderVideos(filtered);
  }

  grid.addEventListener("click", e => {
    const btn = e.target.closest(".video-allow-btn");
    if (!btn) return;
    const gate = btn.closest(".video-gate");
    if (!gate) return;
    const type = gate.getAttribute("data-embed-type");
    const embedUrl = gate.getAttribute("data-embed-url");
    if (!embedUrl) return;

    if (type === "video") {
      gate.innerHTML = `<video controls autoplay preload="metadata" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;"><source src="${escapeHtmlVideo(embedUrl)}" />Your browser does not support embedded video playback.</video>`;
    } else {
      gate.innerHTML = `<iframe src="${escapeHtmlVideo(embedUrl)}" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;"></iframe>`;
    }
  });

  searchInput?.addEventListener("input", applyFilters);
  subjectSelect?.addEventListener("change", applyFilters);
  renderVideos(videos);
}

document.addEventListener("DOMContentLoaded", () => {
  initVideosPage();
});

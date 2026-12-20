"use strict";
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slugify = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const STATUSES = ["Resmi Publisher", "Partner Resmi", "Verified", "Terdaftar"];
const DRAFT_KEY = "database-muse-draft-v1";
const TOKEN_KEY = "database-muse-gh-token";

let published = null;      // data from data/database.json
let db = null;             // working data (draft if present)
let isDraft = false;
let filterGame = "semua";
let filterStatus = "semua";
let query = "";
let selectedId = null;

const gameName = slug => db.games.find(g => g.slug === slug)?.nama || slug;
const activeWebsites = () => db.websites.filter(w => w.status === "aktif");
const sortedWebsites = list => [...list].sort((a, b) => a.nama.localeCompare(b.nama, "id"));
const hasOfficial = w => w.games.some(g => g.status === "Resmi Publisher" || g.status === "Partner Resmi");
const isVerifiedSite = w => w.tingkat_verifikasi === "detail" || hasOfficial(w);
const statusClass = st => st === "Resmi Publisher" ? "resmi" : st === "Partner Resmi" ? "partner"
  : st === "Verified" ? "verified" : "terdaftar";

function relationMatches(rel) {
  if (filterStatus === "semua") return true;
  if (filterStatus === "verified") return rel.status !== "Terdaftar";
  if (filterStatus === "resmi-partner")
    return rel.status === "Resmi Publisher" || rel.status === "Partner Resmi";
  return rel.status === "Terdaftar";
}
function siteMatches(w) {
  if (filterGame !== "semua") {
    const rel = w.games.find(g => g.slug === filterGame);
    if (!rel || !relationMatches(rel)) return false;
  } else if (filterStatus === "verified" && !isVerifiedSite(w)) return false;
  else if (filterStatus === "resmi-partner" && !hasOfficial(w)) return false;
  else if (filterStatus === "terdaftar" && isVerifiedSite(w)) return false;
  if (!query) return true;
  const hay = [w.nama, w.domain, w.tipe, w.wilayah, w.operator || "",
    ...w.pembayaran, ...w.games.map(g => gameName(g.slug))].join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).every(word => hay.includes(word));
}

function renderStats() {
  const act = activeWebsites();
  const rels = act.flatMap(w => w.games);
  const items = [
    [act.length, "website aktif"],
    [act.filter(isVerifiedSite).length, "Verified"],
    [db.games.length, "kategori game"],
    [rels.filter(g => g.status === "Resmi Publisher" || g.status === "Partner Resmi").length,
     "relasi resmi / partner"],
  ];
  $("#stats").innerHTML = items.map(([n, label]) =>
    `<div><dt>${n}</dt><dd>${esc(label)}</dd></div>`).join("");
}
function renderGameChips() {
  const act = activeWebsites();
  const chips = [{slug: "semua", nama: "Semua game", count: act.length},
    ...[...db.games].sort((a, b) => a.nama.localeCompare(b.nama, "id")).map(g => ({
      ...g, count: act.filter(w => w.games.some(r => r.slug === g.slug)).length }))];
  $("#gameChips").innerHTML = chips.map(g =>
    `<button type="button" class="chip ${filterGame === g.slug ? "active" : ""}"
       data-game="${esc(g.slug)}">${esc(g.nama)}<small>${g.count}</small></button>`).join("");
  $$("#gameChips .chip").forEach(btn => btn.addEventListener("click", () => {
    filterGame = btn.dataset.game; renderAll();
  }));
}
function rowHtml(w) {
  const rel = filterGame !== "semua" ? w.games.find(g => g.slug === filterGame) : null;
  const badges = [];
  if (rel) badges.push(`<span class="badge badge-${statusClass(rel.status)}">${esc(rel.status)}</span>`);
  else {
    badges.push(isVerifiedSite(w)
      ? `<span class="badge badge-verified">Verified</span>`
      : `<span class="badge badge-terdaftar">Terdaftar</span>`);
    if (w.games.some(g => g.status === "Resmi Publisher"))
      badges.push(`<span class="badge badge-resmi">Resmi Publisher</span>`);
    if (w.games.some(g => g.status === "Partner Resmi"))
      badges.push(`<span class="badge badge-partner">Partner Resmi</span>`);
  }
  const games = [...w.games]
    .sort((a, b) => gameName(a.slug).localeCompare(gameName(b.slug), "id"))
    .map(g => `<button type="button" class="game-tag" data-game="${esc(g.slug)}"
        title="${esc(g.note || g.status)}">${esc(gameName(g.slug))}
        <span class="st st-${statusClass(g.status)}">· ${esc(g.status)}</span></button>`).join("");
  const meta = [w.tipe, w.wilayah, w.operator,
    w.pembayaran.length ? "Bayar: " + w.pembayaran.join(", ") : "Pembayaran belum terverifikasi"]
    .filter(Boolean).join(" · ");
  return `<article class="row">
    <div class="row-main">
      <div class="row-title"><h3>${esc(w.nama)}</h3>${badges.join("")}
        <span class="domain">${esc(w.domain)}</span></div>
      ${games ? `<div class="row-games">${games}</div>` : ""}
      <p class="row-meta">${esc(meta)}</p>
      ${w.catatan_risiko ? `<p class="risk">⚠ ${esc(w.catatan_risiko)}</p>` : ""}
    </div>
    <a class="btn visit" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">Kunjungi</a>
  </article>`;
}
function renderList() {
  const rows = sortedWebsites(activeWebsites().filter(siteMatches));
  const title = filterGame === "semua" ? "Semua website" : gameName(filterGame);
  $("#resultTitle").textContent = title;
  $("#resultCount").textContent = `${rows.length} website · urut A–Z`;
  $("#empty").hidden = rows.length > 0;
  const groups = new Map();
  for (const w of rows) {
    const letter = (w.nama[0] || "#").toUpperCase();
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(w);
  }
  $("#list").innerHTML = [...groups.entries()].map(([letter, list]) =>
    `<section class="letter-group"><h3 class="letter-head"><span>${esc(letter)}</span></h3>
       <div class="rows">${list.map(rowHtml).join("")}</div></section>`).join("");
  $$("#list .game-tag").forEach(btn => btn.addEventListener("click", () => {
    filterGame = btn.dataset.game; renderAll();
    $("#daftar").scrollIntoView({behavior: "smooth"});
  }));
}
function renderAll() { renderStats(); renderGameChips(); renderList(); $("#draftNote").hidden = !isDraft; }

/* ---------- Admin ---------- */
function markDraft(message) {
  isDraft = JSON.stringify(db) !== JSON.stringify(published);
  if (isDraft) localStorage.setItem(DRAFT_KEY, JSON.stringify(db));
  else localStorage.removeItem(DRAFT_KEY);
  $("#adminSaveState").textContent = isDraft
    ? "Draft tersimpan otomatis di browser ini. Publish untuk menyimpan ke GitHub."
    : "Data sama dengan yang terpublish di GitHub.";
  if (message) adminMessage(message, "ok");
  renderAll(); renderAdminList(); renderAdminGames();
}
function adminMessage(text, kind = "") {
  const el = $("#adminMessage"); el.textContent = text; el.className = "admin-message " + kind;
}
function renderAdminList() {
  const q = $("#adminSearch").value.toLowerCase();
  const rows = sortedWebsites(db.websites).filter(w =>
    !q || (w.nama + " " + w.domain).toLowerCase().includes(q));
  $("#adminCount").textContent =
    `${db.websites.length} website di database · ${activeWebsites().length} aktif · urut A–Z`;
  $("#adminList").innerHTML = rows.map(w =>
    `<button type="button" class="admin-item ${w.id === selectedId ? "active" : ""}" data-id="${esc(w.id)}">
       <strong>${esc(w.nama)}</strong>
       <small>${esc(w.domain)} · ${w.status === "aktif" ? (isVerifiedSite(w) ? "Verified" : "Terdaftar") : "Tidak aktif"}</small>
     </button>`).join("");
  $$("#adminList .admin-item").forEach(btn => btn.addEventListener("click", () => selectWebsite(btn.dataset.id)));
}
function field(label, name, value, attrs = "", wide = false) {
  return `<label class="field ${wide ? "wide" : ""}">${label}
    <input name="${name}" value="${esc(value ?? "")}" ${attrs}></label>`;
}
function selectField(label, name, value, options) {
  return `<label class="field">${label}<select name="${name}">${
    options.map(o => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
}
function selectWebsite(id) {
  selectedId = id;
  const w = db.websites.find(x => x.id === id) || {
    id: "", nama: "", url: "", domain: "", tipe: "topup-langsung", wilayah: "Indonesia",
    operator: "", tingkat_verifikasi: "terdaftar", peringkat_popularitas: null,
    status: "aktif", terakhir_dicek: new Date().toISOString().slice(0, 10),
    pembayaran: [], catatan_risiko: "", games: []};
  const gameRows = [...db.games].sort((a, b) => a.nama.localeCompare(b.nama, "id")).map(g => {
    const rel = w.games.find(r => r.slug === g.slug);
    return `<div class="game-edit">
      <input type="checkbox" name="game-on-${esc(g.slug)}" ${rel ? "checked" : ""}
        aria-label="Aktifkan ${esc(g.nama)}">
      <label>${esc(g.nama)} <small>(${esc(g.publisher || "")})</small></label>
      <select name="game-status-${esc(g.slug)}" aria-label="Status ${esc(g.nama)}">
        ${STATUSES.map(s => `<option ${rel?.status === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
      <input class="game-note" name="game-note-${esc(g.slug)}" value="${esc(rel?.note || "")}"
        placeholder="Catatan status (opsional)" aria-label="Catatan ${esc(g.nama)}">
    </div>`;
  }).join("");
  $("#websiteForm").innerHTML = `
    <div class="form-grid">
      ${field("Nama website *", "nama", w.nama, "required")}
      ${field("ID (slug, unik) *", "id", w.id, "required")}
      ${field("URL *", "url", w.url, 'required type="url" placeholder="https://…"', true)}
      ${selectField("Tipe", "tipe", w.tipe,
        ["topup-langsung","marketplace","global","resmi-publisher","wallet-voucher",
         "aplikasi-agen","aplikasi-e-wallet","agen-voucher"])}
      ${field("Wilayah", "wilayah", w.wilayah)}
      ${field("Operator", "operator", w.operator)}
      ${selectField("Tingkat verifikasi", "tingkat_verifikasi", w.tingkat_verifikasi, ["detail", "terdaftar"])}
      ${selectField("Status", "status", w.status, ["aktif", "tidak-aktif"])}
      ${field("Peringkat popularitas (opsional)", "peringkat_popularitas",
        w.peringkat_popularitas ?? "", 'type="number" min="1"')}
      ${field("Terakhir dicek", "terakhir_dicek", w.terakhir_dicek, 'type="date"')}
      <label class="field wide">Metode pembayaran (pisahkan dengan koma)
        <textarea name="pembayaran">${esc(w.pembayaran.join(", "))}</textarea></label>
      <label class="field wide">Catatan risiko
        <textarea name="catatan_risiko">${esc(w.catatan_risiko || "")}</textarea></label>
      <fieldset class="games-editor"><legend>Game &amp; status per game</legend>${gameRows}</fieldset>
    </div>
    <div class="form-actions">
      <button class="btn btn-primary" type="submit">Simpan perubahan</button>
      ${w.id ? `<button class="btn btn-danger" type="button" id="deleteWebsite">Hapus website</button>` : ""}
    </div>`;
  renderAdminList();
  const del = $("#deleteWebsite");
  if (del) del.addEventListener("click", () => {
    if (!confirm(`Hapus ${w.nama} dari database?`)) return;
    db.websites = db.websites.filter(x => x.id !== w.id);
    selectedId = null; $("#websiteForm").innerHTML = "";
    markDraft(`${w.nama} dihapus dari draft.`);
  });
}
function saveWebsiteForm(event) {
  event.preventDefault();
  const fd = new FormData(event.target);
  const nama = String(fd.get("nama")).trim();
  const id = slugify(String(fd.get("id")).trim() || nama);
  const url = String(fd.get("url")).trim();
  let domain = "";
  try { domain = new URL(url).hostname.replace(/^www\./, ""); }
  catch { adminMessage("URL tidak valid. Pakai alamat lengkap diawali https://", "error"); return; }
  if (db.websites.some(w => w.id === id && w.id !== selectedId)) {
    adminMessage(`ID "${id}" sudah dipakai website lain.`, "error"); return;
  }
  const games = db.games.filter(g => fd.get(`game-on-${g.slug}`)).map(g => ({
    slug: g.slug,
    status: String(fd.get(`game-status-${g.slug}`)),
    note: String(fd.get(`game-note-${g.slug}`) || "").trim(),
  }));
  const entry = {
    id, nama, url, domain,
    tipe: String(fd.get("tipe")), wilayah: String(fd.get("wilayah")).trim(),
    operator: String(fd.get("operator")).trim() || null,
    tingkat_verifikasi: String(fd.get("tingkat_verifikasi")),
    peringkat_popularitas: fd.get("peringkat_popularitas")
      ? Number(fd.get("peringkat_popularitas")) : null,
    status: String(fd.get("status")),
    terakhir_dicek: String(fd.get("terakhir_dicek")),
    pembayaran: String(fd.get("pembayaran")).split(",").map(s => s.trim()).filter(Boolean),
    catatan_risiko: String(fd.get("catatan_risiko")).trim() || null,
    games,
  };
  const idx = db.websites.findIndex(w => w.id === selectedId);
  if (idx >= 0) db.websites[idx] = entry; else db.websites.push(entry);
  db.websites = sortedWebsites(db.websites);
  db.meta.terakhir_diperbarui = new Date().toISOString().slice(0, 10);
  selectedId = id;
  markDraft(`${nama} tersimpan di draft dan langsung tampil urut A–Z.`);
  selectWebsite(id);
}
function renderAdminGames() {
  $("#adminGames").innerHTML = [...db.games]
    .sort((a, b) => a.nama.localeCompare(b.nama, "id")).map(g =>
    `<div class="admin-game-row"><span>${esc(g.nama)} <small>(${esc(g.slug)})</small></span>
       <button class="btn btn-danger" type="button" data-del-game="${esc(g.slug)}">Hapus</button></div>`).join("");
  $$("[data-del-game]").forEach(btn => btn.addEventListener("click", () => {
    const slug = btn.dataset.delGame;
    if (!confirm(`Hapus kategori ${gameName(slug)}? Relasinya di semua website ikut terhapus.`)) return;
    db.games = db.games.filter(g => g.slug !== slug);
    db.websites.forEach(w => w.games = w.games.filter(r => r.slug !== slug));
    if (filterGame === slug) filterGame = "semua";
    markDraft("Kategori game dihapus dari draft.");
    if (selectedId) selectWebsite(selectedId);
  }));
}
async function publishToGitHub() {
  const token = $("#ghToken").value.trim();
  const owner = $("#ghOwner").value.trim(), repo = $("#ghRepo").value.trim();
  const branch = $("#ghBranch").value.trim(), path = $("#ghPath").value.trim();
  if (!token) {
    adminMessage("Isi token GitHub dulu di Pengaturan publish GitHub.", "error");
    $(".github-settings").open = true; $("#ghToken").focus(); return;
  }
  if ($("#ghRemember").checked) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  const headers = {Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
                   "X-GitHub-Api-Version": "2022-11-28"};
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  adminMessage("Publish ke GitHub…");
  try {
    const getRes = await fetch(`${api}?ref=${encodeURIComponent(branch)}`, {headers});
    if (!getRes.ok && getRes.status !== 404) throw new Error(`GitHub ${getRes.status}`);
    const sha = getRes.ok ? (await getRes.json()).sha : undefined;
    const content = btoa(unescape(encodeURIComponent(JSON.stringify(db, null, 2) + "\n")));
    const putRes = await fetch(api, {method: "PUT", headers,
      body: JSON.stringify({message: "Update database via admin", content, branch, sha})});
    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub ${putRes.status}`);
    }
    published = JSON.parse(JSON.stringify(db));
    markDraft("Terpublish ke GitHub. Website akan terupdate setelah GitHub Pages selesai deploy.");
  } catch (e) {
    adminMessage("Publish gagal: " + e.message +
      ". Cek token (izin Contents write untuk repo ini) dan nama repo/branch.", "error");
  }
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

/* ---------- Init ---------- */
async function init() {
  const res = await fetch("data/database.json");
  published = await res.json();
  const draft = localStorage.getItem(DRAFT_KEY);
  if (draft) {
    try { db = JSON.parse(draft); isDraft = true; }
    catch { db = JSON.parse(JSON.stringify(published)); }
  } else db = JSON.parse(JSON.stringify(published));
  db.websites = sortedWebsites(db.websites);
  renderAll();

  $("#search").addEventListener("input", e => { query = e.target.value.trim(); renderList(); });
  $$("#statusFilter button").forEach(btn => btn.addEventListener("click", () => {
    filterStatus = btn.dataset.status;
    $$("#statusFilter button").forEach(b => b.classList.toggle("active", b === btn));
    renderList();
  }));
  $("#resetFilters").addEventListener("click", () => {
    query = ""; filterGame = "semua"; filterStatus = "semua"; $("#search").value = "";
    $$("#statusFilter button").forEach(b => b.classList.toggle("active", b.dataset.status === "semua"));
    renderAll();
  });

  $("#openAdmin").addEventListener("click", () => {
    $("#adminOverlay").hidden = false;
    const saved = localStorage.getItem(TOKEN_KEY);
    if (saved) { $("#ghToken").value = saved; $("#ghRemember").checked = true; }
    renderAdminList(); renderAdminGames();
    if (!selectedId && db.websites.length) selectWebsite(sortedWebsites(db.websites)[0].id);
    $("#adminSearch").focus();
  });
  $("#closeAdmin").addEventListener("click", () => $("#adminOverlay").hidden = true);
  $("#adminOverlay").addEventListener("click", e => {
    if (e.target === e.currentTarget) e.currentTarget.hidden = true;
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") $("#adminOverlay").hidden = true;
  });
  $("#adminSearch").addEventListener("input", renderAdminList);
  $("#addWebsite").addEventListener("click", () => selectWebsite(null));
  $("#websiteForm").addEventListener("submit", saveWebsiteForm);
  $("#addGameForm").addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nama = String(fd.get("nama")).trim();
    const slug = slugify(nama);
    if (db.games.some(g => g.slug === slug)) { adminMessage("Game itu sudah ada.", "error"); return; }
    db.games.push({slug, nama, publisher: String(fd.get("publisher")).trim()});
    e.target.reset();
    markDraft(`Kategori ${nama} ditambahkan ke draft.`);
    if (selectedId) selectWebsite(selectedId);
  });
  $("#exportJson").addEventListener("click", () =>
    download("database.json", JSON.stringify(db, null, 2) + "\n"));
  $("#importJson").addEventListener("change", async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.websites) || !Array.isArray(data.games)) throw new Error("format");
      db = data; db.websites = sortedWebsites(db.websites); selectedId = null;
      $("#websiteForm").innerHTML = "";
      markDraft("JSON terimport ke draft. Publish untuk menyimpan ke GitHub.");
    } catch { adminMessage("File JSON tidak valid untuk database ini.", "error"); }
    e.target.value = "";
  });
  $("#resetDraft").addEventListener("click", () => {
    if (!confirm("Buang semua draft lokal dan kembali ke data terpublish?")) return;
    db = JSON.parse(JSON.stringify(published)); selectedId = null;
    $("#websiteForm").innerHTML = "";
    markDraft("Draft dibuang, kembali ke data terpublish.");
  });
  $("#publishBtn").addEventListener("click", publishToGitHub);
}
init().catch(() => {
  $("#resultCount").textContent = "Data gagal dimuat. Coba muat ulang halaman.";
});

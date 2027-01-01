/**
 * D'AMOUR Sistem IPL Perumahan - Core Application Logic
 * Feature: Dynamic House Block Auto-Initializer for Any Block Number
 */

let appState = null;
let currentUser = null;
let currentHousePage = 1;
let currentTagihanPage = 1;
let currentDetailTagihanId = null;
const itemsPerPage = 5;
let donutChartInstance = null;
let barChartInstance = null;
let cloudSyncStatus = "connected";

const DEFAULT_USERS = [
  { username: "admin", password: "admin123", name: "Admin Pengurus IPL", blokNo: "C16", role: "admin", avatar: "A", mustChangePassword: false },
  { username: "developer", password: "dev123", name: "Perwakilan Developer", blokNo: "-", role: "developer", avatar: "D", mustChangePassword: false },
  { username: "ridwan", password: "123qwe", name: "Ridwan", blokNo: "C16", role: "admin", avatar: "R", mustChangePassword: false },
  { username: "c16", password: "123qwe", name: "Ridwan", blokNo: "C16", role: "admin", avatar: "R", mustChangePassword: false },
  { username: "jamal", password: "123qwe", name: "Jamal", blokNo: "C14", role: "admin", avatar: "J", mustChangePassword: false },
  { username: "c14", password: "123qwe", name: "Jamal", blokNo: "C14", role: "admin", avatar: "J", mustChangePassword: false }
];

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

// Formatters
const formatRp = (num) => {
  if (isNaN(num) || num === null || num === undefined) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(num);
};

const formatRpDecimal = (num) => {
  if (isNaN(num) || num === null || num === undefined) return "0,00";
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
};

const formatTableDate = (val) => {
  if (!val || val === "-") return "-";
  if (typeof val === "string" && val.includes("T")) {
    const dStr = val.split("T")[0];
    const parts = dStr.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return val;
};

// Initialize App
document.addEventListener("DOMContentLoaded", async () => {
  try {
    const raw = localStorage.getItem("damour_ipl_db");
    if (raw) {
      const db = JSON.parse(raw);
      if (db && Array.isArray(db.tagihan)) {
        const sep = db.tagihan.find((t) => t.id === "TAG-2026September-C5");
        if (sep && sep.status !== "Lunas") {
          sep.status = "Menunggu Pembayaran";
          sep.buktiTransfer = "";
          sep.tglBayar = "-";
          sep.metode = "-";
          localStorage.setItem("damour_ipl_db", JSON.stringify(db));
        }

        // PATCH: Restore/koreksi tagihan C8 Agustus 2026.
        // Nominal benar: Rp 268.000 (IPL Dasar 150rb + Sampah 25rb + Tambahan 93rb).
        // Status: Lunas. Kas tidak diubah (ringkasanKas dipreserve).
        const c8AgustusId = "TAG-2026Agustus-C8";
        const c8AgustusIdx = db.tagihan.findIndex(
          (t) => t.id === c8AgustusId ||
                 (normalizeBlok && normalizeBlok(t.blokNo) === "C8" && t.bulan === "Agustus" && t.tahun === "2026") ||
                 (String(t.blokNo || "").trim().toUpperCase() === "C8" && t.bulan === "Agustus" && t.tahun === "2026")
        );
        if (c8AgustusIdx < 0) {
          // Bill belum ada → seed sebagai Lunas (data lama sebelum sistem)
          db.tagihan.push({
            id: c8AgustusId,
            periode: "2026-Agustus",
            bulan: "Agustus",
            tahun: "2026",
            rumahId: "RMH-C8",
            blokNo: "C8",
            pemilik: "Delon",
            kelompokIPL: "IPL + Sampah",
            nominal: 268000,
            jumlahDibayar: 268000,
            potonganDeposit: 0,
            status: "Lunas",
            tglBayar: "2026-08-31",
            metode: "Transfer",
            buktiTransfer: "",
            rincianItems: [
              { nama: "IPL Dasar", nominal: 150000 },
              { nama: "Iuran Sampah", nominal: 25000 },
              { nama: "Tambahan", nominal: 93000 }
            ],
            catatanKhusus: "Koreksi nominal Agustus 2026 (restore setelah DB reset)"
          });
          localStorage.setItem("damour_ipl_db", JSON.stringify(db));
        } else {
          const c8Pl = db.tagihan[c8AgustusIdx];
          // Hanya koreksi nominal/rincian jika salah; JANGAN ubah status (hormati reset admin)
          if (c8Pl.nominal !== 268000 || !Array.isArray(c8Pl.rincianItems) || c8Pl.rincianItems.length === 0) {
            c8Pl.nominal = 268000;
            c8Pl.rincianItems = [
              { nama: "IPL Dasar", nominal: 150000 },
              { nama: "Iuran Sampah", nominal: 25000 },
              { nama: "Tambahan", nominal: 93000 }
            ];
            localStorage.setItem("damour_ipl_db", JSON.stringify(db));
          }
        }
      }
    }

    // PATCH: Koreksi blokNo sesi tersimpan untuk akun admin/ridwan/jamal
    const rawUser = localStorage.getItem("damour_ipl_user");
    if (rawUser) {
      try {
        const uObj = JSON.parse(rawUser);
        const u = (uObj.username || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");
        const b = (uObj.blokNo || "").toUpperCase().trim();
        if (u === "ridwan" || b === "RIDWAN" || (u === "admin" && (!b || b === "-" || b === "ADMIN"))) {
          uObj.blokNo = "C16";
          if (!uObj.name || uObj.name.toUpperCase() === "RIDWAN") uObj.name = "Ridwan";
          localStorage.setItem("damour_ipl_user", JSON.stringify(uObj));
        } else if (u === "jamal" || b === "JAMAL") {
          uObj.blokNo = "C14";
          if (!uObj.name || uObj.name.toUpperCase() === "JAMAL") uObj.name = "Jamal";
          localStorage.setItem("damour_ipl_user", JSON.stringify(uObj));
        }
      } catch (e) {}
    }
  } catch (e) {}

  setupEventListeners();
  initDynamicDatesAndYears();

  // Muat cache lokal dulu (cepat, tanpa internet) supaya UI langsung siap.
  await loadLocalState();

  // KEBUTUHAN: login DULU, splash menyusul. Cek apakah sudah punya sesi login.
  const hasSession = checkAuthSession();

  if (hasSession) {
    // Sudah login sebelumnya → tampilkan splash saat sinkron data terbaru dari Google Sheet, lalu masuk.
    showBootLoading("Menyinkronkan data...", "Mengambil data terbaru dari Google Sheet");
    await loadAppDataWithTimeout();
  } else {
    // BELUM LOGIN → biarkan layar LOGIN tampil dulu (tidak menunggu cloud).
    // Data Google Sheet tetap di-fetch diam-diam di latar belakang (tanpa splash) supaya
    // begitu login berhasil, data sudah siap. Splash sync muncul di handleLoginSubmit.
    loadAppData();
  }

  updateHouseGroupCounts();
  renderDashboard();
  renderMasterUsers();
  renderMasterRumah();
  renderMasterKomponen();
  renderMasterEvent();
  renderSettingTarget();
  renderPerhitunganIPL();
  renderDaftarTagihan();
  renderPengeluaranTable();
  renderKasArusKasTable();
  renderSimulasiInputs();
  renderGenerateTagihanForm();
  runSimulasiIPL();

  hideBootLoading();
});

// Authentication & Role Management
function sanitizeCurrentUser(user) {
  if (!user) return user;
  const u = (user.username || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");
  const b = (user.blokNo || "").toUpperCase().trim();

  // Akun utama pengurus / developer mapping
  if (u === "ridwan" || b === "RIDWAN" || (u === "admin" && (!b || b === "-" || b === "ADMIN"))) {
    user.blokNo = "C16";
    if (!user.name || user.name.toUpperCase() === "RIDWAN") user.name = "Ridwan";
  } else if (u === "jamal" || b === "JAMAL") {
    user.blokNo = "C14";
    if (!user.name || user.name.toUpperCase() === "JAMAL") user.name = "Jamal";
  } else if (b && b !== "-") {
    user.blokNo = normalizeBlok(b);
  }

  // Cross-check dengan appState.users atau DEFAULT_USERS jika blokNo belum terdaftar di rumah
  if (typeof appState !== "undefined" && appState && Array.isArray(appState.users)) {
    const matched = appState.users.find(x => (x.username || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "") === u);
    if (matched && matched.blokNo && matched.blokNo !== "-" && (!user.blokNo || user.blokNo === "-" || user.blokNo.toUpperCase() === u.toUpperCase())) {
      user.blokNo = normalizeBlok(matched.blokNo);
    }
  }

  // Fallback: Cocokkan dengan pemilik rumah jika blokNo belum valid di appState.rumah
  if (typeof appState !== "undefined" && appState && Array.isArray(appState.rumah) && user.blokNo && user.blokNo !== "-") {
    const cleanBlok = normalizeBlok(user.blokNo);
    const houseExists = appState.rumah.some(r => normalizeBlok(r.blokNo) === cleanBlok);
    if (!houseExists && user.name) {
      const houseByOwner = appState.rumah.find(r => (r.pemilik || "").toLowerCase().trim() === user.name.toLowerCase().trim());
      if (houseByOwner) {
        user.blokNo = normalizeBlok(houseByOwner.blokNo);
      }
    }
  }

  return user;
}

function checkAuthSession() {
  const savedUser = localStorage.getItem("damour_ipl_user");
  const loginOverlay = document.getElementById("login-overlay");

  if (savedUser) {
    try {
      currentUser = JSON.parse(savedUser);
      if (currentUser) {
        sanitizeCurrentUser(currentUser);
        localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
      }
      if (loginOverlay) loginOverlay.classList.remove("active");
      updateNavbarProfile();
      applyRolePermissions();
      startRealTimeCloudPolling();

      // Trigger tunggakan alert for house owners on session restore (page reload)
      if (currentUser && currentUser.blokNo && currentUser.blokNo !== "-") {
        setTimeout(() => {
          checkWargaTunggakanAlert(currentUser);
        }, 1200);
      }
      if (window.initFCMAfterLogin) {
        window.initFCMAfterLogin(currentUser);
      }
      if (typeof updateNotificationUI === "function") {
        updateNotificationUI();
      }
      return true;
    } catch (e) {
      console.error("Failed to parse user session", e);
    }
  }

  if (loginOverlay) loginOverlay.classList.add("active");
  return false;
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const rawUser = document.getElementById("login-username").value.trim();
  const rawPass = document.getElementById("login-password").value.trim();
  const uClean = rawUser.toLowerCase().replace(/[^a-z0-9]/g, ""); // "a01", "c16", "c14", "admin", "ridwan", "jamal", "developer"
  const pInput = rawPass.toLowerCase();
  const errBox = document.getElementById("login-error-msg");

  generateAllMissingHouseUsers(true);

  let searchPool = [...DEFAULT_USERS];
  if (appState && Array.isArray(appState.users) && appState.users.length > 0) {
    appState.users.forEach((u) => {
      const idx = searchPool.findIndex((existing) => existing.username.toLowerCase() === u.username.toLowerCase());
      if (idx !== -1) {
        searchPool[idx] = u;
      } else {
        searchPool.push(u);
      }
    });
  }

  const hashedInput = await hashPassword(rawPass);

  let found = searchPool.find((user) => {
    const userClean = user.username.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const userBlokClean = user.blokNo ? user.blokNo.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    const userNameClean = user.name ? user.name.trim().toLowerCase() : "";

    const uMatch =
      userClean === uClean ||
      userBlokClean === uClean ||
      user.username.trim().toLowerCase() === rawUser.toLowerCase() ||
      (rawUser.length >= 3 && userNameClean.includes(rawUser.toLowerCase()));

    if (!uMatch) return false;

    const userPass = user.password ? user.password.trim() : "";
    const pMatch =
      userPass === rawPass ||
      userPass.toLowerCase() === pInput ||
      userPass === hashedInput;

    return pMatch;
  });

  // Dynamic Auto-Creation Fallback for any house block (e.g. C16, C14, A01, etc.)
  if (!found && uClean.length >= 2) {
    const isHouseBlockFormat = /^[a-z0-9]{2,6}$/i.test(uClean);
    const formattedBlok = rawUser.toUpperCase();

    if (!appState) appState = {};
    if (!appState.rumah) appState.rumah = [];

    let existingHouse = appState.rumah.find((r) => normalizeBlok(r.blokNo) === normalizeBlok(formattedBlok));
    
    // Fallback role detection
    let userRole = "warga";
    let userName = `Warga Blok ${formattedBlok}`;
    if (uClean === "admin" || uClean === "ridwan" || uClean === "jamal" || uClean === "c16" || uClean === "c14") {
      userRole = "admin";
      if (uClean === "ridwan" || uClean === "c16") userName = "Ridwan";
      if (uClean === "jamal" || uClean === "c14") userName = "Jamal";
    }

    if (existingHouse) {
      userName = existingHouse.pemilik;
    }

    let userBlok = formattedBlok;
    if (uClean === "admin" || uClean === "ridwan" || formattedBlok === "ADMIN" || formattedBlok === "RIDWAN") {
      userBlok = "C16";
    } else if (uClean === "jamal" || formattedBlok === "JAMAL") {
      userBlok = "C14";
    } else if (formattedBlok.includes("ADMIN")) {
      userBlok = "C16";
    }

    found = {
      username: uClean,
      password: rawPass,
      name: userName,
      blokNo: userBlok,
      role: userRole,
      avatar: userName.charAt(0).toUpperCase(),
      mustChangePassword: false
    };
    sanitizeCurrentUser(found);

    if (!appState.users) appState.users = [];
    const existingUserIdx = appState.users.findIndex((u) => u.username.toLowerCase() === uClean);
    if (existingUserIdx !== -1) {
      appState.users[existingUserIdx] = found;
    } else {
      appState.users.push(found);
    }
    saveState();
  }

  if (found) {
    sanitizeCurrentUser(found);
    currentUser = found;
    localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
    document.getElementById("login-overlay").classList.remove("active");
    if (errBox) errBox.style.display = "none";
    updateNavbarProfile();
    applyRolePermissions();
    startRealTimeCloudPolling();
    // FCM Push Notification: daftarkan token setelah login sukses
    if (window.initFCMAfterLogin) window.initFCMAfterLogin(found);

    // Catat aktivitas login ke Google Sheet lewat fast-path (tetap tampilkan loading agar user yakin terhubung)
    const loginLog = addAuditLog("Login System", `User ${found.name} (${found.username}) berhasil login`);
    saveState({ skipCloudSync: true });
    showBootLoading("Menyinkronkan data...", "Menyiapkan sesi & mencatat login");
    await syncAuditLogFast(loginLog);
    hideBootLoading();

    const savedView = localStorage.getItem("damour_last_view") || "dashboard";
    showView(savedView);

    const isDefaultPass =
      found.password === "damour123" ||
      found.password === "warga123" ||
      found.mustChangePassword === true;

    if (isDefaultPass) {
      // Password default: wajib ganti password dulu.
      // Popup tunggakan akan muncul otomatis SETELAH password berhasil disimpan.
      setTimeout(() => {
        openChangePasswordModal(true);
      }, 600);
    } else if (found.blokNo && found.blokNo !== "-") {
      // Show tunggakan alert for house owners after login
      setTimeout(() => {
        checkWargaTunggakanAlert(found);
      }, 800);
    }
  } else {
    if (errBox) {
      errBox.textContent = "Username atau password salah. Silakan periksa kembali.";
      errBox.style.display = "block";
    }
  }
}

function openChangePasswordModal(isFirstTime = false) {
  document.getElementById("form-new-password").value = "";
  document.getElementById("form-confirm-password").value = "";
  const errBox = document.getElementById("change-pwd-err");
  if (errBox) errBox.style.display = "none";

  const subtitle = document.getElementById("change-pwd-subtitle");
  if (subtitle) {
    subtitle.textContent = isFirstTime
      ? "Ini adalah login pertama Anda (menggunakan password default: damour123). Demi keamanan akun Anda, silakan buat password baru sekarang."
      : "Silakan masukkan password baru untuk akun Anda.";
  }

  openModal("modal-change-password");
}

function saveNewPassword() {
  const newPass = document.getElementById("form-new-password").value.trim();
  const confirmPass = document.getElementById("form-confirm-password").value.trim();
  const errBox = document.getElementById("change-pwd-err");

  if (!newPass) {
    if (errBox) {
      errBox.textContent = "Password baru tidak boleh kosong.";
      errBox.style.display = "block";
    }
    return;
  }

  if (newPass.length < 4) {
    if (errBox) {
      errBox.textContent = "Password minimal 4 karakter.";
      errBox.style.display = "block";
    }
    return;
  }

  if (newPass !== confirmPass) {
    if (errBox) {
      errBox.textContent = "Konfirmasi password tidak cocok. Mohon ulangi.";
      errBox.style.display = "block";
    }
    return;
  }

  if (!currentUser) return;

  currentUser.password = newPass;
  currentUser.mustChangePassword = false;
  localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));

  if (!appState.users) appState.users = [];
  const idx = appState.users.findIndex((u) => u.username.toLowerCase() === currentUser.username.toLowerCase());
  if (idx !== -1) {
    appState.users[idx].password = newPass;
    appState.users[idx].mustChangePassword = false;
  } else {
    appState.users.push({
      ...currentUser,
      password: newPass,
      mustChangePassword: false
    });
  }

  saveState();
  closeModal("modal-change-password");
  alert("Password Anda berhasil diperbarui! Silakan gunakan password baru ini untuk login berikutnya.");

  // Setelah ganti password default, tampilkan popup tunggakan warga (jika ada tagihan belum lunas)
  maybeShowTunggakanAfterPasswordFlow();
}

function closeChangePasswordModal() {
  closeModal("modal-change-password");
  // Biarpun password default tidak diganti (ditutup/skip),
  // popup tunggakan tetap muncul untuk seluruh warga yang punya tagihan belum lunas
  maybeShowTunggakanAfterPasswordFlow();
}

function maybeShowTunggakanAfterPasswordFlow() {
  if (currentUser && currentUser.blokNo && currentUser.blokNo !== "-") {
    setTimeout(() => {
      checkWargaTunggakanAlert(currentUser);
    }, 500);
  }
}

function quickLoginDemo(roleType) {
  const usersList = (appState && appState.users) ? appState.users : DEFAULT_USERS;
  const target = usersList.find((u) => u.role === roleType) || DEFAULT_USERS.find((u) => u.role === roleType);

  if (target) {
    currentUser = target;
    localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
    document.getElementById("login-overlay").classList.remove("active");
    updateNavbarProfile();
    applyRolePermissions();
    const savedView = localStorage.getItem("damour_last_view") || "dashboard";
    showView(savedView);
  }
}

function handleLogout() {
  if (confirm("Apakah Anda yakin ingin keluar (logout)?")) {
    localStorage.removeItem("damour_ipl_user");
    currentUser = null;
    location.reload();
  }
}

function toggleUserDropdown(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById("user-dropdown-menu");
  if (menu) {
    menu.style.display = menu.style.display === "none" || !menu.style.display ? "block" : "none";
  }
  const notifMenu = document.getElementById("notif-dropdown-menu");
  if (notifMenu) notifMenu.style.display = "none";
}

function toggleNotifDropdown(e) {
  if (e) e.stopPropagation();
  const notifMenu = document.getElementById("notif-dropdown-menu");
  if (notifMenu) {
    notifMenu.style.display = notifMenu.style.display === "none" || !notifMenu.style.display ? "block" : "none";
  }
  const userMenu = document.getElementById("user-dropdown-menu");
  if (userMenu) userMenu.style.display = "none";
}

function filterVerifikasiTagihan() {
  showView("daftar-tagihan");
  const statusFilter = document.getElementById("filter-tagihan-status");
  if (statusFilter) {
    statusFilter.value = "Menunggu Verifikasi";
    renderDaftarTagihan();
  }
}

function updateAdminNotifications() {
  if (!appState || !appState.tagihan) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const pendingVerifications = appState.tagihan.filter((t) => t.status === "Menunggu Verifikasi" && t.id !== "TAG-2026September-C5");
  const count = pendingVerifications.length;

  // 1. Sidebar Badge on "Daftar Tagihan"
  const navBadge = document.getElementById("nav-tagihan-badge");
  if (navBadge) {
    if (isAdmin && count > 0) {
      navBadge.textContent = count;
      navBadge.style.display = "inline-block";
    } else {
      navBadge.style.display = "none";
    }
  }

  // 2. Navbar Notification Bell Badge & Dropdown
  const bellBadge = document.getElementById("notif-badge-count");
  const notifDropdownCount = document.getElementById("notif-dropdown-count");
  const notifListContainer = document.getElementById("notif-list-container");

  if (bellBadge) {
    if (isAdmin && count > 0) {
      bellBadge.textContent = count;
      bellBadge.style.display = "inline-block";
    } else {
      bellBadge.style.display = "none";
    }
  }

  if (notifDropdownCount) {
    notifDropdownCount.textContent = `${count} Baru`;
  }

  if (notifListContainer) {
    if (count === 0) {
      notifListContainer.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 1.25rem 0.5rem; font-size: 0.8rem;">
          <i class="ri-checkbox-circle-line" style="font-size: 1.5rem; color: var(--success); display: block; margin-bottom: 0.25rem;"></i>
          Semua pembayaran telah diverifikasi
          <button class="btn btn-outline btn-sm" style="font-size: 0.7rem; padding: 0.25rem 0.6rem; margin-top: 0.75rem; width: 100%;" onclick="pullCloudAndNotify()"><i class="ri-refresh-line"></i> Segarkan dari Google Sheet</button>
        </div>`;
    } else {
      notifListContainer.innerHTML = pendingVerifications.map((t) => {
        const nomBill = parseFloat(t.nominal) || 0;
        const nomPaid = parseFloat(t.jumlahDibayar) || nomBill;
        const isDiff = nomPaid !== nomBill && nomPaid > 0;
        let amountText = `${formatRp(nomBill)}`;
        if (isDiff) {
          amountText = `<span style="text-decoration: line-through; color: var(--text-muted); font-size: 0.72rem;">${formatRp(nomBill)}</span> <span style="font-weight: 700; color: #2563eb;">${formatRp(nomPaid)}</span>`;
        } else if (nomPaid > 0) {
          amountText = `<span style="font-weight: 700; color: #2563eb;">${formatRp(nomPaid)}</span>`;
        }

        return `
          <div style="background: #f8fafc; border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 0.6rem 0.75rem; display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; transition: background 0.15s;">
            <div style="cursor: pointer; flex-grow: 1;" onclick="openVerifikasiModal('${t.id}')" title="Klik untuk cek bukti & verifikasi">
              <div style="font-weight: 700; font-size: 0.85rem; color: var(--text-main);">${t.blokNo} - ${t.pemilik}</div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">${t.bulan || ""} ${t.tahun || ""} • ${amountText}</div>
            </div>
            <button class="btn btn-success btn-sm" style="font-size: 0.7rem; padding: 0.25rem 0.6rem; flex-shrink: 0;" onclick="openVerifikasiModal('${t.id}')" title="Verifikasi Pembayaran">
              <i class="ri-check-double-line"></i> Verifikasi
            </button>
          </div>
        `;
      }).join("");
    }
  }

  // 3. Dashboard Priority Banner
  const dashBanner = document.getElementById("dashboard-verifikasi-banner");
  const bannerTitle = document.getElementById("verifikasi-banner-title");
  const bannerDesc = document.getElementById("verifikasi-banner-desc");

  if (dashBanner) {
    if (isAdmin && count > 0) {
      dashBanner.style.display = "flex";
      if (bannerTitle) bannerTitle.textContent = `Ada ${count} Pembayaran Warga Menunggu Verifikasi!`;
      if (bannerDesc) bannerDesc.textContent = `Warga telah mengunggah bukti bayar. Klik tombol di samping untuk langsung memeriksa & verifikasi agar masuk Kas.`;
    } else {
      dashBanner.style.display = "none";
    }
  }
}

// Close dropdowns on outside click
window.addEventListener("click", () => {
  const notifMenu = document.getElementById("notif-dropdown-menu");
  if (notifMenu) notifMenu.style.display = "none";
  const userMenu = document.getElementById("user-dropdown-menu");
  if (userMenu) userMenu.style.display = "none";
});

function updateNavbarProfile() {
  if (!currentUser) return;

  const avatarEl = document.getElementById("nav-user-avatar");
  const nameEl = document.getElementById("nav-user-name");
  const roleEl = document.getElementById("nav-user-role");

  if (avatarEl) avatarEl.textContent = currentUser.avatar || currentUser.name.charAt(0);
  if (nameEl) nameEl.textContent = `${currentUser.name}${currentUser.blokNo && currentUser.blokNo !== "-" ? ` (${currentUser.blokNo})` : ""}`;
  if (roleEl) {
    if (currentUser.role === "admin") {
      roleEl.textContent = "Admin Warga";
      roleEl.className = "badge badge-success";
    } else if (currentUser.role === "developer") {
      roleEl.textContent = "IPL Developer";
      roleEl.className = "badge badge-secondary";
    } else {
      roleEl.textContent = "Warga";
      roleEl.className = "badge badge-warning";
    }
  }

  updateAdminNotifications();
}

function applyRolePermissions() {
  const isAdmin = currentUser && currentUser.role === "admin";
  const isWarga = currentUser && currentUser.role === "warga";

  document.querySelectorAll(".role-admin-only").forEach((el) => {
    if (isAdmin) {
      el.style.display = "";
    } else {
      el.style.display = "none";
    }
  });

  // Aksi super-admin (reset default dll) hanya untuk Ridwan / C16
  document.querySelectorAll(".superadmin-only").forEach((el) => {
    if (isSuperAdmin()) {
      el.style.display = "";
    } else {
      el.style.display = "none";
    }
  });

  // Show/hide Tagihan Saya nav item for users connected to a house
  const tsNavItem = document.getElementById("nav-tagihan-saya-item");
  if (tsNavItem) {
    const hasHouse = currentUser && currentUser.blokNo && currentUser.blokNo !== "-";
    tsNavItem.style.display = hasHouse ? "flex" : "none";
  }

  renderMasterUsers();
  renderMasterRumah();
  renderMasterKomponen();
  renderMasterEvent();
  renderPerhitunganIPL();
  renderDaftarTagihan();
  renderPengeluaranTable();
}

/* ==========================================================================
   USER MANAGEMENT & AUTOMATIC WARGA HOUSE ACCOUNT GENERATION
   ========================================================================== */
function generateAllMissingHouseUsers(isSilent = false) {
  if (!appState || !appState.rumah) return;
  if (!appState.users) appState.users = [...DEFAULT_USERS];

  // Purge any accounts created for Developer houses or accounts with name "Developer" (except central developer account)
  appState.users = appState.users.filter((u) => {
    if (u.username === "developer" && u.role === "developer") return true;

    if (u.name && u.name.trim().toLowerCase() === "developer") return false;

    if (u.blokNo && u.blokNo !== "-") {
      const house = appState.rumah.find((r) => r.blokNo === u.blokNo);
      if (house && house.kelompokIPL === "IPL Developer") return false;
    }

    return true;
  });

  let addedCount = 0;

  appState.rumah.forEach((r) => {
    // EXCLUDE Developer houses! (Developer uses 1 single 'developer' account)
    if (r.kelompokIPL === "IPL Developer") return;

    const bClean = r.blokNo.trim().toLowerCase();
    
    // Check if user already exists for this house block or username
    const exists = appState.users.some(
      (u) =>
        u.username.trim().toLowerCase() === bClean ||
        (u.blokNo && u.blokNo.trim().toLowerCase() === bClean)
    );

    if (!exists) {
      appState.users.push({
        username: bClean,
        password: "damour123",
        name: r.pemilik,
        blokNo: r.blokNo,
        role: "warga",
        avatar: r.pemilik.charAt(0).toUpperCase(),
        mustChangePassword: true
      });
      addedCount++;
    }
  });

  saveState();
  renderMasterUsers();

  if (!isSilent) {
    if (addedCount > 0) {
      alert(`Berhasil membuat ${addedCount} akun warga baru (Default: damour123).`);
    } else {
      alert("Seluruh rumah warga terdaftar sudah mempunyai akun masing-masing.");
    }
  }
}

function renderMasterUsers() {
  if (!appState || !appState.users) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const tbody = document.getElementById("master-users-tbody");
  if (tbody) {
    tbody.innerHTML = appState.users
      .map((u) => {
        let badge = `<span class="badge badge-warning">Warga biasa</span>`;
        if (u.role === "admin") badge = `<span class="badge badge-success">👑 Admin Pengurus</span>`;
        if (u.role === "developer") badge = `<span class="badge badge-secondary">🏗️ IPL Developer (1 Akun)</span>`;

        return `
          <tr>
            <td><strong>${u.username}</strong></td>
            <td>${u.name}</td>
            <td><strong>${u.blokNo || "-"}</strong></td>
            <td>${badge}</td>
            ${
              isAdmin
                ? `<td>
                    <button class="btn btn-outline btn-sm" onclick="editUser('${u.username}')" title="Edit Akun & Role"><i class="ri-edit-line"></i> Edit</button>
                    ${u.username !== "admin" ? `<button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deleteUser('${u.username}')" title="Hapus Akun"><i class="ri-delete-bin-line"></i></button>` : ""}
                  </td>`
                : ""
            }
          </tr>
        `;
      })
      .join("");
  }
}

function openAddUserModal() {
  populateUserBlokDropdown();
  document.getElementById("form-user-old-username").value = "";
  document.getElementById("form-user-username").value = "";
  document.getElementById("form-user-password").value = "damour123";
  document.getElementById("form-user-name").value = "";
  document.getElementById("form-user-role").value = "warga";
  document.getElementById("modal-user-title").textContent = "Tambah Akun User Baru";
  openModal("modal-user");
}

function editUser(username) {
  const u = appState.users.find((user) => user.username === username);
  if (!u) return;

  populateUserBlokDropdown();
  document.getElementById("form-user-old-username").value = u.username;
  document.getElementById("form-user-username").value = u.username;
  document.getElementById("form-user-password").value = u.password;
  document.getElementById("form-user-name").value = u.name;
  document.getElementById("form-user-blok").value = u.blokNo || "-";
  document.getElementById("form-user-role").value = u.role;
  document.getElementById("modal-user-title").textContent = `Edit Akun User: ${u.username}`;
  openModal("modal-user");
}

function populateUserBlokDropdown() {
  const sel = document.getElementById("form-user-blok");
  if (!sel || !appState || !appState.rumah) return;

  let html = `<option value="-">Tanpa Rumah (Umum / Dev)</option>`;
  html += appState.rumah.map((r) => `<option value="${r.blokNo}">${r.blokNo} - ${r.pemilik} (${r.kelompokIPL})</option>`).join("");
  sel.innerHTML = html;
}

function saveUser() {
  const oldUsername = document.getElementById("form-user-old-username").value;
  const username = document.getElementById("form-user-username").value.trim().toLowerCase();
  const password = document.getElementById("form-user-password").value.trim() || "damour123";
  const name = document.getElementById("form-user-name").value.trim();
  const blokNo = document.getElementById("form-user-blok").value;
  const role = document.getElementById("form-user-role").value;

  if (!username || !name) {
    alert("Username dan nama pengguna wajib diisi.");
    return;
  }

  if (oldUsername) {
    const idx = appState.users.findIndex((u) => u.username === oldUsername);
    if (idx !== -1) {
      appState.users[idx] = {
        ...appState.users[idx],
        username,
        password,
        name,
        blokNo,
        role,
        avatar: name.charAt(0).toUpperCase()
      };
    }
  } else {
    const exists = appState.users.some((u) => u.username === username);
    if (exists) {
      alert("Username tersebut sudah digunakan. Pilih username lain.");
      return;
    }

    appState.users.push({
      username,
      password,
      name,
      blokNo,
      role,
      avatar: name.charAt(0).toUpperCase(),
      mustChangePassword: password === "damour123"
    });
  }

  saveState();
  closeModal("modal-user");
  renderMasterUsers();
  alert(`Berhasil menyimpan akun user "${username}" dengan role ${role}!`);
}

function deleteUser(username) {
  if (username === "admin") {
    alert("Akun admin utama tidak boleh dihapus.");
    return;
  }
  if (confirm(`Apakah Anda yakin ingin menghapus akun user "${username}"?`)) {
    appState.users = appState.users.filter((u) => u.username !== username);
    saveState();
    renderMasterUsers();
  }
}

// Dynamic Year & Date Populator
function initDynamicDatesAndYears() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const currentMonthName = MONTH_NAMES[currentMonthIdx];
  const todayIso = now.toISOString().split("T")[0];

  const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1, currentYear + 2];
  
  const yearSelectIds = [
    "perhitungan-tahun-select",
    "gen-tahun",
    "filter-tagihan-tahun",
    "filter-pgl-tahun",
    "filter-kas-tahun",
    "laporan-tahun",
    "form-rumah-kelompok-mulai-tahun"
  ];

  yearSelectIds.forEach((id) => {
    const sel = document.getElementById(id);
    if (sel) {
      const isFilter = id.startsWith("filter-");
      let html = isFilter ? `<option value="Semua">Semua Tahun</option>` : "";
      html += years.map((y) => `<option value="${y}" ${y === currentYear ? "selected" : ""}>${y}</option>`).join("");
      sel.innerHTML = html;
      sel.value = currentYear.toString();
    }
  });

  const monthSelectIds = [
    "gen-bulan",
    "filter-tagihan-bulan",
    "filter-pgl-bulan",
    "filter-kas-bulan",
    "laporan-bulan"
  ];

  monthSelectIds.forEach((id) => {
    const sel = document.getElementById(id);
    if (sel) {
      sel.value = currentMonthName;
    }
  });

  const dateInputIds = ["gen-tanggal", "bayar-form-tanggal", "form-pgl-tanggal", "rekon-tanggal"];
  dateInputIds.forEach((id) => {
    const inp = document.getElementById(id);
    if (inp) inp.value = todayIso;
  });

  updatePerhitunganMonthDropdown();
}

function updatePerhitunganMonthDropdown() {
  const yearSelect = document.getElementById("perhitungan-tahun-select");
  const monthSelect = document.getElementById("perhitungan-month-select");
  if (!yearSelect || !monthSelect) return;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthName = MONTH_NAMES[now.getMonth()];

  const selYear = yearSelect.value || currentYear;
  monthSelect.innerHTML = MONTH_NAMES.map(
    (m) => `<option value="${selYear}-${m}" ${m === currentMonthName ? "selected" : ""}>${m} ${selYear}</option>`
  ).join("");
}

const DEFAULT_GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbwICmNOy_eR3mFU4Qis84w3Cqs4Y8VU-b3CULlR4c-Y_MqxjrusBQQ4skZXkmsnN2k0CA/exec";

function getGoogleSheetUrl() {
  if (appState && appState.settings && appState.settings.googleSheetApiUrl) {
    const url = appState.settings.googleSheetApiUrl.trim();
    if (url && url.startsWith("http") && !url.includes("EXAMPLE")) return url;
  }
  const savedUrl = localStorage.getItem("damour_ipl_gs_url");
  if (savedUrl && savedUrl.startsWith("http") && !savedUrl.includes("EXAMPLE")) return savedUrl;
  return DEFAULT_GOOGLE_SHEET_URL;
}

let lastSyncTimeString = "";

function updateStorageBadge(status, text) {
  const badge = document.getElementById("gs-storage-badge");
  const badgeText = document.getElementById("gs-storage-text");
  if (!badge || !badgeText) return;

  badge.style.cursor = "pointer";
  badge.title = "Klik untuk Buka Pengaturan / Sambungkan Google Sheet API";
  badge.onclick = () => {
    const currentUrl = getGoogleSheetUrl();
    if (!currentUrl) {
      const inputUrl = prompt("Perangkat / Browser ini belum terhubung ke Google Sheet API online.\n\nSilakan masukkan/tempel URL Google Apps Script Web App API Anda:");
      if (inputUrl && inputUrl.trim().startsWith("http")) {
        const cleanUrl = inputUrl.trim();
        localStorage.setItem("damour_ipl_gs_url", cleanUrl);
        if (!appState) appState = {};
        if (!appState.settings) appState.settings = {};
        appState.settings.googleSheetApiUrl = cleanUrl;
        saveState();
        manualSyncGoogleSheet();
      }
      return;
    }

    if (currentUser && currentUser.role === "admin") {
      showView("pengaturan");
    } else {
      alert(`Penyimpanan Utama: Google Sheet Online.\nURL: ${currentUrl}\n\nData tersinkron otomatis secara real-time.`);
    }
  };

  const now = new Date();
  const timeStr = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

  if (status === "connected") {
    cloudSyncStatus = "connected";
    lastSyncTimeString = timeStr;
    badge.style.background = "#dcfce7";
    badge.style.color = "#15803d";
    badge.style.borderColor = "#86efac";
    badgeText.textContent = text || `Terakhir sinkron: ${timeStr}`;
  } else if (status === "syncing") {
    cloudSyncStatus = "syncing";
    badge.style.background = "#e0f2fe";
    badge.style.color = "#0369a1";
    badge.style.borderColor = "#bae6fd";
    badgeText.textContent = text || "Syncing ke Google Sheet...";
  } else {
    cloudSyncStatus = "offline";
    badge.style.background = "#fef9c3";
    badge.style.color = "#a16207";
    badge.style.borderColor = "#fde047";
    badgeText.textContent = text || (lastSyncTimeString ? `Sinkron Gagal (Terakhir: ${lastSyncTimeString})` : "Cache Lokal (Set URL di Settings)");
  }
}

async function manualSyncGoogleSheet() {
  if (!currentUser || currentUser.role !== "admin") {
    alert("Akses Ditolak: Hanya Admin / Pengurus yang dapat melakukan sinkronisasi & penulisan ke Google Spreadsheet pusat.");
    return;
  }

  const activeUrl = getGoogleSheetUrl();
  if (!activeUrl) {
    alert("URL Google Apps Script API belum di-set. Silakan atur di menu Pengaturan terlebih dahulu.");
    showView("pengaturan");
    return;
  }

  updateStorageBadge("syncing", "Menyimpulkan & Menyinkronkan (GET -> Merge -> POST)...");

  try {
    // 1. GET live cloud data
    const res = await fetch(activeUrl);
    const cloudData = await res.json();

    if (cloudData && typeof cloudData === "object") {
      if (!appState) appState = {};

      // 2. MERGE cloud data safely with local state
      if (Array.isArray(cloudData.rumah) && cloudData.rumah.length > 0) appState.rumah = cloudData.rumah;
      if (Array.isArray(cloudData.tagihan)) {
        // Merge aman dua arah: promosi pembayaran baru dari cloud, tanpa membuang data lokal
        mergeCloudTagihanIntoLocal(cloudData.tagihan);
        const sepC5 = (appState.tagihan || []).find((t) => t.id === "TAG-2026September-C5");
        if (sepC5 && sepC5.status !== "Lunas") {
          sepC5.status = "Menunggu Pembayaran";
          sepC5.buktiTransfer = "";
          sepC5.tglBayar = "-";
          sepC5.metode = "-";
          sepC5.jumlahDibayar = 0;
        }
      }
      if (Array.isArray(cloudData.pengeluaran)) appState.pengeluaran = cloudData.pengeluaran;
      if (Array.isArray(cloudData.pemasukanLain)) appState.pemasukanLain = cloudData.pemasukanLain;
      if (Array.isArray(cloudData.komponenIPL) && cloudData.komponenIPL.length > 0) appState.komponenIPL = cloudData.komponenIPL;
      if (Array.isArray(cloudData.masterEvent) && cloudData.masterEvent.length > 0) appState.masterEvent = cloudData.masterEvent;
      if (Array.isArray(cloudData.users) && cloudData.users.length > 0) appState.users = cloudData.users;
      if (Array.isArray(cloudData.targetIPL) && cloudData.targetIPL.length > 0) appState.targetIPL = cloudData.targetIPL;
      if (Array.isArray(cloudData.auditLog)) appState.auditLog = cloudData.auditLog;
      if (cloudData.ringkasanKas && typeof cloudData.ringkasanKas === "object") appState.ringkasanKas = cloudData.ringkasanKas;
    }

    parseNestedJsonFields();
    ensureMasterRumahState();
    ensureMasterKomponenState();
    ensureMasterEventState();
    ensureMasterTargetIPLState();
    setPrepaidLunasBills();
    getCalculatedKasBalance();
    saveState();

    // 3. POST clean merged state back to Google Sheet (sinkronisasi penuh admin)
    const payload = getCleanPayloadForGoogleSheet(appState, { forceReplace: true });
    await fetch(activeUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    const now = new Date();
    const timeStr = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    updateStorageBadge("connected", `Terakhir sinkron: ${timeStr}`);
    
    // Refresh current UI
    const currentView = localStorage.getItem("damour_last_view") || "dashboard";
    showView(currentView);

    alert(`Sinkronisasi Manual Berhasil!\nData Google Spreadsheet telah diperbarui (Terakhir sinkron: ${timeStr})`);
  } catch (err) {
    console.error("Gagal sinkron manual:", err);
    updateStorageBadge("offline", "Sinkron Manual Gagal");
    alert("Sinkronisasi Manual Gagal. Periksa koneksi internet atau pastikan URL Apps Script di-set ke 'Anyone' (Siapa Saja).");
  }
}

function autoUpdateMenunggakStatus() {
  if (!appState || !appState.tagihan) return;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();

  appState.tagihan.forEach((t) => {
    if (!t) return;
    if (t.status === "Menunggu Pembayaran") {
      t.buktiTransfer = "";
    }

    if (t.status === "Lunas" || t.status === "Menunggu Verifikasi") return;

    let billYear = parseInt(t.tahun, 10) || currentYear;
    let billMonthIdx = MONTH_NAMES.indexOf(t.bulan);

    if (billMonthIdx === -1 && t.periode && t.periode.includes("-") && !t.periode.includes("T")) {
      const parts = t.periode.split("-");
      const pYear = parseInt(parts[0], 10);
      if (!isNaN(pYear)) billYear = pYear;
      const pMonthIdx = MONTH_NAMES.indexOf(parts[1]);
      if (pMonthIdx !== -1) billMonthIdx = pMonthIdx;
    }

    if (billMonthIdx === -1) billMonthIdx = currentMonthIdx;

    const isPastPeriod = billYear < currentYear || (billYear === currentYear && billMonthIdx < currentMonthIdx);

    if (isPastPeriod) {
      t.status = "Menunggak";
    } else {
      t.status = "Menunggu Pembayaran";
    }
  });
}

function getWargaTunggakanSummary() {
  if (!appState || !appState.tagihan) return [];

  autoUpdateMenunggakStatus();

  const rumahMap = {};

  appState.tagihan.forEach((t) => {
    if (t.status === "Menunggak") {
      const blokClean = normalizeBlok(t.blokNo);
      if (!rumahMap[blokClean]) {
        rumahMap[blokClean] = {
          blokNo: t.blokNo,
          pemilik: t.pemilik,
          jumlahBulan: 0,
          totalTunggakan: 0,
          bulanList: []
        };
      }
      rumahMap[blokClean].jumlahBulan += 1;
      rumahMap[blokClean].totalTunggakan += (parseFloat(t.nominal) || 0);
      rumahMap[blokClean].bulanList.push(`${t.bulan} ${t.tahun}`);
    }
  });

  return Object.values(rumahMap);
}

// Load App Data with GOOGLE SPREADSHEET as PRIMARY STORAGE
// ==================== BOOT LOADING SPLASH ====================
function setBootStatus(text, sub) {
  const st = document.getElementById("boot-status");
  const sb = document.getElementById("boot-sub");
  if (st && text) st.textContent = text;
  if (sb && sub !== undefined) sb.textContent = sub;
}

function showBootLoading(text) {
  const el = document.getElementById("boot-loading");
  if (text) setBootStatus(text);
  if (el) {
    el.style.display = "flex";
    el.classList.remove("hidden");
  }
}

function hideBootLoading() {
  const el = document.getElementById("boot-loading");
  if (!el) return;
  el.classList.add("hidden");
  setTimeout(() => { el.style.display = "none"; }, 400);
}

// Tunggu sinkronisasi selesai menuju status HIJAU (connected) sebelum masuk halaman utama.
// Jika Google Sheet offline/lambat lebih dari maxWaitMs, tetap lanjut (dari cache lokal).
async function waitForSyncConnected(maxWaitMs = 10000) {
  showBootLoading("Menyinkronkan data...", "Menunggu koneksi Google Sheet selesai");
  updateStorageBadge("syncing", "Menyinkronkan data terbaru...");

  // Pastikan ada sinkron yang sedang berjalan:
  // ambil alih kiriman tertunda (audit login dll.) menjadi POST langsung, tanpa duplikat.
  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }
  autoSyncToGoogleSheet(true, { skipPreMerge: true });

  const started = Date.now();
  while (cloudSyncStatus !== "connected") {
    if (cloudSyncStatus === "offline") {
      setBootStatus("Tidak terhubung", "Data tersimpan di perangkat. Akan tersinkron otomatis saat online kembali.");
      break;
    }
    if (Date.now() - started > maxWaitMs) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  hideBootLoading();
}

// Jalankan sinkron cloud, tapi batasi waktu tunggu.
// Kalau Google Sheet terlalu lambat/gagal, lanjut dari cache lokal setelah timeoutMs.
async function loadAppDataWithTimeout(timeoutMs = 10000) {
  let done = false;
  const finish = loadAppData()
    .then(() => { done = true; })
    .catch((e) => { console.error("loadAppData error:", e); done = true; });

  await Promise.race([
    finish,
    new Promise((resolve) => setTimeout(() => {
      if (!done) {
        console.warn("Google Sheet lambat/tidak terjangkau → lanjut dari cache lokal.");
        updateStorageBadge("offline", "Cache Lokal (Google Sheet lambat)");
        setBootStatus("Memakai data tersimpan", "Google Sheet lambat, data terakhir yang tersimpan dipakai");
      }
      resolve();
    }, timeoutMs))
  ]);
}

// Muat state dari cache lokal (data.json + localStorage) dengan CEPAT, tanpa menyentuh cloud.
// Dipanggil saat boot agar UI langsung tampil; Google Sheet di-fetch belakangan (latar belakang).
async function loadLocalState() {
  let jsonBackup = null;
  try {
    const res = await fetch("data.json");
    jsonBackup = await res.json();
  } catch (err) {
    console.error("Error loading data.json:", err);
  }

  // 1. Check primary local cache
  const saved = localStorage.getItem("damour_ipl_db");
  if (saved) {
    try {
      appState = JSON.parse(saved);
    } catch (e) {
      console.error("Primary LocalStorage cache corrupted:", e);
    }
  }

  // 1b. Secondary Layer Fallback: If primary cache failed/empty, try damour_ipl_db_backup!
  if (!appState || !appState.rumah || appState.rumah.length === 0) {
    const backupSaved = localStorage.getItem("damour_ipl_db_backup");
    if (backupSaved) {
      try {
        appState = JSON.parse(backupSaved);
        console.warn("RECOVERY: Main LocalStorage cache empty/corrupted. Successfully restored from secondary backup (damour_ipl_db_backup)!");
      } catch (e) {
        console.error("Secondary LocalStorage backup also corrupted:", e);
      }
    }
  }

  if (!appState || !appState.rumah || appState.rumah.length === 0) {
    // Jangan sampai auditLog (jejak siapa yang reset) ikut hilang saat fallback ke data.json
    const preservedAudit = (appState && Array.isArray(appState.auditLog) && appState.auditLog.length > 0)
      ? appState.auditLog
      : null;
    appState = jsonBackup;
    if (preservedAudit) {
      appState.auditLog = preservedAudit;
    }
  }

  if (!appState) appState = {};
  if (!appState.rumah) appState.rumah = [];
  if (!appState.tagihan) appState.tagihan = [];
  if (!appState.pengeluaran) appState.pengeluaran = [];
  if (!appState.pemasukanLain) appState.pemasukanLain = [];
  if (!appState.ringkasanKas) appState.ringkasanKas = { kasSaatIni: 0, masuk: 0, keluar: 0, selisih: 0 };

  parseNestedJsonFields();
}

async function loadAppData() {
  await loadLocalState();

  // 2. PRIMARY DATA SOURCE: FETCH LIVE FROM GOOGLE SPREADSHEET API FIRST
  const activeUrl = getGoogleSheetUrl();
  if (activeUrl) {
    updateStorageBadge("syncing", "Memuat data Google Sheet...");
    setBootStatus("Menyinkronkan data...", "Mengambil data terbaru dari Google Sheet");
    try {
      const cloudRes = await fetch(activeUrl);
      const cloudData = await cloudRes.json();
      if (cloudData && typeof cloudData === "object") {
        if (!appState) appState = {};

        // Merge cloud data safely instead of blind total overwrite
        if (Array.isArray(cloudData.rumah) && cloudData.rumah.length > 0) appState.rumah = cloudData.rumah;
        if (Array.isArray(cloudData.tagihan)) {
          // Merge aman dua arah: promosi pembayaran baru dari cloud, tanpa membuang data lokal
          mergeCloudTagihanIntoLocal(cloudData.tagihan);
          const sepC5 = (appState.tagihan || []).find((t) => t.id === "TAG-2026September-C5");
          if (sepC5 && sepC5.status !== "Lunas") {
            sepC5.status = "Menunggu Pembayaran";
            sepC5.buktiTransfer = "";
            sepC5.tglBayar = "-";
            sepC5.metode = "-";
            sepC5.jumlahDibayar = 0;
          }

          // PATCH: Koreksi C8 Agustus 2026 — nominal harus 268.000, status Lunas
          const c8AgCloud = (appState.tagihan || []).find(
            (t) => t.id === "TAG-2026Agustus-C8" ||
                   (String(t.blokNo || "").trim().toUpperCase() === "C8" && t.bulan === "Agustus" && t.tahun === "2026")
          );
          if (c8AgCloud) {
            // Hanya koreksi nominal/rincian jika salah; JANGAN ubah status (hormati reset admin)
            if (c8AgCloud.nominal !== 268000 || !Array.isArray(c8AgCloud.rincianItems) || c8AgCloud.rincianItems.length === 0) {
              c8AgCloud.nominal = 268000;
              c8AgCloud.rincianItems = [
                { nama: "IPL Dasar", nominal: 150000 },
                { nama: "Iuran Sampah", nominal: 25000 },
                { nama: "Tambahan", nominal: 93000 }
              ];
            }
          } else {
            // Jika tidak ada sama sekali di cloud, sisipkan sebagai seed
            (appState.tagihan || []).push({
              id: "TAG-2026Agustus-C8",
              periode: "2026-Agustus",
              bulan: "Agustus",
              tahun: "2026",
              rumahId: "RMH-C8",
              blokNo: "C8",
              pemilik: "Delon",
              kelompokIPL: "IPL + Sampah",
              nominal: 268000,
              jumlahDibayar: 268000,
              potonganDeposit: 0,
              status: "Lunas",
              tglBayar: "2026-08-31",
              metode: "Transfer",
              buktiTransfer: "",
              rincianItems: [
                { nama: "IPL Dasar", nominal: 150000 },
                { nama: "Iuran Sampah", nominal: 25000 },
                { nama: "Tambahan", nominal: 93000 }
              ],
              catatanKhusus: "Koreksi nominal Agustus 2026 (restore setelah DB reset)"
            });
          }
        }
        // Protect pengeluaran: only overwrite if cloud has MORE entries (avoid wiping local entries)
        if (Array.isArray(cloudData.pengeluaran)) {
          const localPgl = appState.pengeluaran || [];
          if (cloudData.pengeluaran.length >= localPgl.length) {
            appState.pengeluaran = cloudData.pengeluaran;
          } else {
            // Merge: keep local items not in cloud (by id)
            const cloudPglIds = new Set(cloudData.pengeluaran.map(p => p.id).filter(Boolean));
            const localOnly = localPgl.filter(p => p.id && !cloudPglIds.has(p.id));
            appState.pengeluaran = [...cloudData.pengeluaran, ...localOnly];
            console.warn(`[MERGE] pengeluaran: cloud=${cloudData.pengeluaran.length}, local=${localPgl.length} → merged=${appState.pengeluaran.length}`);
          }
        } else if (!appState.pengeluaran) {
          appState.pengeluaran = [];
        }

        // Protect pemasukanLain: same strategy
        if (Array.isArray(cloudData.pemasukanLain)) {
          const localPmsk = appState.pemasukanLain || [];
          if (cloudData.pemasukanLain.length >= localPmsk.length) {
            appState.pemasukanLain = cloudData.pemasukanLain;
          } else {
            const cloudPmskIds = new Set(cloudData.pemasukanLain.map(p => p.id).filter(Boolean));
            const localOnly = localPmsk.filter(p => p.id && !cloudPmskIds.has(p.id));
            appState.pemasukanLain = [...cloudData.pemasukanLain, ...localOnly];
            console.warn(`[MERGE] pemasukanLain: cloud=${cloudData.pemasukanLain.length}, local=${localPmsk.length} → merged=${appState.pemasukanLain.length}`);
          }
        } else if (!appState.pemasukanLain) {
          appState.pemasukanLain = [];
        }

        if (Array.isArray(cloudData.komponenIPL) && cloudData.komponenIPL.length > 0) appState.komponenIPL = cloudData.komponenIPL;
        if (Array.isArray(cloudData.masterEvent) && cloudData.masterEvent.length > 0) appState.masterEvent = cloudData.masterEvent;
        if (Array.isArray(cloudData.users) && cloudData.users.length > 0) appState.users = cloudData.users;
        if (Array.isArray(cloudData.targetIPL) && cloudData.targetIPL.length > 0) appState.targetIPL = cloudData.targetIPL;
        if (Array.isArray(cloudData.auditLog) && cloudData.auditLog.length > 0) appState.auditLog = cloudData.auditLog;
        if (cloudData.ringkasanKas && typeof cloudData.ringkasanKas === "object") {
          appState.ringkasanKas = { ...appState.ringkasanKas, ...cloudData.ringkasanKas };
        }

        if (!appState.settings) appState.settings = {};
        appState.settings.googleSheetApiUrl = activeUrl;
        localStorage.setItem("damour_ipl_gs_url", activeUrl);
        updateStorageBadge("connected", "Storage Utama: Google Sheet");
        console.log("PRIMARY DATA MERGED FROM GOOGLE SPREADSHEET WEB APP.");
      }
    } catch (e) {
      console.log("Cloud primary fetch failed, falling back to local cache.", e);
      updateStorageBadge("offline", "Cache Lokal (Google Sheet Offline)");
    }
  } else {
    updateStorageBadge("offline", "Storage: Cache Lokal (Set URL di Settings)");
  }

  parseNestedJsonFields();

  // SAFEGUARD: If rumah data is missing/empty, restore 31 houses from jsonBackup!
  if (!appState || !appState.rumah || !Array.isArray(appState.rumah) || appState.rumah.length === 0) {
    if (jsonBackup && jsonBackup.rumah && jsonBackup.rumah.length > 0) {
      appState.rumah = jsonBackup.rumah;
    }
  }

  if (!appState) appState = {};
  if (!appState.rumah) appState.rumah = [];
  if (!appState.tagihan) appState.tagihan = [];
  if (!appState.pengeluaran) appState.pengeluaran = [];
  if (!appState.pemasukanLain) appState.pemasukanLain = [];
  if (!appState.ringkasanKas) appState.ringkasanKas = { kasSaatIni: 0, masuk: 0, keluar: 0, selisih: 0 };

  ensureMasterRumahState();
  ensureMasterKomponenState();
  ensureMasterEventState();
  ensureMasterTargetIPLState();
  generateAllMissingHouseUsers(true);
  autoEnsureCurrentMonthBills();
  setPrepaidLunasBills();
  syncTagihanWithMasterRumah();
  cleanUpSampahFromKomponen();
  const sepC5 = (appState.tagihan || []).find((t) => t.id === "TAG-2026September-C5");
  if (sepC5 && sepC5.status !== "Lunas") {
    sepC5.status = "Menunggu Pembayaran";
    sepC5.buktiTransfer = "";
    sepC5.tglBayar = "-";
    sepC5.metode = "-";
  }
  deduplicateAppState();
  autoUpdateMenunggakStatus();
  getCalculatedKasBalance();
  
  if (appState) {
    localStorage.setItem("damour_ipl_db", JSON.stringify(appState));
    localStorage.setItem("damour_ipl_db_backup", JSON.stringify(appState));
  }
  if (currentUser) {
    sanitizeCurrentUser(currentUser);
    localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
    updateNavbarProfile();
  }

  // Setelah data cloud selesai di-merge, segarkan tampilan yang sedang aktif
  // agar pengguna langsung melihat data terbaru tanpa reload manual.
  setBootStatus("Siap ✓", "Data terbaru sudah termuat");
  renderActiveViewAfterSync();
}

// Render ulang hanya bagian layar yang sedang terbuka (dipanggil setelah data latar belakang selesai).
function renderActiveViewAfterSync() {
  updateHouseGroupCounts();
  getCalculatedKasBalance();
  const activeSection = document.querySelector(".view-section.active");
  if (!activeSection) return;
  const viewId = activeSection.id.replace(/^view-/, "");
  if (viewId === "dashboard") renderDashboard();
  else if (viewId === "daftar-tagihan") renderDaftarTagihan();
  else if (viewId === "kas") renderKasArusKasTable();
  else if (viewId === "monitoring-tunggakan") renderMonitoringTunggakan();
  else if (viewId === "perhitungan") renderPerhitunganIPL();
  else if (viewId === "simulasi") runSimulasiIPL();
  else if (viewId === "tagihan-saya" && typeof renderTagihanSaya === "function") renderTagihanSaya();
}

function syncTagihanWithMasterRumah() {
  if (!appState) return;
  if (!appState.tagihan) appState.tagihan = [];
  if (!appState.rumah || appState.rumah.length === 0) return;

  appState.tagihan = appState.tagihan.filter((t) => {
    if (!t || !t.blokNo) return false;
    const cleanBlok = normalizeBlok(t.blokNo);
    const house = appState.rumah.find((r) => normalizeBlok(r.blokNo) === cleanBlok);
    
    if (!house) return false; // Delete tagihan for non-existent houses!

    // Sync blok & pemilik, tapi JANGAN timpa kelompokIPL tagihan lama (dibekukan sejak dibuat)
    t.blokNo = house.blokNo;
    t.pemilik = house.pemilik;
    return true;
  });
}

function normalizeBlok(b) {
  if (!b) return "";
  return b.trim().toUpperCase().replace(/^([A-Z]+)0+(\d+)$/, "$1$2");
}

function bulanToKey(tahun, bulan) {
  const idx = MONTH_NAMES.indexOf(bulan);
  return `${tahun}-${String(idx + 1).padStart(2, "0")}`;
}

function getKelompokUntukPeriode(rumah, tahun, bulan) {
  if (!rumah) return "";
  const key = bulanToKey(tahun, bulan);
  const riwayat = Array.isArray(rumah.riwayatKelompokIPL) ? rumah.riwayatKelompokIPL : [];
  for (let i = riwayat.length - 1; i >= 0; i--) {
    if (String(riwayat[i].sejak || "1900-01") <= key) return riwayat[i].kelompok;
  }
  return rumah.kelompokIPL;
}

function applyKelompokPerubahanKeTagihan(rumah, kelompokBaru, sejak) {
  if (!appState || !appState.tagihan) return;
  const cleanBlok = normalizeBlok(rumah.blokNo);
  const baseTanpa = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target) || 150000;
  const baseDev = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target) || 166000;
  const sampah = appState.biayaSampahDefault || 25000;
  const excludedNama = ["IPL Dasar", "Iuran Sampah", "IPL Developer"];

  appState.tagihan.forEach((t) => {
    if (!t || !t.bulan || !t.tahun) return;
    if (normalizeBlok(t.blokNo) !== cleanBlok) return;
    if (bulanToKey(String(t.tahun), t.bulan) < sejak) return;
    if (!["Menunggu", "Menunggu Pembayaran", "Menunggak"].includes(t.status)) return;

    let rincianItems = [];
    let total = 0;
    if (kelompokBaru === "IPL Developer") {
      rincianItems.push({ nama: "IPL Developer", nominal: baseDev });
      total = baseDev;
    } else {
      rincianItems.push({ nama: "IPL Dasar", nominal: baseTanpa });
      total = baseTanpa;
      if (kelompokBaru === "IPL + Sampah") {
        rincianItems.push({ nama: "Iuran Sampah", nominal: sampah });
        total += sampah;
      }
    }
    (Array.isArray(t.rincianItems) ? t.rincianItems : []).forEach((ri) => {
      if (ri && ri.nama && excludedNama.indexOf(ri.nama) === -1) {
        rincianItems.push(ri);
        total += typeof ri.nominal === "number" ? ri.nominal : 0;
      }
    });

    t.kelompokIPL = kelompokBaru;
    t.rincianItems = rincianItems;
    t.nominal = total;
  });
}

function syncAllTagihanWithKelompokRumah() {
  if (!appState || !appState.rumah || !appState.tagihan) return 0;

  const baseTanpa = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target) || 150000;
  const baseDev = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target) || 166000;
  const sampah = appState.biayaSampahDefault || 25000;
  const excludedNama = ["IPL Dasar", "Iuran Sampah", "IPL Developer"];
  let updated = 0;

  appState.tagihan.forEach((t) => {
    if (!t || !t.bulan || !t.tahun) return;
    if (["Lunas", "Menunggu Verifikasi"].includes(t.status)) return;

    const rumah = appState.rumah.find((r) => normalizeBlok(r.blokNo) === normalizeBlok(t.blokNo));
    if (!rumah) return;

    const kelompokBenar = getKelompokUntukPeriode(rumah, String(t.tahun), t.bulan);
    if (!kelompokBenar || kelompokBenar === t.kelompokIPL) return;

    let rincianItems = [];
    let total = 0;
    if (kelompokBenar === "IPL Developer") {
      rincianItems.push({ nama: "IPL Developer", nominal: baseDev });
      total = baseDev;
    } else {
      rincianItems.push({ nama: "IPL Dasar", nominal: baseTanpa });
      total = baseTanpa;
      if (kelompokBenar === "IPL + Sampah") {
        rincianItems.push({ nama: "Iuran Sampah", nominal: sampah });
        total += sampah;
      }
    }
    (Array.isArray(t.rincianItems) ? t.rincianItems : []).forEach((ri) => {
      if (ri && ri.nama && excludedNama.indexOf(ri.nama) === -1) {
        rincianItems.push(ri);
        total += typeof ri.nominal === "number" ? ri.nominal : 0;
      }
    });

    t.kelompokIPL = kelompokBenar;
    t.rincianItems = rincianItems;
    t.nominal = total;
    updated++;
  });

  updateHouseGroupCounts();
  return updated;
}

function syncKelompokTagihan() {
  const isAdmin = currentUser && currentUser.role === "admin";
  if (!isAdmin) {
    alert("Hanya Admin yang berhak menyinkronkan kelompok IPL.");
    return;
  }

  const updated = syncAllTagihanWithKelompokRumah();
  saveState();
  renderDaftarTagihan();
  renderPerhitunganIPL();
  renderDashboard();
  addAuditLog("Sync Kelompok IPL", `${updated} tagihan disinkronkan ulang sesuai kelompok IPL terbaru tiap rumah.`);
  alert(updated > 0
    ? `Berhasil menyinkronkan ${updated} tagihan sesuai kelompok IPL terbaru.`
    : "Semua tagihan sudah sesuai dengan kelompok IPL rumah. Tidak ada yang perlu diubah.");
}

function deduplicateAppState() {
  if (!appState) return;

  if (appState.rumah && Array.isArray(appState.rumah)) {
    const seenBlocks = new Set();
    appState.rumah = appState.rumah.filter((r) => {
      if (!r || !r.blokNo) return false;
      const cleanBlok = normalizeBlok(r.blokNo);
      if (seenBlocks.has(cleanBlok)) {
        return false;
      }
      seenBlocks.add(cleanBlok);
      r.blokNo = cleanBlok;
      return true;
    });
  }

  if (appState.users && Array.isArray(appState.users)) {
    const seenUsers = new Set();
    appState.users = appState.users.filter((u) => {
      if (!u || !u.username) return false;
      const cleanU = (u.username || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");
      if (seenUsers.has(cleanU)) {
        return false;
      }
      seenUsers.add(cleanU);
      const bClean = (u.blokNo || "").toUpperCase().trim();
      if (cleanU === "ridwan" || bClean === "RIDWAN" || (cleanU === "admin" && (!bClean || bClean === "-" || bClean === "ADMIN"))) {
        u.blokNo = "C16";
        if (!u.name || u.name.toUpperCase() === "RIDWAN") u.name = "Ridwan";
      } else if (cleanU === "jamal" || bClean === "JAMAL") {
        u.blokNo = "C14";
        if (!u.name || u.name.toUpperCase() === "JAMAL") u.name = "Jamal";
      } else if (u.blokNo && u.blokNo !== "-") {
        u.blokNo = normalizeBlok(u.blokNo);
      }
      return true;
    });
  }

  if (appState.tagihan && Array.isArray(appState.tagihan)) {
    const seenTagihan = new Set();
    appState.tagihan = appState.tagihan.filter((t) => {
      if (!t || !t.blokNo) return false;
      const cleanBlok = normalizeBlok(t.blokNo);
      t.blokNo = cleanBlok;
      const key = `${cleanBlok}-${t.bulan}-${t.tahun}`;
      if (seenTagihan.has(key)) {
        return false;
      }
      seenTagihan.add(key);
      return true;
    });
  }
}

function autoEnsureCurrentMonthBills() {
  if (!appState || !appState.rumah || appState.rumah.length === 0) return;
  if (!appState.tagihan) appState.tagihan = [];

  const now = new Date();
  const currentYear = now.getFullYear().toString();
  const currentMonth = MONTH_NAMES[now.getMonth()];

  const baseTargetTanpaSampah = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target) || 150000;
  const baseTargetDeveloper = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target) || 166000;
  const defaultSampah = appState.biayaSampahDefault || 25000;

  // Filter out any bill for houses that no longer exist in Master Rumah
  const validHouseBlocks = new Set(appState.rumah.map((r) => normalizeBlok(r.blokNo)));
  appState.tagihan = appState.tagihan.filter((t) => t && t.blokNo && validHouseBlocks.has(normalizeBlok(t.blokNo)));

  appState.rumah.forEach((r) => {
    const cleanBlok = normalizeBlok(r.blokNo);
    const tagihanId = `TAG-${currentYear}${currentMonth}-${cleanBlok}`;
    
    let existingBill = appState.tagihan.find((t) => normalizeBlok(t.blokNo) === cleanBlok && t.bulan === currentMonth && String(t.tahun) === currentYear);

    if (existingBill) {
      existingBill.blokNo = cleanBlok;
      existingBill.pemilik = r.pemilik;
    } else {
      const kelompok = getKelompokUntukPeriode(r, currentYear, currentMonth);
      const rincianItems = [];
      let totalNominal = 0;

      if (kelompok === "IPL Developer") {
        rincianItems.push({ nama: "IPL Developer", nominal: baseTargetDeveloper });
        totalNominal += baseTargetDeveloper;
      } else {
        rincianItems.push({ nama: "IPL Dasar", nominal: baseTargetTanpaSampah });
        totalNominal += baseTargetTanpaSampah;

        if (kelompok === "IPL + Sampah") {
          rincianItems.push({ nama: "Iuran Sampah", nominal: defaultSampah });
          totalNominal += defaultSampah;
        }
      }

      if (appState.masterEvent) {
        appState.masterEvent.filter((e) => e.aktif).forEach((evt) => {
          rincianItems.push({ nama: evt.nama, nominal: evt.nominal });
          totalNominal += evt.nominal;
        });
      }

      appState.tagihan.push({
        id: tagihanId,
        periode: `${currentYear}-${currentMonth}`,
        bulan: currentMonth,
        tahun: currentYear,
        rumahId: r.id,
        blokNo: cleanBlok,
        pemilik: r.pemilik,
        kelompokIPL: kelompok,
        nominal: totalNominal,
        rincianItems: rincianItems,
        status: "Menunggu",
        tglBayar: "-",
        metode: "-",
        buktiTransfer: ""
      });
    }
  });

  setPrepaidLunasBills();
  appState.tagihan.sort((a, b) => a.blokNo.localeCompare(b.blokNo, undefined, { numeric: true }));
}

function ensureMasterEventState() {
  if (!appState.users || appState.users.length === 0) {
    appState.users = DEFAULT_USERS;
  } else {
    DEFAULT_USERS.forEach((defUser) => {
      const exists = appState.users.some((u) => u.username.toLowerCase() === defUser.username.toLowerCase());
      if (!exists) {
        appState.users.push(defUser);
      }
    });
  }

  ensureMasterKomponenState();

  if (!appState.masterEvent) {
    appState.masterEvent = [
      { id: "evt-1", nama: "Iuran THR Satpam", nominal: 50000, dibayarOleh: "Semua", aktif: false },
      { id: "evt-2", nama: "Iuran 17 Agustus", nominal: 20000, dibayarOleh: "Semua", aktif: false }
    ];
  }
  if (!appState.biayaSampahDefault) {
    appState.biayaSampahDefault = 25000;
  }
  if (!appState.pemasukanLain) {
    appState.pemasukanLain = [];
  }
}

const DEFAULT_KOMPONEN_IPL = [
  { id: "komp-1", nama: "Satpam 1", nominalTotal: 1750000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
  { id: "komp-2", nama: "Kas (Otomatis)", nominalTotal: 0, isAutoKas: true, dibayarOleh: "Semua", aktif: true },
  { id: "komp-4", nama: "Listrik + Wifi", nominalTotal: 550000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
  { id: "komp-5", nama: "Tambahan Developer", nominalTotal: 32000, isAutoKas: false, dibayarOleh: "IPL Developer", aktif: true },
  { id: "komp-6", nama: "Satpam 2", nominalTotal: 1500000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
  { id: "komp-7", nama: "Satpam (Inval)", nominalTotal: 450000, isAutoKas: false, dibayarOleh: "Semua", aktif: true }
];

const DEFAULT_31_RUMAH = [
  { id: "RMH-C1", blokNo: "C1", pemilik: "Fendi", noHp: "081234567801", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C2", blokNo: "C2", pemilik: "Ben", noHp: "081234567802", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C3", blokNo: "C3", pemilik: "Putra", noHp: "081234567803", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C4", blokNo: "C4", pemilik: "Fadly", noHp: "081234567804", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C5", blokNo: "C5", pemilik: "Boy", noHp: "081234567805", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C6", blokNo: "C6", pemilik: "Dika", noHp: "081234567806", status: "Aktif", kelompokIPL: "IPL Tanpa Sampah" },
  { id: "RMH-C7", blokNo: "C7", pemilik: "Diki", noHp: "081234567807", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C8", blokNo: "C8", pemilik: "Delon", noHp: "081234567808", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C9", blokNo: "C9", pemilik: "Ika", noHp: "081234567809", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C10", blokNo: "C10", pemilik: "Ferdy", noHp: "081234567810", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C11", blokNo: "C11", pemilik: "Yudi", noHp: "081234567811", status: "Aktif", kelompokIPL: "IPL Tanpa Sampah" },
  { id: "RMH-C12", blokNo: "C12", pemilik: "Riki", noHp: "081234567812", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C13", blokNo: "C13", pemilik: "Lukmana", noHp: "081234567813", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C14", blokNo: "C14", pemilik: "Jamal", noHp: "081234567814", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C15", blokNo: "C15", pemilik: "Iva", noHp: "081234567815", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C16", blokNo: "C16", pemilik: "Ridwan", noHp: "081234567816", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C17", blokNo: "C17", pemilik: "Kristova", noHp: "081234567817", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C18", blokNo: "C18", pemilik: "Panji", noHp: "081234567818", status: "Aktif", kelompokIPL: "IPL Tanpa Sampah" },
  { id: "RMH-C19", blokNo: "C19", pemilik: "Helmi", noHp: "081234567819", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-C20", blokNo: "C20", pemilik: "Fandy", noHp: "081234567820", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-B1", blokNo: "B1", pemilik: "B1 (-)", noHp: "081234567821", status: "Aktif", kelompokIPL: "IPL Tanpa Sampah" },
  { id: "RMH-B2", blokNo: "B2", pemilik: "Developer", noHp: "081234567822", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-B3", blokNo: "B3", pemilik: "Developer", noHp: "081234567823", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-B4", blokNo: "B4", pemilik: "Nurrudin", noHp: "081234567824", status: "Aktif", kelompokIPL: "IPL + Sampah" },
  { id: "RMH-B5", blokNo: "B5", pemilik: "Developer", noHp: "081234567825", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-B6", blokNo: "B6", pemilik: "Developer", noHp: "081234567826", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-B7", blokNo: "B7", pemilik: "Developer", noHp: "081234567827", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-B8", blokNo: "B8", pemilik: "Martins", noHp: "081234567828", status: "Aktif", kelompokIPL: "IPL Tanpa Sampah" },
  { id: "RMH-A1", blokNo: "A1", pemilik: "Developer", noHp: "081234567829", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-A2", blokNo: "A2", pemilik: "Developer", noHp: "081234567830", status: "Aktif", kelompokIPL: "IPL Developer" },
  { id: "RMH-A3", blokNo: "A3", pemilik: "Developer", noHp: "081234567831", status: "Aktif", kelompokIPL: "IPL Developer" }
];

function ensureMasterRumahState() {
  if (!appState) appState = {};

  const validBloks = new Set(DEFAULT_31_RUMAH.map((d) => normalizeBlok(d.blokNo)));

  // Purge any house not in the official 31-house list (including A4 and A8)
  if (appState.rumah && Array.isArray(appState.rumah)) {
    appState.rumah = appState.rumah.filter((r) => r && r.blokNo && validBloks.has(normalizeBlok(r.blokNo)));
  }

  if (!appState.rumah || appState.rumah.length === 0) {
    appState.rumah = JSON.parse(JSON.stringify(DEFAULT_31_RUMAH));
  } else {
    DEFAULT_31_RUMAH.forEach((defR) => {
      const cleanDef = normalizeBlok(defR.blokNo);
      let rumah = appState.rumah.find((r) => normalizeBlok(r.blokNo) === cleanDef);
      if (!rumah) {
        rumah = { ...defR };
        appState.rumah.push(rumah);
      }
      if (!Array.isArray(rumah.riwayatKelompokIPL) || rumah.riwayatKelompokIPL.length === 0) {
        rumah.riwayatKelompokIPL = [{ sejak: "1900-01", kelompok: rumah.kelompokIPL || defR.kelompokIPL }];
      }
    });
  }

  if (appState.users && Array.isArray(appState.users)) {
    appState.users = appState.users.filter((u) => {
      if (u.role === "admin" || u.role === "developer") return true;
      if (!u.blokNo || u.blokNo === "-") return true;
      return validBloks.has(normalizeBlok(u.blokNo));
    });

    appState.users.forEach((u) => {
      const uClean = (u.username || "").toLowerCase().trim().replace(/[^a-z0-9]/g, "");
      const bClean = (u.blokNo || "").toUpperCase().trim();
      if (uClean === "ridwan" || bClean === "RIDWAN" || (uClean === "admin" && (!bClean || bClean === "-" || bClean === "ADMIN"))) {
        u.blokNo = "C16";
        if (!u.name || u.name.toUpperCase() === "RIDWAN") u.name = "Ridwan";
      } else if (uClean === "jamal" || bClean === "JAMAL") {
        u.blokNo = "C14";
        if (!u.name || u.name.toUpperCase() === "JAMAL") u.name = "Jamal";
      } else if (u.blokNo && u.blokNo !== "-") {
        const cleanUBlok = normalizeBlok(u.blokNo);
        const matchHouse = appState.rumah.find((r) => normalizeBlok(r.blokNo) === cleanUBlok);
        if (matchHouse) {
          u.name = matchHouse.pemilik;
        }
      }
    });
  }

  if (appState.tagihan && Array.isArray(appState.tagihan)) {
    appState.tagihan = appState.tagihan.filter((t) => t && t.blokNo && validBloks.has(normalizeBlok(t.blokNo)));

    appState.tagihan.forEach((t) => {
      if (t.blokNo) {
        const cleanTBlok = normalizeBlok(t.blokNo);
        const matchHouse = appState.rumah.find((r) => normalizeBlok(r.blokNo) === cleanTBlok);
        if (matchHouse) {
          t.pemilik = matchHouse.pemilik;
        }
      }
    });
  }
}

function ensureMasterKomponenState() {
  if (!appState) appState = {};
  if (!appState.komponenIPL || !Array.isArray(appState.komponenIPL) || appState.komponenIPL.length === 0) {
    appState.komponenIPL = JSON.parse(JSON.stringify(DEFAULT_KOMPONEN_IPL));
  } else {
    DEFAULT_KOMPONEN_IPL.forEach((defK) => {
      const exists = appState.komponenIPL.some((k) => k.nama.toLowerCase().trim() === defK.nama.toLowerCase().trim());
      if (!exists) {
        appState.komponenIPL.push(defK);
      }
    });
  }
}

const DEFAULT_TARGET_IPL = [
  { id: "tgt-1", kelompok: "IPL + Sampah", target: 175000, keterangan: "IPL standar + Iuran sampah warga" },
  { id: "tgt-2", kelompok: "IPL Tanpa Sampah", target: 150000, keterangan: "IPL standar tanpa kebersihan sampah" },
  { id: "tgt-3", kelompok: "IPL Developer", target: 166000, keterangan: "Khusus unit rumah milik developer" }
];

function ensureMasterTargetIPLState() {
  if (!appState) appState = {};
  if (!appState.targetIPL || !Array.isArray(appState.targetIPL) || appState.targetIPL.length === 0) {
    appState.targetIPL = JSON.parse(JSON.stringify(DEFAULT_TARGET_IPL));
  } else {
    DEFAULT_TARGET_IPL.forEach((defT) => {
      const exists = appState.targetIPL.some((t) => t.kelompok === defT.kelompok);
      if (!exists) {
        appState.targetIPL.push(defT);
      }
    });
  }
}

function parseNestedJsonFields() {
  if (!appState) return;

  if (appState.tagihan && Array.isArray(appState.tagihan)) {
    appState.tagihan.forEach((t) => {
      if (t) {
        if (typeof t.rincianItems === "string" && t.rincianItems.trim().startsWith("[")) {
          try {
            t.rincianItems = JSON.parse(t.rincianItems);
          } catch (e) {
            console.error("Gagal parse rincianItems JSON:", e);
            t.rincianItems = [];
          }
        }
        if (!Array.isArray(t.rincianItems)) {
          t.rincianItems = [];
        }

        if (typeof t.rincian === "string" && t.rincian.trim().startsWith("[")) {
          try {
            t.rincian = JSON.parse(t.rincian);
          } catch (e) {
            t.rincian = [];
          }
        }
      }
    });
  }
}

function cleanUpSampahFromKomponen() {
  if (appState && appState.komponenIPL) {
    appState.komponenIPL = appState.komponenIPL.filter((k) => k.nama.toLowerCase() !== "sampah");
  }
}

function saveState(opts = {}) {
  if (appState) {
    const jsonStr = JSON.stringify(appState);
    // 1. Primary Local Cache
    localStorage.setItem("damour_ipl_db", jsonStr);

    // 2. Secondary Local Backup Layer
    localStorage.setItem("damour_ipl_db_backup", jsonStr);
    localStorage.setItem("damour_ipl_db_backup_time", new Date().toISOString());

    if (!opts || !opts.skipCloudSync) {
      autoSyncToGoogleSheet();
    }
  }
}

function restoreFromLocalBackup() {
  const backupSaved = localStorage.getItem("damour_ipl_db_backup");
  const backupTime = localStorage.getItem("damour_ipl_db_backup_time");

  if (!backupSaved) {
    alert("Belum ada cadangan lokal (damour_ipl_db_backup) yang tersimpan di browser ini.");
    return;
  }

  const timeFormatted = backupTime ? new Date(backupTime).toLocaleString("id-ID") : "Sebelumnya";

  if (confirm(`Apakah Anda yakin ingin memulihkan seluruh data dari Cadangan Lokal Lapisan Kedua (Waktu Cadangan: ${timeFormatted})?`)) {
    try {
      appState = JSON.parse(backupSaved);
      localStorage.setItem("damour_ipl_db", backupSaved);
      saveState();
      alert(`Data berhasil dipulihkan dari Cadangan Lokal (Waktu: ${timeFormatted})!`);
      location.reload();
    } catch (e) {
      alert("Gagal memulihkan cadangan lokal: format data tidak valid.");
    }
  }
}

function getCleanPayloadForGoogleSheet(state, opts) {
  if (!state || typeof state !== "object") return {};

  try {
    const stateCopy = JSON.parse(JSON.stringify(state));

    // forceReplace = true HANYA untuk sinkronisasi penuh admin
    // ("Simpan & Sinkronkan Sekarang" / reset). Auto-sync biasa tetap merge-only
    // di sisi server (tidak hapus baris, status tidak bisa mundur).
    stateCopy.forceReplace = !!(opts && opts.forceReplace);
    stateCopy.adminAction = !!(opts && (opts.adminAction || opts.forceReplace));

    if (stateCopy.tagihan && Array.isArray(stateCopy.tagihan)) {
      stateCopy.tagihan.forEach((t) => {
        if (t) {
          // Google Sheets cell character limit is 50,000 characters.
          // If image is larger than 45,000 chars, truncate placeholder to avoid Google Sheet API error
          if (t.buktiTransfer && t.buktiTransfer.length > 45000) {
            t.buktiTransfer = "bukti: foto (ukuran terlalu besar)";
          }
        }
      });
    }

    return stateCopy;
  } catch (e) {
    console.error("Gagal bersihkan payload Google Sheet:", e);
    return state;
  }
}

// Automatic Real-Time Background Sync to Google Sheet (PRIMARY STORAGE)
let autoSyncDebounceTimer = null;
function autoSyncToGoogleSheet(immediate = false, opts = {}) {
  if (!appState) return;

  const activeUrl = getGoogleSheetUrl();
  if (!activeUrl) {
    updateStorageBadge("offline", "Storage: Cache Lokal (Belum Set URL)");
    return;
  }

  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }

  const executeSync = async () => {
    updateStorageBadge("syncing", "Menyimpan ke Google Sheet...");

    // AMAN (pengaman data uang): tarik & gabungkan state cloud terbaru dulu
    // sebelum POST, HANYA jika BUKAN aksi eksplisit admin (adminAction/forceReplace/skipPreMerge)
    // agar data reset/verifikasi yang baru diubah admin tidak tertimpa kembali oleh cloud lama.
    const skipMerge = !!(opts && (opts.skipPreMerge || opts.adminAction || opts.forceReplace));
    if (!skipMerge) {
      try {
        const cloudRes = await fetch(activeUrl);
        if (cloudRes && cloudRes.ok) {
          const cloudData = await cloudRes.json();
          if (cloudData && cloudData.status === "success" && Array.isArray(cloudData.tagihan)) {
            mergeCloudTagihanIntoLocal(cloudData.tagihan);
          }
        }
      } catch (mergeErr) {
        console.log("Pre-POST merge skipped:", mergeErr);
      }
    }

    const payload = getCleanPayloadForGoogleSheet(appState, opts);

    try {
      fetch(activeUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      }).then(() => {
        const now = new Date();
        const timeStr = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        console.log("PRIMARY STORAGE: Synced data to Google Spreadsheet successfully at " + timeStr);
        updateStorageBadge("connected", `Google Sheet (Real-Time: ${timeStr})`);
      }).catch((err) => {
        console.log("Primary storage sync error:", err);
        updateStorageBadge("offline", "Cache Lokal (GSheet Error)");
      });
    } catch (e) {
      console.log("Failed to trigger background primary sync:", e);
      updateStorageBadge("offline", "Cache Lokal (GSheet Error)");
    }
  };

  if (immediate) {
    executeSync();
  } else {
    autoSyncDebounceTimer = setTimeout(executeSync, 500);
  }
}

function sanitizeTagihanForSheet(t) {
  if (!t || typeof t !== "object") return t;
  const copy = { ...t };
  if (copy.buktiTransfer && copy.buktiTransfer.length > 45000) {
    copy.buktiTransfer = "bukti: foto (ukuran terlalu besar)";
  }
  return copy;
}

// Helper bersama untuk semua fast-path POST ke Google Apps Script
async function postFastPathToGoogleSheet(payload, syncingText, successLabel, timeoutMs = 8000) {
  const activeUrl = getGoogleSheetUrl();
  if (!activeUrl) {
    updateStorageBadge("offline", "Storage: Cache Lokal (Belum Set URL)");
    return false;
  }

  if (autoSyncDebounceTimer) {
    clearTimeout(autoSyncDebounceTimer);
    autoSyncDebounceTimer = null;
  }

  // Jeda polling GET sementara agar tidak balapan dengan POST yang sedang dikirim
  _lastLocalWriteAt = Date.now();
  _pauseCloudPullUntil = Date.now() + 8000;

  updateStorageBadge("syncing", syncingText);

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    await fetch(activeUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    updateStorageBadge("connected", `${successLabel} (${timeStr})`);
    return true;
  } catch (err) {
    if (timer) clearTimeout(timer);
    console.warn(`Fast-path (${payload.action}) fallback/error:`, err);
    updateStorageBadge("offline", "Cache Lokal (GSheet Lambat/Offline)");
    return false;
  }
}

// Fast-path #1: kirim hanya 1 tagihan yang diverifikasi (+ tagihan bulan depan jika lebih bayar + 1 log)
function syncVerifyTagihanFast(tagihan, extraTagihan = [], auditLogEntry = null, timeoutMs = 8000) {
  return postFastPathToGoogleSheet(
    {
      action: "verifyTagihan",
      adminAction: true,
      tagihan: sanitizeTagihanForSheet(tagihan),
      extraTagihan: (extraTagihan || []).map(sanitizeTagihanForSheet),
      auditLogEntry: auditLogEntry || null
    },
    "Menyimpan verifikasi...",
    "Verifikasi tersimpan",
    timeoutMs
  );
}

// Fast-path #2: kirim 1 tagihan + gambar bukti base64 untuk disimpan ke folder Google Drive & 1 baris Sheet
function syncUploadBuktiFast(tagihan, auditLogEntry = null, timeoutMs = 12000) {
  return postFastPathToGoogleSheet(
    {
      action: "uploadBukti",
      tagihan: { ...tagihan },
      auditLogEntry: auditLogEntry || null
    },
    "Mengunggah bukti bayar...",
    "Bukti tersimpan",
    timeoutMs
  );
}

// Fast-path #3: tambah/edit/hapus 1 baris Pengeluaran atau PemasukanLain tanpa menulis ulang 9 sheet
function syncKasFast(sheetName, op, itemOrId, auditLogEntry = null, timeoutMs = 8000) {
  const payload = {
    action: "kasAction",
    adminAction: true,
    sheetName: sheetName,
    op: op,
    auditLogEntry: auditLogEntry || null
  };
  if (op === "delete") {
    payload.id = itemOrId;
  } else {
    payload.item = itemOrId;
  }
  return postFastPathToGoogleSheet(
    payload,
    "Menyimpan data kas...",
    "Kas tersimpan",
    timeoutMs
  );
}

// Fast-path #4: reset 1 tagihan kembali ke Menunggu Pembayaran tanpa full sync 9 sheet
function syncResetTagihanFast(tagihan, extraTagihan = [], auditLogEntry = null, timeoutMs = 8000) {
  return postFastPathToGoogleSheet(
    {
      action: "resetTagihan",
      adminAction: true,
      tagihan: sanitizeTagihanForSheet(tagihan),
      extraTagihan: (extraTagihan || []).map(sanitizeTagihanForSheet),
      auditLogEntry: auditLogEntry || null
    },
    "Mereset tagihan...",
    "Reset tersimpan",
    timeoutMs
  );
}

// Fast-path #5: catat 1 baris AuditLog (mis. saat Login) tanpa menulis ulang 9 sheet
function syncAuditLogFast(auditLogEntry, timeoutMs = 8000) {
  if (!auditLogEntry) return Promise.resolve(false);
  return postFastPathToGoogleSheet(
    {
      action: "appendAuditLog",
      auditLogEntry: auditLogEntry
    },
    "Menyinkronkan sesi...",
    "Terhubung",
    timeoutMs
  );
}

// ============================================================================
// REAL-TIME PULL & NOTIFIKASI UNTUK ADMIN (POLLING KE GOOGLE SHEET)
// ============================================================================
let _cloudPollTimer = null;

// Hanya akun pemilik sistem (Ridwan / C16) yang boleh menjalankan aksi super-admin
function isSuperAdmin() {
  if (!currentUser) return false;
  const u = (currentUser.username || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const b = (currentUser.blokNo || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return u === "ridwan" || u === "c16" || b === "c16";
}

let _lastCloudPullAt = 0;
let _isCloudPullInFlight = false;
let _pauseCloudPullUntil = 0;
let _lastLocalWriteAt = 0;
const _recentLocalTagihanUpdates = {};

function markLocalTagihanUpdated(id) {
  if (!id) return;
  _recentLocalTagihanUpdates[id] = Date.now();
  _lastLocalWriteAt = Date.now();
}

function startRealTimeCloudPolling() {
  if (_cloudPollTimer) return;
  pullCloudAndNotify();
  _cloudPollTimer = setInterval(() => {
    pullCloudAndNotify();
  }, 45000);

  const refreshOnVisible = () => {
    // Cooldown 15 detik agar fokus/tutup alert/tutup file-picker tidak spam GET berulang-ulang
    if (!document.hidden && Date.now() - _lastCloudPullAt >= 15000) {
      pullCloudAndNotify();
    }
  };
  document.addEventListener("visibilitychange", refreshOnVisible);
  window.addEventListener("focus", refreshOnVisible);
}

// Gabungkan tagihan dari cloud (Google Sheet) ke local state tanpa menghapus data lokal
function mergeCloudTagihanIntoLocal(cloudTagihan) {
  if (!Array.isArray(cloudTagihan) || !appState) return;
  if (!Array.isArray(appState.tagihan)) appState.tagihan = [];

  const localMap = {};
  appState.tagihan.forEach((t) => { if (t && t.id) localMap[t.id] = t; });

  const merged = cloudTagihan.map((cloudT) => {
    if (!cloudT || !cloudT.id) return cloudT;
    const localT = localMap[cloudT.id];
    if (!localT) return cloudT;

    const out = { ...localT };
    const cloudStatus = cloudT.status || "";
    const localStatus = (out.status || "Menunggu Pembayaran");
    const isLocalUnpaid = localStatus === "Menunggu Pembayaran" || localStatus === "Menunggak";
    const hasCloudBukti = !!(cloudT.buktiTransfer && cloudT.buktiTransfer.length > 20 && cloudT.buktiTransfer !== "-" && cloudT.buktiTransfer !== "bukti: foto (ukuran terlalu besar)");

    // Adopsi rincian & nilai dari cloud
    if (cloudT.metode !== undefined && cloudT.metode !== null && cloudT.metode !== "-") out.metode = cloudT.metode;
    if (cloudT.nominal !== undefined && cloudT.nominal !== null && parseFloat(cloudT.nominal) > 0) out.nominal = cloudT.nominal;
    if (cloudT.potonganDeposit !== undefined && cloudT.potonganDeposit !== null) out.potonganDeposit = cloudT.potonganDeposit;
    if (Array.isArray(cloudT.rincianItems) && cloudT.rincianItems.length > 0) out.rincianItems = cloudT.rincianItems;

    if (cloudStatus === "Menunggu Verifikasi") {
      out.status = "Menunggu Verifikasi";
      if (hasCloudBukti) out.buktiTransfer = cloudT.buktiTransfer;
      if (cloudT.jumlahDibayar !== undefined && cloudT.jumlahDibayar !== null && cloudT.jumlahDibayar !== "") out.jumlahDibayar = cloudT.jumlahDibayar;
      if (cloudT.tglBayar && cloudT.tglBayar !== "-") out.tglBayar = cloudT.tglBayar;
      if (cloudT.metode && cloudT.metode !== "-") out.metode = cloudT.metode;
    } else if (cloudStatus === "Lunas") {
      out.status = "Lunas";
      if (hasCloudBukti) out.buktiTransfer = cloudT.buktiTransfer;
      if (cloudT.tglBayar && cloudT.tglBayar !== "-") out.tglBayar = cloudT.tglBayar;
      if (cloudT.jumlahDibayar !== undefined && cloudT.jumlahDibayar !== null && cloudT.jumlahDibayar !== "") out.jumlahDibayar = cloudT.jumlahDibayar;
    } else if (cloudStatus === "Menunggu Pembayaran" || cloudStatus === "Menunggak") {
      // Jangan timpa perubahan lokal yang baru saja dilakukan (<= 30 detik lalu) oleh hasil GET lama
      const recentLocalTs = _recentLocalTagihanUpdates[cloudT.id] || 0;
      if (Date.now() - recentLocalTs < 30000 && !isLocalUnpaid) {
        return out;
      }
      out.status = cloudStatus;
      const cloudPaid = parseFloat(cloudT.jumlahDibayar) || 0;
      if (cloudPaid > 0) {
        out.jumlahDibayar = cloudPaid;
        if (cloudT.tglBayar && cloudT.tglBayar !== "-") out.tglBayar = cloudT.tglBayar;
        if (cloudT.catatanKhusus) out.catatanKhusus = cloudT.catatanKhusus;
      } else if (!hasCloudBukti) {
        out.buktiTransfer = "";
        out.jumlahDibayar = 0;
        out.tglBayar = "-";
      }
    }
    return out;
  });

  // Sertakan tagihan lokal yang belum ada di cloud (jangan membuang data lokal)
  const cloudIds = new Set(cloudTagihan.filter((t) => t && t.id).map((t) => t.id));
  const localOnly = appState.tagihan.filter((t) => t && t.id && !cloudIds.has(t.id));
  appState.tagihan = [...merged, ...localOnly];
}

async function pullCloudAndNotify() {
  // Real-time polling berlaku untuk SEMUA user yang login (admin maupun warga),
  // agar data terbaru (verifikasi pembayaran, dsb.) sampai tanpa perlu login ulang.
  if (!appState || !currentUser) return;
  if (_isCloudPullInFlight || Date.now() < _pauseCloudPullUntil) return;
  const activeUrl = getGoogleSheetUrl();
  if (!activeUrl) return;

  _isCloudPullInFlight = true;
  const pullStartedAt = Date.now();
  try {
    const cloudRes = await fetch(activeUrl);
    _lastCloudPullAt = Date.now();
    if (!cloudRes || !cloudRes.ok) return;
    const cloudData = await cloudRes.json();
    if (!cloudData || typeof cloudData !== "object" || cloudData.status !== "success") return;

    // Jika ada aksi simpan lokal yang terjadi saat GET sedang berjalan, abaikan hasil GET lama ini
    if (_lastLocalWriteAt > pullStartedAt) return;

    mergeCloudTagihanIntoLocal(cloudData.tagihan);

    // Adopsi data keuangan bila cloud lebih lengkap (hindari menimpa data lokal yang lebih baru)
    if (Array.isArray(cloudData.pengeluaran) && cloudData.pengeluaran.length >= (appState.pengeluaran || []).length) {
      appState.pengeluaran = cloudData.pengeluaran;
    }
    if (Array.isArray(cloudData.pemasukanLain) && cloudData.pemasukanLain.length >= (appState.pemasukanLain || []).length) {
      appState.pemasukanLain = cloudData.pemasukanLain;
    }
    if (Array.isArray(cloudData.auditLog) && cloudData.auditLog.length > 0) appState.auditLog = cloudData.auditLog;
    if (cloudData.ringkasanKas && typeof cloudData.ringkasanKas === "object") {
      appState.ringkasanKas = { ...appState.ringkasanKas, ...cloudData.ringkasanKas };
    }

    // Simpan ke cache lokal TANPA memicu loop posting ke cloud
    localStorage.setItem("damour_ipl_db", JSON.stringify(appState));

    if (currentUser) {
      sanitizeCurrentUser(currentUser);
      localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
      updateNavbarProfile();
    }

    updateAdminNotifications();

    // Segarkan tampilan yang terbuka agar notifikasi baru langsung terlihat
    const activeSection = document.querySelector(".view-section.active");
    if (activeSection) {
      const viewId = activeSection.id.replace(/^view-/, "");
      if (viewId === "dashboard") renderDashboard();
      else if (viewId === "daftar-tagihan") renderDaftarTagihan();
      else if (viewId === "kas") renderKasArusKasTable();
      else if (viewId === "tagihan-saya" && typeof renderTagihanSaya === "function") renderTagihanSaya();
      else if (viewId === "monitoring-tunggakan") renderMonitoringTunggakan();
    }

    const now = new Date();
    updateStorageBadge("connected", `Terakhir sinkron: ${now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`);
  } catch (e) {
    console.log("Real-time cloud pull gagal:", e);
  } finally {
    _isCloudPullInFlight = false;
  }
}

// Navigation View Switcher
function showView(viewId) {
  const isAdmin = currentUser && currentUser.role === "admin";
  const adminOnlyViews = ["users", "generate-tagihan", "komponen", "event", "target", "pengaturan"];

  if (!isAdmin && adminOnlyViews.includes(viewId)) {
    alert("Akses Ditolak: Halaman ini hanya dapat diakses oleh Admin / Pengurus.");
    return;
  }

  localStorage.setItem("damour_last_view", viewId);

  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.remove("active");
  });

  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.remove("active");
  });

  const targetSec = document.getElementById(`view-${viewId}`);
  if (targetSec) {
    targetSec.classList.add("active");
  }

  const activeNav = document.querySelector(`.nav-item[data-view="${viewId}"]`);
  if (activeNav) {
    activeNav.classList.add("active");
  }

  if (typeof updateNotificationUI === "function") {
    updateNotificationUI();
  }

  const breadcrumb = document.getElementById("page-title-breadcrumb");
  if (breadcrumb) {
    const titles = {
      dashboard: "Dashboard",
      rumah: "Master Rumah",
      users: "Management User & Hak Akses",
      komponen: "Master Komponen IPL",
      event: "Master Event & Biaya Tambahan",
      target: "Setting Target IPL & Sampah",
      perhitungan: "Perhitungan IPL (Rincian)",
      "generate-tagihan": "Generate Tagihan",
      "daftar-tagihan": "Daftar Tagihan",
      "detail-tagihan": "Detail Tagihan",
      "form-pembayaran": "Pembayaran",
      pengeluaran: "Data Pengeluaran",
      kas: "Kas (Arus Kas)",
      laporan: "Laporan IPL",
      "laporan-neraca": "Laporan Kas & Neraca Per Periode",
      "piutang-warga": "Laporan Piutang & Tunggakan Warga",
      "monitoring-tunggakan": "Monitoring Tunggakan IPL",
      "rekap-realisasi": "Rekap Wajib Setor vs Realisasi Per Komponen",
      "audit-log": "Audit Trail & Log Aktivitas Sistem",
      simulasi: "Simulasi IPL",
      pengaturan: "Pengaturan Sistem"
    };
    breadcrumb.textContent = titles[viewId] || "Dashboard";
    // Extra entries for warga portal
    const extraTitles = {
      "tagihan-saya": "Tagihan & Pembayaran Saya"
    };
    if (extraTitles[viewId]) breadcrumb.textContent = extraTitles[viewId];
  }

  if (viewId === "dashboard") renderDashboard();
  if (viewId === "users") renderMasterUsers();
  if (viewId === "rumah") renderMasterRumah();
  if (viewId === "komponen") renderMasterKomponen();
  if (viewId === "event") renderMasterEvent();
  if (viewId === "laporan-neraca") renderLaporanNeraca();
  if (viewId === "piutang-warga") renderLaporanPiutangWarga();
  if (viewId === "monitoring-tunggakan") renderMonitoringTunggakan();
  if (viewId === "rekap-realisasi") renderWajibSetorVsRealisasi();
  if (viewId === "audit-log") renderAuditLogTable();
  if (viewId === "target") renderSettingTarget();
  if (viewId === "perhitungan") renderPerhitunganIPL();
  if (viewId === "tagihan-saya") renderTagihanSaya();
  if (viewId === "generate-tagihan") {
    updateHouseGroupCounts();
    renderGenerateTagihanForm();
  }
  if (viewId === "daftar-tagihan") renderDaftarTagihan();
  if (viewId === "pengeluaran") renderPengeluaranTable();
  if (viewId === "kas") renderKasArusKasTable();
  if (viewId === "simulasi") {
    renderSimulasiInputs();
    runSimulasiIPL();
  }
}

// Event Listeners
function setupEventListeners() {
  document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const view = btn.getAttribute("data-view");
      showView(view);
      if (typeof window.toggleSidebar === "function") {
        window.toggleSidebar(false);
      } else {
        const sidebar = document.querySelector(".sidebar");
        if (sidebar) sidebar.classList.remove("open");
        const backdrop = document.getElementById("sidebar-backdrop");
        if (backdrop) backdrop.style.display = "none";
      }
    });
  });

  const searchInput = document.getElementById("search-rumah-input");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      currentHousePage = 1;
      renderMasterRumah();
    });
  }

  const searchTagihanInput = document.getElementById("filter-tagihan-search");
  if (searchTagihanInput) {
    searchTagihanInput.addEventListener("input", () => {
      currentTagihanPage = 1;
      renderDaftarTagihan();
    });
  }
}

/* ==========================================================================
   1. DASHBOARD
   ========================================================================== */
function renderDashboardAlokasiKas(currentMonthName, currentYear) {
  if (!appState) return;
  const titleEl = document.getElementById("dash-alokasi-title");
  if (titleEl) titleEl.textContent = `Alokasi Kas & Kewajiban (${currentMonthName} ${currentYear})`;

  const kasRiil = appState.ringkasanKas ? (parseFloat(appState.ringkasanKas.kasSaatIni) || 0) : 0;
  const monthPgl = (appState.pengeluaran || []).filter((p) =>
    matchesMonthAndYear(p.tanggal, currentMonthName, currentYear.toString())
  );

  // Kumpulkan pos kewajiban rutin bulanan (komponenIPL aktif yang bukan Auto Kas & bukan tambahan per unit developer)
  const posList = [];
  (appState.komponenIPL || []).forEach((k) => {
    if (!k || k.aktif === false || k.isAutoKas) return;
    if (k.dibayarOleh === "IPL Developer") return;
    posList.push({ nama: k.nama, target: parseFloat(k.nominalTotal) || 0 });
  });

  // Tambahkan pos Sampah jika belum ada di komponenIPL
  const hasSampahPos = posList.some((p) => p.nama.toLowerCase().includes("sampah"));
  if (!hasSampahPos) {
    const sampahHouses = (appState.rumah || []).filter((r) => r.kelompokIPL === "IPL + Sampah").length;
    const sampahTarif = parseFloat(appState.biayaSampahDefault) || 25000;
    if (sampahHouses > 0) {
      posList.push({ nama: "Sampah", target: sampahHouses * sampahTarif });
    }
  }

  let totalSisaKewajiban = 0;
  const posItemsHtml = posList.map((pos) => {
    const needle = pos.nama.toLowerCase().trim();
    const terbayar = monthPgl
      .filter((p) => {
        const kat = String(p.kategori || "").toLowerCase();
        const ket = String(p.keterangan || "").toLowerCase();
        return kat.includes(needle) || ket.includes(needle) || (needle === "sampah" && (kat.includes("sampah") || ket.includes("sampah")));
      })
      .reduce((sum, p) => sum + (parseFloat(p.nominal) || 0), 0);

    const sisa = Math.max(0, pos.target - terbayar);
    totalSisaKewajiban += sisa;

    let badgeHtml = `<span class="badge badge-warning" style="font-size: 0.7rem;">Belum Dibayar</span>`;
    if (terbayar >= pos.target && pos.target > 0) {
      badgeHtml = `<span class="badge badge-success" style="font-size: 0.7rem;">✓ Terbayar</span>`;
    } else if (terbayar > 0) {
      badgeHtml = `<span class="badge badge-info" style="font-size: 0.7rem;">Sebagian (Sisa ${formatRp(sisa)})</span>`;
    }

    return `
      <div class="alokasi-pos-item">
        <div class="alokasi-pos-left">
          <span class="alokasi-pos-name">${pos.nama}</span>
          <span class="alokasi-pos-sub">Anggaran: ${formatRp(pos.target)} • Keluar: ${formatRp(terbayar)}</span>
        </div>
        ${badgeHtml}
      </div>
    `;
  }).join("");

  const kasBersih = kasRiil - totalSisaKewajiban;
  const piutangTunggakan = (appState.tagihan || [])
    .filter((t) => t && t.status !== "Lunas")
    .reduce((sum, t) => sum + Math.max(0, (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0)), 0);

  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setText("dash-alokasi-kas-riil", formatRp(kasRiil));
  setText("dash-alokasi-sisa-kewajiban", formatRp(totalSisaKewajiban));
  setText("dash-alokasi-tunggakan-warga", formatRp(piutangTunggakan));

  const bersihEl = document.getElementById("dash-alokasi-kas-bersih");
  if (bersihEl) {
    bersihEl.textContent = formatRp(kasBersih);
    bersihEl.style.color = kasBersih < 0 ? "var(--danger)" : "var(--success)";
  }

  const badgeEl = document.getElementById("dash-alokasi-status-badge");
  if (badgeEl) {
    if (kasBersih < 0) {
      badgeEl.className = "badge badge-danger";
      badgeEl.textContent = "Kas Minus / Kurang";
    } else if (totalSisaKewajiban === 0) {
      badgeEl.className = "badge badge-success";
      badgeEl.textContent = "Kewajiban Bln Ini Lunas";
    } else {
      badgeEl.className = "badge badge-success";
      badgeEl.textContent = "Dana Aman";
    }
  }

  const listEl = document.getElementById("dash-alokasi-pos-list");
  if (listEl) {
    listEl.innerHTML = posItemsHtml || `<div style="font-size: 0.8rem; color: var(--text-muted);">Belum ada komponen kewajiban aktif.</div>`;
  }
}

function renderDashboard() {
  if (!appState) return;
  getCalculatedKasBalance();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthName = MONTH_NAMES[now.getMonth()];

  const dashTitle = document.getElementById("dash-summary-title");
  if (dashTitle) {
    dashTitle.textContent = `Ringkasan Bulan Ini (${currentMonthName} ${currentYear})`;
  }

  const totalRumah = appState.rumah ? appState.rumah.length : 0;
  
  const currentMonthBills = (appState.tagihan || []).filter(
    (t) => t.bulan === currentMonthName && (t.tahun === currentYear.toString() || (t.periode && t.periode.includes(currentYear.toString())))
  );

  const lunasCount = currentMonthBills.filter((t) => t.status === "Lunas").length;
  const menungguCount = currentMonthBills.filter((t) => t.status === "Menunggu" || t.status === "Menunggu Pembayaran" || t.status === "Menunggu Verifikasi").length;
  const menunggakCount = currentMonthBills.filter((t) => t.status === "Menunggak").length;

  document.getElementById("kpi-total-rumah").textContent = `${totalRumah} Unit`;
  document.getElementById("kpi-menunggak").textContent = `${menungguCount + menunggakCount} Unit`;
  document.getElementById("kpi-lunas").textContent = `${lunasCount} Unit`;
  document.getElementById("kpi-kas").textContent = formatRp(appState.ringkasanKas ? appState.ringkasanKas.kasSaatIni : 0);

  const totalTagihan = currentMonthBills.reduce((acc, t) => acc + (parseFloat(t.nominal) || 0), 0);
  const totalPembayaran = currentMonthBills
    .filter((t) => t.status === "Lunas")
    .reduce((acc, t) => acc + (parseFloat(t.nominal) || 0), 0);
  const sisaTagihan = currentMonthBills
    .filter((t) => t.status !== "Lunas")
    .reduce((acc, t) => acc + (parseFloat(t.nominal) || 0), 0);

  document.getElementById("dash-total-tagihan").textContent = formatRp(totalTagihan);
  document.getElementById("dash-total-pembayaran").textContent = formatRp(totalPembayaran);
  document.getElementById("dash-sisa-tagihan").textContent = formatRp(sisaTagihan);

  document.getElementById("dash-kas-masuk").textContent = formatRp(appState.ringkasanKas ? appState.ringkasanKas.masuk : 0);
  document.getElementById("dash-kas-keluar").textContent = formatRp(appState.ringkasanKas ? appState.ringkasanKas.keluar : 0);
  const selisih = appState.ringkasanKas ? appState.ringkasanKas.selisih : 0;
  const selisihEl = document.getElementById("dash-kas-selisih");
  if (selisihEl) {
    selisihEl.textContent = formatRp(selisih);
    selisihEl.style.color = selisih < 0 ? "var(--danger)" : "var(--success)";
  }

  renderDashboardAlokasiKas(currentMonthName, currentYear);

  // Dashboard Recent Tagihan filtered to personal house for Warga role
  const recentTagihanTbody = document.getElementById("recent-tagihan-tbody");
  if (recentTagihanTbody) {
    let recentTagihanList = appState.tagihan || [];

    if (currentUser && currentUser.role === "warga" && currentUser.blokNo && currentUser.blokNo !== "-") {
      const userBlok = currentUser.blokNo.toLowerCase().trim();
      recentTagihanList = recentTagihanList.filter((t) => t.blokNo.toLowerCase().trim() === userBlok);
    } else if (currentUser && currentUser.role === "developer") {
      recentTagihanList = recentTagihanList.filter((t) => t.kelompokIPL === "IPL Developer");
    }

    if (recentTagihanList.length === 0) {
      recentTagihanTbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">Belum ada data tagihan.</td></tr>`;
    } else {
      recentTagihanTbody.innerHTML = recentTagihanList
        .slice(0, 4)
        .map((t) => {
          let badgeClass = "badge-secondary";
          if (t.status === "Lunas") badgeClass = "badge-success";
          if (t.status === "Menunggu") badgeClass = "badge-warning";
          if (t.status === "Menunggak") badgeClass = "badge-danger";

          return `
            <tr>
              <td><strong>${t.blokNo}</strong> - ${t.pemilik}</td>
              <td><span class="badge ${badgeClass}">${t.status}</span></td>
              <td style="white-space: nowrap;">${formatTableDate(t.tglBayar)}</td>
              <td style="text-align: right; font-weight: 600; white-space: nowrap;">${formatRp(t.nominal)}</td>
            </tr>
          `;
        })
        .join("");
    }
  }

  const recentPengeluaranTbody = document.getElementById("recent-pengeluaran-tbody");
  if (recentPengeluaranTbody) {
    if (!appState.pengeluaran || appState.pengeluaran.length === 0) {
      recentPengeluaranTbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-muted);">Belum ada data pengeluaran.</td></tr>`;
    } else {
      recentPengeluaranTbody.innerHTML = appState.pengeluaran
        .slice(0, 3)
        .map(
          (p) => `
          <tr>
            <td style="white-space: nowrap;">${formatTableDate(p.tanggal)}</td>
            <td><strong>${p.kategori}</strong></td>
            <td style="text-align: right; font-weight: 600; white-space: nowrap;">${formatRp(p.nominal)}</td>
          </tr>
        `
        )
        .join("");
    }
  }

  renderCharts(lunasCount, menungguCount, menunggakCount, totalRumah);
  updateAdminNotifications();
}

function renderCharts(lunas, menunggu, menunggak, total) {
  if (typeof Chart === "undefined") return;

  const ctxDonut = document.getElementById("chart-status-tagihan");
  if (ctxDonut) {
    if (donutChartInstance) donutChartInstance.destroy();
    donutChartInstance = new Chart(ctxDonut, {
      type: "doughnut",
      data: {
        labels: [`Lunas (${lunas})`, `Menunggu (${menunggu})`, `Menunggak (${menunggak})`],
        datasets: [
          {
            data: [lunas, menunggu, menunggak],
            backgroundColor: ["#10b981", "#f59e0b", "#ef4444"],
            borderWidth: 2,
            borderColor: "#ffffff"
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "right" } },
        cutout: "70%"
      }
    });
  }

  const ctxBar = document.getElementById("chart-pembayaran-history");
  if (ctxBar) {
    if (barChartInstance) barChartInstance.destroy();
    
    const now = new Date();
    const dynamicMonths = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      dynamicMonths.push(MONTH_NAMES[d.getMonth()].substring(0, 3));
    }

    const historyData = appState.grafik6Bulan && appState.grafik6Bulan.length > 0
      ? appState.grafik6Bulan
      : dynamicMonths.map((m) => ({ bulan: m, tagihan: 0, pembayaran: 0 }));

    const labels = historyData.map((g) => g.bulan);
    const dataTagihan = historyData.map((g) => g.tagihan / 1000000);
    const dataPembayaran = historyData.map((g) => g.pembayaran / 1000000);

    barChartInstance = new Chart(ctxBar, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          { label: "Tagihan (jt)", data: dataTagihan, backgroundColor: "#cbd5e1", borderRadius: 4 },
          { label: "Pembayaran (jt)", data: dataPembayaran, backgroundColor: "#2563eb", borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, ticks: { callback: (val) => `${val} jt` } }
        }
      }
    });
  }
}

/* ==========================================================================
   2. MASTER RUMAH & KOMPONEN
   ========================================================================== */
function renderMasterRumah() {
  if (!appState || !appState.rumah) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const searchVal = (document.getElementById("search-rumah-input")?.value || "").toLowerCase();
  const filtered = appState.rumah.filter(
    (r) =>
      r.blokNo.toLowerCase().includes(searchVal) ||
      r.pemilik.toLowerCase().includes(searchVal) ||
      r.noHp.toLowerCase().includes(searchVal) ||
      r.kelompokIPL.toLowerCase().includes(searchVal)
  );

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  if (currentHousePage > totalPages) currentHousePage = totalPages;

  const startIdx = (currentHousePage - 1) * itemsPerPage;
  const paginated = filtered.slice(startIdx, startIdx + itemsPerPage);

  const tbody = document.getElementById("master-rumah-tbody");
  if (tbody) {
    if (paginated.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isAdmin ? 6 : 5}" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada data rumah terdaftar.</td></tr>`;
    } else {
      tbody.innerHTML = paginated
        .map(
          (r) => `
          <tr>
            <td><strong>${r.blokNo}</strong></td>
            <td>${r.pemilik}</td>
            <td>${r.noHp}</td>
            <td><span class="badge badge-success">${r.status}</span></td>
            <td>${r.kelompokIPL}</td>
            ${
              isAdmin
                ? `<td>
                    <button class="btn btn-outline btn-sm" onclick="editRumah('${r.id}')"><i class="ri-edit-line"></i></button>
                    <button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deleteRumah('${r.id}')"><i class="ri-delete-bin-line"></i></button>
                  </td>`
                : ""
            }
          </tr>
        `
        )
        .join("");
    }
  }

  const pageNav = document.getElementById("rumah-pagination");
  if (pageNav) {
    let pagesHtml = `<button class="page-btn" onclick="changeHousePage(${currentHousePage - 1})" ${currentHousePage === 1 ? "disabled" : ""}><i class="ri-arrow-left-s-line"></i></button>`;
    for (let i = 1; i <= totalPages; i++) {
      pagesHtml += `<button class="page-btn ${i === currentHousePage ? "active" : ""}" onclick="changeHousePage(${i})">${i}</button>`;
    }
    pagesHtml += `<button class="page-btn" onclick="changeHousePage(${currentHousePage + 1})" ${currentHousePage === totalPages ? "disabled" : ""}><i class="ri-arrow-right-s-line"></i></button>`;
    pageNav.innerHTML = pagesHtml;
  }
}

function changeHousePage(page) {
  currentHousePage = page;
  renderMasterRumah();
}

function openAddRumahModal() {
  document.getElementById("form-rumah-id").value = "";
  document.getElementById("form-rumah-blok").value = "";
  document.getElementById("form-rumah-pemilik").value = "";
  document.getElementById("form-rumah-hp").value = "";
  document.getElementById("form-rumah-kelompok").value = "IPL + Sampah";
  document.getElementById("form-rumah-kelompok-mulai").value = "";
  document.getElementById("modal-rumah-title").textContent = "Tambah Rumah Baru";
  openModal("modal-rumah");
}

function editRumah(id) {
  const r = appState.rumah.find((item) => item.id === id);
  if (!r) return;

  document.getElementById("form-rumah-id").value = r.id;
  document.getElementById("form-rumah-blok").value = r.blokNo;
  document.getElementById("form-rumah-pemilik").value = r.pemilik;
  document.getElementById("form-rumah-hp").value = r.noHp;
  document.getElementById("form-rumah-kelompok").value = r.kelompokIPL;
  document.getElementById("form-rumah-kelompok-mulai").value = "";
  document.getElementById("modal-rumah-title").textContent = "Edit Data Rumah";
  openModal("modal-rumah");
}

function saveRumah() {
  const id = document.getElementById("form-rumah-id").value;
  const blok = document.getElementById("form-rumah-blok").value.trim();
  const pemilik = document.getElementById("form-rumah-pemilik").value.trim();
  const hp = document.getElementById("form-rumah-hp").value.trim();
  const kelompok = document.getElementById("form-rumah-kelompok").value;

  if (!blok || !pemilik) {
    alert("Blok/No dan Nama Pemilik wajib diisi.");
    return;
  }

  const mulaiBulan = document.getElementById("form-rumah-kelompok-mulai").value;
  const mulaiTahun = document.getElementById("form-rumah-kelompok-mulai-tahun").value || String(new Date().getFullYear());
  const sekarang = new Date();
  const berlakuSejak = mulaiBulan
    ? bulanToKey(mulaiTahun, mulaiBulan)
    : bulanToKey(String(sekarang.getFullYear()), MONTH_NAMES[sekarang.getMonth()]);

  if (id) {
    const idx = appState.rumah.findIndex((r) => r.id === id);
    if (idx !== -1) {
      const rumahLama = appState.rumah[idx];
      const riwayat = Array.isArray(rumahLama.riwayatKelompokIPL)
        ? [...rumahLama.riwayatKelompokIPL]
        : [{ sejak: "1900-01", kelompok: rumahLama.kelompokIPL || kelompok }];
      if (kelompok !== rumahLama.kelompokIPL) {
        riwayat.push({ sejak: berlakuSejak, kelompok });
      }
      riwayat.sort((a, b) => String(a.sejak).localeCompare(String(b.sejak)));
      appState.rumah[idx] = { ...rumahLama, blokNo: blok, pemilik, noHp: hp, kelompokIPL: kelompok, riwayatKelompokIPL: riwayat };

      if (kelompok !== rumahLama.kelompokIPL) {
        applyKelompokPerubahanKeTagihan(appState.rumah[idx], kelompok, berlakuSejak);
      }
    }
  } else {
    const newId = `RMH-${blok}`;
    appState.rumah.push({
      id: newId,
      blokNo: blok,
      pemilik,
      noHp: hp || "0812xxxxxxxx",
      status: "Aktif",
      kelompokIPL: kelompok,
      riwayatKelompokIPL: [{ sejak: "1900-01", kelompok }]
    });
  }

  saveState();
  closeModal("modal-rumah");
  generateAllMissingHouseUsers(true);
  updateHouseGroupCounts();
  renderMasterRumah();
  renderMasterUsers();
  renderDashboard();
  renderPerhitunganIPL();
  renderDaftarTagihan();
  renderSimulasiInputs();
  runSimulasiIPL();
}

function deleteRumah(id) {
  if (confirm("Apakah Anda yakin ingin menghapus data rumah ini?")) {
    appState.rumah = appState.rumah.filter((r) => r.id !== id);
    saveState();
    generateAllMissingHouseUsers(true);
    updateHouseGroupCounts();
    renderMasterRumah();
    renderMasterUsers();
    renderDashboard();
    renderPerhitunganIPL();
    renderSimulasiInputs();
    runSimulasiIPL();
  }
}

function renderMasterKomponen() {
  ensureMasterKomponenState();
  if (!appState || !appState.komponenIPL) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const tbody = document.getElementById("master-komponen-tbody");
  if (tbody) {
    tbody.innerHTML = appState.komponenIPL
      .map(
        (k) => `
        <tr>
          <td><strong>${k.nama}</strong></td>
          <td>${k.isAutoKas ? "<span class='badge badge-secondary'>AUTO (Sisa)</span>" : formatRp(k.nominalTotal)}</td>
          <td>${k.dibayarOleh}</td>
          <td>
            <input type="checkbox" ${k.aktif ? "checked" : ""} ${!isAdmin ? "disabled" : ""} onchange="toggleKomponenAktif('${k.id}')" style="width: 18px; height: 18px; cursor: pointer;">
          </td>
          ${
            isAdmin
              ? `<td>
                  <button class="btn btn-outline btn-sm" onclick="editKomponen('${k.id}')"><i class="ri-edit-line"></i></button>
                  <button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deleteKomponen('${k.id}')"><i class="ri-delete-bin-line"></i></button>
                </td>`
              : ""
          }
        </tr>
      `
      )
      .join("");
  }
}

function toggleKomponenAktif(id) {
  const k = appState.komponenIPL.find((item) => item.id === id);
  if (k) {
    k.aktif = !k.aktif;
    saveState();
    renderMasterKomponen();
    renderPerhitunganIPL();
    renderSimulasiInputs();
    runSimulasiIPL();
  }
}

function openAddKomponenModal() {
  document.getElementById("form-komponen-id").value = "";
  document.getElementById("form-komponen-nama").value = "";
  document.getElementById("form-komponen-nominal").value = "";
  document.getElementById("form-komponen-dibayar").value = "Semua";
  document.getElementById("form-komponen-autokas").checked = false;
  openModal("modal-komponen");
}

function editKomponen(id) {
  const k = appState.komponenIPL.find((item) => item.id === id);
  if (!k) return;

  document.getElementById("form-komponen-id").value = k.id;
  document.getElementById("form-komponen-nama").value = k.nama;
  document.getElementById("form-komponen-nominal").value = k.nominalTotal;
  document.getElementById("form-komponen-dibayar").value = k.dibayarOleh;
  document.getElementById("form-komponen-autokas").checked = k.isAutoKas;
  openModal("modal-komponen");
}

function saveKomponen() {
  const id = document.getElementById("form-komponen-id").value;
  const nama = document.getElementById("form-komponen-nama").value.trim();
  const nominal = parseFloat(document.getElementById("form-komponen-nominal").value) || 0;
  const dibayar = document.getElementById("form-komponen-dibayar").value;
  const isAutoKas = document.getElementById("form-komponen-autokas").checked;

  if (!nama) {
    alert("Nama komponen wajib diisi.");
    return;
  }

  if (id) {
    const idx = appState.komponenIPL.findIndex((k) => k.id === id);
    if (idx !== -1) {
      appState.komponenIPL[idx] = { ...appState.komponenIPL[idx], nama, nominalTotal: nominal, dibayarOleh: dibayar, isAutoKas };
    }
  } else {
    appState.komponenIPL.push({
      id: `komp-${Date.now()}`,
      nama,
      nominalTotal: nominal,
      isAutoKas,
      dibayarOleh: dibayar,
      aktif: true
    });
  }

  saveState();
  closeModal("modal-komponen");
  renderMasterKomponen();
  renderPerhitunganIPL();
  renderSimulasiInputs();
  runSimulasiIPL();
}

function deleteKomponen(id) {
  if (confirm("Apakah Anda yakin ingin menghapus komponen IPL ini?")) {
    appState.komponenIPL = appState.komponenIPL.filter((k) => k.id !== id);
    saveState({ skipCloudSync: true });
    autoSyncToGoogleSheet(true, { adminAction: true, forceReplace: true, skipPreMerge: true });
    renderMasterKomponen();
    renderPerhitunganIPL();
    renderSimulasiInputs();
    runSimulasiIPL();
    renderDashboard();
  }
}

/* ==========================================================================
   MASTER EVENT & BIAYA TAMBAHAN
   ========================================================================== */
function renderMasterEvent() {
  if (!appState || !appState.masterEvent) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const tbody = document.getElementById("master-event-tbody");
  if (tbody) {
    if (appState.masterEvent.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isAdmin ? 5 : 4}" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada event / iuran tambahan.</td></tr>`;
    } else {
      tbody.innerHTML = appState.masterEvent
        .map(
          (e) => `
          <tr>
            <td><strong>${e.nama}</strong></td>
            <td style="font-weight: 600;">${formatRp(e.nominal)} / rumah</td>
            <td>${e.dibayarOleh}</td>
            <td>
              <input type="checkbox" ${e.aktif ? "checked" : ""} ${!isAdmin ? "disabled" : ""} onchange="toggleEventAktif('${e.id}')" style="width: 18px; height: 18px; cursor: pointer;">
            </td>
            ${
              isAdmin
                ? `<td>
                    <button class="btn btn-outline btn-sm" onclick="editEvent('${e.id}')"><i class="ri-edit-line"></i></button>
                    <button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deleteEvent('${e.id}')"><i class="ri-delete-bin-line"></i></button>
                  </td>`
                : ""
            }
          </tr>
        `
        )
        .join("");
    }
  }
}

function toggleEventAktif(id) {
  const e = appState.masterEvent.find((item) => item.id === id);
  if (e) {
    e.aktif = !e.aktif;
    saveState();
    renderMasterEvent();
    renderGenerateTagihanForm();
  }
}

function openAddEventModal() {
  document.getElementById("form-event-id").value = "";
  document.getElementById("form-event-nama").value = "";
  document.getElementById("form-event-nominal").value = "";
  document.getElementById("form-event-dibayar").value = "Semua";
  document.getElementById("modal-event-title").textContent = "Tambah Event / Biaya Tambahan";
  openModal("modal-event");
}

function editEvent(id) {
  const e = appState.masterEvent.find((item) => item.id === id);
  if (!e) return;

  document.getElementById("form-event-id").value = e.id;
  document.getElementById("form-event-nama").value = e.nama;
  document.getElementById("form-event-nominal").value = e.nominal;
  document.getElementById("form-event-dibayar").value = e.dibayarOleh;
  document.getElementById("modal-event-title").textContent = "Edit Event / Biaya Tambahan";
  openModal("modal-event");
}

function saveEvent() {
  const id = document.getElementById("form-event-id").value;
  const nama = document.getElementById("form-event-nama").value.trim();
  const nominal = parseFloat(document.getElementById("form-event-nominal").value) || 0;
  const dibayar = document.getElementById("form-event-dibayar").value;

  if (!nama || nominal <= 0) {
    alert("Nama event dan nominal wajib diisi.");
    return;
  }

  if (id) {
    const idx = appState.masterEvent.findIndex((e) => e.id === id);
    if (idx !== -1) {
      appState.masterEvent[idx] = { ...appState.masterEvent[idx], nama, nominal, dibayarOleh: dibayar };
    }
  } else {
    appState.masterEvent.push({
      id: `evt-${Date.now()}`,
      nama,
      nominal,
      dibayarOleh: dibayar,
      aktif: true
    });
  }

  saveState();
  closeModal("modal-event");
  renderMasterEvent();
  renderGenerateTagihanForm();
}

function deleteEvent(id) {
  if (confirm("Apakah Anda yakin ingin menghapus event ini?")) {
    appState.masterEvent = appState.masterEvent.filter((e) => e.id !== id);
    saveState();
    renderMasterEvent();
    renderGenerateTagihanForm();
  }
}

/* ==========================================================================
   SETTING TARGET IPL & SAMPAH
   ========================================================================== */
function renderSettingTarget() {
  if (!appState || !appState.targetIPL) return;

  const tbody = document.getElementById("setting-target-tbody");
  if (tbody) {
    const rows = appState.targetIPL
      .map(
        (t) => `
        <tr>
          <td><strong>${t.kelompok}</strong></td>
          <td style="font-weight: 600;">${formatRp(t.target)}</td>
        </tr>
      `
      )
      .join("");

    const sampahRow = `
      <tr style="background: #f8fafc;">
        <td><strong>Biaya Sampah Default (Tambahan Penagihan)</strong></td>
        <td style="font-weight: 600; color: var(--primary);">${formatRp(appState.biayaSampahDefault || 25000)} / rumah</td>
      </tr>
    `;

    tbody.innerHTML = rows + sampahRow;
  }
}

function recalcTargetPlusSampah() {
  const baseVal = parseFloat(document.getElementById("target-val-2").value) || 150000;
  const sampahVal = parseFloat(document.getElementById("target-val-sampah").value) || 25000;

  document.getElementById("target-val-1").value = baseVal + sampahVal;
}

function openEditTargetModal() {
  const targetStandard = appState.targetIPL.find((t) => t.kelompok === "IPL + Sampah")?.target || 175000;
  const targetTanpaSampah = appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target || 150000;
  const targetDev = appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target || 166000;

  document.getElementById("target-val-2").value = targetTanpaSampah;
  document.getElementById("target-val-sampah").value = appState.biayaSampahDefault || 25000;
  document.getElementById("target-val-1").value = targetStandard;
  document.getElementById("target-val-3").value = targetDev;

  openModal("modal-target");
}

function saveSettingTarget() {
  const val1 = parseFloat(document.getElementById("target-val-1").value) || 175000;
  const val2 = parseFloat(document.getElementById("target-val-2").value) || 150000;
  const val3 = parseFloat(document.getElementById("target-val-3").value) || 166000;
  const valSampah = parseFloat(document.getElementById("target-val-sampah").value) || 25000;

  appState.biayaSampahDefault = valSampah;

  appState.targetIPL.forEach((t) => {
    if (t.kelompok === "IPL + Sampah") t.target = val1;
    if (t.kelompok === "IPL Tanpa Sampah") t.target = val2;
    if (t.kelompok === "IPL Developer") t.target = val3;
  });

  saveState();
  closeModal("modal-target");
  renderSettingTarget();
  renderPerhitunganIPL();
  runSimulasiIPL();
}

/* ==========================================================================
   4. PERHITUNGAN IPL (DYNAMIC CALCULATION FOR ADDITIONS & REDUCTIONS)
   ========================================================================== */
function renderPerhitunganIPL() {
  ensureMasterKomponenState();
  if (!appState) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const hasHouses = appState.rumah && appState.rumah.length > 0;
  const totalRumahAll = hasHouses ? appState.rumah.length : 31;
  const totalRumahDev = hasHouses ? (appState.rumah.filter((r) => r.kelompokIPL === "IPL Developer").length || totalRumahAll) : 2;

  const targetTanpaSampahObj = appState.targetIPL ? appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah") : null;
  const baseTargetTanpaSampah = targetTanpaSampahObj ? targetTanpaSampahObj.target : 150000;

  let generalCostsPerHomeSum = 0;

  const tbody = document.getElementById("perhitungan-ipl-tbody");
  if (!tbody) return;

  const activeKomponen = (appState.komponenIPL || []).filter((k) => {
    return k.aktif === true || String(k.aktif).toLowerCase() === "true" || k.aktif === undefined;
  });

  const rowsHtml = activeKomponen
    .map((k) => {
      let targetJmlRumah = totalRumahAll;
      if (k.dibayarOleh === "IPL Developer" || k.dibayarOleh === "Developer") {
        targetJmlRumah = totalRumahDev;
      }

      if (k.isAutoKas) {
        return `<tr id="row-auto-kas">
          <td><strong>${k.nama}</strong></td>
          <td><span class="badge badge-secondary">AUTO (Sisa)</span></td>
          <td>${k.dibayarOleh}</td>
          <td>${targetJmlRumah}</td>
          <td id="cell-kas-per-rumah" style="font-weight: 700; color: var(--success);">-</td>
          ${
            isAdmin
              ? `<td>
                  <button class="btn btn-outline btn-sm" onclick="editKomponen('${k.id}')"><i class="ri-edit-line"></i></button>
                </td>`
              : ""
          }
        </tr>`;
      }

      const costPerHome = targetJmlRumah > 0 ? k.nominalTotal / targetJmlRumah : 0;
      
      if (k.dibayarOleh !== "IPL Developer" && k.dibayarOleh !== "Developer") {
        generalCostsPerHomeSum += costPerHome;
      }

      return `
        <tr>
          <td><strong>${k.nama}</strong></td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.25rem;">
              <span style="font-size: 0.8rem; color: var(--text-muted);">Rp</span>
              <input type="number" class="form-control" style="width: 140px; font-weight: 600;" value="${k.nominalTotal}" ${!isAdmin ? "readonly style='background:#f1f5f9;'" : ""} oninput="updatePerhitunganNominalDirect('${k.id}', this.value)">
            </div>
          </td>
          <td>${k.dibayarOleh}</td>
          <td><strong style="color: var(--primary);">${targetJmlRumah}</strong></td>
          <td style="font-weight: 600;">${formatRpDecimal(costPerHome)}</td>
          ${
            isAdmin
              ? `<td>
                  <button class="btn btn-outline btn-sm" onclick="editKomponen('${k.id}')" title="Edit Master"><i class="ri-edit-line"></i></button>
                  <button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deleteKomponen('${k.id}')" title="Hapus"><i class="ri-delete-bin-line"></i></button>
                </td>`
              : ""
          }
        </tr>
      `;
    })
    .join("");

  tbody.innerHTML = rowsHtml;

  const kasPerHome = Math.max(0, baseTargetTanpaSampah - generalCostsPerHomeSum);
  const kasCell = document.getElementById("cell-kas-per-rumah");
  if (kasCell) {
    kasCell.textContent = formatRpDecimal(kasPerHome);
  }

  const generalTotalCell = document.getElementById("perhitungan-general-total");
  if (generalTotalCell) {
    generalTotalCell.textContent = `${formatRpDecimal(generalCostsPerHomeSum)}`;
  }

  const grandTotalCell = document.getElementById("perhitungan-grand-total");
  if (grandTotalCell) {
    const grandTotal = generalCostsPerHomeSum + kasPerHome;
    grandTotalCell.textContent = `${formatRpDecimal(grandTotal)}`;
  }
}

function updatePerhitunganNominalDirect(id, value) {
  if (currentUser && currentUser.role !== "admin") return;

  const nominal = parseFloat(value) || 0;
  const k = appState.komponenIPL.find((item) => item.id === id);
  if (k) {
    k.nominalTotal = nominal;
    saveState();
    renderPerhitunganIPL();
    renderSimulasiInputs();
    runSimulasiIPL();
  }
}

function updateHouseGroupCounts() {
  if (!appState || !appState.rumah) return;

  const g1 = appState.rumah.filter((r) => r.kelompokIPL === "IPL + Sampah").length;
  const g2 = appState.rumah.filter((r) => r.kelompokIPL === "IPL Tanpa Sampah").length;
  const g3 = appState.rumah.filter((r) => r.kelompokIPL === "IPL Developer").length;

  if (document.getElementById("cnt-group-1")) document.getElementById("cnt-group-1").textContent = `${g1} Rumah`;
  if (document.getElementById("cnt-group-2")) document.getElementById("cnt-group-2").textContent = `${g2} Rumah`;
  if (document.getElementById("cnt-group-3")) document.getElementById("cnt-group-3").textContent = `${g3} Rumah`;
}

function renderGenerateTagihanForm() {
  const container = document.getElementById("gen-event-checkboxes-container");
  if (!container || !appState || !appState.masterEvent) return;

  const activeEvents = appState.masterEvent.filter((e) => e.aktif);

  if (activeEvents.length === 0) {
    container.innerHTML = `<span style="font-size: 0.85rem; color: var(--text-muted);">Tidak ada event aktif. (Dapat ditambah melalui menu <strong>Master Event & Biaya Tambahan</strong>).</span>`;
    return;
  }

  container.innerHTML = activeEvents
    .map(
      (e) => `
      <label class="checkbox-item">
        <input type="checkbox" class="chk-gen-event" data-id="${e.id}" data-nama="${e.nama}" data-nominal="${e.nominal}" checked>
        <span><strong>${e.nama}</strong> (+${formatRp(e.nominal)} / rumah)</span>
      </label>
    `
    )
    .join("");

  const sampahInput = document.getElementById("gen-sampah-nominal");
  if (sampahInput) {
    sampahInput.value = appState.biayaSampahDefault || 25000;
  }
}

function processGenerateTagihan() {
  if (!appState.rumah || appState.rumah.length === 0) {
    alert("Belum ada data rumah terdaftar. Tambahkan data rumah terlebih dahulu pada menu Master Rumah.");
    return;
  }

  const bulan = document.getElementById("gen-bulan").value;
  const tahun = document.getElementById("gen-tahun").value;

  const chk1 = document.getElementById("chk-group-1").checked;
  const chk2 = document.getElementById("chk-group-2").checked;
  const chk3 = document.getElementById("chk-group-3").checked;

  const selectedGroups = [];
  if (chk1) selectedGroups.push("IPL + Sampah");
  if (chk2) selectedGroups.push("IPL Tanpa Sampah");
  if (chk3) selectedGroups.push("IPL Developer");

  if (selectedGroups.length === 0) {
    alert("Pilih minimal satu kelompok IPL untuk digenerate.");
    return;
  }

  const nominalSampahGen = parseFloat(document.getElementById("gen-sampah-nominal")?.value) || 25000;

  const selectedEvents = [];
  document.querySelectorAll(".chk-gen-event:checked").forEach((chk) => {
    selectedEvents.push({
      nama: chk.getAttribute("data-nama"),
      nominal: parseFloat(chk.getAttribute("data-nominal")) || 0
    });
  });

  const baseTargetTanpaSampah = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target) || 150000;
  const baseTargetDeveloper = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target) || 166000;

  const matchingHouses = appState.rumah.filter((r) => selectedGroups.includes(getKelompokUntukPeriode(r, tahun, bulan)));

  let generatedCount = 0;

  matchingHouses.forEach((r) => {
    const tagihanId = `TAG-${tahun}${bulan}-${r.blokNo}`;
    const exists = appState.tagihan.find((t) => t.id === tagihanId);

    const kelompok = getKelompokUntukPeriode(r, tahun, bulan);
    const rincianItems = [];
    let totalNominal = 0;

    if (kelompok === "IPL Developer") {
      rincianItems.push({ nama: "IPL Developer", nominal: baseTargetDeveloper });
      totalNominal += baseTargetDeveloper;
    } else {
      rincianItems.push({ nama: "IPL Dasar", nominal: baseTargetTanpaSampah });
      totalNominal += baseTargetTanpaSampah;

      if (kelompok === "IPL + Sampah") {
        rincianItems.push({ nama: "Iuran Sampah", nominal: nominalSampahGen });
        totalNominal += nominalSampahGen;
      }
    }

    selectedEvents.forEach((evt) => {
      rincianItems.push({ nama: evt.nama, nominal: evt.nominal });
      totalNominal += evt.nominal;
    });

    if (!exists) {
      appState.tagihan.unshift({
        id: tagihanId,
        periode: `${tahun}-${bulan}`,
        bulan: bulan,
        tahun: tahun,
        rumahId: r.id,
        blokNo: r.blokNo,
        pemilik: r.pemilik,
        kelompokIPL: kelompok,
        nominal: totalNominal,
        rincianItems: rincianItems,
        status: "Menunggu Pembayaran",
        tglBayar: "-",
        metode: "-",
        buktiTransfer: ""
      });
      generatedCount++;
    }
  });

  saveState();
  renderDashboard();
  renderDaftarTagihan();
  alert(`Berhasil meng-generate ${generatedCount} tagihan baru untuk bulan ${bulan} ${tahun}.`);
  showView("daftar-tagihan");
}

const _selectedTagihanIds = new Set();

function updateTagihanBulkBar() {
  const bar = document.getElementById("tagihan-bulk-bar");
  const infoEl = document.getElementById("tagihan-bulk-info");
  const chkAll = document.getElementById("chk-tagihan-all");
  const isAdmin = currentUser && currentUser.role === "admin";

  // Bersihkan ID yang sudah tidak valid atau sudah Lunas
  if (appState && appState.tagihan) {
    Array.from(_selectedTagihanIds).forEach((id) => {
      const t = appState.tagihan.find((item) => item.id === id);
      if (!t || t.status === "Lunas") _selectedTagihanIds.delete(id);
    });
  }

  if (bar) {
    if (isAdmin && _selectedTagihanIds.size > 0) {
      let totalSelected = 0;
      _selectedTagihanIds.forEach((id) => {
        const t = (appState.tagihan || []).find((item) => item.id === id);
        if (t) {
          const paid = parseFloat(t.jumlahDibayar) || 0;
          totalSelected += paid > 0 ? paid : (parseFloat(t.nominal) || 0);
        }
      });
      bar.style.display = "flex";
      if (infoEl) {
        infoEl.textContent = `${_selectedTagihanIds.size} tagihan dipilih (Total: ${formatRp(totalSelected)})`;
      }
    } else {
      bar.style.display = "none";
    }
  }

  if (chkAll) {
    const rowCheckboxes = Array.from(document.querySelectorAll(".chk-tagihan-row"));
    chkAll.checked = rowCheckboxes.length > 0 && rowCheckboxes.every((cb) => cb.checked);
  }
}

function onTagihanRowCheckboxChange(id, checked) {
  if (checked) {
    _selectedTagihanIds.add(id);
  } else {
    _selectedTagihanIds.delete(id);
  }
  updateTagihanBulkBar();
}

function toggleAllTagihanCheckboxes(checked) {
  const rowCheckboxes = Array.from(document.querySelectorAll(".chk-tagihan-row"));
  rowCheckboxes.forEach((cb) => {
    cb.checked = checked;
    if (checked) {
      _selectedTagihanIds.add(cb.value);
    } else {
      _selectedTagihanIds.delete(cb.value);
    }
  });
  updateTagihanBulkBar();
}

function clearTagihanBulkSelection() {
  _selectedTagihanIds.clear();
  document.querySelectorAll(".chk-tagihan-row").forEach((cb) => { cb.checked = false; });
  updateTagihanBulkBar();
}

async function submitBulkVerifikasiTagihan() {
  const isAdmin = currentUser && currentUser.role === "admin";
  if (!isAdmin) {
    alert("Hanya Admin yang berhak melakukan verifikasi massal.");
    return;
  }

  const targets = Array.from(_selectedTagihanIds)
    .map((id) => (appState.tagihan || []).find((t) => t.id === id))
    .filter((t) => t && t.status !== "Lunas");

  if (targets.length === 0) {
    alert("Pilih minimal satu tagihan yang belum Lunas.");
    return;
  }

  const todayFormatted = new Date().toLocaleDateString("id-ID");
  let totalMasuk = 0;
  targets.forEach((t) => {
    const paid = parseFloat(t.jumlahDibayar) || 0;
    totalMasuk += paid > 0 ? paid : (parseFloat(t.nominal) || 0);
  });

  if (!confirm(`Verifikasi LUNAS ${targets.length} tagihan terpilih (Total masuk Kas: ${formatRp(totalMasuk)})?`)) {
    return;
  }

  const updatedBills = [];
  const extraOverpaymentBills = [];

  targets.forEach((t) => {
    const nomBill = parseFloat(t.nominal) || 0;
    const prevPaid = parseFloat(t.jumlahDibayar) || 0;
    const actualPaid = prevPaid > 0 ? prevPaid : nomBill;

    t.status = actualPaid < nomBill ? "Menunggak" : "Lunas";
    t.jumlahDibayar = actualPaid;
    if (!t.tglBayar || t.tglBayar === "-") t.tglBayar = todayFormatted;
    if (!t.metode || t.metode === "-") t.metode = "Transfer";
    markLocalTagihanUpdated(t.id);
    updatedBills.push(t);

    if (actualPaid > nomBill) {
      const kelebihan = actualPaid - nomBill;
      const nexts = applyOverpaymentToNextMonth(t.blokNo, t.bulan, t.tahun, kelebihan) || [];
      nexts.forEach((nb) => {
        if (nb && nb.id) {
          markLocalTagihanUpdated(nb.id);
          extraOverpaymentBills.push(nb);
        }
      });
    }
  });

  getCalculatedKasBalance();
  const blokSummary = targets.map((t) => t.blokNo).join(", ");
  const logEntry = addAuditLog("Verifikasi Massal", `Verifikasi massal ${targets.length} tagihan (${blokSummary}) total ${formatRp(totalMasuk)}`);
  saveState({ skipCloudSync: true });

  const allToSync = [...updatedBills, ...extraOverpaymentBills];
  showBootLoading("Memverifikasi massal...", `Menyimpan ${targets.length} tagihan ke Google Sheet`);
  await syncVerifyTagihanFast(allToSync[0], allToSync.slice(1), logEntry, 12000);
  hideBootLoading();

  _selectedTagihanIds.clear();
  renderDaftarTagihan();
  renderDashboard();
  renderKasArusKasTable();
  renderMonitoringTunggakan();
  updateAdminNotifications();

  alert(`Berhasil memverifikasi ${targets.length} tagihan (${blokSummary}) sebesar ${formatRp(totalMasuk)} ke Kas!`);
}

function renderDaftarTagihan() {
  syncTagihanWithMasterRumah();
  autoUpdateMenunggakStatus();
  if (!appState || !appState.tagihan) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const isWarga = currentUser && currentUser.role === "warga";
  const userBlok = currentUser && currentUser.blokNo ? currentUser.blokNo.toLowerCase().trim() : "";

  const now = new Date();
  const searchInput = document.getElementById("filter-tagihan-search");
  const searchVal = (searchInput?.value || "").toLowerCase();
  const filterBulan = document.getElementById("filter-tagihan-bulan")?.value || MONTH_NAMES[now.getMonth()];
  const filterTahun = document.getElementById("filter-tagihan-tahun")?.value || now.getFullYear().toString();
  const filterStatus = document.getElementById("filter-tagihan-status")?.value || "Semua";

  if (isWarga && userBlok && userBlok !== "-") {
    if (searchInput) {
      searchInput.value = currentUser.blokNo;
      searchInput.setAttribute("readonly", "true");
      searchInput.style.background = "#f1f5f9";
    }
  } else {
    if (searchInput && searchInput.hasAttribute("readonly")) {
      searchInput.removeAttribute("readonly");
      searchInput.style.background = "";
    }
  }

  const filtered = appState.tagihan.filter((t) => {
    const matchesSearch = t.blokNo.toLowerCase().includes(searchVal) || t.pemilik.toLowerCase().includes(searchVal);
    const matchesBulan = filterBulan === "Semua" || t.bulan === filterBulan || t.periode.includes(filterBulan);
    const matchesTahun = filterTahun === "Semua" || t.tahun === filterTahun || t.periode.includes(filterTahun);

    let displayStatus = t.status;
    if (t.buktiTransfer && (t.buktiTransfer.startsWith("data:image") || t.buktiTransfer.length > 20) && displayStatus !== "Lunas") {
      displayStatus = "Menunggu Verifikasi";
      t.status = "Menunggu Verifikasi";
    } else if (displayStatus === "Menunggu") {
      displayStatus = "Menunggu Pembayaran";
    }
    const matchesStatus = filterStatus === "Semua" || displayStatus === filterStatus;

    if (currentUser && currentUser.role === "developer") {
      return t.kelompokIPL === "IPL Developer" && matchesSearch && matchesBulan && matchesTahun && matchesStatus;
    }

    if (isWarga && userBlok && userBlok !== "-") {
      const isMyBill = t.blokNo.toLowerCase().trim() === userBlok;
      return isMyBill && matchesBulan && matchesTahun && matchesStatus;
    }

    return matchesSearch && matchesBulan && matchesTahun && matchesStatus;
  });

  // Prioritize "Menunggu Verifikasi" bills at the top for Admin
  filtered.sort((a, b) => {
    const aVerif = a.status === "Menunggu Verifikasi" ? 1 : 0;
    const bVerif = b.status === "Menunggu Verifikasi" ? 1 : 0;
    if (aVerif !== bVerif) return bVerif - aVerif;
    return 0;
  });

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  if (currentTagihanPage > totalPages) currentTagihanPage = totalPages;

  const startIdx = (currentTagihanPage - 1) * itemsPerPage;
  const paginated = filtered.slice(startIdx, startIdx + itemsPerPage);

  const tbody = document.getElementById("daftar-tagihan-tbody");
  if (tbody) {
    if (paginated.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">${isWarga ? `Belum ada tagihan untuk rumah ${currentUser.blokNo}.` : "Belum ada data tagihan."}</td></tr>`;
    } else {
      tbody.innerHTML = paginated
        .map((t, idx) => {
          let displayStatus = t.status || "Menunggu Pembayaran";
          if (displayStatus === "Menunggu") displayStatus = "Menunggu Pembayaran";
          if (displayStatus === "Menunggu Pembayaran") {
            t.buktiTransfer = "";
          }

          let badgeClass = "badge-secondary";
          if (displayStatus === "Lunas") badgeClass = "badge-success";
          if (displayStatus === "Menunggu Pembayaran") badgeClass = "badge-warning";
          if (displayStatus === "Menunggu Verifikasi") badgeClass = "badge-info";
          if (displayStatus === "Menunggak") badgeClass = "badge-danger";

          const globalIndex = startIdx + idx + 1;
          const userBlokClean = currentUser && currentUser.blokNo ? normalizeBlok(currentUser.blokNo) : "";
          const billBlokClean = normalizeBlok(t.blokNo);
          const isMyHouse = userBlokClean !== "" && userBlokClean !== "-" && userBlokClean === billBlokClean;

          const numNominal = parseFloat(t.nominal) || 0;
          const numDibayar = parseFloat(t.jumlahDibayar) || 0;
          const numDeposit = parseFloat(t.potonganDeposit) || 0;

          // Display Nominal Tagihan with discount badge if applied
          let nominalTagihanHtml = `<span style="font-weight: 600;">${formatRp(numNominal)}</span>`;
          if (numDeposit > 0) {
            nominalTagihanHtml += `<br><small style="color: #059669; font-size: 0.73rem; font-weight: 600;"><i class="ri-discount-percent-line"></i> Potongan lebih bayar: -${formatRp(numDeposit)}</small>`;
          }

          // Display Jumlah Dibayar column
          let jumlahDibayarHtml = `<span style="color: var(--text-muted);">-</span>`;
          if (displayStatus === "Lunas" || numDibayar > 0) {
            const actualShow = numDibayar > 0 ? numDibayar : numNominal;
            jumlahDibayarHtml = `<span style="font-weight: 700; color: #0284c7;">${formatRp(actualShow)}</span>`;
            if (numDibayar > numNominal) {
              const lebih = numDibayar - numNominal;
              jumlahDibayarHtml += `<br><small style="color: #d97706; font-size: 0.73rem; font-weight: 600;"><i class="ri-arrow-right-up-line"></i> Lebih +${formatRp(lebih)} ke bln dpn</small>`;
            }
          } else if (displayStatus === "Menunggu Verifikasi" && numDibayar > 0) {
            jumlahDibayarHtml = `<span style="color: var(--text-main); font-weight: 600;">${formatRp(numDibayar)}</span><br><small style="color: var(--text-muted); font-size: 0.73rem;">(Menunggu cek)</small>`;
          }

          return `
            <tr>
              <td class="role-admin-only" style="text-align: center;">
                ${
                  isAdmin && displayStatus !== "Lunas"
                    ? `<input type="checkbox" class="chk-tagihan-row" value="${t.id}" ${_selectedTagihanIds.has(t.id) ? "checked" : ""} onchange="onTagihanRowCheckboxChange('${t.id}', this.checked)">`
                    : ""
                }
              </td>
              <td>${globalIndex}</td>
              <td><strong>${t.blokNo}</strong></td>
              <td>${t.pemilik}</td>
              <td>${t.kelompokIPL}</td>
              <td>${nominalTagihanHtml}</td>
              <td>${jumlahDibayarHtml}</td>
              <td><span class="badge ${badgeClass}">${displayStatus}</span></td>
              <td>
                <button class="btn btn-outline btn-sm" onclick="viewDetailTagihan('${t.id}')" title="Lihat Detail"><i class="ri-eye-line"></i></button>
                ${isAdmin ? `<button class="btn btn-outline btn-sm" onclick="openEditTagihanModal('${t.id}')" title="Edit Nominal Tagihan"><i class="ri-edit-line"></i></button>` : ""}
                ${
                  displayStatus !== "Lunas" && isMyHouse
                    ? displayStatus === "Menunggu Verifikasi"
                      ? `<button class="btn btn-outline btn-sm" onclick="openFormPembayaran('${t.id}')" title="Ubah Bukti Transfer"><i class="ri-image-edit-line"></i> Ubah Bukti</button>`
                      : `<button class="btn btn-primary btn-sm" onclick="openFormPembayaran('${t.id}')" title="Bayar / Upload Bukti"><i class="ri-checkbox-circle-line"></i> Bayar</button>`
                    : ""
                }
                ${
                  t.status !== "Lunas" && isAdmin
                    ? `<button class="btn btn-success btn-sm" onclick="openVerifikasiModal('${t.id}')" title="Verifikasi LUNAS & Masuk Kas"><i class="ri-check-double-line"></i> Verifikasi</button>`
                    : ""
                }
                ${
                  isAdmin && (displayStatus === "Lunas" || displayStatus === "Menunggu Verifikasi" || (t.buktiTransfer && t.buktiTransfer.length > 20))
                    ? `<button class="btn btn-outline btn-sm" style="color: #ef4444; border-color: #ef4444;" onclick="resetTagihanMenungguPembayaran('${t.id}')" title="Reset ke Belum Bayar (Hapus Bukti)"><i class="ri-refresh-line"></i></button>`
                    : ""
                }
              </td>
            </tr>
          `;
        })
        .join("");
    }
  }

  const pageNav = document.getElementById("tagihan-pagination");
  if (pageNav) {
    let pagesHtml = `<button class="page-btn" onclick="changeTagihanPage(${currentTagihanPage - 1})" ${currentTagihanPage === 1 ? "disabled" : ""}><i class="ri-arrow-left-s-line"></i></button>`;
    for (let i = 1; i <= totalPages; i++) {
      pagesHtml += `<button class="page-btn ${i === currentTagihanPage ? "active" : ""}" onclick="changeTagihanPage(${i})">${i}</button>`;
    }
    pagesHtml += `<button class="page-btn" onclick="changeTagihanPage(${currentTagihanPage + 1})" ${currentTagihanPage === totalPages ? "disabled" : ""}><i class="ri-arrow-right-s-line"></i></button>`;
    pageNav.innerHTML = pagesHtml;
  }

  updateTagihanBulkBar();

  updateAdminNotifications();
}

function changeTagihanPage(page) {
  currentTagihanPage = page;
  renderDaftarTagihan();
}

function openEditTagihanModal(id) {
  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  document.getElementById("edit-tagihan-id").value = t.id;
  document.getElementById("edit-tagihan-warga").value = `${t.blokNo} - ${t.pemilik} (${t.kelompokIPL})`;
  document.getElementById("edit-tagihan-nominal").value = t.nominal;
  
  const catInput = document.getElementById("edit-tagihan-catatan");
  if (catInput) {
    catInput.value = t.catatanKhusus || "";
  }
  
  openModal("modal-edit-tagihan");
}

function saveEditTagihanNominal() {
  const id = document.getElementById("edit-tagihan-id").value;
  const nom = parseFloat(document.getElementById("edit-tagihan-nominal").value) || 0;
  const catInput = document.getElementById("edit-tagihan-catatan");
  const cat = catInput ? catInput.value.trim() : "";

  const t = appState.tagihan.find((item) => item.id === id);
  if (t) {
    t.nominal = nom;
    t.catatanKhusus = cat;

    if (cat) {
      if (!t.rincianItems) t.rincianItems = [];
      const existingNote = t.rincianItems.find((item) => item.isCustomNote);
      if (existingNote) {
        existingNote.nama = cat;
        existingNote.nominal = nom;
      } else {
        t.rincianItems.push({ nama: `Penyesuaian: ${cat}`, nominal: nom, isCustomNote: true });
      }
    }

    saveState();
    autoSyncToGoogleSheet(true, { adminAction: true, forceReplace: true, skipPreMerge: true });
    closeModal("modal-edit-tagihan");
    renderDaftarTagihan();
    renderDashboard();
    alert(`Berhasil memperbarui tagihan rumah ${t.blokNo} (${t.pemilik})!`);
  }
}

function viewDetailTagihan(id) {
  currentDetailTagihanId = id;
  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  const btnReset = document.getElementById("btn-detail-reset");
  const btnVerif = document.getElementById("btn-detail-verifikasi");
  if (btnReset) {
    btnReset.style.display = (currentUser && currentUser.role === "admin") ? "inline-flex" : "none";
  }
  if (btnVerif) {
    btnVerif.style.display = (currentUser && currentUser.role === "admin" && t.status !== "Lunas") ? "inline-flex" : "none";
  }

  document.getElementById("detail-val-rumah").textContent = `${t.blokNo} - ${t.pemilik}`;
  document.getElementById("detail-val-kelompok").textContent = t.kelompokIPL;
  document.getElementById("detail-val-bulan").textContent = `${t.bulan || MONTH_NAMES[new Date().getMonth()]} ${t.tahun || new Date().getFullYear()}`;
  document.getElementById("detail-val-nominal").textContent = formatRp(t.nominal);

  let displayStatus = t.status || "Menunggu Pembayaran";
  if (displayStatus === "Menunggu") displayStatus = "Menunggu Pembayaran";
  if (displayStatus === "Menunggu Pembayaran") {
    t.buktiTransfer = "";
  }

  let badgeClass = "badge-secondary";
  if (displayStatus === "Lunas") badgeClass = "badge-success";
  if (displayStatus === "Menunggu Pembayaran") badgeClass = "badge-warning";
  if (displayStatus === "Menunggu Verifikasi") badgeClass = "badge-info";
  if (displayStatus === "Menunggak") badgeClass = "badge-danger";

  document.getElementById("detail-val-status").innerHTML = `<span class="badge ${badgeClass}">${displayStatus}</span>`;

  const tbody = document.getElementById("detail-rincian-tbody");

  if (tbody) {
    if (typeof t.rincianItems === "string") {
      try { t.rincianItems = JSON.parse(t.rincianItems); } catch (e) { t.rincianItems = []; }
    }
    if (Array.isArray(t.rincianItems) && t.rincianItems.length > 0) {
      tbody.innerHTML = t.rincianItems
        .map(
          (item) => `
          <tr>
            <td>${item.nama}</td>
            <td style="text-align: right; font-weight: 600;">${formatRpDecimal(item.nominal)}</td>
          </tr>
        `
        )
        .join("");
    } else {
      const totalRumah = appState.rumah.length || 31;
      let fixedSum = 0;
      const rows = appState.komponenIPL
        .filter((k) => k.aktif)
        .map((k) => {
          if (k.isAutoKas) {
            const kasPerHome = Math.max(0, t.nominal - fixedSum);
            return `
              <tr>
                <td>${k.nama}</td>
                <td style="text-align: right;">${formatRpDecimal(kasPerHome)}</td>
              </tr>
            `;
          }
          const c = k.nominalTotal / totalRumah;
          fixedSum += c;
          return `
            <tr>
              <td>${k.nama}</td>
              <td style="text-align: right;">${formatRpDecimal(c)}</td>
            </tr>
          `;
        })
        .join("");

      tbody.innerHTML = rows;
    }
  }

  document.getElementById("detail-val-total-rounded").textContent = formatRp(t.nominal).replace("Rp ", "");

  const wrapper = document.getElementById("detail-bukti-wrapper");
  const imgEl = document.getElementById("detail-bukti-img");
  const infoEl = document.getElementById("detail-bukti-info");

  if (wrapper && imgEl && infoEl) {
    if (t.buktiTransfer && t.buktiTransfer.length > 10) {
      imgEl.src = t.buktiTransfer;
      const dibayarInfo = t.jumlahDibayar ? ` | Jumlah Ditransfer: ${formatRp(t.jumlahDibayar)}` : "";
      infoEl.textContent = `Tanggal Bayar: ${t.tglBayar || "-"} | Metode: ${t.metode || "-"}${dibayarInfo}`;
      wrapper.style.display = "block";
    } else {
      wrapper.style.display = "none";
      imgEl.src = "";
    }
  }

  showView("detail-tagihan");
}

function openFormPembayaran(id) {
  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  const houseBlok = normalizeBlok(t.blokNo);
  const houseBills = (appState.tagihan || []).filter(
    (b) => normalizeBlok(b.blokNo) === houseBlok
  );

  // Populate Month Selector with all house bills chronologically
  const selectEl = document.getElementById("bayar-form-select-bulan");
  if (selectEl) {
    houseBills.sort((a, b) => {
      const yearA = parseInt(a.tahun, 10) || 2026;
      const yearB = parseInt(b.tahun, 10) || 2026;
      if (yearA !== yearB) return yearA - yearB;
      return MONTH_NAMES.indexOf(a.bulan) - MONTH_NAMES.indexOf(b.bulan);
    });

    selectEl.innerHTML = houseBills
      .map((b) => {
        let stLabel = b.status || "Menunggu";
        if (stLabel === "Menunggu") stLabel = "Menunggu Pembayaran";
        const isCurrent = b.id === t.id;
        let badgeIcon = "⏳ Belum Bayar";
        if (b.status === "Lunas") badgeIcon = "✓ Lunas";
        else if (b.status === "Menunggak") badgeIcon = "⚠️ Menunggak";
        else if (b.status === "Menunggu Verifikasi") badgeIcon = "🔍 Menunggu Verifikasi";

        return `<option value="${b.id}" ${isCurrent ? "selected" : ""}>${b.bulan} ${b.tahun} - ${formatRp(b.nominal)} (${badgeIcon})</option>`;
      })
      .join("");
  }

  loadDataToFormPembayaran(t);
  showView("form-pembayaran");
}

function onPilihBulanBayarChange(selectedId) {
  const t = appState.tagihan.find((item) => item.id === selectedId);
  if (!t) return;
  loadDataToFormPembayaran(t);
}

function loadDataToFormPembayaran(t) {
  document.getElementById("bayar-form-id").value = t.id;
  document.getElementById("bayar-form-rumah").textContent = `${t.blokNo} - ${t.pemilik}`;
  
  const bulanTextEl = document.getElementById("bayar-form-bulan");
  if (bulanTextEl) {
    bulanTextEl.textContent = `${t.bulan || MONTH_NAMES[new Date().getMonth()]} ${t.tahun || new Date().getFullYear()}`;
  }

  document.getElementById("bayar-form-total").textContent = formatRp(t.nominal);
  document.getElementById("bayar-form-nominal").value = t.jumlahDibayar || t.nominal;

  let displayStatus = t.status || "Menunggu Pembayaran";
  if (displayStatus === "Menunggu") displayStatus = "Menunggu Pembayaran";

  let badgeClass = "badge-secondary";
  if (displayStatus === "Lunas") badgeClass = "badge-success";
  if (displayStatus === "Menunggu Pembayaran") badgeClass = "badge-warning";
  if (displayStatus === "Menunggu Verifikasi") badgeClass = "badge-info";
  if (displayStatus === "Menunggak") badgeClass = "badge-danger";

  document.getElementById("bayar-form-status").className = `badge ${badgeClass}`;
  document.getElementById("bayar-form-status").textContent = displayStatus;

  if (t.buktiTransfer && t.buktiTransfer.startsWith("data:image")) {
    document.getElementById("preview-bukti-wrapper").style.display = "block";
    document.getElementById("img-preview-bukti").src = t.buktiTransfer;
  } else {
    document.getElementById("preview-bukti-wrapper").style.display = "none";
    document.getElementById("img-preview-bukti").src = "";
  }
}

function compressImageBase64(file, maxWidth = 500, maxHeight = 500, quality = 0.55, maxChars = 42000) {
  return new Promise((resolve) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      resolve("");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => resolve("");
    reader.onload = (e) => {
      const img = new Image();
      reader.onerror = () => resolve("");
      img.onerror = () => resolve(e.target.result);
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let q = quality;
        let compressedDataUrl = canvas.toDataURL("image/jpeg", q);
        
        // Ensure compressed image fits within maxChars
        while (compressedDataUrl.length > maxChars && q > 0.2) {
          q -= 0.1;
          compressedDataUrl = canvas.toDataURL("image/jpeg", q);
        }

        resolve(compressedDataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function previewBuktiTransfer(input) {
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const compressedBase64 = await compressImageBase64(file, 700, 700, 0.65, 120000);
    document.getElementById("img-preview-bukti").src = compressedBase64;
    document.getElementById("preview-bukti-wrapper").style.display = "block";
  }
}

async function simpanFormPembayaran() {
  const id = document.getElementById("bayar-form-id").value;
  const tgl = document.getElementById("bayar-form-tanggal").value;
  const metode = document.getElementById("bayar-form-metode").value;
  const fileInput = document.getElementById("file-bukti-transfer") || document.getElementById("bayar-form-bukti");
  let previewImg = document.getElementById("img-preview-bukti").src;

  if (fileInput && fileInput.files && fileInput.files[0]) {
    try {
      previewImg = await compressImageBase64(fileInput.files[0], 700, 700, 0.65, 120000);
    } catch (e) {
      console.error("Image compression error:", e);
    }
  }

  const t = appState.tagihan.find((item) => item.id === id);
  if (t) {
    const inputNominal = parseFloat(document.getElementById("bayar-form-nominal")?.value) || t.nominal;
    t.jumlahDibayar = inputNominal;
    t.tglBayar = tgl ? tgl.split("-").reverse().join("/") : new Date().toLocaleDateString("id-ID");
    t.metode = metode;
    if (previewImg && !previewImg.endsWith("#") && previewImg.length > 50) {
      t.buktiTransfer = previewImg;
    }

    t.status = "Menunggu Verifikasi";
    markLocalTagihanUpdated(t.id);
    const logEntry = addAuditLog("Upload Pembayaran", `Warga rumah ${t.blokNo} (${t.pemilik}) mengunggah pembayaran sebesar ${formatRp(inputNominal)} (Tagihan: ${formatRp(t.nominal)})`);
    saveState({ skipCloudSync: true });

    // Loading tetap dipertahankan agar warga yakin bukti bayar sudah terkirim & tersinkron
    showBootLoading("Menyinkronkan pembayaran...", "Mengunggah bukti bayar ke Google Drive & Sheet");
    await syncUploadBuktiFast(t, logEntry);
    hideBootLoading();

    alert("Bukti pembayaran berhasil dikompresi & dikirim! Status telah diubah menjadi 'Menunggu Verifikasi'. Silakan tunggu verifikasi admin.");

    showView("daftar-tagihan");
    renderDashboard();
    renderKasArusKasTable();
  }
}

function ensureNextMonthBill(blokNo, currentMonth, currentYear) {
  if (!appState || !appState.tagihan) return null;

  const currentMonthIdx = MONTH_NAMES.indexOf(currentMonth);
  if (currentMonthIdx === -1) return null;

  const nextMonthIdx = (currentMonthIdx + 1) % 12;
  const nextMonthName = MONTH_NAMES[nextMonthIdx];
  const nextYear = (nextMonthIdx === 0) ? (parseInt(currentYear, 10) + 1).toString() : currentYear.toString();

  const cleanBlok = normalizeBlok(blokNo);
  let nextBill = appState.tagihan.find(
    (t) => normalizeBlok(t.blokNo) === cleanBlok && t.bulan === nextMonthName && (t.tahun || "").toString() === nextYear
  );

  // If next month bill does not exist yet, generate it from house info
  if (!nextBill) {
    const r = (appState.rumah || []).find((h) => normalizeBlok(h.blokNo) === cleanBlok);
    if (!r) return null;

    const baseTargetTanpaSampah = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target) || 150000;
    const baseTargetDeveloper = (appState.targetIPL && appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target) || 166000;
    const defaultSampah = appState.biayaSampahDefault || 25000;

    const rincianItems = [];
    let totalNominal = 0;

    if (r.kelompokIPL === "IPL Developer") {
      rincianItems.push({ nama: "IPL Developer", nominal: baseTargetDeveloper });
      totalNominal += baseTargetDeveloper;
    } else {
      rincianItems.push({ nama: "IPL Dasar", nominal: baseTargetTanpaSampah });
      totalNominal += baseTargetTanpaSampah;
      if (r.kelompokIPL === "IPL + Sampah") {
        rincianItems.push({ nama: "Iuran Sampah", nominal: defaultSampah });
        totalNominal += defaultSampah;
      }
    }

    nextBill = {
      id: `TAG-${nextYear}${nextMonthName}-${cleanBlok}`,
      periode: `${nextYear}-${nextMonthName}`,
      bulan: nextMonthName,
      tahun: nextYear,
      rumahId: r.id || `RMH-${cleanBlok}`,
      blokNo: cleanBlok,
      pemilik: r.pemilik,
      kelompokIPL: r.kelompokIPL,
      nominal: totalNominal,
      rincianItems: rincianItems,
      status: "Menunggu Pembayaran",
      tglBayar: "-",
      metode: "-",
      buktiTransfer: ""
    };
    appState.tagihan.push(nextBill);
  }

  // Ensure rincianItems is an array
  if (typeof nextBill.rincianItems === "string") {
    try { nextBill.rincianItems = JSON.parse(nextBill.rincianItems); } catch (e) { nextBill.rincianItems = []; }
  }
  if (!Array.isArray(nextBill.rincianItems)) nextBill.rincianItems = [];

  return { nextBill, nextMonthName, nextYear, cleanBlok };
}

function applyOverpaymentToNextMonth(blokNo, currentMonth, currentYear, kelebihan, collectedBills = []) {
  if (!appState || !appState.tagihan || kelebihan <= 0) return collectedBills;

  const ensured = ensureNextMonthBill(blokNo, currentMonth, currentYear);
  if (!ensured) return collectedBills;
  const { nextBill, nextMonthName, nextYear, cleanBlok } = ensured;

  // Remove any previous deduction item for this month to prevent duplicate notes
  nextBill.rincianItems = nextBill.rincianItems.filter((item) => !item.nama.includes("Potongan Lebih Bayar"));

  if (kelebihan >= nextBill.nominal) {
    const coveredNominal = nextBill.nominal;
    const remainingSurplus = kelebihan - coveredNominal;

    nextBill.potonganDeposit = (nextBill.potonganDeposit || 0) + coveredNominal;
    nextBill.rincianItems.push({
      nama: `Potongan Lebih Bayar (${currentMonth} ${currentYear})`,
      nominal: -coveredNominal,
      isDeposit: true
    });
    nextBill.nominal = 0;
    nextBill.jumlahDibayar = 0;
    nextBill.status = "Lunas";
    nextBill.tglBayar = "Lunas (Lebih Bayar Bulan Lalu)";
    nextBill.metode = "Saldo Lebih Bayar";
    nextBill.catatanKhusus = `Lunas otomatis dari kelebihan bayar ${currentMonth} ${currentYear}`;

    collectedBills.push(nextBill);

    // If there is still remaining surplus, cascade to subsequent month!
    if (remainingSurplus > 0) {
      applyOverpaymentToNextMonth(cleanBlok, nextMonthName, nextYear, remainingSurplus, collectedBills);
    }
  } else {
    nextBill.potonganDeposit = (nextBill.potonganDeposit || 0) + kelebihan;
    nextBill.nominal = Math.max(0, nextBill.nominal - kelebihan);
    nextBill.rincianItems.push({
      nama: `Potongan Lebih Bayar (${currentMonth} ${currentYear})`,
      nominal: -kelebihan,
      isDeposit: true
    });
    nextBill.catatanKhusus = `Dipotong lebih bayar ${currentMonth} Rp ${kelebihan.toLocaleString("id-ID")}`;
    collectedBills.push(nextBill);
  }
  return collectedBills;
}

function applyUnderpaymentToNextMonth(blokNo, currentMonth, currentYear, kekurangan) {
  if (!appState || !appState.tagihan || kekurangan <= 0) return [];

  const ensured = ensureNextMonthBill(blokNo, currentMonth, currentYear);
  if (!ensured) return [];
  const { nextBill } = ensured;

  const itemLabel = `Kekurangan Bayar (${currentMonth} ${currentYear})`;
  // Hindari duplikasi jika bulan ini diverifikasi ulang: kurangi nominal lama dulu
  const prevShortfall = nextBill.rincianItems
    .filter((item) => item && item.nama === itemLabel)
    .reduce((sum, item) => sum + (parseFloat(item.nominal) || 0), 0);
  nextBill.rincianItems = nextBill.rincianItems.filter((item) => !item || item.nama !== itemLabel);

  nextBill.nominal = Math.max(0, (parseFloat(nextBill.nominal) || 0) - prevShortfall) + kekurangan;
  nextBill.rincianItems.push({
    nama: itemLabel,
    nominal: kekurangan,
    isUnderpayment: true
  });
  nextBill.catatanKhusus = `Ditambah kurang bayar ${currentMonth} ${currentYear} Rp ${kekurangan.toLocaleString("id-ID")}`;

  // Jika tagihan bulan berikutnya sebelumnya Lunas tapi sekarang kurang dari nominal baru, buka kembali agar kekurangannya tertagih
  if (nextBill.status === "Lunas" && (parseFloat(nextBill.jumlahDibayar) || 0) < nextBill.nominal) {
    nextBill.status = "Menunggu Pembayaran";
  }

  return [nextBill];
}

function parseRupiahInput(val) {
  if (typeof val === "number") return val;
  if (!val) return 0;
  const str = String(val).trim();
  let cleaned = str.replace(/[^0-9,\.]/g, "");
  if (cleaned.includes(".") && !cleaned.includes(",")) {
    if ((cleaned.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, "");
    }
  } else if (cleaned.includes(",") && !cleaned.includes(".")) {
    if ((cleaned.match(/,/g) || []).length > 1 || /,\d{3}$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, "");
    } else {
      cleaned = cleaned.replace(",", ".");
    }
  } else if (cleaned.includes(".") && cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }
  return parseFloat(cleaned) || 0;
}

function openVerifikasiModal(id) {
  const isAdmin = currentUser && currentUser.role === "admin";
  if (!isAdmin) {
    alert("Hanya Admin yang berhak memverifikasi pembayaran.");
    return;
  }

  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  const idInput = document.getElementById("verif-tagihan-id");
  if (!idInput) {
    return;
  }

  idInput.value = t.id;
  document.getElementById("verif-warga-nama").textContent = `${t.blokNo} - ${t.pemilik} (${t.kelompokIPL || "IPL"})`;
  document.getElementById("verif-periode-info").textContent = `Periode: ${t.bulan || ""} ${t.tahun || ""} • Status: ${t.status}`;
  
  const statusBadge = document.getElementById("verif-status-badge");
  if (statusBadge) {
    statusBadge.textContent = t.status || "Menunggu Verifikasi";
    statusBadge.className = `badge ${t.status === "Lunas" ? "badge-success" : t.status === "Menunggu Verifikasi" ? "badge-info" : "badge-warning"}`;
  }

  // Bukti Transfer
  const buktiImg = document.getElementById("verif-bukti-img");
  const buktiLink = document.getElementById("verif-bukti-link");
  const buktiEmpty = document.getElementById("verif-bukti-empty");

  const hasBukti = !!(t.buktiTransfer && t.buktiTransfer.length > 20 && t.buktiTransfer !== "-");
  if (hasBukti) {
    if (buktiImg) { buktiImg.src = t.buktiTransfer; buktiImg.style.display = "inline-block"; }
    if (buktiLink) { buktiLink.href = t.buktiTransfer; buktiLink.style.display = "inline"; }
    if (buktiEmpty) buktiEmpty.style.display = "none";
  } else {
    if (buktiImg) { buktiImg.src = ""; buktiImg.style.display = "none"; }
    if (buktiLink) buktiLink.style.display = "none";
    if (buktiEmpty) buktiEmpty.style.display = "block";
  }

  // Nominal Tagihan & Nominal Ditransfer
  document.getElementById("verif-nominal-tagihan").value = formatRp(t.nominal);
  
  const defaultPaid = parseFloat(t.jumlahDibayar) || parseFloat(t.nominal) || 0;
  const bayarInput = document.getElementById("verif-nominal-bayar");
  if (bayarInput) {
    bayarInput.value = defaultPaid;
  }

  // Tanggal Bayar
  const tglInput = document.getElementById("verif-tanggal-bayar");
  if (tglInput) {
    if (t.tglBayar && t.tglBayar !== "-" && !t.tglBayar.includes("Sudah") && !t.tglBayar.includes("Lebih")) {
      const parts = t.tglBayar.split(/[\/\-]/);
      if (parts.length === 3 && parts[2].length === 4) {
        tglInput.value = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
      } else {
        tglInput.value = new Date().toISOString().split("T")[0];
      }
    } else {
      tglInput.value = new Date().toISOString().split("T")[0];
    }
  }

  // Metode
  const metodeSelect = document.getElementById("verif-metode-bayar");
  if (metodeSelect) {
    metodeSelect.value = t.metode && t.metode !== "-" ? t.metode : "Transfer";
  }

  // Catatan
  const catatanInput = document.getElementById("verif-catatan");
  if (catatanInput) {
    catatanInput.value = t.catatanKhusus || "";
  }

  onVerifNominalInput(defaultPaid);
  openModal("modal-verifikasi-tagihan");
}

function onVerifNominalInput(val) {
  const id = document.getElementById("verif-tagihan-id")?.value;
  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  const diffBox = document.getElementById("verif-diff-box");
  if (!diffBox) return;

  const currentPaid = parseRupiahInput(val);
  const billNominal = parseFloat(t.nominal) || 0;

  if (currentPaid <= 0) {
    diffBox.style.display = "none";
    return;
  }

  diffBox.style.display = "block";
  if (currentPaid > billNominal) {
    const diff = currentPaid - billNominal;
    diffBox.style.background = "#ecfdf5";
    diffBox.style.color = "#065f46";
    diffBox.style.border = "1px solid #a7f3d0";
    diffBox.innerHTML = `<i class="ri-arrow-right-up-line" style="font-weight:700;"></i> <strong>Lebih Bayar ${formatRp(diff)}</strong>: Kelebihan ini otomatis dialokasikan sebagai potongan tagihan bulan berikutnya.`;
  } else if (currentPaid < billNominal) {
    const diff = billNominal - currentPaid;
    diffBox.style.background = "#fffbeb";
    diffBox.style.color = "#92400e";
    diffBox.style.border = "1px solid #fde68a";
    diffBox.innerHTML = `<i class="ri-alert-line" style="font-weight:700;"></i> <strong>Kurang Bayar ${formatRp(diff)}</strong>: Nominal ${formatRp(currentPaid)} masuk Kas, dan sisa kekurangan ${formatRp(diff)} tercatat sebagai <strong>Menunggak</strong> di Monitoring Tunggakan.`;
  } else {
    diffBox.style.background = "#eff6ff";
    diffBox.style.color = "#1e40af";
    diffBox.style.border = "1px solid #bfdbfe";
    diffBox.innerHTML = `<i class="ri-checkbox-circle-line" style="font-weight:700;"></i> <strong>Sesuai</strong>: Pembayaran pas sebesar ${formatRp(currentPaid)}.`;
  }
}

async function submitVerifikasiTagihan() {
  const id = document.getElementById("verif-tagihan-id")?.value;
  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  const rawPaid = document.getElementById("verif-nominal-bayar")?.value;
  const actualPaid = parseRupiahInput(rawPaid);
  if (actualPaid <= 0) {
    alert("Nominal pembayaran harus lebih dari 0.");
    return;
  }

  const rawTgl = document.getElementById("verif-tanggal-bayar")?.value;
  const tglBayarFormatted = rawTgl ? rawTgl.split("-").reverse().join("/") : new Date().toLocaleDateString("id-ID");
  const metode = document.getElementById("verif-metode-bayar")?.value || "Transfer";
  const catatan = document.getElementById("verif-catatan")?.value.trim() || "";

  const isKurangBayar = actualPaid < (parseFloat(t.nominal) || 0);
  t.status = isKurangBayar ? "Menunggak" : "Lunas";
  t.jumlahDibayar = actualPaid;
  t.tglBayar = tglBayarFormatted;
  t.metode = metode;
  if (catatan) {
    t.catatanKhusus = catatan;
  } else if (isKurangBayar) {
    const kekurangan = (parseFloat(t.nominal) || 0) - actualPaid;
    t.catatanKhusus = `Kurang bayar ${formatRp(kekurangan)} (dibayar ${formatRp(actualPaid)} dari ${formatRp(t.nominal)})`;
  }
  markLocalTagihanUpdated(t.id);

  let extraInfo = "";
  let affectedNextBills = [];
  if (actualPaid > t.nominal) {
    const kelebihan = actualPaid - t.nominal;
    affectedNextBills = applyOverpaymentToNextMonth(t.blokNo, t.bulan, t.tahun, kelebihan) || [];
    affectedNextBills.forEach((nb) => { if (nb && nb.id) markLocalTagihanUpdated(nb.id); });
    extraInfo = `\n\nKelebihan Rp ${kelebihan.toLocaleString("id-ID")} otomatis dialokasikan sebagai potongan tagihan bulan berikutnya!`;
  } else if (isKurangBayar) {
    const kekurangan = (parseFloat(t.nominal) || 0) - actualPaid;
    extraInfo = `\n\nStatus dicatat Menunggak karena kurang bayar ${formatRp(kekurangan)} (otomatis masuk Monitoring Tunggakan).`;
  }

  getCalculatedKasBalance();
  const logEntry = addAuditLog("Verifikasi Pembayaran", `Pembayaran rumah ${t.blokNo} (${t.pemilik}) diverifikasi LUNAS (Tagihan: ${formatRp(t.nominal)}, Dibayar: ${formatRp(actualPaid)})`);
  saveState({ skipCloudSync: true });
  closeModal("modal-verifikasi-tagihan");

  // Fast-path sync: hanya kirim tagihan yang diverifikasi (+ tagihan bulan depan jika lebih bayar + 1 log)
  showBootLoading("Menyinkronkan verifikasi...", "Menyimpan langsung ke Google Sheet");
  await syncVerifyTagihanFast(t, affectedNextBills, logEntry);
  hideBootLoading();

  renderDashboard();
  renderKasArusKasTable();
  renderMonitoringTunggakan();
  updateAdminNotifications();

  // Tutup modal detail jika sebelumnya verifikasi dibuka dari modal detail
  if (typeof closeModal === "function") {
    closeModal("modal-detail-tagihan");
  }
  if (typeof currentDetailTagihanId !== "undefined") {
    currentDetailTagihanId = null;
  }

  // Jika filter sedang terkunci di "Menunggu Verifikasi", reset ke Semua agar baris yang baru Lunas terlihat
  const statusFilter = document.getElementById("filter-tagihan-status");
  if (statusFilter && statusFilter.value === "Menunggu Verifikasi") {
    statusFilter.value = "";
  }

  // Arahkan kembali ke halaman utama Daftar Tagihan dengan status terbaru
  showView("daftar-tagihan");
  renderDaftarTagihan();

  alert(
    isKurangBayar
      ? `Pembayaran rumah ${t.blokNo} (${t.pemilik}) sebesar ${formatRp(actualPaid)} berhasil masuk ke Kas!${extraInfo}`
      : `Pembayaran rumah ${t.blokNo} (${t.pemilik}) berhasil diverifikasi LUNAS sebesar ${formatRp(actualPaid)} masuk ke Kas!${extraInfo}`
  );
}

function verifikasiLunasTagihan(id) {
  openVerifikasiModal(id);
}

function parseDateToTimestamp(dateStr) {
  if (!dateStr) return 0;
  if (dateStr instanceof Date) return dateStr.getTime();
  const s = String(dateStr).trim();

  // If DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY
  if (s.includes("/") || (s.includes("-") && s.split("-")[0].length <= 2)) {
    const parts = s.split(/[\/\-\s,]+/);
    if (parts.length >= 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const y = parseInt(parts[2], 10);
      if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
        return new Date(y, m, d).getTime();
      }
    }
  }

  // If ISO YYYY-MM-DD
  const ts = Date.parse(s);
  if (!isNaN(ts)) return ts;

  return 0;
}

function formatDateDisplay(dateStr) {
  if (!dateStr || dateStr === "-") return "-";
  const ts = parseDateToTimestamp(dateStr);
  if (!ts) return String(dateStr);
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function getItemDatePeriod(dateStr, fallbackBulan, fallbackTahun) {
  if (dateStr && dateStr !== "-") {
    const ts = parseDateToTimestamp(dateStr);
    if (ts && !isNaN(ts)) {
      const d = new Date(ts);
      return {
        monthIndex: d.getMonth(),
        monthName: MONTH_NAMES[d.getMonth()],
        year: d.getFullYear(),
        timestamp: ts
      };
    }
  }

  let monthIdx = -1;
  if (fallbackBulan) {
    monthIdx = MONTH_NAMES.indexOf(fallbackBulan);
    if (monthIdx === -1) {
      monthIdx = MONTH_NAMES.findIndex((m) => fallbackBulan.toLowerCase().includes(m.toLowerCase()));
    }
  }

  let yr = parseInt(fallbackTahun, 10);
  if (isNaN(yr)) yr = new Date().getFullYear();

  const ts = (monthIdx >= 0) ? new Date(yr, monthIdx, 15).getTime() : 0;
  return {
    monthIndex: monthIdx,
    monthName: monthIdx >= 0 ? MONTH_NAMES[monthIdx] : "",
    year: yr,
    timestamp: ts
  };
}

function isPeriodBefore(itemMonthIdx, itemYear, filterBulan, filterTahun) {
  if (filterBulan === "Semua" && filterTahun === "Semua") return false;
  const targetYear = filterTahun !== "Semua" ? parseInt(filterTahun, 10) : new Date().getFullYear();

  if (filterBulan === "Semua") {
    return itemYear < targetYear;
  }

  const targetMonthIdx = MONTH_NAMES.indexOf(filterBulan);
  if (targetMonthIdx === -1) return false;

  if (itemYear < targetYear) return true;
  if (itemYear === targetYear && itemMonthIdx < targetMonthIdx) return true;
  return false;
}

function isPeriodMatch(itemMonthIdx, itemYear, filterBulan, filterTahun) {
  const matchesYear = filterTahun === "Semua" || itemYear === parseInt(filterTahun, 10);
  if (!matchesYear) return false;

  if (filterBulan === "Semua") return true;
  const targetMonthIdx = MONTH_NAMES.indexOf(filterBulan);
  return itemMonthIdx === targetMonthIdx;
}

function matchesMonthAndYear(dateStr, filterBulan, filterTahun) {
  if (!dateStr) return true;

  const pInfo = getItemDatePeriod(dateStr, null, null);
  if (pInfo.monthIndex >= 0) {
    return isPeriodMatch(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun);
  }

  const monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  let monthIndex = -1;
  let yearStr = "";

  if (dateStr.includes("/")) {
    const parts = dateStr.split("/");
    if (parts.length === 3) {
      monthIndex = parseInt(parts[1], 10) - 1;
      yearStr = parts[2];
    }
  } else if (dateStr.includes("-")) {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        yearStr = parts[0];
        monthIndex = parseInt(parts[1], 10) - 1;
      } else {
        monthIndex = parseInt(parts[1], 10) - 1;
        yearStr = parts[2];
      }
    }
  }

  const matchesBulan = filterBulan === "Semua" || 
                       (monthIndex >= 0 && monthNames[monthIndex] === filterBulan) ||
                       dateStr.toLowerCase().includes(filterBulan.toLowerCase());

  const matchesTahun = filterTahun === "Semua" || 
                       (yearStr && yearStr.includes(filterTahun)) ||
                       dateStr.includes(filterTahun);

  return matchesBulan && matchesTahun;
}

function renderPengeluaranTable() {
  if (!appState || !appState.pengeluaran) return;
  getCalculatedKasBalance();

  const isAdmin = currentUser && currentUser.role === "admin";
  const now = new Date();
  const filterBulan = document.getElementById("filter-pgl-bulan")?.value || MONTH_NAMES[now.getMonth()];
  const filterTahun = document.getElementById("filter-pgl-tahun")?.value || now.getFullYear().toString();
  const tbody = document.getElementById("pengeluaran-full-tbody");

  if (tbody) {
    if (appState.pengeluaran.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isAdmin ? 5 : 4}" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada catatan pengeluaran.</td></tr>`;
    } else {
      const filteredPgl = appState.pengeluaran.filter((p) => matchesMonthAndYear(p.tanggal, filterBulan, filterTahun));
      
      if (filteredPgl.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${isAdmin ? 5 : 4}" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada catatan pengeluaran untuk periode ${filterBulan} ${filterTahun}.</td></tr>`;
      } else {
        tbody.innerHTML = filteredPgl
          .map(
            (p) => `
            <tr>
              <td>${formatDateDisplay(p.tanggal)}</td>
              <td><strong>${p.kategori}</strong></td>
              <td>${p.penerima || "-"}</td>
              <td style="font-weight: 600; color: var(--danger);">${formatRp(p.nominal)}</td>
              ${
                isAdmin
                  ? `<td>
                      <button class="btn btn-outline btn-sm" onclick="editPengeluaran('${p.id}')"><i class="ri-edit-line"></i></button>
                      <button class="btn btn-outline btn-sm" style="color: var(--danger);" onclick="deletePengeluaran('${p.id}')"><i class="ri-delete-bin-line"></i></button>
                    </td>`
                  : ""
              }
            </tr>
          `
          )
          .join("");
      }
    }
  }
}

function populatePengeluaranKategoriDropdown(selectedVal = "") {
  ensureMasterKomponenState();
  ensureMasterEventState();

  const sel = document.getElementById("form-pgl-kategori");
  if (!sel) return;

  const activeKomponen = (appState.komponenIPL || []).filter((k) => k.aktif);
  const activeEvents = (appState.masterEvent || []).filter((e) => e.aktif);

  let html = `<option value="">-- Pilih Kategori Pengeluaran --</option>`;
  
  html += `<optgroup label="Komponen IPL Perumahan">`;
  activeKomponen.forEach((k) => {
    html += `<option value="${k.nama}">${k.nama}</option>`;
  });
  html += `</optgroup>`;

  if (activeEvents.length > 0) {
    html += `<optgroup label="Event / Biaya Tambahan">`;
    activeEvents.forEach((e) => {
      html += `<option value="Event: ${e.nama}">Event: ${e.nama}</option>`;
    });
    html += `</optgroup>`;
  }

  html += `<optgroup label="Lainnya">`;
  html += `<option value="Lain-Lain">Lain-Lain (Tambah Detail Keterangan)</option>`;
  html += `</optgroup>`;

  sel.innerHTML = html;

  if (selectedVal) {
    const isStandard = Array.from(sel.options).some((opt) => opt.value === selectedVal);
    if (isStandard) {
      sel.value = selectedVal;
      togglePglKategoriLainnya(sel);
    } else {
      sel.value = "Lain-Lain";
      togglePglKategoriLainnya(sel);
      const customInp = document.getElementById("form-pgl-kategori-custom");
      if (customInp) customInp.value = selectedVal;
    }
  } else {
    togglePglKategoriLainnya(sel);
  }
}

function togglePglKategoriLainnya(selEl) {
  const groupCustom = document.getElementById("group-pgl-kategori-lainnya");
  if (!groupCustom) return;

  if (selEl.value === "Lain-Lain") {
    groupCustom.style.display = "block";
  } else {
    groupCustom.style.display = "none";
  }
}

function openAddPengeluaranModal() {
  document.getElementById("form-pgl-id").value = "";
  document.getElementById("form-pgl-tanggal").value = new Date().toISOString().split("T")[0];
  populatePengeluaranKategoriDropdown("");
  document.getElementById("form-pgl-kategori-custom").value = "";
  document.getElementById("form-pgl-penerima").value = "";
  document.getElementById("form-pgl-nominal").value = "";
  document.getElementById("modal-pgl-title").textContent = "Tambah Pengeluaran Baru";
  openModal("modal-pengeluaran");
}

function editPengeluaran(id) {
  const p = appState.pengeluaran.find((item) => item.id === id);
  if (!p) return;

  document.getElementById("form-pgl-id").value = p.id;
  populatePengeluaranKategoriDropdown(p.kategori);
  document.getElementById("form-pgl-penerima").value = p.penerima || "";
  document.getElementById("form-pgl-nominal").value = p.nominal;
  document.getElementById("modal-pgl-title").textContent = "Edit Data Pengeluaran";
  openModal("modal-pengeluaran");
}

async function savePengeluaran() {
  const id = document.getElementById("form-pgl-id").value;
  const tglInput = document.getElementById("form-pgl-tanggal").value;
  const selKategori = document.getElementById("form-pgl-kategori").value;
  const customKategori = document.getElementById("form-pgl-kategori-custom").value.trim();
  const pen = document.getElementById("form-pgl-penerima").value.trim();
  const nom = parseFloat(document.getElementById("form-pgl-nominal").value) || 0;

  let finalKategori = selKategori;
  if (selKategori === "Lain-Lain") {
    finalKategori = customKategori ? `Lain-Lain (${customKategori})` : "Lain-Lain";
  }

  if (!finalKategori || nom <= 0) {
    alert("Kategori dan nominal pengeluaran wajib diisi.");
    return;
  }

  const tglFormatted = tglInput ? tglInput.split("-").reverse().join("/") : new Date().toLocaleDateString("id-ID");

  let savedItem = null;
  if (id) {
    const idx = appState.pengeluaran.findIndex((p) => p.id === id);
    if (idx !== -1) {
      appState.pengeluaran[idx] = { ...appState.pengeluaran[idx], tanggal: tglFormatted, kategori: finalKategori, penerima: pen, nominal: nom };
      savedItem = appState.pengeluaran[idx];
    }
  } else {
    if (!appState.pengeluaran) appState.pengeluaran = [];
    savedItem = {
      id: `PGL-${Date.now()}`,
      tanggal: tglFormatted,
      kategori: finalKategori,
      penerima: pen,
      keterangan: finalKategori,
      nominal: nom
    };
    appState.pengeluaran.unshift(savedItem);
  }

  getCalculatedKasBalance();
  saveState({ skipCloudSync: true });
  closeModal("modal-pengeluaran");

  if (savedItem) {
    showBootLoading("Menyinkronkan pengeluaran...", "Menyimpan langsung ke Google Sheet");
    await syncKasFast("Pengeluaran", "upsert", savedItem);
    hideBootLoading();
  }

  renderPengeluaranTable();
  renderDashboard();
  renderKasArusKasTable();
  alert("Data pengeluaran berhasil disimpan dan disinkronkan ke Google Spreadsheet!");
}

async function deletePengeluaran(id) {
  if (!confirm("Apakah Anda yakin ingin menghapus catatan pengeluaran ini?")) return;

  if (!appState || !appState.pengeluaran) return;

  const targetItem = appState.pengeluaran.find((p) => String(p.id) === String(id));
  const detailKeterangan = targetItem ? `${targetItem.kategori} (${formatRp(targetItem.nominal)})` : id;

  appState.pengeluaran = appState.pengeluaran.filter((p) => String(p.id) !== String(id));

  getCalculatedKasBalance();
  const logEntry = addAuditLog("Hapus Pengeluaran", `Menghapus pengeluaran: ${detailKeterangan}`);
  saveState({ skipCloudSync: true });

  showBootLoading("Menghapus pengeluaran...", "Menyinkronkan ke Google Sheet");
  await syncKasFast("Pengeluaran", "delete", id, logEntry);
  hideBootLoading();

  renderPengeluaranTable();
  renderDashboard();
  renderKasArusKasTable();

  alert("Catatan pengeluaran berhasil dihapus!");
}

async function inputSaldoKasSaatIni() {
  const currentKas = appState.ringkasanKas ? appState.ringkasanKas.kasSaatIni : 0;
  const val = prompt("Masukkan nominal Kas yang tersedia saat ini (Rp):", currentKas);
  if (val === null) return;
  
  const nom = parseFloat(val.replace(/[^0-9.-]+/g, "")) || 0;
  
  if (!appState.ringkasanKas) {
    appState.ringkasanKas = { kasSaatIni: 0, masuk: 0, keluar: 0, selisih: 0 };
  }
  
  appState.ringkasanKas.kasSaatIni = nom;
  appState.ringkasanKas.masuk = nom + (appState.ringkasanKas.keluar || 0);
  appState.ringkasanKas.selisih = nom;

  // Log to PemasukanLain so it is recorded in Google Spreadsheet sheet!
  if (!appState.pemasukanLain) appState.pemasukanLain = [];
  const existingAwal = appState.pemasukanLain.find((p) => p.kategori === "Saldo Awal Kas");
  const todayFormatted = new Date().toLocaleDateString("id-ID");

  let savedSaldoItem = null;
  if (existingAwal) {
    existingAwal.nominal = nom;
    if (!existingAwal.tanggal) {
      existingAwal.tanggal = todayFormatted;
    }
    savedSaldoItem = existingAwal;
  } else {
    savedSaldoItem = {
      id: `PEM-${Date.now()}`,
      tanggal: todayFormatted,
      kategori: "Saldo Awal Kas",
      penerima: "Pengurus IPL",
      keterangan: "Saldo Awal Kas Tersedia",
      nominal: nom
    };
    appState.pemasukanLain.unshift(savedSaldoItem);
  }

  saveState({ skipCloudSync: true });
  if (appState.settings && appState.settings.googleSheetApiUrl) {
    showBootLoading("Menyinkronkan saldo kas...", "Menyimpan langsung ke Google Sheet");
    await syncKasFast("PemasukanLain", "upsert", savedSaldoItem);
    hideBootLoading();
  }

  renderDashboard();
  renderKasArusKasTable();

  alert(`Berhasil memperbarui Kas Saat Ini menjadi ${formatRp(nom)} dan tersimpan ke Google Spreadsheet!`);
}

function clearAllPemasukanLain() {
  if (!confirm("Apakah Anda yakin ingin mengosongkan/menghapus seluruh catatan Pemasukan Lain-Lain?")) return;

  appState.pemasukanLain = [];
  saveState();
  autoSyncToGoogleSheet(true);
  renderDashboard();
  renderKasArusKasTable();

  alert("Seluruh catatan Pemasukan Lain-Lain berhasil dikosongkan!");
}

/* ==========================================================================
   BANK RECONCILIATION & ADJUSTMENT LOGIC
   ========================================================================== */
function openModalRekonsiliasiBank() {
  const currentKas = appState.ringkasanKas ? appState.ringkasanKas.kasSaatIni : 0;
  document.getElementById("rekon-sys-balance").textContent = formatRp(currentKas);
  document.getElementById("rekon-bank-balance").value = "";
  document.getElementById("rekon-tanggal").value = new Date().toISOString().split("T")[0];
  document.getElementById("rekon-keterangan").value = "Bunga Bank & Admin Rekening (Penyesuaian Saldo)";
  document.getElementById("rekon-result-box").style.display = "none";
  openModal("modal-rekon-bank");
}

function calculateBankRekonSelisih() {
  const currentKas = appState.ringkasanKas ? appState.ringkasanKas.kasSaatIni : 0;
  const inputBankVal = parseFloat(document.getElementById("rekon-bank-balance").value);
  const resultBox = document.getElementById("rekon-result-box");
  const resultText = document.getElementById("rekon-result-text");

  if (isNaN(inputBankVal)) {
    resultBox.style.display = "none";
    return;
  }

  const selisih = inputBankVal - currentKas;
  resultBox.style.display = "block";

  if (selisih > 0) {
    resultBox.style.background = "#ecfdf5";
    resultBox.style.borderColor = "#a7f3d0";
    resultText.style.color = "#047857";
    resultText.textContent = `Selisih Pemasukan (Bunga Bank): +${formatRp(selisih)}`;
  } else if (selisih < 0) {
    resultBox.style.background = "#fef2f2";
    resultBox.style.borderColor = "#fecaca";
    resultText.style.color = "#b91c1c";
    resultText.textContent = `Selisih Pengeluaran (Admin/Biaya Bank): -${formatRp(Math.abs(selisih))}`;
  } else {
    resultBox.style.background = "#f8fafc";
    resultBox.style.borderColor = "#e2e8f0";
    resultText.style.color = "var(--text-muted)";
    resultText.textContent = `Saldo Sistem & Saldo Bank Sudah Sama (Tidak Ada Selisih).`;
  }
}

async function simpanRekonsiliasiBank() {
  const currentKas = appState.ringkasanKas ? appState.ringkasanKas.kasSaatIni : 0;
  const inputBankVal = parseFloat(document.getElementById("rekon-bank-balance").value);
  const tglInput = document.getElementById("rekon-tanggal").value;
  const ket = document.getElementById("rekon-keterangan").value.trim() || "Bunga Bank & Admin Rekening (Penyesuaian)";

  if (isNaN(inputBankVal)) {
    alert("Masukkan nominal saldo riil rekening bank.");
    return;
  }

  const selisih = inputBankVal - currentKas;
  if (selisih === 0) {
    alert("Saldo bank sudah sama persis dengan saldo catatan sistem.");
    closeModal("modal-rekon-bank");
    return;
  }

  const tglFormatted = tglInput ? tglInput.split("-").reverse().join("/") : new Date().toLocaleDateString("id-ID");

  let savedRekonItem = null;
  if (selisih > 0) {
    if (!appState.pemasukanLain) appState.pemasukanLain = [];
    savedRekonItem = {
      id: `MSK-${Date.now()}`,
      tanggal: tglFormatted,
      kategori: "Bunga Bank",
      penerima: "Bank (Bunga Netto)",
      keterangan: ket,
      nominal: selisih
    };
    appState.pemasukanLain.unshift(savedRekonItem);
  }

  getCalculatedKasBalance();
  saveState({ skipCloudSync: true });
  closeModal("modal-rekon-bank");

  if (savedRekonItem) {
    showBootLoading("Menyinkronkan penyesuaian kas...", "Menyimpan langsung ke Google Sheet");
    await syncKasFast("PemasukanLain", "upsert", savedRekonItem);
    hideBootLoading();
  }

  alert(`Berhasil menyesuaikan saldo kas bank menjadi ${formatRp(inputBankVal)}!`);
  renderDashboard();
  renderKasArusKasTable();
  renderPengeluaranTable();
}

function renderKasArusKasTable() {
  if (!appState) return;
  getCalculatedKasBalance();

  const tbody = document.getElementById("kas-arus-tbody");
  if (!tbody) return;

  const now = new Date();
  const filterBulan = document.getElementById("filter-kas-bulan")?.value || "Semua";
  const filterTahun = document.getElementById("filter-kas-tahun")?.value || now.getFullYear().toString();

  const mutasiList = [];
  const kasSaatIniVal = (appState.ringkasanKas && appState.ringkasanKas.kasSaatIni) ? appState.ringkasanKas.kasSaatIni : 0;
  const hasSaldoAwalInPemasukan = (appState.pemasukanLain || []).some((p) => p.kategori === "Saldo Awal Kas");

  // Initial Saldo Awal fallback if not in pemasukanLain
  if (!hasSaldoAwalInPemasukan && kasSaatIniVal > 0) {
    const pInfo = getItemDatePeriod("01/08/2026", "Agustus", "2026");
    mutasiList.push({
      tanggal: "01/08/2026",
      timestamp: 0,
      monthIndex: pInfo.monthIndex,
      year: pInfo.year,
      isSaldoAwal: true,
      referensi: "Saldo Awal Kas Tersedia",
      masuk: kasSaatIniVal,
      keluar: null
    });
  }

  if (appState.pemasukanLain && Array.isArray(appState.pemasukanLain)) {
    appState.pemasukanLain.forEach((m) => {
      const isAwal = m.kategori === "Saldo Awal Kas";
      const pInfo = getItemDatePeriod(m.tanggal, "Agustus", "2026");
      mutasiList.push({
        tanggal: m.tanggal,
        timestamp: isAwal ? 0 : (pInfo.timestamp || parseDateToTimestamp(m.tanggal)),
        monthIndex: pInfo.monthIndex,
        year: pInfo.year,
        isSaldoAwal: isAwal,
        referensi: isAwal ? (m.keterangan || m.kategori) : `${m.kategori} - ${m.keterangan || "Penyesuaian"}`,
        masuk: parseFloat(m.nominal) || 0,
        keluar: null
      });
    });
  }

  const lunasBills = appState.tagihan
    ? appState.tagihan.filter((t) => t.status === "Lunas" && t.metode !== "Sudah Bayar Sblm Sistem" && t.metode !== "Saldo Lebih Bayar" && (!t.tglBayar || (!t.tglBayar.includes("Sudah Lunas") && !t.tglBayar.includes("Lebih Bayar Bulan Lalu"))))
    : [];

  lunasBills.forEach((t) => {
    const nominalRiilMasuk = parseFloat(t.jumlahDibayar !== undefined && t.jumlahDibayar !== null && t.jumlahDibayar !== "" ? t.jumlahDibayar : t.nominal) || 0;
    if (nominalRiilMasuk > 0) {
      const numNominal = parseFloat(t.nominal) || 0;
      const surplusNote = (nominalRiilMasuk > numNominal) ? ` (Lebih bayar +${formatRp(nominalRiilMasuk - numNominal)})` : "";
      const pInfo = getItemDatePeriod(t.tglBayar, t.bulan, t.tahun);
      mutasiList.push({
        tanggal: t.tglBayar && t.tglBayar !== "-" ? t.tglBayar : (pInfo.timestamp ? formatDateDisplay(pInfo.timestamp) : "15/08/2026"),
        timestamp: pInfo.timestamp || parseDateToTimestamp(t.tglBayar || "15/08/2026"),
        monthIndex: pInfo.monthIndex,
        year: pInfo.year,
        isSaldoAwal: false,
        referensi: `Pembayaran IPL Blok ${t.blokNo} (${t.pemilik}) - ${t.bulan || ""} ${t.tahun || ""}${surplusNote}`,
        masuk: nominalRiilMasuk,
        keluar: null
      });
    }
  });

  if (appState.pengeluaran && Array.isArray(appState.pengeluaran)) {
    appState.pengeluaran.forEach((p) => {
      const pInfo = getItemDatePeriod(p.tanggal, null, null);
      mutasiList.push({
        tanggal: p.tanggal,
        timestamp: pInfo.timestamp || parseDateToTimestamp(p.tanggal),
        monthIndex: pInfo.monthIndex,
        year: pInfo.year,
        isSaldoAwal: false,
        referensi: `${p.kategori}${p.penerima ? ` (${p.penerima})` : ""}${p.keterangan && p.keterangan !== p.kategori ? ` - ${p.keterangan}` : ""}`,
        masuk: null,
        keluar: parseFloat(p.nominal) || 0
      });
    });
  }

  // 1. Sort chronologically: Saldo Awal first, then earliest date to newest date!
  mutasiList.sort((a, b) => {
    if (a.isSaldoAwal && !b.isSaldoAwal) return -1;
    if (b.isSaldoAwal && !a.isSaldoAwal) return 1;
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    // Same day: pemasukan before pengeluaran
    if (a.masuk && !b.masuk) return -1;
    if (b.masuk && !a.masuk) return 1;
    return 0;
  });

  // 2. Accumulate running balance chronologically across the full ledger
  let currentBalance = 0;
  mutasiList.forEach((row) => {
    if (row.masuk) currentBalance += row.masuk;
    if (row.keluar) currentBalance -= row.keluar;
    row.saldo = currentBalance;
  });

  // 3. Filter by selected Month & Year
  let displayRows = [];

  if (filterBulan === "Semua" && filterTahun === "Semua") {
    displayRows = mutasiList;
  } else {
    const priorTransactions = mutasiList.filter((r) => isPeriodBefore(r.monthIndex, r.year, filterBulan, filterTahun));
    const periodTransactions = mutasiList.filter((r) => isPeriodMatch(r.monthIndex, r.year, filterBulan, filterTahun) && !r.isSaldoAwal);

    if (priorTransactions.length > 0) {
      // Ada transaksi di bulan-bulan sebelumnya: Saldo awal periode adalah saldo akhir dari transaksi sebelumnya!
      const saldoAwalPeriode = priorTransactions[priorTransactions.length - 1].saldo;
      const targetMonthIdx = filterBulan !== "Semua" ? MONTH_NAMES.indexOf(filterBulan) : 0;
      const targetMonthStr = String(targetMonthIdx + 1).padStart(2, "0");
      const targetYearStr = filterTahun !== "Semua" ? filterTahun : (now.getFullYear().toString());
      const tglAwal = `01/${targetMonthStr}/${targetYearStr}`;
      const labelAwal = filterBulan !== "Semua"
        ? `Saldo Awal Kas (Lanjutan Kas Bulan Sebelumnya)`
        : `Saldo Awal Kas (Lanjutan Kas Tahun Lalu)`;

      displayRows.push({
        tanggal: tglAwal,
        referensi: labelAwal,
        masuk: null,
        keluar: null,
        saldo: saldoAwalPeriode,
        isSaldoAwalRow: true
      });
    } else {
      // Jika tidak ada transaksi sebelum periode ini (contoh: bulan awal sistem seperti Agustus 2026)
      const initialRow = mutasiList.find((r) => r.isSaldoAwal);
      if (initialRow && isPeriodMatch(initialRow.monthIndex, initialRow.year, filterBulan, filterTahun)) {
        displayRows.push({
          ...initialRow,
          referensi: "Saldo Awal Kas (Awal Sistem / Tersedia)",
          isSaldoAwalRow: true
        });
      }
    }

    displayRows = displayRows.concat(periodTransactions);
  }

  if (displayRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada mutasi arus kas untuk periode yang dipilih.</td></tr>`;
  } else {
    tbody.innerHTML = displayRows
      .map(
        (row) => `
        <tr ${row.isSaldoAwalRow ? 'style="background: #f8fafc; font-weight: 600;"' : ""}>
          <td>${formatDateDisplay(row.tanggal)}</td>
          <td><strong>${row.referensi}</strong></td>
          <td style="text-align: right; color: var(--success); font-weight: 600;">${row.masuk ? formatRp(row.masuk).replace("Rp ", "") : "-"}</td>
          <td style="text-align: right; color: var(--danger); font-weight: 600;">${row.keluar ? formatRp(row.keluar).replace("Rp ", "") : "-"}</td>
          <td style="text-align: right; font-weight: 700;">${formatRp(row.saldo).replace("Rp ", "")}</td>
        </tr>
      `
      )
      .join("");
  }
}

function renderLaporanPreview() {
  const jenis = document.getElementById("laporan-jenis").value;
  const bulan = document.getElementById("laporan-bulan").value;
  const tahun = document.getElementById("laporan-tahun").value;

  const previewCard = document.getElementById("card-laporan-preview");
  const wrapper = document.getElementById("laporan-preview-table-wrapper");
  const title = document.getElementById("preview-laporan-title");

  if (!previewCard || !wrapper) return;

  previewCard.style.display = "block";
  title.textContent = `Preview Laporan ${jenis.toUpperCase()} - ${bulan} ${tahun}`;

  if (jenis === "tagihan") {
    const filteredTagihan = (appState.tagihan || []).filter((t) => {
      const matchesBulan = bulan === "Semua" || t.bulan === bulan || (t.periode && t.periode.includes(bulan));
      const matchesTahun = tahun === "Semua" || (t.tahun || "").toString() === tahun.toString() || (t.periode && t.periode.includes(tahun));
      return matchesBulan && matchesTahun;
    });

    wrapper.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>No</th>
            <th>Rumah</th>
            <th>Pemilik</th>
            <th>Kelompok IPL</th>
            <th>Nominal</th>
            <th>Status</th>
            <th>Tgl Bayar</th>
          </tr>
        </thead>
        <tbody>
          ${
            filteredTagihan.length > 0
              ? filteredTagihan
                  .map(
                    (t, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${t.blokNo}</strong></td>
                <td>${t.pemilik}</td>
                <td>${t.kelompokIPL}</td>
                <td><strong>${formatRp(t.nominal)}</strong></td>
                <td><span class="badge ${t.status === 'Lunas' ? 'badge-success' : t.status === 'Menunggak' ? 'badge-danger' : 'badge-warning'}">${t.status}</span></td>
                <td>${t.tglBayar || "-"}</td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Tidak ada data tagihan untuk periode ${bulan} ${tahun}.</td></tr>`
          }
        </tbody>
      </table>
    `;
  } else if (jenis === "pengeluaran") {
    wrapper.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Kategori</th>
            <th>Penerima</th>
            <th>Nominal</th>
          </tr>
        </thead>
        <tbody>
          ${
            appState.pengeluaran && appState.pengeluaran.length > 0
              ? appState.pengeluaran
                  .filter((p) => {
                    const pInfo = getItemDatePeriod(p.tanggal, null, null);
                    return isPeriodMatch(pInfo.monthIndex, pInfo.year, bulan, tahun);
                  })
                  .map(
                    (p) => `
              <tr>
                <td>${formatDateDisplay(p.tanggal)}</td>
                <td>${p.kategori}</td>
                <td>${p.penerima || "-"}</td>
                <td>${formatRp(p.nominal)}</td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">Tidak ada data pengeluaran.</td></tr>`
          }
        </tbody>
      </table>
    `;
  } else if (jenis === "kas") {
    // Render preview table matching Kas (Arus Kas) logic
    const tempBulanEl = document.getElementById("filter-kas-bulan");
    const tempTahunEl = document.getElementById("filter-kas-tahun");
    const oldBulan = tempBulanEl ? tempBulanEl.value : "Semua";
    const oldTahun = tempTahunEl ? tempTahunEl.value : "Semua";

    if (tempBulanEl) tempBulanEl.value = bulan;
    if (tempTahunEl) tempTahunEl.value = tahun;

    renderKasArusKasTable();
    const kasTbody = document.getElementById("kas-arus-tbody");
    const kasHtml = kasTbody ? kasTbody.innerHTML : "";

    if (tempBulanEl) tempBulanEl.value = oldBulan;
    if (tempTahunEl) tempTahunEl.value = oldTahun;
    renderKasArusKasTable();

    wrapper.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Referensi</th>
            <th style="text-align: right;">Masuk (Rp)</th>
            <th style="text-align: right;">Keluar (Rp)</th>
            <th style="text-align: right;">Saldo (Rp)</th>
          </tr>
        </thead>
        <tbody>
          ${kasHtml || '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">Belum ada mutasi arus kas.</td></tr>'}
        </tbody>
      </table>
    `;
  } else {
    wrapper.innerHTML = `<p style="padding: 1rem; color: var(--text-muted);">Laporan ${jenis} siap di-export ke CSV.</p>`;
  }
}

function exportLaporanCSV() {
  const jenis = document.getElementById("laporan-jenis").value;
  const bulan = document.getElementById("laporan-bulan").value;
  const tahun = document.getElementById("laporan-tahun").value;
  let csvContent = "data:text/csv;charset=utf-8,";

  if (jenis === "tagihan") {
    csvContent += "No,Rumah,Pemilik,Kelompok IPL,Nominal,Status,Tgl Bayar\n";
    if (appState.tagihan) {
      const filtered = appState.tagihan.filter((t) => {
        const pInfo = getItemDatePeriod(t.tglBayar, t.bulan, t.tahun);
        return isPeriodMatch(pInfo.monthIndex, pInfo.year, bulan, tahun);
      });
      filtered.forEach((t, i) => {
        csvContent += `${i + 1},${t.blokNo},${t.pemilik},${t.kelompokIPL},${t.nominal},${t.status},${t.tglBayar}\n`;
      });
    }
  } else if (jenis === "kas") {
    csvContent += "Tanggal,Referensi,Pemasukan,Pengeluaran,Saldo\n";
    const tempBulanEl = document.getElementById("filter-kas-bulan");
    const tempTahunEl = document.getElementById("filter-kas-tahun");
    const oldBulan = tempBulanEl ? tempBulanEl.value : "Semua";
    const oldTahun = tempTahunEl ? tempTahunEl.value : "Semua";

    if (tempBulanEl) tempBulanEl.value = bulan;
    if (tempTahunEl) tempTahunEl.value = tahun;

    renderKasArusKasTable();
    const kasTbody = document.getElementById("kas-arus-tbody");
    if (kasTbody) {
      const rows = kasTbody.querySelectorAll("tr");
      rows.forEach((r) => {
        const cols = r.querySelectorAll("td");
        if (cols.length === 5) {
          const tgl = cols[0].textContent.trim();
          const ref = `"${cols[1].textContent.trim().replace(/"/g, '""')}"`;
          const msk = cols[2].textContent.trim().replace(/[^0-9]/g, "") || "0";
          const klr = cols[3].textContent.trim().replace(/[^0-9]/g, "") || "0";
          const sld = cols[4].textContent.trim().replace(/[^0-9]/g, "") || "0";
          csvContent += `${tgl},${ref},${msk},${klr},${sld}\n`;
        }
      });
    }

    if (tempBulanEl) tempBulanEl.value = oldBulan;
    if (tempTahunEl) tempTahunEl.value = oldTahun;
    renderKasArusKasTable();
  } else {
    csvContent += "Tanggal,Kategori,Penerima,Nominal\n";
    if (appState.pengeluaran) {
      const filtered = appState.pengeluaran.filter((p) => {
        const pInfo = getItemDatePeriod(p.tanggal, null, null);
        return isPeriodMatch(pInfo.monthIndex, pInfo.year, bulan, tahun);
      });
      filtered.forEach((p) => {
        csvContent += `${formatDateDisplay(p.tanggal)},"${p.kategori.replace(/"/g, '""')}","${(p.penerima || "-").replace(/"/g, '""')}",${p.nominal}\n`;
      });
    }
  }

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `Laporan_${jenis}_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/* ==========================================================================
   12. FULLY EDITABLE & REAL-TIME DYNAMIC SIMULASI IPL
   ========================================================================== */
function renderSimulasiInputs() {
  const container = document.getElementById("simulasi-dynamic-inputs-container");
  if (!container || !appState || !appState.komponenIPL) return;

  const isAdmin = currentUser && currentUser.role === "admin";
  const activeKomponen = appState.komponenIPL.filter((k) => k.aktif);

  let html = "";
  activeKomponen.forEach((k) => {
    if (k.isAutoKas) {
      return;
    }

    html += `
      <div class="form-group" style="display: flex; align-items: center; justify-content: space-between; gap: 1rem;">
        <label style="margin-bottom: 0;">${k.nama} (Total)</label>
        <input type="number" class="form-control sim-input-komponen" data-id="${k.id}" data-dibayar="${k.dibayarOleh}" style="width: 160px; text-align: right;" value="${k.nominalTotal}" ${!isAdmin ? "readonly style='background:#f1f5f9;'" : ""} oninput="runSimulasiIPL()">
      </div>
    `;
  });

  container.innerHTML = html;
}

function syncSimulasiFromMaster() {
  renderSimulasiInputs();
  runSimulasiIPL();
  alert("Input simulasi berhasil di-reset sesuai data terkini Perhitungan IPL!");
}

function runSimulasiIPL() {
  if (!appState || !appState.komponenIPL) return;

  const hasHouses = appState && appState.rumah && appState.rumah.length > 0;
  const totalRumahAll = hasHouses ? appState.rumah.length : 31;
  const rumahDevCount = hasHouses ? (appState.rumah.filter((r) => r.kelompokIPL === "IPL Developer").length || totalRumahAll) : 2;

  let costGeneralPerHome = 0;
  let costDevPerHome = 0;

  const inputs = document.querySelectorAll(".sim-input-komponen");
  inputs.forEach((inp) => {
    const val = parseFloat(inp.value) || 0;
    const dibayar = inp.getAttribute("data-dibayar");

    if (dibayar === "Developer" || dibayar === "IPL Developer") {
      costDevPerHome += val / rumahDevCount;
    } else {
      costGeneralPerHome += val / totalRumahAll;
    }
  });

  const target1 = appState && appState.targetIPL ? (appState.targetIPL.find((t) => t.kelompok === "IPL + Sampah")?.target || 175000) : 175000;
  const target2 = appState && appState.targetIPL ? (appState.targetIPL.find((t) => t.kelompok === "IPL Tanpa Sampah")?.target || 150000) : 150000;
  const target3 = appState && appState.targetIPL ? (appState.targetIPL.find((t) => t.kelompok === "IPL Developer")?.target || 166000) : 166000;

  const kasBase = Math.round(target2 - costGeneralPerHome);
  
  const kasGroup1 = kasBase;
  const kasGroup2 = kasBase;
  
  const kasGroup3 = Math.round(target3 - (costGeneralPerHome + costDevPerHome));

  const tbody = document.getElementById("simulasi-result-tbody");
  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td><strong>IPL + Sampah</strong></td>
        <td style="text-align: right;"><span style="font-weight: 700; margin-right: 1.5rem;">${formatRp(target1)}</span> <span style="color: var(--text-main); font-weight: 600;">${kasGroup1.toLocaleString("id-ID")}</span></td>
      </tr>
      <tr>
        <td><strong>IPL Tanpa Sampah</strong></td>
        <td style="text-align: right;"><span style="font-weight: 700; margin-right: 1.5rem;">${formatRp(target2)}</span> <span style="color: var(--text-main); font-weight: 600;">${kasGroup2.toLocaleString("id-ID")}</span></td>
      </tr>
      <tr>
        <td><strong>IPL Developer</strong></td>
        <td style="text-align: right;"><span style="font-weight: 700; margin-right: 1.5rem;">${formatRp(target3)}</span> <span style="color: var(--text-main); font-weight: 600;">${kasGroup3.toLocaleString("id-ID")}</span></td>
      </tr>
    `;
  }
}

/* ==========================================================================
   GOOGLE SPREADSHEET API SYNC
   ========================================================================== */
async function saveAndSyncGoogleSheet() {
  const urlInput = document.getElementById("setting-gsheet-url");
  const url = urlInput ? urlInput.value.trim() : (appState && appState.settings ? appState.settings.googleSheetApiUrl : "");
  if (!url) {
    alert("Masukkan URL Google Apps Script Web App terlebih dahulu.");
    return;
  }

  if (!appState.settings) appState.settings = {};
  appState.settings.googleSheetApiUrl = url;
  
  ensureMasterEventState();
  generateAllMissingHouseUsers(true);
  autoEnsureCurrentMonthBills();
  syncTagihanWithMasterRumah();
  deduplicateAppState();
  saveState();
  autoSyncToGoogleSheet(true);

  alert("Berhasil membersihkan data dummy dan mengirimkan data resmi 31 rumah ke Google Spreadsheet Anda!");
}

function exportDataJSON() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appState, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `damour_ipl_backup_${new Date().toISOString().split("T")[0]}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/* ==========================================================================
   PASSWORD HASHING (SHA-256 WITH SALT)
   ========================================================================== */
async function hashPassword(plainText) {
  if (!plainText) return "";
  if (/^[a-f0-9]{64}$/i.test(plainText)) return plainText;

  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(plainText + "_DAMOUR_SALT_2026");
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    return plainText;
  }
}

/* ==========================================================================
   AUDIT TRAIL / LOG AKTIVITAS SYSTEM
   ========================================================================== */
function addAuditLog(action, detail) {
  if (!appState) return;
  if (!appState.auditLog) appState.auditLog = [];

  const timestamp = new Date().toLocaleString("id-ID");
  const actor = currentUser ? `${currentUser.name} (${currentUser.username})` : "Sistem";

  const entry = {
    id: `LOG-${Date.now()}`,
    timestamp: timestamp,
    actor: actor,
    action: action,
    detail: detail
  };
  appState.auditLog.unshift(entry);

  if (appState.auditLog.length > 500) {
    appState.auditLog = appState.auditLog.slice(0, 500);
  }
  return entry;
}

function renderAuditLogTable() {
  if (!appState) return;
  if (!appState.auditLog) appState.auditLog = [];

  const searchInput = document.getElementById("filter-audit-search");
  const searchVal = (searchInput?.value || "").toLowerCase();
  const tbody = document.getElementById("audit-log-tbody");

  if (!tbody) return;

  const filtered = appState.auditLog.filter((log) => {
    return (
      log.actor.toLowerCase().includes(searchVal) ||
      log.action.toLowerCase().includes(searchVal) ||
      log.detail.toLowerCase().includes(searchVal)
    );
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Belum ada catatan log aktivitas.</td></tr>`;
  } else {
    tbody.innerHTML = filtered
      .map(
        (log, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><span style="font-size: 0.8rem; color: var(--text-muted);"><i class="ri-time-line"></i> ${log.timestamp}</span></td>
          <td><strong>${log.actor}</strong></td>
          <td><span class="badge badge-info">${log.action}</span></td>
          <td>${log.detail}</td>
        </tr>
      `
      )
      .join("");
  }
}

function getCalculatedKasBalance() {
  if (!appState) return 0;

  const totalMasukIPL = (appState.tagihan || [])
    .filter((t) => {
      const isPaidStatus = t.status === "Lunas";
      const isPartialUnderpaid = t.status === "Menunggak" && (parseFloat(t.jumlahDibayar) || 0) > 0;
      return (isPaidStatus || isPartialUnderpaid) &&
        t.metode !== "Sudah Bayar Sblm Sistem" &&
        t.metode !== "Saldo Lebih Bayar" &&
        (!t.tglBayar || (!t.tglBayar.includes("Sudah Lunas") && !t.tglBayar.includes("Lebih Bayar Bulan Lalu")));
    })
    .reduce((sum, t) => {
      if (t.jumlahDibayar !== undefined && t.jumlahDibayar !== null && t.jumlahDibayar !== "") {
        return sum + (parseFloat(t.jumlahDibayar) || 0);
      }
      return sum + (t.status === "Lunas" ? (parseFloat(t.nominal) || 0) : 0);
    }, 0);

  const totalMasukLain = (appState.pemasukanLain || [])
    .reduce((sum, p) => sum + (parseFloat(p.nominal) || 0), 0);

  const totalPengeluaran = (appState.pengeluaran || [])
    .reduce((sum, p) => sum + (parseFloat(p.nominal) || 0), 0);

  const calculatedBalance = totalMasukIPL + totalMasukLain - totalPengeluaran;

  if (!appState.ringkasanKas) appState.ringkasanKas = {};

  if (calculatedBalance === 0 && appState.ringkasanKas.kasSaatIni > 0) {
    const currentPreserved = appState.ringkasanKas.kasSaatIni - totalPengeluaran;
    appState.ringkasanKas.keluar = totalPengeluaran;
    appState.ringkasanKas.selisih = currentPreserved;
    return currentPreserved;
  }

  appState.ringkasanKas.kasSaatIni = calculatedBalance;
  appState.ringkasanKas.masuk = totalMasukIPL + totalMasukLain;
  appState.ringkasanKas.keluar = totalPengeluaran;
  appState.ringkasanKas.selisih = calculatedBalance;

  return calculatedBalance;
}

function setPrepaidLunasBills() {
  if (!appState) return;
  if (!appState.tagihan) appState.tagihan = [];

  // Rumah yang sudah lunas sebelum sistem (tidak masuk perhitungan arus kas baru)
  // B4 (Nurrudin) sudah lunas sampai bulan Desember 2026 (Agustus - Desember 2026)
  // B1 sudah lunas untuk Agustus 2026
  const prepaidHouses = [
    {
      blokNo: "B4",
      pemilik: "Nurrudin",
      kelompokIPL: "IPL + Sampah",
      nominal: 175000,
      rincianItems: [
        { nama: "IPL Dasar", nominal: 150000 },
        { nama: "Iuran Sampah", nominal: 25000 }
      ],
      months: ["Agustus", "September", "Oktober", "November", "Desember"],
      tahun: "2026"
    },
    {
      blokNo: "B1",
      pemilik: "B1 (-)",
      kelompokIPL: "IPL Tanpa Sampah",
      nominal: 150000,
      rincianItems: [
        { nama: "IPL Dasar", nominal: 150000 }
      ],
      months: ["Agustus"],
      tahun: "2026"
    },
    {
      blokNo: "C8",
      pemilik: "Delon",
      kelompokIPL: "IPL + Sampah",
      nominal: 268000,
      rincianItems: [
        { nama: "IPL Dasar", nominal: 150000 },
        { nama: "Iuran Sampah", nominal: 25000 },
        { nama: "Tambahan", nominal: 93000 }
      ],
      months: ["Agustus"],
      tahun: "2026"
    }
  ];

  prepaidHouses.forEach((house) => {
    const targetYear = (house.tahun || "2026").toString();
    const months = house.months || ["Agustus"];

    months.forEach((monthName) => {
      let bill = appState.tagihan.find(
        (t) => normalizeBlok(t.blokNo) === normalizeBlok(house.blokNo) && t.bulan === monthName && (t.tahun || "").toString() === targetYear
      );

      if (!bill) {
        appState.tagihan.push({
          id: `TAG-${targetYear}${monthName}-${house.blokNo}`,
          periode: `${targetYear}-${monthName}`,
          bulan: monthName,
          tahun: targetYear,
          rumahId: `RMH-${house.blokNo}`,
          blokNo: house.blokNo,
          pemilik: house.pemilik,
          kelompokIPL: house.kelompokIPL,
          nominal: house.nominal,
          jumlahDibayar: house.nominal,
          rincianItems: house.rincianItems,
          status: "Lunas",
          tglBayar: "Sudah Lunas Sblm Sistem",
          metode: "Sudah Bayar Sblm Sistem",
          buktiTransfer: ""
        });
      } else {
        // JANGAN paksa status Lunas — hormati reset admin. Hanya lengkapi data kosong/rusak.
        if (house.blokNo === "C8" && monthName === "Agustus") {
          bill.nominal = 268000;
          bill.rincianItems = house.rincianItems;
        } else {
          if (!bill.nominal || bill.nominal === 0) bill.nominal = house.nominal;
          if (!bill.rincianItems || bill.rincianItems.length === 0) bill.rincianItems = house.rincianItems;
        }
      }
    });
  });
}

function tandaiLunasSebelumSistem(id) {
  const isAdmin = currentUser && currentUser.role === "admin";
  if (!isAdmin) {
    alert("Hanya Admin yang berhak menandai status pembayaran.");
    return;
  }

  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) return;

  if (confirm(`Tandai LUNAS untuk rumah ${t.blokNo} - ${t.pemilik} tanpa merubah saldo Kas (status pembayaran sebelum sistem / offline)?`)) {
    t.status = "Lunas";
    t.tglBayar = "Sudah Lunas Sblm Sistem";
    t.metode = "Sudah Bayar Sblm Sistem";
    
    getCalculatedKasBalance();
    saveState();
    autoSyncToGoogleSheet(true, { adminAction: true, forceReplace: true, skipPreMerge: true });
    addAuditLog("Pelunasan Khusus", `Tagihan ${t.blokNo} (${t.pemilik}) ditandai LUNAS sebelum sistem tanpa merubah kas.`);
    renderDaftarTagihan();
    renderDashboard();
    renderKasArusKasTable();
    closeModal("modal-edit-tagihan");
    alert(`Status rumah ${t.blokNo} (${t.pemilik}) berhasil diubah menjadi LUNAS (tanpa merubah Kas).`);
  }
}

function revertOverpaymentFromNextMonth(blokNo, currentMonth, currentYear, kelebihan) {
  if (!appState || !appState.tagihan || kelebihan <= 0) return [];
  const currentMonthIdx = MONTH_NAMES.indexOf(currentMonth);
  if (currentMonthIdx === -1) return [];
  const nextMonthIdx = (currentMonthIdx + 1) % 12;
  const nextMonthName = MONTH_NAMES[nextMonthIdx];
  const nextYear = (nextMonthIdx === 0) ? (parseInt(currentYear, 10) + 1).toString() : currentYear.toString();
  const cleanBlok = normalizeBlok(blokNo);
  const nextBill = appState.tagihan.find(
    (nb) => normalizeBlok(nb.blokNo) === cleanBlok && nb.bulan === nextMonthName && (nb.tahun || "").toString() === nextYear
  );
  if (nextBill && nextBill.potonganDeposit && nextBill.potonganDeposit > 0) {
    const revertAmt = Math.min(nextBill.potonganDeposit, kelebihan);
    nextBill.nominal = (parseFloat(nextBill.nominal) || 0) + revertAmt;
    nextBill.potonganDeposit = Math.max(0, nextBill.potonganDeposit - revertAmt);
    if (Array.isArray(nextBill.rincianItems)) {
      nextBill.rincianItems = nextBill.rincianItems.filter((item) => !item.nama.includes(currentMonth));
    }
    if (nextBill.metode === "Saldo Lebih Bayar") {
      nextBill.status = "Menunggu Pembayaran";
      nextBill.tglBayar = "-";
      nextBill.metode = "-";
    }
    return [nextBill];
  }
  return [];
}

function revertUnderpaymentFromNextMonth(blokNo, currentMonth, currentYear) {
  if (!appState || !appState.tagihan) return [];
  const currentMonthIdx = MONTH_NAMES.indexOf(currentMonth);
  if (currentMonthIdx === -1) return [];
  const nextMonthIdx = (currentMonthIdx + 1) % 12;
  const nextMonthName = MONTH_NAMES[nextMonthIdx];
  const nextYear = (nextMonthIdx === 0) ? (parseInt(currentYear, 10) + 1).toString() : currentYear.toString();
  const cleanBlok = normalizeBlok(blokNo);
  const nextBill = appState.tagihan.find(
    (nb) => normalizeBlok(nb.blokNo) === cleanBlok && nb.bulan === nextMonthName && (nb.tahun || "").toString() === nextYear
  );
  if (nextBill && Array.isArray(nextBill.rincianItems)) {
    const label = `Kekurangan Bayar (${currentMonth} ${currentYear})`;
    const removedAmt = nextBill.rincianItems
      .filter((item) => item && item.nama === label)
      .reduce((sum, item) => sum + (parseFloat(item.nominal) || 0), 0);
    if (removedAmt > 0) {
      nextBill.rincianItems = nextBill.rincianItems.filter((item) => !item || item.nama !== label);
      nextBill.nominal = Math.max(0, (parseFloat(nextBill.nominal) || 0) - removedAmt);
      return [nextBill];
    }
  }
  return [];
}

async function resetTagihanMenungguPembayaran(id) {
  const isAdmin = currentUser && currentUser.role === "admin";
  if (!isAdmin) {
    alert("Hanya Admin yang berhak mereset status tagihan.");
    return;
  }

  const t = appState.tagihan.find((item) => item.id === id);
  if (!t) {
    alert("Data tagihan tidak ditemukan.");
    return;
  }

  if (confirm(`Reset tagihan rumah ${t.blokNo} - ${t.pemilik} (${t.bulan || ""} ${t.tahun || ""}) kembali ke 'Menunggu Pembayaran' dan bersihkan bukti transfer?`)) {
    // Revert overpayment/underpayment from subsequent month if applicable
    let revertedBills = [];
    const dibayarNum = parseFloat(t.jumlahDibayar) || 0;
    const nominalNum = parseFloat(t.nominal) || 0;
    if (dibayarNum > nominalNum) {
      revertedBills = revertOverpaymentFromNextMonth(t.blokNo, t.bulan, t.tahun, dibayarNum - nominalNum) || [];
    } else if (dibayarNum > 0 && dibayarNum < nominalNum) {
      revertedBills = revertUnderpaymentFromNextMonth(t.blokNo, t.bulan, t.tahun) || [];
    }

    t.status = "Menunggu Pembayaran";
    t.buktiTransfer = "";
    t.tglBayar = "-";
    t.metode = "-";
    t.jumlahDibayar = 0;
    delete _recentLocalTagihanUpdates[t.id];
    _lastLocalWriteAt = Date.now();

    // Recalculate Cash Balance
    getCalculatedKasBalance();
    const logEntry = addAuditLog("Reset Tagihan", `Tagihan ${t.blokNo} (${t.pemilik}) direset ke Menunggu Pembayaran oleh Admin.`);
    saveState({ skipCloudSync: true });

    closeModal("modal-edit-tagihan");
    closeModal("modal-verifikasi-tagihan");
    closeModal("modal-detail-tagihan");
    if (typeof currentDetailTagihanId !== "undefined") {
      currentDetailTagihanId = null;
    }

    showBootLoading("Mereset tagihan...", "Menyimpan perubahan ke Google Sheet");
    await syncResetTagihanFast(t, revertedBills, logEntry);
    hideBootLoading();

    renderDaftarTagihan();
    renderDashboard();
    renderKasArusKasTable();
    updateAdminNotifications();

    alert(`Tagihan rumah ${t.blokNo} (${t.pemilik}) berhasil direset ke 'Menunggu Pembayaran'!`);
  }
}

/* ==========================================================================
   LAPORAN KAS & NERACA PER PERIODE (REKONSILIASI PERIODE AWAL + MASUK - KELUAR = AKHIR)
   ========================================================================== */
function renderLaporanNeraca() {
  if (!appState) return;

  // Dynamic recalculation of Cash Balance from transactions
  getCalculatedKasBalance();

  const now = new Date();
  const filterBulan = document.getElementById("filter-neraca-bulan")?.value || "Semua";
  const filterTahunSelect = document.getElementById("filter-neraca-tahun");
  const filterTahun = filterTahunSelect?.value || now.getFullYear().toString();

  if (filterTahunSelect && filterTahunSelect.options.length === 0) {
    const years = [now.getFullYear().toString(), (now.getFullYear() - 1).toString(), (now.getFullYear() + 1).toString()];
    filterTahunSelect.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  }

  // 1. Calculate Saldo Awal Kas Periode (Continuing balance from previous months!)
  let initialSaldoNominal = 0;
  const initialSaldoItem = (appState.pemasukanLain || []).find((p) => p.kategori === "Saldo Awal Kas");
  if (initialSaldoItem) {
    initialSaldoNominal = parseFloat(initialSaldoItem.nominal) || 0;
  }
  const initialPInfo = initialSaldoItem ? getItemDatePeriod(initialSaldoItem.tanggal, "Agustus", "2026") : { monthIndex: 7, year: 2026 };

  let saldoAwalKas = 0;

  if (filterBulan === "Semua" && filterTahun === "Semua") {
    saldoAwalKas = initialSaldoNominal;
  } else {
    // Hitung akumulasi masuk dan keluar sebelum periode ini
    let priorMasuk = 0;
    let priorKeluar = 0;

    // Masukkan Saldo Awal Kas awal sistem jika terjadi sebelum periode ini
    if (initialSaldoNominal > 0) {
      if (isPeriodBefore(initialPInfo.monthIndex, initialPInfo.year, filterBulan, filterTahun)) {
        priorMasuk += initialSaldoNominal;
      } else if (isPeriodMatch(initialPInfo.monthIndex, initialPInfo.year, filterBulan, filterTahun)) {
        // Jika periode yang dipilih adalah periode awal sistem (misal Agustus 2026)
        priorMasuk += initialSaldoNominal;
      }
    }

    // Prior Tagihan IPL Lunas
    (appState.tagihan || []).forEach((t) => {
      if (t.status !== "Lunas") return;
      if (t.metode === "Sudah Bayar Sblm Sistem" || t.metode === "Saldo Lebih Bayar" || (t.tglBayar && (t.tglBayar.includes("Sudah Lunas") || t.tglBayar.includes("Lebih Bayar Bulan Lalu")))) return;
      const pInfo = getItemDatePeriod(t.tglBayar, t.bulan, t.tahun);
      if (isPeriodBefore(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun)) {
        const nom = parseFloat(t.jumlahDibayar !== undefined && t.jumlahDibayar !== null && t.jumlahDibayar !== "" ? t.jumlahDibayar : t.nominal) || 0;
        priorMasuk += nom;
      }
    });

    // Prior Pemasukan Lain (non Saldo Awal)
    (appState.pemasukanLain || []).forEach((p) => {
      if (p.kategori === "Saldo Awal Kas") return;
      const pInfo = getItemDatePeriod(p.tanggal, null, null);
      if (isPeriodBefore(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun)) {
        priorMasuk += (parseFloat(p.nominal) || 0);
      }
    });

    // Prior Pengeluaran
    (appState.pengeluaran || []).forEach((p) => {
      const pInfo = getItemDatePeriod(p.tanggal, null, null);
      if (isPeriodBefore(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun)) {
        priorKeluar += (parseFloat(p.nominal) || 0);
      }
    });

    saldoAwalKas = priorMasuk - priorKeluar;
  }

  // 2. Filter IPL Lunas for the selected period
  const lunasBills = (appState.tagihan || []).filter((t) => {
    if (t.status !== "Lunas") return false;
    if (t.metode === "Sudah Bayar Sblm Sistem" || t.metode === "Saldo Lebih Bayar" || (t.tglBayar && (t.tglBayar.includes("Sudah Lunas") || t.tglBayar.includes("Lebih Bayar Bulan Lalu")))) return false;
    const pInfo = getItemDatePeriod(t.tglBayar, t.bulan, t.tahun);
    return isPeriodMatch(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun);
  });

  const totalMasukIPL = lunasBills.reduce((sum, t) => sum + (parseFloat(t.jumlahDibayar !== undefined && t.jumlahDibayar !== null && t.jumlahDibayar !== "" ? t.jumlahDibayar : t.nominal) || 0), 0);

  // 3. Filter Pemasukan Lain (Excluding initial Saldo Awal item)
  const masukLain = (appState.pemasukanLain || []).filter((p) => {
    if (p.kategori === "Saldo Awal Kas") return false;
    const pInfo = getItemDatePeriod(p.tanggal, null, null);
    return isPeriodMatch(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun);
  });
  const totalMasukLain = masukLain.reduce((sum, p) => sum + (parseFloat(p.nominal) || 0), 0);

  // 4. Filter Pengeluaran for selected period
  const pglList = (appState.pengeluaran || []).filter((p) => {
    const pInfo = getItemDatePeriod(p.tanggal, null, null);
    return isPeriodMatch(pInfo.monthIndex, pInfo.year, filterBulan, filterTahun);
  });
  const totalPengeluaran = pglList.reduce((sum, p) => sum + (parseFloat(p.nominal) || 0), 0);

  // STRICT BALANCE SHEET EQUATION: "AWAL + MASUK - KELUAR = AKHIR"
  const totalPemasukanPeriode = totalMasukIPL + totalMasukLain;
  const saldoAkhirKas = saldoAwalKas + totalPemasukanPeriode - totalPengeluaran;

  const saldoAwalEl = document.getElementById("neraca-saldo-awal");
  const masukIplEl = document.getElementById("neraca-masuk-ipl");
  const keluarEl = document.getElementById("neraca-keluar");
  const saldoAkhirEl = document.getElementById("neraca-saldo-akhir");

  if (saldoAwalEl) saldoAwalEl.textContent = formatRp(saldoAwalKas);
  if (masukIplEl) masukIplEl.textContent = formatRp(totalMasukIPL);
  if (keluarEl) keluarEl.textContent = formatRp(totalPengeluaran);
  if (saldoAkhirEl) saldoAkhirEl.textContent = formatRp(saldoAkhirKas);

  const saldoAwalSubtext = document.querySelector("#neraca-saldo-awal ~ .kpi-subtext");
  if (saldoAwalSubtext) {
    saldoAwalSubtext.textContent = filterBulan !== "Semua" ? "Lanjutan Bulan Lalu" : "Awal Periode";
  }

  const tbody = document.getElementById("neraca-table-tbody");
  if (tbody) {
    const labelAwalPeriode = filterBulan !== "Semua" ? `1. SALDO AWAL KAS PERIODE (Lanjutan Bulan Lalu)` : `1. SALDO AWAL KAS PERIODE`;
    tbody.innerHTML = `
      <tr style="background: #f8fafc; font-weight: 600;">
        <td><strong>${labelAwalPeriode}</strong></td>
        <td style="text-align: right; color: var(--success);">${formatRp(saldoAwalKas)}</td>
        <td style="text-align: right;">-</td>
        <td style="text-align: right;">${formatRp(saldoAwalKas)}</td>
      </tr>
      <tr>
        <td>&nbsp;&nbsp;• Pemasukan Tagihan IPL Warga (LUNAS) (${lunasBills.length} Tagihan)</td>
        <td style="text-align: right; color: var(--success);">+ ${formatRp(totalMasukIPL)}</td>
        <td style="text-align: right;">-</td>
        <td style="text-align: right;">${formatRp(saldoAwalKas + totalMasukIPL)}</td>
      </tr>
      <tr>
        <td>&nbsp;&nbsp;• Pemasukan Lain-Lain / Non-IPL (${masukLain.length} Transaksi)</td>
        <td style="text-align: right; color: var(--success);">+ ${formatRp(totalMasukLain)}</td>
        <td style="text-align: right;">-</td>
        <td style="text-align: right;">${formatRp(saldoAwalKas + totalPemasukanPeriode)}</td>
      </tr>
      <tr style="font-weight: 700; background: #f1f5f9;">
        <td><strong>2. TOTAL PEMASUKAN PERIODE (${filterBulan.toUpperCase()} ${filterTahun})</strong></td>
        <td style="text-align: right; color: var(--success);">+ ${formatRp(totalPemasukanPeriode)}</td>
        <td style="text-align: right;">-</td>
        <td style="text-align: right;">${formatRp(saldoAwalKas + totalPemasukanPeriode)}</td>
      </tr>
      <tr>
        <td><strong>3. TOTAL PENGELUARAN OPERASIONAL PERIODE</strong> (${pglList.length} Transaksi)</td>
        <td style="text-align: right;">-</td>
        <td style="text-align: right; color: var(--danger); font-weight: 700;">- ${formatRp(totalPengeluaran)}</td>
        <td style="text-align: right; font-weight: 700;">${formatRp(saldoAkhirKas)}</td>
      </tr>
      <tr style="background: #e2e8f0; font-size: 1.05rem; font-weight: 700; border-top: 2px solid var(--primary);">
        <td>SALDO AKHIR KAS (Awal + Pemasukan - Pengeluaran)</td>
        <td style="text-align: right; color: var(--success);">${formatRp(saldoAwalKas + totalPemasukanPeriode)}</td>
        <td style="text-align: right; color: var(--danger);">${formatRp(totalPengeluaran)}</td>
        <td style="text-align: right; color: var(--primary);">${formatRp(saldoAkhirKas)}</td>
      </tr>
    `;
  }
}

/* ==========================================================================
   LAPORAN PIUTANG & TUNGGAKAN WARGA PER RUMAH
   ========================================================================== */
function renderLaporanPiutangWarga() {
  if (!appState) return;

  const searchInput = document.getElementById("filter-piutang-search");
  const searchVal = (searchInput?.value || "").toLowerCase();
  const summary = getWargaTunggakanSummary();

  const filtered = summary.filter((w) => {
    return (
      w.blokNo.toLowerCase().includes(searchVal) ||
      w.pemilik.toLowerCase().includes(searchVal)
    );
  });

  const totalPiutangNominal = filtered.reduce((sum, w) => sum + w.totalTunggakan, 0);
  const totalRumahMenunggak = filtered.length;

  const nominalEl = document.getElementById("piutang-total-nominal");
  const rumahEl = document.getElementById("piutang-total-rumah");

  if (nominalEl) nominalEl.textContent = formatRp(totalPiutangNominal);
  if (rumahEl) rumahEl.textContent = `${totalRumahMenunggak} Unit Rumah`;

  const tbody = document.getElementById("piutang-warga-tbody");
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Tidak ada data piutang / tunggakan warga.</td></tr>`;
  } else {
    tbody.innerHTML = filtered
      .map((w, idx) => {
        const houseObj = (appState.rumah || []).find((r) => normalizeBlok(r.blokNo) === normalizeBlok(w.blokNo));
        const kelompokIPL = houseObj ? houseObj.kelompokIPL : "IPL + Sampah";
        const phone = houseObj ? String(houseObj.noHp || "").replace(/[^0-9]/g, "") : "";
        const bulanStr = w.bulanList.join(", ");

        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${w.blokNo}</strong></td>
            <td>${w.pemilik}</td>
            <td><span class="badge badge-secondary">${kelompokIPL}</span></td>
            <td><span style="font-size: 0.85rem; color: var(--danger); font-weight: 500;">${bulanStr}</span></td>
            <td style="text-align: center;"><span class="badge badge-warning">${w.jumlahBulan} Bulan</span></td>
            <td style="text-align: right; font-weight: 700; color: var(--danger);">${formatRp(w.totalTunggakan)}</td>
            <td>
              <button class="btn btn-outline btn-sm" style="color: #16a34a; border-color: #86efac;" onclick="sendWhatsAppReminder('${w.blokNo}', '${w.pemilik}', '${phone}', ${w.jumlahBulan}, '${bulanStr}', ${w.totalTunggakan})" title="Kirim Pengingat WA">
                <i class="ri-whatsapp-line"></i> Remind WA
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }
}

function sendWhatsAppReminder(blokNo, pemilik, phone, jumlahBulan, bulanStr, totalNominal) {
  let cleanPhone = phone ? phone.replace(/[^0-9]/g, "") : "";
  if (cleanPhone.startsWith("0")) cleanPhone = "62" + cleanPhone.substring(1);
  if (!cleanPhone) cleanPhone = "628123456789";

  const msg = `Yth. Bpk/Ibu ${pemilik} (${blokNo}),\n\n` +
    `Mengingatkan mengenai tagihan IPL D'Amour yang belum terbayar sebanyak *${jumlahBulan} bulan* (${bulanStr}) ` +
    `dengan total tunggakan sebesar *${formatRp(totalNominal)}*.\n\n` +
    `Mohon untuk dapat melakukan pembayaran via aplikasi IPL D'Amour atau konfirmasi ke Pengurus. Terima kasih banyak atas perhatian dan kerjasamanya! 🙏🏼`;

  const targetUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  window.open(targetUrl, "_blank");

  addAuditLog("Remind WA", `Pengirim Pengingat WA tunggakan ke ${pemilik} (${blokNo}) sebesar ${formatRp(totalNominal)}`);
}

/* ==========================================================================
   REKAP LAPORAN KE GRUP WHATSAPP (OPSI 2: 1-KLIK)
   ========================================================================== */

function openWhatsAppGroupReportModal() {
  if (!appState) return;

  const periodeSelect = document.getElementById("wa-report-periode");
  const tipeSelect = document.getElementById("wa-report-tipe");
  const rekeningInput = document.getElementById("wa-report-rekening-input");

  // Isi periode secara dinamis dari tagihan
  if (periodeSelect) {
    const rawPeriods = [...new Set(
      (appState.tagihan || []).map(t => {
        if (t.bulan && t.tahun) return `${t.bulan} ${t.tahun}`;
        if (t.bulan) return t.bulan;
        if (t.periode) return t.periode;
        return null;
      }).filter(Boolean)
    )];

    // Urutkan periode terbaru lebih dulu
    rawPeriods.sort((a, b) => {
      const partsA = a.split(" ");
      const partsB = b.split(" ");
      const monthA = partsA[0];
      const yearA = parseInt(partsA[1]) || 0;
      const monthB = partsB[0];
      const yearB = parseInt(partsB[1]) || 0;
      if (yearA !== yearB) return yearB - yearA;
      return MONTH_NAMES.indexOf(monthB) - MONTH_NAMES.indexOf(monthA);
    });

    const now = new Date();
    const curMonthName = MONTH_NAMES[now.getMonth()];
    const curYear = now.getFullYear();
    const curPeriodName = `${curMonthName} ${curYear}`;

    let html = `<option value="${curPeriodName}">Bulan Berjalan (${curPeriodName})</option>`;
    rawPeriods.forEach(p => {
      if (p !== curPeriodName) {
        html += `<option value="${p}">${p}</option>`;
      }
    });
    html += `<option value="semua">Semua Periode (Akumulasi Tunggakan)</option>`;
    periodeSelect.innerHTML = html;
    periodeSelect.value = curPeriodName;
  }

  // Deteksi otomatis template berdasarkan tanggal hari ini (25 atau 30)
  if (tipeSelect) {
    const today = new Date().getDate();
    if (today >= 23 && today <= 27) {
      tipeSelect.value = "tgl25";
    } else if (today >= 28 || today <= 2) {
      tipeSelect.value = "tgl30";
    } else {
      tipeSelect.value = "umum";
    }
  }

  // Load rekening tersimpan dari localStorage (fallback ke rekening tetap Seabank)
  const DEFAULT_REKENING_INFO = "Seabank: 901217660552 a.n. Ridwan Al Aziz";
  if (rekeningInput) {
    const savedRek = localStorage.getItem("damour_wa_rekening_info");
    const useSaved = savedRek && savedRek.trim() && !savedRek.includes("1234-567-890");
    rekeningInput.value = useSaved ? savedRek : DEFAULT_REKENING_INFO;
    if (!useSaved) {
      localStorage.setItem("damour_wa_rekening_info", DEFAULT_REKENING_INFO);
    }
  }

  updateWhatsAppReportPreview();
  openModal("modal-wa-group-report");
}

function saveAndRefreshWAReportRekening() {
  const inp = document.getElementById("wa-report-rekening-input");
  if (inp) {
    localStorage.setItem("damour_wa_rekening_info", inp.value);
  }
  updateWhatsAppReportPreview();
}

function updateWhatsAppReportPreview() {
  if (!appState) return;

  const periode = document.getElementById("wa-report-periode")?.value || "semua";
  const tipe = document.getElementById("wa-report-tipe")?.value || "tgl25";
  const showNominal = document.getElementById("wa-report-opt-nominal")?.checked !== false;
  const showRekening = document.getElementById("wa-report-opt-rekening")?.checked !== false;
  const excludeDeveloper = document.getElementById("wa-report-opt-no-developer")?.checked === true;
  const rekeningInfo = (document.getElementById("wa-report-rekening-input")?.value || "").trim();
  const textarea = document.getElementById("wa-report-textarea");
  const statsBadge = document.getElementById("wa-report-stats-badge");

  // Tampilkan/sembunyikan wrapper rekening input sesuai opsi
  const rekWrapper = document.getElementById("wa-report-rekening-wrapper");
  if (rekWrapper) {
    rekWrapper.style.display = showRekening ? "block" : "none";
  }

  const rumahList = (appState.rumah || []).filter((r) =>
    !excludeDeveloper || r.kelompokIPL !== "IPL Developer"
  );
  const tagihanList = appState.tagihan || [];
  const totalRumah = rumahList.length;

  let unpaidList = [];
  let lunasCount = 0;

  rumahList.forEach(r => {
    const blok = normalizeBlok(r.blokNo);
    const houseBills = tagihanList.filter(t => normalizeBlok(t.blokNo) === blok);

    let unpaidBills = [];
    let lunasBills = [];

    if (periode === "semua") {
      unpaidBills = houseBills.filter(t => t.status !== "Lunas");
      lunasBills = houseBills.filter(t => t.status === "Lunas");
    } else {
      const parts = periode.split(" ");
      const filterBulan = parts[0];
      const filterTahun = parts[1];

      const periodBills = houseBills.filter(t => {
        const matchesBulan = t.bulan === filterBulan || (t.periode && t.periode.includes(filterBulan));
        const matchesTahun = !filterTahun || t.tahun == filterTahun || (t.periode && t.periode.includes(filterTahun));
        return matchesBulan && matchesTahun;
      });

      unpaidBills = periodBills.filter(t => t.status !== "Lunas");
      lunasBills = periodBills.filter(t => t.status === "Lunas");
    }

    if (unpaidBills.length > 0) {
      const totalTunggakan = unpaidBills.reduce((sum, t) => {
        const nom = parseFloat(t.nominal) || 0;
        const dibayar = parseFloat(t.jumlahDibayar) || 0;
        return sum + Math.max(0, nom - dibayar);
      }, 0);

      const bulanList = unpaidBills.map(t => `${t.bulan}${t.tahun ? ' ' + t.tahun : ''}`);

      unpaidList.push({
        blokNo: r.blokNo,
        pemilik: r.pemilik,
        totalTunggakan: totalTunggakan,
        jumlahBulan: unpaidBills.length,
        bulanStr: bulanList.join(", ")
      });
    } else if (lunasBills.length > 0) {
      lunasCount++;
    }
  });

  // Urutkan daftar yang belum bayar berdasarkan BlokNo
  unpaidList.sort((a, b) => {
    return normalizeBlok(a.blokNo).localeCompare(normalizeBlok(b.blokNo), undefined, { numeric: true, sensitivity: 'base' });
  });

  const totalUnpaidNominal = unpaidList.reduce((sum, u) => sum + u.totalTunggakan, 0);
  const totalUnpaidRumah = unpaidList.length;
  const pctLunas = totalRumah > 0 ? Math.round((lunasCount / totalRumah) * 100) : 0;

  // Format Header & Judul
  let titleHeader = "";
  let subHeader = "";
  const now = new Date();
  const dateStr = `${now.getDate()} ${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
  const periodeDisplay = periode === "semua" ? "Akumulasi Seluruh Periode" : periode;

  if (tipe === "tgl25") {
    titleHeader = `📢 *PENGINGAT PEMBAYARAN IPL D'AMOUR (H-5 JATUH TEMPO)*`;
    subHeader = `Mengingatkan kembali bahwa jatuh tempo pembayaran IPL periode *${periodeDisplay}* adalah tanggal *30* ini.`;
  } else if (tipe === "tgl30") {
    titleHeader = `⚠️ *PERINGATAN JATUH TEMPO HARI INI — IPL D'AMOUR*`;
    subHeader = `Hari ini adalah *HARI TERAKHIR (Jatuh Tempo)* pembayaran IPL periode *${periodeDisplay}*.`;
  } else if (tipe === "rapel") {
    titleHeader = `🚨 *REKAP TUNGGAKAN WARGA MENUNGGAK (>1 BULAN)*`;
    subHeader = `Berikut adalah daftar unit dengan tunggakan lebih dari 1 bulan berjalan.`;
  } else {
    titleHeader = `📊 *REKAPITULASI PEMBAYARAN IPL D'AMOUR*`;
    subHeader = `Berikut kami sampaikan update rekapitulasi status iuran IPL untuk periode *${periodeDisplay}*.`;
  }

  let textLines = [];
  textLines.push(titleHeader);
  textLines.push(`📅 *Update per:* ${dateStr}`);
  textLines.push(``);
  textLines.push(`Yth. Bapak/Ibu Warga Perumahan D'AMOUR,`);
  textLines.push(subHeader);
  textLines.push(``);
  textLines.push(`📊 *Ringkasan Status:*`);
  textLines.push(`• Total Unit: ${totalRumah} Rumah`);
  textLines.push(`• Sudah Lunas: ${lunasCount} Rumah (${pctLunas}%) ✅`);
  textLines.push(`• Belum Terkonfirmasi: ${totalUnpaidRumah} Rumah`);
  if (showNominal) {
    textLines.push(`• Total Dana Belum Masuk: *${formatRp(totalUnpaidNominal)}*`);
  }
  textLines.push(``);

  if (totalUnpaidRumah === 0) {
    textLines.push(`🎉 *Luar biasa! Seluruh unit warga sudah LUNAS untuk periode ini.* Terima kasih banyak atas partisipasi seluruh warga! 🙏`);
  } else {
    textLines.push(`⚠️ *Daftar Unit Belum Terkonfirmasi Lunas:*`);
    unpaidList.forEach((u, idx) => {
      let itemLine = `${idx + 1}. *${u.blokNo}* - ${u.pemilik}`;
      if (showNominal) {
        if (periode === "semua" && u.jumlahBulan > 1) {
          itemLine += ` (${u.jumlahBulan} bln: ${formatRp(u.totalTunggakan)})`;
        } else {
          itemLine += ` (${formatRp(u.totalTunggakan)})`;
        }
      }
      textLines.push(itemLine);
    });
  }

  if (showRekening && rekeningInfo) {
    textLines.push(``);
    textLines.push(`💳 *Informasi Pembayaran:*`);
    textLines.push(`${rekeningInfo}`);
    textLines.push(`🔗 Web Konfirmasi / Cek Tagihan:`);
    textLines.push(`https://abatasa10.github.io/IPLDamour/`);
  }

  textLines.push(``);
  textLines.push(`Mohon kerjasamanya bagi Bapak/Ibu yang belum menyelesaikan tagihan agar operasional perumahan (keamanan, kebersihan, & fasilitas bersama) dapat berjalan lancar.`);
  textLines.push(`_Bagi yang sudah transfer namun namanya masih tercantum, mohon segera kirimkan bukti transfer ke Pengurus/Admin agar langsung diverifikasi di sistem._ 🙏`);
  textLines.push(``);
  textLines.push(`Terima kasih atas perhatian dan kerjasamanya! 🏡✨`);

  const fullReportText = textLines.join("\n");
  if (textarea) {
    textarea.value = fullReportText;
  }

  if (statsBadge) {
    statsBadge.innerHTML = `
      <span class="badge" style="background: #fee2e2; color: #b91c1c; padding: 4px 10px; border-radius: 6px; font-weight: 600;">Belum Lunas: ${totalUnpaidRumah} Unit (${formatRp(totalUnpaidNominal)})</span>
      <span class="badge" style="background: #dcfce7; color: #15803d; padding: 4px 10px; border-radius: 6px; font-weight: 600;">Lunas: ${lunasCount} Unit (${pctLunas}%)</span>
      <span class="badge" style="background: #eff6ff; color: #1d4ed8; padding: 4px 10px; border-radius: 6px; font-weight: 600;">Total: ${totalRumah} Rumah</span>
    `;
  }
}

function copyWhatsAppReport() {
  const textarea = document.getElementById("wa-report-textarea");
  if (!textarea) return;

  const text = textarea.value;
  if (!text) return;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById("btn-copy-wa-report");
      if (btn) {
        const origHtml = btn.innerHTML;
        btn.innerHTML = `<i class="ri-check-line" style="color: #16a34a;"></i> Tersalin!`;
        setTimeout(() => { btn.innerHTML = origHtml; }, 2000);
      }
      if (typeof window.showIPLToast === "function") {
        window.showIPLToast("📋 Laporan rekap berhasil disalin ke clipboard!");
      }
    }).catch(() => {
      fallbackCopyText(textarea);
    });
  } else {
    fallbackCopyText(textarea);
  }
}

function fallbackCopyText(textarea) {
  textarea.select();
  document.execCommand("copy");
  if (typeof window.showIPLToast === "function") {
    window.showIPLToast("📋 Laporan rekap berhasil disalin ke clipboard!");
  } else {
    alert("Teks rekap berhasil disalin ke clipboard!");
  }
}

function sendWhatsAppGroupReport() {
  const textarea = document.getElementById("wa-report-textarea");
  if (!textarea) return;

  const text = textarea.value;
  if (!text) return;

  // Catat ke Audit Log
  if (typeof addAuditLog === "function") {
    addAuditLog("Rekap WA Grup", "Membuka draft kirim rekapitulasi tunggakan ke grup WhatsApp");
  }

  // Jika di perangkat mobile, coba Web Share API agar pengalaman share sangat natural
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && navigator.share) {
    navigator.share({
      title: "Rekap Pembayaran IPL D'Amour",
      text: text
    }).catch((err) => {
      // Jika user cancel atau browser tidak mendukung share text ke WA, fallback ke URL WA
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank");
    });
  } else {
    // Di Desktop/PC: Buka dialog picker WA Web / Desktop
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank");
  }
}

function generateReportPDF() {
  window.print();
}

/* ==========================================================================
   REKAP WAJIB SETOR VS REALISASI PER KOMPONEN
   ========================================================================== */
function renderWajibSetorVsRealisasi() {
  if (!appState) return;

  const now = new Date();
  const filterBulan = document.getElementById("filter-realisasi-bulan")?.value || "Semua";
  const filterTahunSelect = document.getElementById("filter-realisasi-tahun");
  const filterTahun = filterTahunSelect?.value || now.getFullYear().toString();

  if (filterTahunSelect && filterTahunSelect.options.length === 0) {
    const years = [now.getFullYear().toString(), (now.getFullYear() - 1).toString(), (now.getFullYear() + 1).toString()];
    filterTahunSelect.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  }

  const activeKomponen = (appState.komponenIPL || []).filter((k) => k.aktif);
  const activeEvents = (appState.masterEvent || []).filter((e) => e.aktif);

  const lunasBills = (appState.tagihan || []).filter((t) => {
    if (t.status !== "Lunas") return false;
    const matchesBulan = filterBulan === "Semua" || t.bulan === filterBulan || (t.periode && t.periode.includes(filterBulan));
    const matchesTahun = filterTahun === "Semua" || t.tahun === filterTahun || (t.periode && t.periode.includes(filterTahun));
    return matchesBulan && matchesTahun;
  });

  const totalHousesCount = appState.rumah && appState.rumah.length > 0 ? appState.rumah.length : 31;
  const isAllMonths = filterBulan === "Semua";
  const monthMultiplier = isAllMonths ? 12 : 1;

  let grandTarget = 0;
  let grandRealisasi = 0;

  const items = [];

  activeKomponen.forEach((k) => {
    if (k.isAutoKas) return; // Skip Kas (Otomatis) sisa residual component from fixed component budget match

    const itemTarget = (parseFloat(k.nominalTotal) || 0) * monthMultiplier;
    const itemRealisasi = lunasBills.reduce((sum, t) => {
      const perHouseComp = (parseFloat(k.nominalTotal) || 0) / totalHousesCount;
      return sum + perHouseComp;
    }, 0);

    const selisih = itemRealisasi - itemTarget;
    const persen = itemTarget > 0 ? (itemRealisasi / itemTarget) * 100 : 100;

    grandTarget += itemTarget;
    grandRealisasi += itemRealisasi;

    items.push({
      nama: k.nama,
      target: itemTarget,
      realisasi: itemRealisasi,
      selisih: selisih,
      persen: persen
    });
  });

  activeEvents.forEach((e) => {
    const eventTarget = (parseFloat(e.nominal) || 0) * totalHousesCount;
    const eventRealisasi = lunasBills.reduce((sum, t) => {
      return sum + (parseFloat(e.nominal) || 0);
    }, 0);

    const selisih = eventRealisasi - eventTarget;

    grandTarget += eventTarget;
    grandRealisasi += eventRealisasi;

    items.push({
      nama: `Event: ${e.nama}`,
      target: eventTarget,
      realisasi: eventRealisasi,
      selisih: selisih,
      persen: eventTarget > 0 ? (eventRealisasi / eventTarget) * 100 : 100
    });
  });

  const grandPersen = grandTarget > 0 ? (grandRealisasi / grandTarget) * 100 : 100;

  const targetEl = document.getElementById("realisasi-target-total");
  const terkumpulEl = document.getElementById("realisasi-terkumpul-total");
  const persenEl = document.getElementById("realisasi-persen-total");

  if (targetEl) targetEl.textContent = formatRp(grandTarget);
  if (terkumpulEl) terkumpulEl.textContent = formatRp(grandRealisasi);
  if (persenEl) persenEl.textContent = `${grandPersen.toFixed(1)}%`;

  const tbody = document.getElementById("realisasi-table-tbody");
  if (!tbody) return;

  tbody.innerHTML = items
    .map((it) => {
      const isOk = it.selisih >= 0;
      const color = isOk ? "var(--success)" : "var(--danger)";

      return `
        <tr>
          <td><strong>${it.nama}</strong></td>
          <td style="text-align: right; font-weight: 600;">${formatRp(it.target)}</td>
          <td style="text-align: right; font-weight: 600; color: var(--success);">${formatRp(it.realisasi)}</td>
          <td style="text-align: right; font-weight: 600; color: ${color};">${it.selisih >= 0 ? "+" : ""}${formatRp(it.selisih)}</td>
          <td style="text-align: center;"><span class="badge ${it.persen >= 90 ? "badge-success" : "badge-warning"}">${it.persen.toFixed(1)}%</span></td>
        </tr>
      `;
    })
    .join("") +
    `
    <tr style="background: #f1f5f9; font-weight: 700; font-size: 1rem; border-top: 2px solid var(--primary);">
      <td>TOTAL REALISASI SETORAN (${filterBulan.toUpperCase()} ${filterTahun})</td>
      <td style="text-align: right;">${formatRp(grandTarget)}</td>
      <td style="text-align: right; color: var(--success);">${formatRp(grandRealisasi)}</td>
      <td style="text-align: right; color: ${grandRealisasi - grandTarget >= 0 ? "var(--success)" : "var(--danger)"}">${grandRealisasi - grandTarget >= 0 ? "+" : ""}${formatRp(grandRealisasi - grandTarget)}</td>
      <td style="text-align: center;"><span class="badge badge-info">${grandPersen.toFixed(1)}%</span></td>
    </tr>
    `;
}

function importDataJSON(input) {
  const file = input.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed.rumah && parsed.komponenIPL) {
        appState = parsed;
        ensureMasterEventState();
        cleanUpSampahFromKomponen();
        saveState();
        alert("Data berhasil diimport!");
        location.reload();
      } else {
        alert("Format JSON tidak sesuai.");
      }
    } catch (err) {
      alert("Gagal membaca file JSON: " + err.message);
    }
  };
  reader.readAsText(file);
}

function resetPembayaranRidwanDanPengeluaran() {
  if (!appState) return;

  if (!isSuperAdmin()) {
    alert("Akses Ditolak: Hanya akun pemilik sistem (Ridwan / C16) yang berwenang melakukan aksi ini.");
    return;
  }

  if (confirm("Apakah Anda yakin ingin mengembalikan status pembayaran Ridwan (C16) ke 'Menunggu Pembayaran' dan menghapus SELURUH catatan pengeluaran?" + "\n\n✅ Snapshot otomatis akan disimpan sebelum aksi.")) {
    try {
      const snapshot = JSON.parse(JSON.stringify(appState));
      localStorage.setItem("damour_ipl_db_pre_reset", JSON.stringify(snapshot));
      localStorage.setItem("damour_ipl_db_pre_reset_time", new Date().toISOString());
    } catch (e) {
      alert("Gagal membuat snapshot pra-reset. Aksi dibatalkan demi keamanan data keuangan.");
      return;
    }

    if (appState.tagihan && Array.isArray(appState.tagihan)) {
      appState.tagihan.forEach((t) => {
        const blokClean = (t.blokNo || "").toLowerCase().trim();
        const ownerClean = (t.pemilik || "").toLowerCase().trim();
        if (blokClean === "c16" || ownerClean.includes("ridwan")) {
          t.status = "Menunggu Pembayaran";
          t.tglBayar = "-";
          t.buktiTransfer = "";
          t.metode = "-";
        }
      });
    }

    appState.pengeluaran = [];

    getCalculatedKasBalance();
    addAuditLog("Reset Data", "Admin mereset status pembayaran Ridwan (C16) ke Menunggu Pembayaran & menghapus seluruh data pengeluaran");
    saveState();
    autoSyncToGoogleSheet(true, { forceReplace: true });

    alert("Status pembayaran Ridwan (C16) telah dikembalikan ke Menunggu Pembayaran dan seluruh data pengeluaran telah berhasil dihapus!");
    location.reload();
  }
}

function resetDataDefault() {
  if (!isSuperAdmin()) {
    alert("Akses Ditolak: Hanya akun pemilik sistem (Ridwan / C16) yang berwenang melakukan reset data default.");
    return;
  }

  const nameInput = document.getElementById("reset-admin-username");
  if (nameInput) {
    nameInput.value = "ridwan";
    nameInput.setAttribute("readonly", "readonly");
    nameInput.style.background = "#f1f5f9";
  }
  const pwdInput = document.getElementById("reset-admin-password");
  if (pwdInput) pwdInput.value = "";
  const phraseInput = document.getElementById("reset-konfirmasi-frase");
  if (phraseInput) phraseInput.value = "";
  const errBox = document.getElementById("reset-pwd-err");
  if (errBox) errBox.style.display = "none";

  openModal("modal-reset-data");
}

async function confirmResetDataDefault() {
  const errBox = document.getElementById("reset-pwd-err");
  const showErr = (msg) => {
    if (errBox) {
      errBox.textContent = msg;
      errBox.style.display = "block";
    }
  };

  const username = (document.getElementById("reset-admin-username")?.value || "").trim();
  const password = (document.getElementById("reset-admin-password")?.value || "").trim();
  const phrase = (document.getElementById("reset-konfirmasi-frase")?.value || "").trim();

  if (!username || !password) {
    showErr("Username dan password wajib diisi.");
    return;
  }

  if (phrase.toUpperCase() !== "RESET D'AMOUR" && phrase.toUpperCase() !== "RESET DAMOUR") {
    showErr("Frasa konfirmasi salah. Ketik RESET D'AMOUR untuk melanjutkan.");
    return;
  }

  let searchPool = [...DEFAULT_USERS];
  if (appState && Array.isArray(appState.users) && appState.users.length > 0) {
    appState.users.forEach((u) => {
      const idx = searchPool.findIndex((existing) => existing.username.toLowerCase() === u.username.toLowerCase());
      if (idx !== -1) {
        searchPool[idx] = u;
      } else {
        searchPool.push(u);
      }
    });
  }

  const hashedInput = await hashPassword(password);
  const uClean = username.toLowerCase().replace(/[^a-z0-9]/g, "");

  const actor = searchPool.find((u) => {
    const uUserClean = (u.username || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const uBlokClean = (u.blokNo || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const uNameClean = (u.name || "").toLowerCase();
    const match =
      uUserClean === uClean ||
      uBlokClean === uClean ||
      (u.username || "").toLowerCase() === username.toLowerCase() ||
      (username.length >= 3 && uNameClean.includes(username.toLowerCase()));
    if (!match) return false;

    const storedPass = (u.password || "").trim();
    return (
      storedPass === password ||
      storedPass.toLowerCase() === password.toLowerCase() ||
      storedPass === hashedInput
    );
  });

  if (!actor || actor.role !== "admin") {
    addAuditLog("Reset Ditolak", `Upaya reset data default ditolak: akun '${username}' tidak ditemukan / bukan admin.`);
    showErr("Akun tidak ditemukan, bukan Admin, atau password salah. Reset dibatalkan.");
    return;
  }

  const actorIsOwner = !!actor && (
    /^ridwan$/i.test((actor.username || "").trim()) ||
    /^c16$/i.test((actor.blokNo || "").replace(/\s/g, "").toLowerCase()) ||
    (actor.name || "").toLowerCase().includes("ridwan")
  );

  if (!actorIsOwner) {
    addAuditLog("Reset Ditolak", `Upaya reset data default DITOLAK: ${actor.name} (${actor.username}). Hanya akun Ridwan (C16) yang berwenang.`);
    showErr("Hanya akun pemilik sistem (Ridwan / C16) yang berwenang melakukan reset data default. Aksi Anda telah dicatat di Log Aktivitas.");
    return;
  }

  // AMAN: snapshot seluruh data SEBELUM reset (lindungi uang/user dari kesalahan aksi)
  try {
    const snapshot = JSON.parse(JSON.stringify(appState));
    localStorage.setItem("damour_ipl_db_pre_reset", JSON.stringify(snapshot));
    localStorage.setItem("damour_ipl_db_pre_reset_time", new Date().toISOString());
  } catch (e) {
    console.error("Gagal membuat snapshot pra-reset:", e);
    showErr("Gagal membuat snapshot pra-reset. Reset dibatalkan demi keamanan data keuangan.");
    return;
  }

  const confirmMsg =
    `PERINGATAN TERAKHIR!!\n\n` +
    `Admin: ${actor.name} (${actor.username})\n\n` +
    `Seluruh data transaksi (tagihan, pengeluaran, pemasukan, kas) akan DIHAPUS dan dikembalikan ke kondisi default.\n\n` +
    `✅ Snapshot otomatis sudah tersimpan di browser ini ("Snapshot Pra-Reset") dan bisa dipulihkan kapan saja.\n\n` +
    `Identitas Anda akan tercatat di Log Aktivitas. Lanjutkan?`;
  if (!confirm(confirmMsg)) return;

  closeModal("modal-reset-data");
  executeResetDataDefault(`${actor.name} (${actor.username})`);
}

function executeResetDataDefault(actorLabel) {
  const freshState = {
    settings: { appName: "D'AMOUR Sistem IPL", perumahan: "Perumahan D'AMOUR", periodeAktif: "2025-08", googleSheetApiUrl: "" },
    biayaSampahDefault: 25000,
    _transactionsCleared: true,
    users: DEFAULT_USERS,
    targetIPL: [
      { id: "tgt-1", kelompok: "IPL + Sampah", target: 175000, keterangan: "IPL + Sampah" },
      { id: "tgt-2", kelompok: "IPL Tanpa Sampah", target: 150000, keterangan: "IPL Tanpa Sampah" },
      { id: "tgt-3", kelompok: "IPL Developer", target: 166000, keterangan: "IPL Developer" }
    ],
    masterEvent: [
      { id: "evt-1", nama: "Iuran THR Satpam", nominal: 50000, dibayarOleh: "Semua", aktif: true },
      { id: "evt-2", nama: "Iuran 17 Agustus", nominal: 20000, dibayarOleh: "Semua", aktif: false }
    ],
    komponenIPL: [
      { id: "komp-1", nama: "Satpam 1", nominalTotal: 1750000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
      { id: "komp-2", nama: "Kas (Otomatis)", nominalTotal: 0, isAutoKas: true, dibayarOleh: "Semua", aktif: true },
      { id: "komp-4", nama: "Listrik + Wifi", nominalTotal: 550000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
      { id: "komp-5", nama: "Tambahan Developer", nominalTotal: 32000, isAutoKas: false, dibayarOleh: "IPL Developer", aktif: true },
      { id: "komp-6", nama: "Satpam 2", nominalTotal: 1500000, isAutoKas: false, dibayarOleh: "Semua", aktif: true },
      { id: "komp-7", nama: "Satpam (Inval)", nominalTotal: 450000, isAutoKas: false, dibayarOleh: "Semua", aktif: true }
    ],
    rumah: [],
    tagihan: [],
    pengeluaran: [],
    pemasukanLain: [],
    grafik6Bulan: [],
    ringkasanKas: { kasSaatIni: 0, masuk: 0, keluar: 0, selisih: 0 },
    auditLog: [
      {
        id: `LOG-${Date.now()}`,
        timestamp: new Date().toLocaleString("id-ID"),
        actor: actorLabel,
        action: "Reset Data Default",
        detail: "Admin me-reset seluruh data transaksi ke kondisi default (tagihan, pengeluaran, pemasukan, kas dikosongkan)."
      }
    ]
  };

  appState = freshState;
  saveState();

  alert(`Seluruh data telah dikosongkan oleh ${actorLabel}.\n\nSnapshot otomatis TERSIMPAN di browser ini ("Snapshot Pra-Reset").\nGunakan menu Pulihkan Snapshot Pra-Reset untuk mengembalikan data bila diperlukan.\nTindakan ini tercatat di Log Aktivitas.`);
  location.reload();
}

function restorePreResetSnapshot() {
  const snapshot = localStorage.getItem("damour_ipl_db_pre_reset");
  if (!snapshot) {
    alert("Belum ada Snapshot Pra-Reset yang tersimpan di browser ini.");
    return;
  }
  if (!isSuperAdmin()) {
    alert("Akses Ditolak: Hanya Ridwan (C16) yang dapat memulihkan Snapshot Pra-Reset.");
    return;
  }

  const snapTime = localStorage.getItem("damour_ipl_db_pre_reset_time");
  const timeText = snapTime ? new Date(snapTime).toLocaleString("id-ID") : "Waktu tidak diketahui";

  if (confirm(`Pulihkan SELURUH data dari Snapshot Pra-Reset?\n\nWaktu snapshot: ${timeText}\n\nIni akan MENIMPA seluruh data saat ini. Lanjutkan?`)) {
    try {
      const restored = JSON.parse(snapshot);
      if (!restored || !restored.rumah) {
        alert("Snapshot rusak / format tidak valid.");
        return;
      }
      appState = restored;
      localStorage.setItem("damour_ipl_db", JSON.stringify(appState));
      localStorage.setItem("damour_ipl_db_backup", JSON.stringify(appState));
      localStorage.setItem("damour_ipl_db_backup_time", new Date().toISOString());
      addAuditLog("Pulihkan Snapshot", "Admin memulihkan seluruh data dari Snapshot Pra-Reset.");
      alert("Data berhasil dipulihkan dari Snapshot Pra-Reset!");
      location.reload();
    } catch (e) {
      alert("Gagal memulihkan snapshot: format data tidak valid.");
    }
  }
}

// Modal Helpers
function openModal(id) {
  document.getElementById(id)?.classList.add("active");
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove("active");
}

/* ==========================================================================
   MONITORING TUNGGAKAN IPL
   ========================================================================== */

let _monitoringView = "grid"; // 'grid' | 'table'

function setMonitoringView(mode) {
  _monitoringView = mode;
  const gridBtn = document.getElementById("mt-view-grid");
  const tableBtn = document.getElementById("mt-view-table");
  const gridEl = document.getElementById("mt-grid-container");
  const tableEl = document.getElementById("mt-table-container");

  if (mode === "grid") {
    if (gridEl) gridEl.style.display = "grid";
    if (tableEl) tableEl.style.display = "none";
    if (gridBtn) gridBtn.style.background = "var(--primary)";
    if (gridBtn) gridBtn.style.color = "white";
    if (tableBtn) { tableBtn.style.background = ""; tableBtn.style.color = ""; }
  } else {
    if (gridEl) gridEl.style.display = "none";
    if (tableEl) tableEl.style.display = "block";
    if (tableBtn) tableBtn.style.background = "var(--primary)";
    if (tableBtn) tableBtn.style.color = "white";
    if (gridBtn) { gridBtn.style.background = ""; gridBtn.style.color = ""; }
  }
}

// State pilihan checkbox periode di Monitoring Tunggakan (null = semua periode terpilih)
let _mtSelectedPeriodes = null;
let _mtAvailablePeriodeKeys = [];

function getTagihanPeriodeMeta(t) {
  let bulan = t && t.bulan ? String(t.bulan).trim() : "";
  let tahun = t && t.tahun ? String(t.tahun).trim() : "";
  if ((!bulan || !tahun) && t && t.periode && String(t.periode).includes("-")) {
    const parts = String(t.periode).split("-");
    if (!tahun && /^\d{4}$/.test(parts[0])) tahun = parts[0];
    if (!bulan && parts[1] && MONTH_NAMES.includes(parts[1])) bulan = parts[1];
  }
  if (!bulan) return null;
  const key = `${tahun || "0000"}-${bulan}`;
  const label = tahun ? `${bulan} ${tahun}` : bulan;
  const sortKey = bulanToKey(tahun || "2000", bulan);
  return { key, label, sortKey };
}

function onMtPeriodeCheckboxChange() {
  const container = document.getElementById("mt-periode-checkboxes");
  if (!container) return;
  const checkedBoxes = Array.from(container.querySelectorAll('input[type="checkbox"]:checked'));
  _mtSelectedPeriodes = new Set(checkedBoxes.map((cb) => cb.value));
  renderMonitoringTunggakan();
}

function setAllMtPeriodes(selectAll) {
  _mtSelectedPeriodes = selectAll ? null : new Set();
  renderMonitoringTunggakan();
}

function renderMonitoringTunggakan() {
  if (!appState) return;

  autoUpdateMenunggakStatus();

  const searchVal = (document.getElementById("mt-search")?.value || "").toLowerCase();
  const filterStatus = document.getElementById("mt-filter-status")?.value || "semua";
  const periodeContainer = document.getElementById("mt-periode-checkboxes");

  // --- Kumpulkan daftar periode unik dari seluruh tagihan (terbaru di depan) ---
  const periodeMap = new Map();
  (appState.tagihan || []).forEach((t) => {
    const meta = getTagihanPeriodeMeta(t);
    if (meta && !periodeMap.has(meta.key)) {
      periodeMap.set(meta.key, meta);
    }
  });
  const availablePeriodes = Array.from(periodeMap.values()).sort((a, b) =>
    b.sortKey.localeCompare(a.sortKey)
  );
  _mtAvailablePeriodeKeys = availablePeriodes.map((p) => p.key);

  // Jika belum ada pilihan manual (_mtSelectedPeriodes === null), pilih semua periode
  const selectedSet = _mtSelectedPeriodes === null
    ? new Set(_mtAvailablePeriodeKeys)
    : _mtSelectedPeriodes;

  if (periodeContainer) {
    if (availablePeriodes.length === 0) {
      periodeContainer.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted);">Belum ada periode tagihan.</span>`;
    } else {
      periodeContainer.innerHTML = availablePeriodes.map((p) => {
        const isChecked = selectedSet.has(p.key);
        return `
          <label class="mt-periode-chip ${isChecked ? "checked" : ""}">
            <input type="checkbox" value="${p.key}" ${isChecked ? "checked" : ""} onchange="onMtPeriodeCheckboxChange()">
            <span>${p.label}</span>
          </label>
        `;
      }).join("");
    }
  }

  // --- Build per-block summary ---
  const excludeDevMt = document.getElementById("mt-filter-no-developer")?.checked === true;
  const rumahList = (appState.rumah || []).filter((r) =>
    !excludeDevMt || r.kelompokIPL !== "IPL Developer"
  );
  const tagihanList = appState.tagihan || [];

  const allData = rumahList.map(r => {
    const blok = normalizeBlok(r.blokNo);
    const houseBills = tagihanList.filter(t => normalizeBlok(t.blokNo) === blok);

    const periodBills = houseBills.filter((t) => {
      const meta = getTagihanPeriodeMeta(t);
      return meta ? selectedSet.has(meta.key) : false;
    });

    const unpaidBills = periodBills.filter(t => t.status !== "Lunas");
    const lunasBills = periodBills.filter(t => t.status === "Lunas");

    const isMenunggak = unpaidBills.length > 0;
    const isLunas = !isMenunggak && lunasBills.length > 0;
    const totalTunggakan = unpaidBills.reduce((sum, t) => {
      const nom = parseFloat(t.nominal) || 0;
      const dibayar = parseFloat(t.jumlahDibayar) || 0;
      return sum + Math.max(0, nom - dibayar);
    }, 0);

    const bulanList = unpaidBills.map(t => `${t.bulan} ${t.tahun}`);

    return {
      blokNo: r.blokNo,
      pemilik: r.pemilik,
      noHp: r.noHp || "",
      kelompokIPL: r.kelompokIPL || "",
      status: isMenunggak ? "menunggak" : (isLunas ? "lunas" : "kosong"),
      totalTunggakan: totalTunggakan,
      jumlahBulan: unpaidBills.length,
      bulanList: bulanList,
      unpaidBills: unpaidBills
    };
  });

  // Apply search and status filters
  const filtered = allData.filter(r => {
    const matchSearch = r.blokNo.toLowerCase().includes(searchVal) ||
      r.pemilik.toLowerCase().includes(searchVal);
    const matchStatus = filterStatus === "semua" ||
      (filterStatus === "menunggak" && r.status === "menunggak") ||
      (filterStatus === "lunas" && r.status === "lunas");
    return matchSearch && matchStatus;
  });

  // --- KPIs ---
  const totalMenunggak = allData.filter(r => r.status === "menunggak");
  const totalLunas = allData.filter(r => r.status === "lunas");
  const totalNominal = totalMenunggak.reduce((s, r) => s + r.totalTunggakan, 0);
  const totalRumah = allData.length;
  const pct = totalRumah ? Math.round((totalLunas.length / totalRumah) * 100) : 0;

  const el = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  el("mt-total-nominal", formatRp(totalNominal));
  el("mt-total-rumah", `${totalMenunggak.length} Unit`);
  el("mt-total-lunas", `${totalLunas.length} Unit`);
  el("mt-pct-lunas", `${pct}%`);

  // Progress bar
  const progressBar = document.getElementById("mt-progress-bar");
  const progressLabel = document.getElementById("mt-progress-label");
  const progressTitle = document.getElementById("mt-progress-title");
  if (progressBar) progressBar.style.width = `${pct}%`;
  if (progressLabel) progressLabel.textContent = `${totalLunas.length} / ${totalRumah} unit lunas (${pct}%)`;
  if (progressTitle) {
    const selectedList = availablePeriodes.filter((p) => selectedSet.has(p.key));
    if (selectedList.length === 0) {
      progressTitle.textContent = "Progress Pembayaran (Belum Ada Periode Dipilih)";
    } else if (selectedList.length === availablePeriodes.length) {
      progressTitle.textContent = "Progress Pembayaran (Semua Periode)";
    } else if (selectedList.length <= 2) {
      progressTitle.textContent = `Progress Pembayaran (${selectedList.map((p) => p.label).join(", ")})`;
    } else {
      progressTitle.textContent = `Progress Pembayaran (${selectedList.length} Periode Dipilih)`;
    }
  }

  // Update nav badge
  updateMonitoringNavBadge(totalMenunggak.length);

  // Apply view mode
  setMonitoringView(_monitoringView);

  // --- Render Grid Cards ---
  const gridEl = document.getElementById("mt-grid-container");
  if (gridEl) {
    if (filtered.length === 0) {
      gridEl.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 2rem;">
        <i class="ri-inbox-line" style="font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>
        Tidak ada data yang cocok dengan filter.
      </div>`;
    } else {
      gridEl.innerHTML = filtered.map(r => {
        const icon = r.status === "menunggak" ? "ri-alarm-warning-line" :
                     r.status === "lunas"      ? "ri-checkbox-circle-line" : "ri-home-line";
        const nominalText = r.status === "menunggak"
          ? formatRp(r.totalTunggakan)
          : r.status === "lunas" ? "✓ Lunas" : "—";
        const monthsText = r.status === "menunggak" && r.jumlahBulan > 0
          ? `${r.jumlahBulan} bulan belum bayar` : "";

        return `
          <div class="mt-block-card ${r.status}" title="${r.pemilik} · ${r.kelompokIPL}${r.status === 'menunggak' ? '\nBelum bayar: ' + r.bulanList.join(', ') : ''}">
            <div class="mt-block-icon"><i class="${icon}"></i></div>
            <div class="mt-block-label">${r.blokNo}</div>
            <div class="mt-block-owner">${r.pemilik}</div>
            <div class="mt-block-nominal">${nominalText}</div>
            ${monthsText ? `<div class="mt-block-months">⚠ ${monthsText}</div>` : ""}
          </div>
        `;
      }).join("");
    }
  }

  // --- Render Table / List View (Menampilkan SEMUA baris sesuai filter) ---
  const tbody = document.getElementById("mt-table-tbody");
  if (tbody) {
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Tidak ada data yang cocok dengan filter.</td></tr>`;
    } else {
      tbody.innerHTML = filtered.map((r, idx) => {
        const phone = String(r.noHp || "").replace(/[^0-9]/g, "");
        const bulanStr = r.bulanList.length > 0 ? r.bulanList.join(", ") : "-";

        const statusBadge = r.status === "menunggak"
          ? `<span class="badge badge-danger" style="font-size: 0.75rem;">⚠ Belum Bayar (${r.jumlahBulan} Bln)</span>`
          : r.status === "lunas"
          ? `<span class="badge badge-success" style="font-size: 0.75rem;">✓ Lunas</span>`
          : `<span class="badge badge-secondary" style="font-size: 0.75rem;">Belum Ada Tagihan</span>`;

        const nominalDisplay = r.status === "menunggak"
          ? `<strong style="color: var(--danger); font-size: 0.95rem;">${formatRp(r.totalTunggakan)}</strong>`
          : r.status === "lunas"
          ? `<span style="color: var(--success); font-weight: 600;">Rp 0 (Lunas)</span>`
          : `<span style="color: var(--text-muted);">-</span>`;

        const waAction = r.status === "menunggak" && phone
          ? `<button class="btn btn-outline btn-sm" style="color: #16a34a; border-color: #86efac; padding: 0.25rem 0.6rem; font-size: 0.75rem; border-radius: 6px; display: inline-flex; align-items: center; gap: 0.25rem;"
              onclick="sendWhatsAppReminder('${r.blokNo}', '${r.pemilik}', '${phone}', ${r.jumlahBulan}, '${bulanStr}', ${r.totalTunggakan})"
              title="Kirim Pesan WhatsApp Pengingat">
              <i class="ri-whatsapp-line"></i> Ingatkan WA
            </button>`
          : `<span style="color: var(--text-muted); font-size: 0.8rem;">-</span>`;

        const rowBg = r.status === "menunggak" ? "background: #fef2f2;" : "";

        return `
          <tr style="${rowBg}">
            <td style="text-align: center; color: var(--text-muted); font-size: 0.85rem;">${idx + 1}</td>
            <td><strong>${r.blokNo}</strong></td>
            <td>${r.pemilik}</td>
            <td><span class="badge badge-secondary" style="font-size: 0.7rem;">${r.kelompokIPL}</span></td>
            <td>${statusBadge}</td>
            <td><span style="font-size: 0.82rem; ${r.status === 'menunggak' ? 'color: var(--danger); font-weight: 600;' : 'color: var(--success);'}">${r.status === 'lunas' ? '✓ Lunas' : bulanStr}</span></td>
            <td style="text-align: right;">${nominalDisplay}</td>
            <td style="text-align: center;">${waAction}</td>
          </tr>
        `;
      }).join("");
    }
  }
}

function updateMonitoringNavBadge(count) {
  const badge = document.getElementById("nav-tunggakan-badge");
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }
}

/* =============================================
   WARGA: TAGIHAN SAYA & TUNGGAKAN ALERT
   ============================================= */

// Cek dan tampilkan pop-up notifikasi tunggakan setelah warga login
function checkWargaTunggakanAlert(user) {
  if (!appState || !user || !user.blokNo || user.blokNo === "-") return;

  // Popup tunggakan hanya muncul jika tanggal > 25 (akhir bulan)
  if (new Date().getDate() <= 25) return;

  const blok = normalizeBlok(user.blokNo);
  const unpaidBills = (appState.tagihan || []).filter(t =>
    normalizeBlok(t.blokNo) === blok && t.status !== "Lunas" && t.status !== "Menunggu Verifikasi"
  );

  if (unpaidBills.length === 0) return; // Lunas semua, jangan tampilkan

  const totalNominal = unpaidBills.reduce((s, t) => s + (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0), 0);

  // Update popup content
  const greetingEl = document.getElementById("tna-greeting");
  if (greetingEl) greetingEl.textContent = `Halo, ${user.name}!`;

  const bulanCountEl = document.getElementById("tna-bulan-count");
  if (bulanCountEl) bulanCountEl.textContent = `${unpaidBills.length} Bulan`;

  const totalNominalEl = document.getElementById("tna-total-nominal");
  if (totalNominalEl) totalNominalEl.textContent = formatRp(totalNominal);

  const monthsListEl = document.getElementById("tna-months-list");
  if (monthsListEl) {
    monthsListEl.innerHTML = unpaidBills
      .map(t => `<span class="tna-month-chip">${t.bulan || ""} ${t.tahun || ""}</span>`)
      .join("");
  }

  openModal("modal-tunggakan-alert");
}

// Render halaman Tagihan Saya untuk pemilik rumah
function renderTagihanSaya() {
  if (currentUser) {
    sanitizeCurrentUser(currentUser);
    localStorage.setItem("damour_ipl_user", JSON.stringify(currentUser));
  }

  if (!currentUser || !currentUser.blokNo || currentUser.blokNo === "-") {
    // Jika tidak terhubung ke rumah, redirect ke dashboard
    showView("dashboard");
    return;
  }

  updateNavbarProfile();

  const blok = normalizeBlok(currentUser.blokNo);
  const allBills = (appState && appState.tagihan || []).filter(t =>
    normalizeBlok(t.blokNo) === blok
  );

  const unpaidBills = allBills.filter(t => t.status !== "Lunas").sort((a, b) => {
    const keyA = bulanToKey(a.tahun || "2000", a.bulan || "Januari");
    const keyB = bulanToKey(b.tahun || "2000", b.bulan || "Januari");
    return keyA.localeCompare(keyB);
  });

  const paidBills = allBills.filter(t => t.status === "Lunas").sort((a, b) => {
    const keyA = bulanToKey(a.tahun || "2000", a.bulan || "Januari");
    const keyB = bulanToKey(b.tahun || "2000", b.bulan || "Januari");
    return keyB.localeCompare(keyA); // newest first
  });

  const totalTunggakan = unpaidBills.reduce((s, t) =>
    s + Math.max(0, (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0)), 0);

  // Update hero stats
  const elTotal = document.getElementById("ts-total-tunggakan");
  const elBulan = document.getElementById("ts-jumlah-bulan");
  if (elTotal) elTotal.textContent = formatRp(totalTunggakan);
  if (elBulan) elBulan.textContent = `${unpaidBills.length} Bulan`;

  // Update nav badge
  const navTsBadge = document.getElementById("nav-ts-badge");
  if (navTsBadge) {
    if (unpaidBills.length > 0) {
      navTsBadge.textContent = unpaidBills.length;
      navTsBadge.style.display = "inline-block";
    } else {
      navTsBadge.style.display = "none";
    }
  }

  // Status Alert
  const alertEl = document.getElementById("ts-status-alert");
  const alertMsg = document.getElementById("ts-status-msg");
  const tunggakanSection = document.getElementById("ts-tunggakan-section");
  const tsBadgeTunggak = document.getElementById("ts-badge-tunggak");

  const pendingVerif = unpaidBills.filter(t => t.status === "Menunggu Verifikasi");
  const trulyUnpaid = unpaidBills.filter(t => t.status !== "Menunggu Verifikasi");

  if (unpaidBills.length === 0) {
    if (alertEl) { alertEl.style.display = "flex"; alertEl.className = "ts-alert ts-alert-success"; }
    if (alertMsg) alertMsg.textContent = `Selamat! Semua tagihan Blok ${currentUser.blokNo} sudah lunas. Terima kasih atas ketepatan pembayaran Anda! 🎉`;
    if (tunggakanSection) tunggakanSection.style.display = "none";
  } else if (trulyUnpaid.length === 0 && pendingVerif.length > 0) {
    if (alertEl) { alertEl.style.display = "flex"; alertEl.className = "ts-alert ts-alert-info"; }
    if (alertMsg) alertMsg.textContent = `⏳ Ada ${pendingVerif.length} pembayaran Anda yang sedang menunggu verifikasi oleh Pengurus.`;
    if (tunggakanSection) tunggakanSection.style.display = "block";
    if (tsBadgeTunggak) tsBadgeTunggak.textContent = `${pendingVerif.length} Menunggu Verifikasi`;
  } else {
    if (alertEl) { alertEl.style.display = "flex"; alertEl.className = "ts-alert ts-alert-danger"; }
    if (alertMsg) alertMsg.textContent = `⚠ Anda memiliki ${unpaidBills.length} tagihan belum lunas. Silakan segera selesaikan.`;
    if (tunggakanSection) tunggakanSection.style.display = "block";
    if (tsBadgeTunggak) tsBadgeTunggak.textContent = `${unpaidBills.length} Tagihan`;
  }

  // Render unpaid list
  const unpaidList = document.getElementById("ts-unpaid-list");
  if (unpaidList) {
    if (unpaidBills.length === 0) {
      unpaidList.innerHTML = `<div class="ts-empty"><i class="ri-checkbox-circle-line"></i>Tidak ada tagihan menunggak</div>`;
    } else {
      unpaidList.innerHTML = unpaidBills.map(t => {
        const sisa = Math.max(0, (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0));
        let statusBadge = `<span class="badge badge-warning">${t.status}</span>`;
        if (t.status === "Menunggu Verifikasi") {
          statusBadge = `<span class="badge badge-info"><i class="ri-time-line"></i> Menunggu Verifikasi</span>`;
        } else if (t.status === "Menunggak") {
          statusBadge = `<span class="badge badge-danger"><i class="ri-error-warning-line"></i> Menunggak</span>`;
        }
        return `
          <div class="ts-bill-item">
            <div class="ts-bill-meta">
              <div class="ts-bill-period"><i class="ri-calendar-line" style="color: var(--danger);"></i> ${t.bulan || ""} ${t.tahun || ""}</div>
              <div class="ts-bill-type">${t.kelompokIPL || "IPL"} &bull; ${statusBadge}</div>
            </div>
            <div class="ts-bill-right">
              <div class="ts-bill-amount">${formatRp(sisa)}</div>
              <div class="ts-bill-date">Jatuh Tempo: ${formatTableDate(t.tglBayar) !== "-" ? formatTableDate(t.tglBayar) : "Segera"}</div>
            </div>
          </div>`;
      }).join("");
    }
  }

  // Rapel box
  const rapelBox = document.getElementById("ts-rapel-box");
  const rapelMonths = document.getElementById("ts-rapel-months");
  const rapelAmount = document.getElementById("ts-rapel-amount");
  const rapelBtn = document.querySelector(".ts-rapel-btn");
  if (rapelBox) {
    if (unpaidBills.length > 0) {
      rapelBox.style.display = "flex";
      if (rapelMonths) rapelMonths.textContent = `${unpaidBills.length} bulan tagihan`;
      if (rapelAmount) rapelAmount.textContent = formatRp(totalTunggakan);
      if (rapelBtn) {
        rapelBtn.innerHTML = unpaidBills.length > 1
          ? `<i class="ri-bank-card-line"></i> Bayar Sekarang (Rapel ${unpaidBills.length} Bulan)`
          : `<i class="ri-bank-card-line"></i> Bayar Tagihan Sekarang`;
      }
    } else {
      rapelBox.style.display = "none";
    }
  }

  // Render paid list (history)
  const paidList = document.getElementById("ts-paid-list");
  const tsBadgeLunas = document.getElementById("ts-badge-lunas");
  if (tsBadgeLunas) tsBadgeLunas.textContent = `${paidBills.length} Lunas`;

  if (paidList) {
    if (paidBills.length === 0) {
      paidList.innerHTML = `<div class="ts-empty"><i class="ri-history-line"></i>Belum ada riwayat pembayaran</div>`;
    } else {
      paidList.innerHTML = paidBills.map(t => `
        <div class="ts-bill-item paid">
          <div class="ts-bill-meta">
            <div class="ts-bill-period"><i class="ri-checkbox-circle-line" style="color: var(--success);"></i> ${t.bulan || ""} ${t.tahun || ""}</div>
            <div class="ts-bill-type">${t.kelompokIPL || "IPL"} &bull; ${t.metode || "-"}</div>
          </div>
          <div class="ts-bill-right">
            <div class="ts-bill-amount">${formatRp(t.nominal)}</div>
            <div class="ts-bill-date">Tgl Bayar: ${formatTableDate(t.tglBayar)}</div>
          </div>
        </div>`).join("");
    }
  }

  if (typeof updateNotificationUI === "function") {
    updateNotificationUI();
  }
}

// Buka form pembayaran rapel
function openRapelPayment() {
  if (!currentUser || !appState) return;
  sanitizeCurrentUser(currentUser);

  const blok = normalizeBlok(currentUser.blokNo);
  const unpaidBills = (appState.tagihan || []).filter(t =>
    normalizeBlok(t.blokNo) === blok && t.status !== "Lunas"
  ).sort((a, b) => {
    const keyA = bulanToKey(a.tahun || "2000", a.bulan || "Januari");
    const keyB = bulanToKey(b.tahun || "2000", b.bulan || "Januari");
    return keyA.localeCompare(keyB);
  });

  if (unpaidBills.length === 0) return;

  const totalRapel = unpaidBills.reduce((s, t) =>
    s + Math.max(0, (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0)), 0);

  // Fill rapel summary detail
  const detailEl = document.getElementById("rapel-summary-detail");
  if (detailEl) {
    detailEl.innerHTML = unpaidBills.map((t, i) => {
      const sisa = Math.max(0, (parseFloat(t.nominal) || 0) - (parseFloat(t.jumlahDibayar) || 0));
      return `<div>${i + 1}. ${t.bulan || ""} ${t.tahun || ""} — <strong>${formatRp(sisa)}</strong></div>`;
    }).join("");
  }

  const totalEl = document.getElementById("rapel-total-display");
  if (totalEl) totalEl.textContent = formatRp(totalRapel);

  // Set today's date as default
  const tglEl = document.getElementById("rapel-tgl-bayar");
  if (tglEl) tglEl.value = new Date().toISOString().slice(0, 10);

  openModal("modal-rapel-payment");
}

// Submit pembayaran rapel: tandai semua sebagai "Menunggu Verifikasi"
function submitRapelPayment() {
  if (!currentUser || !appState) return;
  sanitizeCurrentUser(currentUser);

  const tglBayar = document.getElementById("rapel-tgl-bayar")?.value;
  const metode = document.getElementById("rapel-metode")?.value || "Transfer";
  const bukti = document.getElementById("rapel-bukti")?.value?.trim() || "-";

  if (!tglBayar) {
    alert("Harap isi tanggal pembayaran terlebih dahulu.");
    return;
  }

  const blok = normalizeBlok(currentUser.blokNo);
  const unpaidBills = (appState.tagihan || []).filter(t =>
    normalizeBlok(t.blokNo) === blok && t.status !== "Lunas"
  );

  if (unpaidBills.length === 0) {
    alert("Tidak ada tagihan yang perlu dibayar.");
    closeModal("modal-rapel-payment");
    return;
  }

  // Mark all unpaid as "Menunggu Verifikasi"
  unpaidBills.forEach(t => {
    t.status = "Menunggu Verifikasi";
    t.tglBayar = tglBayar;
    t.metode = metode;
    t.buktiTransfer = bukti;
    t.jumlahDibayar = parseFloat(t.nominal) || 0;
  });

  saveState();
  closeModal("modal-rapel-payment");

  const totalBulan = unpaidBills.length;
  const totalNom = unpaidBills.reduce((s, t) => s + (parseFloat(t.nominal) || 0), 0);
  addAuditLog("Pembayaran Rapel", `Warga ${currentUser.name} (${currentUser.blokNo}) mengajukan pembayaran rapel ${totalBulan} bulan (${formatRp(totalNom)}) via ${metode}`);

  renderTagihanSaya();
  updateAdminNotifications();

  alert(`✅ Berhasil!\n\nBukti pembayaran rapel ${totalBulan} bulan (${formatRp(totalNom)}) telah dikirim.\nAdmin akan segera memverifikasi pembayaran Anda.`);
}

// ============================================================
// FCM PUSH NOTIFICATION — Subscribe & Token Management
// ============================================================

// ================================================================
// FCM PUSH NOTIFICATION CLIENT (Firebase Web Push)
// ================================================================

/**
 * Cek status notifikasi dan perbarui UI (tombol navbar, menu dropdown, banner warga)
 */
function updateNotificationUI() {
  const notifBanner = document.getElementById("warga-notif-banner");
  const btnQuickNotif = document.getElementById("btn-quick-notif");
  const quickNotifText = document.getElementById("quick-notif-text");
  const dropdownNotifLabel = document.getElementById("dropdown-notif-label");

  const hasNotif = "Notification" in window;

  // Jika tidak login, sembunyikan semua kontrol notifikasi
  if (!currentUser) {
    if (notifBanner) notifBanner.style.display = "none";
    if (btnQuickNotif) btnQuickNotif.style.display = "none";
    return;
  }

  const perm = hasNotif ? Notification.permission : "unsupported";

  if (perm === "granted") {
    // Notifikasi sudah aktif
    if (notifBanner) notifBanner.style.display = "none";
    if (btnQuickNotif) {
      btnQuickNotif.style.display = "inline-flex";
      btnQuickNotif.style.borderColor = "#86efac";
      btnQuickNotif.style.background = "#f0fdf4";
      btnQuickNotif.style.color = "#15803d";
      btnQuickNotif.title = "Notifikasi Pengingat Aktif (Klik untuk Tes Notifikasi)";
      btnQuickNotif.innerHTML = '<i class="ri-checkbox-circle-fill" style="color: #22c55e;"></i> <span id="quick-notif-text">Notif Aktif</span>';
    }
    if (dropdownNotifLabel) dropdownNotifLabel.innerHTML = 'Notifikasi Aktif ✅';
  } else {
    // Belum aktif (default, denied, atau unsupported)
    if (notifBanner) {
      const isWarga = currentUser && currentUser.role === "warga";
      const isTagihanView = document.getElementById("view-tagihan-saya")?.classList.contains("active");
      notifBanner.style.display = (isWarga || isTagihanView) ? "block" : "none";
    }
    if (btnQuickNotif) {
      btnQuickNotif.style.display = "inline-flex";
      btnQuickNotif.style.borderColor = "#93c5fd";
      btnQuickNotif.style.background = "#eff6ff";
      btnQuickNotif.style.color = "#1d4ed8";
      btnQuickNotif.title = "Klik untuk Mengaktifkan Notifikasi Pengingat";
      btnQuickNotif.innerHTML = '<i class="ri-notification-3-line"></i> <span id="quick-notif-text">Aktifkan Notif</span>';
    }
    if (dropdownNotifLabel) dropdownNotifLabel.innerHTML = 'Aktifkan Notifikasi 🔔';
  }
}

/**
 * Pemicu interaksi pengguna (User Gesture) untuk meminta izin notifikasi FCM.
 * Memenuhi syarat ketat iOS Safari (harus direct tap/click) & PWA Standalone.
 */
window.requestNotificationPermissionWithFeedback = async function() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;

  // 1. Cek jika iPhone tapi dibuka di Safari biasa (bukan dari Layar Utama)
  if (isIOS && !isStandalone) {
    if (typeof openModal === "function") {
      openModal("modal-pwa-ios-instructions");
    } else {
      alert("📱 Khusus Pengguna iPhone (iOS):\n\nUntuk mengaktifkan notifikasi di iPhone, Anda wajib memasang aplikasi ini ke Layar Utama terlebih dahulu:\n\n1. Ketuk ikon Bagikan (Share ⬆️) di bilah bawah Safari.\n2. Pilih 'Tambahkan ke Layar Utama' (Add to Home Screen ➕).\n3. Buka aplikasi D'AMOUR dari Layar Utama, lalu ketuk tombol ini lagi.");
    }
    return;
  }

  // 2. Cek dukungan Web Push Notification
  if (!("Notification" in window)) {
    alert("Browser pada perangkat ini belum mendukung Web Push Notification.\n\nPastikan iOS Anda minimal versi 16.4+ dan aplikasi dibuka dari Layar Utama (Home Screen).");
    return;
  }

  // 3. Jika sudah diizinkan sebelumnya
  if (Notification.permission === "granted") {
    const wantTest = confirm("✅ Notifikasi sudah aktif di perangkat ini!\n\nApakah Anda ingin mengirim notifikasi tes sekarang untuk memeriksa di HP Anda?");
    if (wantTest) {
      triggerLocalTestNotification();
    }
    if (currentUser) {
      await setupFCMSubscription(currentUser);
    }
    updateNotificationUI();
    return;
  }

  // 4. Jika izin sebelumnya ditolak/diblokir di pengaturan browser
  if (Notification.permission === "denied") {
    alert("⚠️ Izin notifikasi sebelumnya dinonaktifkan.\n\nSilakan buka Pengaturan HP Anda:\nPengaturan > Safari / D'AMOUR > Notifikasi > Izinkan Notifikasi.");
    return;
  }

  // 5. Minta izin langsung (Direct User Gesture) - Dialog native Apple / Android akan muncul!
  try {
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      if (window.showIPLToast) {
        window.showIPLToast("🎉 Notifikasi diizinkan! Menyimpan token ke server...");
      }
      if (currentUser) {
        await setupFCMSubscription(currentUser);
      }
      updateNotificationUI();
      triggerLocalTestNotification();
      alert("🎉 Sukses! Notifikasi pengingat IPL berhasil diaktifkan di HP Anda.\n\nPengingat otomatis akan muncul setiap tanggal 25 & 30. 🏡");
    } else {
      alert("Izin notifikasi tidak diberikan.");
      updateNotificationUI();
    }
  } catch (err) {
    console.error("[FCM] Error requesting permission:", err);
    alert("Gagal memproses izin notifikasi: " + (err.message || err));
  }
};

/**
 * Trigger local notification untuk tes langsung di perangkat
 */
async function triggerLocalTestNotification() {
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        reg.showNotification("📢 D'AMOUR IPL — Notifikasi Aktif", {
          body: "Sistem pengingat IPL di HP Anda siap menerima notifikasi! 🏡🎉",
          icon: "icons/icon-192.png",
          badge: "icons/favicon-32x32.png",
          vibrate: [200, 100, 200],
          data: { url: "./" }
        });
        return;
      }
    }
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("📢 D'AMOUR IPL — Notifikasi Aktif", {
        body: "Sistem pengingat IPL di HP Anda siap menerima notifikasi! 🏡🎉",
        icon: "icons/icon-192.png",
        badge: "icons/favicon-32x32.png"
      });
    }
  } catch (e) {
    console.warn("[FCM] Local test notif error:", e);
  }
}

/**
 * Minta izin notifikasi dan daftarkan FCM token ke Google Sheet.
 * Dipanggil saat warga login dan setelah Service Worker aktif.
 */
async function setupFCMSubscription(user) {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) {
    return;
  }

  // Hanya ambil token jika izin sudah diberikan (hindari popup otomatis tanpa user gesture)
  if (Notification.permission !== 'granted') {
    updateNotificationUI();
    return;
  }

  // Tunggu Firebase siap (lazy-loaded di index.html)
  if (!window.__FCM_MESSAGING__) {
    console.info('[FCM] Firebase belum siap — skip subscription.');
    return;
  }

  try {
    // Import getToken dari modul Firebase
    const { getToken } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js');

    const sw = await navigator.serviceWorker.ready;
    const token = await getToken(window.__FCM_MESSAGING__, {
      vapidKey: window.__FCM_VAPID_KEY__,
      serviceWorkerRegistration: sw
    });

    if (!token) {
      console.warn('[FCM] Token tidak berhasil didapat.');
      return;
    }

    console.log('[FCM] Token didapat, menyimpan ke GAS...');
    await saveFCMTokenToGAS(token, user);
    updateNotificationUI();

  } catch (err) {
    console.warn('[FCM] Setup subscription error:', err);
  }
}

/**
 * Simpan FCM token ke Google Sheet (sheet "PushTokens") via GAS.
 */
async function saveFCMTokenToGAS(token, user) {
  const gasUrl = window.__GAS_URL_FOR_FCM__ || DEFAULT_GOOGLE_SHEET_URL;
  if (!gasUrl || gasUrl.includes('EXAMPLE')) {
    console.warn('[FCM] GAS URL belum dikonfigurasi.');
    return;
  }

  try {
    const payload = {
      pushToken: {
        token: token,
        username: user ? user.username : 'unknown',
        blokNo: user ? (user.blokNo || '-') : '-',
        name: user ? (user.name || '') : '',
        platform: navigator.userAgent.substring(0, 100),
        updatedAt: new Date().toISOString()
      }
    };

    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (data.status === 'success') {
      console.log('[FCM] Token berhasil disimpan ke Google Sheet ✅');
    } else {
      console.warn('[FCM] GAS response:', data);
    }
  } catch (err) {
    console.warn('[FCM] Gagal simpan token ke GAS:', err);
  }
}

/**
 * Dipanggil setelah login sukses — cek status FCM.
 */
document.addEventListener('DOMContentLoaded', () => {
  window.initFCMAfterLogin = async (user) => {
    if (!user) return;
    setTimeout(() => {
      setupFCMSubscription(user);
      updateNotificationUI();
    }, 1500);
  };
  setTimeout(() => updateNotificationUI(), 1000);
});

/**
 * Test: Admin bisa kirim notif test ke diri sendiri.
 * Dari console browser ketik: testIPLNotif()
 */
window.testIPLNotif = async function() {
  if (!currentUser || currentUser.role !== 'admin') {
    alert('Hanya admin yang bisa test notifikasi.');
    return;
  }
  if (Notification.permission !== 'granted') {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { alert('Izin notifikasi ditolak.'); return; }
  }
  triggerLocalTestNotification();
  console.log('[FCM] Test notifikasi dikirim.');
};

// ============================================================
// Toast helper (digunakan juga oleh foreground FCM handler di index.html)
// ============================================================
window.showIPLToast = function(message) {
  let toast = document.getElementById('ipl-fcm-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'ipl-fcm-toast';
    toast.style.cssText = [
      'position:fixed', 'bottom:80px', 'left:50%',
      'transform:translateX(-50%) translateY(20px)',
      'background:#1e293b', 'color:#f8fafc',
      'padding:12px 20px', 'border-radius:12px',
      'font-size:14px', 'max-width:320px',
      'text-align:center', 'z-index:99999',
      'box-shadow:0 8px 32px rgba(0,0,0,0.3)',
      'opacity:0', 'transition:opacity 0.3s ease, transform 0.3s ease'
    ].join(';');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateX(-50%) translateY(0)';
  });
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(20px)';
  }, 4500);
};

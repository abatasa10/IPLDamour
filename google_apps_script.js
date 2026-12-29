/**
 * GOOGLE APPS SCRIPT DATABASE ENDPOINT FOR D'AMOUR SISTEM IPL
 * 
 * SINKRONISASI 100% REAL-TIME DENGAN PEMBERSIH DUPLIKAT OTOMATIS
 * 
 * CARA PENGGUNAAN:
 * 1. Buka Google Spreadsheet Anda (https://docs.google.com/spreadsheets/d/1c1y4wD7hhBDfmJdtmINf2dka7bduuz0i_l1TNYtll_4/edit)
 * 2. Klik menu Ekstensi -> Apps Script
 * 3. Hapus semua kode lama di editor Apps Script, lalu paste (tempel) SELURUH KODE DI BAWAH INI.
 * 4. Klik "Simpan" (Ctrl+S / Cmd+S).
 * 5. Klik "Terapkan" (Deploy) -> "Kelola Penerapan" (Manage Deployments).
 * 6. Klik ikon Pensil (Edit) pada penerapan aktif -> pilih "Versi Baru" (New Version) -> Klik "Terapkan" (Deploy).
 *    (Atau klik "Terapkan Baru" -> Web app -> Akses: "Siapa Saja / Anyone").
 */

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var result = {};
  
  // Tangani aksi khusus jika dipanggil dengan parameter URL (mis. ?action=testPush)
  if (e && e.parameter && e.parameter.action) {
    if (e.parameter.action === "testPush") {
      var testRes = testSendPushNotification();
      return ContentService.createTextOutput(JSON.stringify(testRes))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "getTokens") {
      var tokens = getAllPushTokens(ss);
      return ContentService.createTextOutput(JSON.stringify({ status: "success", count: tokens.length, tokens: tokens }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  try {
    var rumahSheet = ss.getSheetByName("Rumah") || createRumahSheet(ss);
    var tagihanSheet = ss.getSheetByName("Tagihan") || createTagihanSheet(ss);
    var pengeluaranSheet = ss.getSheetByName("Pengeluaran") || createPengeluaranSheet(ss);
    var pemasukanLainSheet = ss.getSheetByName("PemasukanLain") || createPemasukanLainSheet(ss);
    var komponenSheet = ss.getSheetByName("Komponen") || createKomponenSheet(ss);
    var eventSheet = ss.getSheetByName("Event") || createEventSheet(ss);
    var usersSheet = ss.getSheetByName("Users") || createUsersSheet(ss);
    var auditSheet = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
    var ringkasanSheet = ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss);
    var targetSheet = ss.getSheetByName("TargetIPL") || createTargetIPLSheet(ss);
    
    result = {
      status: "success",
      rumah: getSheetData(rumahSheet, "blokNo"),
      tagihan: getSheetData(tagihanSheet, "id"),
      pengeluaran: getSheetData(pengeluaranSheet, "id"),
      pemasukanLain: getSheetData(pemasukanLainSheet, "id"),
      komponenIPL: getSheetData(komponenSheet, "id"),
      masterEvent: getSheetData(eventSheet, "id"),
      users: getSheetData(usersSheet, "username"),
      auditLog: getRecentAuditLogs(auditSheet, 100),
      ringkasanKas: getRingkasanKasData(ringkasanSheet),
      targetIPL: getSheetData(targetSheet, "id")
    };
  } catch (err) {
    result = { status: "error", message: err.toString() };
  }
  
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var result = {};
  try {
    var raw = "";
    if (e && e.postData && e.postData.contents) {
      raw = e.postData.contents;
    } else if (e && e.parameter && e.parameter.data) {
      raw = e.parameter.data;
    }

    var contents = typeof raw === "string" ? JSON.parse(raw) : (raw || {});
    // forceReplace = sinkronisasi penuh ADMIn (mis. "Simpan & Sinkronkan Sekarang").
    // Semua sync otomatis (unggah warga / perangkat lama) TIDAK punya flag ini,
    // sehingga server hanya melakukan UPSERT:
    //   - tidak pernah menghapus baris yang tidak dikirim
    //   - status tagihan TIDAK bisa mundur (Lunas/Verifikasi tidak bisa jadi Belum Bayar)
    // KECUALI jika adminAction / forceReplace dikirim oleh aksi eksplisit admin.
    var forceReplace = contents.forceReplace === true;
    var adminAction = contents.adminAction === true || forceReplace;
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // FCM: Simpan token warga jika ada di payload
    if (contents.pushToken && typeof contents.pushToken === "object" && contents.pushToken.token) {
      savePushToken(ss, contents.pushToken);
    }

    // FAST-PATH: Verifikasi / update tagihan spesifik tanpa menulis ulang 9 sheet
    if (contents.action === "verifyTagihan" && contents.tagihan) {
      var tagihanSheet = ss.getSheetByName("Tagihan") || createTagihanSheet(ss);
      var tagihanHeaders = ["id", "periode", "bulan", "tahun", "rumahId", "blokNo", "pemilik", "kelompokIPL", "nominal", "jumlahDibayar", "potonganDeposit", "status", "tglBayar", "metode", "buktiTransfer", "rincianItems", "catatanKhusus"];
      var itemsToUpsert = [contents.tagihan];
      if (contents.extraTagihan && Array.isArray(contents.extraTagihan)) {
        contents.extraTagihan.forEach(function (item) {
          if (item && item.id) itemsToUpsert.push(item);
        });
      }
      upsertRowsInPlace(tagihanSheet, itemsToUpsert, "id", tagihanHeaders);

      if (contents.auditLogEntry && contents.auditLogEntry.id) {
        var auditSheet = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
        appendRowWithHeaders(auditSheet, contents.auditLogEntry, ["id", "timestamp", "actor", "action", "detail"]);
      }

      var kasComputedFast = computeRingkasanKas(ss);
      updateRingkasanKasSheet(ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss), kasComputedFast);

      result = {
        status: "success",
        action: "verifyTagihan",
        message: "Verifikasi tagihan berhasil disimpan secara instan!",
        ringkasanKas: kasComputedFast
      };
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // FAST-PATH #2: Upload bukti bayar warga (simpan gambar ke folder Google Drive + update 1 baris Tagihan + 1 AuditLog)
    if (contents.action === "uploadBukti" && contents.tagihan) {
      var tagihanSheetUpload = ss.getSheetByName("Tagihan") || createTagihanSheet(ss);
      var tagihanHeadersUpload = ["id", "periode", "bulan", "tahun", "rumahId", "blokNo", "pemilik", "kelompokIPL", "nominal", "jumlahDibayar", "potonganDeposit", "status", "tglBayar", "metode", "buktiTransfer", "rincianItems", "catatanKhusus"];
      var itemUpload = contents.tagihan;

      // Jika buktiTransfer berupa base64 data URL, simpan sebagai file di folder Google Drive
      if (itemUpload.buktiTransfer && String(itemUpload.buktiTransfer).indexOf("data:image/") === 0) {
        try {
          var driveUrl = saveBuktiToDriveFolder(ss, itemUpload);
          if (driveUrl) {
            itemUpload.buktiTransfer = driveUrl;
          }
        } catch (driveErr) {
          // Jika Drive gagal/belum diotorisasi dan base64 terlalu panjang untuk 1 sel Sheet, potong aman
          if (String(itemUpload.buktiTransfer).length > 45000) {
            itemUpload.buktiTransfer = "bukti: foto (ukuran terlalu besar)";
          }
        }
      }

      // Gunakan update/upsert in-place dengan proteksi status-forward-only (tidak bisa mundur dari Lunas)
      upsertTagihanUploadInPlace(tagihanSheetUpload, itemUpload, tagihanHeadersUpload);

      if (contents.auditLogEntry && contents.auditLogEntry.id) {
        var auditSheetUpload = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
        appendRowWithHeaders(auditSheetUpload, contents.auditLogEntry, ["id", "timestamp", "actor", "action", "detail"]);
      }

      var kasComputedUpload = computeRingkasanKas(ss);
      updateRingkasanKasSheet(ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss), kasComputedUpload);

      result = {
        status: "success",
        action: "uploadBukti",
        buktiUrl: itemUpload.buktiTransfer || "",
        message: "Bukti pembayaran berhasil disimpan!",
        ringkasanKas: kasComputedUpload
      };
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // FAST-PATH #3: Tambah / Edit / Hapus 1 baris Pengeluaran atau PemasukanLain tanpa menulis ulang 9 sheet
    if (contents.action === "kasAction" && (contents.sheetName === "Pengeluaran" || contents.sheetName === "PemasukanLain")) {
      var kasSheet = contents.sheetName === "Pengeluaran"
        ? (ss.getSheetByName("Pengeluaran") || createPengeluaranSheet(ss))
        : (ss.getSheetByName("PemasukanLain") || createPemasukanLainSheet(ss));
      var kasHeaders = ["id", "tanggal", "kategori", "penerima", "keterangan", "nominal"];

      if (contents.op === "delete" && contents.id) {
        deleteRowByKeyInPlace(kasSheet, "id", contents.id);
      } else if (contents.item && contents.item.id) {
        upsertRowsInPlace(kasSheet, [contents.item], "id", kasHeaders);
      }

      if (contents.auditLogEntry && contents.auditLogEntry.id) {
        var auditSheetKas = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
        appendRowWithHeaders(auditSheetKas, contents.auditLogEntry, ["id", "timestamp", "actor", "action", "detail"]);
      }

      var kasComputedKas = computeRingkasanKas(ss);
      updateRingkasanKasSheet(ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss), kasComputedKas);

      result = {
        status: "success",
        action: "kasAction",
        sheetName: contents.sheetName,
        op: contents.op || "upsert",
        message: "Data kas berhasil disinkronkan secara instan!",
        ringkasanKas: kasComputedKas
      };
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // FAST-PATH #4: Reset 1 tagihan kembali ke Menunggu Pembayaran (hapus buktiTransfer) tanpa full sync 9 sheet
    if (contents.action === "resetTagihan" && contents.tagihan) {
      var tagihanSheetReset = ss.getSheetByName("Tagihan") || createTagihanSheet(ss);
      var tagihanHeadersReset = ["id", "periode", "bulan", "tahun", "rumahId", "blokNo", "pemilik", "kelompokIPL", "nominal", "jumlahDibayar", "potonganDeposit", "status", "tglBayar", "metode", "buktiTransfer", "rincianItems", "catatanKhusus"];
      var resetItem = contents.tagihan;
      resetItem._clearBukti = true;
      // Pindahkan file foto bukti lama di Google Drive ke Sampah (Trash) agar folder tetap bersih
      trashOldDriveProofIfAny(tagihanSheetReset, resetItem.id);
      var resetList = [resetItem];
      if (contents.extraTagihan && Array.isArray(contents.extraTagihan)) {
        contents.extraTagihan.forEach(function (item) {
          if (item && item.id) resetList.push(item);
        });
      }
      upsertRowsInPlace(tagihanSheetReset, resetList, "id", tagihanHeadersReset);

      if (contents.auditLogEntry && contents.auditLogEntry.id) {
        var auditSheetReset = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
        appendRowWithHeaders(auditSheetReset, contents.auditLogEntry, ["id", "timestamp", "actor", "action", "detail"]);
      }

      var kasComputedReset = computeRingkasanKas(ss);
      updateRingkasanKasSheet(ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss), kasComputedReset);

      result = {
        status: "success",
        action: "resetTagihan",
        message: "Tagihan berhasil direset secara instan!",
        ringkasanKas: kasComputedReset
      };
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // FAST-PATH #5: Catat 1 baris AuditLog (mis. saat Login) tanpa menulis ulang 9 sheet
    if (contents.action === "appendAuditLog" && contents.auditLogEntry && contents.auditLogEntry.id) {
      var auditSheetFast = ss.getSheetByName("AuditLog") || createAuditLogSheet(ss);
      appendRowWithHeaders(auditSheetFast, contents.auditLogEntry, ["id", "timestamp", "actor", "action", "detail"]);
      result = {
        status: "success",
        action: "appendAuditLog",
        message: "AuditLog berhasil dicatat!"
      };
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    function sheetOpts() {
      return { replaceAllowed: forceReplace, statusForwardOnly: !adminAction };
    }

    if (contents.rumah && Array.isArray(contents.rumah) && contents.rumah.length > 0) {
      updateSheetData(ss.getSheetByName("Rumah") || createRumahSheet(ss), contents.rumah, "blokNo", ["id", "blokNo", "pemilik", "noHp", "status", "kelompokIPL"], sheetOpts());
    }
    if (contents.tagihan && Array.isArray(contents.tagihan) && contents.tagihan.length > 0) {
      updateSheetData(ss.getSheetByName("Tagihan") || createTagihanSheet(ss), contents.tagihan, "id", ["id", "periode", "bulan", "tahun", "rumahId", "blokNo", "pemilik", "kelompokIPL", "nominal", "jumlahDibayar", "potonganDeposit", "status", "tglBayar", "metode", "buktiTransfer", "rincianItems", "catatanKhusus"], sheetOpts());
    }
    if (contents.pengeluaran && Array.isArray(contents.pengeluaran)) {
      if (contents.pengeluaran.length > 0 || (contents.allowEmptyPengeluaran === true && forceReplace)) {
        updateSheetData(ss.getSheetByName("Pengeluaran") || createPengeluaranSheet(ss), contents.pengeluaran, "id", ["id", "tanggal", "kategori", "penerima", "keterangan", "nominal"], sheetOpts());
      }
    }
    if (contents.pemasukanLain && Array.isArray(contents.pemasukanLain)) {
      if (contents.pemasukanLain.length > 0 || (contents.allowEmptyPemasukanLain === true && forceReplace)) {
        updateSheetData(ss.getSheetByName("PemasukanLain") || createPemasukanLainSheet(ss), contents.pemasukanLain, "id", ["id", "tanggal", "kategori", "penerima", "keterangan", "nominal"], sheetOpts());
      }
    }
    if (contents.komponenIPL && Array.isArray(contents.komponenIPL) && contents.komponenIPL.length > 0) {
      updateSheetData(ss.getSheetByName("Komponen") || createKomponenSheet(ss), contents.komponenIPL, "id", ["id", "nama", "nominalTotal", "isAutoKas", "dibayarOleh", "aktif"], sheetOpts());
    }
    if (contents.masterEvent && Array.isArray(contents.masterEvent) && contents.masterEvent.length > 0) {
      updateSheetData(ss.getSheetByName("Event") || createEventSheet(ss), contents.masterEvent, "id", ["id", "nama", "nominal", "dibayarOleh", "aktif"], sheetOpts());
    }
    if (contents.users && Array.isArray(contents.users) && contents.users.length > 0) {
      updateSheetData(ss.getSheetByName("Users") || createUsersSheet(ss), contents.users, "username", ["username", "password", "name", "blokNo", "role", "avatar", "mustChangePassword"], sheetOpts());
    }
    if (contents.auditLog && Array.isArray(contents.auditLog) && contents.auditLog.length > 0) {
      // Log aktivitas TIDAK PERNAH dihapus oleh sinkronisasi (hanya di-upsert/ditambah)
      updateSheetData(ss.getSheetByName("AuditLog") || createAuditLogSheet(ss), contents.auditLog, "id", ["id", "timestamp", "actor", "action", "detail"], { replaceAllowed: false, statusForwardOnly: false });
    }
    if (contents.targetIPL && Array.isArray(contents.targetIPL) && contents.targetIPL.length > 0) {
      updateSheetData(ss.getSheetByName("TargetIPL") || createTargetIPLSheet(ss), contents.targetIPL, "id", ["id", "kelompok", "target", "keterangan"], sheetOpts());
    }

    // KAS DIHITUNG OLEH SERVER dari data di sheet (sumber utama),
    // BUKAN dari angka yang dikirim klien — mencegah perangkat lama menimpa angka kas.
    var kasComputed = computeRingkasanKas(ss);
    updateRingkasanKasSheet(ss.getSheetByName("RingkasanKas") || createRingkasanKasSheet(ss), kasComputed);

    result = {
      status: "success",
      message: "Data Google Spreadsheet berhasil disinkronkan secara real-time!",
      ringkasanKas: kasComputed
    };
  } catch (err) {
    result = { status: "error", message: err.toString() };
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeBlokGS(b) {
  if (!b) return "";
  return String(b).trim().toUpperCase().replace(/^([A-Z]+)0+(\d+)$/, "$1$2");
}

function getSheetData(sheet, keyField) {
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  var headers = data[0];
  var rows = [];
  var seenKeys = {};

  for (var i = 1; i < data.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var headerName = headers[j];
      var val = data[i][j];
      
      // Auto-parse JSON string values
      if (typeof val === "string" && (val.startsWith("{") || val.startsWith("["))) {
        try {
          val = JSON.parse(val);
        } catch (e) {}
      }
      obj[headerName] = val;
    }
    
    var rawKey = keyField ? obj[keyField] : (obj.id || obj.username || obj.blokNo);
    var key = keyField === "blokNo" ? normalizeBlokGS(rawKey) : String(rawKey).trim().toLowerCase();

    if (keyField === "blokNo" && obj.blokNo) {
      obj.blokNo = normalizeBlokGS(obj.blokNo);
    }

    if (key && !seenKeys[key]) {
      seenKeys[key] = true;
      rows.push(obj);
    }
  }
  return rows;
}

function statusRankTagihan(s) {
  var table = { "Menunggu Pembayaran": 1, "Menunggak": 2, "Menunggu Verifikasi": 3, "Lunas": 4 };
  var v = table[String(s || "").trim()];
  return v === undefined ? 0 : v;
}

function keyOfRow(row, keyField) {
  if (!row) return "";
  var rawKey = keyField ? row[keyField] : (row.id || row.username || row.blokNo);
  if (rawKey === undefined || rawKey === null) return "";
  if (keyField === "blokNo") return normalizeBlokGS(rawKey);
  return String(rawKey).trim().toLowerCase();
}

function mergeRows(base, overlay) {
  var out = {};
  if (base && typeof base === "object") { for (var k in base) { if (base.hasOwnProperty(k)) out[k] = base[k]; } }
  if (overlay && typeof overlay === "object") { for (var k2 in overlay) { if (overlay.hasOwnProperty(k2) && k2 !== "_clearBukti") out[k2] = overlay[k2]; } }
  // Pertahankan URL Drive buktiTransfer jika overlay hanya berisi placeholder terpotong atau kosong,
  // KECUALI jika memang aksi eksplisit resetTagihan (_clearBukti: true).
  var isExplicitClear = !!(overlay && overlay._clearBukti === true);
  if (!isExplicitClear && base && typeof base.buktiTransfer === "string" && base.buktiTransfer.indexOf("http") === 0) {
    var incBukti = overlay ? String(overlay.buktiTransfer || "") : "";
    if (!incBukti || incBukti === "-" || incBukti.indexOf("ukuran terlalu besar") !== -1) {
      out.buktiTransfer = base.buktiTransfer;
    }
  }
  return out;
}

// Ambil maksimal N AuditLog terbaru (urut terbaru di atas) agar payload doGet tetap ringan
function getRecentAuditLogs(sheet, limit) {
  var all = getSheetData(sheet, "id");
  if (!all || all.length === 0) return [];
  all.sort(function (a, b) {
    var numA = parseInt(String(a.id || "").replace(/\D/g, ""), 10) || 0;
    var numB = parseInt(String(b.id || "").replace(/\D/g, ""), 10) || 0;
    return numB - numA;
  });
  return all.slice(0, limit || 100);
}

function isPaidishStatus(s) {
  s = String(s || "").trim();
  return s === "Lunas" || s === "Menunggu Verifikasi";
}

function isPrepaidMethod(m) {
  m = String(m || "").trim();
  return m === "Sudah Bayar Sblm Sistem" || m === "Saldo Lebih Bayar";
}

// PROTEKSI KAS #2: baris tagihan yang SUDAH Lunas/Menunggu Verifikasi tahan-banting
// terhadap auto-sync/perangkat lama. Kiriman biasa tidak boleh:
//   - mengubah Metode normal jadi "Sudah Bayar Sblm Sistem"/"Saldo Lebih Bayar" (kas turun)
//   - mengosongkan jumlahDibayar yang sudah terisi
//   - menimpa tglBayar jadi penanda prepaid ("Sudah Lunas..."/"Lebih Bayar Bulan Lalu")
//   - me-nol-kan nominal yang sudah ada
// Hanya sinkronisasi admin penuh (forceReplace) yang diperbolehkan mengubah hal ini.
function protectCashFields(merged, existingRow, incoming) {
  var exMet = String(existingRow.metode || "");
  var inMet = String(incoming.metode || "");
  if (isPrepaidMethod(inMet) && !isPrepaidMethod(exMet)) {
    merged.metode = existingRow.metode;
  }
  if (existingRow.jumlahDibayar !== undefined && existingRow.jumlahDibayar !== null &&
      existingRow.jumlahDibayar !== "" && money(existingRow.jumlahDibayar) > 0) {
    var incVal = incoming.jumlahDibayar;
    if (incVal === undefined || incVal === null || incVal === "" ||
        money(incVal) < money(existingRow.jumlahDibayar)) {
      // pembayaran yang sudah tercatat TIDAK boleh menyusut/terhapus oleh auto-sync
      merged.jumlahDibayar = existingRow.jumlahDibayar;
    }
  }
  var exTgl = String(existingRow.tglBayar || "");
  var inTgl = String(incoming.tglBayar || "");
  if ((inTgl.indexOf("Sudah Lunas") !== -1 || inTgl.indexOf("Lebih Bayar Bulan Lalu") !== -1) &&
      exTgl.indexOf("Sudah Lunas") === -1 && exTgl.indexOf("Lebih Bayar Bulan Lalu") === -1) {
    merged.tglBayar = existingRow.tglBayar;
  }
  if (existingRow.nominal !== undefined && existingRow.nominal !== null &&
      money(existingRow.nominal) > 0 && money(incoming.nominal) < money(existingRow.nominal)) {
    merged.nominal = existingRow.nominal;
  }
}

function updateSheetData(sheet, dataArray, keyField, defaultHeaders, opts) {
  if (!sheet) return;
  opts = opts || {};
  var replaceAllowed = opts.replaceAllowed === true;
  var statusForwardOnly = opts.statusForwardOnly === true;
  var isTagihan = keyField === "id" && sheet.getName() === "Tagihan";
  var useStatusGuard = statusForwardOnly && isTagihan;

  if (!dataArray || !Array.isArray(dataArray)) dataArray = [];

  // Dedupe payload masuk berdasarkan kunci unik
  var cleanArray = [];
  var seenKeys = {};
  dataArray.forEach(function (item) {
    if (!item) return;
    if (keyField === "blokNo" && item.blokNo) item.blokNo = normalizeBlokGS(item.blokNo);
    var key = keyOfRow(item, keyField);
    if (key && !seenKeys[key]) { seenKeys[key] = true; cleanArray.push(item); }
  });

  var existing = getSheetData(sheet, keyField);

  // Gabungkan: mulai dari semua baris yang ADA di sheet, lalu timpa dengan payload masuk.
  // Baris yang TIDAK dikirim tetap dipertahankan (TIDAK dihapus otomatis).
  var finalByKey = {};
  var order = [];
  var seenOrder = {};

  existing.forEach(function (row) {
    var key = keyOfRow(row, keyField);
    if (key && !seenOrder[key]) { seenOrder[key] = true; order.push(key); }
    if (key) finalByKey[key] = row;
  });

  var incomingKeys = {};
  var blockedKeys = {};

  cleanArray.forEach(function (item) {
    var key = keyOfRow(item, keyField);
    if (!key) return;
    incomingKeys[key] = true;
    var cur = finalByKey[key];
    // PROTEKSI KAS #1: status tagihan TIDAK BOLEH MUNDUR.
    // Kiriman lama/otomatis tidak bisa mengubah Lunas/Verifikasi kembali jadi Belum Bayar.
    if (cur && useStatusGuard && statusRankTagihan(item.status) < statusRankTagihan(cur.status)) {
      blockedKeys[key] = true;
      return; // pertahankan baris existing apa adanya
    }
    var merged = cur ? mergeRows(cur, item) : mergeRows(null, item);
    // PROTEKSI KAS #2: baris yang sudah Lunas/Verifikasi tahan-banting utk auto-sync
    if (useStatusGuard && cur && isPaidishStatus(cur.status)) {
      protectCashFields(merged, cur, item);
    }
    finalByKey[key] = merged;
    if (!seenOrder[key]) { seenOrder[key] = true; order.push(key); }
  });

  var finalRows = [];
  if (replaceAllowed) {
    // Sinkronisasi admin penuh: baris yang TIDAK dikirim & tidak diblokir = dihapus
    order.forEach(function (key) {
      if (incomingKeys[key] || blockedKeys[key]) finalRows.push(finalByKey[key]);
    });
  } else {
    order.forEach(function (key) { finalRows.push(finalByKey[key]); });
  }

  // Tulis ulang sheet dengan kolom union
  var headerMap = {};
  var headers = [];
  function addHeader(h) {
    if (!headerMap[h]) { headerMap[h] = true; headers.push(h); }
  }
  if (defaultHeaders && Array.isArray(defaultHeaders)) {
    defaultHeaders.forEach(addHeader);
  }
  finalRows.forEach(function (row) {
    for (var k in row) { if (row.hasOwnProperty(k)) addHeader(k); }
  });

  sheet.clear();
  if (finalRows.length === 0) {
    if (headers.length > 0) sheet.appendRow(headers);
    return;
  }

  sheet.appendRow(headers);

  var rowsToAppend = finalRows.map(function (row) {
    return headers.map(function (key) {
      var val = row[key];
      if (val === undefined || val === null) return "";
      if (typeof val === "object") return JSON.stringify(val);
      return val;
    });
  });

  sheet.getRange(2, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
}

// Fast-path: update 1..N baris spesifik di tempat tanpa clear() & tulis ulang seluruh sheet
function upsertRowsInPlace(sheet, items, keyField, defaultHeaders) {
  if (!sheet || !items || !items.length) return;

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var headers = [];

  if (lastRow === 0 || lastCol === 0) {
    headers = (defaultHeaders || []).slice();
    if (headers.length > 0) sheet.appendRow(headers);
    lastRow = 1;
    lastCol = headers.length;
  } else {
    headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || "").trim();
    });
  }

  var keyColIdx = headers.indexOf(keyField);
  if (keyColIdx === -1) {
    // Fallback jika struktur header tidak standar
    updateSheetData(sheet, items, keyField, defaultHeaders, { replaceAllowed: false, statusForwardOnly: false });
    return;
  }

  var rowIndexByKey = {};
  var dupRowsByKey = {};
  if (lastRow > 1) {
    var keyValues = sheet.getRange(2, keyColIdx + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keyValues.length; i++) {
      var k = String(keyValues[i][0] || "").trim().toLowerCase();
      if (!k) continue;
      if (!rowIndexByKey[k]) {
        rowIndexByKey[k] = i + 2; // 1-based row number (pertahankan baris pertama)
      } else {
        if (!dupRowsByKey[k]) dupRowsByKey[k] = [];
        dupRowsByKey[k].push(i + 2);
      }
    }
  }

  var rowsToAppend = [];
  var rowsToDelete = [];
  items.forEach(function (item) {
    if (!item) return;
    var key = keyOfRow(item, keyField);
    if (!key) return;

    var existingRowNum = rowIndexByKey[key];
    var merged = item;

    if (existingRowNum) {
      var existingVals = sheet.getRange(existingRowNum, 1, 1, headers.length).getValues()[0];
      var existingObj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) existingObj[headers[c]] = existingVals[c];
      }
      merged = mergeRows(existingObj, item);
      var updatedRow = headers.map(function (h) {
        var val = merged[h];
        if (val === undefined || val === null) return "";
        if (typeof val === "object") return JSON.stringify(val);
        return val;
      });
      sheet.getRange(existingRowNum, 1, 1, headers.length).setValues([updatedRow]);
      if (dupRowsByKey[key]) {
        dupRowsByKey[key].forEach(function (rNum) { rowsToDelete.push(rNum); });
      }
    } else {
      var newRow = headers.map(function (h) {
        var val = merged[h];
        if (val === undefined || val === null) return "";
        if (typeof val === "object") return JSON.stringify(val);
        return val;
      });
      rowsToAppend.push(newRow);
    }
  });

  if (rowsToAppend.length > 0) {
    sheet.getRange(lastRow + 1, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
  }

  // Bersihkan baris duplikat (hapus dari bawah ke atas agar nomor baris tidak bergeser)
  if (rowsToDelete.length > 0) {
    rowsToDelete.sort(function (a, b) { return b - a; });
    rowsToDelete.forEach(function (rNum) { sheet.deleteRow(rNum); });
  }
}

// Fast-path: hapus 1 baris (beserta duplikatnya jika ada) berdasarkan key tanpa clear() seluruh sheet
function deleteRowByKeyInPlace(sheet, keyField, targetKey) {
  if (!sheet || !targetKey) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || "").trim();
  });
  var keyColIdx = headers.indexOf(keyField);
  if (keyColIdx === -1) return;

  var needle = String(targetKey).trim().toLowerCase();
  var keyValues = sheet.getRange(2, keyColIdx + 1, lastRow - 1, 1).getValues();
  var rowsToDelete = [];
  for (var i = 0; i < keyValues.length; i++) {
    if (String(keyValues[i][0] || "").trim().toLowerCase() === needle) {
      rowsToDelete.push(i + 2);
    }
  }
  if (rowsToDelete.length > 0) {
    rowsToDelete.sort(function (a, b) { return b - a; });
    rowsToDelete.forEach(function (rNum) { sheet.deleteRow(rNum); });
  }
}

function appendRowWithHeaders(sheet, rowObj, defaultHeaders) {
  if (!sheet || !rowObj) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var headers = [];
  if (lastRow === 0 || lastCol === 0) {
    headers = (defaultHeaders || []).slice();
    if (headers.length > 0) sheet.appendRow(headers);
  } else {
    headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || "").trim();
    });
  }
  var rowVals = headers.map(function (h) {
    var val = rowObj[h];
    if (val === undefined || val === null) return "";
    if (typeof val === "object") return JSON.stringify(val);
    return val;
  });
  sheet.appendRow(rowVals);
}

// Jalankan fungsi ini 1x dari editor Apps Script untuk mengaktifkan izin Drive & membuat folder bukti
function testDriveFolderPermission() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folderName = "IPL_DAMOUR_BUKTI_TRANSFER";
  var folder = null;
  try {
    var ssFile = DriveApp.getFileById(ss.getId());
    var parents = ssFile.getParents();
    if (parents.hasNext()) {
      var parentFolder = parents.next();
      var subFolders = parentFolder.getFoldersByName(folderName);
      folder = subFolders.hasNext() ? subFolders.next() : parentFolder.createFolder(folderName);
    }
  } catch (e) {}
  if (!folder) {
    var rootFolders = DriveApp.getFoldersByName(folderName);
    folder = rootFolders.hasNext() ? rootFolders.next() : DriveApp.createFolder(folderName);
  }
  Logger.log("Folder siap: " + folder.getName() + " | URL: " + folder.getUrl());
  return folder.getUrl();
}

// Simpan gambar bukti transfer (Base64 data URL) ke 1 folder khusus di Google Drive
function saveBuktiToDriveFolder(ss, tagihan) {
  var dataUrl = String(tagihan.buktiTransfer || "");
  var match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return "";

  var mimeType = match[1];
  var base64Data = match[2];
  var ext = mimeType.indexOf("png") !== -1 ? "png" : "jpg";
  var safeBlok = String(tagihan.blokNo || "unit").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  var safeBulan = String(tagihan.bulan || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  var safeTahun = String(tagihan.tahun || "").trim().replace(/[^0-9]/g, "");
  var periodeLabel = safeBulan ? (safeBulan + (safeTahun ? " " + safeTahun : "")) : String(tagihan.periode || tagihan.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, "");
  var fileName = "bukti " + safeBlok + " periode " + periodeLabel + "." + ext;

  var folderName = "IPL_DAMOUR_BUKTI_TRANSFER";
  var folder = null;

  // Cari di folder induk spreadsheet dulu jika ada, supaya rapi dalam 1 tempat
  try {
    var ssFile = DriveApp.getFileById(ss.getId());
    var parents = ssFile.getParents();
    if (parents.hasNext()) {
      var parentFolder = parents.next();
      var subFolders = parentFolder.getFoldersByName(folderName);
      folder = subFolders.hasNext() ? subFolders.next() : parentFolder.createFolder(folderName);
    }
  } catch (e) {}

  if (!folder) {
    var rootFolders = DriveApp.getFoldersByName(folderName);
    folder = rootFolders.hasNext() ? rootFolders.next() : DriveApp.createFolder(folderName);
  }

  var blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  // Endpoint thumbnail resmi Google Drive yang stabil untuk <img src> dan link preview
  return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
}

// Hapus/pindahkan ke Trash file foto bukti transfer lama di Google Drive saat tagihan di-reset
function trashOldDriveProofIfAny(sheet, tagihanId) {
  if (!sheet || !tagihanId) return;
  try {
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) return;

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || "").trim();
    });
    var idIdx = headers.indexOf("id");
    var buktiIdx = headers.indexOf("buktiTransfer");
    if (idIdx === -1 || buktiIdx === -1) return;

    var needle = String(tagihanId).trim().toLowerCase();
    var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][idIdx] || "").trim().toLowerCase() === needle) {
        var url = String(data[i][buktiIdx] || "");
        if (url.indexOf("drive.google.com") !== -1) {
          var m = url.match(/[?&]id=([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/);
          if (m && m[1]) {
            try {
              DriveApp.getFileById(m[1]).setTrashed(true);
            } catch (e) {}
          }
        }
        break;
      }
    }
  } catch (err) {}
}

// Utilitas 1x jalan dari editor Apps Script:
// Memindahkan semua foto Base64 lama di sheet Tagihan ke folder Google Drive & menggantinya dengan link Drive.
function migrateOldBase64ToDrive() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Tagihan");
  if (!sheet) {
    Logger.log("Sheet Tagihan tidak ditemukan.");
    return;
  }

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    Logger.log("Sheet Tagihan kosong.");
    return;
  }

  var data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = data[0].map(function (h) { return String(h || "").trim(); });
  var colIdx = {
    id: headers.indexOf("id"),
    blokNo: headers.indexOf("blokNo"),
    bulan: headers.indexOf("bulan"),
    tahun: headers.indexOf("tahun"),
    periode: headers.indexOf("periode"),
    buktiTransfer: headers.indexOf("buktiTransfer")
  };

  if (colIdx.buktiTransfer === -1) {
    Logger.log("Kolom buktiTransfer tidak ditemukan.");
    return;
  }

  var migrated = 0;
  var skipped = 0;
  var failed = 0;

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var bukti = String(row[colIdx.buktiTransfer] || "");
    if (bukti.indexOf("data:image/") !== 0) {
      skipped++;
      continue;
    }

    var tagihanObj = {
      id: colIdx.id !== -1 ? row[colIdx.id] : "",
      blokNo: colIdx.blokNo !== -1 ? row[colIdx.blokNo] : "",
      bulan: colIdx.bulan !== -1 ? row[colIdx.bulan] : "",
      tahun: colIdx.tahun !== -1 ? row[colIdx.tahun] : "",
      periode: colIdx.periode !== -1 ? row[colIdx.periode] : "",
      buktiTransfer: bukti
    };

    try {
      var driveUrl = saveBuktiToDriveFolder(ss, tagihanObj);
      if (driveUrl) {
        sheet.getRange(i + 1, colIdx.buktiTransfer + 1).setValue(driveUrl);
        migrated++;
      } else {
        failed++;
      }
    } catch (err) {
      failed++;
      Logger.log("Gagal migrasi baris " + (i + 1) + " (" + tagihanObj.id + "): " + err);
    }
  }

  var summary = "Migrasi selesai — Dipindah ke Drive: " + migrated + ", Dilewati (bukan Base64): " + skipped + ", Gagal: " + failed;
  Logger.log(summary);
  return summary;
}

// Update 1 baris tagihan saat warga upload bukti bayar (tetap hormati status-forward-only)
function upsertTagihanUploadInPlace(sheet, item, defaultHeaders) {
  if (!sheet || !item || !item.id) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    upsertRowsInPlace(sheet, [item], "id", defaultHeaders);
    return;
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || "").trim();
  });
  var keyColIdx = headers.indexOf("id");
  if (keyColIdx === -1) {
    upsertRowsInPlace(sheet, [item], "id", defaultHeaders);
    return;
  }

  var key = keyOfRow(item, "id");
  var keyValues = sheet.getRange(2, keyColIdx + 1, lastRow - 1, 1).getValues();
  var existingRowNum = 0;
  for (var i = 0; i < keyValues.length; i++) {
    if (String(keyValues[i][0] || "").trim().toLowerCase() === key) {
      existingRowNum = i + 2;
      break;
    }
  }

  if (existingRowNum > 0) {
    var existingVals = sheet.getRange(existingRowNum, 1, 1, headers.length).getValues()[0];
    var existingObj = {};
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) existingObj[headers[c]] = existingVals[c];
    }
    // PROTEKSI KAS: jika di Sheet sudah Lunas, jangan mundur ke Menunggu Verifikasi
    if (statusRankTagihan(item.status) < statusRankTagihan(existingObj.status)) {
      return;
    }
    var merged = mergeRows(existingObj, item);
    if (isPaidishStatus(existingObj.status)) {
      protectCashFields(merged, existingObj, item);
    }
    var updatedRow = headers.map(function (h) {
      var val = merged[h];
      if (val === undefined || val === null) return "";
      if (typeof val === "object") return JSON.stringify(val);
      return val;
    });
    sheet.getRange(existingRowNum, 1, 1, headers.length).setValues([updatedRow]);
  } else {
    upsertRowsInPlace(sheet, [item], "id", defaultHeaders);
  }
}

function createRumahSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Rumah");
  if (existing) return existing;
  var sheet = ss.insertSheet("Rumah");
  sheet.appendRow(["id", "blokNo", "pemilik", "noHp", "status", "kelompokIPL"]);
  return sheet;
}

function createTagihanSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Tagihan");
  if (existing) return existing;
  var sheet = ss.insertSheet("Tagihan");
  sheet.appendRow(["id", "periode", "bulan", "tahun", "rumahId", "blokNo", "pemilik", "kelompokIPL", "nominal", "jumlahDibayar", "potonganDeposit", "status", "tglBayar", "metode", "buktiTransfer", "rincianItems", "catatanKhusus"]);
  return sheet;
}

function createPengeluaranSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Pengeluaran");
  if (existing) return existing;
  var sheet = ss.insertSheet("Pengeluaran");
  sheet.appendRow(["id", "tanggal", "kategori", "penerima", "keterangan", "nominal"]);
  return sheet;
}

function createPemasukanLainSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("PemasukanLain");
  if (existing) return existing;
  var sheet = ss.insertSheet("PemasukanLain");
  sheet.appendRow(["id", "tanggal", "kategori", "penerima", "keterangan", "nominal"]);
  return sheet;
}

function createKomponenSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Komponen");
  if (existing) return existing;
  var sheet = ss.insertSheet("Komponen");
  sheet.appendRow(["id", "nama", "nominalTotal", "isAutoKas", "dibayarOleh", "aktif"]);
  return sheet;
}

function createEventSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Event");
  if (existing) return existing;
  var sheet = ss.insertSheet("Event");
  sheet.appendRow(["id", "nama", "nominal", "dibayarOleh", "aktif"]);
  return sheet;
}

function createUsersSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("Users");
  if (existing) return existing;
  var sheet = ss.insertSheet("Users");
  sheet.appendRow(["username", "password", "name", "blokNo", "role", "avatar", "mustChangePassword"]);
  return sheet;
}

function createAuditLogSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("AuditLog");
  if (existing) return existing;
  var sheet = ss.insertSheet("AuditLog");
  sheet.appendRow(["id", "timestamp", "actor", "action", "detail"]);
  return sheet;
}

function createRingkasanKasSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("RingkasanKas");
  if (existing) return existing;
  var sheet = ss.insertSheet("RingkasanKas");
  sheet.appendRow(["kasSaatIni", "masuk", "keluar", "selisih", "lastUpdated"]);
  return sheet;
}

function updateRingkasanKasSheet(sheet, kasData) {
  if (!kasData || typeof kasData !== "object") return;
  sheet.clear();
  sheet.appendRow(["kasSaatIni", "masuk", "keluar", "selisih", "lastUpdated"]);
  sheet.appendRow([
    kasData.kasSaatIni || 0,
    kasData.masuk || 0,
    kasData.keluar || 0,
    kasData.selisih || 0,
    new Date().toLocaleString("id-ID")
  ]);
}

function getRingkasanKasData(sheet) {
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return null;
  var row = data[1];
  return {
    kasSaatIni: Number(row[0]) || 0,
    masuk: Number(row[1]) || 0,
    keluar: Number(row[2]) || 0,
    selisih: Number(row[3]) || 0
  };
}

function money(v) {
  if (v === undefined || v === null || v === "") return 0;
  var n = typeof v === "number" ? v : parseFloat(String(v));
  return isNaN(n) ? 0 : n;
}

// Menghitung kas PERSIS sama dengan rumus di aplikasi (getCalculatedKasBalance):
//   masuk = (tagihan Lunas non-prepay, non-saldo-lebih) + pemasukanLain
//   keluar = pengeluaran
//   kas = masuk - keluar
function computeRingkasanKas(ss) {
  var tagihan = getSheetData(ss.getSheetByName("Tagihan") || createTagihanSheet(ss), "id");
  var pemasukanLain = getSheetData(ss.getSheetByName("PemasukanLain") || createPemasukanLainSheet(ss), "id");
  var pengeluaran = getSheetData(ss.getSheetByName("Pengeluaran") || createPengeluaranSheet(ss), "id");

  var masukIPL = 0;
  tagihan.forEach(function (t) {
    if (!t) return;
    var isPaidStatus = t.status === "Lunas";
    var isPartialUnderpaid = t.status === "Menunggak" && money(t.jumlahDibayar) > 0;
    if (!isPaidStatus && !isPartialUnderpaid) return;
    var metode = String(t.metode || "");
    if (metode === "Sudah Bayar Sblm Sistem" || metode === "Saldo Lebih Bayar") return;
    var tglStr = (t.tglBayar === undefined || t.tglBayar === null) ? "" : String(t.tglBayar);
    if (tglStr.indexOf("Sudah Lunas") !== -1 || tglStr.indexOf("Lebih Bayar Bulan Lalu") !== -1) return;
    if (t.jumlahDibayar !== undefined && t.jumlahDibayar !== null && t.jumlahDibayar !== "") {
      masukIPL += money(t.jumlahDibayar);
    } else if (isPaidStatus) {
      masukIPL += money(t.nominal);
    }
  });

  var masukLain = 0;
  pemasukanLain.forEach(function (p) { if (p) masukLain += money(p.nominal); });

  var keluar = 0;
  pengeluaran.forEach(function (p) { if (p) keluar += money(p.nominal); });

  var masuk = masukIPL + masukLain;
  var saldo = masuk - keluar;
  return { kasSaatIni: saldo, masuk: masuk, keluar: keluar, selisih: saldo };
}

function createTargetIPLSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("TargetIPL");
  if (existing) return existing;
  var sheet = ss.insertSheet("TargetIPL");
  sheet.appendRow(["id", "kelompok", "target", "keterangan"]);
  return sheet;
}

/**
 * Inisialisasi semua sheet yang dibutuhkan jika belum ada.
 * Anda dapat memilih fungsi ini di editor Google Apps Script lalu klik "Jalankan / Run".
 */
function setupInitialSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  createRumahSheet(ss);
  createTagihanSheet(ss);
  createPengeluaranSheet(ss);
  createPemasukanLainSheet(ss);
  createKomponenSheet(ss);
  createEventSheet(ss);
  createUsersSheet(ss);
  createAuditLogSheet(ss);
  createRingkasanKasSheet(ss);
  createTargetIPLSheet(ss);
  createPushTokensSheet(ss);
  Logger.log("✅ Semua sheet berhasil diperiksa dan dibuat jika belum ada.");
}

// ================================================================
// FCM PUSH NOTIFICATION — Reminder IPL Tanggal 25 & 30
// ================================================================

/**
 * Sheet untuk menyimpan FCM token dari semua warga yang install PWA.
 */
function createPushTokensSheet(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var existing = ss.getSheetByName("PushTokens");
  if (existing) return existing;
  var sheet = ss.insertSheet("PushTokens");
  sheet.appendRow(["token", "username", "blokNo", "name", "platform", "updatedAt"]);
  return sheet;
}

/**
 * Simpan/update FCM token yang dikirim dari app warga.
 * Dipanggil dari doPost() saat payload mengandung 'pushToken'.
 */
function savePushToken(ss, tokenData) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("PushTokens") || createPushTokensSheet(ss);
  var data  = sheet.getDataRange().getValues();
  var headers = data.length > 0 ? data[0] : ["token", "username", "blokNo", "name", "platform", "updatedAt"];
  var tokenIdx    = headers.indexOf("token");
  var usernameIdx = headers.indexOf("username");
  var blokNoIdx   = headers.indexOf("blokNo");
  var nameIdx     = headers.indexOf("name");
  var platformIdx = headers.indexOf("platform");
  var updatedIdx  = headers.indexOf("updatedAt");

  // Cari baris existing dengan token yang sama
  var found = false;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][tokenIdx] || "").trim() === String(tokenData.token || "").trim()) {
      // Update baris existing
      if (usernameIdx >= 0) sheet.getRange(i + 1, usernameIdx + 1).setValue(tokenData.username || "");
      if (blokNoIdx  >= 0) sheet.getRange(i + 1, blokNoIdx  + 1).setValue(tokenData.blokNo   || "");
      if (nameIdx    >= 0) sheet.getRange(i + 1, nameIdx    + 1).setValue(tokenData.name      || "");
      if (platformIdx>= 0) sheet.getRange(i + 1, platformIdx+ 1).setValue(tokenData.platform  || "");
      if (updatedIdx >= 0) sheet.getRange(i + 1, updatedIdx + 1).setValue(tokenData.updatedAt || new Date().toISOString());
      found = true;
      break;
    }
  }

  if (!found) {
    sheet.appendRow([
      tokenData.token    || "",
      tokenData.username || "",
      tokenData.blokNo   || "",
      tokenData.name     || "",
      tokenData.platform || "",
      tokenData.updatedAt|| new Date().toISOString()
    ]);
  }
}

/**
 * Ambil semua FCM token dari sheet PushTokens.
 */
function getAllPushTokens(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("PushTokens");
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  var headers   = data[0];
  var tokenIdx  = headers.indexOf("token");
  if (tokenIdx < 0) return [];
  var tokens = [];
  for (var i = 1; i < data.length; i++) {
    var t = String(data[i][tokenIdx] || "").trim();
    if (t) tokens.push(t);
  }
  return tokens;
}

/**
 * Kirim push notification ke SEMUA warga yang subscribe FCM.
 *
 * Cara setup (1x):
 *  1. Buat Firebase project di console.firebase.google.com
 *  2. Project Settings → Service Accounts → Generate new private key → download JSON
 *  3. Isi FCM_PROJECT_ID dan FCM_SERVICE_ACCOUNT_KEY di bawah ini
 *  4. Jalankan createIPLReminderTrigger() SATU KALI dari editor GAS
 *     untuk mendaftarkan cron harian otomatis.
 *
 * @param {string} title   - Judul notifikasi
 * @param {string} body    - Isi pesan notifikasi
 */
function sendIPLReminderNotification(title, body) {
  var FCM_PROJECT_ID = "ipl-damour";

  // Service Account JSON key — ambil dari PropertiesService jika ada,
  // atau gunakan default credentials yang sudah terpasang
  var serviceAccountJson = PropertiesService.getScriptProperties().getProperty("FCM_SERVICE_ACCOUNT");
  var serviceAccount = null;

  if (serviceAccountJson) {
    try { serviceAccount = JSON.parse(serviceAccountJson); } catch (e) {}
  }

  if (!serviceAccount) {
    serviceAccount = {
      "client_email": "firebase-adminsdk-fbsvc@ipl-damour.iam.gserviceaccount.com",
      "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDCZbikvTsOo/2G\nMdrR0Z6AkEP3mSuyPQk8Yv7TM87oAag9I9xLRbTwhlbPhc5w8xsHvkZHrtnxNBcU\n1tIjQp1jaNAQ547OxVOoBZOYy4VOSDLM2LzyKavyxkUr1sGGogWJSOfrRk8QCZ1N\nFF+Vaos/etxKS220EH6Gm1GaHuZpHsuRadcI9nkwoifLTGRRv9ous1GxR4Lp1LJV\nibsTe4wt0KcpptBqTluf0BJQ/2+YjHd15RAoK/tCpq2PGOCa5SWeYIA0B9Abk5PT\nV3ZHinJyB0WR1jIoObFUlhOPuzLEbMKCsFXvaOmz8WOD+qKs+r7rj9mz+hUc+Agi\nlZsjdzUxAgMBAAECggEAFovXs3ujCtqoP9UubOFkAcM5rtDcCYsctB1DMtmyaKQw\nkA7FsRE/oBnknaMGQ4FepDJEUnIMIvaIqskTjDVgrbPtVdiVbpPiVP14leMc7exf\nv/RvTaLZp4mpYiFBRs0p2TdUdqwr5U9IKDVxtJGr3svwGsnOynCTTCddeoOU86ID\nuBD6bENJmBMM15SeFIrBRp3/fcIL0wl0gGSkZbwiAd1qn2HhScDS+PXJ7zSCMqZh\nMVS5nlqA+UrPcY4VGFC5R+WdOJ7iVw2MGP2PFJeAVvvgN/337od3kAUKFvlTnAKn\nViYG/04FWOfsgkAa9Yz35I7X8LFqydhUKRQggL20QQKBgQD2SAlU9XGvukad/T73\nzEOiPOOc0mUHbyV8AeNAOzgBPoYNOpvmoaGD3sDBPYxZ681am0ZtLZbHzF2aiR0q\nnqMfJczE6orxy6v639rX9/PIdgyASuQMsG6HpFLXJxtsH0X8jKr3XD+l2eqsOyLU\nZmNGfpA/puReG5MKaoKgEx0MOQKBgQDKEYvNx7+7PL5S61afGmOa0N0BopRtOtoR\nhRZfAzisPn3yUPdseUnEIEfVvab4vQ/QlDtRESTm0FGarFf4ua3ZDLzrAN7gvTuo\nOT/KU0YSEnhsTLLl9v0bW7TETl+hSGwTGCj2y9f5SX9GjW2Sm1UbN1JesHQRw3yz\nk3z8LgRguQKBgE0pMqtInw7UiM11C6Zte/83noSCsp6Kpy7cFIwKQbi6ExvP8gpn\nN4huYOvqUa/Wnic2IPGR5/y/PdBuBxJUU30txaMobNHm4wId4p3plJqIyc/kJuEG\n4gpjZIT+Pqw4fB/tHp+TammXBdxiRr5POelbO+yFaGVHtGD+D+EBPAeZAoGBAKjI\n2zQ6A0cMyBVPCn2/dy+cAt8YxE4w+HHl7vfSIwaM9Hrxcpqi/SDbreU1k0D1+z3I\nc3uVjHNX0rIV/y19O1+vqiXKBmFG74vmtgf0YvU5hGlB77TzCBxQD8BhjrOTYOLa\nLW1oe7B42d0+ySXKpd4j6aO6VFl6JrGBIscqUPHRAoGBAKDGbjo1dZjw6ClLXX08\nx6Ti0XMU+aC6zyMY+W9m56YF17aoVYAXnJmjLit6OSeg0Mwff4TLg14P5PJsxXNU\n4sNvobLM9/hrDdYrPD5IFEgWXqp3KuwI4ppfuGIIdbTxd+Vub5E3iet2Pm5lxsXy\n9wc1h4h56IitWf2ybN0T0KiN\n-----END PRIVATE KEY-----\n"
    };
  }

  var accessToken = getFCMAccessToken(serviceAccount);
  if (!accessToken) {
    Logger.log("[FCM] Gagal dapat access token dari service account.");
    return { status: "error", message: "Gagal mendapatkan access token FCM dari service account." };
  }

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var tokens = getAllPushTokens(ss);
  if (tokens.length === 0) {
    Logger.log("[FCM] Tidak ada subscriber — tidak ada notif yang dikirim.");
    return { status: "empty", message: "Belum ada token subscriber di sheet PushTokens.", totalSubscribers: 0 };
  }

  var fcmUrl = "https://fcm.googleapis.com/v1/projects/" + FCM_PROJECT_ID + "/messages:send";
  var sent = 0, failed = 0;

  tokens.forEach(function(token) {
    var payload = {
      message: {
        token: token,
        notification: {
          title: title,
          body:  body
        },
        webpush: {
          notification: {
            title: title,
            body:  body,
            icon:  "https://abatasa10.github.io/IPLDamour/icons/icon-192.png",
            badge: "https://abatasa10.github.io/IPLDamour/icons/favicon-32x32.png",
            requireInteraction: false,
            vibrate: [200, 100, 200]
          },
          fcm_options: {
            link: "https://abatasa10.github.io/IPLDamour/"
          }
        }
      }
    };

    try {
      var response = UrlFetchApp.fetch(fcmUrl, {
        method:  "post",
        headers: {
          "Authorization": "Bearer " + accessToken,
          "Content-Type":  "application/json"
        },
        payload:            JSON.stringify(payload),
        muteHttpExceptions: true
      });

      var code = response.getResponseCode();
      if (code === 200) {
        sent++;
      } else {
        failed++;
        Logger.log("[FCM] Token gagal (" + code + "): " + response.getContentText().substring(0, 200));
      }
    } catch (err) {
      failed++;
      Logger.log("[FCM] Error kirim ke token: " + err.toString());
    }
  });

  Logger.log("[FCM] Selesai. Terkirim: " + sent + ", Gagal: " + failed + " dari " + tokens.length + " subscriber.");
  return {
    status: sent > 0 ? "success" : (failed > 0 ? "partial_failed" : "no_recipient"),
    sent: sent,
    failed: failed,
    totalSubscribers: tokens.length,
    message: "Push notifikasi terkirim ke " + sent + " perangkat (" + failed + " gagal) dari total " + tokens.length + " subscriber."
  };
}

/**
 * FUNGSI TES: Jalankan fungsi ini langsung dari editor Google Apps Script
 * untuk menguji pengiriman push notification ke semua HP yang sudah aktif.
 */
function testSendPushNotification() {
  return sendIPLReminderNotification(
    "🔔 Tes Notifikasi D'AMOUR IPL",
    "Halo! Notifikasi pengingat IPL di HP iPhone Anda berhasil terhubung dan aktif! 🎉🏡"
  );
}

/**
 * Buat OAuth2 access token dari Firebase Service Account JSON.
 * GAS native — tidak perlu library tambahan.
 */
function getFCMAccessToken(serviceAccount) {
  try {
    var now   = Math.floor(Date.now() / 1000);
    var header  = Utilities.base64EncodeWebSafe(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    var claimSet = Utilities.base64EncodeWebSafe(JSON.stringify({
      iss:   serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud:   "https://oauth2.googleapis.com/token",
      iat:   now,
      exp:   now + 3600
    }));

    var signature = Utilities.base64EncodeWebSafe(
      Utilities.computeRsaSha256Signature(
        header + "." + claimSet,
        serviceAccount.private_key
      )
    );

    var jwt = header + "." + claimSet + "." + signature;
    var response = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
      method:  "post",
      payload: {
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion:  jwt
      },
      muteHttpExceptions: true
    });

    var tokenData = JSON.parse(response.getContentText());
    if (!tokenData.access_token) {
      Logger.log("[FCM] OAuth token error: " + response.getContentText());
      return null;
    }
    return tokenData.access_token;
  } catch (e) {
    Logger.log("[FCM] getFCMAccessToken error: " + e.toString());
    return null;
  }
}

/**
 * Fungsi yang dipanggil oleh Time Trigger setiap hari.
 * Hanya mengirim notif jika hari ini tanggal 25 atau 30.
 */
function dailyIPLReminderCheck() {
  var today = new Date();
  var day   = today.getDate();
  var monthNames = ["Januari","Februari","Maret","April","Mei","Juni",
                    "Juli","Agustus","September","Oktober","November","Desember"];
  var bulan = monthNames[today.getMonth()];
  var tahun = today.getFullYear();

  if (day === 25) {
    sendIPLReminderNotification(
      "📢 Reminder IPL D'AMOUR — " + bulan + " " + tahun,
      "Jatuh tempo IPL semakin dekat! Segera lunasi iuran bulan " + bulan + " sebelum tanggal 30. 🏡"
    );
    Logger.log("[FCM] Notif tanggal 25 dikirim untuk bulan " + bulan);
  } else if (day === 30) {
    sendIPLReminderNotification(
      "⚠️ Hari Terakhir Bayar IPL — " + bulan + " " + tahun,
      "Hari ini HARI TERAKHIR pembayaran IPL bulan " + bulan + "! Jangan sampai menunggak ya. 🙏"
    );
    Logger.log("[FCM] Notif tanggal 30 dikirim untuk bulan " + bulan);
  } else {
    Logger.log("[FCM] Hari ini tanggal " + day + " — tidak ada notif.");
  }
}

/**
 * JALANKAN FUNGSI INI SATU KALI dari editor GAS untuk mendaftarkan cron.
 * Setelah itu, dailyIPLReminderCheck() akan berjalan otomatis setiap hari jam 08:00 WIB.
 */
function createIPLReminderTrigger() {
  // Hapus trigger lama jika ada (hindari duplikat)
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === "dailyIPLReminderCheck") {
      ScriptApp.deleteTrigger(t);
    }
  });

  // Buat trigger baru: setiap hari jam 08:00-09:00 (WIB = UTC+7, GAS pakai UTC)
  ScriptApp.newTrigger("dailyIPLReminderCheck")
    .timeBased()
    .everyDays(1)
    .atHour(1)   // jam 01:00 UTC = 08:00 WIB
    .create();

  Logger.log("[FCM] ✅ Trigger berhasil dibuat. Sistem akan mengecek setiap hari jam 08:00 WIB, dan notifikasi HANYA dikirim pada tanggal 25 & 30.");
}

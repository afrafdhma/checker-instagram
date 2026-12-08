// Instagram Friendship Analyzer — Optimized
if (location.origin !== "https://www.instagram.com") {
  alert("Buka instagram.com dulu!");
  location.href = "https://www.instagram.com";
  throw new Error("Redirect");
}

const CFG = {
  USERNAME:    "afrafdhma",    // fallback jika ds_user_id tidak ada di cookie
  PAGE_SIZE:   100,
  MIN_D:       1200,
  MAX_D:       2600,
  BREAK_EVERY: 8,              // mini-break tiap 8 halaman
  BREAK_MIN:   6000,
  BREAK_MAX:   12000,
  SAVE_EVERY:  4,              // tulis ke localStorage tiap 4 halaman (+ saat error/selesai)
  TIMEOUT_MS:  15000,          // batas waktu per request agar tidak hang
  MAX_RETRY:   4,
  RESUME_TTL:  60 * 60 * 1000, // progres tersimpan valid 1 jam
};

const ICO = {
  run:    "▸",
  ok:     "[✓]",
  err:    "[×]",
  warn:   "[!]",
  info:   "[i]",
  in:     "↓",
  out:    "↑",
  resume: "↻",
  wait:   "◷",
  stat:   "≡",
  save:   "◈",
  arrow:  "→",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand  = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const getCookie = (name) => {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : "";
};

const CSRF_TOKEN = getCookie("csrftoken");
const BASE_HEADERS = {
  "X-IG-App-ID":      "936619743392459",
  "X-CSRFToken":      CSRF_TOKEN,
  "X-Requested-With": "XMLHttpRequest",
  "Accept":           "*/*",
};

const pause = async (page) => {
  if (page % CFG.BREAK_EVERY === 0) {
    const ms = rand(CFG.BREAK_MIN, CFG.BREAK_MAX);
    console.log(`  ${ICO.wait} Break ${(ms / 1000).toFixed(0)}s...`);
    return sleep(ms);
  }
  return sleep(rand(CFG.MIN_D, CFG.MAX_D));
};

class FatalError extends Error {}

const ig = async (url) => {
  for (let attempt = 1; attempt <= CFG.MAX_RETRY + 1; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        credentials: "include",
        headers: BASE_HEADERS,
        signal: AbortSignal.timeout(CFG.TIMEOUT_MS),
      });
    } catch (e) {
      if (attempt > CFG.MAX_RETRY) {
        throw new FatalError(`Jaringan/timeout bermasalah: ${e.message}`);
      }
      const ms = 3000 * attempt;
      console.warn(`  ${ICO.warn} Gangguan jaringan — retry ${attempt}/${CFG.MAX_RETRY} dalam ${(ms / 1000).toFixed(0)}s`);
      await sleep(ms);
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      if (attempt > CFG.MAX_RETRY) {
        throw new FatalError("Rate limit/server error terus. Tunggu 30+ menit, lalu jalankan lagi (progres otomatis lanjut).");
      }
      const retryAfter = Number(res.headers.get("retry-after")) * 1000 || 0;
      const ms = Math.max(retryAfter, 30000 * 2 ** (attempt - 1)) + rand(2000, 8000);
      console.warn(`  ${ICO.warn} HTTP ${res.status} — tunggu ${(ms / 1000).toFixed(0)}s (retry ${attempt}/${CFG.MAX_RETRY})`);
      await sleep(ms);
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      throw new FatalError(`HTTP ${res.status} — sesi bermasalah. Login ulang & berhenti dulu beberapa jam.`);
    }

    if (res.status === 400) {
      const b = await res.json().catch(() => ({}));
      if (b?.message === "checkpoint_required") {
        throw new FatalError("CHECKPOINT! Selesaikan verifikasi, lalu tunggu 1-2 jam.");
      }
      throw new FatalError(`HTTP 400: ${JSON.stringify(b)}`);
    }

    if (!res.ok) throw new FatalError(`HTTP ${res.status}`);

    const json = await res.json();
    if (json?.status === "fail") throw new FatalError(`API: ${json.message}`);
    return json;
  }
};

// ── State Persistence (Resume + Cache tahap selesai) ──
const saveKey = (type, uid) => `_igfa_${type}_${uid}`;

const loadState = (type, uid) => {
  try {
    const s = JSON.parse(localStorage.getItem(saveKey(type, uid)) || "null");
    if (s && Date.now() - s.t < CFG.RESUME_TTL) return s;
  } catch (_) {}
  return null;
};

const saveState = (type, uid, cursor, users, done = false) => {
  try {
    localStorage.setItem(
      saveKey(type, uid),
      JSON.stringify({ t: Date.now(), cursor, users: [...users], done })
    );
  } catch (_) {}
};

const clearState = (type, uid) => {
  try { localStorage.removeItem(saveKey(type, uid)); } catch (_) {}
};

const getAll = async (type, uid) => {
  const saved = loadState(type, uid);
  const users = new Set(saved?.users || []);

  if (saved?.done) {
    console.log(`  ${ICO.resume} Memakai cache [${type}] (${users.size} akun)`);
    return users;
  }

  let cursor = saved?.cursor || "";
  let page = 0;

  if (saved) {
    console.log(`  ${ICO.resume} Lanjut dari progres tersimpan (${users.size} akun)`);
  }

  try {
    while (true) {
      page++;
      let url = `https://www.instagram.com/api/v1/friendships/${uid}/${type}/?count=${CFG.PAGE_SIZE}`;
      if (cursor) url += `&max_id=${encodeURIComponent(cursor)}`;

      const data = await ig(url);
      const batch = data.users;
      if (batch) {
        for (let i = 0; i < batch.length; i++) {
          users.add(batch[i].username.toLowerCase());
        }
      }

      console.log(`  ${ICO.ok} [${type}] hal.${page} ${ICO.arrow} ${users.size} akun`);

      cursor = data.next_max_id || "";
      if (!cursor) {
        saveState(type, uid, "", users, true);
        break;
      }

      if (page % CFG.SAVE_EVERY === 0) {
        saveState(type, uid, cursor, users, false);
      }

      await pause(page);
    }
  } catch (err) {
    // Pastikan progres halaman terakhir tetap tersimpan saat terjadi error
    saveState(type, uid, cursor, users, false);
    throw err;
  }

  return users;
};

const getUserId = async () => {
  const c = getCookie("ds_user_id");
  if (c) return c;
  const d = await ig(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(CFG.USERNAME.toLowerCase())}`);
  return d?.data?.user?.id ?? null;
};

const download = (name, text, type = "text/plain") => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

(async () => {
  const t0 = Date.now();
  const LINE = "═".repeat(48);
  console.log(`\n${LINE}\n  ${ICO.run} IG Friendship Analyzer (Optimized)\n${LINE}`);

  try {
    const uid = await getUserId();
    if (!uid) throw new FatalError("User ID tidak ditemukan. Pastikan sudah login.");
    console.log(`${ICO.ok} UID: ${uid}`);

    console.log(`\n${ICO.in} Mengambil Followers...`);
    const fSet = await getAll("followers", uid);
    console.log(`${ICO.ok} ${fSet.size} followers`);

    await sleep(rand(3000, 6000));

    console.log(`\n${ICO.out} Mengambil Following...`);
    const gSet = await getAll("following", uid);
    console.log(`${ICO.ok} ${gSet.size} following`);

    // Bersihkan cache hanya setelah kedua tahap selesai penuh
    clearState("followers", uid);
    clearState("following", uid);

    // Single-pass partitioning (tanpa spread array berulang)
    const mutual = [];
    const notBack = [];
    for (const u of gSet) {
      if (fSet.has(u)) mutual.push(u);
      else notBack.push(u);
    }

    const notFollow = [];
    for (const u of fSet) {
      if (!gSet.has(u)) notFollow.push(u);
    }

    console.log(`\n${LINE}`);
    console.log(`  ${ICO.stat} Followers: ${fSet.size} | Following: ${gSet.size} | Mutual: ${mutual.length}`);
    console.log(`  ${ICO.wait} Selesai dalam ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    console.log(LINE);

    const printList = (icon, title, arr) => {
      if (!arr.length) return;
      console.log(`\n${icon} ${title} (${arr.length}):`);
      console.log(arr.map((u, i) => `${String(i + 1).padStart(3)}. @${u}`).join("\n"));
    };

    printList(ICO.err,  "Tidak follow balik kamu", notBack);
    printList(ICO.info, "Belum kamu follow balik", notFollow);

    window._ig = {
      uid,
      followers: [...fSet],
      following: [...gSet],
      mutual,
      notBack,
      notFollow,
    };

    download("ig_result.json", JSON.stringify(window._ig, null, 2), "application/json");
    console.log(`\n${ICO.save} Hasil diunduh: ig_result.json | Tersedia di window._ig`);
  } catch (err) {
    console.error(`\n${ICO.err} ${err.message}`);
    if (err instanceof FatalError) {
      console.error(`  ${ICO.arrow} Progres tersimpan, jalankan ulang nanti untuk lanjut.`);
    }
  }
})();

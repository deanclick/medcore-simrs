/**
 * Parser teks hasil OCR e-KTP Indonesia.
 * OCR tidak pernah 100% benar (label salah eja, titik dua hilang, angka terbaca huruf), jadi:
 *  - label dicocokkan secara "fuzzy" (jarak Levenshtein), bukan persis;
 *  - NIK dibersihkan (O->0, I/l->1, S->5, B->8, ...) dan dicek panjangnya 16 digit;
 *  - tanggal lahir & jenis kelamin dicocokkan silang dengan kode di dalam NIK.
 * Hasil scan SELALU harus diperiksa petugas sebelum disimpan.
 */

export interface KtpData {
  nik?: string;
  name?: string;
  birthPlace?: string;
  dateOfBirth?: string; // YYYY-MM-DD
  gender?: "MALE" | "FEMALE";
  bloodType?: string;
  street?: string;
  rtRw?: string;
  village?: string;
  district?: string;
  regency?: string;
  province?: string;
  address?: string; // gabungan alamat lengkap
  religion?: string;
  maritalStatus?: string;
  occupation?: string;
  nationality?: string;
}

export interface KtpParseResult {
  data: KtpData;
  warnings: string[];
  /** Field yang berhasil terbaca (untuk menandai field hasil scan di form). */
  found: (keyof KtpData)[];
}

type Field = "nik" | "name" | "ttl" | "gender" | "street" | "rtRw" | "village" | "district" | "religion" | "marital" | "occupation" | "nationality" | "validUntil";

const LABELS: Record<Field, string[]> = {
  nik: ["NIK"],
  name: ["NAMA"],
  ttl: ["TEMPATTGLLAHIR", "TEMPATTANGGALLAHIR", "TEMPATLAHIR"],
  gender: ["JENISKELAMIN"],
  street: ["ALAMAT"],
  rtRw: ["RTRW"],
  village: ["KELDESA", "KELURAHANDESA", "DESA", "KELURAHAN"],
  district: ["KECAMATAN"],
  religion: ["AGAMA"],
  marital: ["STATUSPERKAWINAN", "STATUSKAWIN"],
  occupation: ["PEKERJAAN"],
  nationality: ["KEWARGANEGARAAN"],
  validUntil: ["BERLAKUHINGGA"],
};

export function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function similarity(a: string, b: string) {
  if (!a.length && !b.length) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

const lettersOnly = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");
/** Samakan huruf yang sering tertukar oleh OCR: "rn"->"m", "vv"->"w", I/L/1/| sama. Dipakai untuk membandingkan LABEL saja. */
const ocrKey = (s: string) =>
  s.toUpperCase().replace(/[1|!]/g, "I").replace(/0/g, "O").replace(/[^A-Z]/g, "").replace(/RN/g, "M").replace(/VV/g, "W").replace(/L/g, "I");

/** Cocokkan teks label OCR ke field KTP. Label pendek (NIK) harus persis, label panjang boleh salah eja. */
function matchLabel(raw: string): { field: Field; score: number } | null {
  const l = ocrKey(raw);
  if (!l) return null;
  let best: { field: Field; score: number } | null = null;
  for (const [field, variants] of Object.entries(LABELS) as [Field, string[]][]) {
    for (const v of variants) {
      const score = similarity(l, ocrKey(v));
      const min = v.length <= 4 ? 0.74 : 0.7;
      if (score >= min && (!best || score > best.score)) best = { field, score };
    }
  }
  return best;
}

/** Pisahkan label & nilai pada satu baris. */
function splitLine(line: string): { field: Field; value: string } | null {
  // Kasus umum: ada pemisah ":" (OCR kadang membaca ";", "=", "-", ".", atau "|").
  const sep = line.slice(0, 28).search(/[:;=|]/);
  if (sep > 0) {
    const m = matchLabel(line.slice(0, sep));
    if (m) return { field: m.field, value: line.slice(sep + 1).trim() };
  }
  // Tanpa pemisah: coba 1-3 kata pertama sebagai label.
  const words = line.split(/\s+/);
  let best: { field: Field; value: string; score: number } | null = null;
  for (let k = 1; k <= Math.min(3, words.length - 1); k++) {
    const m = matchLabel(words.slice(0, k).join(" "));
    if (m && (!best || m.score > best.score)) best = { field: m.field, value: words.slice(k).join(" ").replace(/^[:;=|\-.]+\s*/, ""), score: m.score };
  }
  return best ? { field: best.field, value: best.value } : null;
}

const DIGIT_FIX: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", I: "1", l: "1", i: "1", "|": "1", "!": "1", L: "1", Z: "2", z: "2", S: "5", s: "5", B: "8", G: "6", b: "6", T: "7", "?": "7", A: "4", g: "9", q: "9" };

/** Bersihkan string yang seharusnya angka. */
export function fixDigits(s: string) {
  return s.split("").map((c) => (/\d/.test(c) ? c : DIGIT_FIX[c] ?? (/\s/.test(c) ? "" : c))).join("");
}

function extractNik(value: string): string | undefined {
  // Utamakan satu "kata" yang berisi tepat 16 digit: titik dua sesudah label sering terbaca "1" atau "2"
  // (mis. "NIK 1 3515..."), jadi angka tidak boleh asal digabung.
  const tokens = value.split(/\s+/).map(fixDigits).filter(Boolean);
  const exact = tokens.find((t) => /^\d{16}$/.test(t));
  if (exact) return exact;
  const near = tokens.find((t) => /^\d{16,17}$/.test(t.replace(/\D/g, "")) && t.replace(/\D/g, "").length === 16);
  if (near) return near.replace(/\D/g, "");
  // NIK terpecah spasi (mis. "3515 0857 0890 0003"): gabungkan token angka panjang saja.
  const joined = tokens.filter((t) => /^\d{3,}$/.test(t)).join("");
  return joined.length === 16 ? joined : undefined;
}

/** Info yang tersandi di NIK: digit 7-12 = DDMMYY, tanggal +40 untuk perempuan. */
export function decodeNik(nik: string): { gender: "MALE" | "FEMALE"; dateOfBirth: string } | null {
  if (!/^\d{16}$/.test(nik)) return null;
  let dd = Number(nik.slice(6, 8));
  const mm = Number(nik.slice(8, 10));
  const yy = Number(nik.slice(10, 12));
  const gender = dd > 40 ? "FEMALE" : "MALE";
  if (dd > 40) dd -= 40;
  const nowYY = new Date().getFullYear() % 100;
  const yyyy = (yy <= nowYY ? 2000 : 1900) + yy;
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null;
  const d = new Date(yyyy, mm - 1, dd);
  if (d.getMonth() !== mm - 1) return null;
  return { gender, dateOfBirth: `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}` };
}

function parseDate(s: string): string | undefined {
  const m = fixDigits(s).match(/(\d{1,2})\s*[-/.,]\s*(\d{1,2})\s*[-/.,]\s*(\d{4})/);
  if (!m) return undefined;
  const [dd, mm, yyyy] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12 || yyyy < 1900 || yyyy > new Date().getFullYear()) return undefined;
  return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** "JL. MAWAR NO. 5" -> "Jl. Mawar No. 5" */
export function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(^|[\s(/.,-])([a-z])/g, (_, p, c) => p + c.toUpperCase());
}

/** Rapikan nilai teks OCR: buang karakter sampah di awal/akhir dan spasi ganda.
 *  "2 ISLAM" / "1 DEWI" (titik dua terbaca angka) -> "ISLAM" / "DEWI". */
function clean(v: string) {
  return v
    .replace(/^[\s:;=|\-.,_~'"`]+/, "")
    .replace(/^[0-9liI|!]\s+(?=[A-Za-z])/, "").replace(/[\s:;=|_~'"`]+$/, "").replace(/\s{2,}/g, " ").trim();
}

function parseGender(v: string): "MALE" | "FEMALE" | undefined {
  const u = lettersOnly(v);
  if (/LAK|LAKI|LELAKI/.test(u) || similarity(u.slice(0, 8), "LAKILAKI") > 0.6) return "MALE";
  if (/PEREM|EMPUAN|WANITA/.test(u) || similarity(u.slice(0, 9), "PEREMPUAN") > 0.6) return "FEMALE";
  return undefined;
}

function parseBlood(line: string): string | undefined {
  const m = line.toUpperCase().match(/GOL[^A-Z]*\s*DARAH\s*[:;=]?\s*(AB|A|B|O|0)(?![A-Z])/);
  if (!m) return undefined;
  return m[1] === "0" ? "O" : m[1];
}

export function parseKtpText(text: string): KtpParseResult {
  const data: KtpData = {};
  const warnings: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1);

  let validUntilSeen = false;
  for (const line of lines) {
    const u = line.toUpperCase();
    if (!data.province && /^PROV/.test(lettersOnly(u))) {
      data.province = titleCase(clean(line.replace(/^\W*PROV\w*/i, "")));
      continue;
    }
    if (!data.regency && /^(KABUPATEN|KAB|KOTA|KOTAMADYA)\b/i.test(clean(line))) {
      data.regency = titleCase(clean(line));
      continue;
    }

    const kv = splitLine(line);
    if (!kv) continue;
    const v = clean(kv.value);
    switch (kv.field) {
      case "nik":
        data.nik = data.nik ?? extractNik(v);
        break;
      case "name":
        if (v && !data.name) data.name = titleCase(v.replace(/[^A-Za-z.,'\s-]/g, "").trim());
        break;
      case "ttl": {
        const dob = parseDate(v);
        if (dob) data.dateOfBirth = dob;
        const placeRaw = v.split(/[,.]\s*\d/)[0].split(",")[0];
        const place = clean(placeRaw.replace(/\d.*$/, ""));
        if (place) data.birthPlace = titleCase(place);
        break;
      }
      case "gender": {
        data.gender = parseGender(v.split(/GOL/i)[0]) ?? data.gender;
        data.bloodType = parseBlood(line) ?? data.bloodType;
        break;
      }
      case "street":
        if (v) data.street = titleCase(v);
        break;
      case "rtRw": {
        const m = fixDigits(v).match(/(\d{1,3})\s*[/\\|1l]?\s*(\d{3})/);
        if (m) data.rtRw = `${m[1].padStart(3, "0")}/${m[2]}`;
        break;
      }
      case "village":
        if (v) data.village = titleCase(v);
        break;
      case "district":
        if (v) data.district = titleCase(v);
        break;
      case "religion":
        if (v) data.religion = titleCase(v);
        break;
      case "marital":
        if (v) data.maritalStatus = titleCase(v);
        break;
      case "occupation":
        if (v) data.occupation = titleCase(v);
        break;
      case "nationality":
        if (v) data.nationality = v.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
        break;
      case "validUntil":
        validUntilSeen = true;
        break;
    }
    // Gol. darah kadang terbaca di baris terpisah.
    if (!data.bloodType) data.bloodType = parseBlood(line);
  }

  // Cadangan NIK: cari 16 digit di mana saja.
  if (!data.nik) {
    for (const line of lines) {
      const n = extractNik(line.replace(/^\D*/, ""));
      if (n) {
        data.nik = n;
        break;
      }
    }
  }

  // Cocokkan silang dengan kode di NIK.
  if (data.nik) {
    const info = decodeNik(data.nik);
    if (!info) warnings.push("NIK terbaca, tetapi kode tanggal lahir di dalamnya tidak valid. Periksa angka NIK.");
    else {
      if (!data.dateOfBirth) {
        data.dateOfBirth = info.dateOfBirth;
        warnings.push("Tanggal lahir tidak terbaca, diisi dari kode NIK.");
      } else if (data.dateOfBirth !== info.dateOfBirth) {
        warnings.push("Tanggal lahir di kartu berbeda dengan kode di NIK. Periksa NIK dan tanggal lahir.");
      }
      if (!data.gender) {
        data.gender = info.gender;
        warnings.push("Jenis kelamin tidak terbaca, diisi dari kode NIK.");
      } else if (data.gender !== info.gender) {
        warnings.push("Jenis kelamin di kartu berbeda dengan kode di NIK. Periksa kembali.");
      }
    }
  } else {
    warnings.push("NIK tidak terbaca. Ketik NIK secara manual.");
  }
  if (!data.name) warnings.push("Nama tidak terbaca.");
  if (!validUntilSeen && lines.length < 6) warnings.push("Teks yang terbaca sedikit. Foto ulang KTP lebih dekat, terang, dan tidak miring.");

  const parts = [
    data.street,
    data.rtRw ? `RT/RW ${data.rtRw}` : undefined,
    data.village ? `Kel. ${data.village}` : undefined,
    data.district ? `Kec. ${data.district}` : undefined,
    data.regency,
    data.province,
  ].filter(Boolean);
  if (parts.length) data.address = parts.join(", ");

  const found = (Object.keys(data) as (keyof KtpData)[]).filter((k) => data[k]);
  return { data, warnings, found };
}

/** Cocokkan teks OCR (mis. "Islarn") ke daftar opsi master (mis. "Islam"). */
export function matchOption(raw: string | undefined, options: string[], min = 0.6): string | undefined {
  if (!raw) return undefined;
  const r = ocrKey(raw);
  let best: { o: string; s: number } | undefined;
  for (const o of options) {
    const s = similarity(r, ocrKey(o));
    if (!best || s > best.s) best = { o, s };
  }
  return best && best.s >= min ? best.o : undefined;
}

/** Peringatan kalau NIK yang diketik tidak cocok dengan tanggal lahir / jenis kelamin. */
export function nikConsistency(nik: string, dateOfBirth: string, gender: string): string | null {
  if (!/^\d{16}$/.test(nik)) return null;
  const info = decodeNik(nik);
  if (!info) return "Kode tanggal lahir di NIK tidak valid.";
  const msgs: string[] = [];
  if (dateOfBirth && info.dateOfBirth !== dateOfBirth) msgs.push(`tanggal lahir menurut NIK ${info.dateOfBirth.split("-").reverse().join("-")}`);
  if (gender && info.gender !== gender) msgs.push(`jenis kelamin menurut NIK ${info.gender === "MALE" ? "laki-laki" : "perempuan"}`);
  return msgs.length ? `Periksa kembali: ${msgs.join(", ")}.` : null;
}

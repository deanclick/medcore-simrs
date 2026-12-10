/**
 * Daftar KELOMPOK opsi pilihan (dropdown) yang dipakai aplikasi.
 * Isi tiap kelompok disimpan di tabel MasterOption dan diatur admin lewat menu "Data Master > Opsi Pilihan".
 * Yang ada di kode hanya nama kelompok + isi awal (dipakai seed). Mengubah isi pilihan TIDAK perlu mengubah kode.
 */
export const OPTION_GROUPS = {
  INSURANCE: { label: "Penjamin / Asuransi", usedIn: "Pendaftaran pasien, profil portal", defaults: ["Umum (Bayar Sendiri)", "BPJS Kesehatan", "Mandiri Inhealth", "Allianz"] },
  BLOOD_TYPE: { label: "Golongan Darah", usedIn: "Data pasien", defaults: ["A", "B", "AB", "O"] },
  RELIGION: { label: "Agama", usedIn: "Data pasien (KTP)", defaults: ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu", "Kepercayaan terhadap Tuhan YME"] },
  MARITAL_STATUS: { label: "Status Perkawinan", usedIn: "Data pasien (KTP)", defaults: ["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"] },
  RELATIONSHIP: { label: "Hubungan Keluarga", usedIn: "Kontak keluarga pasien", defaults: ["Suami", "Istri", "Ayah", "Ibu", "Anak", "Saudara Kandung", "Kakek/Nenek", "Cucu", "Wali", "Lainnya"] },
  DOCUMENT_CATEGORY: { label: "Kategori Berkas Pasien", usedIn: "Berkas pasien", defaults: ["KTP / Identitas", "Kartu BPJS / Asuransi", "Kartu Keluarga", "Surat Rujukan Luar", "Hasil Lab Luar", "Hasil Radiologi Luar", "Informed Consent", "Lainnya"] },
  VISIT_TYPE: { label: "Jenis Kunjungan", usedIn: "Pendaftaran di loket", defaults: ["Konsultasi", "Kontrol", "Kunjungan Baru Rujukan"] },
  RX_DOSE: { label: "Resep: Dosis", usedIn: "Resep dokter, paket resep", defaults: ["1 tablet", "½ tablet", "2 tablet", "1 kapsul", "5 ml", "10 ml", "1 sachet", "1 puff", "2 puff"] },
  RX_ROUTE: { label: "Resep: Rute Pemberian", usedIn: "Resep dokter, paket resep", defaults: ["Oral", "Inhalasi", "Topikal", "Sublingual", "Tetes mata", "Tetes telinga", "Intramuskular", "Intravena", "Rektal"] },
  RX_FREQUENCY: { label: "Resep: Frekuensi (Signa)", usedIn: "Resep dokter, paket resep", defaults: ["1x sehari", "2x sehari", "3x sehari", "4x sehari", "Tiap 8 jam", "Bila perlu (prn)"] },
  RX_INSTRUCTION: { label: "Resep: Aturan Pakai", usedIn: "Resep dokter, paket resep", defaults: ["Sesudah makan", "Sebelum makan", "Bersama makan", "Sebelum tidur", "Saat demam", "Saat sesak", "Dihabiskan"] },
  MEDICATION_FORM: { label: "Obat: Bentuk Sediaan", usedIn: "Data master obat", defaults: ["tablet", "kapsul", "sirup", "sachet", "inhaler", "injeksi", "salep", "tetes"] },
  MEDICATION_UNIT: { label: "Obat: Satuan", usedIn: "Data master obat", defaults: ["tablet", "kapsul", "botol", "sachet", "unit", "vial", "tube", "ml"] },
} as const;

export type OptionGroup = keyof typeof OPTION_GROUPS;
export const OPTION_GROUP_KEYS = Object.keys(OPTION_GROUPS) as OptionGroup[];
export const isOptionGroup = (g: string): g is OptionGroup => g in OPTION_GROUPS;

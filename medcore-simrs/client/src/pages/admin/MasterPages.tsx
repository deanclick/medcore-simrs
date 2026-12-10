import SimpleCrud from "../../components/SimpleCrud";

const rupiah = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export function DepartmentsAdmin() {
  return (
    <SimpleCrud
      title="Poli"
      description="Poli yang muncul di pendaftaran loket dan daftar online. Poli nonaktif tidak bisa dipilih lagi; riwayat lama tetap utuh."
      endpoint="/admin/departments"
      notice={<p className="text-xs text-amber-600">Kode poli dipakai sebagai awalan nomor antrean (mis. GEN-007). Mengubah kode juga mengubah tampilan nomor antrean lama.</p>}
      fields={[
        { key: "name", label: "Nama poli", required: true },
        { key: "code", label: "Kode", required: true, placeholder: "GEN", transform: (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) },
        { key: "description", label: "Keterangan" },
      ]}
      columns={[
        { label: "Kode", render: (r) => <span className="font-mono">{r.code}</span> },
        { label: "Nama", render: (r) => r.name },
        { label: "Jumlah dokter", render: (r) => r._count?.practitioners ?? "-" },
      ]}
    />
  );
}

export function MedicationsAdmin() {
  return (
    <SimpleCrud
      title="Daftar Obat"
      description="Obat yang bisa diresepkan dokter dan dipakai di paket resep. Stok dan penyerahan obat dikelola modul farmasi."
      endpoint="/admin/medications"
      serverSearch
      fields={[
        { key: "name", label: "Nama obat + kekuatan", required: true, placeholder: "Paracetamol 500mg" },
        { key: "form", label: "Bentuk sediaan", type: "option", optionGroup: "MEDICATION_FORM", required: true },
        { key: "unit", label: "Satuan", type: "option", optionGroup: "MEDICATION_UNIT", required: true },
        { key: "pricePerUnit", label: "Harga per satuan (Rp)", type: "number" },
      ]}
      columns={[
        { label: "Nama", render: (r) => r.name },
        { label: "Sediaan", render: (r) => r.form },
        { label: "Satuan", render: (r) => r.unit },
        { label: "Harga", render: (r) => rupiah(r.pricePerUnit) },
      ]}
    />
  );
}

export function LabTestsAdmin() {
  return (
    <SimpleCrud
      title="Daftar Tes Laboratorium"
      description="Tes yang bisa dipesan dokter dari RME."
      endpoint="/admin/lab-tests"
      fields={[
        { key: "name", label: "Nama tes", required: true },
        { key: "unit", label: "Satuan", required: true, placeholder: "mg/dL" },
        { key: "referenceRange", label: "Nilai rujukan", required: true, placeholder: "70-140" },
        { key: "price", label: "Tarif (Rp)", type: "number" },
      ]}
      columns={[
        { label: "Nama", render: (r) => r.name },
        { label: "Satuan", render: (r) => r.unit },
        { label: "Rujukan", render: (r) => r.referenceRange },
        { label: "Tarif", render: (r) => rupiah(r.price) },
      ]}
    />
  );
}

export function Icd10Admin() {
  return (
    <SimpleCrud
      title="Kode ICD-10"
      description="Kode diagnosis yang bisa dicari dokter di RME. Menampilkan maksimal 200 hasil; gunakan pencarian."
      endpoint="/admin/icd10"
      serverSearch
      fields={[
        { key: "code", label: "Kode", required: true, placeholder: "K29.7", transform: (v) => v.toUpperCase().replace(/\s/g, "") },
        { key: "description", label: "Deskripsi", required: true },
      ]}
      columns={[
        { label: "Kode", render: (r) => <span className="font-mono">{r.code}</span>, className: "w-28" },
        { label: "Deskripsi", render: (r) => r.description },
      ]}
    />
  );
}

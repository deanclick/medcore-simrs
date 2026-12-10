/**
 * MedCore SIMRS — Seed Script
 *
 * ⚠️  DEMO DATA — NOT REAL PATIENT DATA ⚠️
 * Every patient, name, NIK, and phone number below is synthetically
 * generated with Faker for demonstration purposes only. No real person's
 * health information is used anywhere in this project.
 */

import { faker } from "@faker-js/faker";
import bcrypt from "bcryptjs";
import { PrismaClient, Gender, Role } from "@prisma/client";
import { OPTION_GROUPS, OPTION_GROUP_KEYS } from "../src/lib/optionGroups";

const prisma = new PrismaClient();

const DEPARTMENTS = [
  { name: "Poli Umum", code: "GEN" },
  { name: "Penyakit Dalam", code: "INT" },
  { name: "Kardiologi", code: "CARD" },
  { name: "Anak", code: "PED" },
  { name: "Obstetri & Ginekologi", code: "OBGYN" },
  { name: "Bedah", code: "SURG" },
];

const ICD10 = [
  ["A09", "Diare dan gastroenteritis"],
  ["E11", "Diabetes melitus tipe 2"],
  ["I10", "Hipertensi esensial"],
  ["J00", "Nasofaringitis akut (common cold)"],
  ["J02", "Faringitis akut"],
  ["J18.9", "Pneumonia, tidak spesifik"],
  ["J45", "Asma"],
  ["K29.7", "Gastritis, tidak spesifik"],
  ["K30", "Dispepsia fungsional"],
  ["M54.5", "Nyeri punggung bawah"],
  ["N39.0", "Infeksi saluran kemih"],
  ["R50.9", "Demam, tidak spesifik"],
  ["R51", "Sakit kepala"],
  ["R05", "Batuk"],
  ["E78.5", "Hiperlipidemia, tidak spesifik"],
  ["I25.1", "Penyakit jantung aterosklerotik"],
  ["O26.9", "Komplikasi kehamilan, tidak spesifik"],
  ["S06.0", "Gegar otak (concussion)"],
  ["L23", "Dermatitis kontak alergi"],
  ["H10.9", "Konjungtivitis, tidak spesifik"],
];

const LAB_TESTS = [
  { name: "Hemoglobin (Hb)", unit: "g/dL", referenceRange: "12-16", price: 35000 },
  { name: "Leukosit (WBC)", unit: "10^3/uL", referenceRange: "4-11", price: 35000 },
  { name: "Trombosit (Platelet)", unit: "10^3/uL", referenceRange: "150-450", price: 35000 },
  { name: "Glukosa Darah Sewaktu", unit: "mg/dL", referenceRange: "70-140", price: 25000 },
  { name: "HbA1c", unit: "%", referenceRange: "<5.7", price: 150000 },
  { name: "Kolesterol Total", unit: "mg/dL", referenceRange: "<200", price: 45000 },
  { name: "Kreatinin", unit: "mg/dL", referenceRange: "0.6-1.3", price: 40000 },
  { name: "SGOT (AST)", unit: "U/L", referenceRange: "5-40", price: 40000 },
  { name: "SGPT (ALT)", unit: "U/L", referenceRange: "7-56", price: 40000 },
  { name: "Urinalisis Lengkap", unit: "-", referenceRange: "Normal", price: 50000 },
  { name: "CBC Lengkap", unit: "-", referenceRange: "Normal", price: 120000 },
];

const MEDICATIONS = [
  ["Paracetamol 500mg", "tablet", "tablet", 5000],
  ["Amoxicillin 500mg", "tablet", "tablet", 8000],
  ["Cetirizine 10mg", "tablet", "tablet", 6000],
  ["Omeprazole 20mg", "kapsul", "kapsul", 9000],
  ["Metformin 500mg", "tablet", "tablet", 7000],
  ["Amlodipine 5mg", "tablet", "tablet", 8500],
  ["Simvastatin 10mg", "tablet", "tablet", 9500],
  ["Salbutamol Inhaler", "inhaler", "unit", 65000],
  ["Ibuprofen 400mg", "tablet", "tablet", 6500],
  ["Loratadine 10mg", "tablet", "tablet", 7000],
  ["Vitamin B Complex", "tablet", "tablet", 4000],
  ["Ondansetron 4mg", "tablet", "tablet", 12000],
  ["Ceftriaxone Injeksi 1g", "injeksi", "vial", 45000],
  ["ORS (Oralit)", "sachet", "sachet", 3000],
  ["Ranitidine 150mg", "tablet", "tablet", 5500],
];

async function main() {
  console.log("Seeding MedCore SIMRS demo database (DEMO DATA — NOT REAL PATIENT DATA)...");

  // ── Opsi pilihan (dropdown) — isi awal, setelah ini diatur admin dari menu Data Master ──
  for (const group of OPTION_GROUP_KEYS) {
    const labels = OPTION_GROUPS[group].defaults as readonly string[];
    for (let i = 0; i < labels.length; i++) {
      await prisma.masterOption.upsert({ where: { group_label: { group, label: labels[i] } }, update: {}, create: { group, label: labels[i], sortOrder: (i + 1) * 10 } });
    }
  }

  // ── Departments ──────────────────────────────────────────
  const departments = await Promise.all(
    DEPARTMENTS.map((d) => prisma.department.upsert({ where: { name: d.name }, update: {}, create: d }))
  );

  // ── ICD-10, Lab tests, Medications ───────────────────────
  await Promise.all(ICD10.map(([code, description]) => prisma.icd10Code.upsert({ where: { code }, update: {}, create: { code, description } })));
  await Promise.all(LAB_TESTS.map((t) => prisma.labTest.upsert({ where: { name: t.name }, update: {}, create: t })));
  await Promise.all(
    MEDICATIONS.map(([name, form, unit, price]) =>
      prisma.medication.upsert({
        where: { name: name as string },
        update: {},
        create: { name: name as string, form: form as string, unit: unit as string, pricePerUnit: price as number, stockQuantity: faker.number.int({ min: 15, max: 300 }), reorderLevel: 30 },
      })
    )
  );

  // ── Users & practitioners ─────────────────────────────────
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const staticStaff: { name: string; email: string; role: Role }[] = [
    { name: "Admin Sistem", email: "sysadmin@medcore.local", role: Role.ADMIN },
    { name: "Siti Rahma", email: "admin@medcore.local", role: Role.STAFF },
    { name: "Ns. Maya Putri", email: "perawat@medcore.local", role: Role.NURSE },
    { name: "Ns. Budi Santoso", email: "perawat2@medcore.local", role: Role.NURSE },
    { name: "Ns. Rina Lestari", email: "perawat3@medcore.local", role: Role.NURSE },
  ];
  for (const s of staticStaff) {
    await prisma.user.upsert({ where: { email: s.email }, update: {}, create: { ...s, passwordHash } });
  }

  // 12 dokter, tepat 2 dokter di setiap poli (6 poli) supaya tidak ada poli kosong.
  const DOCTORS: { name: string; code: string; specialty: string }[] = [
    { name: "dr. Stephen Wijaya", code: "GEN", specialty: "Dokter Umum" },
    { name: "dr. Ahmad Fauzi", code: "GEN", specialty: "Dokter Umum" },
    { name: "dr. Rina Kusuma, Sp.PD", code: "INT", specialty: "Penyakit Dalam" },
    { name: "dr. Hendra Gunawan, Sp.PD", code: "INT", specialty: "Penyakit Dalam" },
    { name: "dr. Maria Susanti, Sp.JP", code: "CARD", specialty: "Jantung dan Pembuluh Darah" },
    { name: "dr. Bambang Prasetyo, Sp.JP", code: "CARD", specialty: "Jantung dan Pembuluh Darah" },
    { name: "dr. Dewi Anggraini, Sp.A", code: "PED", specialty: "Anak" },
    { name: "dr. Yoga Pratama, Sp.A", code: "PED", specialty: "Anak" },
    { name: "dr. Lestari Handayani, Sp.OG", code: "OBGYN", specialty: "Kandungan" },
    { name: "dr. Indah Permata, Sp.OG", code: "OBGYN", specialty: "Kandungan" },
    { name: "dr. Fajar Nugroho, Sp.B", code: "SURG", specialty: "Bedah" },
    { name: "dr. Andi Setiawan, Sp.B", code: "SURG", specialty: "Bedah" },
  ];

  const doctorPractitioners = [];
  for (let i = 0; i < DOCTORS.length; i++) {
    const d = DOCTORS[i];
    const dept = departments.find((x) => x.code === d.code)!;
    const email = `dokter${i + 1}@medcore.local`;
    const user = await prisma.user.upsert({ where: { email }, update: {}, create: { name: d.name, email, passwordHash, role: Role.DOCTOR } });
    const practitioner = await prisma.practitioner.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, departmentId: dept.id, specialty: d.specialty, licenseNumber: `STR-${faker.number.int({ min: 100000, max: 999999 })}` },
    });
    doctorPractitioners.push(practitioner);
  }

  // ── Patients ───────────────────────────────────────────────
  const patients = [];
  for (let i = 0; i < 70; i++) {
    const gender: Gender = faker.helpers.arrayElement([Gender.MALE, Gender.FEMALE]);
    const patient = await prisma.patient.create({
      data: {
        mrn: `MR-2026-${String(i + 1).padStart(6, "0")}`,
        name: faker.person.fullName({ sex: gender === Gender.MALE ? "male" : "female" }),
        nik: faker.string.numeric(16),
        gender,
        dateOfBirth: faker.date.birthdate({ min: 1, max: 90, mode: "age" }),
        birthPlace: faker.helpers.arrayElement(["Jakarta", "Surabaya", "Bandung", "Sidoarjo", "Malang", "Semarang"]),
        religion: faker.helpers.arrayElement(["Islam", "Islam", "Islam", "Kristen", "Katolik", "Hindu", "Buddha"]),
        maritalStatus: faker.helpers.arrayElement(["Belum Kawin", "Kawin", "Kawin"]),
        phone: `08${faker.string.numeric(10)}`,
        address: faker.location.streetAddress({ useFullAddress: true }),
        bloodType: faker.helpers.arrayElement(["A", "B", "AB", "O"]),
        allergies: faker.helpers.arrayElement([null, null, null, "Penisilin", "Aspirin", "Seafood"]),
        satusehatStatus: "NOT_SYNCED",
        insurance: {
          create: [{ provider: faker.helpers.arrayElement(["BPJS Kesehatan", "Mandiri Inhealth", "Umum (Bayar Sendiri)", "Allianz"]), policyNumber: faker.string.alphanumeric(10).toUpperCase(), isPrimary: true }],
        },
        contacts: {
          create: [{
            name: faker.person.fullName(),
            relationship: faker.helpers.arrayElement(["Suami", "Istri", "Ayah", "Ibu", "Anak", "Saudara Kandung"]),
            phone: `08${faker.string.numeric(10)}`,
            isEmergency: true,
          }],
        },
      },
    });
    patients.push(patient);
  }

  // ── Appointments, Queue, Encounters, RME, Diagnoses, Rx, Lab ──
  const icd10Codes = await prisma.icd10Code.findMany();
  const labTests = await prisma.labTest.findMany();
  const medications = await prisma.medication.findMany();

  // Nomor antrean per poli per hari (unik), jadi dihitung dengan penghitung per poli + tanggal.
  const queueCounters = new Map<string, number>();
  const nextQueueNumber = (deptId: string, day: Date) => {
    const key = `${deptId}|${day.toISOString().slice(0, 10)}`;
    const n = (queueCounters.get(key) ?? 0) + 1;
    queueCounters.set(key, n);
    return n;
  };

  for (let i = 0; i < 110; i++) {
    const patient = faker.helpers.arrayElement(patients);
    const practitioner = faker.helpers.arrayElement(doctorPractitioners);
    const department = departments.find((d) => d.id === practitioner.departmentId) || faker.helpers.arrayElement(departments);
    const daysOffset = faker.datatype.boolean(0.85) ? faker.number.int({ min: -14, max: -1 }) : faker.number.int({ min: 1, max: 3 });
    const scheduledAt = faker.date.soon({ days: 1, refDate: new Date(Date.now() + daysOffset * 86400000) });
    const isPast = daysOffset < 0;

    const appointment = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        practitionerId: practitioner.id,
        departmentId: department.id,
        scheduledAt,
        status: isPast ? "COMPLETED" : faker.helpers.arrayElement(["SCHEDULED", "CONFIRMED", "WAITING"]),
      },
    });

    // Antrean hanya dibuat untuk kunjungan yang sudah lewat; antrean hari ini dibuat di blok demo di bawah.
    if (isPast) {
      const queueDate = new Date(scheduledAt);
      queueDate.setHours(0, 0, 0, 0);
      await prisma.queueEntry.create({
        data: { departmentId: department.id, patientId: patient.id, appointmentId: appointment.id, queueNumber: nextQueueNumber(department.id, queueDate), status: "COMPLETED", queueDate },
      });
    }

    if (isPast) {
      const encounter = await prisma.encounter.create({
        data: {
          patientId: patient.id,
          practitionerId: practitioner.id,
          appointmentId: appointment.id,
          status: "COMPLETED",
          startedAt: scheduledAt,
          endedAt: scheduledAt,
        },
      });

      const doctorUser = await prisma.user.findUnique({ where: { id: (await prisma.practitioner.findUnique({ where: { id: practitioner.id } }))!.userId } });

      await prisma.medicalRecord.create({
        data: {
          encounterId: encounter.id,
          authorId: doctorUser!.id,
          chiefComplaint: faker.helpers.arrayElement(["Demam 3 hari", "Batuk pilek", "Nyeri perut", "Sakit kepala berulang", "Kontrol rutin diabetes", "Nyeri punggung"]),
          historyOfIllness: faker.lorem.sentence(),
          physicalExam: "Dalam batas normal, lihat tanda vital.",
          assessment: faker.lorem.sentence(),
          treatmentPlan: "Terapi simptomatik, edukasi, kontrol ulang bila belum membaik.",
          vitalSigns: {
            create: {
              bloodPressureSys: faker.number.int({ min: 100, max: 150 }),
              bloodPressureDia: faker.number.int({ min: 60, max: 95 }),
              heartRate: faker.number.int({ min: 60, max: 100 }),
              respiratoryRate: faker.number.int({ min: 14, max: 22 }),
              temperature: faker.number.float({ min: 36, max: 39, fractionDigits: 1 }),
              spo2: faker.number.int({ min: 95, max: 100 }),
              weightKg: faker.number.float({ min: 40, max: 90, fractionDigits: 1 }),
              heightCm: faker.number.float({ min: 145, max: 180, fractionDigits: 1 }),
            },
          },
        },
      });

      const icd = faker.helpers.arrayElement(icd10Codes);
      await prisma.diagnosis.create({ data: { encounterId: encounter.id, icd10CodeId: icd.id, isPrimary: true, authorId: doctorUser!.id } });

      if (faker.datatype.boolean(0.7)) {
        const rxMeds = faker.helpers.arrayElements(medications, faker.number.int({ min: 1, max: 3 }));
        await prisma.prescription.create({
          data: {
            encounterId: encounter.id,
            status: faker.helpers.arrayElement(["PENDING", "DISPENSED", "PARTIALLY_DISPENSED"]),
            items: {
              create: rxMeds.map((m) => ({
                medicationId: m.id,
                dose: "1 tablet",
                route: "Oral",
                frequency: faker.helpers.arrayElement(["2x sehari", "3x sehari", "1x sehari"]),
                durationDays: faker.helpers.arrayElement([3, 5, 7]),
                quantity: faker.helpers.arrayElement([6, 10, 15, 21]),
                instructions: "Sesudah makan",
              })),
            },
          },
        });
      }

      if (faker.datatype.boolean(0.4)) {
        const tests = faker.helpers.arrayElements(labTests, faker.number.int({ min: 1, max: 3 }));
        const labOrder = await prisma.labOrder.create({
          data: { encounterId: encounter.id, status: faker.helpers.arrayElement(["ORDERED", "PROCESSING", "COMPLETED", "VERIFIED"]), items: { create: tests.map((t) => ({ labTestId: t.id })) } },
          include: { items: true },
        });
        for (const item of labOrder.items) {
          if (labOrder.status !== "ORDERED") {
            await prisma.labResult.create({
              data: {
                labOrderItemId: item.id,
                resultValue: String(faker.number.float({ min: 3, max: 200, fractionDigits: 1 })),
                abnormalFlag: faker.helpers.arrayElement(["N", "N", "N", "H", "L"]),
                verifiedAt: labOrder.status === "VERIFIED" ? faker.date.recent() : null,
              },
            });
          }
        }
      }
    }
  }


  // ── Demo hari ini ────────────────────────────────────────
  // Antrean hari ini untuk dr. Stephen (dokter1) dan dr. Rina (dokter3), supaya alur perawat -> dokter bisa dicoba langsung.
  const visited = await prisma.encounter.findMany({ where: { status: "COMPLETED" }, distinct: ["patientId"], take: 3, select: { patientId: true } });
  const demoIds = visited.map((v) => v.patientId);
  const demoPatients = patients.filter((p) => demoIds.includes(p.id));
  const others = patients.filter((p) => !demoIds.includes(p.id)).slice(0, 8);
  const pwHash = await bcrypt.hash("Password123!", 10);
  for (let i = 0; i < demoPatients.length; i++) {
    const u = await prisma.user.create({ data: { name: demoPatients[i].name, email: `pasien${i + 1}@medcore.local`, passwordHash: pwHash, role: Role.PATIENT } });
    await prisma.patient.update({ where: { id: demoPatients[i].id }, data: { userId: u.id } });
  }

  const nurse = await prisma.user.findUniqueOrThrow({ where: { email: "perawat@medcore.local" } });
  function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }

  // withVitals: berapa pasien pertama yang tanda vitalnya sudah diinput perawat (sisanya menunggu perawat).
  async function seedToday(prac: (typeof doctorPractitioners)[number], people: typeof patients, statuses: string[], withVitals: number) {
    const dept = departments.find((d) => d.id === prac.departmentId)!;
    for (let i = 0; i < people.length; i++) {
      const st = statuses[i] as "COMPLETED" | "IN_CONSULTATION" | "CALLED" | "WAITING";
      const appt = await prisma.appointment.create({
        data: {
          patientId: people[i].id, practitionerId: prac.id, departmentId: dept.id, scheduledAt: new Date(),
          status: st === "COMPLETED" ? "COMPLETED" : st === "IN_CONSULTATION" ? "IN_CONSULTATION" : "WAITING",
        },
      });
      const qe = await prisma.queueEntry.create({
        data: { departmentId: dept.id, patientId: people[i].id, appointmentId: appt.id, queueNumber: nextQueueNumber(dept.id, startOfToday()), status: st, queueDate: startOfToday() },
      });
      if (i < withVitals) {
        await prisma.triage.create({
          data: {
            queueEntryId: qe.id, recordedById: nurse.id,
            chiefComplaint: faker.helpers.arrayElement(["Demam 3 hari", "Batuk pilek", "Nyeri perut", "Sakit kepala berulang", "Kontrol rutin"]),
            bloodPressureSys: faker.number.int({ min: 105, max: 145 }), bloodPressureDia: faker.number.int({ min: 65, max: 90 }),
            heartRate: faker.number.int({ min: 62, max: 98 }), respiratoryRate: faker.number.int({ min: 14, max: 22 }),
            temperature: faker.number.float({ min: 36, max: 38.5, fractionDigits: 1 }), spo2: faker.number.int({ min: 95, max: 100 }),
            weightKg: faker.number.float({ min: 45, max: 85, fractionDigits: 1 }), heightCm: faker.number.float({ min: 150, max: 178, fractionDigits: 1 }),
          },
        });
      }
    }
  }

  // dr. Stephen: 2 selesai, 1 sedang diperiksa, sisanya menunggu dipanggil perawat
  await seedToday(doctorPractitioners[0], [...others.slice(0, 3), ...demoPatients], ["COMPLETED", "COMPLETED", "IN_CONSULTATION", "WAITING", "WAITING", "WAITING"], 4);
  // dr. Rina: 1 menunggu supaya akun dokter lain juga ada isinya
  await seedToday(doctorPractitioners[2], others.slice(3, 5), ["WAITING", "WAITING"], 0);

  // Contoh surat untuk pasien demo (pasien1): surat kontrol dan surat sakit dari kunjungan selesai.
  const demoEnc = await prisma.encounter.findFirst({ where: { patientId: demoPatients[0].id, status: "COMPLETED" }, include: { practitioner: true } });
  if (demoEnc) {
    const yr = new Date().getFullYear();
    const next = new Date(); next.setDate(next.getDate() + 7); next.setHours(0, 0, 0, 0);
    await prisma.letter.create({ data: { letterNumber: `SKO/${yr}/000001`, type: "CONTROL", encounterId: demoEnc.id, issuedById: demoEnc.practitioner.userId, controlDate: next, reason: "Evaluasi hasil terapi", issuedAt: demoEnc.endedAt ?? new Date() } });
    await prisma.letter.create({ data: { letterNumber: `SKS/${yr}/000001`, type: "SICK", encounterId: demoEnc.id, issuedById: demoEnc.practitioner.userId, sickStartDate: demoEnc.startedAt, sickDays: 2, issuedAt: demoEnc.endedAt ?? new Date() } });
  }

  // ── Contoh paket resep ───────────────────────────────────
  const med = async (name: string) => (await prisma.medication.findUniqueOrThrow({ where: { name } })).id;
  const sysadmin = await prisma.user.findUniqueOrThrow({ where: { email: "sysadmin@medcore.local" } });
  const dok1User = await prisma.user.findUniqueOrThrow({ where: { email: "dokter1@medcore.local" } });
  const genDept = departments.find((d) => d.code === "GEN")!;
  const PACKAGES: { name: string; description: string; practitionerId: string | null; departmentId: string | null; createdById: string; items: [string, string, string, string, number, number, string][] }[] = [
    {
      name: "ISPA dewasa (simptomatik)", description: "Batuk pilek tanpa tanda bahaya.", practitionerId: null, departmentId: null, createdById: sysadmin.id,
      items: [["Paracetamol 500mg", "1 tablet", "Oral", "3x sehari", 3, 10, "Sesudah makan"], ["Cetirizine 10mg", "1 tablet", "Oral", "1x sehari", 5, 5, "Sebelum tidur"]],
    },
    {
      name: "Diare akut dewasa", description: "Rehidrasi oral + antiemetik bila mual.", practitionerId: null, departmentId: genDept.id, createdById: sysadmin.id,
      items: [["ORS (Oralit)", "1 sachet", "Oral", "Tiap 8 jam", 3, 10, "Dilarutkan 200 ml air"], ["Ondansetron 4mg", "1 tablet", "Oral", "Bila perlu (prn)", 3, 6, "Saat mual"]],
    },
    {
      name: "Gastritis (paket dr. Stephen)", description: "Paket pribadi dokter.", practitionerId: doctorPractitioners[0].id, departmentId: null, createdById: dok1User.id,
      items: [["Omeprazole 20mg", "1 kapsul", "Oral", "2x sehari", 7, 14, "Sebelum makan"]],
    },
  ];
  for (const p of PACKAGES) {
    await prisma.prescriptionTemplate.create({
      data: {
        name: p.name, description: p.description, practitionerId: p.practitionerId, departmentId: p.departmentId, createdById: p.createdById,
        items: { create: await Promise.all(p.items.map(async ([m, dose, route, frequency, durationDays, quantity, instructions], i) => ({ medicationId: await med(m), dose, route, frequency, durationDays, quantity, instructions, sortOrder: i }))) },
      },
    });
  }

  console.log("Seed selesai. DEMO DATA — NOT REAL PATIENT DATA.");
  console.log("Login demo (sandi Password123!):");
  console.log("  Admin sistem        : sysadmin@medcore.local  (data master: dokter, obat, poli, opsi, paket resep bersama)");
  console.log("  Petugas pendaftaran : admin@medcore.local");
  console.log("  Perawat             : perawat@medcore.local, perawat2@medcore.local, perawat3@medcore.local");
  console.log("  Pasien              : pasien1@medcore.local");
  console.log("  Dokter:");
  DOCTORS.forEach((d, i) => console.log(`    dokter${i + 1}@medcore.local  ${d.name}  (${departments.find((x) => x.code === d.code)!.name})`));
  console.log("Untuk uji daftar akun pasien baru: buka http://localhost:5173/register (No. RM dibuat otomatis).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

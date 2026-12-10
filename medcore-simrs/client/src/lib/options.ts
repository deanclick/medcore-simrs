import { useEffect, useState } from "react";
import { api } from "./api";

/**
 * Opsi dropdown dari database (tabel MasterOption, diatur admin di menu "Opsi Pilihan").
 * Tidak ada daftar pilihan yang ditulis langsung di kode halaman.
 */
export type OptionMap = Record<string, string[]>;

let cache: OptionMap = {};
let inflight: Record<string, Promise<void>> = {};

async function fetchGroups(groups: string[]) {
  const missing = groups.filter((g) => !(g in cache));
  if (!missing.length) return;
  const key = missing.sort().join(",");
  if (!inflight[key]) {
    inflight[key] = api
      .get("/options", { params: { groups: key } })
      .then((r) => {
        cache = { ...cache, ...r.data };
      })
      .finally(() => {
        delete inflight[key];
      });
  }
  await inflight[key];
}

/** Hapus cache supaya perubahan admin langsung terbaca. */
export function invalidateOptions() {
  cache = {};
}

export function useOptions(...groups: string[]): OptionMap {
  const [map, setMap] = useState<OptionMap>(() => pick(groups));
  const key = groups.join(",");
  useEffect(() => {
    let alive = true;
    fetchGroups(groups)
      .then(() => alive && setMap(pick(groups)))
      .catch(() => void 0);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}

function pick(groups: string[]): OptionMap {
  return Object.fromEntries(groups.map((g) => [g, cache[g] ?? []]));
}

/** Pilihan + nilai lama (kalau nilai tersimpan sudah tidak ada di daftar aktif, tetap ditampilkan supaya tidak hilang). */
export function withCurrent(list: string[] | undefined, current?: string | null) {
  const l = list ?? [];
  return current && !l.includes(current) ? [...l, current] : l;
}

"use client";
/** Guarda no aparelho a pasta escolhida e o último índice lido, para a linha do tempo abrir na hora. */
import type { Moment } from "@/lib/types";
import type { DriveFolder } from "./sync";

const KEY = "dante.drive.v1";

export interface DriveState {
  folder: DriveFolder;
  syncedAt: number;
  moments: Moment[];
}

let state: DriveState | null | undefined;
const subs = new Set<() => void>();

export function readDrive(): DriveState | null {
  if (state === undefined) {
    try {
      state = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      state = null;
    }
  }
  return state ?? null;
}

export function writeDrive(next: DriveState | null) {
  state = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem espaço: segue só na memória */
  }
  subs.forEach((f) => f());
}

export function subscribeDrive(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

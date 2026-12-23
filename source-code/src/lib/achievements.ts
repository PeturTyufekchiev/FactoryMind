import { useEffect, useState } from "react";
import { supabase } from "./auth";
import { deviceStore } from "./consent";

/**
 * Badges for exploring FactoryMind. Earned in this browser at once and, for a
 * signed-in user, kept in the profile so they follow them to other devices.
 * They reward using the app; they never change any calculation.
 */
export const ACHIEVEMENTS = [
  { id: "first-simulation", title: "Първа симулация", text: "Довършете симулация до края." },
  { id: "first-breakdown", title: "Първа авария", text: "Наблюдавайте авария в симулатора." },
  { id: "passport", title: "Паспорт на машина", text: "Отворете паспорта на машина." },
  { id: "first-experiment", title: "Учен в цеха", text: "Сравнете експеримент с базовия сценарий." },
  { id: "live-race", title: "Надпревара", text: "Пуснете две линии една до друга." },
  { id: "night-shift", title: "Нощна смяна", text: "Разгледайте 3D фабриката в тъмна тема." },
  { id: "pdf-report", title: "Отчет за шефа", text: "Изтеглете PDF отчет от симулация." },
  { id: "quick-search", title: "Бърза ръка", text: "Отворете търсенето с Ctrl+K." },
  { id: "presenter", title: "На сцената", text: "Пуснете режима за презентация." },
  { id: "explorer", title: "Изследовател", text: "Посетете шест различни раздела." },
  { id: "two-factor", title: "Заключено двойно", text: "Включете двуфакторен вход." },
] as const;

export type AchievementId = (typeof ACHIEVEMENTS)[number]["id"];
export type Earned = Partial<Record<AchievementId, string>>;

const EVENT = "factorymind:achievement";
const METADATA_KEY = "factorymind_badges_v1";
const known = new Set<string>(ACHIEVEMENTS.map((a) => a.id));
let owner = "guest";
let remote: Earned = {};

const storageKey = () => `factorymind.achievements.v1.${owner}`;

/** Keeps only known badges with a date, whatever was stored before. */
export function cleanEarned(value: unknown): Earned {
  if (!value || typeof value !== "object") return {};
  const result: Earned = {};
  for (const [id, at] of Object.entries(value as Record<string, unknown>))
    if (known.has(id) && typeof at === "string") result[id as AchievementId] = at;
  return result;
}

/** Earliest date wins when two devices earned the same badge. */
export function mergeEarned(a: Earned, b: Earned): Earned {
  const result: Earned = { ...a };
  for (const [id, at] of Object.entries(b) as [AchievementId, string][])
    if (!result[id] || at < result[id]!) result[id] = at;
  return result;
}

export function readEarned(): Earned {
  let local: Earned = {};
  try {
    local = cleanEarned(JSON.parse(deviceStore.getItem(storageKey()) ?? "{}"));
  } catch {
    local = {};
  }
  return mergeEarned(local, remote);
}

/** Who earns badges now; called when the signed-in user changes. */
export function setAchievementOwner(userId: string | null, metadata?: unknown) {
  owner = userId ?? "guest";
  remote = cleanEarned(metadata);
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function unlock(id: AchievementId) {
  const earned = readEarned();
  if (earned[id]) return;
  const next = { ...earned, [id]: new Date().toISOString() };
  try {
    deviceStore.setItem(storageKey(), JSON.stringify(next));
  } catch {
    /* Private mode: the badge still shows for this visit. */
  }
  remote = next;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
  if (supabase && owner !== "guest")
    void supabase.auth
      .updateUser({ data: { [METADATA_KEY]: next } })
      .catch(() => {
        /* Kept locally; synced with the next badge. */
      });
}

/** Six different sections visited earns the explorer badge. */
export function notePageVisit(page: string) {
  const key = `factorymind.visited.v1.${owner}`;
  try {
    const seen = new Set<string>(JSON.parse(deviceStore.getItem(key) ?? "[]"));
    seen.add(page);
    deviceStore.setItem(key, JSON.stringify([...seen]));
    if (seen.size >= 6) unlock("explorer");
  } catch {
    /* Without storage the badge waits. */
  }
}

export function useEarned() {
  const [earned, setEarned] = useState<Earned>(() => readEarned());
  useEffect(() => {
    const update = () => setEarned(readEarned());
    window.addEventListener(EVENT, update);
    return () => window.removeEventListener(EVENT, update);
  }, []);
  return earned;
}

/** How long the toast stays, and how long it takes to fade away. */
const TOAST_MS = 4200,
  FADE_MS = 450;

/** The badge just earned, for a short toast that fades out at the end. */
export function useNewAchievement() {
  const [latest, setLatest] = useState<{
    id: AchievementId;
    leaving: boolean;
  } | null>(null);
  useEffect(() => {
    let fade = 0,
      hide = 0;
    const show = (event: Event) => {
      const id = (event as CustomEvent<AchievementId | undefined>).detail;
      if (!id) return;
      setLatest({ id, leaving: false });
      window.clearTimeout(fade);
      window.clearTimeout(hide);
      fade = window.setTimeout(
        () => setLatest((current) => current && { ...current, leaving: true }),
        TOAST_MS - FADE_MS,
      );
      hide = window.setTimeout(() => setLatest(null), TOAST_MS);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, []);
  return latest;
}

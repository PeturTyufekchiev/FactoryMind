import type { MachineConfig } from "./simulation";
export function equipmentMode(machine: MachineConfig) {
  return machine.equipmentMode ?? (machine.model?.trim() ? "exact" : "generic");
}
export function genericSignature(machines: MachineConfig[]) {
  return JSON.stringify(
    machines
      .filter((m) => equipmentMode(m) === "generic")
      .map((m) => [m.id, m.rate, m.buffer, m.mtbfMinutes, m.repairMinutes]),
  );
}
export const manualLimit = 2 * 1024 * 1024;
export async function readManual(file: File) {
  if (file.size > manualLimit)
    throw Error("Ръководството трябва да е до 2 MB.");
  if (!file.name.toLowerCase().endsWith(".pdf"))
    throw Error("Качете PDF файл.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw Error("Файлът не е валиден PDF документ.");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return {
    title: file.name.slice(0, 180),
    content: btoa(binary),
    size: bytes.length,
  };
}

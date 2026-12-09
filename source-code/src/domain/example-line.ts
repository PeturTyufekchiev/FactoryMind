/**
 * Example line for a new company: four stations with one clear bottleneck,
 * occasional stops and a little scrap, so the first simulation shows real flow.
 * These are illustrative assumptions, not measurements.
 */
export const exampleStations = [
  { name: "Подготовка", rate: 12, buffer: 15, mtbfMinutes: 240, repairMinutes: 6 },
  { name: "Обработка", rate: 10, buffer: 10, mtbfMinutes: 180, repairMinutes: 8 },
  { name: "Сглобяване", rate: 8, buffer: 10, mtbfMinutes: 150, repairMinutes: 10 },
  { name: "Контрол и опаковане", rate: 11, buffer: 0, mtbfMinutes: 300, repairMinutes: 5 },
];

export function machineSearch(manufacturer: string, model: string) {
  const identity = [manufacturer.trim(), model.trim()]
    .filter(Boolean)
    .join(" ");
  if (!model.trim()) return [];
  const queries = [
    ["Ръководство за работа", `"${identity}" operating manual filetype:pdf`],
    [
      "Технически характеристики",
      `"${identity}" manufacturer specifications datasheet`,
    ],
    [
      "Поддръжка и безопасност",
      `"${identity}" maintenance safety instructions manual`,
    ],
  ];
  return queries.map(([title, query]) => ({
    title,
    google: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    bing: `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
  }));
}

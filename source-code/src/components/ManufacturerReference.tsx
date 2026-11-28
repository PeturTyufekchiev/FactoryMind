import catalog from "../generated/machine-catalog.json";
import { Note } from "./ui";
export function ManufacturerReference({
  manufacturer,
  model,
}: {
  manufacturer: string;
  model: string;
}) {
  const normalize = (v: string) =>
    v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const reference = catalog.find(
    (r) =>
      normalize(r.manufacturer) === normalize(manufacturer) &&
      (normalize(r.model).includes(normalize(model)) ||
        normalize(model).includes(normalize(r.model))) &&
      model.trim(),
  );
  if (!reference) return null;
  return (
    <div className="manufacturer-reference">
      <span className="badge">Каталожна референция · проверен източник</span>
      <h3>
        {reference.manufacturer} {reference.model}
      </h3>
      <p className="micro">{reference.facts}</p>
      <a
        className="button subtle"
        href={reference.url}
        target="_blank"
        rel="noreferrer"
      >
        Документ от производителя ↗
      </a>
      <Note>
        Това е каталог или продуктова страница, не сервизна инструкция. Не
        доказва притежание, конфигурация или реален капацитет на фирмената
        линия. Демонстрационните паспорти са обозначени с DEMO.
      </Note>
    </div>
  );
}

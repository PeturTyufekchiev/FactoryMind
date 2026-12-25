import catalog from "../generated/machine-catalog.json";
import { sameName } from "../domain/equipment";
import { Note } from "./ui";
export function ManufacturerReference({
  manufacturer,
  model,
}: {
  manufacturer: string;
  model: string;
}) {
  const reference = catalog.find(
    (r) =>
      sameName(manufacturer, r.manufacturer) &&
      sameName(model, r.model),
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

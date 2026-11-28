import { ExternalLink, BookOpen } from "lucide-react";
import { machineSearch } from "../domain/machine-search";
export function MachineResources({
  manufacturer,
  model,
}: {
  manufacturer: string;
  model: string;
}) {
  const links = machineSearch(manufacturer, model);
  return (
    <div className="machine-resources">
      <strong>
        <BookOpen size={14} /> Документация за машината
      </strong>
      {links.length ? (
        <>
          <p>
            Търсенето е подготвено за{" "}
            <b>
              {manufacturer} {model}
            </b>
            . Изберете заявка; резултатите се отварят в нов таб.
          </p>
          <div className="machine-resource-links">
            {links.map((link) => (
              <div key={link.title}>
                <span>{link.title}</span>
                <a href={link.google} target="_blank" rel="noopener noreferrer">
                  Google <ExternalLink size={12} />
                </a>
                <a href={link.bing} target="_blank" rel="noopener noreferrer">
                  Bing <ExternalLink size={12} />
                </a>
              </div>
            ))}
          </div>
          <small>
            Това са заявки за търсене, не проверени ръководства. Проверете
            точния модел, версията и официалния източник. Инструкциите за
            безопасност не се заменят с AI резюме.
          </small>
        </>
      ) : (
        <p>
          Въведете точен модел, за да подготвим търсене на ръководства.
          Производителят прави резултатите по-точни.
        </p>
      )}
    </div>
  );
}

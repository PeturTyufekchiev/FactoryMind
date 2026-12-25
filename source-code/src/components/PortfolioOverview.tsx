import { expandInto } from "../lib/motion";
import {
  ArrowUpRight,
  Check,
  Factory,
  Boxes,
  Lightbulb,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { roleLabels } from "../lib/auth";
import type { Business } from "../lib/businesses";
export function PortfolioOverview({
  businesses,
  active,
  onSelect,
}: {
  businesses: Business[];
  active: string;
  onSelect: (id: string) => void;
}) {
  if (businesses.length < 2) return null;
  return (
    <section
      className="portfolio-overview"
      aria-label="Общ преглед на нашите фабрики"
    >
      <div className="portfolio-heading">
        <div>
          <span className="eyebrow">ВАШЕТО ПРОИЗВОДСТВЕНО ПОРТФОЛИО</span>
          <h2>
            Един поглед. <span>{businesses.length} производства.</span>
          </h2>
          <p>Изберете фабрика за нейните данни и симулации.</p>
        </div>
        <span className="badge">
          <ShieldCheck size={12} /> Само вашите бизнеси
        </span>
      </div>
      <div className="portfolio-grid">
        {businesses.map((b) => {
          const Icon =
            b.profile.productVisual === "led-bulb"
              ? Lightbulb
              : b.profile.id === "verde-pack"
                ? Boxes
                : Factory;
          return (
            <button
              key={b.id}
              className={`portfolio-card ${b.profile.id === active ? "selected" : ""}`}
              aria-pressed={b.profile.id === active}
              onClick={(e) =>
                b.profile.id === active
                  ? undefined
                  : expandInto(
                      "factory-workspace",
                      () => onSelect(b.profile.id),
                      e.currentTarget,
                    )
              }
            >
              <div className="portfolio-card-top">
                <span className="portfolio-symbol">
                  <Icon size={22} />
                </span>
                <span className="portfolio-access">{roleLabels[b.role]}</span>
                {b.profile.id === active ? (
                  <span className="portfolio-open">
                    <Check size={14} /> Отворена
                  </span>
                ) : (
                  <ArrowUpRight size={17} />
                )}
              </div>
              <strong>{b.profile.name}</strong>
              <p>{b.profile.product}</p>
              <div className="portfolio-card-flow" aria-hidden="true">
                {b.profile.baseline.machines.slice(0, 8).map((m, i) => (
                  <span key={m.id} style={{ animationDelay: `${i * 0.1}s` }} />
                ))}
              </div>
              <footer>
                <span>
                  <Layers3 size={12} />
                  {b.profile.baseline.machines.length}{" "}
                  {b.profile.baseline.machines.length === 1 ? "станция" : "станции"}
                </span>
                <span>
                  {b.profile.source.kind === "synthetic"
                    ? "Синтетично демо"
                    : b.profile.source.kind === "measured"
                      ? "Реални измервания"
                      : "Собствени данни"}
                </span>
              </footer>
            </button>
          );
        })}
      </div>
    </section>
  );
}

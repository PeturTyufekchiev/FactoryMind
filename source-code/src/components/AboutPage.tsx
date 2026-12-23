import { useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Mail,
  ChartNoAxesCombined,
  Factory,
  FlaskConical,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { PageHeading } from "./HistoricalPages";

/** Where people reach the FactoryMind owners. */
export const CONTACT_EMAIL = "factorymind11@gmail.com";

function ContactCard() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className="about-contact" aria-labelledby="about-contact-title">
      <span className="about-contact-icon" aria-hidden="true">
        <Mail size={24} />
      </span>
      <div>
        <h2 id="about-contact-title">Връзка с нас</h2>
        <p>
          Въпрос, идея или проблем с FactoryMind? Пишете на екипа, който
          създава и поддържа приложението.
        </p>
        <div className="about-contact-actions">
          <a
            className="button primary"
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("FactoryMind")}`}
          >
            <Mail size={15} /> {CONTACT_EMAIL}
          </a>
          <button
            type="button"
            className="button subtle"
            onClick={() => void copy()}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}{" "}
            {copied ? "Копирано" : "Копирай имейла"}
          </button>
        </div>
      </div>
    </section>
  );
}

const pillars = [
  {
    icon: ChartNoAxesCombined,
    title: "Разбирате загубите",
    text: "Смените, престоите и качеството се превръщат в ясни показатели: ефективност, наличност, производителност и брак.",
  },
  {
    icon: Factory,
    title: "Виждате линията в движение",
    text: "Симулаторът показва в 2D и 3D как материалът тече между машините и какво става при авария.",
  },
  {
    icon: FlaskConical,
    title: "Проверявате идеи без риск",
    text: "В Scenario Lab сравнявате промяна с базовия сценарий, преди да я опитате в реалния цех.",
  },
  {
    icon: Wrench,
    title: "Поддържате машините",
    text: "Паспорти, ръководства и сервизна история на едно място за всяка машина.",
  },
];

const principles = [
  {
    icon: ShieldCheck,
    title: "Хипотезата е хипотеза",
    text: "Всеки симулационен резултат е отбелязан като модел, не като измерване. Решенията остават ваши.",
  },
  {
    icon: LockKeyhole,
    title: "Вашите данни са ваши",
    text: "Всяка фирма вижда само своите данни. Конзолата на платформата не показва производствените ви записи.",
  },
  {
    icon: BookOpen,
    title: "Изчисленията са прозрачни",
    text: "Методологията описва всяка формула и допускане, за да можете да проверите откъде идва всяко число.",
  },
];

/** What FactoryMind is for and the promises it keeps. */
export function AboutPage() {
  return (
    <div className="about-page">
      <PageHeading
        eyebrow="ЗА НАС"
        title="FactoryMind"
        description="Производствена лаборатория за малки и средни фабрики: от данните към проверено решение."
      />
      <section className="about-hero">
        <span className="about-hero-mark" aria-hidden="true">
          <Factory size={34} />
        </span>
        <div>
          <h2>Симулирайте. Анализирайте. Оптимизирайте.</h2>
          <p>
            FactoryMind помага на производствени екипи да видят къде се губи
            време и продукция и да проверят промяна в модел, преди да я
            направят в цеха.
          </p>
        </div>
      </section>
      <h2 className="about-heading">Какво правите с FactoryMind</h2>
      <div className="about-grid">
        {pillars.map(({ icon: Icon, title, text }) => (
          <article key={title} className="about-card">
            <span className="about-card-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
      <h2 className="about-heading">Нашите принципи</h2>
      <div className="about-grid principles">
        {principles.map(({ icon: Icon, title, text }) => (
          <article key={title} className="about-card">
            <span className="about-card-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
      <ContactCard />
      <section className="about-footer">
        <Sparkles size={18} aria-hidden="true" />
        <p>
          FactoryMind 1.0 · Производствени анализи и симулации. Създадено в
          България.
        </p>
        <p className="legal-links">
          <a href="/licenses/THIRD-PARTY.txt" target="_blank" rel="noopener">
            Софтуерни лицензи
          </a>
        </p>
      </section>
    </div>
  );
}

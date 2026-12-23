import type { ComponentType } from "react";
import {
  Award,
  BadgeCheck,
  FileDown,
  FlaskConical,
  Moon,
  Presentation,
  Search,
  ShieldCheck,
  Siren,
  Swords,
  Compass,
  Cpu,
} from "lucide-react";
import {
  ACHIEVEMENTS,
  useEarned,
  useNewAchievement,
  type AchievementId,
} from "../lib/achievements";
import { uiLocale } from "../i18n/translate";
import { Collapsible } from "./ManualEntry";
import { Panel } from "./ui";

const icons: Record<AchievementId, ComponentType<{ size?: number }>> = {
  "first-simulation": BadgeCheck,
  "first-breakdown": Siren,
  passport: Cpu,
  "first-experiment": FlaskConical,
  "live-race": Swords,
  "night-shift": Moon,
  "pdf-report": FileDown,
  "quick-search": Search,
  presenter: Presentation,
  explorer: Compass,
  "two-factor": ShieldCheck,
};

/** All badges with progress; earned ones in colour, the rest waiting. */
export function AchievementsPanel() {
  const earned = useEarned();
  const count = ACHIEVEMENTS.filter((a) => earned[a.id]).length;
  const share = count / ACHIEVEMENTS.length;
  return (
    <Panel
      title="Значки и напредък"
      action={
        <span className="badge">
          {count} / {ACHIEVEMENTS.length}
        </span>
      }
    >
      <div className="achievement-progress" aria-hidden="true">
        <i style={{ width: `${share * 100}%` }} />
      </div>
      <Collapsible title="Всички значки" count={ACHIEVEMENTS.length}>
      <div className="achievement-grid">
        {ACHIEVEMENTS.map((achievement) => {
          const Icon = icons[achievement.id];
          const at = earned[achievement.id];
          return (
            <article
              key={achievement.id}
              className={`achievement ${at ? "earned" : ""}`}
              aria-label={`${achievement.title}: ${at ? "получена" : "още не е получена"}`}
            >
              <span className="achievement-icon" aria-hidden="true">
                <Icon size={20} />
              </span>
              <strong>{achievement.title}</strong>
              <small>
                {at
                  ? new Date(at).toLocaleDateString(uiLocale(), {
                      dateStyle: "medium",
                    })
                  : achievement.text}
              </small>
            </article>
          );
        })}
      </div>
      </Collapsible>
    </Panel>
  );
}

/** A short note in the corner when a badge is earned. */
export function AchievementToast() {
  const latest = useNewAchievement();
  const achievement = ACHIEVEMENTS.find((a) => a.id === latest?.id);
  if (!achievement) return null;
  const Icon = icons[achievement.id];
  return (
    <div
      className={`achievement-toast ${latest?.leaving ? "leaving" : ""}`}
      role="status"
      key={achievement.id}
    >
      <span className="achievement-icon" aria-hidden="true">
        <Icon size={20} />
      </span>
      <div>
        <small>
          <Award size={12} aria-hidden="true" /> Нова значка
        </small>
        <strong>{achievement.title}</strong>
      </div>
    </div>
  );
}

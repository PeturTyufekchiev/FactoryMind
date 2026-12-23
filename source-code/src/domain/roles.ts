import type { Role } from "../lib/auth";

const RANK: Record<Role, number> = { operator: 0, editor: 1, administrator: 2 };

export const roleRank = (role: Role) => RANK[role];

/** What each role can do in the app, in the words a member reads. */
const ABILITIES: Array<{ text: string; from: Role }> = [
  { text: "Въвеждане на смени: произведени, брак и престой", from: "operator" },
  { text: "Пускане на симулации и работа в Scenario Lab", from: "operator" },
  { text: "Запазване на собствени сценарии и експерименти", from: "operator" },
  { text: "Преглед на анализите, отчетите и паспортите на машините", from: "operator" },
  { text: "Промяна на подредбата на линията в grid редактора", from: "editor" },
  { text: "Предложения за профила на фабриката към администратора", from: "editor" },
  { text: "Предложения за базата на фирмата към администратора", from: "editor" },
  { text: "Запазване на базата на фирмата и одобряване на предложения", from: "administrator" },
  { text: "Управление на екипа, поканите и ролите", from: "administrator" },
  { text: "Финансовият раздел", from: "administrator" },
  { text: "Импорт на данни и настройки на фабриката", from: "administrator" },
];

export function roleAbilities(role: Role) {
  return ABILITIES.filter((a) => RANK[role] >= RANK[a.from]).map((a) => a.text);
}

/** A promotion lists what was added; a demotion what was taken away. */
export function roleChange(from: Role, to: Role) {
  const before = new Set(roleAbilities(from));
  const after = new Set(roleAbilities(to));
  return {
    promoted: RANK[to] > RANK[from],
    gained: [...after].filter((a) => !before.has(a)),
    lost: [...before].filter((a) => !after.has(a)),
  };
}

export function isRole(value: unknown): value is Role {
  return value === "operator" || value === "editor" || value === "administrator";
}

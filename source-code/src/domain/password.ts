export const MIN_PASSWORD_LENGTH = 8;
// Unicode classes so Cyrillic letters count the same as Latin ones.
export const PASSWORD_RULES = [
  {
    id: "length",
    label: `Минимум ${MIN_PASSWORD_LENGTH} символа`,
    test: (p: string) => Array.from(p).length >= MIN_PASSWORD_LENGTH,
  },
  { id: "lower", label: "Малка буква", test: (p: string) => /\p{Ll}/u.test(p) },
  { id: "upper", label: "Главна буква", test: (p: string) => /\p{Lu}/u.test(p) },
  { id: "digit", label: "Цифра", test: (p: string) => /\p{Nd}/u.test(p) },
  {
    id: "symbol",
    label: "Символ (напр. ! ? # -)",
    test: (p: string) => /[^\p{L}\p{N}\s]/u.test(p),
  },
] as const;
// bcrypt ignores everything after 72 bytes; a Cyrillic letter takes two.
export const MAX_PASSWORD_BYTES = 72;
export const WEAK_PASSWORD_MESSAGE =
  "Паролата е твърде слаба. Изпълнете всички изисквания под полето.";
export function missingPasswordRules(password: string) {
  return PASSWORD_RULES.filter((rule) => !rule.test(password));
}
export function validateNewPassword(
  password: string,
  confirmation?: string,
): string | null {
  const missing = missingPasswordRules(password);
  if (missing.length)
    return `Паролата трябва да съдържа: ${missing.map((rule) => rule.label.toLowerCase()).join(", ")}.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES)
    return "Паролата е твърде дълга: до 72 латински или 36 кирилски знака.";
  if (confirmation !== undefined && !confirmation)
    return "Потвърдете новата парола.";
  if (confirmation !== undefined && password !== confirmation)
    return "Паролите не съвпадат.";
  return null;
}

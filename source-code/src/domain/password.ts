export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_LENGTH_MESSAGE =
  "Паролата трябва да съдържа минимум 8 символа.";
export function validateNewPassword(
  password: string,
  confirmation?: string,
): string | null {
  if (Array.from(password).length < MIN_PASSWORD_LENGTH)
    return PASSWORD_LENGTH_MESSAGE;
  if (confirmation !== undefined && !confirmation)
    return "Потвърдете новата парола.";
  if (confirmation !== undefined && password !== confirmation)
    return "Паролите не съвпадат.";
  return null;
}

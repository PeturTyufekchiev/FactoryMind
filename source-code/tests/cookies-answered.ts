/** Every test starts with the cookies accepted, so the card covers nothing; cookies.spec.ts starts without an answer. */
export const cookiesAnswered = (baseURL: string) => ({
  cookies: [],
  origins: [
    {
      origin: new URL(baseURL).origin,
      localStorage: [
        {
          name: "factorymind.consent.v1",
          value: JSON.stringify({ prefs: true, badges: true }),
        },
      ],
    },
  ],
});

/** Field rules used by both the form (for early feedback) and the server (as the authority). */

export const NAME_MAX = 80;
export const EMAIL_MAX = 254;

export function nameError(value: string): string | null {
  const name = value.trim();
  if (!name) return "Enter your name so we know who to expect.";
  if (name.length > NAME_MAX) return `Keep your name under ${NAME_MAX} characters.`;
  if (/[\u0000-\u001f\u007f]/.test(name)) return "Remove line breaks or hidden characters.";
  return null;
}

export function emailError(value: string): string | null {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) {
    return "Enter an email like asha@example.com.";
  }
  return null;
}

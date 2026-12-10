// Règles de validation partagées entre les formulaires (retour immédiat)
// et les endpoints API (contrôle de référence côté serveur).

/**
 * Numéros locaux acceptés par pays (avec ou sans indicatif) :
 * Togo 8 chiffres (90 00 00 00), Bénin 10 chiffres depuis 2024 (01 90 00 00 00) ou 8 chiffres (ancien
 * format), Ghana 10 chiffres avec le 0 (024 000 0000) ou 9 sans. Tout numéro international E.164 est accepté.
 */
const LOCAL_PHONE: Record<string, RegExp> = {
  TG: /^(\+228|00228)?[279]\d{7}$/,
  BJ: /^(\+229|00229)?(01\d{8}|\d{8})$/,
  GH: /^(\+233|00233)?0?[235]\d{8}$/,
};

export function isValidPhone(value: string, country = 'TG'): boolean {
  const digits = value.replace(/[\s.\-()]/g, '');
  // Autres pays : numéro local de 7 à 11 chiffres, ou international.
  return (LOCAL_PHONE[country] ?? /^0?\d{7,11}$/).test(digits) || /^(\+|00)[1-9]\d{7,14}$/.test(digits);
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function clean(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

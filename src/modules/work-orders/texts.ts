import { useTranslation } from 'react-i18next';

/** What the server sent, in the user's language. Later versions of it may send values the app has no text for; those show as they are. */
export function useTexts() {
  const { t, i18n } = useTranslation('work-orders');
  const known = (group: 'status' | 'priority' | 'fulfillment' | 'kind' | 'event' | 'field' | 'system', value: string) => {
    const key = `work-orders:${group}.${value}`;
    return i18n.exists(key) ? t(key) : value;
  };
  return {
    known,
    /** A calendar day without a time, YYYY-MM-DD; it is the same day in every time zone. */
    day: (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' }),
    time: (at: string) => new Date(at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
  };
}

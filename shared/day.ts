// Every date is a day in Bolivia, wherever the server runs, so the chat and the document name the same one.

const day = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'America/La_Paz' });

export function formatDay(date: Date): string {
  return day.format(date);
}

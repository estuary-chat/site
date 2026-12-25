/* Times are minutes since 1970, shown in the time zone of whoever looks. */
const at = (minutes: number) => new Date(minutes * 60_000);
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export const day = (minutes: number) => dayFormat.format(at(minutes));
export const time = (minutes: number) => timeFormat.format(at(minutes));
export const weekday = (minutes: number) => weekdayFormat.format(at(minutes));
export const date = (minutes: number) => at(minutes).getDate();
export const range = (from: number, to: number) => `${day(from)}, ${timeFormat.formatRange(at(from), at(to))}`;
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
/** Minutes past midnight, here. */
export const ofDay = (minutes: number) => at(minutes).getHours() * 60 + at(minutes).getMinutes();

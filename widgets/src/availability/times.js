/* Times are minutes since 1970, shown in the time zone of whoever looks. */
const at = (minutes) => new Date(minutes * 60_000);
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export const day = (minutes) => dayFormat.format(at(minutes));
export const time = (minutes) => timeFormat.format(at(minutes));
export const weekday = (minutes) => weekdayFormat.format(at(minutes));
export const date = (minutes) => at(minutes).getDate();
export const range = (from, to) => `${day(from)}, ${timeFormat.formatRange(at(from), at(to))}`;
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
/** Minutes past midnight, here. */
export const ofDay = (minutes) => at(minutes).getHours() * 60 + at(minutes).getMinutes();

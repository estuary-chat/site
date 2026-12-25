/*
 * The app's colours. The widget API only says "light" or "dark"; Estuary can also give its whole
 * colour scheme: these Material 3 roles in this order, six hex digits each, separated by dots. It
 * comes in the address (the `colors` value), and next to `name` in `theme_change` when it changes
 * while the widget is open. Without it the widgets have Estuary's own orange (app.css).
 */
/** What it's called in the address, after a `$`, and in `theme_change`. */
export const COLORS = 'chat.estuary.client_colors';

export const ROLES = [
	'primary', 'on-primary', 'primary-container', 'on-primary-container',
	'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
	'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
	'error', 'on-error', 'error-container', 'on-error-container',
	'surface', 'on-surface', 'on-surface-variant', 'outline', 'outline-variant',
	'surface-container-lowest', 'surface-container-low', 'surface-container',
	'surface-container-high', 'surface-container-highest',
	'inverse-surface', 'inverse-on-surface', 'inverse-primary'
];

export function parseColors(text?: string | null) {
	const colors = text?.split('.') ?? [];
	return colors.length === ROLES.length && colors.every((color) => /^[0-9a-f]{6}$/i.test(color)) ? colors : null;
}

export function applyTheme(element: HTMLElement, { theme, colors }: { theme?: string | null; colors?: string | null } = {}) {
	const system = matchMedia('(prefers-color-scheme: dark)');
	const set = () => (element.dataset.theme = (theme ? /dark|black/i.test(theme) : system.matches) ? 'dark' : 'light');
	set();
	if (!theme) system.addEventListener('change', set);
	const scheme = parseColors(colors);
	ROLES.forEach((role, i) => {
		if (scheme) element.style.setProperty(`--${role}`, `#${scheme[i]}`);
		else element.style.removeProperty(`--${role}`);
	});
}

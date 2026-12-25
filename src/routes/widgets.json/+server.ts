import { GROUPS, addressFor } from '#widgets/catalog.ts';
import icons from '#widgets/src/lib/icons.ts';
import type { RequestHandler } from './$types';

/*
 * The library for the app, which lists it in Add widget (from 0.10.0). Apps people have installed
 * read these fields, so none may be renamed or removed; new ones are fine.
 */
export const prerender = true;

const site = 'https://estuary.devs.surf';

export const GET: RequestHandler = () =>
	Response.json({
		groups: GROUPS.map((group) => ({
			title: group.title,
			widgets: group.widgets.map(({ name, title, about, players, icon }) => ({
				name,
				title,
				about,
				// Left out for what isn't a game.
				players,
				// The path itself, drawn in Icon.svelte's box (0 -960 960 960).
				icon: icons[icon],
				address: addressFor(name, site),
				page: `${site}/widgets/${name}?try`
			}))
		}))
	});

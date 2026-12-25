/*
 * The six seats, around the board: colour, what's drawn on it, and a shape of its own, so they
 * aren't told apart by colour alone. The same in every theme.
 */
export const COLORS: [fill: string, ink: string, shape: string][] = [
	['#e5484d', '#fff', 'M0-6 5.700 4.200H-5.700z'],
	['#2f9e5f', '#fff', 'M-4.500-4.500h9v9h-9z'],
	['#ffb91f', '#4a3200', 'M0-6 6 0 0 6-6 0z'],
	['#2f7de1', '#fff', 'M0-5a5 5 0 1 1 0 10A5 5 0 1 1 0-5z'],
	['#8e4ec6', '#fff', 'M-1.800-6h3.600v4.200H6v3.600H1.800V6h-3.600V1.800H-6v-3.600h4.200z'],
	['#e8590c', '#fff', 'M0-6.500 1.700-2.300 6.200-2 2.700.9 3.800 5.300 0 2.900-3.800 5.300-2.700.9-6.200-2l4.500-.3z']
];

import { boot } from '../lib/boot.ts';
import * as model from './model.ts';
import App from './App.svelte';

boot({ name: 'connect4', title: 'Connect 4', model, App, demo: () => import('./demo.ts') });

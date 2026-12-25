import { boot } from '../lib/boot.ts';
import * as model from './model.ts';
import App from './App.svelte';

boot({ name: 'playlist', title: 'Shared playlist', model, App, demo: () => import('./demo.ts') });

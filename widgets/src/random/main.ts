import { boot } from '../lib/boot.ts';
import * as model from './model.ts';
import App from './App.svelte';

boot({ name: 'random', title: 'Pick at random', model, App, demo: () => import('./demo.ts') });

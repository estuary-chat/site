import { boot } from '../lib/boot.ts';
import * as model from './model.ts';
import App from './App.svelte';

boot({ name: 'wheel', title: 'Spin the wheel', model, App, demo: () => import('./demo.ts') });

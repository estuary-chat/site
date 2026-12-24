import { boot } from '../lib/boot.js';
import * as model from './model.js';
import App from './App.svelte';

boot({ name: 'availability', title: 'Find a time', model, App });

import { boot } from '../lib/boot.js';
import * as model from './model.js';
import App from './App.svelte';

boot({ name: 'connect4', title: 'Connect 4', model, App });

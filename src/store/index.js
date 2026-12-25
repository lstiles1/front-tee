import { proxy } from 'valtio';

const state = proxy({
  intro: true,
  color: '#0F766E', // Deep teal
  isLogoTexture: false,
  isFullTexture: false,
  logoDecal: './threejs.png',
  fullDecal: './threejs.png',
  userChangedColor: false, // Track if user manually changed color
});

export default state;
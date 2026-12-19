/// <reference types="vite/client" />

declare module 'virtual:local-assets' {
  const localAssets: {
    characters: Array<{ label: string; path: string }>;
    skills: Array<{ label: string; path: string }>;
    elements: Array<{ label: string; path: string }>;
    universes: Array<{ label: string; path: string }>;
  };
  export default localAssets;
}

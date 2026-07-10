/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AISSTREAM_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

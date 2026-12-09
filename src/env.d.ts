declare module 'markdown-it-ins' {
  import type { PluginSimple } from 'markdown-it';
  const ins: PluginSimple;
  export default ins;
}

declare namespace App {
  interface Locals {
    user: import('./lib/auth').AuthUser | null;
    session: import('./lib/auth').AuthSession | null;
  }
}

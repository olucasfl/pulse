/** Sem credenciais do Supabase configuradas, o app roda em modo local (banco embutido, sem Docker). */
export const isLocalMode = () => !process.env.NEXT_PUBLIC_SUPABASE_URL;
export const LOCAL_COOKIE = "pulse_local";

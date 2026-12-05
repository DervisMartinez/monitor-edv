/**
 * Centralized Application Configuration & Environment Gateway.
 * 
 * En Expo / React Native, todas las variables destinadas al cliente deben 
 * comenzar con EXPO_PUBLIC_ para ser inyectadas de forma segura en tiempo de compilación.
 * 
 * Las credenciales de servidor (como DATABASE_URL con contraseñas de PostgreSQL)
 * NUNCA deben incluirse en este módulo ni exponerse al bundle cliente.
 */

interface AppConfig {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  API_NINJAS_KEY: string;
  FORMSUBMIT_URL: string;
  FORMSUBMIT_TOKEN: string;
  IP_LOOKUP_URL: string;
  MEDIA_UPLOAD_URL: string;
  IS_PRODUCTION: boolean;
}

const getEnvVar = (key: string, defaultValue: string = ''): string => {
  const value = process.env[key];
  if (!value && __DEV__ && defaultValue === '') {
    console.warn(`[Config Warning] La variable de entorno ${key} no está definida en .env`);
  }
  return value || defaultValue;
};

export const ENV: AppConfig = {
  SUPABASE_URL: getEnvVar('EXPO_PUBLIC_SUPABASE_URL', ''),
  SUPABASE_ANON_KEY: getEnvVar('EXPO_PUBLIC_SUPABASE_ANON_KEY', ''),
  API_NINJAS_KEY: getEnvVar('EXPO_PUBLIC_API_NINJAS_KEY', ''),
  FORMSUBMIT_URL: getEnvVar('EXPO_PUBLIC_FORMSUBMIT_URL', 'https://formsubmit.co/ajax'),
  FORMSUBMIT_TOKEN: getEnvVar('EXPO_PUBLIC_FORMSUBMIT_TOKEN', ''),
  IP_LOOKUP_URL: getEnvVar('EXPO_PUBLIC_IP_LOOKUP_URL', 'https://api.ipify.org?format=json'),
  MEDIA_UPLOAD_URL: getEnvVar('EXPO_PUBLIC_MEDIA_UPLOAD_URL', ''),
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
};

// Freeze para prevenir alteraciones en tiempo de ejecución
Object.freeze(ENV);

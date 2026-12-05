import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const llave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

if (!url || !llave) {
  console.error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (ver .env.example)')
}

export const supabase = createClient(url, llave)

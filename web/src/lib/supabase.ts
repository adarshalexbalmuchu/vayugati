import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { DELHI_ON } from './delhi'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY - copy web/.env.example to web/.env.local and fill it in.',
  )
}

// with Delhi off nothing signs in: the client must not read or renew a sign-in left in this browser
export const supabase = createClient<Database>(url, anonKey, DELHI_ON ? undefined : { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

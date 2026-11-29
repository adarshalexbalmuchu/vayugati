import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { DELHI_ON } from './delhi'

export type Role = 'citizen' | 'field_officer' | 'commander' | 'admin'

export interface Profile {
  role: Role
  wardId: number | null
  wardName: string | null
  /** city_config.id of the profile ward's city (wards.city_id); null when
   *  the profile has no ward. Used to pick the default active city. */
  wardCityId: number | null
}

/** Where each role lands after login. */
export function roleHome(role: Role): string {
  switch (role) {
    case 'field_officer':
      return '/field'
    case 'commander':
    case 'admin':
      return '/command'
    default:
      return '/citizen'
  }
}

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  loading: true,
  signOut: async () => {},
})

async function fetchProfile(userId: string): Promise<Profile> {
  const { data } = await supabase
    .from('profiles')
    .select('role, ward_id, wards(name, city_id)')
    .eq('id', userId)
    .maybeSingle()

  if (!data) {
    // first login: create the profile row (RLS allows self-insert), default citizen.
    // Roles are promoted by an admin in SQL — see README.
    await supabase.from('profiles').insert({ id: userId })
    return { role: 'citizen', wardId: null, wardName: null, wardCityId: null }
  }

  type WardRef = { name: string; city_id: number | null }
  const wardRaw = data.wards as WardRef | WardRef[] | null
  const ward = Array.isArray(wardRaw) ? (wardRaw[0] ?? null) : wardRaw
  return {
    role: data.role as Role,
    wardId: data.ward_id,
    wardName: ward?.name ?? null,
    wardCityId: ward?.city_id ?? null,
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  // False until the saved session has been read. Before this, "no session yet" looked the same as "signed out", so a page opened
  // fresh in a new tab (like the 3D slab) was sent to the sign-in page, which then sent the user to their home page.
  const [sessionRead, setSessionRead] = useState(false)

  useEffect(() => {
    if (!DELHI_ON) {
      setSessionRead(true) // there is no sign-in: everyone is a visitor
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionRead(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      setSessionRead(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // Bug fix (Sept 2026): Supabase's client auto-refreshes the access token
  // on a timer AND re-validates on tab focus/visibility — both fire
  // onAuthStateChange with a brand-new `session` object even when it's the
  // SAME signed-in user, just a refreshed token. This effect used to depend
  // on `session` itself, so every such event (i.e. every tab switch back to
  // this app) re-ran fetchProfile() and flipped `loading` true→false again,
  // which every consumer of useAuth() sees as "reload" — this was the cause
  // of the whole app appearing to refresh whenever the tab regained focus.
  // Depending on the stable user id instead means a token refresh for the
  // same user is a no-op here; only an actual sign-in/sign-out/different-
  // user event (a real id change) re-fetches the profile.
  const userId = session?.user.id ?? null
  useEffect(() => {
    let cancelled = false
    if (!sessionRead) return
    if (!userId) {
      setProfile(null)
      setLoading(false)
      return
    }
    setLoading(true)
    fetchProfile(userId)
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId, sessionRead])

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}

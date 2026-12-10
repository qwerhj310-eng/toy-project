import { redirect } from 'next/navigation'

import { ProfileForm } from '@/components/profile-form'
import { createClient } from '@/lib/supabase/server'

export default async function SettingsPage() {
  const supabase = await createClient()

  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) {
    redirect('/auth/login?next=/settings')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('email, display_name, created_at, updated_at')
    .eq('id', claims.claims.sub)
    .single()

  return (
    <main className="mx-auto w-full max-w-sm p-6">
      <h1 className="mb-4 text-lg font-medium">설정</h1>
      <ProfileForm
        email={profile?.email ?? claims.claims.email ?? ''}
        displayName={profile?.display_name ?? ''}
        userId={claims.claims.sub}
      />
    </main>
  )
}

'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/client'

export function ProfileForm({
  email,
  displayName,
  userId,
}: {
  email: string
  displayName: string
  userId: string
}) {
  const [name, setName] = useState(displayName)
  const [message, setMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const router = useRouter()

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setMessage(null)
    const supabase = createClient()
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: name.trim() || null })
      .eq('id', userId)
    setMessage(error ? '저장하지 못했습니다' : '저장했습니다')
    setIsSaving(false)
    if (!error) router.refresh()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">이메일</Label>
        <Input id="email" value={email} readOnly disabled />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="display-name">표시 이름</Label>
        <Input id="display-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {message && <p className="text-sm">{message}</p>}
      <Button type="submit" disabled={isSaving}>
        {isSaving ? '저장 중...' : '저장'}
      </Button>
    </form>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { LOCAL_MODE } from '@/lib/local-backend'
import { peekPendingRoute } from '@/lib/pendingRoute'
import { useAuth } from '../AuthProvider'
import { PasswordField } from '../PasswordField'
import { ResumeAfterAuth } from '../ResumeAfterAuth'
import { signInSchema, type SignInValues } from '../schemas'

export function SignInPage() {
  const { user, signInWithPassword } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const inviting = peekPendingRoute()?.startsWith('/invite/')

  const passwordForm = useForm<SignInValues>({ resolver: zodResolver(signInSchema) })

  if (user) return <ResumeAfterAuth />

  const onPassword = passwordForm.handleSubmit(async (values) => {
    setError(null)
    const { error: err } = await signInWithPassword(values)
    if (err) {
      setError(err)
    }
    // Navigation happens via <ResumeAfterAuth /> once the session state updates.
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-sans text-h1">Sign in</h1>
        {inviting ? (
          <p className="mt-1 text-body-sm text-muted">
            Sign in or create an account to accept your invitation.
          </p>
        ) : null}
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <form onSubmit={onPassword} className="space-y-4" noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={passwordForm.formState.errors.email?.message}
          {...passwordForm.register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          error={passwordForm.formState.errors.password?.message}
          {...passwordForm.register('password')}
        />
        <Button type="submit" className="w-full" loading={passwordForm.formState.isSubmitting}>
          Sign in
        </Button>
        {!LOCAL_MODE ? (
          <p className="text-center text-body-sm">
            <Link to="/auth/reset" className="text-primary hover:underline">
              Forgot password?
            </Link>
          </p>
        ) : null}
      </form>

      <p className="text-center text-body-sm text-muted">
        New here?{' '}
        <Link to="/auth/sign-up" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  )
}

import { useSignInWithUsernamePasskey, type SignInWithUsernamePasskeyResult, type UsernamePasskeyAutofillError } from '@convex-dev/auth/methods/username-passkey/react'
import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { ChevronsUpDown, LogIn, LogOut } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { localPlaces } from '@/plan/flats'
import { loadPlan, toSaved } from '@/plan/model'

type SignInError = Extract<SignInWithUsernamePasskeyResult, { status: 'error' }>['userError'] | UsernamePasskeyAutofillError

function errorMessage(error: SignInError): string {
  switch (error.error) {
    case 'USERNAME_TOO_SHORT': return `Use at least ${error.minimumLength} characters.`
    case 'USERNAME_TOO_LONG': return `Use at most ${error.maximumLength} characters.`
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE': return 'Remove the spaces around the username.'
    case 'USERNAME_HAS_INVALID_CHARACTERS': return 'Use letters, numbers, dots, dashes or underscores.'
    case 'USERNAME_TAKEN': return 'That username was just taken. Try another.'
    case 'UNKNOWN_CREDENTIAL': return 'That passkey is not linked to an account here.'
    case 'PASSKEY_ALREADY_REGISTERED': return 'This device already has a passkey for that account.'
    case 'CEREMONY_ABORTED': return 'Passkey cancelled.'
    case 'CHALLENGE_EXPIRED': return 'That took too long. Try again.'
    case 'WEBAUTHN_UNSUPPORTED': return 'This browser does not support passkeys.'
    case 'ALREADY_PENDING': return 'Finish the passkey prompt that is already open.'
    case 'PROTOCOL_ERROR':
    case 'OTHER_ERROR': return 'Sign in failed. Try again.'
  }
}

/** The sidebar footer: a sign-in dialog when signed out, the account menu when signed in. */
export function AccountMenu() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const [failed, setFailed] = useState(false)
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {isLoading ? <SidebarMenuButton size="lg" disabled /> : isAuthenticated ? <SignedIn /> : <SignInDialog onImportFailed={() => setFailed(true)} />}
        <Dialog open={failed} onOpenChange={setFailed}>
          <DialogContent>
            <DialogTitle>Could not copy local places</DialogTitle>
            <DialogDescription>Your account was created. Sign out to return to the original places in this browser.</DialogDescription>
          </DialogContent>
        </Dialog>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function SignedIn() {
  const me = useQuery(api.users.me)
  const { signOut } = useAuthActions()
  const name = me?.username ?? 'Account'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" tooltip={name} className="data-[state=open]:bg-sidebar-accent">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised text-sm font-semibold text-accent uppercase">{name[0]}</span>
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate font-medium text-foreground">{name}</span>
            <span className="truncate text-xs text-muted">Places save to this account</span>
          </span>
          <ChevronsUpDown className="size-4 text-muted" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" className="min-w-48">
        <DropdownMenuLabel>Signed in as {name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void signOut()}><LogOut className="size-4 text-muted" aria-hidden="true" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Username plus passkey. A free username creates the account, a taken one signs in to it.
 * A new account starts with copies of the places in this browser.
 */
function SignInDialog({ onImportFailed }: { onImportFailed: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <SidebarMenuButton size="lg" tooltip="Sign in">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised">
            <LogIn className="size-4 text-accent" />
          </span>
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate font-medium text-foreground">Sign in</span>
            <span className="truncate text-xs text-muted">Save places to an account</span>
          </span>
        </SidebarMenuButton>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Save your places</DialogTitle>
        <DialogDescription>New accounts copy your local places. Existing accounts show their own places. Sign out to return to this browser’s copies.</DialogDescription>
        {/* Mounted only while open, so passkey autofill only runs then. */}
        <SignInForm onImportFailed={onImportFailed} />
      </DialogContent>
    </Dialog>
  )
}

function SignInForm({ onImportFailed }: { onImportFailed: () => void }) {
  const { signIn, pending, autofill } = useSignInWithUsernamePasskey(api.auth)
  const copy = useMutation(api.plans.importPlaces)
  const [username, setUsername] = useState('')
  const [error, setError] = useState<SignInError | null>(null)
  const inputId = useId()
  // Autofill reports an abort whenever the field's passkey list closes; that is not worth showing.
  const shown = error ?? (autofill.lastError?.error === 'CEREMONY_ABORTED' ? null : autofill.lastError)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const result = await signIn({ username: username.trim() })
    if (result.status === 'error') setError(result.userError)
    // Signing in replaces the sign-in button with the account menu, which closes this dialog.
    else if (result.flow === 'signUp') {
      try {
        await copy({ places: localPlaces().map(p => ({ name: p.name, plan: toSaved(loadPlan(p._id)) })) })
      } catch {
        // The form unmounts on authentication. Report failure from the account menu.
        onImportFailed()
      }
    }
  }

  return (
    <form onSubmit={submit} className="mt-5">
      <label htmlFor={inputId} className="mb-1.5 block text-sm text-muted">Username</label>
      <Input
        id={inputId}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        autoComplete="username webauthn"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={pending}
      />
      <p role="alert" className="mt-2 min-h-5 text-sm text-warning">{shown && errorMessage(shown)}</p>
      <Button type="submit" className="mt-2 w-full" disabled={pending || username.trim() === ''}>
        {pending ? 'Waiting for your passkey' : 'Continue with a passkey'}
      </Button>
    </form>
  )
}

import { setupConvexAuth } from '@convex-dev/auth/server'
import { setupUsernamePasskey } from '@convex-dev/auth/methods/username-passkey/server'
import { components, internal } from './_generated/api'

// Passkeys are bound to the site that created them. SITE_URL lists the accepted origins, comma
// separated (dev servers move to the next port when one is taken). They must share a hostname.
const origins = (process.env.SITE_URL ?? 'http://localhost:5173').split(',').map((origin) => origin.trim())

const auth = setupConvexAuth({ component: components.auth })
export const { signOut, refreshSession, isAuthenticated } = auth

export const {
  startSignInWithUsernamePasskey,
  startAutofillSignInWithUsernamePasskey,
  finishSignUpWithUsernamePasskey,
  finishSignInWithUsernamePasskey,
} = setupUsernamePasskey(auth, {
  component: components.authPasskey,
  usernameComponent: components.authUsername,
  rpId: new URL(origins[0]).hostname,
  origin: origins,
  rpName: 'Circuit Bench',
}).attachUserCallbacks({ createUser: internal.users.create })

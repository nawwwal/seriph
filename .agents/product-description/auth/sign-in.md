# Sign in

## Summary

Sign in lets a visitor authenticate into their personal Seriph library, create a new email/password account, or request a password reset email. It lives at `/login` and is reached from the landing page `Sign in` and `Get started` links, the public nav bar `Sign in` button, or any signed-out gate prompt on `/search` and `/family/[familyId]`. The active card displays one of three mode headings (`Sign in`, `Create account`, or `Reset password`), email and optional password inputs, a submit button, and footer mode-switch links. Visitors who are already signed in never stay on the form: they see a brief opening splash and are redirected to `/`.

## The simple case

A visitor clicks `Sign in` on the landing page and arrives at `/login`. They type their email address and an 8+ character password into the `Sign in` card and click `Sign in` (or press `Enter`). While Firebase verifies the credentials, the inputs stay editable and the submit button disables and reads `Working`. When authentication succeeds, the card immediately swaps to the centered Seriph opening splash and navigates to `/`, where the user's shelf loads.

If the visitor clicks `Create account` in the footer, the heading and submit button change to `Create account`, and any previous error or notice clears. Submitting creates the account and navigates to `/` (showing the empty welcome state). If they click `Forgot password`, the password field disappears, the submit button changes to `Send reset link`, and submitting displays a green inline notice (`Check your email for a reset link.`) without leaving `/login`.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> arrived : navigate to /login
    arrived --> [*] : leave untouched / Back to landing
    arrived --> editing : type email or password / switch mode
    editing --> arrived : clear fields
    editing --> submitting : submit form (valid HTML5 inputs)
    submitting --> error : Firebase auth error or client validation fail
    submitting --> notice : reset-password succeeds
    submitting --> redirecting : sign-in or create-account succeeds
    error --> editing : edit input or switch mode (clears error)
    notice --> editing : edit input or switch mode (clears notice)
    redirecting --> [*] : lands on /
```

### Arrive

The page renders inside the public `NavBar` shell (wordmark on the left, `ThemeSwitcher` on the right; the `Sign in` nav link is hidden while on `/login`). The browser preloads the `/` route in the background. On arrival while auth state is still resolving, the form is visible immediately with its submit button disabled until auth loading completes. If an already signed-in user arrives at `/login`, the form is replaced by `Opening Seriph...` and the browser replaces `/login` with `/` in history. Neither email nor password is prefilled unless a browser password manager fills them.

### Leave untouched

Leaving via browser Back or clicking the `Seriph` wordmark in the nav bar discards nothing because no draft is stored. No analytics or server record is written.

### Begin acting

Typing the first character into Email or Password or switching mode (`Create account`, `Forgot password`, `Back to sign in`) moves the form into an active editing state. Switching modes clears any visible error or success banner immediately, while preserving whatever text the user already typed into Email and Password.

### While acting

Native HTML5 constraints run on submit (`required` on Email and Password, `type="email"`, `minLength={8}` and `.{8,}` pattern on Password). On submit, client validation trims and checks email and password length, clears prior errors and notices, disables the submit button, and changes its label to `Working`. Email and password fields remain enabled during the request, and `PasswordField` keeps its `Toggle visibility` button active.

### Finish

- **Sign-in / Create-account success:** Firebase persists the auth session locally, the auth state listener updates the user, the form disappears behind the `Opening Seriph...` splash, and the router replaces history with `/`.
- **Reset-password success:** The button returns to `Send reset link`, and a bordered success banner (`Check your email for a reset link.`) appears above the button. The user stays on `/login`.
- **Failure:** Any validation or Firebase error displays in a bordered `alert` banner above the submit button and the button re-enables.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out renders the auth card; signed in renders `Opening Seriph...` and redirects to `/`. | Signing in transitions immediately to `Opening Seriph...` and replaces route with `/`. |
| Auth mode (`sign-in` / `create-account` / `reset-password`) | Always starts in `sign-in`. | Clears error/notice banners, keeps typed email/password, toggles Password field visibility (`reset-password` hides it), updates `autoComplete`. |
| Theme & viewport | Uses active `data-theme` from `localStorage`; card centers inside `max-w-md`. | Changing theme via `ThemeSwitcher` repaints card borders, ink, and paper immediately. |
| Keyboard shortcuts | `Tab` moves across Email, Password, Submit, mode buttons. | `Enter` inside Email or Password submits the form when valid. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | No effect. | No effect (does not cancel an in-flight auth request). |
| Browser back or forward | Returns to previous page (`/`, `/search`, etc.). | Navigates away immediately; if sign-in completes concurrently in background, session still persists on next visit. |
| Reload | Reloads `/login` in default `sign-in` mode; clears typed fields. | Aborts in-flight UI wait and reloads `/login`; if Firebase already completed sign-in before unload, user redirects to `/`. |
| Tab or window closed | Closes cleanly; nothing saved. | Closes cleanly; in-flight network request aborts unless already persisted by Firebase. |
| Navigation away via in-app link | Clicking `Seriph` wordmark navigates to `/`. | Navigates to `/`; if auth succeeds right after, `/` switches from Landing to Shelf. |
| Network lost mid-request | No effect until submit. | Firebase rejects with a network error; error banner displays and button re-enables. |
| Request fails or times out | No effect. | Mapped error message displays in the alert banner; user remains on `/login` with inputs intact. |
| Session expires | No effect (visitor is already signed out). | No effect. |
| Same library changed in another tab | No effect while signed out; if another tab signs in, Firebase broadcasts auth and redirects `/login` to `/`. | Same: concurrent sign-in in another tab redirects to `/`. |
| Window loses focus | No effect; typed fields remain. | No effect; request continues. |

## Interactions with other systems

**Permissions and auth.** `/login` is the sole public credential entry point. Only email/password authentication and password reset are supported; there is no OAuth popup.

**URL and navigation state.** Mode (`sign-in`, `create-account`, `reset-password`) is local component state, not in the URL. Redirect uses `router.replace('/')` so pressing Back from the shelf does not bounce back to `/login`.

**Cache and offline.** No font library cache is read or written while signed out. Signing out elsewhere clears per-user IndexedDB and memory caches before returning here.

**Undo and destructive actions.** No interaction.

**Notifications and status.** Errors render in an inline `role="alert"` banner; password reset confirmation renders in an inline `role="status"` banner.

**Theming and visual tokens.** Uses `--paper`, `--ink`, `--danger`, `--success`, `--radius`, `.rule`, and `theme-focus-ring` across `@ui-sdk/react` `Field` / `FieldLabel`, `TextInput`, `PasswordField`, and `Button`.

**Accessibility and keyboard.** Fields wrap `@ui-sdk/react/field` (`Field` + `FieldLabel`) around `TextInput` (`Email`) and `PasswordField` (`@ui-sdk/react/password-input`, `Password`) with a `Toggle visibility` (`Eye` / `EyeOff`) button; error uses `role="alert"`; reset notice uses `role="status"`.

**Performance and responsiveness.** Prefetches `/` on mount so post-login navigation is immediate.

## Edge cases

- **No inline reset-to-sign-in handoff:** After sending a reset link, the notice stays until the user clicks `Back to sign in`.
- **Disabled submit during initial auth check:** If Firebase Auth initialization is slow on cold load, the submit button stays disabled until `authLoading` resolves, even though fields can already be typed into.
- **Mode not preserved on reload:** Refreshing in `Create account` or `Forgot password` resets to `Sign in`.

## Open questions and verification

- Run a live manual pass on signed-out `/login` to verify `Create account`, `Forgot password` reset-link delivery, and gated-route return flows end to end.
- Confirm exact mapped messages returned by `mapFirebaseAuthError` for wrong password, existing email, invite-list beta denial, and offline network failures in the running app.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).

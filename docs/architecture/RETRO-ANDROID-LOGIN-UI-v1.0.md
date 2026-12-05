# RETRO Android Login Interface Specification v1.0

**Status:** Approved visual direction; native source baseline committed; runtime verification pending  
**Application:** RETRO AI Engineering for Android  
**Package:** `com.retro.aios`  
**Authentication:** Existing AI Engineering OS Clerk development instance  
**Client:** Native Kotlin + Jetpack Compose

## 1. Product decision

The Android login interface is a separate, native RETRO-branded experience. It is not part of, embedded in, or visually dependent on the AIOS main Web application.

The Android app opens to its own login screen. After successful authentication it navigates to the native RETRO workspace.

The AIOS main Web application remains a separate browser experience, with its own Web login and Web workspace. Both clients share the same Clerk identity, AIOS backend, authorization policy, and application data.

This is a separation of user experiences, not a separation of accounts or security boundaries.

## 2. Brand direction

- Product wordmark: **RETRO**
- Supporting descriptor: **AI Engineering**
- Tone: focused, technical, calm, trustworthy.
- Visual direction: dark-first, minimal, precise, premium engineering tool.
- Accent: restrained electric violet with a cool cyan secondary accent.
- Surfaces: deep charcoal/near-black backgrounds with clear elevation and separation.
- Typography: highly legible sans-serif; strong hierarchy without oversized decorative text.
- Controls: native Android Compose components, generous touch targets, clear focus and error states.
- Accessibility: WCAG-informed contrast, scalable text, TalkBack labels, keyboard navigation where applicable, and no color-only status communication.

The RETRO visual identity must not imply that RETRO has a separate login account, identity provider, or permission system.

## 3. Screen structure

### A. Launch / session restoration

- RETRO wordmark and short product descriptor.
- Quiet progress indicator while Clerk restores the session.
- No login form flash while the session state is unresolved.
- If a valid session exists, continue to the native workspace.
- If signed out, transition to the native login screen.
- If offline, explain that session status cannot currently be confirmed; do not assume a protected session is valid.

### B. Main login screen

Recommended hierarchy:

1. RETRO wordmark.
2. "AI Engineering" descriptor.
3. Short heading: "Sign in to your workspace".
4. Supporting line: "Use your RETRO account to continue."
5. Email address input.
6. Primary action: "Continue with email".
7. Provider options only when enabled in Clerk and supported by the native SDK.
8. Sign-up entry only when public sign-up is enabled for the selected Clerk instance.
9. Short privacy/security reassurance and links to approved policy pages when those URLs are supplied.

The screen must remain self-contained in the Android application. Do not load the AIOS main Web page or display a browser dashboard behind the login.

### C. Email verification

- Keep the user within the native Android experience.
- Show the destination email in a partially masked form.
- Provide a clear one-time-code entry UI when the Clerk email-code flow is used.
- Support resend cooldown and clear expiry feedback using Clerk SDK behavior.
- Provide edit-email and cancel/back actions.
- Do not log, store, or expose verification codes.

### D. Authentication errors

Use short, actionable messages:
- Invalid or expired code: ask the user to retry or request a new code.
- Network unavailable: explain that sign-in needs a connection.
- Rate limited: show the wait period when supplied by the SDK/server.
- Account or provider issue: show a neutral error and safe retry path.
- Cancelled sign-in: return to the signed-out state without a false error.

Do not reveal whether an arbitrary email address belongs to an account.

### E. Authenticated transition

After Clerk reports an authenticated session:
1. Retrieve a current session token through the SDK.
2. Call the AIOS identity endpoint.
3. Let the backend verify identity and resolve permissions.
4. Show the native RETRO workspace only after the response is valid.
5. If authentication succeeds but the API returns 403 for a requested capability, show the appropriate access state rather than sending the user back to login.

## 4. Navigation separation

Android navigation:

```text
RETRO Android
  ├── Launch / restore session
  ├── Native sign-in
  │    ├── Email entry
  │    ├── Verification
  │    └── Sign-up (only if enabled)
  └── Native RETRO workspace
       ├── Projects
       ├── Tasks
       ├── Activity
       └── Account / sign out
```

Web navigation is independent:

```text
AIOS Main Web
  ├── Web login
  └── AIOS Web workspace
```

The Android app must never route users to the AIOS Web login as its normal sign-in path. The Web app must not be required for Android onboarding.

## 5. Authentication and privacy requirements

- Use the official Clerk Android SDK and supported native UI/authentication APIs.
- Keep Clerk secret keys and database credentials out of the Android package.
- Use the development publishable key only in development builds.
- Obtain session tokens from the Clerk SDK at request time.
- Send tokens only over HTTPS.
- Never log or persist bearer tokens or verification codes in ordinary app storage.
- Do not implement a client-side permission engine.
- Clear user-scoped cache and navigation state on sign-out/account switch.
- Do not show data belonging to the previous user after account switching.
- The API remains authoritative for every protected action.
- Native token verification must use the separately documented native request policy; do not weaken browser-origin checks.

## 6. Design tokens (initial proposal)

| Token | Direction |
|---|---|
| Background | Deep charcoal / near-black |
| Surface | Elevated graphite |
| Primary accent | Electric violet |
| Secondary accent | Cool cyan |
| Main text | High-contrast off-white |
| Supporting text | Muted neutral gray |
| Error | Accessible red with text/icon |
| Success | Accessible green with text/icon |
| Corner radius | Consistent medium-to-large rounded surfaces |
| Motion | Subtle, short, respect reduced-motion settings |

Exact color values should be selected and contrast-tested in the Android theme implementation. Do not hard-code a decorative palette before checking text, control, and disabled-state contrast.

## 7. Out of scope for login v1

- WebView-based sign-in.
- AIOS Web dashboard embedded in Android.
- Separate RETRO identity provider or account database.
- Custom password handling outside Clerk.
- Biometric login as a replacement for Clerk authentication.
- Device-attestation claims.
- Social providers that are not enabled and verified in Clerk.
- User-facing permission management or role assignment on the login screen.

## 8. Acceptance criteria

1. Cold launch restores a valid Clerk session without showing the login form unnecessarily.
2. Signed-out users see a fully native RETRO-branded login.
3. Login does not open or embed the AIOS main Web dashboard.
4. Email sign-in and verification complete using Clerk-supported native SDK flows.
5. Only currently enabled and supported providers are shown.
6. Successful sign-in calls the AIOS identity endpoint before opening the workspace.
7. An authenticated user with no AIOS permission remains authenticated but receives 403 for protected features.
8. Sign-out clears user-scoped data and returns to RETRO login.
9. Switching accounts never displays the previous user's data.
10. Loading, offline, error, expired-session, and denied states are accessible and unambiguous.
11. Android and Web share identity and backend authorization but remain separate client experiences.

## 9. Implementation gates

- Package name `com.retro.aios` is approved.
- Clerk Native API was observed enabled in the existing development instance.
- Clerk development registration for `com.retro.aios` is complete and read-back verified.
- Native Android project source is committed on `feat/android-native-retro-app`.
- No Clerk settings, API verifier, Render configuration, Neon schema, or production environment has been changed.

The native project baseline, RETRO-branded Clerk AuthView, session-aware workspace shell, and `/v1/me` API client are committed on `feat/android-native-retro-app`. The backend native Bearer-token policy is implemented separately on `fix/aios-native-clerk-bearer-path`. Build, real-device sign-in, API session, and permission-denial tests remain required before deployment.

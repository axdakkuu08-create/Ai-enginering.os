# Android Native Authentication Design v1.0

**Status:** Native Android source baseline committed; RETRO-branded login approved; Clerk development package registration complete; runtime verification pending  
**Identity provider:** Existing AI Engineering OS Clerk development instance  
**Related:** [AIOS + RETRO Architecture v1.0](AIOS-RETRO-ARCHITECTURE-v1.0.md)

## 1. Objective

Give RETRO a genuinely native Android sign-in experience. The Android app must not require the user to open the AIOS web dashboard just to authenticate.

The Android app will use the official Clerk Android SDK and native Compose authentication UI. The Web client will continue using its own Clerk web integration. Both clients authenticate the same human identity and call the same AIOS backend.

## 2. Verified current Clerk state

Read-only inspection of the connected Clerk workspace confirmed:

- Application: **AI Engineering OS**.
- Existing development instance is present.
- Clerk Native API is enabled on that development instance.
- Session audience is configured as `ai-engineering-os-api`.
- Android package `com.retro.aios` is registered on the development instance (namespace `android_app`).
- No production instance was returned for this application.

No Clerk settings were changed during this inspection.

**Approved and registered Android application package name:** `com.retro.aios`. Clerk returned namespace `android_app`; the Android Gradle namespace/applicationId is `com.retro.aios`.

## 3. Product branding and separation

**Approved direction:** The Android sign-in experience uses RETRO branding and is visually separate from the AIOS main Web application.

- Android opens directly into a native RETRO-branded sign-in experience.
- The Android login is not a WebView, iframe, embedded AIOS website, or redirect to the AIOS main dashboard.
- After successful Clerk authentication, Android transitions to the native RETRO workspace.
- The AIOS main Web application remains a separate Web client with its own Web login and Web workspace.
- Both experiences share the same Clerk identity, AIOS API, authorization policy, and Neon-backed application data.
- Do not duplicate user accounts or create a second identity provider.

The login UI must not visually imply that RETRO branding creates a separate identity or permission system. Authentication and authorization remain shared.

## 4. Selected authentication experience

**Preferred:** Clerk Android SDK with native UI components for Jetpack Compose.

Why:
- Authentication screens are presented as part of the native Android app.
- The user does not have to use the AIOS web dashboard to sign in.
- The existing Clerk application and identity records can be reused.
- The SDK manages sign-in flows and session state.

Do not select Clerk hosted authentication as the default experience for this product. Clerk hosted authentication opens an Account Portal in a browser authentication session. It is a valid fallback, but it does not meet the desired fully native sign-in experience as well as native components.

A custom Compose sign-in flow is a later option only if the native prebuilt views cannot meet the design requirements. Do not reimplement authentication protocol behavior manually.

## 5. SDK integration boundary

Use the official Clerk Android SDK:
- `com.clerk:clerk-android-ui` when using Clerk's prebuilt native UI components.
- `com.clerk:clerk-android-api` only if a custom native UI is deliberately selected.

The exact stable SDK version must be checked against the official release information and pinned at implementation time. Do not use a floating version in the final build.

Official setup requirements documented by Clerk include:
- Android minimum SDK 24 or higher.
- Java 17 or higher.
- Clerk application publishable key configured in the Android app.
- Internet permission.
- Clerk Native API enabled.
- Android package name registered in the Clerk Native applications settings.

The publishable key is not a secret, but it must be the correct development or production key for the build variant. Never place a Clerk secret key in the Android app.

## 6. Sign-in and session lifecycle

### Initialization

1. Initialize the Clerk Android SDK from the Android Application lifecycle.
2. Observe Clerk authentication/session state through the SDK.
3. Render a loading state until initialization completes.
4. Render native sign-in/sign-up UI when signed out.
5. Render the RETRO workspace when the session is active.

### Sign-in

- Use the existing enabled Clerk development sign-in methods after verifying compatibility with the native SDK.
- Support cancellation and errors without showing false success.
- Do not collect passwords or OTPs outside Clerk's supported SDK flow.
- Do not create a second identity database in AIOS.

### API request

For an authenticated API request:

1. Ask the Clerk Android SDK for the current session token using its supported `Clerk.auth.getToken()` API.
2. Send it over TLS as `Authorization: Bearer <token>`.
3. Do not log or persist the token in app-managed plaintext storage.
4. The AIOS API verifies the token and derives permissions from Neon.
5. The client renders the server-authoritative result.

### Session refresh

- Retrieve a current token through the SDK for API requests.
- Handle token expiry and refresh failures.
- On HTTP 401, attempt only the SDK-supported session refresh/re-authentication path; never loop indefinitely.
- On HTTP 403, show access denied. Do not treat it as a sign-in failure.
- Do not cache AIOS permissions as authority.

### Sign-out

- Call the SDK's supported sign-out method.
- Clear app-scoped cached user data and navigation state.
- Return to the native sign-in screen.
- Do not leave a previous user's project data visible after account switching.

## 7. Backend token verification: required compatibility work

The current staging verifier performs strong checks:
- RS256 signature and Clerk JWKS key.
- Issuer and audience.
- Clerk user subject and session ID.
- Expiration, issued-at and not-before claims.
- Active session status when present.
- Authorized-party (`azp`) allowlist.

However, the current verifier requires `azp` to be present and allow-listed. Clerk's session-token documentation says `azp` may be omitted when the originating Origin is empty or null. This means native SDK compatibility must be verified before the Android client is connected.

### Required design behavior

**Browser request**
- Require an allowed browser Origin.
- Require the signed `azp` to match that exact allowed origin.
- Preserve existing CORS and browser authorized-party protections.

**Native bearer request**
- Must carry a valid Clerk session token in the Authorization header over TLS.
- Must pass signature, issuer, audience, subject, session ID, expiry, issued-at, not-before, and session-state checks.
- Must not include a browser Origin header.
- If `azp` is present, validate it under the approved native/browser policy; do not silently accept an unrecognized value.
- If `azp` is absent, permit it only through the explicitly selected native Bearer-token path after all other token checks pass. The current API implementation selects that path only when `Origin` is absent and `X-AIOS-Client: android-native` is present.
- Do not claim that the package name or device is cryptographically attested merely because the request came from the Android app.
- Never remove `azp` validation globally or weaken browser-origin validation to make native sign-in work.

This policy is implemented on the isolated API branch `fix/aios-native-clerk-bearer-path`; it has not yet been deployed or runtime-tested. The exact token claims emitted by the selected Clerk Android flow must be captured from a real development session without exposing the token, then tested against the verifier before implementation is accepted.

### Security note

A Clerk session token proves possession of a valid user session. It is not proof of Android device integrity or app binary authenticity. Any future device-attestation requirement must be separately designed and reviewed; it must not be simulated by trusting a client-supplied header.

## 8. Android registration gate

Before a native sign-in test:
1. Use the approved Android package name `com.retro.aios`.
2. Registration with the existing Clerk development instance is complete and read-back verified.
3. Verify the Native API remains enabled.
4. Confirm the development publishable key is used only in the development build.
5. Test native sign-in, token retrieval, API authentication, expiry, and sign-out.
6. Do not create a production Clerk instance or register a production application without separate approval.

Registration is a live Clerk configuration change. The development registration was separately authorized and completed; production registration remains out of scope.

## 9. Android API client requirements

Create one shared authenticated API client module in the Android app.

Responsibilities:
- Obtain the current Clerk token at request time.
- Add the Authorization header.
- Use HTTPS outside local development.
- Apply bounded connect/read/write timeouts.
- Parse the shared API error contract.
- Handle 401, 403, 409, 429, and 503 distinctly.
- Apply bounded retries only to safe/idempotent requests.
- Use idempotency keys for supported write operations.
- Redact tokens and sensitive response data from logs.
- Cancel requests when their owning lifecycle scope is cancelled.
- Never execute protected writes from a stale offline cache.

Do not build a second permission engine in Kotlin. The app may hide or explain unavailable features, but the API must re-check every permission.

## 10. Required tests

| Test | Expected outcome |
|---|---|
| Clerk SDK initializes | Stable signed-out or signed-in state |
| Native sign-in succeeds | Active Clerk session in Android |
| Native sign-in cancelled | Return to signed-out state; no false success |
| Token retrieval | SDK returns a current session token |
| Valid native token | API authenticates under the explicit native policy |
| Invalid signature | 401 |
| Wrong issuer or audience | 401 |
| Expired token | 401 and safe session recovery |
| Missing session ID | 401 |
| Pending/inactive session | Rejected |
| Missing `azp` with browser Origin | Rejected |
| Browser Origin mismatch | 403 |
| Native request with absent `azp` | Accepted only if all native-path checks pass |
| Native request with invalid `azp` | Rejected |
| User has no AIOS permission | Identity endpoint succeeds; protected route returns 403 |
| Permission revoked | Next protected request returns 403 |
| Sign-out | SDK session ends and user-scoped cache clears |
| Account switch | Previous account data is not shown |
| Network unavailable | Clear offline state; no false success |

## 11. Implementation sequence

1. [Complete] Create the Android app shell on `feat/android-native-retro-app` using package `com.retro.aios`.
2. [Complete] Add the RETRO-branded native Compose login shell and authenticated workspace shell.
3. [Complete] Pin Clerk Android UI SDK `1.4.1` and configure the existing development publishable key as a debug default.
4. [Complete] Register `com.retro.aios` with the existing Clerk development instance; read-back confirms registration.
5. [Complete] Add the session-aware API client for `GET /v1/me`.
6. [Complete, runtime verification pending] Implement the native bearer request policy on `fix/aios-native-clerk-bearer-path`.
7. [Pending] Build the APK and run unit/build checks in an Android SDK environment.
8. [Pending] Verify actual native Clerk token claims without logging or sharing the token.
9. [Pending] Deploy the API verifier change to staging only after test review.
10. [Pending] Test Clerk → API → Neon identity, zero-permission denial, session expiry, account switching, and sign-out.
11. [Pending] Implement project/task screens only after their API routes exist and the authentication boundary passes.

## 12. Official references

- [Clerk Android quickstart](https://clerk.com/docs/android/getting-started/quickstart)
- [Clerk Android installation](https://clerk.com/docs/android/reference/native-mobile/installation)
- [Clerk Android authentication flows](https://clerk.com/docs/android/reference/native-mobile/auth)
- [Clerk Android hosted authentication](https://clerk.com/docs/android/guides/account-portal/hosted-auth)
- [Clerk session token claims](https://clerk.com/docs/guides/sessions/session-tokens)
- [Clerk manual JWT verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification)

## 13. Approval boundaries

The development Android package registration and isolated-branch implementation were explicitly authorized and completed. This document does not authorize:
- Changing Clerk Native API or session configuration beyond the completed package registration.
- Creating production Clerk configuration.
- Changing Render environment variables or deploying.
- Neon migrations or permission grants.

Production Clerk configuration and deployment remain separate gates. The development package registration was explicitly authorized and completed.

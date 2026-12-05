# RETRO AI Engineering — Android

Native Android client for AIOS, built with Kotlin and Jetpack Compose.

- Application ID / namespace: `com.retro.aios`
- UI: native Jetpack Compose + Material 3
- Identity: Clerk Android SDK (development instance)
- API: AIOS staging `https://aios-api-staging.onrender.com`
- Web: separate AIOS Web client; this Android app does not embed the website.

## Open and configure

Open this repository in Android Studio and open the project root. Use JDK 17 or newer and Android SDK platform 37.

The existing Clerk development publishable key is configured as the debug default. It is a public client key, not a secret. You may override it with a Gradle property or environment variable if it rotates.

Example local `~/.gradle/gradle.properties` override:

```properties
CLERK_PUBLISHABLE_KEY=pk_test_your_development_publishable_key
AIOS_API_BASE_URL=https://aios-api-staging.onrender.com
```

Release builds intentionally do not inherit the development key and are guarded: they require an explicitly supplied `pk_live_` key and a non-staging HTTPS AIOS API URL. A production Clerk instance and production API URL have not been configured, so release builds are intentionally blocked for now. Never add Clerk secret keys or Neon credentials to this project.

## Authentication and API flow

1. Clerk initializes from the Android Application class.
2. Clerk's native Compose `AuthView` handles sign-in and sign-up using the methods enabled in the Clerk development instance.
3. The signed-in session token is requested from Clerk at API request time.
4. The app sends `Authorization: Bearer` and `X-AIOS-Client: android-native` to `GET /v1/me`.
5. The AIOS API validates identity and loads permissions from Neon. The app never treats local UI state as authorization.

The API native-client marker is a routing hint, not device attestation or proof of a genuine app binary. The bearer token remains the authentication credential. The API must reject invalid present `azp` claims and preserve strict browser Origin checks.

## Current scope

The native login and authenticated workspace shell are implemented as source. The workspace currently displays identity and server-returned permissions plus clearly marked placeholders. Project/task routes in the shared API contract are proposals and are not presented as live features.

## Build verification

No APK is committed. Build and device verification must be performed in an Android SDK environment. This repository change has not consumed GitHub Actions minutes and does not deploy the API or publish an app.

# AIOS + RETRO Architecture Documents

This directory contains the accepted dual-client architecture direction and its implementation design baselines.

## Documents

1. [AIOS + RETRO Architecture Specification v1.0](AIOS-RETRO-ARCHITECTURE-v1.0.md) — product boundaries, component responsibilities, trust model, data ownership, implementation phases, and acceptance gates.
2. [API Contracts v1.0](API-CONTRACTS-v1.0.md) — verified existing staging routes, proposed future resource contracts, status/error behavior, idempotency, and contract tests.
3. [Android Native Authentication Design v1.0](ANDROID-NATIVE-AUTH-v1.0.md) — native Clerk sign-in, session lifecycle, backend token-validation compatibility, and required Android registration gate.
4. [RETRO Android Login UI v1.0](RETRO-ANDROID-LOGIN-UI-v1.0.md) — separate RETRO-branded native login experience, screens, navigation, accessibility, and acceptance criteria.

## Current status

- Architecture direction: accepted — one AIOS platform, RETRO experience, Android + Web clients.
- Web dashboard: optional to use; remains a supported client.
- Documentation: prepared on an isolated branch.
- Native Android source baseline: committed on `feat/android-native-retro-app`; build/device verification pending.
- Android package `com.retro.aios`: registered with Clerk development instance and read-back verified.
- RETRO-branded native login and authenticated workspace shell: source committed; runtime authentication not yet verified.
- API native-token compatibility: implemented on `fix/aios-native-clerk-bearer-path`; tests and staging deployment pending.
- Database migrations, permission grants, deployments, merges, and production changes: not performed.

## Branch and baseline

- Documentation branch: `docs/aios-retro-architecture-v1`
- Base: `main` at `e030750f66120b15829eb1f39504370efe5cba1c`
- No changes were made to `main`.
- The separate authentication-remediation branch was not merged or copied into this documentation branch.

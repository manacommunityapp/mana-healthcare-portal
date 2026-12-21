# Mana Healthcare Portal

Independent React + TypeScript portal for the Mana ecosystem.

## Local development

From the frontend workspace root after installing pnpm dependencies:

```sh
pnpm --filter '@manacommunityapp/healthcare-portal' dev
```

The shell restores the cookie-backed Mana session, supports sign-in/sign-out, and applies the shared `healthcare` access rule before mounting the workspace. Diagnostics and capacity, referrals, appointment no-show review, and provider credential verification use office-scoped APIs. Hospital, doctor, department and appointment management remain pending provider-side API mapping. Backend authorization remains authoritative.

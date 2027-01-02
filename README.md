# Mana Healthcare Portal

Independent React + TypeScript portal for the Mana ecosystem.

## Local development

From the frontend workspace root after installing pnpm dependencies:

```sh
pnpm --filter '@manacommunityapp/healthcare-portal' dev
```

The shell restores the cookie-backed Mana session, supports sign-in/sign-out, and applies the shared `healthcare` access rule before mounting the workspace. Diagnostics and capacity (with utilization date selection and custom clinical escalation reasons), specialist referrals (with per-referral booking dates), appointment no-show review, provider credential verification, clinician registration (`/health/admin/doctors`), consented patient records, and HealthGuard SOS / incident / ambulance dispatch controls are wired to authorized healthcare APIs. Backend authorization remains authoritative.

- `/followups` — office-authorised pending follow-up queue scoped to the selected community, with reference and due-date filters and completion through the existing authorized API. The UI stores only operational reference IDs, dates and reminder status; scheduling and clinical note changes require a separate contract.

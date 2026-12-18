---
name: feature-based-architecture
description: Follow this repository's Next.js App Router and Supabase feature-based architecture when adding, changing, or moving application code.
---

# Feature-based Architecture

Use this guide when changing application code in this repository. Keep domain code with its feature, keep Next.js route entry points in `app/`, and preserve existing behavior and UI unless the task explicitly asks for a change.

## Repository layout

```text
app/                         Next.js App Router routes and route boundaries
features/<feature>/
  actions/                    Feature server actions
  components/                 Feature UI
  lib/                        Feature-only domain logic and utilities
  queries/                    Feature-only data queries
components/                   Shared application components
components/ui/                Shared primitive UI components
lib/                          Shared infrastructure and cross-feature utilities
lib/supabase/                 Supabase server, browser, admin, and proxy clients
```

Not every feature needs all four feature subdirectories. Follow the existing local shape when adding related files. For example, business-document UI and domain helpers retain their `components/documents/` and `lib/documents/` subdivisions under `features/documents/`.

Current feature domains include `billing`, `board`, `calendar`, `daily-quests`, `dashboard`, `documents`, `notes`, `profile`, `projects`, `qualities`, `quotas`, and `sharing`.

## Next.js route ownership

- Keep `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, metadata exports, and route handlers in their URL-matching location under `app/`.
- Keep route files focused on route concerns: load or validate route data, compose feature components, and define route metadata or boundaries. Put reusable domain behavior in its feature.
- Keep Server Components as the default. Add `"use client"` only where browser state, event handlers, or browser-only APIs require it.
- Keep server actions in `features/<feature>/actions/`. Preserve the `"use server"` directive and export only supported async server actions from those modules.
- Preserve loading, error, metadata, and public route behavior when changing feature code.

## Supabase boundaries

- Use `@/lib/supabase/server` from Server Components, server actions, and route handlers.
- Use `@/lib/supabase/client` only in Client Components and browser-side code.
- Use `@/lib/supabase/admin` only in trusted server-only code. Never import the admin client into client code or expose service-role credentials.
- Reuse the shared Supabase clients and the repository's root `proxy.ts` flow. Do not create feature-specific duplicate clients.
- Keep user-scoped database access and authorization checks in server-side feature actions or queries.

## Dependency direction

- Routes in `app/` may compose feature modules and shared components.
- A feature may use shared UI and infrastructure from `components/` and `lib/`.
- Put code used by one domain in that feature's `lib/`, `queries/`, `actions/`, or `components/`. Put code in shared folders only when it is genuinely shared across domains or is application infrastructure.
- Keep feature-to-feature imports narrow and avoid circular dependencies. If a capability becomes shared, move the shared contract to an appropriate shared module instead of creating cross-feature cycles.
- Use the existing `@/*` alias for imports. Avoid changing route URLs or moving Next.js route entry points into `features/`.

## UI and Tailwind

- Keep generic primitives such as buttons, inputs, cards, and labels in `components/ui/`. Keep navigation, authentication, and other genuinely shared application UI in `components/`.
- Keep feature-specific UI next to its feature logic in `features/<feature>/components/`.
- `tailwind.config.ts` must scan `./features/**/*.{js,ts,jsx,tsx,mdx}` so utility classes in feature components are included in generated CSS.
- During structural moves, change only necessary imports and paths. Preserve markup, Tailwind classes, styles, spacing, breakpoints, responsive behavior, and interactions unless the task explicitly requests a UI change.

## Adding or moving code

1. Inspect `git status`, the relevant diff, and the existing route and feature structure before editing. Preserve all pre-existing changes.
2. Identify the domain owner. Put new domain code in that feature; leave URL entry points in `app/` and reusable infrastructure in shared folders.
3. Preserve Server/Client Component boundaries and use the correct Supabase client for the execution environment.
4. Update imports using the `@/*` alias and keep public routes and runtime behavior unchanged unless requested.
5. Check imports and dependency direction after each move. For broader changes, use the repository scripts: `npm run lint`, `npm run build`, and `npx tsc --noEmit --incremental false`.
6. Review the final diff for unrelated changes, especially CSS, Tailwind classes, route behavior, and existing user work.

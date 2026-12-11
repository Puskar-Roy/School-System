# MLZS frontend

This is a Next.js 16 (App Router), React 19, Tailwind v4 and RTK Query app with five portals under `src/app/`: `(super-admin)`, `(principal)`, `(teacher)`, `(student)` and `(accounts)`. The API base URL is `NEXT_PUBLIC_API_BASE_URL` (locally `http://localhost:6969`).

## Rule: every portal uses the original (old) UI

In November 2026 the portals were redesigned. In December 2026 the client asked for the original look back, and the redesign was reverted. The features added since were kept and are drawn in the old look. The redesigned version survives only on the branch `backup/new-ui-2026-12-11`; don't copy its look back.

The standard, the shared pieces and each portal's feature list are in **[`docs/portal-ui-standard.md`](docs/portal-ui-standard.md)**. The base visual reference is [`design_style.txt`](design_style.txt). Read both before touching portal UI.

The short version:

- **Look:**
  - `bg-gray-50` pages and a dark `slate-900` sidebar with the portal label.
  - White cards with an accent top or left border.
  - Solid colours only, with **no gradients** (the client asked for them gone).
  - One accent per portal: Super Admin rose, Principal purple, Teacher emerald, Student blue, Accounts amber/orange.
  - Uppercase table headers and the old card/pill/select controls, as on the existing pages.
- **Phones:**
  - `MobileRoleNavigation` gives a tile menu, with "Back to menu" on inner pages; there is no drawer.
  - Every page must really work at 390, 768, 1024 and 1440 px. Below `md`/`lg`, tables become stacked rows rather than crushed or sideways-scrolling tables.
  - Filters wrap, and touch targets are at least 40 px.
  - Nothing may hide under a fixed bar, and there must be no horizontal page scroll.
  - Don't box every element; use one panel with dividers.
- **Popups:** the header and footer stay put and only the body scrolls (`max-h-[90dvh] flex flex-col overflow-hidden`, body `min-h-0 flex-1 overflow-y-auto`). The scrollbar never runs beside the header.
- **Messaging:** always use `src/components/messages/MessagesCenter.tsx`:
  - `recipients` can carry `group` (tabs), `className`/`section` (filters) and `readOnly` (in the list, but no compose or reply).
  - `massMessaging` turns the top button into a multi-recipient New Message that sends a separate copy to each person. It is on for Super Admin, Principal and Teacher.
  - `canCompose={false}` is for students, who write by opening a contact.
  - `?to=`, `?class=` and `?section=` deep-link into it.
- **Toasts:** the global `Toaster` in `src/components/Providers.tsx` is a light card with a coloured edge, inset on phones. Custom toasts (such as Undo) must match it.
- **Behaviour rules:**
  - Never show fake data or dead controls.
  - Copy must be honest about what the backend really does.
  - Errors say what to do next.
  - Long lists get search, filters and pagination (10 per page).
- **Permissions shown in the UI** (the client asked for these; see `docs/backend-changes-required.md` for the server side):
  - Principals, teachers and students can't edit their own profile or photo.
  - The principal never sees student passwords.
  - Only the class teacher edits marks.
- **Verify before calling a change done:**
  - `npx tsc --noEmit -p .` must pass, and `npx eslint <changed files>` must show 0 errors.
  - Take screenshots against the mocked API at all four widths, open every popup at 390 and 1440, and look at the captures. The mocks are in `scripts/ui-tour/`, which is local and not tracked.

## Working notes

- The app is light-only. Don't add `prefers-color-scheme` dark styles; `dark:` classes apply only under a `.dark` class.
- Portal layouts render children only after their localStorage auth check, so a lazy `useState` that reads `localStorage` is safe inside portal pages.
- Don't change the auth checks in the portal layouts while doing UI work.
- Backend gaps found by the client review are listed in `docs/backend-changes-required.md`. Don't build UI against endpoints that don't exist.
- Commit or push only when asked.

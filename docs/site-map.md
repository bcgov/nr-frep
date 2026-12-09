# Site map

The app's pages, how they're reached, and how a user navigates between them. The source of truth is
`frontend/src/routes/routePaths.tsx` (route table) and `frontend/src/routes/AppRoutes.tsx` (which
route set is active for a given auth state).

## Route sets by auth state

`AppRoutes` swaps the entire route set based on session + role:

| State | Available routes |
|---|---|
| **Not logged in** | `/` (Landing), `/auth/callback`, `*` (Not Found) — or the **offline set** when the device is offline |
| **Logged in, no FREP role** | `/unauthorized` only |
| **Logged in, has a FREP role** | The full **protected** app (below) |
| **Offline** | Dashboard + the offline-capable routes (`/dashboard`, `/offline`, `/protocol-checklists/chr/:id`, `/protocol-checklists/slr/:id`) |

## Routes

| Route | Page | In sidebar? | Role |
|---|---|---|---|
| `/` | Landing (public) | — | none |
| `/dashboard` | Dashboard | ✓ | any FREP role |
| `/random-list` | Random List | ✓ | site role¹ or `FREP_MASTER_LIST_ADMIN` |
| `/accepted-sites` | Accepted Sites | ✓ | site role¹ |
| `/add-target-site` | Add Target Site (opening search) | — | site role¹ |
| `/site-detail/new` | Site Detail (create) | — | site role¹ |
| `/site-detail/:id` | Site Detail | — | site role¹ |
| `/protocol-checklists/slr/:id` | Biodiversity (SLB/SLR) checklist | — | any |
| `/protocol-checklists/chr/:id` | CHR checklist | — | any |
| `/offline` | Offline checklists — CHR + SLR copies held in IndexedDB | ✓ | any |
| `/search/checklists` | Checklist Search | ✓ | site role¹ |
| `/reports` | Reports | ✓ | site role¹ |
| `/admin/master-list` | Master List Admin | ✓ | **`FREP_MASTER_LIST_ADMIN`** |
| `/unauthorized` | Role error | — | — |
| `*` | Not Found | — | — |

¹ A **site role** is `FREP_ADMINISTRATOR`, `FREP_EDITOR` or any CHR district editor: every role except
`FREP_MASTER_LIST_ADMIN`, which opens only the Dashboard, `/admin/master-list` and a read-only
`/random-list` (no links into Site Details).

The sidebar is built from routes flagged as menu entries, then filtered by role. `/admin/master-list`
is shown only to `FREP_MASTER_LIST_ADMIN` (administrators no longer see it), and the site screens are
hidden from a user whose only role is `FREP_MASTER_LIST_ADMIN`. So is `/offline`, through `menuRoles`:
the route itself stays ungated because it serves copies already on the device.

## Navigation flow

```mermaid
flowchart TD
    landing["/ — Landing (public)"]
    login{{"IDIR login<br/>(BC Gov SSO)"}}
    dash["/dashboard"]

    landing --> login --> dash

    subgraph sidebar["Sidebar sections"]
        rl["/random-list"]
        as["/accepted-sites"]
        cs["/search/checklists"]
        rep["/reports"]
        adm["/admin/master-list<br/>(FREP_MASTER_LIST_ADMIN)"]
    end

    dash --> rl
    dash --> as
    dash --> cs
    dash --> rep
    dash --> adm

    ats["/add-target-site"]
    sdnew["/site-detail/new"]
    sd["/site-detail/:id"]
    bio["/protocol-checklists/slr/:id<br/>Biodiversity"]
    chr["/protocol-checklists/chr/:id<br/>CHR"]
    off["/offline<br/>Offline checklists"]

    rl --> sd
    as --> ats
    as --> bio
    as --> chr
    ats --> sdnew --> sd
    cs --> bio
    cs --> chr
    chr -.->|offline| off
    bio -.->|offline| off

    classDef admin fill:#fdf2f2,stroke:#c00,color:#900;
    class adm admin;
```

### How the drill-downs work

- **Dashboard** is the hub — its cards and the sidebar reach Random List, Accepted Sites, Checklist
  Search, Reports, and (admins only) Master List Admin.
- **Random List** links each row to its **Site Detail** (`/site-detail/:id`).
- **Accepted Sites** opens a site's **checklist** directly (biodiversity `slr` or `chr`), and offers
  **Add Target Site** to create a new one.
- **Add Target Site** (opening search) → **Site Detail (create)** (`/site-detail/new`), which on save
  redirects to the persisted **Site Detail** (`/site-detail/:id`).
- **Checklist Search** opens a result's **checklist** (biodiversity or CHR).
- **CHR** checklists have an **offline** list backed by IndexedDB, available in the offline route set.

> Note: biodiversity checklists route under the `slr` family segment regardless of the record's actual
> code — the real `SLB`/`SLR` code is resolved from the record on load. See
> [architecture.md](./architecture.md#protocol-types).

## Related

- [Architecture](./architecture.md)

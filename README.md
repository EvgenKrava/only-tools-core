# OnlyTools Core

The shared platform for [onlytools.click](https://onlytools.click), a family of small, simple tools
built for everyday personal use.

Core owns what every app shares:

- **Landing** at `onlytools.click`: the list of apps, each linking to its subdomain.
- **OnlyTools account (SSO)**: one Cognito user pool with email and Google sign-in at
  `auth.onlytools.click`. Sign in once and every app lets you in.
  The look of the sign-in page is in `infra/main/login_style.tf`, its pictures in `infra/main/login/`.
- **Roles**: `platform-admin`, `<app>-user` and `<app>-admin` groups decide who can open what.
  Some apps are open to everyone, some are invite-only; subscriptions will grant roles later.
- **Admin panel** at `onlytools.click/admin` (`admin.onlytools.click` redirects there): users, their roles in every app, app settings and
  metrics, in one place.

- **Blog** at `onlytools.click/blog`: posts are written in the admin panel (More > Blog posts), kept in DynamoDB
  (`onlytools-posts`) and served by one Lambda (`apps/api/src/blog-public.ts`). The page template and the menu are shared
  with the static pages (`scripts/render.mjs`, `scripts/site-nav.mjs`), so after changing those run `terraform apply` too,
  not only `deploy:web`. `apps/api/seed` holds the posts from before the move; the table is the source of truth.

## Apps

| App | URL | Repo |
|---|---|---|
| CarLog: a digital service book for your cars | [carlog.onlytools.click](https://carlog.onlytools.click) | [car-log](https://github.com/EvgenKrava/car-log) |
| FoodLog: a calorie and macro tracker | foodlog.onlytools.click (in progress) | [food-log](https://github.com/EvgenKrava/food-log) |

## Status

Design stage. Read the design spec first:
[docs/specs/2026-11-18-onlytools-core-design.md](docs/specs/2026-11-18-onlytools-core-design.md).

## Planned stack

pnpm + Turborepo, TypeScript, React + Vite (landing and admin), AWS Lambda + HTTP API, Cognito,
S3 + CloudFront, SSM Parameter Store for app settings, and Terraform for all infrastructure
(AWS profile `yevhenii`, `us-east-1`).

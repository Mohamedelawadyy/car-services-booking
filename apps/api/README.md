# API

The server behind the customer app and the dashboard: NestJS, PostgreSQL and
Prisma. Every buyer gets their own copy with their own database.

Working now: customer sign-in with a code, staff sign-in, roles and
permissions, settings, branches, services and prices, cars, and bookings. The
tables for work orders, stock, invoices, warranties and complaints exist, but
have no routes yet. So a booking can be made, moved, cancelled or marked as
missed, but the visit itself cannot be recorded yet.

## Run it on your machine

Needs Node 22.12 or later and Docker.

```sh
docker compose up -d          # database, and a mailbox at http://localhost:8025
cp .env.example .env          # then fill in the two secrets, as it explains
npm install
npx prisma generate
npm run db:migrate            # needs DATABASE_URL in the shell, see below
npm run seed:demo             # made-up branches, staff, services and parts
npm run dev                   # http://localhost:3000/v1/health
```

`npm run db:migrate` does not read `.env`. Load it first with
`set -a; . ./.env; set +a`.

## Tests

```sh
npm test
npm run typecheck && npm run lint
```

The tests need a PostgreSQL server (15 or later) and `openssl`. They use the
one from `docker-compose.yml`, or the one in `TEST_DATABASE_URL`. They create
databases named `car_service_test_*` and drop them afterwards. WhatsApp, Google
and the mail server are replaced by local stand-ins.

## Set up a new buyer

1. Create an empty database, and new values for `JWT_SECRET` and
   `ENCRYPTION_KEY`. Keep a safe copy of `ENCRYPTION_KEY`.
2. Build the image: `docker build -t car-service-api .`
3. Create the tables:
   `docker build --target migrate -t car-service-migrate . && docker run --rm --env-file buyer.env car-service-migrate`.
   Repeat this before each new version.
4. Create the settings, the seven roles and the general manager. The password
   is shown once:

   ```sh
   docker run --rm --env-file buyer.env -v "$PWD/../customer/brands/nova:/brand:ro" car-service-api \
     node dist/cli/provision.js --brand /brand/brand.json --name "Manager" --email manager@buyer.com
   ```

5. Start the server behind HTTPS, and set `TRUSTED_PROXIES` to the exact number
   of proxies in front of it.
6. The manager signs in, saves the details of WhatsApp, Firebase or email, tests
   them with a real code, and chooses the method.

## Routes

All under `/v1`. Errors look like `{ "code": "wrong_code", "message": "…" }`.
The apps show their own text for each `code`.

| Route | Who | What |
|---|---|---|
| `GET /health`, `GET /config` | anyone | Center name, currency, sign-in method |
| `GET /catalog/branches`, `/catalog/services?modelId&branchId`, `/catalog/car-models` | anyone | What the app shows |
| `POST /auth/code`, `/auth/code/verify`, `/auth/register` | customer | Sign in with a code |
| `POST /auth/refresh`, `/auth/logout` | customer | |
| `GET PATCH DELETE /me` | customer | Details, delete the account |
| `POST /me/contacts/code`, `/me/contacts/confirm` | customer | Confirm or change the phone or email |
| `GET POST /me/vehicles`, `PATCH DELETE /me/vehicles/:id` | customer | Own cars |
| `GET /me/bookings/slots?branchId&day&serviceIds` | customer | Free times of a day |
| `GET POST /me/bookings`, `GET /me/bookings/:id`, `POST …/reschedule`, `POST …/cancel` | customer | Own bookings |
| `GET /bookings?branchId&day`, `GET /bookings/:id` | `bookings.view` | A branch's day |
| `POST /bookings`, `GET /bookings/slots`, `POST /bookings/:id/reschedule`, `…/cancel`, `…/no-show` | `bookings.manage` | Also for people who call |
| `GET /customers?search`, `GET /customers/:id`, `GET /vehicles/:id` | `customers.view` | By name, phone, plate or chassis |
| `POST /customers`, `POST /customers/:id/vehicles`, `POST /vehicles/:id/verify` | `bookings.manage` | |
| `PATCH /vehicles/:id`, `POST …/engine`, `POST …/transfer` | `vehicles.change_identity` | Fix numbers, record a new engine, change the owner |
| `GET POST /services`, `PATCH /services/:id`, `PUT /services/:id/prices` | `catalog.manage` | Changes need it in every branch |
| `GET POST /car-models`, `PATCH /car-models/:id` | `catalog.manage` | |
| `GET POST /branches`, `PATCH /branches/:id`, `PUT …/hours`, `GET …/closures`, `PUT DELETE …/closures/:day` | `settings.manage` | |
| `POST /staff/auth/login`, `/refresh`, `/logout`, `/password` | staff | |
| `GET /staff/auth/me`, `GET /branches/mine` | staff | Own details, permissions and branches |
| `GET POST /staff`, `PATCH /staff/:id`, `PUT /staff/:id/roles`, `POST /staff/:id/reset-password` | `staff.manage` | |
| `GET POST /roles`, `PUT DELETE /roles/:id` | `staff.manage` | Editing needs it in every branch |
| `GET PATCH /settings/business` | `settings.manage` | |
| `GET PATCH /settings/otp` | `settings.manage` | Main and fallback method |
| `PUT /settings/otp/channels/:method`, `POST …/test`, `POST …/test/confirm` | `settings.manage` | `WHATSAPP`, `FIREBASE_SMS` or `EMAIL` |

## Rules worth knowing

- **Branches.** `@StaffOnly('permission')` only checks that the person has the
  permission somewhere. A service must also call `access.require(permission,
  branchId)` for the branch it touches, and filter lists by
  `access.branches(permission)`.
- **Permissions** are listed in `src/access/permissions.ts`. Nobody can give or
  take away more than they have.
- **Confirmation method.** New connection details are used only after a test
  code proves that they work. A phone or email that was only typed, and never
  confirmed, cannot sign anyone in.
- **Free times.** Starts are every 30 minutes. A place must be free for the
  whole job, and a job longer than the working day takes the whole of it. The
  check runs while the branch's row is locked, so two people never get the last
  place. Anything that changes a branch's calendar must call `lockBranch` first,
  and `lockVehicle` after it when a car is involved.
- **Limits for customers.** At least an hour ahead, at most 60 days, and five
  open bookings. They are constants in `src/bookings/bookings.service.ts`.
- **Prices.** Model and branch, then the model, then the branch, then the base
  price. A booking keeps the price it was made with.
- **Cars.** Owners may fix the chassis and engine numbers until the reception
  has checked them against the car. After that it takes
  `vehicles.change_identity`. Nobody sees who owned a car before them.
- **Accounts made by the reception** belong to the first person who signs in
  with that phone or email.
- **Time zone.** Opening hours are in Cairo time (`src/common/time.ts`).
- **Permanent records.** The database refuses to change or delete invoices,
  stock movements and the audit log.
- **Constraints that Prisma cannot express** are in
  `prisma/migrations/*_constraints`.

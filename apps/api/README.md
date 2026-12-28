# API

The server behind the customer app and the dashboard: NestJS, PostgreSQL and
Prisma. Every buyer gets their own copy with their own database.

Working now: customer sign-in with a code, staff sign-in, roles and
permissions, settings, branches, services and prices, cars, bookings, work
orders with photos, stock, invoices, warranties, the history of each car,
complaints, ratings, reminders and reports.

Not yet: push messages to the phone (notifications show inside the app), and
connecting to the tax authority.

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
   When you run it, mount a volume on `/files`. It holds the photos.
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
| `POST /me/bookings/:id/decisions` | customer | Agree to extra work, or refuse it |
| `GET /me/invoices`, `GET /me/invoices/:id`, `GET /me/vehicles/:id/history` | customer | |
| `GET /me/tickets`, `POST /me/tickets`, `POST …/messages`, `POST …/photos` | customer | Complaints |
| `POST /me/bookings/:id/rating`, `GET /me/bookings/:id/photos/:photoId` | customer | |
| `GET /me/notifications`, `POST /me/notifications/read` | customer | |
| `GET /bookings?branchId&day`, `GET /bookings/:id` | `bookings.view` | A branch's day |
| `POST /bookings`, `GET /bookings/slots`, `POST /bookings/:id/reschedule`, `…/cancel`, `…/no-show` | `bookings.manage` | Also for people who call |
| `GET /customers?search`, `GET /customers/:id`, `GET /vehicles/:id` | `customers.view` | By name, phone, plate or chassis |
| `POST /customers`, `POST /customers/:id/vehicles`, `POST /vehicles/:id/verify` | `bookings.manage` | |
| `POST /bookings/:id/arrive` | `bookings.manage` | Opens the work order |
| `GET /work-orders?branchId`, `GET /work-orders/:id` | `work_orders.view`, or the car's own technician | Cars in the branch now |
| `POST /work-orders/:id/start`, `…/items`, `…/photos`, `…/ready`, `PUT …/notes` | `work_orders.update` | |
| `PUT …/technician`, `POST …/decisions`, `POST …/deliver` | also `work_orders.view` | For the reception, not the technician |
| `POST /work-orders/:id/engine` | `vehicles.change_identity` | A new engine fitted here |
| `POST /work-orders/:id/invoice`, `POST /invoices/:id/payments` | `invoices.issue` | |
| `POST /invoices/:id/credit-notes`, `…/refunds`, any discount | `invoices.discount` | |
| `GET /invoices?branchId&customerId&from&to`, `GET /invoices/:id` | `invoices.view` | |
| `POST /tickets` | `tickets.open` | For a customer who calls |
| `GET /tickets?status&mine`, `GET /tickets/:id`, `POST …/messages`, `PUT …/assignee`, `PUT …/branch`, `POST …/resolve` | `tickets.reply` | |
| `GET /reports?from&to&branchId` | `reports.view` | |
| `GET /stock?warehouseId&search&low`, `/stock/warehouses`, `/stock/movements`, `/stock/purchases`, `/stock/requests`, `/parts?search`, `/parts/:id/availability` | `stock.view` | Costs only with `stock.view_cost` |
| `POST /stock/purchases`, `/stock/transfers`, `POST /stock/requests/:itemId/issue`, `…/return`, `…/reserve`, `…/release`, `/suppliers` | `stock.move` | |
| `PUT /stock/purchases/:id/costs` | `stock.view_cost` | |
| `POST /stock/adjustments`, `PUT /stock/warehouses/:id/parts/:id/alert` | `stock.adjust` | |
| `POST /parts`, `PATCH /parts/:id` | `catalog.manage` | |
| `PATCH /vehicles/:id`, `POST …/engine`, `POST …/transfer` | `vehicles.change_identity` | Fix numbers, record a new engine, change the owner |
| `GET POST /services`, `PATCH /services/:id`, `PUT /services/:id/prices`, `PUT /services/:id/rules` | `catalog.manage` | Changes need it in every branch |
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
- **Extra work** is held, done and charged only after the customer agrees. A
  part that is not in stock never blocks the answer. It waits on the
  storekeeper's list instead.
- **Stock** changes only through `moveStock` in `src/stock/stock.ts`, which
  writes the reason next to the quantity. The quantity goes down when the part
  is handed over, not when it is agreed. A branch may draw from the main
  warehouse, but not from another branch.
- **Cost** is the average of the deliveries. Goods received without a cost come
  in at the current average until the accountant enters it. Pieces issued before
  that keep the cost they went out with.
- **Invoices.** Prices include VAT, and the invoice shows it separately when the
  center is registered. Numbers follow one another within the year. A car leaves
  only when its invoice is paid in full, and its warranties start on that day.
- **Locks.** A change to a visit or its invoice calls `lockWorkOrder` first.
  Stock is locked after it, through `lockStock`.
- **Reminders** are made every five minutes by `JobsService`. Each has a key, so
  several servers never send one twice. The due date is six months after the
  last visit, or whatever the center sets, and the distance uses the last
  reading we know.
- **Photos** are in `FILES_DIR`, named at random. Back it up with the database.
  They are only served through routes that check who is asking.
- **Accounts made by the reception** belong to the first person who signs in
  with that phone or email.
- **Time zone.** Opening hours are in Cairo time (`src/common/time.ts`).
- **Permanent records.** The database refuses to change or delete invoices,
  payments, credit notes, stock movements and the audit log.
- **Constraints that Prisma cannot express** are in
  `prisma/migrations/*_constraints`.

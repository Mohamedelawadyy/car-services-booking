# Car services booking

A car service app that is sold to several service centers or dealers, each with
its own name, look and database.

- [`apps/customer`](apps/customer): the customer's mobile app (Flutter)
- [`apps/dashboard`](apps/dashboard): the staff's dashboard (Next.js)
- [`apps/api`](apps/api): the server and its database (NestJS, PostgreSQL)

## Try it

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), then
run this in the folder of the code:

```
docker compose up --build
```

The first start downloads and builds for a while, mostly for the customer app.
Then open:

| What | Address | Sign in |
| --- | --- | --- |
| Dashboard | http://localhost:3001 | an email from below, password `demo-password` |
| Customer app, as a web page | http://localhost:8080 | `customer@example.com` |
| The mailbox with the customers' codes | http://localhost:8025 | |

| Dashboard email | Role |
| --- | --- |
| `manager@example.com` | General manager |
| `nasr@example.com` | Manager of the Nasr City branch |
| `reception@example.com` | Reception, Nasr City |
| `technician@example.com` | Technician, Nasr City |
| `store@example.com` | Storekeeper, 6 October |
| `accounts@example.com` | Accountant |
| `support@example.com` | Customer service |
| `marketing@example.com` | Marketing |

The demo has every optional part switched on. They are in the dashboard under
الإعدادات, then الإضافات. A real center starts with all of them off.

The demo visits are dated on the day of the first start. To start again from
nothing: `docker compose down -v`, then the same command.

To see the other look, start with `BRAND=madar` set, after `docker compose down -v`:

- PowerShell: `$env:BRAND="madar"; docker compose up --build`
- macOS and Linux: `BRAND=madar docker compose up --build`

Everything listens on this computer only. `BIND=0.0.0.0` opens it to the local
network, for trying the app on a phone. The passwords here are public, so never
do that on a network that you do not trust.

## A new buyer

1. Copy a folder in `apps/customer/brands` and change its name, colors, font and
   logo. The app and the dashboard both read it.
2. Give the buyer a server of their own with a database of its own, as described
   in [`apps/api`](apps/api) and [`apps/dashboard`](apps/dashboard).
3. In the dashboard: branches, services, staff, and how confirmation codes are
   sent.

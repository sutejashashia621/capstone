# ClothRelay

ClothRelay is a web application for clothing donations. A donor gives details of the clothes and asks for a pickup. Staff then move the donation through five stages until it gets to a recipient organisation. The donor can see each stage.

This project is a B.Tech CSE capstone project (CSET400C) at Bennett University.

## The problem

Many people have clothes that they do not use. It is difficult to give these clothes to people who need them:

- There is no standard way to describe a donation.
- Pickups are arranged informally.
- After the donor gives the clothes, the donor does not know what happened to them.

ClothRelay gives each donation a record. The record shows each stage, the date, and the person who did the action.

## How a donation moves

Each donation goes through these five stages, in this sequence:

| Stage | Who does the action |
|---|---|
| 1. Submitted | The donor sends the donation form. |
| 2. Verified | An administrator checks the donation. |
| 3. Pickup Assigned | An administrator assigns the pickup. |
| 4. Picked Up | Pickup staff collect the clothes. |
| 5. Delivered | Pickup staff give the clothes to a recipient organisation and record its name. |

A donation can move forward only one stage at a time. An administrator can move a donation back one stage to correct a mistake. The system keeps all changes in the history. It does not delete them.

## User roles

| Role | What the role can do |
|---|---|
| Donor | Make an account, send donations with photos, and see the stage of each donation. |
| Pickup staff | See all donations. Record the pickup and the delivery. |
| Administrator | Do all the pickup staff actions. Verify donations, assign pickups, move a donation back one stage, and read contact messages. |
| Owner | Do all the administrator actions. Change the role of other accounts. |

The server checks the role for each action. The user interface only shows or hides screens.

## Main features

- Accounts with email verification and password reset.
- A donation form for clothing type, size, condition, quantity, photos, pickup address and pickup date.
- Photos are checked and saved again as JPEG. This removes location data.
- A history of each donation that shows who did each action and when.
- A worklist for staff, with counts for each stage.
- A contact form and an inbox for administrators.
- Dates and times in Indian Standard Time.

## Technology

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express 5, TypeScript, Zod |
| Database | PostgreSQL, with Prisma |
| Security | Argon2id password hashes, server sessions in HttpOnly cookies, rate limits |
| Tests | Vitest, and a browser test with headless Chromium |

## Folders

| Folder | Contents |
|---|---|
| [`FRONTEND/`](FRONTEND/) | The web application that the user sees. |
| [`BACKEND/`](BACKEND/) | The REST API, the database schema and the migrations. |

Each folder has its own README with all the commands.

## Run the project on your computer

You must have Node.js 20.12 or later and PostgreSQL.

1. Make two PostgreSQL databases: `clothrelay_dev` and `clothrelay_test`.
2. Go to the `BACKEND` folder.
3. Copy `.env.example` to `.env`. Then write your values in `.env`.
4. Run `npm install`.
5. Run `npm run db:deploy` to make the tables.
6. Run `npm run db:seed` to add demonstration accounts and donations.
7. Run `npm run dev`. The API starts on `http://localhost:4000`.
8. Open a second terminal. Go to the `FRONTEND` folder.
9. Run `npm install`.
10. Run `npm run dev:http`. Then open `http://localhost:5173` in your browser.

The demonstration accounts are in [`FRONTEND/README.md`](FRONTEND/README.md). Use them only on your computer.

To use the frontend without the backend, run `npm run dev` in the `FRONTEND` folder. This mode uses demonstration data in the browser.

## Tests

| Command | Folder | What it tests |
|---|---|---|
| `npx vitest run` | `BACKEND` | The API, the database and the photo files. It uses the `clothrelay_test` database only. |
| `npm test` | `FRONTEND` | The frontend code. |
| `npm run e2e:http` | `FRONTEND` | The full donation process in a browser, with the real backend. |

The last full run passed all tests: 734 backend tests, 193 frontend tests and 154 browser checks.

## Current limits

- The project runs only on a local computer. It is not deployed.
- Real email delivery needs a verified email domain. Without one, the server can show the links in its console.
- There are no accounts for recipient organisations yet.
- A pickup is not assigned to a named staff member yet.

## Author

Sutejas Hashia (E23CSEU0047), Bennett University.
Mentor: Dr. Mayank Kumar Jain.

# Nightjar Cars: taxi booking and dispatch demo

**Live demo:** https://nightjar-cars.pages.dev

A private hire website with fare quotes, booking, simulated live tracking and a dispatch desk.

> This is a concept demo, not a real business or client. The company, drivers, prices and bookings are made up; place names and map data are real Manchester. It was built with AI assistance.

![Screenshot](docs/screenshot.png)

## Features
- Fare shown before you book; book now or up to 7 days ahead
- Ride tracking with status and a moving car (simulated)
- Dispatch desk: job queue, assign and reassign the nearest driver, driver duty
- Each driver can be assigned to only one job at a time

## Built with
Next.js (static export), React, TypeScript, Cloudflare Pages Functions and D1 (SQLite).

## Demo limits
No real GPS, payments, SMS or email, and no staff or driver logins. The dispatch desk has no password on purpose, so never enter real personal data.

## Run locally
```bash
npm install
npm run db
npm run build
npm run preview   # http://localhost:3003
npm test          # rule checks
```

## Credits
- Map data © OpenStreetMap contributors, [Open Database Licence](https://www.openstreetmap.org/copyright)
- "Generic Sedan Car" by Márcio Meireles, CC BY 4.0. See `public/models/CREDITS.txt`
- Images generated with ChatGPT

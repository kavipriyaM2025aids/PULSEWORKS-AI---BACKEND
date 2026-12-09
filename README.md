# PulseWorks AI Backend

## Run locally

Copy `.env.example` to `.env`, set the local MongoDB URI and a development JWT secret, then run:

```bash
npm install
npm run dev
```

## Deploy on Render

Use this repository as a Render Web Service with:

- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`

Set these variables in the Render service's Environment settings. Do not commit the real values:

- `MONGO_URI`: a reachable MongoDB Atlas connection string; a localhost URI cannot work from Render.
- `JWT_SECRET`: a strong, unique secret.
- `CLIENT_URL`: the deployed frontend's origin, such as its Vercel URL.
- `CORS_ORIGINS`: optional comma-separated additional frontend origins.

Render's `PORT` and `NODE_ENV` values are used automatically. Startup fails with a configuration error if production is missing `MONGO_URI` or `JWT_SECRET`, or if `MONGO_URI` points to localhost.

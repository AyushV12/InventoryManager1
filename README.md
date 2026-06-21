# Stockroom — Inventory & Order Management

A containerized full-stack assessment project built with React, FastAPI, PostgreSQL, and Docker Compose.

## Features

- Product CRUD with unique SKUs and non-negative inventory
- Customer management with unique email addresses
- Transactional order placement with row locks, automatic totals, and stock deduction
- Order cancellation restores inventory
- Responsive dashboard with low-stock monitoring
- Validation, consistent HTTP errors, health checks, CORS, and API documentation

## Run with Docker

1. Copy `.env.example` to `.env` and replace `POSTGRES_PASSWORD`.
2. Run `docker compose up --build`.
3. Open the UI at `http://localhost:3000` and API docs at `http://localhost:8000/docs`.

PostgreSQL data persists in the named `postgres_data` volume. Stop with `docker compose down`; add `-v` only when you intentionally want to erase the database.

## Local development

Start PostgreSQL, set `DATABASE_URL`, then:

```bash
cd backend
python -m venv .venv
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLAlchemy PostgreSQL connection URL |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Component database settings used by Docker Compose; safe for passwords containing URL-special characters |
| `BACKEND_CORS_ORIGINS` | Comma-separated permitted frontend origins |
| `VITE_API_URL` | Public backend base URL embedded in the frontend build |

## Deployment

### Backend and database (Render)

Create a Render PostgreSQL database and a Web Service rooted at `backend` using its Dockerfile. Set `DATABASE_URL` to Render's external connection string, changing the scheme to `postgresql+psycopg://`, and set `BACKEND_CORS_ORIGINS` to the final frontend URL. The health endpoint is `/health`.

### Frontend (Vercel or Netlify)

Set the project root to `frontend`, build command to `npm run build`, output directory to `dist`, and `VITE_API_URL` to the public backend URL. Add the resulting frontend URL to the backend CORS variable and redeploy the backend.

### Docker Hub

```bash
docker build -t YOUR_DOCKERHUB_USER/inventory-api:1.0.0 backend
docker login
docker push YOUR_DOCKERHUB_USER/inventory-api:1.0.0
```

Public GitHub, Docker Hub, Render, and Vercel/Netlify URLs require accounts and credentials and therefore must be created by the submitter.

## API

FastAPI exposes interactive documentation at `/docs`. Main routes: `/products`, `/customers`, `/orders`, `/dashboard`, and `/health`.

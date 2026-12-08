# Gardening Local Development

The application uses a Django GraphQL backend and a Next.js frontend.
Use Python 3.13 and Node.js 22 for the local setup.

## Initial Setup (PowerShell)

From the repository root:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

Replace `DJANGO_SECRET_KEY` in `backend/.env` with a random secret. One can
be generated with:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(64))"
```

Do not overwrite existing environment files when restarting an installed setup.
Environment files, the virtual environment, dependencies, and local data are
excluded from Git.

Install frontend dependencies from the `frontend` directory:

```powershell
npm.cmd ci
```

## Start The Backend

From the `backend` directory:

```powershell
..\.venv\Scripts\python.exe manage.py migrate --noinput
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload
```

GraphQL is available at http://127.0.0.1:8000/graphql/.
The default configuration creates `backend/db.sqlite3` and stores uploaded
photos in `backend/media/`. Existing files in `data/` are not imported or changed.
Set the PostgreSQL environment variables in Django settings only if you intend
to use PostgreSQL instead of the local SQLite database.

## Start The Frontend

In a second terminal, from the `frontend` directory:

```powershell
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

Open http://127.0.0.1:3000. Next.js proxies GraphQL, uploads, admin, static files,
and media requests to the backend. No separate browser CORS setup is necessary.
Stop each server with Ctrl+C in its terminal. These commands bind to loopback
only; the development configuration is not suitable for public deployment.

The database starts empty. To use Django admin, create your own administrator
from the `backend` directory:

```powershell
..\.venv\Scripts\python.exe manage.py createsuperuser
```

## Original Artifact

The original codebase is in the `original/` directory.

## Checks

From the `backend` directory:

```powershell
..\.venv\Scripts\python.exe manage.py check
..\.venv\Scripts\python.exe -m pytest --ds=gardening.settings --import-mode=importlib tests -q
```

From the `frontend` directory:

```powershell
npm.cmd test -- --runInBand
npm.cmd run lint
```

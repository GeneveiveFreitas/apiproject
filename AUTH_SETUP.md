# Google sign-in setup

1. In Google Cloud Console, create an OAuth 2.0 client ID for a Web application.
2. Add each app origin (for example, `http://localhost:3000` and the deployed HTTPS origin) to **Authorized JavaScript origins**.
3. Set `GOOGLE_CLIENT_ID` in the server environment to that client ID. Do not put a Google client secret in the browser or this repository.
4. Configure `MONGODB_URI` in the server environment. `MONGODB_DB` is optional and defaults to `apiproject`.

The app verifies Google ID tokens on the server. It stores the verified Google subject, email, display name, and picture in `users`; only a hash of each random, HTTP-only session token is stored in `authSessions`. Folders and palettes are scoped to that Google subject. Existing records without an owner are left untouched and are not exposed to signed-in users.

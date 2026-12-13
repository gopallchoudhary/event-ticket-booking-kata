BEGIN;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER';
CREATE UNIQUE INDEX users_email_normalized ON users(lower(btrim(email)));
COMMIT;

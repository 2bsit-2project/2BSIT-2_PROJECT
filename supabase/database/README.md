# Database rebuild order

Run in the Supabase SQL Editor on an EMPTY database, in this order.
Never run file 1 on the live database (it has DROP TABLE).

1. supabase/database/sprint1_HopeDB_audit.sql
2. supabase/S2-DBA-01.sql
3. supabase/S2-DBA-06.sql
4. supabase/S3-DBA-01.sql
5. supabase/S3-DBA-02.sql (skip part 4, the test)
6. supabase/S3-DBA-03.sql (skip part 4, the test)
7. supabase/S3-DBA-06.sql
8. supabase/S4-DBA-01.sql
9. supabase/S4-DBA-02.sql
10. supabase/S4-DBA-03.sql
11. supabase/S4-DBA-04.sql

Other DBA files are tests and proof queries only.

## Notes
- Never commit .env or backup.sql.
- Deletes are soft (is_deleted = true).

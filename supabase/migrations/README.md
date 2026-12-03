# Database SQL

AI Studio does not run these files by itself: ask its chat to run them (README step 3). A new copy of fRedirect needs only these, in this order:

1. `20261202170000_fredirect_schema.sql`: every table the app uses.
2. `20261203090000_site_settings.sql`: the Site settings table.
3. `20261203120000_connect_codes.sql`: one-time codes for the `/connect` page (apps that connect an account).

When you pull a newer version of this repository, run any file listed here that you have not run yet.

## The other files: don't run them

AI Studio's chat saves a copy of the SQL it runs into this folder. These are those copies from fredirect.com's own project, kept as its record:

- `20261202142043_fredirect_schema_tables_indexes_and_rls.sql`, `20261202194046_add_site_settings_table.sql` and `20261203111201_add_connect_codes_table_for_connect_one.sql`: the same SQL as the files above.
- `20261203003437_drop_unused_starter_links_table_and.sql`: removed a `links` table and an `increment_clicks` function that came with the project AI Studio started fredirect.com from. A new copy never had them; running it there changes nothing.

Your own project's chat will add its copies here the same way when it runs these files.

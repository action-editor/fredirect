# Database SQL

AI Studio does not run these files by itself: ask its chat to run them (README step 3). A new copy of fRedirect needs only these two, in this order:

1. `20261202170000_fredirect_schema.sql`: every table the app uses.
2. `20261203090000_site_settings.sql`: the Site settings table.

When you pull a newer version of this repository, run any file listed here that you have not run yet.

## The other files: don't run them

AI Studio's chat saves a copy of the SQL it runs into this folder. These are those copies from fredirect.com's own project, kept as its record:

- `20261202142043_fredirect_schema_tables_indexes_and_rls.sql` and `20261202194046_add_site_settings_table.sql`: the same SQL as the two files above.
- `20261202141011_add_short_links_table.sql`, `20261202141021_create_click_increment_function.sql` and `20261202141031_grant_execute_on_click_function.sql`: a `links` table and an `increment_clicks` function from the project AI Studio started with, before this code replaced it. The app does not use them.

Your own project's chat will add its copies here the same way when it runs the two files.

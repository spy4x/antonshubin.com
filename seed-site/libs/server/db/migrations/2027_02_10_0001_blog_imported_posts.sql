-- The old website's post files already imported (`deno task blog:import`), by file name. No
-- reference to blog_posts: a deleted post stays recorded, so the import never writes it again.
CREATE TABLE blog_imported_posts (
    slug VARCHAR(100) PRIMARY KEY,
    imported_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

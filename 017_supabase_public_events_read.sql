-- Allow public (anon) read of published events on the marketing site.
ALTER TABLE events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published events" ON events;
CREATE POLICY "Public can read published events"
ON events
FOR SELECT
TO anon, authenticated
USING (is_published = true);

-- Idempotent: policies may already exist from 005
DROP POLICY IF EXISTS "Allow authenticated users to manage batches" ON batches;
DROP POLICY IF EXISTS "Allow anon users to manage batches" ON batches;

-- Create policies for batches - Allow all operations to authenticated and anon users
CREATE POLICY "Allow authenticated users to manage batches"
ON batches
FOR ALL
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow anon users to manage batches"
ON batches
FOR ALL
TO anon
USING (true)
WITH CHECK (true);
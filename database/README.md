# Database setup and data handling

Run npm run db:init inside backend. Startup also ensures the collections exist. The initializer does not drop existing collections. Use a new database because incompatible documents or duplicate keys can prevent index creation.

## Model

- backend/config/schema.json defines default fields. A null default allows the field to be populated later. A utcNow marker produces a UTC timestamp on insert.
- backend/config/model.js defines unique keys and document construction. backend/config/indexes.json defines additional lookup indexes. The database bootstrap adds numeric ID validation on new domain collections and partial unique indexes for active bed assignments.
- Each domain document uses numeric id and _id. _sequences holds numeric counters. References such as room_id, student_id and invoice_id link documents. Transactions keep related writes together where the source workflow uses a transaction.
- The source contained 11 base table definitions and additional migrations. The application uses more fields than the base schema. For example, rooms.total_beds and room_allocation.allocation_date are used by the current controllers. The older capacity and allocated_date fields are retained for compatibility. No historic rows were present.

## Backup and migration

Store backups independently of the hosting provider. Back up all domain collections and _sequences together. Also back up backend/uploads and private_uploads separately from MongoDB. Keep exported data encrypted and verify restore on a disposable database. Do not commit backups or credentials.

If you recover an Aiven export, map its fields and IDs in a separate staging database first. Check uniqueness, valid references, active beds, outstanding fee totals and password formats. Set each counter to at least the maximum imported ID. Verify the application against the staged data before switching over. No historic data import has been performed.

## Repeat the automated checks

Run the following from the backend folder on a disposable MongoDB replica set. This example assumes a local set named rs0. The test user must be able to create and drop temporary databases.

```powershell
$env:MONGODB_TEST_URI = "mongodb://127.0.0.1:27017/?replicaSet=rs0"
npm test
npm run test:operations
```

Both suites use random hostel_test_ database names and remove their test database on completion. The API suite makes requests and checks selected results. The operation suite uses synthetic values to check pipeline execution and rolls back test writes. It does not verify correctness of every returned field or every conditional branch.

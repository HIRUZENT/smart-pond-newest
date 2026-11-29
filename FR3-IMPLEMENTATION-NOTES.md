# SMART-POND FR-3 implementation notes

The FR-3 activity workspace is implemented as a dedicated component. The shared `ModuleWorkspace` remains unchanged for other modules.

The activity form is aligned with the supplied UI design:

- Main activity data: action name, target pond, execution date, start time, completion time, SOP instruction, field operator/device, and two status choices.
- Operational goods: direction (stock out / stock in), inventory item, automatic unit, quantity, evidence upload, add-row and remove-row controls.
- Evidence files are linked to their exact inventory movement row.
- Selecting a device requires that it is active and assigned to the selected pond.
- Stock updates and inventory ledger entries are written in a Prisma transaction.

Apply the migration and regenerate Prisma Client before running the app:

```bash
npx prisma migrate deploy
npx prisma generate
```

Local file uploads are stored under `storage/activity-attachments/`. This local storage adapter is intended for local/single-machine deployments; use shared object storage for multi-instance or serverless deployment.

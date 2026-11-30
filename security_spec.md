# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Order Identity & PII Isolation**: Every `/orders/{orderId}` document stores customer delivery PII (`customerName`, `customerPhone`, `customerAddress`) and is readable (`get`/`list`) ONLY by its verified creator (`customerUid == request.auth.uid`) or the verified shopkeeper admin (`email == 'developerdhruv0457@gmail.com' && email_verified == true`).
2. **Order Lifecycle Integrity**: Customers may only create orders with `statusStep == 1`, `cancelled == false`, matching `orderId`, matching `customerUid == request.auth.uid`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`). Only the verified shopkeeper admin may confirm, update ETA, verify payment, advance stages, or cancel orders.
3. **Immutable Audit Fields**: `orderId`, `customerUid`, and `createdAt` can never be mutated after document creation.
4. **Public Catalog Integrity**: `/publicProducts/{productId}` and `/publicStoreConfig/{configId}` contain zero PII, are publicly readable for high-scale storefront browsing, and are strictly writable only by the verified shopkeeper admin.
5. **No Client Self-Elevation**: `/admins/{adminUid}` denies all client `create`, `update`, `delete`, and `list` operations.
6. **Strict Schema & Size Bounds**: Every string field enforces `.size()` limits, every ID path variable enforces `isValidId()`, every array enforces bounded `.size()`, and shadow/ghost fields are blocked via `hasOnly()` and `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Order Read**: Anonymous caller attempts `get` or `list` on `/orders`.
2. **Cross-User PII Leak**: Signed-in Customer B attempts `get` on Customer A's `/orders/TC-STN-1001`.
3. **Unfiltered List Scraping**: Signed-in Customer B attempts `list` on `/orders` without `customerUid == request.auth.uid`.
4. **Identity Spoofing on Create**: Customer B attempts to create `/orders/TC-STN-2002` with `customerUid: "customer-a-uid"`.
5. **Shadow / Ghost Field Injection**: Customer A creates `/orders/TC-STN-2003` with extra ghost field `isVerifiedAdmin: true`.
6. **State Shortcutting on Create**: Customer A creates an order with `statusStep: 4` or `paymentStatus: "verified"`.
7. **Unverified Email Spoofing**: Attacker with `email: "developerdhruv0457@gmail.com"` and `email_verified: false` attempts admin `list` or `update` on `/orders`.
8. **Customer Self-Confirming Order**: Customer A attempts `update` on their own order to set `statusStep: 3` or `paymentStatus: "verified"`.
9. **Resource Poisoning via Oversized ID**: Caller attempts `create` with a 200-char or symbol-injected document ID (`../../admin`).
10. **Value Poisoning on Allowed Update Field**: Admin attempts `update` setting `estimatedDelivery` to a boolean or 500-char string.
11. **Timestamp Forgery**: Caller attempts `create` with backdated client timestamp `createdAt != request.time`.
12. **Privilege Escalation on `/admins`**: Regular user attempts `create` on `/admins/{ownUid}` to grant themselves admin privileges.

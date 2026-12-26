# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 14. What does the database have to promise?

**The case.** A visitor says yes, the page shows it, and the power fails. A Postgres can be set to confirm a change before it is on the disk. Then that yes can be gone, or the record that an email may have gone out, and a second one could follow. [Rules for storage](../../docs/architecture/rules/hosts.md#rules-for-storage) ask for durable storage, and do not say who checks it.

**Recommendation, which the code follows.** At its start, the program refuses a Postgres that has `fsync`, `full_page_writes` or `synchronous_commit` turned off. Its own Postgres on a Mac also writes past the drive's memory (`wal_sync_method = fsync_writethrough`).

**What is still open.** The wording. The same rule still names SQLite for one machine. The owner chose on 2026-12-26 to bring our own Postgres on a Mac, and to use an ordinary Postgres on a server.

The next question gets number 15.

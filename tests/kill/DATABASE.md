# The Mac database after a crash

Each case has a private HOME under `/tmp`. The commands choose their own Postgres.
The [storage rules](../../docs/architecture/rules/hosts.md#rules-for-storage)
apply to every answer that reached the caller. If the answer was lost, an
exact repeat must find the committed decision or make it once.

| Case | Allowed end states |
| --- | --- |
| First start in an empty HOME | Kill the command alone or with its descendants during initialization, server startup or shutdown. The next command works without repairs. A repeated creation leaves one Execution and one input. |
| Start and stop with accepted data | At the same interruptions the next command still finds the original Execution, its input and the answer to its creation. At most one server runs on the folder at a time. The last command to finish leaves none. |
| Postgres dies during S1 | Kill just the postmaster or the whole server at successive database calls. The live worker starts a replacement and finishes the work without another command starting the database for it. |
| Program and Postgres die together | The next worker recovers the accepted input, turn, approval and any admitted attempt. [S1 after a crash](README.md) gives the allowed results at each boundary. |
| A send is in doubt | Before admission the approved email still has to go out. After admission there can be zero or one email. Without a service promise an uncertain attempt stays unknown and is never retried. A confirmed success has one matching email. |
| Postgres restarts while the service holds its answer | The ledger already has one email and the record has one attempt without evidence. The live worker receives the confirmation after restart. It completes with that same attempt, one success and no second call. |
| Two to six commands share a HOME | Overlap starts, writes and exits. Kill some callers and kill the server once. Every surviving caller succeeds. One caller leaving must not stop a server another still needs. Every returned answer survives and repeating a lost request creates at most one Execution for its key. The last exit stops the server. |
| Old, empty or damaged `postmaster.pid` | Startup succeeds or the command explains the problem. With the bad file out of the way the original data are still there. |
| The PID names a living program or a different Postgres | The same two answers are allowed. The other process stays alive and the other database stays separate and usable. |
| HOME contains a space, follows a symbolic link, exceeds the socket path limit or cannot be written | The command works on the same data or says why it cannot. With the original path and permissions restored, the accepted data are unchanged. |
| The data directory names another Postgres version | The command works or explains the incompatibility. It must not replace the database. Restoring the version marker leaves the original record readable. |

Check the [database lifetime](../../src/arrokothi/README.md#the-database) before
cleanup. Recover a killed server in its own folder and stop it before removing
the folder. An interrupted `initdb` can also leave detached shared memory.
Only remove a new segment owned by the test user and traced to this case.

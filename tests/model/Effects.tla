------------------------------- MODULE Effects -------------------------------
EXTENDS Naturals, Sequences

CONSTANTS Promise, UnsafeRetry, FrozenOnly
ASSUME /\ Promise \in {"none", "once", "lookup", "window"}
       /\ UnsafeRetry \in BOOLEAN /\ FrozenOnly \in BOOLEAN

Actions == 1..2
Workers == {"A", "B"}
\* An atom names the entire bound request (including the action ID). All other
\* fields are fixed for this Execution. A correction gets a different atom.
Request(a) == IF a = 1 THEN "original" ELSE "correction"
Requests == {Request(a) : a \in Actions}

VARIABLES life, action, attempts, worker, lock, emails, expired, mail,
          debt, badAdmission
vars == <<life, action, attempts, worker, lock, emails, expired, mail,
          debt, badAdmission>>

Live == life = "live"
Slots(a) == DOMAIN attempts[a]
Has(a) == Len(attempts[a]) > 0
Closed(a) == action[a].status \in {"denied", "withdrawn", "cancelled"}
Abandoned(a) == action[a].status = "abandoned"
Any(a, v) == \E i \in Slots(a) : attempts[a][i].obs = v
Verdict(a) ==
    CASE action[a].report # "-" -> action[a].report
      [] OTHER -> IF Any(a, "success") THEN "success"
                  ELSE IF Has(a) /\ (\A i \in Slots(a) : attempts[a][i].obs = "rejected")
                       THEN "failure"
                       ELSE IF Any(a, "unknown") THEN "unknown" ELSE "unsettled"

Init ==
    /\ life = "live"
    /\ action = [a \in Actions |-> [status |-> "absent", yes |-> "-", report |-> "-"]]
    /\ attempts = [a \in Actions |-> <<>>]
    /\ worker = [w \in Workers |-> "up"]
    /\ lock = "A"
    /\ emails = [a \in Actions |-> 0]
    /\ expired = {}
    /\ mail = {} /\ debt = {} /\ badAdmission = FALSE

\* This Runtime always waits for news of every proposed action. A nonempty
\* mailbox means READY. An accepted batch covers all pending news at once.
Publish(a) == mail' = IF Live THEN mail \cup {a} ELSE mail
Deliver ==
    /\ Live /\ mail # {}
    /\ mail' = {}
    /\ UNCHANGED <<life, action, attempts, worker, lock, emails, expired>>

\* A proposal here is the acceptance of the Outcome carrying it.
Propose(a) ==
    /\ Live /\ action[a].status = "absent"
    /\ action' = [action EXCEPT ![a].status = "open"]
    /\ UNCHANGED <<life, attempts, worker, lock, emails, expired, mail>>

Undecided(a) == action[a].status = "open" /\ action[a].yes = "-"
Approve(a, request) ==
    /\ Undecided(a) /\ request = Request(a)
    /\ action' = [action EXCEPT ![a].yes = request]
    /\ UNCHANGED <<life, attempts, worker, lock, emails, expired, mail>>
Deny(a) ==
    /\ Undecided(a)
    /\ action' = [action EXCEPT ![a].status = "denied"]
    /\ Publish(a)
    /\ UNCHANGED <<life, attempts, worker, lock, emails, expired>>

\* Either source can withdraw before admission. Afterwards an Outcome's
\* withdrawal stutters. Only the application can stop further admissions.
Withdraw(a) ==
    /\ action[a].status = "open"
    /\ action' = [action EXCEPT ![a].status = IF Has(a) THEN "stopped" ELSE "withdrawn"]
    /\ IF Has(a) THEN UNCHANGED mail ELSE Publish(a)
    /\ UNCHANGED <<life, attempts, worker, lock, emails, expired>>

MayRetry(a) ==
    /\ Verdict(a) = "unknown" /\ ~Any(a, "pending")
    /\ (UnsafeRetry \/ Promise = "once" \/ (Promise = "window" /\ a \notin expired))
Admit(a, w) ==
    /\ w = lock /\ worker[w] = "up"
    /\ life # "cancelled" /\ action[a].status = "open"
    /\ action[a].yes = Request(a)
    /\ Len(attempts[1]) + Len(attempts[2]) < 2
    /\ (~Has(a) \/ MayRetry(a))
    /\ attempts' = [attempts EXCEPT ![a] = Append(@,
           [owner |-> w, request |-> Request(a), phase |-> "armed", obs |-> "pending"])]
    /\ UNCHANGED <<life, action, worker, lock, emails, expired, mail>>

ChangeWorker(w, state) ==
    /\ worker' = [worker EXCEPT ![w] = state]
    /\ UNCHANGED <<life, action, attempts, lock, emails, expired, mail>>
Freeze(w) == worker[w] = "up" /\ ChangeWorker(w, "frozen")
Wake(w) == worker[w] = "frozen" /\ ChangeWorker(w, "up")
Crash(w) == worker[w] # "dead" /\ ChangeWorker(w, "dead")
MoveLock(w) ==
    /\ worker[lock] # "up" /\ worker[w] = "up"
    /\ lock' = w
    /\ UNCHANGED <<life, action, attempts, worker, emails, expired, mail>>

\* A crashed process cannot wake. A frozen one may still possess its send.
\* Neither losing the lock nor cancellation recalls an admitted attempt.
Send(a, i) ==
    /\ attempts[a][i].phase = "armed"
    /\ worker[attempts[a][i].owner] = "up"
    /\ attempts' = [attempts EXCEPT ![a][i].phase = "wire"]
    /\ UNCHANGED <<life, action, worker, lock, emails, expired, mail>>

Remembered(a) ==
    emails[a] > 0 /\ (Promise = "once" \/ (Promise = "window" /\ a \notin expired))
ServiceActs(a, i) ==
    /\ attempts[a][i].phase = "wire"
    /\ emails' = [emails EXCEPT ![a] = IF Remembered(a) THEN @ ELSE @ + 1]
    /\ attempts' = [attempts EXCEPT ![a][i].phase = "receipt"]
    /\ UNCHANGED <<life, action, worker, lock, expired, mail>>
ServiceRejects(a, i) ==
    /\ attempts[a][i].phase = "wire" /\ ~Remembered(a)
    /\ attempts' = [attempts EXCEPT ![a][i].phase = "refusal"]
    /\ UNCHANGED <<life, action, worker, lock, emails, expired, mail>>

\* In the focused run the original must still be frozen before its send
\* when the provider forgets the retry. The ordinary window run is unrestricted.
FrozenFirst(a) ==
    /\ Len(attempts[a]) = 2
    /\ attempts[a][1].phase = "armed"
    /\ worker[attempts[a][1].owner] = "frozen"
    /\ attempts[a][2].owner # attempts[a][1].owner
Forget(a) ==
    /\ Promise = "window" /\ a \notin expired /\ emails[a] = 1
    /\ (~FrozenOnly \/ FrozenFirst(a))
    /\ expired' = expired \cup {a}
    /\ UNCHANGED <<life, action, attempts, worker, lock, emails, mail>>

\* Record uncertainty at takeover or timeout. The actual request or its
\* reply can still arrive, including after a person abandons the duty.
Unknown(a, i) ==
    LET t == attempts[a][i] IN
    /\ t.obs = "pending"
    /\ (t.phase = "wire" \/ (t.owner # lock /\ worker[lock] = "up"))
    /\ attempts' = [attempts EXCEPT ![a][i].obs = "unknown"]
    /\ Publish(a)
    /\ UNCHANGED <<life, action, worker, lock, emails, expired>>
Answer(a, i, lost) ==
    LET t == attempts[a][i]
        ok == t.phase = "receipt"
        v == IF lost THEN "unknown" ELSE IF ok THEN "success" ELSE "rejected"
    IN
    /\ t.phase \in {"receipt", "refusal"}
    /\ attempts' = [attempts EXCEPT ![a][i].phase = IF ok THEN "acted" ELSE "refused",
                                     ![a][i].obs = v]
    /\ IF t.obs # v THEN Publish(a) ELSE UNCHANGED mail
    /\ UNCHANGED <<life, action, worker, lock, emails, expired>>

Report(a, result) ==
    /\ Verdict(a) = "unknown"
    /\ action' = [action EXCEPT ![a].report = result]
    /\ Publish(a)
    /\ UNCHANGED <<life, attempts, worker, lock, emails, expired>>
Lookup(a) ==
    \* A miss stutters. Only a positive lookup supplies evidence.
    /\ Promise = "lookup" /\ emails[a] > 0 /\ Report(a, "success")
Person(a) ==
    /\ ~Abandoned(a)
    /\ \/ /\ emails[a] > 0 /\ Report(a, "success")
       \/ /\ \A i \in Slots(a) : attempts[a][i].phase \in {"refusal", "refused"}
          /\ Report(a, "failure")
       \/ /\ Verdict(a) = "unknown"
          /\ action' = [action EXCEPT ![a].status = "abandoned"]
          /\ Publish(a)
          /\ UNCHANGED <<life, attempts, worker, lock, emails, expired>>

Cancel ==
    /\ Live /\ life' = "cancelled" /\ mail' = {}
    /\ action' = [a \in Actions |->
          IF action[a].status = "open"
          THEN [action[a] EXCEPT !.status = IF Has(a) THEN "stopped" ELSE "cancelled"]
          ELSE action[a]]
    /\ UNCHANGED <<attempts, worker, lock, emails, expired>>
Fail ==
    /\ Live /\ life' = "failed" /\ mail' = {}
    /\ UNCHANGED <<action, attempts, worker, lock, emails, expired>>
Complete ==
    /\ Live /\ mail = {}
    /\ \A a \in Actions :
        action[a].status \in {"absent", "denied", "withdrawn", "abandoned"}
        \/ Verdict(a) \in {"success", "failure"}
    /\ life' = "completed"
    /\ UNCHANGED <<action, attempts, worker, lock, emails, expired, mail>>

Step ==
    \/ \E a \in Actions :
          \/ Propose(a) \/ Deny(a) \/ Withdraw(a)
          \/ \E request \in Requests : Approve(a, request)
          \/ \E w \in Workers : Admit(a, w)
          \/ \E i \in Slots(a) :
                \/ Send(a, i) \/ ServiceActs(a, i) \/ ServiceRejects(a, i)
                \/ Answer(a, i, TRUE) \/ Answer(a, i, FALSE) \/ Unknown(a, i)
          \/ Lookup(a) \/ Person(a) \/ Forget(a)
    \/ \E w \in Workers : Freeze(w) \/ Wake(w) \/ Crash(w) \/ MoveLock(w)
    \/ Deliver \/ Cancel \/ Complete \/ Fail

\* Observers do not enable or disable any step. Derive the obligation
\* independently from changes in the record, without consulting Publish.
News(a) ==
    <<Closed(a), Abandoned(a), action[a].report,
      {i \in Slots(a) : attempts[a][i].obs = "unknown"},
      {i \in Slots(a) : attempts[a][i].obs = "success"},
      {i \in Slots(a) : attempts[a][i].obs = "rejected"}>>
Next ==
    /\ Step
    /\ badAdmission' = (badAdmission \/ \E a \in Actions :
          Len(attempts'[a]) > Len(attempts[a]) /\
          (life = "cancelled" \/ action[a].status \in {"withdrawn", "stopped", "cancelled"}))
    /\ debt' = IF life' \in {"cancelled", "failed"} \/ (mail # {} /\ mail' = {})
               THEN {} ELSE debt \cup {a \in Actions : Live /\ News(a)' # News(a)}

Spec == Init /\ [][Next]_vars /\ WF_vars(Deliver /\ debt' = {} /\ UNCHANGED badAdmission)
AtMostOnce == \A a \in Actions : emails[a] <= 1
ExactConsent ==
    \A a \in Actions :
        /\ emails[a] > 0 => (Has(a) /\ action[a].yes = Request(a))
        /\ \A i \in Slots(a) :
              attempts[a][i].request = action[a].yes /\ action[a].yes = Request(a)
AdmissionFence == ~badAdmission
HonestFailure ==
    \A a \in Actions : Verdict(a) = "failure" =>
        /\ emails[a] = 0
        /\ \A i \in Slots(a) :
             LET t == attempts[a][i] IN
             ~(t.phase = "wire" \/ (t.phase = "armed" /\ worker[t.owner] # "dead"))
NothingOwed ==
    life = "completed" =>
        /\ debt = {}
        /\ \A a \in Actions : action[a].status # "absent" =>
             Closed(a) \/ Abandoned(a) \/ Verdict(a) \in {"success", "failure"}
Mailbox == debt = mail
EventuallyTold == \A a \in Actions : (a \in debt) ~> (a \notin debt)
=============================================================================

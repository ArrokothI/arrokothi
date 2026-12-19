# 9. The reply is lost

*Request keys*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** Did my request happen, and how do I ask again without doing it twice?

**Where the report is.** One fact changes: on Monday, the connection drops before the Kernel's answer to the create request reaches the application.

**Names it introduces.**

- **Request key**: a name the caller chooses for one request, often called an idempotency key elsewhere. The Kernel keeps who sent the request, what it was for, the key, a fingerprint of its content and the answer it gave. A repeat gets that same answer instead of happening twice.

**How they work together.**

1. The application cannot tell whether week 37 was created. It sends the same request again, with the same key, `week-37`.
2. The Kernel has seen `week-37` from this caller, with the same content. It creates nothing, and gives the answer it gave on Monday: week 37's ID.
3. Input works the same way. The editor's answer, sent twice under one key, is recorded once.

**What you can now predict.** Someone reuses `week-37` for week 38's request. Same key, different content: the Kernel refuses it as a conflict and changes nothing. The Kernel keeps the stored answer for a published period (chapter 13). A repeat after that is refused, never quietly treated as new work.

**Easy to confuse.** Identical content does not mean the same request. Two identical requests might both be wanted. Only the key says "this is the same request again".

**Writer's notes.** No *scope*, *namespace*, *boundary* or *receipt*. "From the same caller" says it, and the rule is one rule for every request that changes something ([W11](../plan/withdrawn.md#w11)). State it about week 37 where its conditions are not all given. Creation itself is told in chapter 1; this chapter starts from the lost reply.

**Exact rules.** `rules/requests.md`, written with chapter 1.

**Sources.** [The first example](core/requests-and-identity.md#a-first-example), [request key](core/requests-and-identity.md#request-key-and-input-id), [receipts](core/requests-and-identity.md#acceptance-boundary-and-receipt), [how long a receipt answers](core/requests-and-identity.md#how-long-a-receipt-answers-retries), [retrying the request](core/requests-and-identity.md#creating-an-execution-and-retrying-the-request), [the lost-response cases](core/requests-and-identity.md#the-lost-response-cases), [a key used twice](core/requests-and-identity.md#when-a-key-is-used-twice).

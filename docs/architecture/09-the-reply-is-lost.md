# 9. The reply is lost

*Request keys and receipts*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** Did my request happen, and how do I ask again without doing it twice?

**Where the report is.** One fact changes: on Monday, the connection drops before the Kernel's answer to the create request reaches the application.

**Names it introduces.**

- **Request key**: a name the caller chooses for one request. The Kernel treats a second request with the same key from the same caller as the same request.
- **Receipt**: the Kernel's record that it accepted something, such as a creation or an input. Asking again returns the original receipt.

**How they work together.**

1. The application cannot tell whether week 37 was created. It sends the same request again, with the same key, `week-37`.
2. The Kernel has seen `week-37` from this caller. It creates nothing, and answers with week 37's ID and the original receipt.
3. Input works the same way. The editor's answer, sent twice under one key, is recorded once.

**What you can now predict.** Someone reuses `week-37` for week 38's request. Same key, different content: the Kernel refuses it as a conflict and changes nothing. A receipt answers repeats only for as long as it is kept (chapter 13).

**Easy to confuse.** Identical content does not mean the same request. Two identical requests might both be wanted. Only the key says "this is the same request again".

**Writer's notes.** No *scope*, *namespace* or *boundary*. "From the same caller" says it. Creation itself is told in chapter 1; this chapter starts from the lost reply.

**Exact rules.** `rules/requests.md`, written with chapter 1.

**Sources.** [The first example](core/requests-and-identity.md#a-first-example), [request key](core/requests-and-identity.md#request-key-and-input-id), [receipts](core/requests-and-identity.md#acceptance-boundary-and-receipt), [how long a receipt answers](core/requests-and-identity.md#how-long-a-receipt-answers-retries), [retrying the request](core/requests-and-identity.md#creating-an-execution-and-retrying-the-request), [the lost-response cases](core/requests-and-identity.md#the-lost-response-cases), [a key used twice](core/requests-and-identity.md#when-a-key-is-used-twice).

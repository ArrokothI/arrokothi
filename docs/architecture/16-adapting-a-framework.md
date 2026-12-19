# 16. Adapting a framework

*Drivers and external protocols*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What must a Driver preserve when it adapts an existing framework, and how do outside protocols map onto ArrokothI?

**Where the report is.** The report agent is built with an existing agent framework. Someone has to write its Driver. The sales tools the agent uses come from an MCP server.

**Names it introduces.**

- **Support record**: a Driver's published statement of which guarantees it supports for its Runtime, with the evidence for each.
- **Native capability**: something the framework already does by itself, such as retrying, remembering or pausing for a person. The Driver keeps it, or declares that it is not supported.
- **Mediated tool sequence**: how a Driver pauses the framework at a tool call and resumes it with the result.
- **Import** and **export**: mapping an outside protocol's tools, jobs and notifications into operations and Events, and mapping ArrokothI's out again.

**How they work together.**

1. The Driver chooses the smallest integration that keeps the framework's useful behavior.
2. It pauses the framework at each mediated tool call (chapter 4) and resumes it with the result.
3. The MCP server's tools are imported as operations, so the Kernel can admit and settle them.
4. The support record says what holds, and claims nothing it has no evidence for.

**What you can now predict.** The framework retries failed tool calls by itself. The Driver must make sure such a retry cannot send `publish_report` twice, or declare that it cannot.

**Easy to confuse.** A job ID from a framework is not enough to recover its work. Recovery needs what chapter 11 lists.

**Exact rules.** `rules/drivers.md`, written with this chapter.

**Sources.** [The whole Drivers and external protocols page](core/drivers-and-protocols.md), [the Driver article](../articles/driver.md), [keep useful native behavior](../articles/runtime.md#keep-useful-native-behavior).

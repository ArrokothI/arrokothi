"""The factory: agents as data. Somebody builds one without code, tries it, reads its card and publishes it.

Rules: docs/architecture/18-building-a-blueprint.md and docs/architecture/rules/catalog.md. The factory knows the
execution layer only by a few functions, and `tests/test_factory.py` says which. The execution layer knows nothing of
the factory. It gets the file of each version, and runs that.
"""

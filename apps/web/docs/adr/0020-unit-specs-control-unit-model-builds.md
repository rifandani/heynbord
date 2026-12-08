---
status: accepted
---

# Unit Specs control Unit Model builds

On 2026-11-07, the maintainer chose full completion of every Unit Model,
with one issue for each Race under [issue #188](https://github.com/rifandani/heynbord/issues/188). The Undead scope includes
Skeleton and Restless Wisp. Existing models need final verification too.
Issues #185–187 keep the shared migration work.

The build must read the validated Unit Spec before it creates the model.
The Unit Spec controls its declared build values. Python keeps the geometry
procedures and the named clip behavior. A shared integration connects these
procedures to the Body Plan, palette, height, parts, props and clip overrides
of the Unit Spec. A build must report an unsupported value or a mismatch.
It must not silently use an independent Python copy of that value.

The alternative was to keep Unit Specs as review records and leave all build
values in Python. That permits the record and the model to drift. The shared
integration in [issue #199](https://github.com/rifandani/heynbord/issues/199)
is a dependency of all six Race issues, so each migration uses
the same build contract. This is an accepted target; the current scripts do
not yet read Unit Specs.

A model is complete when it has a valid Unit Spec, an approved Turnaround,
a shared Body Plan and Clip Library, passing model and clip checks, and all
11 Review Gates passing on its final files in CI. Review records must match
the Raw Export and Published Model. An existing pass with stale file hashes
does not establish completion of the current model.

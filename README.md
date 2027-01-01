# openspec

Shared [OpenSpec](https://github.com/Fission-AI/OpenSpec) setup for the cairn-proofs projects:

1. `presets/cairn-spec-driven.yaml` is an OpenSpec preset. It holds the context, the spec rules,
   the archive guidance and the lifecycle action that the cairn-proofs projects share.
2. `schemas/cairn-spec-driven/` is the OpenSpec schema that the preset selects.

The files in `presets/` and `schemas/` are copied here from a source repository. A change made only here can be
overwritten by the next copy.

## The preset

`cairn-spec-driven` uses the schema of the same name, a copy of the OpenSpec 2.4.1 `spec-driven`
schema with instructions and templates that agree with the preset. A project that links it gets:

1. A shared `context` for every artifact: writing style, Markdown line width, list style, and rules
   for decisions and scope, and the tenets that the cairn-proofs projects share.
2. Rules for spec and design artifacts, such as requirement identifiers and heading anchors.
3. Guidance for the archive operation.
4. A `link-issue` lifecycle action. When you name a GitHub issue while creating a change, the agent
   runs `openspec-issue-link set <issue> <change>`.

Read `presets/cairn-spec-driven.yaml` for the exact text.

### Requirements

1. OpenSpec 2.4.0 or later. Older versions ignore preset links. Use this version locally and in CI.
2. The `/asd-ste100` agent skill. The preset context tells the agent to write artifacts with it,
   and to stop and ask if it cannot find the skill.
3. For the `link-issue` action: `openspec-issue-link` on the agent's `PATH`, and the issue field ID
   in the project (see below).

### Link it to a project

Run this in the project's root:

```sh
openspec preset add cairn-spec-driven https://github.com/cairn-proofs/openspec
```

The command adds a `presets:` entry to `openspec/config.yaml` and pins it to a commit. To move the
pin to the latest commit, run `openspec preset update`. Nothing updates the pin by itself.

A change uses one preset. A project's own `context`, `rules` and `operations` in `config.yaml` apply
after the preset's. Remove any text from the project's config that the preset now supplies, or the
agent reads it twice.

## openspec-issue-link

The preset's `link-issue` action runs `openspec-issue-link`, which ships in the
[spec-ids](https://github.com/cairn-proofs/spec-ids) package from release v0.3.0.

1. Install the package. The spec-ids README gives the
   [npm and mise install lines](https://github.com/cairn-proofs/spec-ids#install).
2. Set the ID of your organization's issue field in the project's `openspec/config.yaml`:

   ```yaml
   x-github-issue-field: 51495396
   ```

   `51495396` is the "Openspec change" issue field of the cairn-proofs organization. In another
   organization, create a text issue field and use its ID.

The spec-ids README describes the
[commands and the GitHub token](https://github.com/cairn-proofs/spec-ids#openspec-issue-link). The
token needs push access to the repository.

## License

Apache License 2.0. See [LICENSE](LICENSE). The schema in `schemas/cairn-spec-driven/` is derived
from OpenSpec and keeps its MIT license. See
[schemas/cairn-spec-driven/LICENSE](schemas/cairn-spec-driven/LICENSE).

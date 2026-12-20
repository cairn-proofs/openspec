# openspec

Shared [OpenSpec](https://github.com/Fission-AI/OpenSpec) setup for the cairn-proofs projects:

1. `presets/cairn-spec-driven.yaml` is an OpenSpec preset. It holds the context, the spec rules,
   the archive guidance and the lifecycle action that the cairn-proofs projects share.
2. `tools/openspec-issue-link` is a command-line tool that links a GitHub issue to the name of its
   OpenSpec change. The preset's lifecycle action runs it.

The files in `presets/` and `tools/` are copied here from a source repository. A change made only
here can be overwritten by the next copy.

## The preset

`cairn-spec-driven` builds on the `spec-driven` schema. A project that links it gets:

1. A shared `context` for every artifact: writing style, Markdown line width, list style, and rules
   for decisions and scope.
2. Rules for spec artifacts, such as requirement identifiers and heading anchors.
3. Guidance for the archive operation.
4. A `link-issue` lifecycle action. When you name a GitHub issue while creating a change, the agent
   runs `openspec-issue-link set <issue> <change>`.

Read `presets/cairn-spec-driven.yaml` for the exact text.

### Requirements

1. OpenSpec 2.4.0 or later. Older versions ignore preset links. Use this version locally and in CI.
2. The `/asd-ste100` agent skill. The preset context tells the agent to write artifacts with it,
   and to stop and ask if it cannot find the skill.
3. For the `link-issue` action: `openspec-issue-link` on the agent's `PATH` (see below).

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

The tool keeps two records in step:

1. The GitHub issue field "Openspec change" on the issue holds the change name.
2. The `x-github-issue` key in `openspec/changes/<change>/.openspec.yaml` holds the issue as
   `"owner/repo#number"`.

### Install

The tool needs Node 24.2 or later. Run this once:

```sh
cd tools/openspec-issue-link
npm ci
```

Then put `tools/openspec-issue-link/bin` on your `PATH`. The launcher `bin/openspec-issue-link` runs
from any directory and uses the dependencies that sit next to it. The tool also calls `openspec` to
find the project root, so `openspec` must be on the `PATH` too.

### Use

An `<issue>` is a number, `owner/repo#number` or an issue URL. A bare number belongs to `--repo`, or
to the repository of the checkout's `origin` remote.

```sh
openspec-issue-link set 123 add-element-validation    # record the link in both places
openspec-issue-link get 123                           # issue -> change name (GitHub field)
openspec-issue-link issue add-element-validation      # change -> issue (local file)
openspec-issue-link sync --issue 123                  # fill the file from the field
openspec-issue-link sync --change add-element-validation   # fill the field from the file
```

`set` overwrites. `sync` fills only the missing record and stops with an error when the two records
differ. Other options: `--repo owner/name`, `--root dir`, `--no-file` (for `set`) and
`--field-id n`.

### GitHub token and issue field

1. The token comes from `GH_TOKEN`, then `GITHUB_TOKEN`, then `gh auth token`. It needs push
   access to the repository.
2. The default field id, `51495396`, is the "Openspec change" issue field of the cairn-proofs
   organization. To use the tool in another organization, create a text issue field there and
   pass its id with `--field-id`.

### Develop

```sh
cd tools/openspec-issue-link
npm ci
npm run check    # type check and tests; the tests use fakes and make no network calls
```

## License

Apache License 2.0. See [LICENSE](LICENSE).

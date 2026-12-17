---
title: hkl.toml
description: Every key of hkl.toml, the file that makes a directory a package.
---

A package is a directory with a file `hkl.toml`. The package of a file is the nearest
directory above it that has one; without any, the directory of the main file is the
package, with no dependencies.

```toml
[package]
name = "app"
version = "0.1.0"
icon = "art/app.ico"

[dependencies]
mathlib = "../mathlib"
tools = { path = "../tools" }
sqlite3 = { git = "https://github.com/Hyper-Kepler-Language/common-sqlite3", version = "0.1" }

[link]
sources = ["native/glue.c"]     # C files compiled together with the program
libraries = ["sqlite3"]         # libraries to link with
search = ["libs"]               # directories where libraries are looked for
include = ["native/include"]    # directories where the C files find their headers
```

All paths are relative to the package, unless they are absolute (`/opt/libs/vulkan`,
`C:/libs/vulkan`).

## `name`

The name of the package. It may also stand at the top of the file, before any section:
`name = "app"`. It names the package's units in the compiler, and a library is named
after it. Without one, the package is named after its directory.

## `version` (under `[package]`)

The version of the package, `MAJOR.MINOR.PATCH`. A package that others take with git
has one, and a tag of the repository for each: `version = "0.1.0"` is the tag `v0.1.0`.

## `[dependencies]`

The packages that this one may import from. One on the same machine is given by its path: `mathlib = "../mathlib"`
or `mathlib = { path = "../mathlib" }`. `import mathlib::stats;` then reads
`stats.hkl` in that package, and `import mathlib;` its `lib.hkl`.

- A package sees only its own dependencies, not those of the packages it depends on.
- `{ git = "https://...", version = "0.1" }` takes a package from a repository: the
  newest version that fits, and from then on the one in `hkl.lock`. `"0.1"` fits 0.1.0
  up to 0.2.0, `"1"` fits 1.0.0 up to 2.0.0. `hklc import` writes such a line. See
  [Packages](/learn/packages/#packages-from-a-repository).

## `[link]`

The C code that belongs to the package. What the packages a program imports from ask
for is linked too.

| Key | What it is |
|---|---|
| `sources` | C files compiled together with the program |
| `libraries` | libraries to link with, by name: `"sqlite3"`, or a library built from hkl |
| `search` | directories where libraries are looked for |
| `include` | directories where the C files find their headers |

See [unsafe and C](/learn/unsafe/#c-files-in-a-package).

## `icon` (under `[package]`)

An icon file of Windows (`.ico`) for the program. A program built for Windows carries
it, and Explorer and the taskbar show it. Programs of other systems have no icon inside
them: there the key is checked the same way and does nothing else. The file must be
there and be an `.ico`, else `check` and a build stop with an error that names it. Only
the package of the main file gives the program its icon.

## `library` (under `[package]`)

`library = "static"` or `library = "dynamic"` makes the package a library that C calls,
built without a `main`. It is said in the package, not on the command line, so the
package is always built the same way, and `check` checks it as a library. Only the
package of the main file says it. See [Building and loading
libraries](/learn/libraries/).

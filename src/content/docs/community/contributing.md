---
title: Contributing
description: The repositories of hkl, how to build the compiler from source, and how to run its tests.
sidebar:
  order: 1
---

## The repositories

Everything is under [Hyper-Kepler-Language](https://github.com/Hyper-Kepler-Language)
on GitHub.

| Repository | What it holds | In hkl |
|---|---|---|
| [hkl](https://github.com/Hyper-Kepler-Language/hkl) | The compiler (`src/`), the specification (`SPEC.md`), the tests, the build and release scripts | |
| [hkl-stdlib](https://github.com/Hyper-Kepler-Language/hkl-stdlib) | The standard library, one file per module, and `builtin.hkl`, the runtime | `std/` |
| [hkl-lsp](https://github.com/Hyper-Kepler-Language/hkl-lsp) | The language server and the VS Code extension | `lsp/` |
| [examples](https://github.com/Hyper-Kepler-Language/examples) | Programs from `hello.hkl` to a web server, and libraries | `examples/` |
| [hkl-llvm-bootstrap](https://github.com/Hyper-Kepler-Language/hkl-llvm-bootstrap) | The compiler of each release as LLVM IR, so that clang alone can build it | `bootstrap/` |

`SPEC.md` is the single source of truth for the language. A change of the language is a
change of the spec, of the compiler and of the tests together.

[CONTRIBUTING.md](https://github.com/Hyper-Kepler-Language/hkl/blob/main/CONTRIBUTING.md)
in hkl has everything below in detail, and how a release is made.

## Building the compiler from source

You need git and clang.

```sh
git clone --recursive https://github.com/Hyper-Kepler-Language/hkl.git
cd hkl
./bootstrap.sh          # Windows: .\bootstrap.ps1
build/hklc run examples/hello.hkl
```

The compiler is written in hkl, so a compiler of a release builds it: the bootstrap
script fetches that release (checked against its SHA-256), builds the compiler from
`src/` with it, and lets the result build itself into `build/hklc`. With the submodule
`bootstrap/` checked out, clang builds that release from its LLVM IR instead, and
nothing is downloaded.

To try a change of the standard library without building the compiler anew, point it
at the checkout: `HKL_STD=std build/hklc run program.hkl`.

## Running the tests

```sh
./test.sh                  # Windows: .\test.ps1
./test.sh --accept         # .\test.ps1 -Accept: write what the compiler does now to the .expect files
./test.sh switch           # .\test.ps1 -Only switch: the cases whose name contains "switch"
```

`tests/cases` holds programs, each with a `.expect` file that says what `hklc check`
prints for it and, for a program that is run, what it prints and how it ends.
`tests/runner.hkl` runs all of them. The script also checks that the compiler accepts
every example, and builds the libraries of `tests/libraries` and uses them from C and
hkl. It builds the compiler first if `build/hklc` is not there; after changing the
compiler, run the bootstrap script, then the tests.

## Archives for other systems

`dist.sh` (`dist.ps1`) builds the compiler and the language server for Windows, Linux
and macOS, each for x64 and arm64, and packs each pair into an archive in `dist/`. It
uses `zig cc`, which builds for every system from any one.

## The language server and the extension

```powershell
.\lsp\build.ps1 -Install
```

builds the server with `build\hklc.exe`, runs its tests, packs the server and the
compiler into a `.vsix` with the extension, and installs that into VS Code. It needs
clang, node and npm, and for `-Install` the `code` command. See the
[hkl-lsp README](https://github.com/Hyper-Kepler-Language/hkl-lsp).

## This site

The pages of this site that are written by hand have an **Edit page** link at the
bottom. The Reference, the Standard library and the Examples pages are generated from
`SPEC.md`, the comments of the standard library and the examples: their edit links lead
to those sources, and the site is rebuilt from them. The [changelog](/community/changelog/)
is a summary of each release, kept in `src/data/changelog.json` of the site.

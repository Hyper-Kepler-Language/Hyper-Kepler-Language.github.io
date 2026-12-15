---
title: hklc
description: The commands and flags of the hkl compiler, its cache of compiled units, and how programs end.
---

`hklc` is the compiler. It is written in hkl and compiles itself. It turns a program into
LLVM IR and has clang build it; clang is the only other tool it needs.

Run without arguments, it prints what it takes:

```text
usage: hklc check <file.hkl>
       hklc emit-llvm <file.hkl>
       hklc build <file.hkl> [-o <exe>]   (also --release, --debug, --shared-libc, --keep-llvm, --no-cache, --verbose)
       hklc build <file.hkl> [-o <library>] [--header]   (a package with library = "static" or "dynamic" in hkl.toml)
       hklc run <file.hkl>
       hklc test [<file.hkl> or <directory>]   (the files whose names end in _test.hkl)
       hklc doc <std, file.hkl or directory> [-o <directory>]   (the reference, from the comments)
       hklc cache [clear]
       hklc tokens <file.hkl>
       hklc tree <file.hkl>
       hklc linked <file.hkl>
       hklc resolved <file.hkl>
       hklc expanded <file.hkl>
       hklc typed <file.hkl>
       hklc borrowed <file.hkl>
       hklc ir <file.hkl>
       hklc ir --units <dir> <file.hkl>
       --target <system> builds for another system, as in --target x86_64-linux-gnu
       --no-info leaves out the infos: what the compiler did where the program left it open
```

## Commands

| Command | What it does |
|---|---|
| `hklc check file.hkl` | Every check (names, types, the borrow checker), and asks the code generator about every function of the package of the main file. Makes nothing. |
| `hklc run file.hkl` | Builds and runs the program, and ends with its exit code. Takes no `--target`. |
| `hklc build file.hkl [-o program]` | Builds a program. For a package that `hkl.toml` makes a library, builds the library (see [Libraries](/learn/libraries/)). |
| `hklc test [file or directory]` | Builds every file of tests (`*_test.hkl`) and runs every test as a program of its own. See [Tests](/reference/tests/). |
| `hklc doc std -o dir` | Writes the reference of the standard library as Markdown, one page per module and an `index.md`. `hklc doc file.hkl` or `hklc doc directory` does the same for your own code. Without `-o` the pages go to `doc`. |
| `hklc cache` | Says where the cache is, how many compiled units it holds and how big they are. `hklc cache clear` empties it. |
| `hklc emit-llvm file.hkl` | Prints the LLVM IR of the whole program. |
| `hklc ir file.hkl` | Prints the whole program as one text that clang can compile by itself. `hklc ir --units dir file.hkl` writes one `.ll` file per unit into `dir`. |
| `tokens`, `tree`, `linked`, `resolved`, `expanded`, `typed`, `borrowed` | Print what each stage of the compiler makes, in a fixed form. |

The pages of the [standard library](/std/) on this site are written by `hklc doc std`.

## Flags

| Flag | With | What it does |
|---|---|---|
| `-o <path>` | `build`, `doc` | Where the program, the library or the pages go. |
| `--release` | `build`, `run`, `test` | Compiled with `-O2`; where the linker can (lld, `zig cc` except for macOS, the linker of macOS), the units are optimised together with ThinLTO. Leaves out the overflow checks of `+`, `-` and `*`, which then wrap around. |
| `--debug` | `build`, `run`, `test` | No optimisation, and debug information: the line of every statement, every variable under its hkl name. Compiles the whole program as one text, without the cache. |
| `--shared-libc` | `build` | On Windows, uses the C library installed on the machine instead of carrying a copy: a smaller program that then needs the Visual C++ runtime where it runs. |
| `--keep-llvm` | `build` | Leaves the IR of the whole program next to it, as `program.ll`. |
| `--no-cache` | `build`, `run` | Compiles every unit and leaves the cache alone. |
| `--verbose` | `build`, `run` | Says of every unit whether it was compiled or came from the cache, and how long the steps took. |
| `--header` | `build` of a library | Writes the C header of the library beside it. |
| `--target <system>` | `build`, `check`, `ir`, `emit-llvm` | Builds for another system: `--target x86_64-linux-musl`. |
| `--no-info` | all | Leaves the infos out. |

## Building for another system

Targets are 64-bit. Without `--target`, clang builds for the machine it runs on. The
text after `--target` goes to the C compiler as it is (`-target ...`), and has to say
`windows`, `linux` or `macos` (or `darwin`, `apple`, `mingw`) somewhere, which is how
hkl knows the system. The C compiler has to be able to build for it: with
`HKL_CC="zig cc"` any system can be built from any other; clang alone needs the C
library of the other system.

```sh
HKL_CC="zig cc" hklc build --target x86_64-linux-musl app.hkl -o app
HKL_CC="zig cc" hklc build --target aarch64-macos app.hkl -o app
```

With `--target`, `on_windows()` and `on_macos()` in the program, the C names given for
one system (`as "write" windows "_write"`) and what the program is linked with are
those of the target, not of the machine the compiler runs on.

## The cache

A program is compiled in units: every file is one, and so is every `namespace` block.
Each unit becomes IR and an object file of its own; clang compiles the units at the same
time, as many as the machine has processors, and they are linked into the program.

The object file of a unit is kept in a cache under a key made from the unit's IR, the
options that change what clang makes of it, and what `clang --version` says. The same
IR always gives the same object, so an object of the cache is never out of date, and
only the units the cache does not have are compiled. Changing the body of a function in
one file changes no other unit, unless that unit uses generic code of the file.

The cache belongs to the user and is shared by every program, so the units of the
standard library are compiled once on a machine. It is what `HKL_CACHE` names, else
`%LOCALAPPDATA%\hkl\cache` on Windows and `$XDG_CACHE_HOME/hkl` or `~/.cache/hkl`
elsewhere. Nothing is ever removed from it by itself: `hklc cache clear` empties it.

## Messages

Every message is an error, a warning or an info, printed as
`file:line:column: error: ...` with the line of the source below. An error stops
`check` and a build; a warning says that something is likely not meant; an info says
what the compiler did where the program left it open, such as a value that was not
given and is zero. `--no-info` leaves the infos out. The [language
server](/tooling/editor/) hands each to the editor at its level.

## How a program ends

- With the exit code `main` returns, or 0 for a `void` `main`; with 1 for a `main` that
  returns a `T!` and an error.
- With exit code 101 when it stops: an index out of range, a whole number that does not
  fit its type, a division by zero, `panic` or an `assert` that does not hold. It
  writes the message and where it was:

  ```text
  hkl: three is right out
    at game/rules.hkl:7:9
  ```

- With exit code 102 when `HKL_LEAK_CHECK` is set and it ends with memory it allocated
  and never freed.

`hklc run` ends with the exit code of the program. On Windows a program that crashed
ends with the code of the exception, and `hklc run` says which; elsewhere a program
ended by a signal gives 128 plus the signal.

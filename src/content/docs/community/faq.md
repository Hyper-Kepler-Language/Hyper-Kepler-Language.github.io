---
title: FAQ
description: Short answers about hkl.
sidebar:
  order: 2
---

## What does hkl stand for?

Hyper Kepler Language. The name is written `hkl`.

## What is it for?

hkl is a compiled, statically typed systems programming language. It should feel like C,
with the memory model and ideas that made Rust successful: small and explicit, with no
hidden allocation, no exceptions and no implicit copies of owning values, and memory
safe outside `unsafe`.

## What can I build with it?

Programs of every size. The compiler of hkl is written in hkl and compiles itself, and
its standard library, its language server and its examples, up to a web server, are
hkl too. Every release is built for Windows, Linux and macOS, and passes its tests on
Windows and Linux before it is published; the [Changelog](/community/changelog/)
lists them. The [Reference](/reference/) describes the language of the newest one.

A dependency is a directory of source, given in `hkl.toml`: packages have no versions
and nothing is downloaded. A task runs on a thread of the operating system and keeps
it while it waits.

## How is it different from Rust?

- Keywords over sigils: `ref`, `borrow` and `move` instead of `&`, `&mut` and a plain
  value, and every parameter and every call says which.
- A lifetime is written only where a function is declared, never in the type of a
  variable or a field. A function keeps nothing it is given unless its declaration
  says so.
- Declarations are type first, as in C.
- No `async`: a task has a stack of its own.
- `T?` and `T!E` are built in, with `switch by`, `?` and `or`.

## Is there a garbage collector?

No. A value has one owner, and it is released when the owner is done with it; a type
that has to do something then implements `Drop`. Where a value really has several
owners, `Shared<T>` counts them, and `Weak<T>` looks at the value without owning it.
For many values with one lifetime there are arenas and pools in `std::memory`.

## Is there null?

No. A value that may be missing is a `T?`. Only a raw `ptr<T>`, used inside `unsafe`,
can point at nothing: `null<T>`.

```hkl title="none.hkl" run
import std::io;
import std::string;

int main() {
    int? missing = none;
    int? found = 7;
    println(ref format "{missing} {found} {(copy missing).or(0)}");
    return 0;
}
```

```text output title="output"
none 7 0
```

## Why do I write `ref` at every call?

Because a call that hands over a variable says how: reading it, changing it, or taking
it. The reader of the call sees what can happen to the variable without opening the
function. Where that is noise, a [mode block](/learn/modes/#mode-blocks) sets the mode
for a whole block.

## Can I use C libraries? Can C use hkl?

Both. An `extern "C"` block declares functions of C, and `[link]` in `hkl.toml` links
libraries and compiles C files. A package with `library = "static"` or `"dynamic"` is
built into a library with a C header, which C, C++, Python or anything that calls C
can use; `std::library` loads libraries while a program runs. See [unsafe and
C](/learn/unsafe/) and [Building and loading libraries](/learn/libraries/).

## Which systems does it run on?

There are release archives for Windows, Linux and macOS, each for x64 and arm64. A
program is built by clang for the machine it runs on, or with `--target` for another
system; `HKL_CC="zig cc"` builds for any of them from any other. Targets are 64-bit.

## How do I see what the compiler does?

Every part of the compiler can print what it makes: `hklc tokens`, `tree`, `linked`, `resolved`,
`expanded`, `typed`, `borrowed` and `ir`. `hklc build --keep-llvm` keeps the LLVM IR
next to the program.

## Where is the full definition of the language?

In [SPEC.md](https://github.com/Hyper-Kepler-Language/hkl/blob/main/SPEC.md), which is
the [Reference](/reference/) of this site, a section per page.

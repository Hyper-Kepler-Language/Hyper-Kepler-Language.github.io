---
title: Install and a first program
description: Get hklc, write a program, and run, build, check and test it.
sidebar:
  label: Install and a first program
---

hkl is compiled. `hklc` turns a program into LLVM IR and has clang build it into a
native program. A program relies on the C library and nothing else.

## Install

Each [release](https://github.com/Hyper-Kepler-Language/hkl/releases) has an archive for
six systems: Windows, Linux and macOS, each for x64 and arm64. It holds two programs:
`hklc`, the compiler, and `hkl-lsp`, the language server for editors.

1. Download the archive for your system, such as `hkl-windows-x64.zip` or
   `hkl-linux-x64.tar.gz`, and unpack it.
2. Put its directory on your `PATH`.
3. Install [clang](https://releases.llvm.org/). `hklc` needs it to build programs; it
   is the only other tool. `hklc check` works without it.

The programs need nothing else installed. The Linux ones carry their C library (musl)
and run on every Linux. The standard library is inside `hklc`.

For the editor, install the [VS Code extension](/tooling/editor/). It brings the
compiler and the language server with it.

## A first program

```hkl title="hello.hkl" run
import std::io;

int main() {
    println("hello from hkl");
    return 0;
}
```

```sh
hklc run hello.hkl
```

```text output title="output"
hello from hkl
```

A few things to see already:

- The return type comes first, as in C: `int main()`.
- Nothing is there without an import, not even `println`: it comes from `std::io`.
  There is no prelude.
- Statements end with `;`.

`main` may return `void`, a number (the exit code) or a `T!` (exit code 1 on an
error), and it may take the arguments the program was started with:

```hkl title="args.hkl" run
import std::io;
import std::string;

int main(copy str[] args) {
    // args[0] is the name the program was started with
    println(ref format "{(ref args).len() - 1} arguments");
    for (int i in 1..(ref args).len()) {
        println(ref args[i]);
    }
    return 0;
}
```

```text output title="output"
0 arguments
```

`format "..."` makes a new `String` with the values between the braces written into
it. `ref` says how `println` is given it: by reference. Every argument that is a
variable or a value made right there says how it is passed; that is the subject of
[Passing modes](/learn/modes/).

## run, build, check

```sh
hklc run hello.hkl                  # build and run; ends with the program's exit code
hklc build hello.hkl -o hello       # a program, here hello (hello.exe on Windows)
hklc build hello.hkl --release      # optimised, without overflow checks
hklc build hello.hkl --debug        # with debug information, for a debugger
hklc check hello.hkl                # all checks, no code
```

`check` runs every check the compiler has: names, types, the borrow checker. A build
does the same first. Messages are errors, warnings or infos:

- an **error** stops `check` and a build;
- a **warning** says that something is likely not meant;
- an **info** says what the compiler did where the program left it open, such as a
  value that was not given and is therefore zero.

All three are printed as `file:line:column: error: ...` with the line of the source
below. `--no-info` leaves the infos out.

Builds are fast the second time: every file is a unit, compiled once and kept in a
cache that all programs on the machine share. See [hklc](/tooling/hklc/#the-cache).

## Tests

A file whose name ends in `_test.hkl` holds tests: functions without parameters whose
names start with `test_`. It has no `main`; it imports what it tests like any other
file of its package.

```hkl title="tally.hkl" project="tally"
public int total(ref int[] numbers) {
    mut int sum = 0;
    for (int n in ref numbers) {
        sum += n;
    }
    return sum;
}
```

```hkl title="tally_test.hkl" project="tally" test
import std::test;
import tally;

void test_total() {
    int[3] numbers = [1, 2, 3];
    check_equal(ref total(ref numbers), ref 6, "one, two and three make six");
}

void test_empty() {
    int[0] nothing = [];
    check(total(ref nothing) == 0, "nothing adds up to zero");
}
```

```sh
hklc test                    # every *_test.hkl below this directory
hklc test tally_test.hkl     # one file
```

```text output title="output"
ok      tally_test.hkl: test_total
ok      tally_test.hkl: test_empty
2 tests, all passed
```

Each test runs as a program of its own, so a test that stops the program hides no
other. `hklc test` says `ok` or `FAILED` for each, with the reason, and ends with exit
code 1 if any failed. With the environment variable `HKL_LEAK_CHECK` set, a test that
does not free what it allocated fails too. The checks are in
[`std::test`](/std/test/).

Next: [Packages and hkl.toml](/learn/packages/).

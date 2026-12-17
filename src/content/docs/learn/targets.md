---
title: Code for several systems
description: when for declarations of one system, files for one target, and checking a program for all of them at once.
---

The standard library works the same on Windows, Linux and macOS, so most programs need
none of this. It is for code that calls the system itself.

## `when`

`when` chooses between declarations by the system or the processor the program is built
for:

```hkl title="process_id.hkl" run
import std::io;
import std::string;

when windows {
    extern "C" {
        uint32 current_process() as "GetCurrentProcessId";
    }
} else {
    extern "C" {
        int32 current_process() as "getpid";
    }
}

const str system = system_name();

when windows {
    compile str system_name() { return "Windows"; }
} else when macos {
    compile str system_name() { return "macOS"; }
} else {
    compile str system_name() { return "Linux"; }
}

int main() {
    int id = unsafe { current_process() as int; };
    println(ref format "{(ref system).len() > 0} {id > 0}");
    return 0;
}
```

```text output title="output"
true true
```

- The words are `windows`, `linux` and `macos`, `x64` and `arm64`, joined with `and`,
  `or` and `not`: `when linux and not arm64`.
- It stands around declarations, around fields of a type, in an `extern` block, and in
  place of a type: `public type Key = when windows { int32 } else { uint32 };`.
- Inside a function, `if on_windows()` and `if on_macos()` do the same for statements.

## A file for each target

Where a whole module differs, it is several files. `import raw;` takes the one that fits
the target:

```
raw.windows-x64.hkl
raw.linux-x64.hkl
raw.linux.hkl
raw.hkl
```

The most exact name wins: the system with the processor, then the system, then the
plain name. [Bindings of C libraries](/learn/bindings/) are made this way.

## Check all of them

A branch for another system is not checked when you build for yours. One command checks
the program for all six targets, on any machine:

```sh
hklc check --all-targets main.hkl
```

```text
for windows-x64: main.hkl: ok, 5 declarations
for windows-arm64: main.hkl: ok, 5 declarations
for linux-x64: main.hkl:7:12: error: cannot find `handle`
...
main.hkl fails for 2 of the 6 targets: linux-x64 and linux-arm64
```

It needs neither the other system nor its C library. Building for another system is
described under [hklc](/tooling/hklc/#building-for-another-system).

Next: [Binding a C library](/learn/bindings/).
